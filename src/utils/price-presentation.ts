import type { PriceRow } from "../plugins/prices/model";

const yenNumber = new Intl.NumberFormat("ja-JP");

export function formatPriceDisplay(value: string) {
  return value.replace(/[0-9][0-9,]*/g, (digits) => yenNumber.format(Number(digits.replaceAll(",", ""))));
}

export function groupPriceRows(rows: PriceRow[], section: string) {
  const groups: { name: string; id: string; rows: PriceRow[] }[] = [];
  for (const row of rows) {
    const group = groups.at(-1);
    if (group?.name === row.group) {
      group.rows.push(row);
    } else {
      groups.push({ name: row.group, id: `${section}-group-${groups.length + 1}`, rows: [row] });
    }
  }
  return groups;
}
