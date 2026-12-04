import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import DOMPurify from 'dompurify';
import { fileUrl } from './services/fs';

// GFM-ish: raw HTML allowed (GFM does), so every render goes through DOMPurify
const md = new MarkdownIt({ html: true, linkify: true }).use(taskLists);

let imgBase: string | null = null; // folder of the open file: relative images resolve there

/** A relative or Windows-absolute image path as a loadable URL; null leaves the src as written. */
function localImage(src: string): string | null {
  if (!imgBase || !src) return null;
  let path: string;
  try { path = decodeURI(src); } catch { return null; }
  if (/^[a-z]:[\\/]/i.test(path)) return fileUrl(path); // C:\img.png
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path)) return null; // http:, data:, //host, #anchor
  return fileUrl(`${imgBase}\\${path.replace(/\//g, '\\')}`);
}

let hooked = false;
function purifier() {
  if (!hooked) {
    // Links in the preview must not navigate the app away (and lose focus/state)
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A' && node.getAttribute('href')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
    // before the URL check, which would drop "C:/x.png"; the asset URL that replaces it passes that check
    DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
      if (node.tagName !== 'IMG' || data.attrName !== 'src') return;
      const url = localImage(data.attrValue);
      if (url) data.attrValue = url;
    });
    hooked = true;
  }
  return DOMPurify;
}

export type Block = { line: number; html: string };

let cache = new Map<string, string>(); // rendered block -> sanitized block, for the current document only

/**
 * The document as top-level blocks, each rendered and sanitized on its own. Inner source lines are relative
 * to the block (data-rel), so an edit elsewhere leaves a block's HTML unchanged and its sanitized copy is
 * reused: sanitizing a whole 50 000-word document on every pause in typing took 150-370 ms.
 */
export function renderBlocks(text: string, baseDir: string | null = null): Block[] {
  if (baseDir !== imgBase) { imgBase = baseDir; cache = new Map(); } // cached blocks hold image URLs for the old folder
  const env = {};
  const tokens = md.parse(text, env);
  const next = new Map<string, string>();
  const out: Block[] = [];
  let start = 0;
  tokens.forEach((t, i) => {
    if (t.level === 0 && t.nesting >= 0) start = i;
    if (t.level !== 0 || t.nesting > 0) return; // not the end of a top-level block yet
    const slice = tokens.slice(start, i + 1);
    const line = slice[0].map?.[0] ?? 0;
    for (const s of slice) {
      if (s.map && (s.nesting === 1 || s.type === 'fence' || s.type === 'code_block' || s.type === 'hr')) {
        s.attrSet('data-rel', String(s.map[0] - line));
      }
    }
    const raw = md.renderer.render(slice, md.options, env);
    const html = next.get(raw) ?? cache.get(raw) ?? purifier().sanitize(raw, { ADD_ATTR: ['target'] });
    next.set(raw, html);
    out.push({ line, html });
  });
  cache = next;
  return out;
}

export type Heading = { level: number; text: string; line: number };

export function headings(text: string): Heading[] {
  const tokens = md.parse(text, {});
  const out: Heading[] = [];
  tokens.forEach((t, i) => {
    if (t.type === 'heading_open' && t.map) {
      out.push({ level: Number(t.tag.slice(1)), text: tokens[i + 1]?.content ?? '', line: t.map[0] });
    }
  });
  return out;
}

export function stats(text: string) {
  const words = text.match(/\S+/g)?.length ?? 0;
  const lines = text === '' ? 0 : text.split('\n').length;
  return { words, lines, chars: text.length };
}
