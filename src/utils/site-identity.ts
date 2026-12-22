/** Resolved media reference from getSiteSettings() */
export interface MediaReference {
	mediaId: string;
	alt?: string;
	url?: string;
}

export interface BlogSiteIdentitySettings {
	title?: string;
	tagline?: string;
	logo?: MediaReference;
	favicon?: MediaReference;
}

const DEFAULT_SITE_TITLE = "ひらぐん皮ふ科・アレルギー科";

export function resolveBlogSiteIdentity(settings?: BlogSiteIdentitySettings, hostname?: string) {
	const staging = hostname?.toLowerCase().endsWith(".workers.dev");
	const title = settings?.title ?? DEFAULT_SITE_TITLE;
	const tagline = settings?.tagline ?? "";
	return {
		siteTitle: staging ? title : title.replace(/\s*[（(]テスト[）)]\s*$/, "") || DEFAULT_SITE_TITLE,
		siteTagline: !staging && tagline.trim() === "EmDash移行検証用サイト" ? "" : tagline,
		siteLogo: settings?.logo?.url ? settings.logo : null,
	};
}
