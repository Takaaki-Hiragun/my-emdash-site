// Content redirects from the approved EmDash 301 migration table.
const redirects = new Map<string, string>([
	["/2021/07/04/credit-cards/", "/notices/credit-cards/"],
	["/2022/01/07/melasma/", "/uninsured/"],
	["/2024/05/22/parking-fee/", "/access/"],
	["/2024/06/26/change-of-reception-hours/", "/clinic-overview/for-patients/"],
	["/2024/07/01/removal-of-molluscum/", "/skin-diseases/molluscum/"],
	["/2025/03/12/melasma/", "/uninsured/"],
	["/2025/09/30/shingrix/", "/skin-diseases/shingrix/"],
	["/2025/12/10/my-number-card/", "/clinic-overview/for-patients/"],
	["/2026/05/31/facility-standards/", "/facility-standards/"],
	["/2026/07/07/resume-botox/", "/skin-diseases/hyperhidrosis/"],
	["/2026/07/15/the-best-doctors-in-japan-2026-2027/", "/notices/the-best-doctors-in-japan-2026-2027/"],
	["/2026/11/06/dropscreen-a-2/", "/notices/dropscreen-a-2/"],
	["/clinic-overview/bio/", "/insurance/"],
	["/clinic-overview/doctors/", "/doctors/"],
	["/clinic-overview/exam/", "/exam/"],
	["/clinic-overview/exam/dermatologic-ultrasonography/", "/exam/dermatologic-ultrasonography/"],
	["/clinic-overview/exam/dermoscopy/", "/exam/dermoscopy/"],
	["/clinic-overview/exam/dropscreen-a-2/", "/exam/dropscreen-a-2/"],
	["/clinic-overview/for-patients/telecare/", "/telecare/"],
	["/clinic-overview/for-patients/telephone-appointment/", "/clinic-overview/for-patients/"],
	["/clinic-overview/for-patients/web-appointments/", "/clinic-overview/for-patients/"],
	["/skin-diseases/appendage-diseases/", "/skin-diseases/"],
	["/skin-diseases/appendage-diseases/acne/", "/skin-diseases/acne/"],
	["/skin-diseases/appendage-diseases/alopecia-areata/", "/skin-diseases/alopecia-areata/"],
	["/skin-diseases/appendage-diseases/alopecia-areata/sadbe/", "/skin-diseases/sadbe/"],
	["/skin-diseases/appendage-diseases/hyperhidrosis/", "/skin-diseases/hyperhidrosis/"],
	["/skin-diseases/appendage-diseases/ingrown-nails/", "/skin-diseases/ingrown-nails/"],
	["/skin-diseases/appendage-diseases/miliaria/", "/skin-diseases/miliaria/"],
	["/skin-diseases/appendage-diseases/perioral-dermatitis/", "/skin-diseases/perioral-dermatitis/"],
	["/skin-diseases/appendage-diseases/rosacea-perioral-dermatitis/", "/skin-diseases/rosacea/"],
	["/skin-diseases/appendage-diseases/rosacea/", "/skin-diseases/rosacea/"],
	["/skin-diseases/drug-induced-mechanical-chemical-injury/", "/skin-diseases/"],
	["/skin-diseases/drug-induced-mechanical-chemical-injury/burn/", "/skin-diseases/burn/"],
	["/skin-diseases/drug-induced-mechanical-chemical-injury/drug-eruption/", "/skin-diseases/drug-eruption/"],
	["/skin-diseases/drug-induced-mechanical-chemical-injury/drug-eruption/dlst/", "/skin-diseases/dlst/"],
	["/skin-diseases/infectious-diseases/", "/skin-diseases/"],
	["/skin-diseases/infectious-diseases/animal-bites/", "/skin-diseases/animal-bites/"],
	["/skin-diseases/infectious-diseases/herpes-simplex/", "/skin-diseases/herpes-simplex/"],
	["/skin-diseases/infectious-diseases/impetigo/", "/skin-diseases/impetigo/"],
	["/skin-diseases/infectious-diseases/malassezia-folliculitis/", "/skin-diseases/malassezia-folliculitis/"],
	["/skin-diseases/infectious-diseases/malassezia-related-diseases/", "/skin-diseases/malassezia-related-diseases/"],
	["/skin-diseases/infectious-diseases/molluscum/", "/skin-diseases/molluscum/"],
	["/skin-diseases/infectious-diseases/scabies/", "/skin-diseases/scabies/"],
	["/skin-diseases/infectious-diseases/tick-bites/", "/skin-diseases/tick-bites/"],
	["/skin-diseases/infectious-diseases/tinea-versicolor/", "/skin-diseases/tinea-versicolor/"],
	["/skin-diseases/infectious-diseases/tinea/", "/skin-diseases/tinea/"],
	["/skin-diseases/infectious-diseases/varicella-zoster/", "/skin-diseases/varicella-zoster/"],
	["/skin-diseases/infectious-diseases/varicella-zoster/shingrix/", "/skin-diseases/shingrix/"],
	["/skin-diseases/infectious-diseases/varicella/", "/skin-diseases/varicella/"],
	["/skin-diseases/infectious-diseases/verruca-vulgaris/", "/skin-diseases/verruca-vulgaris/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/", "/skin-diseases/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/bullous-pemphigoid/", "/skin-diseases/bullous-pemphigoid/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/corn-tylosis/", "/skin-diseases/corn-tylosis/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/keratosis-pilaris/", "/skin-diseases/keratosis-pilaris/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/lichen-planus/", "/skin-diseases/lichen-planus/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/parapsoriasis/", "/skin-diseases/parapsoriasis/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/pemphigus-vulgaris/", "/skin-diseases/pemphigus-vulgaris/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/ppp/", "/skin-diseases/ppp/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/psoriasis/", "/skin-diseases/psoriasis/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/psoriasis/apremilast/", "/skin-diseases/apremilast/"],
	["/skin-diseases/keratosis-bullosis-pustulosis/psoriasis/narrow-band-uvb/", "/skin-diseases/narrow-band-uvb/"],
	["/skin-diseases/nevus-tumors/", "/skin-diseases/"],
	["/skin-diseases/nevus-tumors/epidermoid-cyst/", "/skin-diseases/epidermoid-cyst/"],
	["/skin-diseases/nevus-tumors/seborrheic-keratosis/", "/skin-diseases/seborrheic-keratosis/"],
	["/skin-diseases/urticaria-eczema/", "/skin-diseases/"],
	["/skin-diseases/urticaria-eczema/asteatotic-dermatitis/", "/skin-diseases/asteatotic-dermatitis/"],
	["/skin-diseases/urticaria-eczema/atopic-dermatitis/", "/skin-diseases/atopic-dermatitis/"],
	["/skin-diseases/urticaria-eczema/atopic-dermatitis/delgocitinib/", "/skin-diseases/delgocitinib/"],
	["/skin-diseases/urticaria-eczema/atopic-dermatitis/dupilumab/", "/skin-diseases/dupilumab/"],
	["/skin-diseases/urticaria-eczema/contact-dermatitis/", "/skin-diseases/contact-dermatitis/"],
	["/skin-diseases/urticaria-eczema/contact-dermatitis/japanese-baseline-series/", "/skin-diseases/japanese-baseline-series/"],
	["/skin-diseases/urticaria-eczema/prurigo/", "/skin-diseases/prurigo/"],
	["/skin-diseases/urticaria-eczema/seborrheic-dermatitis/", "/skin-diseases/seborrheic-dermatitis/"],
	["/skin-diseases/urticaria-eczema/urticaria/", "/skin-diseases/urticaria/"],
	["/skin-diseases/urticaria-eczema/urticaria/omalizumab/", "/skin-diseases/omalizumab/"],
	["/staffblog/%E7%9C%8B%E6%9D%BF%E5%BA%83%E5%91%8A%E3%81%A8%E3%83%9B%E3%83%BC%E3%83%A0%E3%83%9A%E3%83%BC%E3%82%B8/", "/staffblog/signboard/"],
	["/staffblog/reservation-system/", "/staffblog/online-reservation-system/"],
	["/uninsured/soap/", "/uninsured/price-list/"],
]);

const clinicOrigin = "https://hiragun-clinic.com";
const rosaceaAlias = "/skin-diseases/appendage-diseases/rosacea-perioral-dermatitis/";

export function legacyRedirect(request: Request): Response | undefined {
	if (request.method !== "GET" && request.method !== "HEAD") return;

	const url = new URL(request.url);
	const isClinic = url.hostname === "hiragun-clinic.com" || url.hostname === "www.hiragun-clinic.com";
	const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
	if ((!isClinic && !isLocal) || url.searchParams.has("_preview")) return;

	const target = legacyContentDestination(url);
	if (!target) return;

	return Response.redirect(new URL(target + url.search, isClinic ? clinicOrigin : url.origin), 301);
}

export function legacyContentDestination(url: URL) {
	// Match the encoded Japanese alias without decoding escaped path separators.
	const pathname = url.pathname.replace(/%[0-9a-f]{2}/gi, (encoded) => encoded.toUpperCase());
	let source = pathname.replace(/\/+$/, "") + "/";
	if (source.toLowerCase() === rosaceaAlias) {
		// This existing Redirection rule ignored case and required an empty query.
		if (url.search) return;
		source = rosaceaAlias;
	}

	return redirects.get(source);
}
