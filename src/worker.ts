import handler, { createScheduledHandler, PluginBridge } from "@emdash-cms/cloudflare/worker";
import { legacyRedirect } from "./legacy-redirects";
import { clinicOrigin } from "./utils/clinic-pages";
import { applySiteSeo, isSiteSeoDocument } from "./utils/site-seo";

export { PluginBridge };

function canonicalOriginRedirect(request: Request, url: URL) {
	if (url.hostname !== "hiragun-clinic.com" && url.hostname !== "www.hiragun-clinic.com") return;
	if (url.protocol === "https:" && url.hostname === "hiragun-clinic.com") return;

	const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
	return Response.redirect(clinicOrigin + url.pathname + url.search, status);
}

export default {
	...handler,
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		const { hostname, pathname } = url;
		const workersDev = hostname.replace(/\.$/, "").endsWith(".workers.dev");
		const seoDocument = isSiteSeoDocument(pathname) && (request.method === "GET" || request.method === "HEAD");
		const headOnly = seoDocument && request.method === "HEAD";
		const redirect = (env.LEGACY_REDIRECTS_ENABLED === "true" ? legacyRedirect(request) : undefined)
			?? canonicalOriginRedirect(request, url);
		const response = redirect ?? await handler.fetch(headOnly ? new Request(request, { method: "GET" }) : request, env, ctx);
		const result = !redirect && seoDocument ? await applySiteSeo(response, pathname, workersDev) : response;
		if (!workersDev && !headOnly) return result;

		// Keep existing directives, including the stricter rules on signed previews.
		const output = new Response(headOnly ? null : result.body, result);
		if (workersDev) output.headers.append("X-Robots-Tag", "noindex");
		return output;
	},
	scheduled: createScheduledHandler(),
} satisfies ExportedHandler<Env & { LEGACY_REDIRECTS_ENABLED?: string }>;
