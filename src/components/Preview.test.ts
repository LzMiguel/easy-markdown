import { describe, it, expect } from 'vitest';
import { renderBlocks } from '../markdown';
import { patchBlocks } from './Preview';

describe('patchBlocks', () => {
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
});
