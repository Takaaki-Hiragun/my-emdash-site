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

export const internalPriceText = /院内(?:用|専用|限り)|内部用|原価|仕入[れ額値価格]*|卸値|職員用|スタッフ用|非公開|サンプル単価/;

const priceRowFields = new Set([
  "id", "sourceRow", "kind", "group", "label", "display", "sourceDisplay",
  "amount", "unit", "repeatAmount", "annotation", "treatment",
]);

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
const identityText = (value: string) => normalize(value).replace(/\s+/g, "").toLowerCase();
const stock = /(?:[（(]\s*)?在庫分限り(?:\s*[）)])?/g;
const labelIdentity = (row: PriceRow, kind: PriceKind) =>
  identityText(kind === "cosmetics" ? row.label.replace(stock, "") : row.label);
export const rowKey = (row: PriceRow, kind: PriceKind) =>
  [row.kind, identityText(groupName(row.group)), labelIdentity(row, kind), row.unit ?? ""].join("\u0000");

export function readRows(grid: string[][], kind: PriceKind): PriceRow[] {
  const header = grid[0] ?? [];
  const expected = kind === "general" ? "項目" : "化粧品メーカー";
  if (normalize(header[0] ?? "") !== expected ||
      normalize(header[1] ?? "") !== (kind === "general" ? "" : "商品名") ||
      normalize(header[2] ?? "") !== normalize("価格（税込）")) {
    throw new Error("公開用シートの見出しが一致しません。");
  }

  let group = "";
  const rows: PriceRow[] = [];
  for (let index = 1; index < grid.length; index++) {
    const [category = "", label = "", display = ""] = grid[index];
    const sourceRow = index + 1;
    if (!category && !label && !display) continue;
    const parsed = display && parseAmount(display);
    if (display && !parsed) throw new Error(`C${sourceRow} の価格を確定してください。`);
    const annotation = kind === "general" && category === "当院はDr施行です！" ? category : undefined;
    const nextGroup = groupName(category);
    if (nextGroup && !annotation) group = category.replace(/(?:^|\s)new!+$/i, "").trim() || group;
    if (!label) {
      if (display) throw new Error(`${sourceRow} 行目の項目名を確認してください。`);
      continue;
    }
    const formatted = parsed && parsed.unit ? `${parsed.amount}/${parsed.unit}` : display;
    rows.push({
      id: "", sourceRow, kind: parsed ? "price" : "note", group, label, display: formatted,
      ...(formatted !== display ? { sourceDisplay: display } : {}), annotation, ...(parsed || {}),
    });
  }
  if (!rows.some((row) => row.kind === "price")) throw new Error("価格行がありません。");
  return rows;
}

export type MatchReview = { row: PriceRow; candidates: PriceRow[] };

export function matchRows(rows: PriceRow[], previous: PriceRow[], kind: PriceKind, choices: Record<number, string> = {}) {
  const byKey = new Map<string, PriceRow[]>();
  for (const row of previous) {
    const key = rowKey(row, kind);
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  const keyCounts = new Map<string, number>();
  for (const row of rows) {
    const key = rowKey(row, kind);
    keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
  }
  const matched = new Map<number, PriceRow>();
  const used = new Set<string>();
  for (const row of rows) {
    const key = rowKey(row, kind);
    const candidates = byKey.get(key) ?? [];
    if (keyCounts.get(key) === 1 && candidates.length === 1) {
      matched.set(row.sourceRow, candidates[0]);
      used.add(candidates[0].id);
    }
  }

  const unavailable = previous.filter((row) => !used.has(row.id));
  const reviews: MatchReview[] = [];
  const result: PriceRow[] = [];
  const newlyAdded = new Set<string>();
  for (const row of rows) {
    const key = rowKey(row, kind);
    let old = matched.get(row.sourceRow);
    const choice = choices[row.sourceRow];
    if (!old) {
      const candidates = unavailable.filter((entry) => entry.kind === row.kind);
      const ambiguous = candidates.length > 0 || (keyCounts.get(key) ?? 0) > 1;
      if (ambiguous && !choice) {
        const sameGroup = (candidate: PriceRow) => identityText(candidate.group) === identityText(row.group);
        reviews.push({ row, candidates: [...candidates].sort((a, b) => Number(sameGroup(b)) - Number(sameGroup(a))) });
        continue;
      }
      if (choice === "exclude") continue;
      if (choice && choice !== "new") {
        old = candidates.find((entry) => entry.id === choice);
        if (!old || used.has(old.id)) throw new Error(`${row.sourceRow} 行目の照合先を選び直してください。`);
        used.add(old.id);
      } else {
        if (newlyAdded.has(key)) throw new Error(`${row.sourceRow} 行目と同じ名称・規格の新規項目が重複しています。`);
        newlyAdded.add(key);
      }
    }
    result.push({
      ...row,
      id: old?.id ?? `${kind}-${crypto.randomUUID()}`,
      label: old && identityText(old.label) === identityText(row.label) ? old.label : row.label,
      group: old && identityText(old.group) === identityText(row.group) ? old.group : row.group,
      treatment: old?.treatment ?? treatmentForGroup(row.group),
    });
  }
  return { rows: result, reviews };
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
  if (!value || typeof value !== "object" ||
      Object.keys(value).some((key) => key !== "general" && key !== "cosmetics")) return false;
  const record = value as Partial<PriceBook>;
  return (["general", "cosmetics"] as const).every((kind) => {
    const rows = record[kind];
    if (!Array.isArray(rows) || rows.length > 300) return false;
    const ids = new Set<string>();
    return rows.every((row) => {
      if (!row || Object.keys(row).some((key) => !priceRowFields.has(key)) || typeof row.id !== "string" || !row.id.startsWith(kind + "-") ||
          ids.has(row.id) || typeof row.label !== "string" || typeof row.group !== "string" ||
          typeof row.display !== "string" || !Number.isInteger(row.sourceRow) ||
          [row.label, row.group, row.display].some((value) => value.length > 1000) ||
          (row.annotation !== undefined && (typeof row.annotation !== "string" || row.annotation.length > 1000)) ||
          (row.sourceDisplay !== undefined && (typeof row.sourceDisplay !== "string" || row.sourceDisplay.length > 1000)) ||
          (row.treatment !== undefined && !Object.hasOwn(treatments, row.treatment))) return false;
      if (internalPriceText.test(normalize([row.group, row.label, row.display, row.annotation ?? ""].join(" ")))) return false;
      if (row.sourceDisplay !== undefined) {
        const original = parseAmount(row.sourceDisplay);
        if (!original || original.amount !== row.amount || original.unit !== row.unit ||
            original.repeatAmount !== row.repeatAmount) return false;
      }
      ids.add(row.id);
      if (row.kind === "note") return row.display === "" && row.amount === undefined;
      const price = parseAmount(row.display);
      return row.kind === "price" && price && price.amount === row.amount &&
        price.unit === row.unit && price.repeatAmount === row.repeatAmount;
    });
  });
}
