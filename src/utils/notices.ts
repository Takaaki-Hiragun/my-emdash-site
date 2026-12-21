const dateFormatter = new Intl.DateTimeFormat("ja-JP", {
	dateStyle: "long",
	timeZone: "Asia/Tokyo",
});

export function noticePath(slug: string) {
	return `/notices/${encodeURIComponent(slug)}/`;
}

export function noticeDate(value: unknown) {
	if (typeof value !== "string" && !(value instanceof Date)) return null;
	const date = value instanceof Date ? value : new Date(value);
	if (!Number.isFinite(date.getTime())) return null;
	return { iso: date.toISOString(), label: dateFormatter.format(date) };
}
