import { useLayoutEffect, useRef } from 'react';
import type { Block } from '../markdown';

type Shown = { html: string; nodes: ChildNode[] };

/**
 * Puts `blocks` into `host`, keeping the DOM of every block whose HTML did not change (common prefix and
 * suffix), so typing in one paragraph re-creates one paragraph. The first element of each block carries its
 * absolute source line (data-line); elements inside carry lines relative to it (data-rel).
 */
export function patchBlocks(host: HTMLElement, shown: Shown[], blocks: Block[]): Shown[] {
  let a = 0;
  while (a < shown.length && a < blocks.length && shown[a].html === blocks[a].html) a++;
  let b = 0;
  while (b < shown.length - a && b < blocks.length - a && shown[shown.length - 1 - b].html === blocks[blocks.length - 1 - b].html) b++;

  for (const s of shown.slice(a, shown.length - b)) for (const n of s.nodes) n.remove();
  const kept = shown.slice(shown.length - b);
  const before = kept.find((s) => s.nodes.length)?.nodes[0] ?? null;
  const added = blocks.slice(a, blocks.length - b).map((blk) => {
    const t = document.createElement('template');
    t.innerHTML = blk.html; // already sanitized in renderBlocks
    const nodes = [...t.content.childNodes];
    host.insertBefore(t.content, before);
    return { html: blk.html, nodes };
  });

  const next = [...shown.slice(0, a), ...added, ...kept];
  next.forEach((s, i) => {
    const root = s.nodes.find((n): n is Element => n.nodeType === Node.ELEMENT_NODE);
    const line = String(blocks[i].line);
    if (root && root.getAttribute('data-line') !== line) root.setAttribute('data-line', line);
  });
  return next;
}

/** Source line and position of every tagged element, for scroll sync. */
export function previewAnchors(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>('[data-rel]')].map((el) => ({
    line: Number(el.closest<HTMLElement>('[data-line]')?.dataset.line ?? 0) + Number(el.dataset.rel),
    top: el.offsetTop,
  }));
}

export function Preview({ blocks }: { blocks: Block[] }) {
  const host = useRef<HTMLDivElement>(null);
  const shown = useRef<Shown[]>([]);
  useLayoutEffect(() => {
    if (host.current) shown.current = patchBlocks(host.current, shown.current, blocks);
  }, [blocks]);
  return <div className="md mx-auto max-w-[90%] px-6 pt-4 pb-12 font-sans text-[15px]/[1.7] wrap-anywhere print:max-w-none print:p-0" ref={host} />;
}
