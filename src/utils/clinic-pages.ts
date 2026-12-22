import { legacyContentDestination } from "../legacy-redirects";
import { isDiseaseSlug } from "./disease-pages";
import { isTreatment } from "../plugins/prices/treatments";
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

export const academicActivityId = "academic-activity";
export const academicActivityPath = `${clinicPages["clinic-overview"].path}#${academicActivityId}`;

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

type ContentCollection = "pages" | "posts" | "notices";

function linkCandidate(url: URL) {
	const original = url.pathname.replace(/\/?$/, "/");
	// These anchors lead straight to the corresponding information on the merged pages.
	const merged = original === "/clinic-overview/bio/" ? "/insurance/#biologic-treatments" : undefined;
	const path = publishedPageAliases.get(original) ?? legacyContentDestination(url) ?? original;
	const [section, id] = path.split("/").filter(Boolean);
	let slug: string;
	try {
		slug = decodeURIComponent(id ?? "");
	} catch {
		return null;
	}
	const publicPath = publicRoutes.get(path);
	if (publicPath) return { path: publicPath };
	const clinicSlug = clinicSlugs.find((slug) => clinicPages[slug].path === path || clinicPages[slug].legacyPath === path);
	if (clinicSlug) return {
		collection: "pages" as const,
		slug: clinicSlug,
		path: merged ?? clinicPages[clinicSlug].path,
	};
	if ((section === "skin-diseases" && isDiseaseSlug(slug)) || (section === "uninsured" && isTreatment(slug))) {
		return { collection: "pages" as const, slug, path };
	}
	if (slug && (section === "staffblog" || section === "notices") && path === `/${section}/${id}/`) {
		return { collection: (section === "staffblog" ? "posts" : "notices") as ContentCollection, slug, path };
	}
	return null;
}

export async function resolveClinicLinks(Astro: APIContext, hrefs: string[]) {
	const candidates = [...new Set(hrefs)].flatMap((href) => {
		const url = localClinicUrl(href);
		const candidate = url && !url.searchParams.has("_preview") && linkCandidate(url);
		return url && candidate ? [{ href, url, ...candidate }] : [];
	});

	const published = new Set<string>();
	const collections: ContentCollection[] = ["pages", "posts", "notices"];
	await Promise.all(collections.map(async (collection) => {
		const slugs = [...new Set(candidates.flatMap((candidate) => candidate.collection === collection ? [candidate.slug] : []))];
		if (!slugs.length) return;
		const result = await publicQuery(() => getEmDashCollection(collection, {
			locale: Astro.currentLocale,
			status: "published",
			where: { slug: slugs },
			limit: slugs.length,
		}));
		if (Astro.cache?.enabled) Astro.cache.set(result.error ? false : result.cacheHint);
		for (const { data } of result.entries) {
			if (data.status === "published" && data.slug) published.add(`${collection}:${data.slug}`);
		}
	}));

	const resolved = new Map(candidates.map(({ href, url, path, collection, slug }) => {
		if (collection && !published.has(`${collection}:${slug}`)) {
			// The legacy host still serves the original content during migration.
			return [href, href.startsWith("/") ? clinicOrigin + href : href];
		}
		const [pathname, anchor] = path.split("#");
		return [href, pathname + url.search + (anchor ? `#${anchor}` : url.hash)];
	}));
	return (href: string) => resolved.get(href) ?? href;
}

export async function rewriteClinicContentLinks(
	Astro: APIContext,
	content: PortableTextBlock[],
): Promise<PortableTextBlock[]> {
	const hrefs = content.flatMap((block) =>
		Array.isArray(block.markDefs) ? block.markDefs.flatMap((mark) =>
			mark._type === "link" && typeof mark.href === "string" ? [mark.href] : [],
		) : [],
	);
	const resolve = await resolveClinicLinks(Astro, hrefs);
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
