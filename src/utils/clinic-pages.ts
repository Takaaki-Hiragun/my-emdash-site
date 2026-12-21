import type { APIContext } from "astro";
import {
	getEmDashCollection,
	getEmDashEntry,
	getRequestContext,
	runWithContext,
	type PortableTextBlock,
} from "emdash";

export const clinicOrigin = "https://hiragun-clinic.com";

export const clinicPages = {
	"clinic-overview": { path: "/clinic-overview/", legacyPath: "/clinic-overview/" },
	insurance: { path: "/insurance/", legacyPath: "/insurance/" },
	"for-patients": { path: "/clinic-overview/for-patients/", legacyPath: "/clinic-overview/for-patients/" },
	uninsured: { path: "/uninsured/", legacyPath: "/uninsured/" },
	doctors: { path: "/doctors/", legacyPath: "/clinic-overview/doctors/" },
	equipment: { path: "/equipment/", legacyPath: "/equipment/" },
	telecare: { path: "/telecare/", legacyPath: "/clinic-overview/for-patients/telecare/" },
	aga: { path: "/uninsured/aga/", legacyPath: "/uninsured/aga/" },
	"facility-standards": {
		path: "/facility-standards/",
		legacyPath: "/2026/05/31/facility-standards/",
	},
	exam: { path: "/exam/", legacyPath: "/clinic-overview/exam/" },
	"dermatologic-ultrasonography": {
		path: "/exam/dermatologic-ultrasonography/",
		legacyPath: "/clinic-overview/exam/dermatologic-ultrasonography/",
	},
	dermoscopy: {
		path: "/exam/dermoscopy/",
		legacyPath: "/clinic-overview/exam/dermoscopy/",
	},
	"dropscreen-a-2": {
		path: "/exam/dropscreen-a-2/",
		legacyPath: "/clinic-overview/exam/dropscreen-a-2/",
	},
} as const;

const publishedPageAliases = new Map([
	["/pages/clinic-overview/", clinicPages["clinic-overview"].path],
	["/pages/insurance/", clinicPages.insurance.path],
	["/pages/for-patients/", clinicPages["for-patients"].path],
	["/pages/uninsured/", clinicPages.uninsured.path],
]);
const publishedNavigationPaths = new Set<string>(publishedPageAliases.values());

const publicRoutes = new Map([
	["/", "/"],
	["/access/", "/access/"],
	["/pages/access/", "/access/"],
	["/pages/skin-diseases/", "/skin-diseases/"],
	["/skin-diseases/", "/skin-diseases/"],
	["/posts/", "/staffblog/"],
	["/staffblog/", "/staffblog/"],
	["/uninsured/price-list/", "/uninsured/price-list/"],
]);

export type ClinicPageSlug = keyof typeof clinicPages;
type ExamDetailSlug = {
	[Slug in ClinicPageSlug]: (typeof clinicPages)[Slug]["path"] extends `/exam/${string}/` ? Slug : never;
}[ClinicPageSlug];

export function isClinicPageSlug(slug: string | null | undefined): slug is ClinicPageSlug {
	return !!slug && Object.hasOwn(clinicPages, slug);
}

export function isExamDetailSlug(
	slug: string | undefined,
): slug is ExamDetailSlug {
	return isClinicPageSlug(slug) && clinicPages[slug].path.startsWith("/exam/") && slug !== "exam";
}

const clinicSlugs = Object.keys(clinicPages).filter(isClinicPageSlug);

export const privatePreviewHeaders = {
	"Cache-Control": "private, no-store",
	"Referrer-Policy": "no-referrer",
	"X-Robots-Tag": "noindex, nofollow",
};

export function clinicPageNotFound() {
	// Astro reroutes empty 404 responses to its error page, dropping these headers.
	return new Response("ページが見つかりません。", {
		status: 404,
		headers: privatePreviewHeaders,
	});
}

function publicQuery<T>(query: () => Promise<T>) {
	return runWithContext({ ...getRequestContext(), preview: undefined, editMode: false }, query);
}

function queryClinicPage(Astro: APIContext, slug: ClinicPageSlug) {
	return getEmDashEntry("pages", slug, { locale: Astro.currentLocale });
}

export function getPublishedClinicPage(Astro: APIContext, slug: ClinicPageSlug) {
	return publicQuery(() => queryClinicPage(Astro, slug));
}

export function isSignedPagePreview(id: string, slug: string | null | undefined) {
	const preview = getRequestContext()?.preview;
	return preview?.collection === "pages" && (preview.id === id || preview.id === slug);
}

export async function loadClinicPage(
	Astro: APIContext & { response: { headers: Headers } },
	slug: ClinicPageSlug,
) {
	const previewRequested = Astro.url.searchParams.has("_preview");
	const preview = getRequestContext()?.preview;
	if (previewRequested && preview?.collection !== "pages") return clinicPageNotFound();

	const { entry, error, isPreview, cacheHint } = await (previewRequested
		? queryClinicPage(Astro, slug)
		: getPublishedClinicPage(Astro, slug));
	if (error) throw error;

	const signed =
		!!entry && previewRequested && isPreview && isSignedPagePreview(entry.data.id, entry.data.slug);
	if (!entry || (previewRequested ? !signed : entry.data.status !== "published" || isPreview)) {
		return clinicPageNotFound();
	}

	if (signed) {
		for (const [name, value] of Object.entries(privatePreviewHeaders)) {
			Astro.response.headers.set(name, value);
		}
		if (Astro.cache?.enabled) Astro.cache.set(false);
	} else if (Astro.cache?.enabled) {
		Astro.cache.set(cacheHint);
	}

	return { entry, slug, isPreview: signed };
}

export type ClinicPageResult = Exclude<Awaited<ReturnType<typeof loadClinicPage>>, Response>;

function localClinicUrl(href: string) {
	if (
		!/^https?:\/\/(?:www\.)?hiragun-clinic\.com\//i.test(href) &&
		!/^\/(?![\\/])/.test(href)
	) return null;
	return URL.canParse(href, clinicOrigin) ? new URL(href, clinicOrigin) : null;
}

export function siteNavigationHref(href: string) {
	const url = localClinicUrl(href);
	if (!url) return href;
	const path = url.pathname.replace(/\/?$/, "/");
	const target = publishedPageAliases.get(path) ?? publicRoutes.get(path);
	if (!target && !publishedNavigationPaths.has(path)) return href;
	return (target ?? path) + url.search + url.hash;
}

function clinicLinkTarget(url: URL) {
	const original = url.pathname.replace(/\/?$/, "/");
	const path = publishedPageAliases.get(original) ?? original;
	return clinicSlugs.find((slug) => clinicPages[slug].legacyPath === path || clinicPages[slug].path === path);
}

export async function resolveClinicLinks(
	Astro: APIContext,
	hrefs: string[],
	{ includeDraftLinks = false, fromMigratedPage = false } = {},
) {
	const urls = new Map<string, URL>();
	const targets = new Set<ClinicPageSlug>();
	for (const href of hrefs) {
		const url = localClinicUrl(href);
		if (!url) continue;
		urls.set(href, url);
		const slug = clinicLinkTarget(url);
		if (slug) targets.add(slug);
	}

	const published = new Set<string>();
	if (targets.size && !includeDraftLinks) {
		const result = await publicQuery(() => getEmDashCollection("pages", {
			locale: Astro.currentLocale,
			status: "published",
			where: { slug: [...targets] },
			limit: targets.size,
		}));
		if (Astro.cache?.enabled) Astro.cache.set(result.cacheHint);
		for (const entry of result.entries) {
			if (entry.data.slug) published.add(entry.data.slug);
		}
	}

	return (href: string) => {
		const url = urls.get(href);
		if (!url) return href;
		const publicPath = publicRoutes.get(url.pathname.replace(/\/?$/, "/"));
		if (publicPath) return publicPath + url.search + url.hash;
		const slug = clinicLinkTarget(url);
		if (slug) {
			const { path, legacyPath } = clinicPages[slug];
			const destination = includeDraftLinks || published.has(slug) ? path : clinicOrigin + legacyPath;
			return destination + url.search + url.hash;
		}
		if (!fromMigratedPage) return href;

		// The current disease templates are preview-only; retain the live WP destination.
		if (url.pathname.startsWith("/skin-diseases/")) return clinicOrigin + url.pathname + url.search + url.hash;
		return href;
	};
}

export async function rewriteClinicContentLinks(
	Astro: APIContext,
	content: PortableTextBlock[],
	options?: { includeDraftLinks?: boolean; fromMigratedPage?: boolean },
): Promise<PortableTextBlock[]> {
	const hrefs = content.flatMap((block) =>
		Array.isArray(block.markDefs) ? block.markDefs.flatMap((mark) =>
			mark._type === "link" && typeof mark.href === "string" ? [mark.href] : [],
		) : [],
	);
	const resolve = await resolveClinicLinks(Astro, hrefs, options);
	return content.map((block) => {
		if (!Array.isArray(block.markDefs)) return block;
		return {
			...block,
			markDefs: block.markDefs.map((mark) =>
				mark._type === "link" && typeof mark.href === "string"
					? { ...mark, href: resolve(mark.href) }
					: mark,
			),
		};
	});
}
