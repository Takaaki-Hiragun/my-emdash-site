import { DOMParser, XMLSerializer, type Document, type Element } from "@xmldom/xmldom";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import type { PriceKind, PriceRow } from "./model.ts";
import { readRows } from "./model.ts";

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

export function listSheets(bytes: Uint8Array) {
  return sheets(readArchive(bytes)).map(({ name }) => name);
}

export function openWorkbook(bytes: Uint8Array, sheet: string, kind: PriceKind) {
  const parts = readArchive(bytes);
  const selected = sheets(parts).find(({ name }) => name === sheet);
  if (!selected) throw new Error("表示されている公開用シートを選択してください。");
  const doc = xml(parts[selected.path]);
  if (nodes(doc, "mergeCell").length) throw new Error("結合セルのない公開用シートを選択してください。");
  const strings = parts["xl/sharedStrings.xml"]
    ? nodes(xml(parts["xl/sharedStrings.xml"]), "si").map(richText) : [];
  const grid: string[][] = [];
  const sourceRows = new Map<number, Element>();
  for (const row of nodes(doc, "row")) {
    const index = Number(row.getAttribute("r"));
    if (!Number.isSafeInteger(index) || index < 1 || index > 301 || sourceRows.has(index)) {
      throw new Error("公開用シートの行範囲を確認してください（最大300行）。");
    }
    sourceRows.set(index, row);
    grid[index - 1] = [];
    for (const cell of nodes(row, "c")) {
      const at = /^[A-D]([1-9]\d*)$/.exec(cell.getAttribute("r") ?? "");
      const ref = cell.getAttribute("r") ?? "";
      if (!at) {
        if (nodes(cell, "v").length || nodes(cell, "is").length || nodes(cell, "f").length)
          throw new Error(`${ref} に公開用の列範囲外のデータがあります。`);
        continue;
      }
      if (Number(at[1]) !== index || nodes(cell, "f").length || cell.getAttribute("t") === "e") {
        throw new Error(`${ref} に数式、セルエラー、または不正なセル参照があります。`);
      }
      const value = nodes(cell, "v")[0]?.textContent ?? "";
      const type = cell.getAttribute("t");
      const content = type === "s" ? strings[Number(value)] :
        type === "inlineStr" ? (nodes(cell, "is")[0] ? richText(nodes(cell, "is")[0]) : "") : value;
      if (typeof content !== "string" || content.length > 1000) throw new Error(`${ref} の内容を確認してください。`);
      grid[index - 1][ref.charCodeAt(0) - 65] = content.trim();
    }
    if ((row.getAttribute("hidden") === "1" || row.getAttribute("hidden") === "true") &&
        grid[index - 1].some(Boolean)) throw new Error(`${index} 行目が非表示です。公開対象を確認してください。`);
  }
  const populated = Array.from({ length: grid.length }, (_, index) => grid[index] ?? []);
  const rows = readRows(populated, kind);

  return {
    rows,
    withIds(identified: PriceRow[]) {
      const worksheet = doc.documentElement!;
      const sheetData = nodes(doc, "sheetData")[0];
      let cols = nodes(doc, "cols")[0];
      if (!cols) {
        cols = doc.createElementNS(sheetsNs, "cols");
        worksheet.insertBefore(cols, sheetData);
      }
      let idColumn = nodes(cols, "col").find((node) => node.getAttribute("min") === "4" && node.getAttribute("max") === "4");
      if (!idColumn) {
        const covering = nodes(cols, "col").find((node) =>
          Number(node.getAttribute("min")) <= 4 && Number(node.getAttribute("max")) >= 4);
        idColumn = doc.createElementNS(sheetsNs, "col");
        if (covering) {
          const min = Number(covering.getAttribute("min"));
          const max = Number(covering.getAttribute("max"));
          if (min < 4) {
            const before = covering.cloneNode(true) as Element;
            before.setAttribute("max", "3");
            cols.insertBefore(before, covering);
          }
          cols.insertBefore(idColumn, covering);
          if (max > 4) covering.setAttribute("min", "5");
          else cols.removeChild(covering);
        } else {
          cols.insertBefore(idColumn, nodes(cols, "col").find((node) => Number(node.getAttribute("min")) > 4) ?? null);
        }
        idColumn.setAttribute("min", "4");
        idColumn.setAttribute("max", "4");
        idColumn.setAttribute("width", "14");
      }
      idColumn.setAttribute("hidden", "1");
      const dimension = nodes(doc, "dimension")[0];
      const ref = dimension?.getAttribute("ref") ?? "";
      if (/^A1:[A-C]\d+$/.test(ref)) dimension.setAttribute("ref", ref.replace(/:[A-C]/, ":D"));

      const ids = new Map([[1, "item_id"], ...identified.map((row): [number, string] => [row.sourceRow, row.id])]);
      for (const [number, row] of sourceRows) {
        const address = `D${number}`;
        const existing = nodes(row, "c").find((c) => c.getAttribute("r") === address);
        if (existing) row.removeChild(existing);
        const id = ids.get(number);
        if (!id) continue;
        const cell = doc.createElementNS(sheetsNs, "c");
        cell.setAttribute("r", address);
        cell.setAttribute("t", "inlineStr");
        const is = doc.createElementNS(sheetsNs, "is");
        const t = doc.createElementNS(sheetsNs, "t");
        t.appendChild(doc.createTextNode(id));
        is.appendChild(t);
        cell.appendChild(is);
        row.insertBefore(cell, nodes(row, "c").find((c) => !/^[A-D]\d+$/.test(c.getAttribute("r") ?? "")) ?? null);
      }
      parts[selected.path] = strToU8(new XMLSerializer().serializeToString(doc));
      return zipSync(parts);
    },
  };
}
