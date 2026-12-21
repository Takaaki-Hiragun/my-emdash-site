export const treatments = {
  "photofacial": { title: "フォトフェイシャル", matches: (group: string) => group === "フォトフェイシャル" },
  "qsw-ruby": { title: "Qスイッチルビーレーザー", matches: (group: string) => group.startsWith("Qスイッチルビーレーザー") },
  "correction-incurvated-nails": { title: "巻き爪治療", matches: (group: string) => group === "巻き爪マイスター" },
} as const;

export type Treatment = keyof typeof treatments;

export function isTreatment(slug: string | null | undefined): slug is Treatment {
  return !!slug && Object.hasOwn(treatments, slug);
}

export function treatmentPath(treatment: Treatment) {
  return `/uninsured/${treatment}/`;
}

export function treatmentForGroup(group: string) {
  const value = group.normalize("NFKC").replace(/\s+/g, " ").trim();
  return (Object.keys(treatments) as Treatment[]).find((key) => treatments[key].matches(value));
}

export function treatmentPriceRows<T extends { group: string; treatment?: Treatment }>(rows: T[], treatment: Treatment) {
  return rows.filter((row) => (row.treatment ?? treatmentForGroup(row.group)) === treatment);
}
