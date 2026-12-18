import { treatmentForGroup, treatments, type Treatment } from "./treatments.ts";

export type PriceKind = "general" | "cosmetics";

export type PriceRow = {
  id: string;
  sourceRow: number;
  kind: "price" | "note";
  group: string;
  label: string;
  display: string;
  sourceDisplay?: string;
  amount?: number;
  unit?: "個" | "回" | "mm";
  repeatAmount?: number;
  annotation?: string;
  treatment?: Treatment;
};

export type PriceBook = Record<PriceKind, PriceRow[]>;
export const emptyBook: PriceBook = { general: [], cosmetics: [] };
export const catalogTitle = { general: "一般", cosmetics: "化粧品" };
export const isPriceKind = (value: unknown): value is PriceKind =>
  value === "general" || value === "cosmetics";

export function normalize(text: string) {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function parseAmount(input: string) {
  const value = normalize(input).replace(/[\s,]/g, "");
  const unit = /^(\d+)(?:円)?\/(個|回|mm)$/.exec(value);
  const prefixedUnit = /^1(個|回|mm)(?:ごとに)?(\d+)円$/.exec(value);
  const repeat = /^(\d+)(?:円)?\(6回目以降(\d+)(?:円)?\)$/.exec(value);
  const plain = /^(\d+)(?:円)?$/.exec(value);
  const primary = unit?.[1] ?? prefixedUnit?.[2] ?? repeat?.[1] ?? plain?.[1];
  if (primary === undefined || !Number.isSafeInteger(Number(primary)) ||
      (repeat && !Number.isSafeInteger(Number(repeat[2])))) return null;
  return {
    amount: Number(primary),
    unit: (unit?.[2] ?? prefixedUnit?.[1]) as PriceRow["unit"],
    repeatAmount: repeat ? Number(repeat[2]) : undefined,
  };
}

const groupName = (value: string) => normalize(value).replace(/(?:^|\s)new!+$/i, "").trim();
export const rowKey = (row: PriceRow) =>
  [row.kind, groupName(row.group), normalize(row.label)].join("\u0000");

export function readRows(grid: string[][], kind: PriceKind): PriceRow[] {
  const header = grid[0] ?? [];
  const expected = kind === "general" ? "項目" : "化粧品メーカー";
  if (normalize(header[0] ?? "") !== expected ||
      normalize(header[1] ?? "") !== (kind === "general" ? "" : "商品名") ||
      normalize(header[2] ?? "") !== normalize("価格（税込）") ||
      !["", "item_id"].includes(header[3] ?? "")) {
    throw new Error("公開用シートの見出しが一致しません。");
  }

  let group = "";
  const rows: PriceRow[] = [];
  for (let index = 1; index < grid.length; index++) {
    const [category = "", label = "", display = "", id = ""] = grid[index];
    const sourceRow = index + 1;
    if (!category && !label && !display) continue;
    const parsed = display && parseAmount(display);
    if (display && !parsed) throw new Error(`C${sourceRow} の価格を確定してください。`);
    if (!label || (id && !/^(general|cosmetics)-[a-z0-9-]{1,80}$/.test(id)) ||
        (id && !id.startsWith(kind + "-"))) {
      throw new Error(`${sourceRow} 行目の項目名またはIDを確認してください。`);
    }
    const annotation = kind === "general" && category === "当院はDr施行です！" ? category : undefined;
    const nextGroup = groupName(category);
    if (nextGroup && !annotation) group = category.replace(/(?:^|\s)new!+$/i, "").trim() || group;
    const formatted = parsed && parsed.unit ? `${parsed.amount}/${parsed.unit}` : display;
    rows.push({
      id, sourceRow, kind: parsed ? "price" : "note", group, label, display: formatted,
      ...(formatted !== display ? { sourceDisplay: display } : {}), annotation, ...(parsed || {}),
    });
  }
  if (!rows.some((row) => row.kind === "price")) throw new Error("価格行がありません。");
  return rows;
}

export function identifyRows(rows: PriceRow[], previous: PriceRow[], kind: PriceKind) {
  const byId = new Map(previous.map((row) => [row.id, row]));
  const byKey = new Map<string, PriceRow[]>();
  for (const row of previous) {
    const key = rowKey(row);
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  const used = new Set<string>();
  const result = rows.map((row) => {
    const matches = byKey.get(rowKey(row)) ?? [];
    if (!row.id && matches.length > 1) throw new Error(`${row.sourceRow} 行目の項目IDを指定してください。`);
    const id = row.id || matches[0]?.id || `${kind}-${crypto.randomUUID()}`;
    if (used.has(id)) throw new Error(`項目ID ${id} が重複しています。`);
    used.add(id);
    const treatment = byId.get(id)?.treatment ?? treatmentForGroup(row.group);
    return { ...row, id, treatment };
  });
  // A partial loss of IDs combined with a rename must not silently replace a referenced row.
  if (rows.some((row) => !row.id && !byKey.has(rowKey(row))) &&
      previous.some((row) => !used.has(row.id))) {
    throw new Error("IDのない新規行と削除候補が同時にあります。既存項目のIDを確認し、新規項目には固有IDを指定してください。");
  }
  return result;
}

function core(row: PriceRow) {
  return [row.kind, groupName(row.group), normalize(row.label), row.amount, row.unit,
    row.repeatAmount, row.annotation ?? "", row.treatment ?? treatmentForGroup(row.group)];
}

export function compareRows(previous: PriceRow[], next: PriceRow[]) {
  const byId = new Map(previous.map((row) => [row.id, row]));
  const retained = new Set(next.map((row) => row.id));
  return {
    added: next.filter((row) => !byId.has(row.id)),
    changed: next.flatMap((row) => {
      const old = byId.get(row.id);
      return old && JSON.stringify(core(old)) !== JSON.stringify(core(row)) ? [{ old, next: row }] : [];
    }),
    removed: previous.filter((row) => !retained.has(row.id)),
  };
}

export function isPriceBook(value: unknown): value is PriceBook {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<PriceBook>;
  return (["general", "cosmetics"] as const).every((kind) => {
    const rows = record[kind];
    if (!Array.isArray(rows) || rows.length > 300) return false;
    const ids = new Set<string>();
    return rows.every((row) => {
      if (!row || typeof row.id !== "string" || !row.id.startsWith(kind + "-") ||
          ids.has(row.id) || typeof row.label !== "string" || typeof row.group !== "string" ||
          typeof row.display !== "string" || !Number.isInteger(row.sourceRow) ||
          [row.label, row.group, row.display].some((value) => value.length > 1000) ||
          (row.annotation !== undefined && (typeof row.annotation !== "string" || row.annotation.length > 1000)) ||
          (row.sourceDisplay !== undefined && (typeof row.sourceDisplay !== "string" || row.sourceDisplay.length > 1000)) ||
          (row.treatment !== undefined && !Object.hasOwn(treatments, row.treatment))) return false;
      ids.add(row.id);
      if (row.kind === "note") return row.display === "" && row.amount === undefined;
      const price = parseAmount(row.display);
      return row.kind === "price" && price && price.amount === row.amount &&
        price.unit === row.unit && price.repeatAmount === row.repeatAmount;
    });
  });
}
