import { clinicPages, isClinicPageSlug, siteNavigationHref } from "./clinic-pages";
import { diseasePath, isDiseaseSlug } from "./disease-pages";
import { isTreatment, treatmentPath } from "../plugins/prices/treatments";

export function pageContentPath(slug: string) {
	if (isClinicPageSlug(slug)) return clinicPages[slug].path;
	if (isDiseaseSlug(slug)) return diseasePath(slug);
	if (isTreatment(slug)) return treatmentPath(slug);
	if (slug === "price-list") return "/uninsured/price-list/";
	return siteNavigationHref(`/pages/${encodeURIComponent(slug)}`);
}
