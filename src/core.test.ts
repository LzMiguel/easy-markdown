import { describe, it, expect } from 'vitest';
import { renderBlocks, headings, stats } from './markdown';
import { patchBlocks } from './components/Preview';
import { computeFormat, applyResult, type FormatKind } from './format';
import { cleanAnchors, interpolate } from './scrollSync';

const fmt = (doc: string, from: number, to: number, kind: FormatKind) => {
  const r = computeFormat(doc, from, to, kind);
  const out = applyResult(doc, r);
  return { out, sel: out.slice(r.anchor, r.head) };
};

describe('format', () => {
  it('wraps, unwraps (inside and outside) and inserts a placeholder', () => {
    expect(fmt('a word b', 2, 6, 'bold')).toEqual({ out: 'a **word** b', sel: 'word' });
    expect(fmt('a **word** b', 4, 8, 'bold')).toEqual({ out: 'a word b', sel: 'word' });
    expect(fmt('a **word** b', 2, 10, 'bold')).toEqual({ out: 'a word b', sel: 'word' });
    expect(fmt('ab', 1, 1, 'italic')).toEqual({ out: 'a_texto em itálico_b', sel: 'texto em itálico' });
  });
  it('turns a multi-line selection into a fenced code block', () => {
    expect(fmt('x\ny', 0, 3, 'code').out).toBe('```\nx\ny\n```');
  });
  it('prefixes every selected line and toggles off when all have it', () => {
    expect(fmt('one\ntwo', 0, 7, 'ul').out).toBe('- one\n- two');
    expect(fmt('- one\n- two', 0, 11, 'ul').out).toBe('one\ntwo');
    expect(fmt('one\n\ntwo', 0, 8, 'ol').out).toBe('1. one\n\n2. two');
    expect(fmt('', 0, 0, 'check').out).toBe('- [ ] ');
    expect(fmt('- [ ] task', 0, 0, 'ul').out).toBe('- - [ ] task'); // a task item is not a plain bullet
    expect(fmt('title', 2, 2, 'heading')).toMatchObject({ out: '# title' });
    expect(computeFormat('title', 2, 2, 'heading').anchor).toBe(4); // cursor stays on the same character
  });
  it('builds links and tables with the useful part selected', () => {
    expect(fmt('see docs', 4, 8, 'link')).toEqual({ out: 'see [docs](https://)', sel: 'https://' });
    expect(fmt('', 0, 0, 'image')).toEqual({ out: '![descrição da imagem](https://)', sel: 'descrição da imagem' });
    expect(fmt('text', 4, 4, 'table').sel).toBe('Coluna');
    expect(fmt('text', 4, 4, 'table').out.startsWith('text\n\n| Coluna')).toBe(true);
  });
});

describe('markdown', () => {
  const html = (t: string) => renderBlocks(t).map((b) => b.html).join('');
  it('renders GFM block by block, with source lines, and strips scripts', () => {
    const blocks = renderBlocks('# T\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n<script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(blocks.map((b) => b.line)).toEqual([0, 2, 6, 8]);
    expect(blocks[0].html).toContain('<h1 data-rel="0">');
    expect(blocks[1].html).toContain('<table data-rel="0">');
    expect(blocks[2].html).toContain('type="checkbox"');
    expect(blocks[3].html).not.toContain('<script');
    expect(blocks[3].html).not.toContain('onerror');
  });
  it('makes links open in a new tab', () => {
    expect(html('[x](https://example.com)')).toContain('target="_blank"');
  });
  it("points relative and C:\\ images at the open file's folder, and leaves web images alone", () => {
    const asset = (p: string) => `http://asset.localhost/${encodeURIComponent(p)}`; // what Tauri gives on Windows
    Object.assign(window, { __TAURI_INTERNALS__: { convertFileSrc: asset } });
    const out = renderBlocks('![a](img/a%20b.png) ![b](https://x.com/b.png) ![c](C:/c.png)', 'C:\\notes').map((b) => b.html).join('');
    expect(out).toContain(`src="${asset('C:\\notes\\img\\a b.png')}"`);
    expect(out).toContain('src="https://x.com/b.png"');
    expect(out).toContain(`src="${asset('C:/c.png')}"`);
    expect(html('![a](img/a.png)')).toContain('src="img/a.png"'); // untitled document: nothing to resolve against
  });
  it("keeps a block's HTML when only its position changes, so it is not sanitized again", () => {
    const before = renderBlocks('para\n\n- one\n- two\n');
    const after = renderBlocks('new\n\nmore\n\npara\n\n- one\n- two\n');
    expect(after.slice(2)).toEqual([{ line: 4, html: before[0].html }, { line: 6, html: before[1].html }]);
    expect(before[1].html).toContain('data-rel="1"'); // the second item, relative to its list
  });
  it('replaces only the changed blocks in the DOM and keeps line numbers current', () => {
    const host = document.createElement('div');
    let shown = patchBlocks(host, [], renderBlocks('a\n\nb\n\nc'));
    const [pa, pb, pc] = [...host.children];
    shown = patchBlocks(host, shown, renderBlocks('a\n\nb!\n\nc'));
    expect([host.children[0], host.children[2]]).toEqual([pa, pc]);
    expect(host.children[1]).not.toBe(pb);
    expect(host.textContent).toBe('a\nb!\nc\n'); // markdown-it ends each block with a newline
    shown = patchBlocks(host, shown, renderBlocks('top\n\na\n\nb!\n\nc'));
    expect(host.children[1]).toBe(pa);
    expect(pa.getAttribute('data-line')).toBe('2');
    patchBlocks(host, shown, []);
    expect(host.childNodes.length).toBe(0);
  });
  it('lists headings with their lines, and counts words', () => {
    expect(headings('# A\ntext\n## B')).toEqual([{ level: 1, text: 'A', line: 0 }, { level: 2, text: 'B', line: 2 }]);
    expect(stats('two words\nline')).toEqual({ words: 3, lines: 2, chars: 14 });
    expect(stats('')).toEqual({ words: 0, lines: 0, chars: 0 });
  });
});

describe('scrollSync', () => {
  it('interpolates both ways between anchors', () => {
    const a = cleanAnchors([{ line: 10, top: 500 }, { line: 12, top: 400 } /* goes back up: dropped */], 20, 1000);
    expect(a).toEqual([{ line: 0, top: 0 }, { line: 10, top: 500 }, { line: 20, top: 1000 }]);
    expect(interpolate(a, 5, 'line')).toBe(250);
    expect(interpolate(a, 750, 'top')).toBe(15);
    expect(interpolate(a, 99, 'line')).toBe(1000);
  });
});
