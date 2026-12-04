import { useEffect, useRef, type RefObject } from 'react';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, undoDepth, redoDepth } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { computeFormat, type FormatKind } from '../format';

export function runFormat(view: EditorView, kind: FormatKind) {
  const { from, to } = view.state.selection.main;
  const r = computeFormat(view.state.doc.toString(), from, to, kind);
  view.dispatch({ changes: r.changes, selection: { anchor: r.anchor, head: r.head }, scrollIntoView: true, userEvent: 'input.format' });
  view.focus();
}

// Ctrl+Shift+letter for every toolbar action, plus the universal Mod-b / Mod-i.
// Note: browsers keep Ctrl+Shift+I and Ctrl+Shift+C for their dev tools, so Mod-i is the reliable italic.
export const SHORTCUTS: Record<FormatKind, string> = {
  bold: 'Ctrl+Shift+B', italic: 'Ctrl+Shift+I', heading: 'Ctrl+Shift+H', strike: 'Ctrl+Shift+S',
  ul: 'Ctrl+Shift+U', ol: 'Ctrl+Shift+O', check: 'Ctrl+Shift+C', quote: 'Ctrl+Shift+Q',
  code: 'Ctrl+Shift+K', table: 'Ctrl+Shift+T', link: 'Ctrl+Shift+L', image: 'Ctrl+Shift+G',
};

const formatKeymap = keymap.of([
  ...Object.entries(SHORTCUTS).map(([kind, key]) => ({
    key: 'Mod-Shift-' + key.slice(-1).toLowerCase(),
    run: (v: EditorView) => (runFormat(v, kind as FormatKind), true),
  })),
  { key: 'Mod-b', run: (v) => (runFormat(v, 'bold'), true) },
  { key: 'Mod-i', run: (v) => (runFormat(v, 'italic'), true) },
]);

const highlight = HighlightStyle.define([
  { tag: t.heading1, font: 'var(--text-2xl)' },
  { tag: t.heading2, font: 'var(--text-xl)' },
  { tag: t.heading3, font: 'var(--text-lg)' },
  { tag: [t.heading4, t.heading5, t.heading6], fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)', fontSize: '0.875em' },
  { tag: [t.processingInstruction, t.contentSeparator, t.meta], color: 'var(--c-text-syntax)' },
  { tag: [t.link, t.url], color: 'var(--c-accent)' },
  { tag: t.quote, color: 'var(--c-text-muted)' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', background: 'var(--c-bg)', color: 'var(--c-text)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { font: 'var(--text-editor)', overflow: 'auto' },
  '.cm-content': {
    maxWidth: 'var(--doc-max-w)', margin: '0 auto', padding: 'var(--space-4) var(--pane-pad-x) var(--space-7)',
    caretColor: 'var(--c-accent)',
  },
  '.cm-line': { padding: '0' },
  '.cm-cursor': { borderLeftColor: 'var(--c-accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    background: 'color-mix(in srgb, var(--c-accent) 22%, transparent) !important',
  },
  '.cm-placeholder': { color: 'var(--c-text-syntax)' },
});

export type EditorEvents = {
  onChange: (text: string) => void;
  onCursor: (line: number, col: number) => void;
  onHistory: (canUndo: boolean, canRedo: boolean) => void;
  onScroll: () => void;
};

export function Editor({ fileId, initial, events, viewRef }: {
  fileId: string | null;
  initial: string;
  events: EditorEvents;
  viewRef: RefObject<EditorView | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const ev = useRef(events);
  ev.current = events;

  const extensions = useRef<Extension[]>([
    history(),
    formatKeymap,
    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
    markdown({ base: markdownLanguage }), // GFM: tables, strikethrough, task lists
    syntaxHighlighting(highlight),
    EditorView.lineWrapping,
    placeholder('Comece a escrever…'),
    theme,
    EditorView.contentAttributes.of({ 'aria-label': 'Código Markdown' }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) ev.current.onChange(u.state.doc.toString());
      if (u.docChanged || u.selectionSet) {
        const pos = u.state.selection.main.head;
        const line = u.state.doc.lineAt(pos);
        ev.current.onCursor(line.number, pos - line.from + 1);
        ev.current.onHistory(undoDepth(u.state) > 0, redoDepth(u.state) > 0);
      }
    }),
  ]).current;

  useEffect(() => {
    const view = new EditorView({ parent: host.current!, state: EditorState.create({ doc: '', extensions }) });
    const onScroll = () => ev.current.onScroll();
    view.scrollDOM.addEventListener('scroll', onScroll, { passive: true });
    viewRef.current = view;
    return () => { view.scrollDOM.removeEventListener('scroll', onScroll); view.destroy(); viewRef.current = null; };
  }, [extensions, viewRef]);

  // A new file gets a fresh state, so undo history never crosses files.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.setState(EditorState.create({ doc: fileId === null ? '' : initial, extensions }));
    view.scrollDOM.scrollTop = 0;
    ev.current.onCursor(1, 1);
    ev.current.onHistory(false, false);
    // initial is read only when the file changes, on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  return <div className="editor-host" ref={host} />;
}
