import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { toString } from 'mdast-util-to-string';
import type { Root as MdRoot, RootContent as MdNode } from 'mdast';
import type { Root as HRoot, RootContent as HNode, Element } from 'hast';
import { fileUrl } from './services/fs';

const parser = unified().use(remarkParse).use(remarkGfm);

let imgBase: string | null = null; // folder of the open file: relative images resolve there
let blockLine = 0; // first source line (0-based) of the block being rendered

/** A relative or Windows-absolute image path as a loadable URL; null leaves the src as written. */
function localImage(src: string): string | null {
  if (!imgBase || !src) return null;
  let path: string;
  try { path = decodeURI(src); } catch { return null; }
  if (/^[a-z]:[\\/]/i.test(path)) return fileUrl(path); // C:\img.png
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path)) return null; // http:, data:, //host, #anchor
  return fileUrl(`${imgBase}\\${path.replace(/\//g, '\\')}`);
}

function eachElement(node: HRoot | HNode, fn: (el: Element) => void) {
  if (node.type === 'element') fn(node);
  if ('children' in node) for (const c of node.children) eachElement(c, fn);
}

// Elements scroll sync can anchor to: the block-level ones, as markdown-it tagged them
const TAGGED = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'table', 'tr', 'hr']);

/** Source line of each block-level element, relative to its block (data-rel). Runs before rehype-raw re-parses. */
const tagLines = () => (tree: HRoot) => eachElement(tree, (el) => {
  const l = el.position?.start.line;
  if (l !== undefined && TAGGED.has(el.tagName)) el.properties.dataRel = String(l - 1 - blockLine);
});

// before sanitizing, which would drop "C:/x.png"; the asset URL that replaces it passes the protocol check
const localImages = () => (tree: HRoot) => eachElement(tree, (el) => {
  const src = el.properties.src;
  if (el.tagName !== 'img' || typeof src !== 'string') return;
  const url = localImage(src);
  if (url) el.properties.src = url;
});

// Links in the preview must not navigate the app away (and lose focus/state)
const externalLinks = () => (tree: HRoot) => eachElement(tree, (el) => {
  if (el.tagName === 'a' && el.properties.href) {
    el.properties.target = '_blank';
    el.properties.rel = ['noopener', 'noreferrer'];
  }
});

// GFM allows raw HTML, so every block goes through rehype-sanitize (GitHub's schema, plus our line tags)
const schema = { ...defaultSchema, attributes: { ...defaultSchema.attributes, '*': [...(defaultSchema.attributes?.['*'] ?? []), 'dataRel'] } };

const toHtml = unified()
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(tagLines)
  .use(rehypeRaw)
  .use(localImages)
  .use(rehypeSanitize, schema)
  .use(externalLinks)
  .use(rehypeStringify);

const source = (text: string, n: MdNode) => text.slice(n.position?.start.offset ?? 0, n.position?.end.offset ?? 0);

export type Block = { line: number; html: string };

let cache = new Map<string, string>(); // block source -> sanitized HTML, for the current document only

/**
 * The document as top-level blocks, each rendered and sanitized on its own. Inner source lines are relative
 * to the block (data-rel), so an edit elsewhere leaves a block's HTML unchanged and its cached copy is
 * reused: sanitizing a whole 50 000-word document on every pause in typing took 150-370 ms.
 */
export function renderBlocks(text: string, baseDir: string | null = null): Block[] {
  if (baseDir !== imgBase) { imgBase = baseDir; cache = new Map(); } // cached blocks hold image URLs for the old folder
  const tree = parser.parse(text);
  // [x]: url definitions go along with every block, so references resolve; they render nothing themselves
  const defs = tree.children.filter((n) => n.type === 'definition');
  const defsKey = defs.map((n) => source(text, n)).join('\n');
  const next = new Map<string, string>();
  const out: Block[] = [];
  for (const node of tree.children) {
    if (node.type === 'definition') continue;
    const line = (node.position?.start.line ?? 1) - 1;
    const key = `${source(text, node)}\0${defsKey}`;
    let html = next.get(key) ?? cache.get(key);
    if (html === undefined) {
      blockLine = line;
      const root: MdRoot = { type: 'root', children: [node, ...defs] };
      html = toHtml.stringify(toHtml.runSync(root));
    }
    next.set(key, html);
    out.push({ line, html });
  }
  cache = next;
  return out;
}

export type Heading = { level: number; text: string; line: number };

export function headings(text: string): Heading[] {
  const out: Heading[] = [];
  const walk = (nodes: MdNode[]) => {
    for (const n of nodes) {
      if (n.type === 'heading') out.push({ level: n.depth, text: toString(n), line: (n.position?.start.line ?? 1) - 1 });
      else if ('children' in n) walk(n.children);
    }
  };
  walk(parser.parse(text).children);
  return out;
}

export function stats(text: string) {
  const words = text.match(/\S+/g)?.length ?? 0;
  const lines = text === '' ? 0 : text.split('\n').length;
  return { words, lines, chars: text.length };
}
