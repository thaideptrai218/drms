/**
 * Phone numbers stay text. Excel drops the leading zero and people type "+84", so both are repaired;
 * anything else that does not look like a Vietnamese number is kept as typed and reported.
 */
export function readPhone(text: string): { phone: string; note: 'ok' | 'zero-added' | 'odd' } {
  const typed = text.trim();
  const international = typed.replace(/^\(?\+?84\)?(?=[\s.\d-]{9,}$)/, '0').replace(/^00(?=\d)/, '0');
  const digits = international.replace(/[\s.\-()]/g, '');
  if (/^0\d{9,10}$/.test(digits)) return { phone: digits, note: 'ok' };
  if (/^[1-9]\d{8}$/.test(digits)) return { phone: `0${digits}`, note: 'zero-added' };
  // Two numbers in one cell: the first one is called, which the person is told.
  const first = /(?<!\d)0\d{9}(?!\d)/.exec(typed.replace(/(?<=\d)[. ](?=\d)/g, ''))?.[0];
  return { phone: first ?? typed, note: typed ? 'odd' : 'ok' };
}

/** "0912 345 678", easier to read out than ten digits in a row. */
export const formatPhone = (phone: string) => phone.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
