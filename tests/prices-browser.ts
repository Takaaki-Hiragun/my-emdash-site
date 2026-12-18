import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { unzipSync, strFromU8 } from "fflate";
import { formatPriceDisplay } from "../src/utils/price-presentation.ts";
import { fixtureWorkbook, juneGrid, publicGrid } from "./price-fixtures.ts";

const origin = process.env.PRICE_TEST_ORIGIN ?? "http://127.0.0.1:4387";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const admin = origin + "/_emdash/admin/plugins/clinic-prices/import";
const browser = await chromium.launch(process.env.PRICE_TEST_CHROME
  ? { executablePath: process.env.PRICE_TEST_CHROME } : {});
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(15_000);
page.on("pageerror", (error) => console.error("Browser error:", error.message));
page.on("dialog", (dialog) => { void dialog.accept(); });
const source = process.env.CLINIC_PRICE_WORKBOOKS;
const outputs = process.env.PRICE_TEST_OUTPUTS;
if (outputs) mkdirSync(outputs, { recursive: true });

async function downloadIds() {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "ID付きExcelを保存" }).click();
  const file = await pending;
  if (outputs) await file.saveAs(join(outputs, file.suggestedFilename()));
  return file;
}

async function upload(kind: "general" | "cosmetics", grid: string[][], filename: string, sheet: string) {
  await page.getByLabel("価格表", { exact: true }).selectOption(kind);
  await page.getByLabel("ファイル").setInputFiles({
    name: filename, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: source ? readFileSync(join(source, filename)) : Buffer.from(fixtureWorkbook(grid)),
  });
  await page.getByLabel("シート", { exact: true }).selectOption(source ? sheet : "Sheet2");
  await page.getByRole("button", { name: "差分を確認" }).click();
  await page.getByRole("button", { name: "ID付きExcelを保存" }).waitFor();
}
async function save() {
  await page.getByRole("button", { name: "下書き保存" }).click();
  await page.getByText("下書きを保存しました。", { exact: true }).waitFor();
}
async function publish() {
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await page.getByText("価格表を公開しました。", { exact: true }).waitFor();
}
async function priceCounts(general: number) {
  const visitor = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });
  try {
    const publicPage = await visitor.newPage();
    assert.equal((await publicPage.goto(origin + "/uninsured/price-list/"))?.status(), 200);
    assert.equal(await publicPage.locator("#general-price + div tr[data-price-id]").count(), general);
    assert.equal(await publicPage.locator("#cosmetics-price + div tr[data-price-id]").count(), 34);
    if (general === 62) {
      for (const kind of ["general", "cosmetics"] as const) {
        const amounts = await publicPage.locator(`#${kind}-price + div tr[data-price-id] td`).allTextContents();
        assert.deepEqual(amounts, publicGrid[kind].slice(1).filter((row) => row[2]).map((row) => formatPriceDisplay(row[2])));
      }
    }
    assert.equal(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.equal(await publicPage.getByRole("columnheader", { name: "価格（税込・円）" }).count(), 2);
    const display = await publicPage.locator("tr[data-price-id]").first().evaluate((row) => ({
      alignment: getComputedStyle(row.querySelector("td")!).textAlign,
      weight: getComputedStyle(row.querySelector("th")!).fontWeight,
    }));
    assert.deepEqual(display, { alignment: "right", weight: "400" });
    assert.equal(await publicPage.locator(".price-group th").first().evaluate((node) => getComputedStyle(node).fontWeight), "700");
    const targets = await publicPage.getByRole("navigation", { name: "価格表の分類" }).getByRole("link")
      .evaluateAll((links) => links.map((link) => document.getElementById(link.getAttribute("href")!.slice(1))?.id));
    assert.ok(targets.length > 10 && targets.every(Boolean));
    await publicPage.getByRole("navigation", { name: "価格表の分類" }).getByRole("link", { name: "フォトフェイシャル", exact: true }).click();
    assert.match(new URL(publicPage.url()).hash, /^#general-price-group-/);
    const price = await publicPage.locator("#general-price + div tr[data-price-id]").filter({
      has: publicPage.getByRole("rowheader", { name: "全顔", exact: true }),
    }).getAttribute("data-price-id");
    assert.ok(price);
    for (const [slug, count] of [["photofacial", 9], ["qsw-ruby", 4], ["correction-incurvated-nails", 5]] as const) {
      assert.equal((await publicPage.goto(origin + "/uninsured/" + slug + "/"))?.status(), 200);
      assert.equal(await publicPage.locator("tr[data-price-id]").count(), count);
      if (slug === "photofacial") assert.equal(await publicPage.locator(`tr[data-price-id="${price}"]`).count(), 1);
      assert.equal(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    }
  } finally {
    await visitor.close();
  }
}

try {
  const setup = await context.request.get(origin + "/_emdash/api/setup/dev-bypass?content=0");
  assert.ok(setup.ok(), await setup.text());
  await page.goto(admin);
  const dismiss = page.getByRole("button", { name: /^(閉じる|はじめる|Get started|Dismiss)$/i });
  const heading = page.getByRole("heading", { name: "価格表の取り込み", exact: true });
  await heading.or(dismiss.first()).first().waitFor({ timeout: 25_000 });
  if (await dismiss.first().isVisible()) await dismiss.first().click();
  await heading.waitFor();
  await upload("general", juneGrid, "自費診療分価格（202606)一般_hp.xlsx", "Sheet3");
  await save();
  await upload("cosmetics", publicGrid.cosmetics, "自費診療分価格（202603）化粧_hp2.xlsx", "Sheet2");
  if (outputs) await downloadIds();
  await save();
  if (await page.getByRole("button", { name: "公開", exact: true }).isVisible()) await publish();
  await priceCounts(59);
  const current = await context.request.get(origin + "/_emdash/api/content/prices/current");
  const oldRevision = (await current.json()).data.item.liveRevisionId;
  assert.ok(oldRevision);

  await upload("general", publicGrid.general, "自費診療分価格（202607)一般.xlsx", "Sheet2");
  await page.getByText("一般 — 追加 3、変更 0、削除 0", { exact: true }).waitFor();
  const downloaded = await downloadIds();
  const output = unzipSync(readFileSync((await downloaded.path())!));
  assert.match(Object.entries(output).filter(([name]) => /worksheets\/[^/]+\.xml$/.test(name))
    .map(([, contents]) => strFromU8(contents)).join(), /<col min="4" max="4" [^>]*hidden="1"/);
  assert.match(downloaded.suggestedFilename(), /_ID付き\.xlsx$/);
  await save();
  await priceCounts(59);
  await publish();
  await priceCounts(62);

  await page.getByLabel("復元する版").selectOption(oldRevision);
  await page.getByRole("button", { name: "復元プレビュー" }).click();
  await page.getByText("一般 — 追加 0、変更 0、削除 3", { exact: true }).waitFor();
  await save();
  await priceCounts(62);
  await publish();
  await priceCounts(59);
  // Leave the disposable site displaying the current version after exercising rollback.
  await upload("general", publicGrid.general, "自費診療分価格（202607)一般.xlsx", "Sheet2");
  if (outputs) await downloadIds();
  await save();
  await publish();
  await priceCounts(62);
  console.log("管理画面の取り込み・ID配布・差分・プレビュー・公開・復元と320pxの公開表示を確認");
} catch (error) {
  console.error("URL:", page.url());
  console.error((await page.locator("body").innerText()).slice(-2200));
  throw error;
} finally {
  await browser.close();
}
