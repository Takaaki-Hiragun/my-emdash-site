import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compareRows, isPriceBook, matchRows, parseAmount, readRows } from "../src/plugins/prices/model.ts";
import { createPlugin } from "../src/plugins/prices/plugin.ts";
import { openWorkbook } from "../src/plugins/prices/workbook.ts";
import { treatments, treatmentPriceRows } from "../src/plugins/prices/treatments.ts";
import { publicGrid, juneGrid, fixtureWorkbook } from "./price-fixtures.ts";

const counts = (delta: ReturnType<typeof compareRows>) =>
  [delta.added.length, delta.changed.length, delta.removed.length];
const book = (kind: "general" | "cosmetics") => matchRows(readRows(publicGrid[kind], kind), [], kind).rows;

test("公開用Excelの96価格行をIDなしで照合する", () => {
  for (const kind of ["general", "cosmetics"] as const) {
    const original = openWorkbook(fixtureWorkbook(publicGrid[kind]));
    assert.equal(original.kind, kind);
    assert.equal(original.rows.filter((row) => row.kind === "price").length, kind === "general" ? 62 : 34);
    assert.ok(original.rows.every((row) => row.id === ""));
    const previous = book(kind);
    const result = matchRows(original.rows, previous, kind);
    assert.deepEqual(result.reviews, []);
    assert.deepEqual(result.rows, previous);
  }
});

test("6月から7月への価格差分はボトックス注射3件の追加だけ", () => {
  const old = matchRows(readRows(juneGrid, "general"), [], "general").rows;
  const next = matchRows(openWorkbook(fixtureWorkbook(publicGrid.general)).rows, old, "general");
  assert.deepEqual(next.reviews, []);
  const diff = compareRows(old, next.rows);
  assert.deepEqual(counts(diff), [3, 0, 0]);
  assert.deepEqual(diff.added.map((row) => row.amount), [33000, 44000, 66000]);
});

test("金額変更・並べ替え・追加・削除は一意に処理し、IDを引き継ぐ", () => {
  const old = book("general");
  const rows = readRows(publicGrid.general, "general");
  const reversed = matchRows([...rows].reverse(), old, "general");
  assert.equal(reversed.reviews.length, 0);
  assert.deepEqual(reversed.rows.map(({ id }) => id), old.map(({ id }) => id).reverse());
  const changed = matchRows([{ ...rows[0], display: "4000", amount: 4000 }, ...rows.slice(1)], old, "general");
  assert.deepEqual(counts(compareRows(old, changed.rows)), [0, 1, 0]);
  assert.equal(changed.rows[0].id, old[0].id);
  const deleted = matchRows(rows.slice(1), old, "general");
  assert.deepEqual(counts(compareRows(old, deleted.rows)), [0, 0, 1]);
  const added = matchRows([...rows, { ...rows[0], sourceRow: 90, label: "新しい項目" }], old, "general");
  assert.deepEqual(counts(compareRows(old, added.rows)), [1, 0, 0]);
  for (const slug of Object.keys(treatments) as (keyof typeof treatments)[]) {
    assert.ok(treatmentPriceRows(old, slug).some((row) => row.kind === "price"));
  }
});

test("名称変更と複数候補は確認し、施術への関連付けを維持する", () => {
  const old = book("general");
  const rows = readRows(publicGrid.general, "general");
  const target = old.find((row) => row.label === "全顔")!;
  const next = rows.map((row) => row.sourceRow === target.sourceRow
    ? { ...row, label: "顔全体" } : row);
  const unresolved = matchRows(next, old, "general");
  assert.equal(unresolved.reviews.length, 1);
  assert.equal(unresolved.reviews[0].candidates[0].id, target.id);
  const resolved = matchRows(next, old, "general", { [target.sourceRow]: target.id });
  assert.deepEqual(counts(compareRows(old, resolved.rows)), [0, 1, 0]);
  assert.equal(resolved.rows.find((row) => row.id === target.id)?.treatment, "photofacial");
  const conflict = matchRows([...rows, { ...rows[0], sourceRow: 90 }], old, "general");
  assert.equal(conflict.reviews.length, 2);
});

test("化粧品原本のE列と表外は除外し、新規注記・曖昧な金額だけ確認する", () => {
  const sheet = [["タイトル"], [], [], ["", "化粧品メーカー", "商品名", "価格（税込）"],
    ["", "メーカー", "化粧水", "在庫分限り13200", "院内資料"],
    ["", "", "未知の注記", ""], ["", "", "乳液", "11000→16500"],
    ["", "", "", "＊上記商品については診察なしで受付で購入が可能です。"],
    ["", "未公開", "表の外の商品", "300"]];
  const workbook = fixtureWorkbook(sheet);
  const review = openWorkbook(workbook);
  assert.deepEqual(review.reviews.map(({ cell, canSetPrice }) => [cell, canSetPrice]), [["C6", false], ["D7", true]]);
  const resolved = openWorkbook(workbook, { 6: { exclude: true }, 7: { amount: "16500" } });
  assert.deepEqual(resolved.rows.map(({ label, amount }) => [label, amount]), [
    ["化粧水 在庫分限り", 13200], ["乳液", 16500],
  ]);
  assert.throws(() => openWorkbook(fixtureWorkbook([["院内専用"], ...sheet.slice(1)])), /特定できません/);
  assert.equal(parseAmount("0")?.amount, 0);
  assert.equal(parseAmount("27500（6回目以降22000）")?.repeatAmount, 22000);
});

const source = process.env.CLINIC_PRICE_WORKBOOKS;
test("実際の原本で96項目を照合し、6月原本の改定メモを検出する", { skip: !source }, () => {
  const load = (name: string) => openWorkbook(readFileSync(join(source!, name)));
  const july = load("自費診療分価格（202607)一般.xlsx");
  const cosmetics = load("自費診療分価格（202603）化粧品.xlsx");
  for (const [kind, original, count] of [["general", july, 62], ["cosmetics", cosmetics, 34]] as const) {
    assert.deepEqual(original.reviews, []);
    const old = book(kind);
    const imported = matchRows(original.rows, old, kind);
    assert.deepEqual(imported.reviews, []);
    assert.equal(imported.rows.filter((row) => row.kind === "price").length, count);
    assert.deepEqual(counts(compareRows(old, imported.rows)), [0, 0, 0]);
  }
  const june = load("自費診療分価格（202606)一般.xlsx");
  assert.ok(june.reviews.some((row) => row.cell === "D18" && row.canSetPrice && row.canSetLabel));
  const old = matchRows(load("自費診療分価格（202606)一般_hp.xlsx").rows, [], "general").rows;
  assert.deepEqual(counts(compareRows(old, matchRows(july.rows, old, "general").rows)), [3, 0, 0]);
});

test("公開用の価格データから院内情報や未知のフィールドを拒否する", () => {
  const general = book("general");
  const valid = { general, cosmetics: book("cosmetics") };
  assert.equal(isPriceBook(valid), true);
  for (const patch of [
    { label: "スタッフ用" }, { annotation: "仕入価格 500円" },
    { supplierPrice: 500 }, { sourceDisplay: "仕入れ 500円" },
  ]) {
    assert.equal(isPriceBook({ ...valid, general: [{ ...general[0], ...patch }, ...general.slice(1)] }), false);
  }
});

test("管理者に限って価格データを保存・公開できる", async () => {
  const plugin = createPlugin();
  assert.equal(plugin.routes.workbook.permission, "plugins:manage");
  const save = plugin.hooks["content:beforeSave"]!.handler;
  const publish = plugin.hooks["content:beforePublish"]!.handler;
  const admin = { id: "admin", role: 50 };
  const editor = { id: "editor", role: 40 };
  const data = { book: { general: book("general"), cosmetics: book("cosmetics") } };
  const event = { collection: "prices", isNew: false, content: data };
  const policy = { collection: "prices", content: { data }, origin: { source: "api" as const } };
  for (const actor of [editor, undefined]) {
    await assert.rejects(() => save({ ...event, actor }, {} as never), /管理者のみ/);
    assert.equal((await publish({ ...policy, actor }, {} as never))?.cancel, true);
  }
  await assert.rejects(() => save({ ...event, actor: admin, editedBy: ["editor"] }, {} as never), /管理者のみ/);
  await save({ ...event, actor: admin, editedBy: [admin.id] }, {} as never);
  assert.equal(await publish({ ...policy, actor: admin }, {} as never), undefined);
});
