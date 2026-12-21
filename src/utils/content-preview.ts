import { getRequestContext, runWithContext } from "emdash";

export const previewHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export function previewNotFound() {
  // A response body keeps Astro from replacing the 404 and dropping its headers.
  return new Response("ページが見つかりません。", { status: 404, headers: previewHeaders });
}

export function hasSignedContentPreview(collection: string, entry: { id: string; slug: string | null }) {
  const preview = getRequestContext()?.preview;
  return preview?.collection === collection && (preview.id === entry.id || preview.id === entry.slug);
}

export function hasSignedPagePreview(entry: { id: string; slug: string | null }) {
  return hasSignedContentPreview("pages", entry);
}

export function readPublished<T>(read: () => Promise<T>) {
  return runWithContext({ ...getRequestContext(), preview: undefined, editMode: false }, read);
}
