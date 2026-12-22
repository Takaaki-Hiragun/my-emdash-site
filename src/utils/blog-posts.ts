import { getEmDashEntry, type PortableTextBlock } from "emdash";
import type { APIContext } from "astro";
import { hasSignedContentPreview, previewHeaders, previewNotFound, readPublished } from "./content-preview";

export const blogPath = "/staffblog/";

export function blogPostPath(slug: string) {
	return `${blogPath}${encodeURIComponent(slug)}/`;
}

export async function loadBlogPost(Astro: APIContext & { response: { headers: Headers } }, slug: string) {
	const requestedPreview = Astro.url.searchParams.has("_preview");
	const query = () => getEmDashEntry("posts", slug, { locale: Astro.currentLocale });
	const { entry, error, isPreview, cacheHint } = await (requestedPreview ? query() : readPublished(query));
	if (error) throw error;
	if (!entry || (requestedPreview
		? !isPreview || !hasSignedContentPreview("posts", entry.data)
		: isPreview || entry.data.status !== "published")) {
		return previewNotFound();
	}
	if (requestedPreview) {
		for (const [name, value] of Object.entries(previewHeaders)) Astro.response.headers.set(name, value);
	}
	if (Astro.cache?.enabled) Astro.cache.set(requestedPreview ? false : cacheHint);
	return { post: entry, isPreview: requestedPreview };
}

export function bodyWithoutFeaturedImage(content: PortableTextBlock[], featuredId?: string | null) {
	if (!featuredId) return content;
	const isDuplicate = (asset: unknown, caption: unknown, link: unknown) =>
		typeof asset === "object" && asset !== null && "_ref" in asset && asset._ref === featuredId && !caption && !link;
	return content.flatMap((block) => {
		if (block._type === "image" && isDuplicate(block.asset, block.caption, block.link)) {
			return [];
		}
		if (block._type === "gallery" && Array.isArray(block.images)) {
			const images = block.images.filter((image) => !isDuplicate(image.asset, image.caption, image.link));
			return images.length ? [{ ...block, images }] : [];
		}
		return [block];
	});
}


export function blogCategoryLabel(term: { slug: string; label: string }) {
	return term.label === "お知らせ" ? "ブログ：お知らせ" : term.label;
}
