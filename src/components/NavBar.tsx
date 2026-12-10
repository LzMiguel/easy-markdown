import { useState, type ComponentType, type KeyboardEvent } from 'react';
import { IconArrowBackUp, IconArrowForwardUp, IconBold, IconCode, IconFolder, IconHeading, IconItalic, IconLink, IconList, IconListCheck, IconListNumbers, IconMenu2, IconPhoto, IconQuote, IconStrikethrough, IconTable } from '@tabler/icons-react';
import type { FormatKind } from '../format';
import { SHORTCUTS } from './Editor';
import { IconButton, iconButton, INPUT } from './ui';

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
const GROUPS: [FormatKind, string, Icon][][] = [
  [['bold', 'Negrito', IconBold], ['italic', 'Itálico', IconItalic], ['heading', 'Título', IconHeading], ['strike', 'Tachado', IconStrikethrough]],
  [['ul', 'Lista com marcadores', IconList], ['ol', 'Lista numerada', IconListNumbers], ['check', 'Lista de tarefas', IconListCheck]],
  [['quote', 'Citação', IconQuote], ['code', 'Código', IconCode], ['table', 'Tabela', IconTable], ['link', 'Link', IconLink], ['image', 'Imagem', IconPhoto]],
];

export function NavBar(props: {
  title: string;
  dirty: boolean;
  explorerOpen: boolean;
  menuOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onExplorer: () => void;
  onMenu: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFormat: (k: FormatKind) => void;
  onRename: (name: string) => void;
}) {
  // Roving tabindex: one Tab stop for the toolbar, arrows move inside it
  const [active, setActive] = useState(0);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
    e.preventDefault();
    btns[next]?.focus();
    setActive(Number(btns[next]?.dataset.idx ?? 0));
  };
  let idx = 0;
  const tab = () => { const i = idx++; return { tabIndex: i === active ? 0 : -1, 'data-idx': i }; };

  return (
    <header className="flex h-10 flex-none items-center gap-1 border-b border-line bg-panel px-2 print:hidden">
      <IconButton variant="chrome" icon={IconFolder} label="Arquivos" pressed={props.explorerOpen} onClick={props.onExplorer} />
      <div className="ml-2 flex min-w-0 gap-3 overflow-x-auto [scrollbar-width:none]" role="toolbar" aria-label="Formatação" onKeyDown={onKey}>
        <div className="flex flex-none gap-1">
          <TB {...tab()} icon={IconArrowBackUp} label="Desfazer" shortcut="Ctrl+Z" disabled={!props.canUndo} onClick={props.onUndo} />
          <TB {...tab()} icon={IconArrowForwardUp} label="Refazer" shortcut="Ctrl+Y" disabled={!props.canRedo} onClick={props.onRedo} />
        </div>
        {GROUPS.map((g, gi) => (
          <div className="flex flex-none gap-1" key={gi}>
            {g.map(([kind, label, icon]) => (
              <TB {...tab()} key={kind} icon={icon} label={label} shortcut={SHORTCUTS[kind]} onClick={() => props.onFormat(kind)} />
            ))}
          </div>
        ))}
      </div>
      <EditableTitle title={props.title} onRename={props.onRename} />
      {props.dirty && <span className="size-2 flex-none rounded-full bg-warning" role="img" aria-label="Alterações não salvas" title="Alterações não salvas" />}
      <IconButton variant="chrome" icon={IconMenu2} label="Menu" pressed={props.menuOpen} tipSide="left" onClick={props.onMenu} />
    </header>
  );
}

function TB(p: { tabIndex: number; 'data-idx': number; icon: Icon; label: string; shortcut: string; disabled?: boolean; onClick: () => void }) {
  const Icon = p.icon;
  return (
    <button
      type="button"
      className={iconButton('below')}
      aria-label={p.label}
      aria-keyshortcuts={p.shortcut.replace('Ctrl', 'Control')}
      data-tip={`${p.label}  ${p.shortcut}`}
      data-idx={p['data-idx']}
      tabIndex={p.tabIndex}
      disabled={p.disabled}
      // keep the editor's selection: don't take focus on mouse down
      onMouseDown={(e) => e.preventDefault()}
      onClick={p.onClick}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}

function EditableTitle({ title, onRename }: { title: string; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <button type="button" className="title-btn ml-auto min-w-[6em] max-w-[40%] flex-initial cursor-text truncate rounded-md px-2 py-1 text-sm font-semibold text-fg decoration-dotted hover:underline in-[.is-narrow]:max-w-[30%]" aria-label={`Renomear arquivo: ${title}`} title={title} onClick={() => setEditing(true)}>
        {title}
      </button>
    );
  }
  let done = false;
  const finish = (v: string | null) => {
    if (done) return;
    done = true;
    if (v !== null && v.trim() && v.trim() !== title) onRename(v);
    setEditing(false);
    // focus goes back to the title button after it re-renders
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.title-btn')?.focus());
  };
  return (
    <input
      className={`${INPUT} ml-auto h-8 w-[min(320px,40%)]`}
      aria-label="Nome do arquivo"
      defaultValue={title}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value);
        if (e.key === 'Escape') { e.stopPropagation(); finish(null); }
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}
