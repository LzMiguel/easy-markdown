import { describe, it, expect } from 'vitest';
import { computeFormat, applyResult, type FormatKind } from './format';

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
