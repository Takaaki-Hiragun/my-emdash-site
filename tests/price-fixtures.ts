import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
export const publicGrid = JSON.parse(readFileSync(new URL("./public-prices.json", import.meta.url), "utf8")) as Record<"general" | "cosmetics", string[][]>;
export const juneGrid = publicGrid.general.filter((_, index) => ![39, 40, 41, 42].includes(index));
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relation = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function fixtureWorkbook(grid: string[][]) {
  const rows = grid.map((values, index) => {
    const number = index + 1;
    const cells = values.map((value, col) => value ?
      `<c r="${String.fromCharCode(65 + col)}${number}" t="inlineStr"><is><t>${escape(value)}</t></is></c>` : "").join("");
    return `<row r="${number}">${cells}</row>`;
  }).join("");
  return zipSync({
    "xl/workbook.xml": strToU8(`<workbook xmlns="${main}" xmlns:r="${relation}"><sheets><sheet name="Sheet2" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${main}"><dimension ref="A1:C${grid.length}"/><sheetData>${rows}</sheetData></worksheet>`),
  });
}
