const tokyoDate = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Asia/Tokyo",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});
const tokyoWeekday = new Intl.DateTimeFormat("ja-JP", {
	timeZone: "Asia/Tokyo",
	weekday: "short",
});

export function scheduleDateKey(value: unknown) {
	if (typeof value !== "string" && !(value instanceof Date)) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : tokyoDate.format(date);
}

export function scheduleChangeTitle({ change_date, target, change_type }: Record<string, unknown>) {
	const key = scheduleDateKey(change_date);
	if (!key || typeof target !== "string" || typeof change_type !== "string") return null;
	if (!target.trim() || !change_type.trim()) return null;
	const weekday = tokyoWeekday.format(new Date(`${key}T00:00:00+09:00`));
	return `${key.replaceAll("-", "/")}（${weekday}）${target.trim()}・${change_type.trim()}`;
}


export function showNewYearSchedule(now: Date) {
	const today = scheduleDateKey(now);
	return today !== null && today >= "2026-12-01" && today < "2027-01-05";
}
