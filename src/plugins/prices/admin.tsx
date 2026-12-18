import { useEffect, useState } from "react";
import { compareRows, emptyBook, catalogTitle, isPriceKind } from "./model.ts";
import type { PriceBook, PriceKind, PriceRow } from "./model.ts";
import {
  request, loadPrices, requireBook, saveDraft, publishDraft, history, readRevision,
} from "./api.ts";
import type { EntryResponse, Revision } from "./api.ts";
import { treatments, treatmentForGroup } from "./treatments.ts";
import "./admin.css";

const endpoint = "/_emdash/api/plugins/clinic-prices/workbook";

function Rows({ rows }: { rows: PriceRow[] }) {
  return <div className="price-scroll"><table><thead><tr><th>分類</th><th>項目</th><th>税込価格</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}><td>{row.group}</td><th scope="row">{row.label}{row.annotation && <small>{row.annotation}</small>}</th><td>{row.display || "注記"}</td></tr>)}</tbody>
  </table></div>;
}
function download(encoded: string, name: string) {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))],
    { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name.replace(/\.xlsx$/i, "") + "_ID付き.xlsx" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PriceAdmin() {
  const [entry, setEntry] = useState<EntryResponse | null>(null);
  const [published, setPublished] = useState<PriceBook>(emptyBook);
  const [draft, setDraft] = useState<PriceBook | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [kind, setKind] = useState<PriceKind>("general");
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [sheet, setSheet] = useState("");
  const [candidate, setCandidate] = useState<{ book: PriceBook; source: Record<string, string>; workbook?: string; name?: string } | null>(null);
  const [revisionId, setRevisionId] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const result = await loadPrices();
    setEntry(result);
    const versions = result ? await history(result) : null;
    setRevisions(versions?.items ?? []);
    const publishedId = result?.item.liveRevisionId;
    const draftId = result?.item.draftRevisionId;
    setPublished(publishedId ? requireBook((await readRevision(publishedId)).item.data?.book) :
      result?.item.status === "published" ? requireBook(result.item.data.book) : emptyBook);
    setDraft(draftId ? requireBook((await readRevision(draftId)).item.data?.book) :
      result?.item.status === "draft" ? requireBook(result.item.data.book) : null);
    setReady(true);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setStatus("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "操作に失敗しました。"); }
    finally { setBusy(false); }
  }
  useEffect(() => { void run(refresh); }, []);

  async function workbookRequest<T>(source: File, selected?: string) {
    const form = new FormData();
    form.set("workbook", source);
    if (selected) {
      form.set("sheet", selected);
      form.set("kind", kind);
      form.set("baseline", JSON.stringify(draft ?? published));
    }
    const result = await request<T & { issue?: string }>(endpoint, { method: "POST", body: form });
    if (result.issue) throw new Error(result.issue);
    return result;
  }

  const preview = candidate?.book ?? draft;
  const differences = preview ? (["general", "cosmetics"] as const).map((type) => ({
    type, ...compareRows(published[type], preview[type]),
  })) : [];

  return <section className="price-admin">
    <h1>価格表の取り込み</h1>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    <button disabled={busy} onClick={() => void run(async () => { setCandidate(null); await refresh(); })}>保存状態を読み直す</button>
    <fieldset disabled={busy || !ready}>
      <legend>Excel</legend>
      <label>価格表 <select aria-label="価格表" value={kind} onChange={(event) => {
        if (isPriceKind(event.target.value)) setKind(event.target.value);
        setCandidate(null);
      }}><option value="general">一般</option><option value="cosmetics">化粧品</option></select></label>
      <label>ファイル <input type="file" accept=".xlsx" onChange={(event) => {
        const next = event.target.files?.[0] ?? null;
        setFile(next); setSheet(""); setSheets([]); setCandidate(null);
        if (next) void run(async () => {
          const result = await workbookRequest<{ sheets: string[] }>(next);
          setSheets(result.sheets);
          setSheet(result.sheets.includes("Sheet2") ? "Sheet2" : result.sheets[0] ?? "");
        });
      }} /></label>
      <label>シート <select aria-label="シート" value={sheet} onChange={(event) => { setSheet(event.target.value); setCandidate(null); }}>
        <option value="">選択してください</option>
        {sheets.map((name) => <option key={name} value={name}>{name}</option>)}
      </select></label>
      <button disabled={!file || !sheet} onClick={() => file && void run(async () => {
        const result = await workbookRequest<{ rows: PriceRow[]; workbook: string; hash: string }>(file, sheet);
        const book = { ...(draft ?? published), [kind]: result.rows };
        const source = { ...entry?.item.data.source, [kind]: `${file.name} / ${sheet} / SHA-256 ${result.hash}` };
        setCandidate({ book, source, workbook: result.workbook, name: file.name });
      })}>差分を確認</button>
    </fieldset>
    {preview && <section aria-label="価格表プレビュー">
      <h2>公開前プレビュー</h2>
      {differences.map(({ type, added, changed, removed }) => <details key={type} open={Boolean(added.length || changed.length || removed.length)}>
        <summary>{catalogTitle[type]} — 追加 {added.length}、変更 {changed.length}、削除 {removed.length}</summary>
        <ul>{added.map((row) => <li key={row.id}>追加 · {row.label} · {row.display} · {row.sourceRow}行</li>)}
          {changed.map(({ old, next }) => <li key={next.id}>変更 · {old.group} / {old.label} / {old.display} → {next.group} / {next.label} / {next.display} · {next.sourceRow}行</li>)}
          {removed.map((row) => {
            const detail = row.treatment ?? treatmentForGroup(row.group);
            return <li key={row.id}>削除 · {row.group} / {row.label} · {row.display}
              {detail && <span> · 掲載先 <a href={`/uninsured/${detail}/`} target="_blank" rel="noreferrer">{treatments[detail].title}</a></span>}
            </li>;
          })}</ul>
        <Rows rows={preview[type]} />
      </details>)}
      {candidate?.workbook && candidate.name &&
        <button onClick={() => download(candidate.workbook!, candidate.name!)}>ID付きExcelを保存</button>}
      {candidate && <button disabled={busy} onClick={() => void run(async () => {
        await saveDraft(entry, candidate.book, candidate.source);
        setCandidate(null); await refresh(); setStatus("下書きを保存しました。");
      })}>下書き保存</button>}
      {!candidate && draft && entry && <button disabled={busy || !draft.general.length || !draft.cosmetics.length}
        onClick={() => void run(async () => {
          if (!window.confirm("確認した価格表を公開しますか？")) return;
          await publishDraft(entry); await refresh(); setStatus("価格表を公開しました。");
        })}>公開</button>}
    </section>}
    {entry && <fieldset disabled={busy || !ready}>
      <legend>改訂履歴</legend>
      <label>復元する版 <select aria-label="復元する版" value={revisionId} onChange={(event) => setRevisionId(event.target.value)}>
        <option value="">選択してください</option>
        {revisions.map((revision) => <option key={revision.id} value={revision.id}>
          {new Date(revision.createdAt).toLocaleString("ja-JP")} · {revision.id.slice(-6)}
        </option>)}
      </select></label>
      <button disabled={!revisionId} onClick={() => void run(async () => {
        const { item: revision } = await readRevision(revisionId);
        if (!revision.data?.book) throw new Error("価格データがある版を選択してください。");
        setCandidate({ book: requireBook(revision.data.book), source: revision.data.source ?? {} });
        setStatus("復元候補を読み込みました。差分を確認して下書きに保存できます。");
      })}>復元プレビュー</button>
    </fieldset>}
  </section>;
}
export const pages = { "/import": PriceAdmin };
