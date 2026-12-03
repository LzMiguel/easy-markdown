import { useEffect, useRef, type ComponentType } from 'react';
import {
  ArrowLeft, FileCode, FileDown, FilePlus, FileText, FileType, FolderOpen, ListTree, Monitor, Moon, Printer, Save, SaveAll, Sun, Timer, X,
} from 'lucide-react';
import type { Heading } from '../markdown';
import type { ExportFormat } from '../services/export';
import { IconButton } from './ui';

export type MenuView = 'main' | 'export' | 'toc';
export type Theme = 'system' | 'light' | 'dark';

function Row({ icon: Icon, title, sub, kbd, disabled, onClick }: {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  title: string; sub?: string; kbd?: string; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" className="mr" disabled={disabled} onClick={onClick}>
      <Icon size={18} aria-hidden />
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {kbd && <kbd>{kbd}</kbd>}
    </button>
  );
}

const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon };

export function Menu(props: {
  view: MenuView;
  setView: (v: MenuView) => void;
  onClose: () => void;
  hasDoc: boolean;
  exporting: ExportFormat | null;
  headings: Heading[];
  theme: Theme;
  autosave: boolean;
  onTheme: (t: Theme) => void;
  onAutosave: (on: boolean) => void;
  onNew: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExport: (f: ExportFormat) => void;
  onPrint: () => void;
  onHeading: (line: number) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus(); }, [props.view]);

  const back = <Row icon={ArrowLeft} title="Back" onClick={() => props.setView('main')} />;
  const titles: Record<MenuView, string> = { main: 'Menu', export: 'Export', toc: 'Outline' };
  const busy = props.exporting !== null;

  return (
    <aside className="slide menu" aria-label="Menu">
      <div className="slide-hd">
        <span className="slide-title">{titles[props.view]}</span>
        <IconButton variant="panel" icon={X} label="Close menu" className="close" tipSide="left" onClick={props.onClose} />
      </div>
      <div className="slide-body" ref={body}>
        {props.view === 'main' && (
          <>
            <Row icon={FilePlus} title="New file" kbd="Ctrl+N" onClick={props.onNew} />
            <Row icon={FileText} title="Open file…" kbd="Ctrl+O" onClick={props.onOpenFile} />
            <Row icon={FolderOpen} title="Open folder…" onClick={props.onOpenFolder} />
            <Row icon={Save} title="Save" kbd="Ctrl+S" disabled={!props.hasDoc} onClick={props.onSave} />
            <Row icon={SaveAll} title="Save as…" disabled={!props.hasDoc} onClick={props.onSaveAs} />
            <div className="div" />
            <Row icon={FileDown} title="Export" sub="HTML, PDF or Word, offline." disabled={!props.hasDoc} onClick={() => props.setView('export')} />
            <Row icon={ListTree} title="Outline" sub="Jump to a heading." disabled={!props.hasDoc} onClick={() => props.setView('toc')} />
            <Row icon={Printer} title="Print" disabled={!props.hasDoc} onClick={props.onPrint} />
            <div className="div" />
            <Row icon={THEME_ICON[props.theme]} title={`Theme: ${props.theme[0].toUpperCase() + props.theme.slice(1)}`} sub="Click to switch." onClick={() => props.onTheme(THEME_NEXT[props.theme])} />
            <Row icon={Timer} title={`Auto-save: ${props.autosave ? 'On' : 'Off'}`} sub={props.autosave ? 'Saves a second after you stop typing.' : 'Save with Ctrl+S.'} onClick={() => props.onAutosave(!props.autosave)} />
          </>
        )}
        {props.view === 'export' && (
          <>
            {back}
            <Row icon={FileCode} title={props.exporting === 'html' ? 'Exporting…' : 'HTML page'} sub="One file, styles and images inside." disabled={busy} onClick={() => props.onExport('html')} />
            <Row icon={FileType} title={props.exporting === 'pdf' ? 'Exporting…' : 'PDF'} sub="Typeset with Typst." disabled={busy} onClick={() => props.onExport('pdf')} />
            <Row icon={FileText} title={props.exporting === 'docx' ? 'Exporting…' : 'Word (.docx)'} sub="Headings, lists, tables and code keep their styles." disabled={busy} onClick={() => props.onExport('docx')} />
            <p className="empty-note">Diagrams (```mermaid) are exported as code.</p>
          </>
        )}
        {props.view === 'toc' && (
          <>
            {back}
            {props.headings.length === 0 && <p className="empty-note">No headings in this file yet. Start a line with # to add one.</p>}
            <nav aria-label="Outline">
              {props.headings.map((h) => (
                <button
                  type="button"
                  key={h.line}
                  className="toc-item"
                  style={{ paddingLeft: `calc(var(--space-4) + ${h.level - 1} * var(--space-3))` }}
                  onClick={() => props.onHeading(h.line)}
                >
                  {h.text || '(empty heading)'}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>
    </aside>
  );
}
