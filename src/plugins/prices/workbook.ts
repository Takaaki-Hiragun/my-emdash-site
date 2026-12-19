import { DOMParser, type Document, type Element } from "@xmldom/xmldom";
import { unzipSync, strFromU8 } from "fflate";
import type { PriceKind } from "./model.ts";
import { normalize, parseAmount, readRows } from "./model.ts";

const sheetsNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relsNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const maxWorkbookBytes = 900_000;

function readArchive(bytes: Uint8Array) {
  if (bytes.length > maxWorkbookBytes || bytes[0] !== 80 || bytes[1] !== 75) {
    throw new Error("900 KB以内の .xlsx ファイルを選択してください。");
  }
  const seen = new Set<string>();
  let expanded = 0;
  const parts = unzipSync(bytes, { filter(entry) {
    const name = entry.name;
    expanded += entry.originalSize;
    if (seen.size >= 120 || expanded > 6_000_000 || seen.has(name) ||
        /(^\/|\\|(?:^|\/)\.\.(?:\/|$))/.test(name)) {
      throw new Error("Excelファイルの展開上限を超えたか、ZIPの構造に問題があります。");
    }
    if (/vbaProject|externalLinks\/|embeddings\/|activeX\/|connections\.xml/i.test(name)) {
      throw new Error("外部参照・マクロ・埋め込みオブジェクトがあるブックは取り込めません。");
    }
    seen.add(name);
    return true;
  } });
  if (Object.values(parts).reduce((sum, part) => sum + part.length, 0) > 6_000_000) {
    throw new Error("Excelファイルの展開サイズが上限を超えました。");
  }
  return parts;
}

function xml(bytes: Uint8Array | undefined) {
  if (!bytes) throw new Error("Excelファイルの構造を確認してください。");
  const value = strFromU8(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(value)) throw new Error("このXML形式には対応していません。");
  const doc = new DOMParser({ onError: (_level, message) => { throw new Error(message); } })
    .parseFromString(value, "application/xml");
  if (!doc.documentElement) throw new Error("Excelファイルの構造を確認してください。");
  return doc;
}

const nodes = (parent: Document | Element, name: string) =>
  Array.from(parent.getElementsByTagNameNS(sheetsNs, name));

function richText(element: Element) {
  return Array.from(element.childNodes).flatMap((child) => {
    if (child.nodeType !== 1) return [];
    const part = child as Element;
    if (part.localName === "t") return [part.textContent ?? ""];
    return part.localName === "r" ? nodes(part, "t").map((t) => t.textContent ?? "") : [];
  }).join("");
}

function sheets(parts: Record<string, Uint8Array>) {
  const workbook = xml(parts["xl/workbook.xml"]);
  const rels = xml(parts["xl/_rels/workbook.xml.rels"]);
  return nodes(workbook, "sheet").flatMap((sheet) => {
    const state = sheet.getAttribute("state");
    if (state && state !== "visible") return [];
    const id = sheet.getAttributeNS(relsNs, "id");
    const rel = Array.from(rels.getElementsByTagNameNS("*", "Relationship")).find((r) => r.getAttribute("Id") === id);
    const path = (rel?.getAttribute("Target") ?? "").replace(/^\/?(?:xl\/)?/, "xl/");
    const name = sheet.getAttribute("name") ?? "";
    return /^xl\/worksheets\/[^/]+\.xml$/.test(path) ? [{ name, path }] : [];
  });
}

const publicNotes = new Set([
  "別途テープ代がかかります。",
  "＊別途シール代、軟膏代がかかります。",
  "＊ウイルス性疣贅については当院で別の治療を複数試したが難治で部位が限局している場合のみ行います。",
  "（2部位以上の場合には10％offとしています。）",
  "（腋窩以外の医療脱毛は行っていません。）",
].map(normalize));

type Layout = { kind: PriceKind; column: number; header: number; profile: "public" | "original" };
export type CellReview = { row: number; cell: string; reason: string; canSetPrice: boolean; canSetLabel: boolean; label?: string; originalPrice?: string };
export type CellDecision = { exclude?: boolean; amount?: string; label?: string };
const generalHeader = ["項目", "", "価格(税込)"];
const cosmeticsHeader = ["化粧品メーカー", "商品名", "価格(税込)"];
const internal = /院内(?:用|専用|限り)|内部用|原価|仕入[れ額値価格]*|卸値|職員用|スタッフ用|非公開|サンプル単価/;
const footer = /^(?:[＊*注）:：\s]|上記)*(?:上記)?(?:検査・処置・処方には|商品については診察なし)/;
const editedLabel = /[\d０-９]\s*(?:mm|㎜|個)?(?:まで)?\s*[→⇒]/i;

function layoutFor(grid: string[][]): Layout[] {
  return ([["public", 0, 0], ["original", 1, 3]] as const).flatMap(([profile, column, header]) => {
    const cells = Array.from({ length: 3 }, (_, index) => normalize(grid[header]?.[column + index] ?? ""));
    const key = JSON.stringify(cells);
    const kind = key === JSON.stringify(generalHeader) ? "general" :
      key === JSON.stringify(cosmeticsHeader) ? "cosmetics" : null;
    return kind ? [{ kind, column, header, profile }] : [];
  });
}

export function openWorkbook(bytes: Uint8Array, decisions: Record<number, CellDecision> = {}) {
  const parts = readArchive(bytes);
  const strings = parts["xl/sharedStrings.xml"]
    ? nodes(xml(parts["xl/sharedStrings.xml"]), "si").map(richText) : [];

  const candidates = sheets(parts).flatMap(({ name, path }) => {
    const sheet = xml(parts[path]);
    const grid: string[][] = [];
    const marks = new Map<string, string>();
    const hiddenRows = new Set<number>();
    for (const row of nodes(sheet, "row")) {
      const index = Number(row.getAttribute("r"));
      if (!Number.isSafeInteger(index) || index < 1 || index > 600 || grid[index - 1]) {
        throw new Error("Excelの行範囲を確認してください（最大600行目）。");
      }
      grid[index - 1] = [];
      if (["1", "true"].includes(row.getAttribute("hidden") ?? "")) hiddenRows.add(index);
      for (const cell of nodes(row, "c")) {
        const ref = cell.getAttribute("r") ?? "";
        if (!/^[A-D]\d+$/.test(ref)) continue;
        if (Number(ref.slice(1)) !== index || nodes(cell, "f").length || cell.getAttribute("t") === "e") {
          marks.set(ref, "数式またはセルエラー");
          continue;
        }
        const value = nodes(cell, "v")[0]?.textContent ?? "";
        const type = cell.getAttribute("t");
        const content = type === "s" ? strings[Number(value)] :
          type === "inlineStr" ? (nodes(cell, "is")[0] ? richText(nodes(cell, "is")[0]) : "") : value;
        if (typeof content !== "string" || content.length > 1000) throw new Error(`${ref} の内容を確認してください。`);
        grid[index - 1][ref.charCodeAt(0) - 65] = content.trim();
      }
    }
    return layoutFor(grid)
      .filter(({ header }) => !internal.test(name) && !grid.slice(0, header).some((row) =>
        row?.some((value) => internal.test(value))))
      .map((layout) => ({ name, sheet, grid, marks, hiddenRows, ...layout }));
  });
  const flatGeneral = candidates.filter(({ kind, profile }) => kind === "general" && profile === "public");
  const selected = candidates.filter(({ kind, profile }) =>
    kind !== "general" || profile === "public" || !flatGeneral.length);
  if (selected.length !== 1) {
    throw new Error("公開用の価格表を1件に特定できません。一般または化粧品のExcelを選択してください。");
  }
  const { kind, column, header, profile, grid, marks, hiddenRows, sheet, name } = selected[0];
  if (hiddenRows.has(header + 1) || nodes(sheet, "col").some((col) =>
    ["1", "true"].includes(col.getAttribute("hidden") ?? "") &&
    Number(col.getAttribute("min")) <= column + 3 && Number(col.getAttribute("max")) >= column + 1)) {
    throw new Error("公開用の列または見出し行が非表示です。");
  }
  const reviews: CellReview[] = [];
  const projected = [kind === "general" ? generalHeader : cosmeticsHeader];
  let reachedFooter = false;
  for (let index = header + 1; index < grid.length; index++) {
    const row = index + 1;
    const original = grid[index] ?? [];
    let [group, label, amount] = Array.from({ length: 3 }, (_, c) => original[c + column] ?? "");
    projected.push([]);
    if (reachedFooter) continue;
    if (profile === "original" && footer.test(normalize(label || amount))) {
      reachedFooter = true;
      continue;
    }
    const refs = Array.from({ length: 3 }, (_, c) => String.fromCharCode(65 + c + column) + row);
    if (refs.some((ref) => marks.has(ref))) throw new Error(`${row} 行目の公開対象セルに数式またはエラーがあります。`);
    if (!group && !label && !amount) continue;
    const decision = decisions[row];
    if (hiddenRows.has(row) || internal.test([group, label, amount].join(" ")) || decision?.exclude) {
      // A hidden or internal heading must not supply the category for later public rows.
      if (group && !hiddenRows.has(row) && !internal.test(group)) projected[projected.length - 1] = [group];
      else if (group) throw new Error(`${row} 行目の非公開の分類見出しの範囲を特定できません。`);
      continue;
    }
    if (kind === "cosmetics" && /^(?:[（(]\s*)?在庫分限り/.test(amount)) {
      amount = amount.replace(/^(?:[（(]\s*)?在庫分限り(?:\s*[）)])?\s*/, "");
      if (!label.includes("在庫分限り")) label += " 在庫分限り";
    }
    const canSetLabel = editedLabel.test(label);
    const canSetPrice = Boolean(amount && !parseAmount(amount));
    const unknownNote = !amount && Boolean(label) && !publicNotes.has(normalize(label));
    if (unknownNote || !label && amount) {
      reviews.push({ row, cell: refs[1], reason: "公開済みの注記に一致しないため、この行を公開対象外にできます。", canSetPrice: false, canSetLabel: false });
      continue;
    }
    if ((canSetPrice && !parseAmount(decision?.amount ?? "")) ||
        (canSetLabel && (!decision?.label?.trim() || internal.test(decision.label) || editedLabel.test(decision.label)))) {
      reviews.push({ row, cell: canSetPrice ? refs[2] : refs[1],
        reason: "改定メモを含みます。公開する値を入力するか、行を除外してください。",
        canSetPrice, canSetLabel, label, originalPrice: amount });
      continue;
    }
    projected[projected.length - 1] = [group, canSetLabel ? decision!.label!.trim() : label,
      canSetPrice ? decision!.amount! : amount];
  }
  if (reviews.length) return { kind, name, reviews, rows: [] };
  const rows = readRows(projected, kind).map((row) => ({ ...row, sourceRow: row.sourceRow + header }));
  return { kind, name, reviews, rows };
}
