import handler, { createScheduledHandler, PluginBridge } from "@emdash-cms/cloudflare/worker";
import { legacyRedirect } from "./legacy-redirects";

export { PluginBridge };

export default {
	...handler,
	fetch(request, env, ctx) {
		if (env.LEGACY_REDIRECTS_ENABLED === "true") {
			const redirect = legacyRedirect(request);
			if (redirect) return redirect;
		}
		return handler.fetch(request, env, ctx);
	},
	scheduled: createScheduledHandler(),
} satisfies ExportedHandler<Env & { LEGACY_REDIRECTS_ENABLED?: string }>;
