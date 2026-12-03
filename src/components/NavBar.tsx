import { useState, type ComponentType, type KeyboardEvent } from 'react';
import {
  Bold, Code, FileDown, Folder, Heading, Image, Italic, Link, List, ListChecks, ListOrdered, Menu as MenuIcon,
  Quote, Redo2, Strikethrough, Table, Undo2,
} from 'lucide-react';
import type { FormatKind } from '../format';
import { SHORTCUTS } from './Editor';
import { IconButton } from './ui';

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
const GROUPS: [FormatKind, string, Icon][][] = [
  [['bold', 'Bold', Bold], ['italic', 'Italic', Italic], ['heading', 'Heading', Heading], ['strike', 'Strikethrough', Strikethrough]],
  [['ul', 'Bulleted list', List], ['ol', 'Numbered list', ListOrdered], ['check', 'Task list', ListChecks]],
  [['quote', 'Quote', Quote], ['code', 'Code', Code], ['table', 'Table', Table], ['link', 'Link', Link], ['image', 'Image', Image]],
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
  onExport: () => void;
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
    <header className="navbar">
      <IconButton variant="chrome" icon={Folder} label="Files" pressed={props.explorerOpen} onClick={props.onExplorer} />
      <div className="toolbar" role="toolbar" aria-label="Formatting" onKeyDown={onKey}>
        <div className="grp">
          <TB {...tab()} icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!props.canUndo} onClick={props.onUndo} />
          <TB {...tab()} icon={Redo2} label="Redo" shortcut="Ctrl+Y" disabled={!props.canRedo} onClick={props.onRedo} />
        </div>
        {GROUPS.map((g, gi) => (
          <div className="grp" key={gi}>
            {g.map(([kind, label, icon]) => (
              <TB {...tab()} key={kind} icon={icon} label={label} shortcut={SHORTCUTS[kind]} onClick={() => props.onFormat(kind)} />
            ))}
          </div>
        ))}
      </div>
      <EditableTitle title={props.title} onRename={props.onRename} />
      {props.dirty && <span className="dirty-dot" role="img" aria-label="Unsaved changes" title="Unsaved changes" />}
      <IconButton variant="chrome" icon={FileDown} label="Export" onClick={props.onExport} />
      <IconButton variant="chrome" icon={MenuIcon} label="Menu" pressed={props.menuOpen} tipSide="left" onClick={props.onMenu} />
    </header>
  );
}

function TB(p: { tabIndex: number; 'data-idx': number; icon: Icon; label: string; shortcut: string; disabled?: boolean; onClick: () => void }) {
  const Icon = p.icon;
  return (
    <button
      type="button"
      className="ib chrome"
      aria-label={p.label}
      aria-keyshortcuts={p.shortcut.replace('Ctrl', 'Control')}
      data-tip={`${p.label}  ${p.shortcut}`}
      data-tip-side="below"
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
      <button type="button" className="title-btn" aria-label={`Rename file: ${title}`} title={title} onClick={() => setEditing(true)}>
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
      className="input chrome title-input"
      aria-label="File name"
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
