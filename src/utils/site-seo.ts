import { DOMParser, XMLSerializer, type Document, type Element } from "@xmldom/xmldom";
import { decodeSlug } from "emdash";
import { blogPath, blogPostPath } from "./blog-posts";
import { clinicOrigin } from "./clinic-pages";
import { skinDiseaseIndexPath } from "./disease-pages";
import { noticePath } from "./notices";
import { pageContentPath } from "./page-content-path";

const sitemapNamespace = "http://www.sitemaps.org/schemas/sitemap/0.9";
const xhtmlNamespace = "http://www.w3.org/1999/xhtml";
const pagesSitemap = "/sitemap-pages.xml";
const noticesSitemap = "/sitemap-notices.xml";

function canonicalSitemapUrl(value: string) {
	const url = new URL(value);
	const entryPath = url.pathname.match(/^\/(?:(?<locale>[^/]+)\/)?(?<collection>pages|posts|notices)\/(?<slug>[^/]+)\/?$/);
	const slug = decodeSlug(entryPath?.groups?.slug);
	let path = url.pathname;
	if (entryPath?.groups && slug) {
		const { collection, locale } = entryPath.groups;
		const contentPath = collection === "pages" ? pageContentPath(slug)
			: collection === "posts" ? blogPostPath(slug)
			: noticePath(slug);
		path = locale ? `/${locale}${contentPath}` : contentPath;
	}
	return new URL(path, clinicOrigin).href;
}

function appendLocation(document: Document, type: "url" | "sitemap", path: string) {
	const entry = document.createElementNS(sitemapNamespace, type);
	const location = document.createElementNS(sitemapNamespace, "loc");
	location.textContent = new URL(path, clinicOrigin).href;
	entry.appendChild(location);
	document.documentElement?.appendChild(entry);
}

function updateSitemap(xml: string, pathname: string) {
	const document = new DOMParser({ onError: (_level, message) => { throw new Error(message); } })
		.parseFromString(xml, "application/xml");
	const locations = Array.from(document.getElementsByTagNameNS(sitemapNamespace, "loc"));
	const visited = new Set<string>();
	for (const location of locations) {
		const canonical = canonicalSitemapUrl(location.textContent ?? "");
		if (visited.has(canonical)) {
			const entry = location.parentNode;
			if (entry) entry.parentNode?.removeChild(entry);
		} else {
			location.textContent = canonical;
			visited.add(canonical);
		}
	}
	for (const alternate of Array.from(document.getElementsByTagNameNS(xhtmlNamespace, "link")) as Element[]) {
		const href = alternate.getAttribute("href");
		if (href) alternate.setAttribute("href", canonicalSitemapUrl(href));
	}

	const extraPaths = pathname === pagesSitemap ? ["/", blogPath, skinDiseaseIndexPath]
		: pathname === "/sitemap.xml" ? [pagesSitemap, noticesSitemap]
		: [];
	for (const path of extraPaths) {
		if (!visited.has(new URL(path, clinicOrigin).href)) {
			appendLocation(document, pathname === pagesSitemap ? "url" : "sitemap", path);
		}
	}
	return new XMLSerializer().serializeToString(document);
}

export function isSiteSeoDocument(pathname: string) {
	return pathname === "/robots.txt" || /^\/sitemap(?:-[^/]+)?\.xml$/.test(pathname);
}

export async function applySiteSeo(
	response: Response,
	pathname: string,
	workersDev: boolean,
) {
	const staticPagesOnly = pathname === pagesSitemap && response.status === 404;
	if (!response.ok && !staticPagesOnly) return response;

	const headers = new Headers(response.headers);
	headers.delete("Content-Length");
	headers.delete("ETag");
	if (pathname === "/robots.txt") {
		const content = (await response.text())
			.replace(/^\s*Sitemap:[^\r\n]*\r?\n?/gim, "")
			.trimEnd();
		const sitemap = workersDev ? "" : `\n\nSitemap: ${clinicOrigin}/sitemap.xml`;
		return new Response(`${content}${sitemap}\n`, { headers, status: response.status });
	}

	const original = staticPagesOnly
		? `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="${sitemapNamespace}"/>`
		: await response.text();
	headers.set("Content-Type", "application/xml; charset=utf-8");
	if (staticPagesOnly) headers.set("Cache-Control", "public, max-age=3600");
	return new Response(updateSitemap(original, pathname), { headers });
}
