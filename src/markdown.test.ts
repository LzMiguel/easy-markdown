import { describe, it, expect } from 'vitest';
import { renderBlocks, headings, stats } from './markdown';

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
  it('resolves reference links defined in another block', () => {
    expect(html('[x][ref]\n\n[ref]: https://example.com')).toContain('href="https://example.com"');
  });
  it('lists headings with their lines, and counts words', () => {
    expect(headings('# A\ntext\n## B')).toEqual([{ level: 1, text: 'A', line: 0 }, { level: 2, text: 'B', line: 2 }]);
    expect(headings('> ## **Q**')).toEqual([{ level: 2, text: 'Q', line: 0 }]); // inside a quote, without the markup
    expect(stats('two words\nline')).toEqual({ words: 3, lines: 2, chars: 14 });
    expect(stats('')).toEqual({ words: 0, lines: 0, chars: 0 });
  });
});
