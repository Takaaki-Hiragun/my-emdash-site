import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { compareRows, identifyRows, parseAmount, readRows } from "../src/plugins/prices/model.ts";
import { openWorkbook, listSheets } from "../src/plugins/prices/workbook.ts";
import { treatments, treatmentPriceRows } from "../src/plugins/prices/treatments.ts";
import { publicGrid, juneGrid, fixtureWorkbook } from "./price-fixtures.ts";

test("公開価格96行を保持し、ID列付きExcelを再読込できる", () => {
  for (const kind of ["general", "cosmetics"] as const) {
    const input = fixtureWorkbook(publicGrid[kind]);
    assert.deepEqual(listSheets(input), ["Sheet2"]);
    const workbook = openWorkbook(input, "Sheet2", kind);
    const rows = identifyRows(workbook.rows, [], kind);
    const output = workbook.withIds(rows);
    const sheet = strFromU8(unzipSync(output)["xl/worksheets/sheet1.xml"]);
    assert.match(sheet, /<col min="4" max="4" [^>]*hidden="1"/);
    const reread = openWorkbook(output, "Sheet2", kind);
    assert.deepEqual(identifyRows(reread.rows, rows, kind), rows);
    assert.equal(rows.filter((row) => row.kind === "price").length, kind === "general" ? 62 : 34);
    assert.deepEqual(rows.map((row) => [row.label, row.display]), publicGrid[kind].slice(1)
      .filter((row) => row[1]).map((row) => row.slice(1)));
  }
});

test("6月→7月は価格行3件の追加のみで、単価表記は差分に含めない", () => {
  const baseline = identifyRows(readRows(juneGrid, "general"), [], "general");
  const revised = publicGrid.general.map((row) => [...row]);
  revised[21][2] = "1100円/回";
  revised[22][2] = "1 mmごとに1100円";
  revised[39][0] += " new!!";
  const changed = compareRows(baseline, identifyRows(readRows(revised, "general"), baseline, "general"));
  assert.equal(changed.added.length, 3);
  assert.deepEqual(changed.changed, []);
  assert.deepEqual(changed.removed, []);
  assert.deepEqual(changed.added.map((row) => row.amount), [33000, 44000, 66000]);
});

test("安定IDで名称変更と削除を識別し、重複IDを止める", () => {
  const baseline = identifyRows(readRows(publicGrid.general, "general"), [], "general");
  const next = baseline.slice(1).map((row, index) => index === 0 ? { ...row, label: "再診" } : row);
  const result = compareRows(baseline, identifyRows(next, baseline, "general"));
  assert.equal(result.removed.length, 1);
  assert.equal(result.changed.length, 1);
  assert.equal(result.added.length, 0);
  assert.throws(() => identifyRows([...next, next[0]], baseline, "general"), /重複/);
  const untracked = [{ ...baseline[0], id: "", label: "別の項目" }, ...baseline.slice(1)];
  assert.throws(() => identifyRows(untracked, baseline, "general"), /同時/);
});

test("適用条件・注記・無料項目を維持し、不確定額を拒否する", () => {
  const rows = readRows(publicGrid.general, "general");
  assert.equal(rows.filter((row) => row.kind === "note").length, 5);
  assert.ok(rows.some((row) => row.amount === 0));
  assert.equal(parseAmount("27500（6回目以降22000）")?.repeatAmount, 22000);
  assert.equal(parseAmount("1 mmごとに1100円")?.unit, "mm");
  assert.equal(parseAmount("11000→16500"), null);
  const invalid = publicGrid.general.map((row) => [...row]);
  invalid[1][2] = "11000→16500";
  assert.throws(() => readRows(invalid, "general"), /C2/);
  assert.throws(() => readRows(publicGrid.cosmetics, "general"), /見出し/);
  for (const slug of Object.keys(treatments) as (keyof typeof treatments)[]) {
    assert.ok(treatmentPriceRows(rows, slug).some((row) => row.kind === "price"));
  }
});

const source = process.env.CLINIC_PRICE_WORKBOOKS;
test("実ファイルで現行公開版と旧版差分を照合する", { skip: !source }, () => {
  const load = (filename: string, sheet: string, kind: "general" | "cosmetics") =>
    openWorkbook(readFileSync(join(source!, filename)), sheet, kind);
  const june = load("自費診療分価格（202606)一般_hp.xlsx", "Sheet3", "general");
  const july = load("自費診療分価格（202607)一般.xlsx", "Sheet2", "general");
  assert.deepEqual(july.rows.map(({ label, display }) => [label, display]),
    readRows(publicGrid.general, "general").map(({ label, display }) => [label, display]));
  const oldRows = identifyRows(june.rows, [], "general");
  const actual = compareRows(oldRows, identifyRows(july.rows, oldRows, "general"));
  assert.deepEqual([actual.added.length, actual.changed.length, actual.removed.length], [3, 0, 0]);
  const pairs = [
    ["general", load("自費診療分価格（202607)一般_hp.xlsx", "Sheet2", "general")],
    ["cosmetics", load("自費診療分価格（202603）化粧_hp2.xlsx", "Sheet2", "cosmetics")],
  ] as const;
  for (const [kind, workbook] of pairs) {
    assert.deepEqual(workbook.rows, readRows(publicGrid[kind], kind));
  }
});
