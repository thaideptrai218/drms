/**
 * Key for comparing names typed by different people: ignores case, accents and spacing,
 * so "Hoà Bình", "Hòa Bình" and "HOA  BINH" are the same.
 */
export function normalizeName(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
