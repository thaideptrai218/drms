/** Empty text means unknown (null); text that is not a number becomes NaN, which the schema refuses. */
const parse = (text: string, clean: (text: string) => string) => {
  const trimmed = text.replace(/\s/g, '');
  if (!trimmed) return null;
  const cleaned = clean(trimmed);
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
};

/** "9,5" and "9.5" are the same measurement. */
export const parseDecimal = (text: string) => parse(text, (value) => value.replace(',', '.'));

/** In an amount of money both marks only group thousands: "20.000" is twenty thousand. */
export const parseMoney = (text: string) =>
  parse(text, (value) => (/^\d{1,3}([.,]\d{3})+$/.test(value) ? value.replace(/[.,]/g, '') : value));

export const showDecimal = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));
export const showMoney = (value: number | null) => (value === null ? '' : value.toLocaleString('vi-VN'));
