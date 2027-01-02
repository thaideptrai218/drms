/** Makes Excel show the text instead of running it: a name may start with "=" or "+". */
const harmless = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const quoted = (value: string | number) => {
  const text = typeof value === 'number' ? String(value) : harmless(value);
  return /[",\r\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Starts with a mark that tells Excel the file is UTF-8. */
export const writeCsv = (rows: readonly (readonly (string | number)[])[]) => `\uFEFF${rows.map((row) => row.map(quoted).join(',')).join('\r\n')}\r\n`;

/** Excel with Vietnamese settings separates with semicolons, other programs with commas or tabs. */
function separatorOf(text: string) {
  const line = text.slice(0, text.search(/[\r\n]|$/)).replace(/"[^"]*"/g, '');
  const count = (mark: string) => line.split(mark).length;
  return [',', ';', '\t'].reduce((best, mark) => (count(mark) > count(best) ? mark : best));
}

/** Cells stay text, so that phone numbers keep their zero. Empty lines stay too: line numbers are shown to people. */
export function readCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const separator = separatorOf(text);
  const rows: string[][] = [[]];
  let cell = '';
  let inside = false;
  const endCell = () => {
    rows.at(-1)!.push(cell);
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (inside) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else inside = false;
    } else if (char === '"' && !cell) inside = true;
    else if (char === separator) endCell();
    else if (char === '\n') {
      endCell();
      rows.push([]);
    } else if (char !== '\r') cell += char;
  }
  endCell();
  if (rows.at(-1)!.join('') === '') rows.pop();
  return rows;
}
