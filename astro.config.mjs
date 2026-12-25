import { fileURLToPath } from "node:url";
import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { d1, r2 } from "@emdash-cms/cloudflare";
import { cloudflareEmail } from "@emdash-cms/cloudflare/plugins";
import { defineConfig, fontProviders } from "astro/config";
import emdash from "emdash/astro";

export default defineConfig({
	  i18n: {
    defaultLocale: "ja",
    locales: ["ja", "en"],
  },
	output: "server",
	adapter: cloudflare(),
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	integrations: [
		react(),
		emdash({
			database: d1({ binding: "DB", session: "auto", coalesce: true }),
			storage: r2({ binding: "MEDIA" }),
            plugins: [{
                id: "clinic-prices",
                version: "0.1.0",
                format: "native",
                entrypoint: fileURLToPath(new URL("./src/plugins/prices/plugin.ts", import.meta.url)),
                adminEntry: "@clinic-prices/admin",
            }, {
                id: "clinic-schedule-titles",
                version: "0.1.0",
                format: "native",
                entrypoint: fileURLToPath(new URL("./src/plugins/schedule-changes/plugin.ts", import.meta.url)),
            }, cloudflareEmail({
                from: {
                    email: "no-reply@cms-mail.hiragun-clinic.com",
                    name: "ひらぐん皮ふ科・アレルギー科",
                },
            })],
		}),
	],
	fonts: [
		{
			provider: fontProviders.google(),
			name: "Inter",
			cssVariable: "--font-body",
			weights: [400, 500, 600, 700],
			fallbacks: ["sans-serif"],
		},
		{
			provider: fontProviders.google(),
			name: "JetBrains Mono",
			cssVariable: "--font-mono",
			weights: [400, 500],
			fallbacks: ["monospace"],
		},
	],
	vite: {
        resolve: {
            alias: { "@clinic-prices/admin": fileURLToPath(new URL("./src/plugins/prices/admin.tsx", import.meta.url)) },
        },
    },
    devToolbar: { enabled: false },
});
