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

const PROSE = [
  'mx-auto max-w-[90%] px-6 pt-4 pb-12 font-sans text-[15px]/[1.7] wrap-anywhere print:max-w-none print:p-0 [&>:first-child]:mt-0',
  '[&_:is(p,ul,ol,blockquote,pre,table)]:mx-0 [&_:is(p,ul,ol,blockquote,pre,table)]:mt-0 [&_:is(p,ul,ol,blockquote,pre,table)]:mb-4',
  '[&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:border-b [&_h1]:border-line [&_h1]:pb-1 [&_h1]:font-sans [&_h1]:text-[2rem]/10 [&_h1]:font-bold',
  '[&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:border-b [&_h2]:border-line [&_h2]:pb-1 [&_h2]:font-sans [&_h2]:text-2xl [&_h2]:font-bold',
  '[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-sans [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-heading-3',
  '[&_h4]:text-heading-4 [&_h5]:text-heading-5 [&_h6]:text-muted [&_:is(strong,em)]:text-emphasis',
  '[&_code]:rounded [&_code]:bg-code [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.875em]',
  '[&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-code-block [&_pre]:p-3 [&_pre]:leading-normal [&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_blockquote]:border-l-3 [&_blockquote]:border-line-input [&_blockquote]:pl-3 [&_blockquote]:text-quote [&_blockquote]:italic',
  '[&_a]:text-accent [&_img]:max-w-full [&_hr]:my-6 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-line',
  '[&_table]:block [&_table]:border-collapse [&_table]:overflow-x-auto [&_th]:bg-panel',
  '[&_:is(th,td)]:border [&_:is(th,td)]:border-line [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-1',
  '[&_.task-list-item]:list-none [&_.task-list-item_input]:my-0 [&_.task-list-item_input]:mr-2 [&_.task-list-item_input]:-ml-6',
].join(' ');

export function Preview({ blocks }: { blocks: Block[] }) {
  const host = useRef<HTMLDivElement>(null);
  const shown = useRef<Shown[]>([]);
  useLayoutEffect(() => {
    if (host.current) shown.current = patchBlocks(host.current, shown.current, blocks);
  }, [blocks]);
  return <div className={PROSE} ref={host} />;
}
