import { useEffect, useRef, type ComponentType } from 'react';
import { IconArrowLeft, IconClock, IconDeviceDesktop, IconDeviceFloppy, IconFileDownload, IconFileExport, IconFilePlus, IconFileText, IconFileTypeDocx, IconFileTypeHtml, IconFileTypePdf, IconFolderOpen, IconListTree, IconMoon, IconPrinter, IconSun, IconX } from '@tabler/icons-react';
import type { Heading } from '../markdown';
import type { ExportFormat } from '../services/export';
import { EMPTY_NOTE, IconButton, SLIDE, SLIDE_HEADER } from './ui';

export type MenuView = 'main' | 'export' | 'toc';
export type Theme = 'system' | 'light' | 'dark';

function Row({ icon: Icon, title, sub, kbd, disabled, onClick }: {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  title: string; sub?: string; kbd?: string; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" className="flex min-h-12 w-full cursor-pointer items-start gap-3 px-4 py-2 text-left text-fg hover:bg-panel-strong [&_svg]:mt-px [&_svg]:flex-none [&_svg]:text-icon" disabled={disabled} onClick={onClick}>
      <Icon size={18} aria-hidden />
      <span><b className="block text-sm font-semibold">{title}</b>{sub && <small className="block text-xs font-normal text-muted">{sub}</small>}</span>
      {kbd && <kbd>{kbd}</kbd>}
    </button>
  );
}

const THEME_NAME: Record<Theme, string> = { system: 'Sistema', light: 'Claro', dark: 'Escuro' };
const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_ICON = { system: IconDeviceDesktop, light: IconSun, dark: IconMoon };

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

  const back = <Row icon={IconArrowLeft} title="Voltar" onClick={() => props.setView('main')} />;
  const titles: Record<MenuView, string> = { main: 'Menu', export: 'Exportar', toc: 'Sumário' };
  const busy = props.exporting !== null;

  return (
    <aside className={`${SLIDE} absolute top-0 right-0 z-30 w-70 border-l border-line shadow-panel in-[.is-narrow]:right-0`} aria-label="Menu">
      <div className={SLIDE_HEADER}>
        <span className="ml-2 text-sm font-semibold tracking-wider uppercase">{titles[props.view]}</span>
        <IconButton variant="panel" icon={IconX} label="Fechar menu" className="ml-auto" tipSide="left" onClick={props.onClose} />
      </div>
      <div className="flex-1 overflow-auto pb-4" ref={body}>
        {props.view === 'main' && (
          <>
            <Row icon={IconFilePlus} title="Novo arquivo" kbd="Ctrl+N" onClick={props.onNew} />
            <Row icon={IconFileText} title="Abrir arquivo…" kbd="Ctrl+O" onClick={props.onOpenFile} />
            <Row icon={IconFolderOpen} title="Abrir pasta…" onClick={props.onOpenFolder} />
            <Row icon={IconDeviceFloppy} title="Salvar" kbd="Ctrl+S" disabled={!props.hasDoc} onClick={props.onSave} />
            <Row icon={IconFileExport} title="Salvar como…" disabled={!props.hasDoc} onClick={props.onSaveAs} />
            <div className="mx-4 my-2 h-px bg-line" />
            <Row icon={IconFileDownload} title="Exportar" sub="HTML, PDF ou Word, offline." disabled={!props.hasDoc} onClick={() => props.setView('export')} />
            <Row icon={IconListTree} title="Sumário" sub="Ir para um título." disabled={!props.hasDoc} onClick={() => props.setView('toc')} />
            <Row icon={IconPrinter} title="Imprimir" disabled={!props.hasDoc} onClick={props.onPrint} />
            <div className="mx-4 my-2 h-px bg-line" />
            <Row icon={THEME_ICON[props.theme]} title={`Tema: ${THEME_NAME[props.theme]}`} sub="Clique para trocar." onClick={() => props.onTheme(THEME_NEXT[props.theme])} />
            <Row icon={IconClock} title={`Salvamento automático: ${props.autosave ? 'Ligado' : 'Desligado'}`} sub={props.autosave ? 'Salva um segundo depois que você para de digitar.' : 'Salve com Ctrl+S.'} onClick={() => props.onAutosave(!props.autosave)} />
          </>
        )}
        {props.view === 'export' && (
          <>
            {back}
            <Row icon={IconFileTypeHtml} title={props.exporting === 'html' ? 'Exportando…' : 'Página HTML'} sub="Um arquivo só, com estilos e imagens dentro." disabled={busy} onClick={() => props.onExport('html')} />
            <Row icon={IconFileTypePdf} title={props.exporting === 'pdf' ? 'Exportando…' : 'PDF'} sub="Diagramado com Typst." disabled={busy} onClick={() => props.onExport('pdf')} />
            <Row icon={IconFileTypeDocx} title={props.exporting === 'docx' ? 'Exportando…' : 'Word (.docx)'} sub="Títulos, listas, tabelas e código mantêm seus estilos." disabled={busy} onClick={() => props.onExport('docx')} />
            <p className={EMPTY_NOTE}>Diagramas (```mermaid) são exportados como código.</p>
          </>
        )}
        {props.view === 'toc' && (
          <>
            {back}
            {props.headings.length === 0 && <p className={EMPTY_NOTE}>Ainda não há títulos neste arquivo. Comece uma linha com # para criar um.</p>}
            <nav aria-label="Sumário">
              {props.headings.map((h) => (
                <button
                  type="button"
                  key={h.line}
                  className="block w-full cursor-pointer truncate px-4 py-2 text-left text-fg hover:bg-panel-strong"
                  style={{ paddingLeft: 16 + (h.level - 1) * 12 }}
                  onClick={() => props.onHeading(h.line)}
                >
                  {h.text || '(título vazio)'}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>
    </aside>
  );
}
