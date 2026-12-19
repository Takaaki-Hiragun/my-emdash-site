import { ContentSaveRejectedError, definePlugin, definePluginRoute } from "emdash";
import { matchRows, isPriceBook } from "./model.ts";
import { maxWorkbookBytes, openWorkbook, type CellDecision } from "./workbook.ts";

const adminEntry = "@clinic-prices/admin";
const page = { path: "/import", label: "価格表の取り込み", icon: "table" };

export function createPlugin() {
  return definePlugin({
    id: "clinic-prices",
    version: "0.1.0",
    admin: { entry: adminEntry, pages: [page] },
    capabilities: ["content:write", "hooks.content-policy:register"],
    hooks: {
      "content:beforeSave": async ({ collection, content }) => {
        if (collection === "prices" && "book" in content && !isPriceBook(content.book)) {
          throw new ContentSaveRejectedError("価格表のデータ形式が正しくありません。");
        }
      },
      "content:beforePublish": async ({ collection, content }) => {
        if (collection !== "prices") return;
        const data = content.data;
        const book = data && typeof data === "object" && "book" in data ? data.book : null;
        if (!isPriceBook(book) || !book.general.some((row) => row.kind === "price") ||
            !book.cosmetics.some((row) => row.kind === "price")) {
          return { cancel: true, reason: "一般・化粧品の両方に価格行が必要です。" };
        }
      },
    },
    routes: {
      workbook: definePluginRoute({
        methods: ["POST"],
        permission: "content:edit_any",
        request: { body: "form-data", maxBytes: 1_500_000 },
        async handler(ctx) {
          const files = ctx.input.entries.filter((part) => part.name === "workbook" && part.kind === "file");
          const file = files[0];
          const field = (name: string) => ctx.input.entries.find((part) => part.name === name && part.kind === "text");
          const baseline = field("baseline");
          const decisions = field("decisions");
          const choices = field("choices");
          try {
            if (files.length !== 1 || file?.kind !== "file" || !/\.xlsx$/i.test(file.filename) ||
                file.bytes.length > maxWorkbookBytes) throw new Error("900 KB以内の .xlsx を1件選択してください。");
            const previous: unknown = baseline?.kind === "text" ? JSON.parse(baseline.value) : null;
            if (!isPriceBook(previous)) throw new Error("比較対象の価格表を読み直してください。");
            const reviewed: Record<number, CellDecision> = decisions?.kind === "text" ? JSON.parse(decisions.value) : {};
            const selected: Record<number, string> = choices?.kind === "text" ? JSON.parse(choices.value) : {};
            const book = openWorkbook(file.bytes, reviewed);
            const matches = book.reviews.length ? { rows: [], reviews: [] } :
              matchRows(book.rows, previous[book.kind], book.kind, selected);
            const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(file.bytes)));
            return {
              kind: book.kind, sheet: book.name, rows: matches.rows, cellReviews: book.reviews,
              matchReviews: matches.reviews,
              hash: Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join(""),
            };
          } catch (error) {
            return { issue: error instanceof Error ? error.message : "Excelを読み取れませんでした。" };
          }
        },
      }),
    },
  });
}
