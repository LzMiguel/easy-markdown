// Formatting commands as pure functions over (doc, selection), so they are testable without an editor.
// Changes are relative to the original doc (CodeMirror accepts that), the selection is in the new doc.

export type FormatKind =
  | 'bold' | 'italic' | 'strike' | 'code'
  | 'heading' | 'ul' | 'ol' | 'check' | 'quote'
  | 'link' | 'image' | 'table';

export type Change = { from: number; to?: number; insert: string };
export type Result = { changes: Change[]; anchor: number; head: number };

const WRAP: Partial<Record<FormatKind, [string, string]>> = {
  bold: ['**', 'texto em negrito'],
  italic: ['_', 'texto em itálico'],
  strike: ['~~', 'texto tachado'],
  code: ['`', 'código'],
};

// Detects any existing prefix of that kind (ul must not match a task list item)
const PREFIX: Partial<Record<FormatKind, { re: RegExp; make: (i: number) => string }>> = {
  heading: { re: /^#{1,6} /, make: () => '# ' },
  ul: { re: /^[-*+] (?!\[[ xX]\] )/, make: () => '- ' },
  ol: { re: /^\d+\. /, make: (i) => `${i + 1}. ` },
  check: { re: /^[-*+] \[[ xX]\] /, make: () => '- [ ] ' },
  quote: { re: /^> ?/, make: () => '> ' },
};

export function computeFormat(doc: string, from: number, to: number, kind: FormatKind): Result {
  if (from > to) [from, to] = [to, from];
  const sel = doc.slice(from, to);

  if (kind === 'code' && sel.includes('\n')) {
    const insert = '```\n' + sel + '\n```';
    return { changes: [{ from, to, insert }], anchor: from + 4, head: from + 4 + sel.length };
  }

  const wrap = WRAP[kind];
  if (wrap) {
    const [m, placeholder] = wrap;
    const n = m.length;
    if (sel.length >= 2 * n && sel.startsWith(m) && sel.endsWith(m)) {
      return { changes: [{ from, to, insert: sel.slice(n, -n) }], anchor: from, head: to - 2 * n };
    }
    if (doc.slice(from - n, from) === m && doc.slice(to, to + n) === m) {
      return {
        changes: [{ from: from - n, to: from, insert: '' }, { from: to, to: to + n, insert: '' }],
        anchor: from - n, head: to - n,
      };
    }
    if (from === to) {
      return { changes: [{ from, insert: m + placeholder + m }], anchor: from + n, head: from + n + placeholder.length };
    }
    return { changes: [{ from, insert: m }, { from: to, insert: m }], anchor: from + n, head: to + n };
  }

  const prefix = PREFIX[kind];
  if (prefix) {
    const start = doc.lastIndexOf('\n', from - 1) + 1;
    let end = doc.indexOf('\n', to);
    if (end === -1) end = doc.length;
    const lines = doc.slice(start, end).split('\n');
    const nonEmpty = lines.filter((l) => l.trim() !== '');
    const remove = nonEmpty.length > 0 && nonEmpty.every((l) => prefix.re.test(l));
    const changes: Change[] = [];
    let pos = start;
    let firstDelta = 0;
    let total = 0;
    let k = 0;
    lines.forEach((line, i) => {
      if (remove) {
        const m = line.match(prefix.re);
        if (m) { changes.push({ from: pos, to: pos + m[0].length, insert: '' }); total -= m[0].length; if (i === 0) firstDelta = -m[0].length; }
      } else if (line.trim() !== '' || lines.length === 1) {
        const p = prefix.make(k++);
        changes.push({ from: pos, insert: p }); total += p.length; if (i === 0) firstDelta = p.length;
      }
      pos += line.length + 1;
    });
    return { changes, anchor: Math.max(start, from + firstDelta), head: Math.max(start, to + total) };
  }

  if (kind === 'link' || kind === 'image') {
    const bang = kind === 'image' ? '!' : '';
    const url = 'https://';
    if (from !== to) {
      const insert = `${bang}[${sel}](${url})`;
      const urlAt = from + bang.length + sel.length + 3;
      return { changes: [{ from, to, insert }], anchor: urlAt, head: urlAt + url.length };
    }
    const label = kind === 'image' ? 'descrição da imagem' : 'texto do link';
    return { changes: [{ from, insert: `${bang}[${label}](${url})` }], anchor: from + bang.length + 1, head: from + bang.length + 1 + label.length };
  }

  // table: on its own lines, with the first header cell selected
  const lineStart = doc.lastIndexOf('\n', to - 1) + 1;
  let lineEnd = doc.indexOf('\n', to);
  if (lineEnd === -1) lineEnd = doc.length;
  const lineEmpty = doc.slice(lineStart, lineEnd).trim() === '';
  const lead = lineEmpty ? '' : '\n\n';
  const table = '| Coluna | Coluna |\n| --- | --- |\n| Célula | Célula |\n';
  const at = lineEmpty ? lineStart : lineEnd;
  return { changes: [{ from: at, to: lineEmpty ? lineEnd : at, insert: lead + table }], anchor: at + lead.length + 2, head: at + lead.length + 2 + 'Coluna'.length };
}

/** Apply a Result to a string: used by the tests (CodeMirror applies changes itself). */
export function applyResult(doc: string, r: Result): string {
  const sorted = [...r.changes].sort((a, b) => b.from - a.from);
  for (const c of sorted) doc = doc.slice(0, c.from) + c.insert + doc.slice(c.to ?? c.from);
  return doc;
}
