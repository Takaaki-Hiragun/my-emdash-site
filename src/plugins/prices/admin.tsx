import { useEffect, useRef, useState } from "react";
import { compareRows, emptyBook, catalogTitle } from "./model.ts";
import type { PriceBook, PriceKind, PriceRow, MatchReview } from "./model.ts";
import {
  request, loadPrices, requireBook, saveDraft, publishDraft, history, readRevision,
} from "./api.ts";
import type { EntryResponse, Revision } from "./api.ts";
import { treatments, treatmentForGroup } from "./treatments.ts";
import type { CellDecision, CellReview } from "./workbook.ts";
import "./admin.css";

const endpoint = "/_emdash/api/plugins/clinic-prices/workbook";

function Rows({ rows }: { rows: PriceRow[] }) {
  return <div className="price-scroll"><table><thead><tr><th>分類</th><th>項目</th><th>税込価格</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}><td>{row.group}</td><th scope="row">{row.label}{row.annotation && <small>{row.annotation}</small>}</th><td>{row.display || "注記"}</td></tr>)}</tbody>
  </table></div>;
}
type Analysis = { kind: PriceKind; sheet: string; rows: PriceRow[]; hash: string;
  cellReviews: CellReview[]; matchReviews: MatchReview[]; issue?: string };
const priceKinds = ["general", "cosmetics"] as const;

function PriceAdmin() {
  const [entry, setEntry] = useState<EntryResponse | null>(null);
  const [published, setPublished] = useState<PriceBook>(emptyBook);
  const [draft, setDraft] = useState<PriceBook | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [decisions, setDecisions] = useState<Record<number, CellDecision>>({});
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [pending, setPending] = useState(false);
  const [candidate, setCandidate] = useState<{ book: PriceBook; source: Record<string, string> } | null>(null);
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

  async function analyze() {
    if (!file) return;
    setPending(true);
    const form = new FormData();
    form.set("workbook", file);
    // Reuse the published IDs even if the operator analyzes the same file twice.
    form.set("baseline", JSON.stringify(published));
    form.set("decisions", JSON.stringify(decisions));
    form.set("choices", JSON.stringify(choices));
    const result = await request<Analysis>(endpoint, { method: "POST", body: form });
    if (result.issue) throw new Error(result.issue);
    setAnalysis(result);
    if (result.cellReviews.length || result.matchReviews.length) return;
    const book = { ...(candidate?.book ?? draft ?? published), [result.kind]: result.rows };
    const source = { ...candidate?.source, [result.kind]: `SHA-256 ${result.hash}` };
    setCandidate({ book, source });
    setPending(false);
  }

  function resetFile(clearPicker = true) {
    if (clearPicker && picker.current) picker.current.value = "";
    setFile(null); setAnalysis(null); setChoices({}); setDecisions({}); setPending(false);
  }

  const preview = candidate?.book ?? draft;
  const differences = preview ? priceKinds.map((type) => ({
    type, ...compareRows(published[type], preview[type]),
  })) : [];

  return <section className="price-admin">
    <h1>価格表の取り込み</h1>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    <button disabled={busy} onClick={() => void run(async () => {
      resetFile(); setCandidate(null); await refresh();
    })}>保存状態を読み直す</button>
    <fieldset disabled={busy || !ready}>
      <legend>Excel</legend>
      <label>ファイル <input ref={picker} type="file" accept=".xlsx" onChange={(event) => {
        resetFile(false);
        const next = event.target.files?.[0] ?? null;
        setFile(next); setPending(Boolean(next));
      }} /></label>
      {file && <button type="button" onClick={() => { resetFile(); setCandidate(null); }}>取り込みを取り消す</button>}
      <button disabled={!file} onClick={() => void run(analyze)}>差分を確認</button>
    </fieldset>
    {analysis && <p>対象の価格表 {catalogTitle[analysis.kind]}（{analysis.sheet}）</p>}
    {analysis && (analysis.cellReviews.length > 0 || analysis.matchReviews.length > 0) &&
      <fieldset disabled={busy} aria-label="確認が必要な行">
        <legend>確認が必要な行</legend>
        {analysis.cellReviews.map((review) => {
          const setDecision = (patch: CellDecision) =>
            setDecisions((old) => ({ ...old, [review.row]: { ...old[review.row], ...patch } }));
          const value = decisions[review.row];
          return <div key={review.row}>
            <p>{review.cell} · {review.reason}</p>
            {review.label && <p>{review.label} · 原本の価格欄 {review.originalPrice}</p>}
            {review.canSetLabel && <label>公開する項目名 <input disabled={value?.exclude}
              value={value?.label ?? ""} onChange={(event) => setDecision({ label: event.target.value })}/></label>}
            {review.canSetPrice && <label>公開する価格 <input disabled={value?.exclude}
              value={value?.amount ?? ""} onChange={(event) => setDecision({ amount: event.target.value })}/></label>}
            <label><input type="checkbox" checked={Boolean(value?.exclude)}
              onChange={(event) => setDecision({ exclude: event.target.checked })}/>この行を公開対象外にする</label>
          </div>;
        })}
        {analysis.matchReviews.map(({ row, candidates }) => <label key={row.sourceRow}>
          {`${row.sourceRow}行 · ${row.group} / ${row.label}`}
          <select aria-label={`${row.sourceRow}行の照合先`} value={choices[row.sourceRow] ?? ""}
            onChange={(event) => setChoices({ ...choices, [row.sourceRow]: event.target.value })}>
            <option value="">対応を選択</option>
            {candidates.map((old) => <option value={old.id} key={old.id}>{old.group} / {old.label} / {old.display}</option>)}
            <option value="new">新規追加する</option>
            <option value="exclude">公開対象外にする</option>
          </select>
        </label>)}
        <button onClick={() => void run(analyze)}>確認結果を反映</button>
      </fieldset>}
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
      {!pending && !priceKinds.every((type) => preview[type].some((row) => row.kind === "price")) &&
        <p>初回の公開には、一般と化粧品の両方を取り込んでください。</p>}
      <button disabled={busy || pending || !priceKinds.every((type) => preview[type].some((row) => row.kind === "price"))}
        onClick={() => void run(async () => {
          const saved = candidate ? await saveDraft(entry, candidate.book, candidate.source) : entry;
          if (!saved) return;
          setCandidate(null);
          try {
            if (saved.item.status === "draft" || saved.item.draftRevisionId) await publishDraft(saved);
          } finally {
            resetFile(); await refresh();
          }
          setStatus("価格表を公開しました。");
        })}>公開</button>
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
        resetFile();
        setCandidate({ book: requireBook(revision.data.book), source: revision.data.source ?? {} });
        setStatus("復元候補を読み込みました。差分を確認して公開できます。");
      })}>復元プレビュー</button>
    </fieldset>}
  </section>;
}
export const pages = { "/import": PriceAdmin };
