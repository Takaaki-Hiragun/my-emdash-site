import type { APIRoute } from "astro";
import { searchPublishedSite } from "../../utils/site-search";

export const prerender = false;

export const GET: APIRoute = async (context) => {
	const query = context.url.searchParams.get("q") ?? "";
	const { items } = await searchPublishedSite(context, query, 10);
	return Response.json({ items }, { headers: { "Cache-Control": "no-store" } });
};
