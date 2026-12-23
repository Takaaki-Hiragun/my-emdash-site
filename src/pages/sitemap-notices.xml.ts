import type { APIRoute } from "astro";
import { getContentSeo, getEmDashCollection } from "emdash";
import { clinicOrigin } from "../utils/clinic-pages";
import { readPublished } from "../utils/content-preview";
import { noticePath } from "../utils/notices";

export const GET: APIRoute = async () => {
	const locations = new Set<string>();
	let cursor: string | undefined;

	// The notices collection uses a custom detail route and is excluded from EmDash's automatic index.
	do {
		const result = await readPublished(() => getEmDashCollection("notices", {
			status: "published",
			limit: 100,
			cursor,
		}));
		if (result.error) throw result.error;

		for (const entry of result.entries) {
			const { slug, status } = entry.data;
			if (status === "published" && typeof slug === "string" && slug && !getContentSeo(entry)?.noIndex) {
				locations.add(clinicOrigin + noticePath(slug));
			}
		}
		cursor = result.nextCursor ?? undefined;
	} while (cursor);

	const urls = Array.from(locations, (location) => `  <url><loc>${location}</loc></url>`);
	return new Response([
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls,
		"</urlset>",
	].join("\n"), {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
};
