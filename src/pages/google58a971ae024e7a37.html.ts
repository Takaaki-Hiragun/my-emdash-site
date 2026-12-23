import type { APIRoute } from "astro";
import { clinicOrigin } from "../utils/clinic-pages";

// Serve the exact verification URL without Cloudflare's static HTML redirects.
export const GET: APIRoute = ({ url }) => {
	if (url.hostname !== new URL(clinicOrigin).hostname) {
		return new Response(null, { status: 404 });
	}

	return new Response("google-site-verification: google58a971ae024e7a37.html", {
		headers: { "Content-Type": "text/html; charset=UTF-8" },
	});
};
