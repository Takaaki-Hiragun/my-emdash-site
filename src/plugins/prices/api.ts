import { apiFetch } from "emdash/plugin-utils";
import { emptyBook, isPriceBook } from "./model.ts";
import type { PriceBook } from "./model.ts";

export type Entry = { id: string; data: { book?: PriceBook; source?: Record<string, string> }; status: string; liveRevisionId?: string; draftRevisionId?: string };
export type EntryResponse = { item: Entry; _rev: string };
export type Revision = { id: string; createdAt: string; data?: Entry["data"] };
const collection = "/_emdash/api/content/prices";
const current = collection + "/current";
const revisions = (id: string) => "/_emdash/api/revisions/" + encodeURIComponent(id);

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(url, init);
  const json = await response.json() as { success: boolean; data?: T; error?: { message: string } };
  if (!response.ok || !json.success) {
    throw new ApiError(json.error?.message ?? "操作に失敗しました。", response.status);
  }
  return json.data as T;
}
const send = (method: string, contents: object) => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(contents),
});

export async function loadPrices() {
  try {
    return await request<EntryResponse>(current);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function requireBook(value: unknown) {
  if (value === undefined) return emptyBook;
  if (!isPriceBook(value)) throw new Error("保存済みの価格表の形式を確認してください。");
  return value;
}

export async function saveDraft(currentEntry: EntryResponse | null, book: PriceBook, source: Record<string, string>) {
  if (!isPriceBook(book)) throw new Error("価格表の形式を確認してください。");
  const data = { title: "自由診療価格表", book, source };
  if (currentEntry) {
    if (!currentEntry._rev) throw new Error("版を取得できませんでした。画面を読み直してください。");
    return request<EntryResponse>(collection + "/" + encodeURIComponent(currentEntry.item.id),
      send("PUT", { _rev: currentEntry._rev, data }));
  }
  return request<EntryResponse>(collection, send("POST", { slug: "current", status: "draft", data }));
}
export function publishDraft(currentEntry: EntryResponse) {
  if (!currentEntry._rev) throw new Error("版を取得できませんでした。画面を読み直してください。");
  return request<EntryResponse>(collection + "/" + encodeURIComponent(currentEntry.item.id) + "/publish",
    send("POST", { _rev: currentEntry._rev }));
}
export function history(entry: EntryResponse) {
  return request<{ items: Revision[] }>(
    collection + "/" + encodeURIComponent(entry.item.id) + "/revisions?limit=30");
}
export function readRevision(id: string) {
  return request<{ item: Revision }>(revisions(id));
}
