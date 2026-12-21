import type { APIContext } from "astro";
import { getEmDashEntry } from "emdash";
import { hasSignedPagePreview, previewHeaders, previewNotFound, readPublished } from "./content-preview";

export const skinDiseaseIndexPath = "/skin-diseases/";

const diseaseSlugs = new Set([
  "acne",
  "alopecia-areata",
  "animal-bites",
  "apremilast",
  "asteatotic-dermatitis",
  "atopic-dermatitis",
  "bullous-pemphigoid",
  "burn",
  "contact-dermatitis",
  "corn-tylosis",
  "delgocitinib",
  "dlst",
  "drug-eruption",
  "dupilumab",
  "epidermoid-cyst",
  "herpes-simplex",
  "hyperhidrosis",
  "impetigo",
  "ingrown-nails",
  "japanese-baseline-series",
  "keratosis-pilaris",
  "lichen-planus",
  "malassezia-folliculitis",
  "malassezia-related-diseases",
  "miliaria",
  "molluscum",
  "narrow-band-uvb",
  "omalizumab",
  "parapsoriasis",
  "pemphigus-vulgaris",
  "perioral-dermatitis",
  "ppp",
  "prurigo",
  "psoriasis",
  "rosacea",
  "sadbe",
  "scabies",
  "seborrheic-dermatitis",
  "seborrheic-keratosis",
  "shingrix",
  "tick-bites",
  "tinea",
  "tinea-versicolor",
  "urticaria",
  "varicella",
  "varicella-zoster",
  "verruca-vulgaris",
]);

export function isDiseaseSlug(slug: string): boolean {
  return diseaseSlugs.has(slug);
}

export function diseasePath(slug: string): string {
  return `${skinDiseaseIndexPath}${encodeURIComponent(slug)}/`;
}

export async function loadDiseasePage(Astro: APIContext & { response: { headers: Headers } }, slug: string) {
  const previewRequested = Astro.url.searchParams.has("_preview");
  const query = () => getEmDashEntry("pages", slug, { locale: Astro.currentLocale });
  const { entry: page, isPreview, error, cacheHint } =
    await (previewRequested ? query() : readPublished(query));

  if (error) throw error;
  if (!page || (previewRequested
    ? !isPreview || !hasSignedPagePreview(page.data)
    : isPreview || page.data.status !== "published")) {
    return previewNotFound();
  }

  if (previewRequested) {
    for (const [name, value] of Object.entries(previewHeaders)) Astro.response.headers.set(name, value);
  }
  if (Astro.cache?.enabled) Astro.cache.set(previewRequested ? false : cacheHint);
  return { page, isPreview: previewRequested };
}
