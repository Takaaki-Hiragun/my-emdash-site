import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { formatPriceDisplay } from "../src/utils/price-presentation.ts";
import { fixtureWorkbook, juneGrid, publicGrid } from "./price-fixtures.ts";

const origin = process.env.PRICE_TEST_ORIGIN ?? "http://127.0.0.1:4387";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const admin = origin + "/_emdash/admin/plugins/clinic-prices/import";
const browser = await chromium.launch(process.env.PRICE_TEST_CHROME
  ? { executablePath: process.env.PRICE_TEST_CHROME } : {});
const context = await browser.newContext();
const page = await context.newPage();
page.setDefaultTimeout(15_000);
page.on("pageerror", (error) => console.error("Browser error:", error.message));
page.on("dialog", (dialog) => { void dialog.accept(); });
const source = process.env.CLINIC_PRICE_WORKBOOKS;
async function upload(grid: string[][], filename: string, useFixture = false) {
  await page.getByLabel("ファイル").setInputFiles({
    name: filename, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: source && !useFixture ? readFileSync(join(source, filename)) : Buffer.from(fixtureWorkbook(grid)),
  });
  await page.getByRole("button", { name: "差分を確認" }).click();
}

async function publish() {
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await page.getByText("価格表を公開しました。", { exact: true }).waitFor();
}
async function priceCounts(general: number) {
  const visitor = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });
  try {
    const publicPage = await visitor.newPage();
    const navigation = publicPage.getByRole("navigation", { name: "価格表の分類" });
    const fullFace = publicPage.getByRole("rowheader", { name: "全顔", exact: true }).locator("..");
    assert.equal((await publicPage.goto(origin + "/uninsured/price-list/"))?.status(), 200);
    assert.equal(await publicPage.locator("#general-price + div tr[data-price-id]").count(), general);
    assert.equal(await publicPage.locator("#cosmetics-price + div tr[data-price-id]").count(), 34);
    if (general === 62) {
      await publicPage.setViewportSize({ width: 1280, height: 850 });
      for (const kind of ["general", "cosmetics"] as const) {
        const amounts = await publicPage.locator(`#${kind}-price + div tr[data-price-id] td`).allInnerTexts();
        assert.deepEqual(amounts, publicGrid[kind].slice(1).filter((row) => row[2]).map((row) => formatPriceDisplay(row[2])));
      }
      assert.equal(await navigation.getByRole("link", { name: "フォトフェイシャル", exact: true }).count(), 1);
      assert.equal(await navigation.getByText("個別の分類", { exact: true }).isVisible(), false);
      assert.equal(await publicPage.locator(".price-tax").first().evaluate((node) => getComputedStyle(node).display), "inline");
      for (const width of [430, 390, 320]) {
        await publicPage.setViewportSize({ width, height: 720 });
        assert.equal(await fullFace.locator(".price-mobile").isVisible(), true);
        assert.equal(await fullFace.locator(".price-desktop").isVisible(), false);
        assert.deepEqual(await fullFace.locator(".price-yen:visible").allInnerTexts(), ["27,500円", "22,000円"]);
        assert.equal(await publicPage.locator(".price-tax").first().evaluate((node) => getComputedStyle(node).display), "block");
        assert.equal(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth &&
          [...document.querySelectorAll(".price-table-scroll")].every((table) => table.scrollWidth <= table.clientWidth)), true);
      }
    }
    assert.equal(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.equal(await publicPage.getByRole("columnheader", { name: /価格\s*（税込・円）/ }).count(), 2);
    const display = await publicPage.locator("tr[data-price-id]").first().evaluate((row) => ({
      alignment: getComputedStyle(row.querySelector("td")!).textAlign,
      weight: getComputedStyle(row.querySelector("th")!).fontWeight,
    }));
    assert.deepEqual(display, { alignment: "right", weight: "400" });
    assert.equal(await publicPage.locator(".price-group th").first().evaluate((node) => getComputedStyle(node).fontWeight), "700");
    assert.deepEqual(await navigation.getByRole("link").allInnerTexts(), ["一般", "化粧品"]);
    await navigation.getByRole("link", { name: "化粧品", exact: true }).click();
    assert.equal(new URL(publicPage.url()).hash, "#cosmetics-price");
    await navigation.getByText("個別の分類", { exact: true }).press("Enter");
    const targets = await navigation.getByRole("link")
      .evaluateAll((links) => links.map((link) => document.getElementById(link.getAttribute("href")!.slice(1))?.id));
    assert.ok(targets.length > 10 && targets.every(Boolean));
    await navigation.getByRole("link", { name: "フォトフェイシャル", exact: true }).click();
    assert.match(new URL(publicPage.url()).hash, /^#general-price-group-/);
    const price = await publicPage.locator("#general-price + div tr[data-price-id]").filter({
      has: publicPage.getByRole("rowheader", { name: "全顔", exact: true }),
    }).getAttribute("data-price-id");
    assert.ok(price);
    for (const [slug, count] of [["photofacial", 9], ["qsw-ruby", 4], ["correction-incurvated-nails", 5]] as const) {
      assert.equal((await publicPage.goto(origin + "/uninsured/" + slug + "/"))?.status(), 200);
      assert.equal(await publicPage.locator("tr[data-price-id]").count(), count);
      if (slug === "photofacial") {
        const linked = publicPage.locator(`tr[data-price-id="${price}"]`);
        assert.deepEqual(await linked.locator(".price-yen:visible").allInnerTexts(), ["27,500円", "22,000円"]);
        if (general === 62) {
          await publicPage.setViewportSize({ width: 1280, height: 850 });
          assert.equal(await linked.locator("td").innerText(), "27,500（6回目以降22,000）");
          await publicPage.setViewportSize({ width: 320, height: 720 });
        }
      }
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
  await upload(juneGrid, "自費診療分価格（202606)一般_hp.xlsx");
  await page.getByText(/対象の価格表 一般/).waitFor();
  await upload(publicGrid.cosmetics, "自費診療分価格（202603）化粧品.xlsx");
  await page.getByText(/対象の価格表 化粧品/).waitFor();
  await publish();
  await priceCounts(59);
  const current = async () => (await (await context.request.get(origin + "/_emdash/api/content/prices/current")).json()).data.item;
  const june = (await current()).liveRevisionId;
  assert.ok(june);

  await upload(publicGrid.general, "自費診療分価格（202607)一般.xlsx");
  await page.getByText("一般 — 追加 3、変更 0、削除 0", { exact: true }).waitFor();
  assert.equal(await page.getByRole("group", { name: "確認が必要な行" }).count(), 0);
  await priceCounts(59);
  await publish();
  await priceCounts(62);
  const july = (await current()).liveRevisionId;

  const renamed = publicGrid.general.map((row) => row[1] === "全顔"
    ? [row[0], "顔全体", "27600（6回目以降22000）"] : row);
  await upload(renamed, "名称と価格の変更.xlsx", true);
  const selection = page.getByRole("combobox", { name: /行の照合先/ });
  await selection.waitFor();
  assert.equal(await page.getByRole("button", { name: "公開", exact: true }).count(), 0);
  const match = selection.locator("option").filter({ hasText: "フォトフェイシャル / 全顔 /" });
  await selection.selectOption((await match.getAttribute("value"))!);
  await page.getByRole("button", { name: "確認結果を反映" }).click();
  await page.getByText("一般 — 追加 0、変更 1、削除 0", { exact: true }).waitFor();
  await publish();
  const reader = await browser.newContext();
  try {
    const detail = await reader.newPage();
    for (const path of ["/uninsured/price-list/", "/uninsured/photofacial/"]) {
      await detail.goto(origin + path);
      assert.equal(await detail.getByRole("rowheader", { name: "顔全体", exact: true })
        .locator("..").getByText("27,600（6回目以降22,000）", { exact: true }).count(), 1);
      assert.equal(await detail.getByText("サンプル1回分", { exact: false }).count(), 0);
    }
  } finally { await reader.close(); }

  await page.getByLabel("復元する版").selectOption(june);
  await page.getByRole("button", { name: "復元プレビュー" }).click();
  await page.getByText("一般 — 追加 0、変更 1、削除 3", { exact: true }).waitFor();
  await publish();
  await priceCounts(59);
  await page.getByLabel("復元する版").selectOption(july);
  await page.getByRole("button", { name: "復元プレビュー" }).click();
  await page.getByText("一般 — 追加 3、変更 0、削除 0", { exact: true }).waitFor();
  await publish();
  await priceCounts(62);
  console.log("原本の取り込み・差分・名称確認・公開・施術詳細の反映・復元と320pxの表示を確認");
} catch (error) {
  console.error("URL:", page.url());
  console.error((await page.locator("body").innerText()).slice(-2200));
  throw error;
} finally {
  await browser.close();
}
