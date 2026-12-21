import { FTSManager, getRequestContext, runWithContext, search } from "emdash";
import { getDb } from "emdash/runtime";
import type { APIContext } from "astro";
import { blogPostPath } from "./blog-posts";
import { clinicPages, isClinicPageSlug, siteNavigationHref } from "./clinic-pages";
import { readPublished } from "./content-preview";
import { diseasePath, isDiseaseSlug } from "./disease-pages";
import { isTreatment, treatmentPath } from "../plugins/prices/treatments";

const searchableCollections = ["posts", "pages"];
let indexCheck: Promise<void> | undefined;

function ensureSearchIndex() {
	if (getRequestContext()?.dbIsIsolated) return;
	// A restored D1 can lack the FTS tables. Use the primary binding for repair
	// because the public request's scoped binding may read from a replica.
	indexCheck ??= runWithContext({ editMode: false }, async () => {
		const fts = new FTSManager(await getDb());
		await Promise.all(searchableCollections.map((collection) =>
			fts.verifyAndRepairIndex(collection, { checkRowCounts: false }),
		));
	}).catch((error) => {
		indexCheck = undefined;
		console.error("Site search index check failed", error);
	});
	return indexCheck;
}

function resultPath(collection: string, slug: string) {
	if (collection === "posts") return blogPostPath(slug);
	if (isClinicPageSlug(slug)) return clinicPages[slug].path;
	if (isDiseaseSlug(slug)) return diseasePath(slug);
	if (isTreatment(slug)) return treatmentPath(slug);
	if (slug === "price-list") return "/uninsured/price-list/";
	return siteNavigationHref(`/pages/${encodeURIComponent(slug)}`);
}

export async function searchPublishedSite(
	context: Pick<APIContext, "currentLocale">,
	query: string,
	limit: number,
) {
	const term = query.trim();
	if (!term) return { items: [], nextCursor: undefined };

	await ensureSearchIndex();
	const { items, nextCursor } = await readPublished(() =>
		search(term, {
			collections: searchableCollections,
			status: "published",
			locale: context.currentLocale,
			limit,
		}),
	);

	return {
		items: items.map(({ collection, slug, id, title, snippet }) => ({
			collection,
			title: title ?? "無題",
			snippet,
			path: resultPath(collection, slug ?? id),
		})),
		nextCursor,
	};
}
