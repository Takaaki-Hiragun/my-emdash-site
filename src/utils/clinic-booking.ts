import type { PortableTextBlock } from "emdash";

const bookingText = "Web予約はこちら";
export const generalBookingLabel = "一般診察のWeb予約";
export const calendarAnchor = "monthly-calendar";

export function generalBookingHref(content: PortableTextBlock[] = []) {
	for (const block of content) {
		if (!Array.isArray(block.children) || !Array.isArray(block.markDefs)) continue;
		const linkText = block.children.find((child) => child.text === bookingText);
		const href = block.markDefs.find((mark) => mark._type === "link" && linkText?.marks?.includes(mark._key))?.href;
		if (typeof href === "string" && /^https:\/\//i.test(href)) return href;
	}
	return "https://hiragun-clinic.mdja.jp/";
}
