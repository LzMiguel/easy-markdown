import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { IconChevronDown, IconChevronRight, IconFilePlus, IconFolder, IconFolderOpen, IconFolderPlus, IconMarkdown, IconPencil, IconTrash, IconX } from '@tabler/icons-react';
import { basename, samePath, type FileNode } from '../services/fs';
import { button, EMPTY_NOTE, IconButton, INPUT, SLIDE, SLIDE_HEADER } from './ui';

type Row = { node: FileNode; level: number; empty?: boolean };

function visibleRows(tree: FileNode[], expanded: Set<string>): Row[] {
  const rows: Row[] = [];
  const walk = (nodes: FileNode[], level: number) => {
    for (const n of nodes) {
      rows.push({ node: n, level });
      if (n.isDir && expanded.has(n.path)) {
        if (n.children.length) walk(n.children, level + 1);
        else rows.push({ node: { ...n, path: `${n.path}\u0000empty` }, level: level + 1, empty: true });
      }
    }
  };
  walk(tree, 1);
  return rows;
}

export function findParent(tree: FileNode[], path: string, parent: string | null = null): string | null | undefined {
  for (const n of tree) {
    if (samePath(n.path, path)) return parent;
    if (n.isDir) {
      const found = findParent(n.children, path, n.path);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

export function Explorer(props: {
  root: string | null;
  tree: FileNode[];
  currentPath: string | null;
  selectedPath: string | null;
  renamingPath: string | null;
  expanded: Set<string>;
  onSelect: (path: string) => void;
  onOpen: (path: string) => void;
  onToggle: (path: string) => void;
  onCreate: (kind: 'file' | 'folder') => void;
  onRenameStart: (path: string | null) => void;
  onRename: (path: string, name: string) => void;
  onTrash: (path: string) => void;
  onOpenFolder: () => void;
  onClose: () => void;
}) {
  const rows = useMemo(() => visibleRows(props.tree, props.expanded), [props.tree, props.expanded]);
  const real = rows.filter((r) => !r.empty);
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const tabPath = real.some((r) => r.node.path === focusPath) ? focusPath : (props.selectedPath ?? real[0]?.node.path);
  const target = props.selectedPath ?? props.currentPath;

  const activate = (n: FileNode) => {
    props.onSelect(n.path);
    if (n.isDir) props.onToggle(n.path);
    else props.onOpen(n.path);
  };

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (props.renamingPath) return;
    // the key goes to the item that has focus, even before its onFocus re-render lands
    const focused = (e.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]')?.dataset.path;
    const i = real.findIndex((r) => r.node.path === (focused ?? tabPath));
    const cur = real[i]?.node;
    const focus = (path?: string | null) => {
      if (!path) return;
      setFocusPath(path);
      props.onSelect(path);
      document.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)?.focus();
    };
    const keys: Record<string, () => void> = {
      ArrowDown: () => focus(real[i + 1]?.node.path),
      ArrowUp: () => focus(real[i - 1]?.node.path),
      Home: () => focus(real[0]?.node.path),
      End: () => focus(real[real.length - 1]?.node.path),
      ArrowRight: () => { if (cur?.isDir && !props.expanded.has(cur.path)) props.onToggle(cur.path); },
      ArrowLeft: () => {
        if (cur?.isDir && props.expanded.has(cur.path)) props.onToggle(cur.path);
        else if (cur) focus(findParent(props.tree, cur.path));
      },
      Enter: () => { if (cur) activate(cur); },
      F2: () => { if (cur) props.onRenameStart(cur.path); },
      Delete: () => { if (cur) props.onTrash(cur.path); },
    };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
  };

  return (
    <aside className={`${SLIDE} w-60 border-r border-line in-[.is-narrow]:left-0`} aria-label="Arquivos">
      <div className={SLIDE_HEADER}>
        <IconButton variant="panel" icon={IconFilePlus} label="Novo arquivo" disabled={!props.root} onClick={() => props.onCreate('file')} />
        <IconButton variant="panel" icon={IconFolderPlus} label="Nova pasta" disabled={!props.root} onClick={() => props.onCreate('folder')} />
        <IconButton variant="panel" icon={IconTrash} label="Mover para a Lixeira" disabled={!props.root || !target} onClick={() => target && props.onTrash(target)} />
        <IconButton variant="panel" icon={IconPencil} label="Renomear" disabled={!props.root || !target} onClick={() => target && props.onRenameStart(target)} />
        <IconButton variant="panel" icon={IconX} label="Fechar arquivos" className="ml-auto" onClick={props.onClose} />
      </div>
      {!props.root ? (
        <div className={EMPTY_NOTE}>
          <p>Nenhuma pasta aberta.</p>
          <button type="button" className={button.secondary} onClick={props.onOpenFolder}><IconFolderOpen size={16} aria-hidden /> Abrir pasta</button>
        </div>
      ) : (
        <>
          <div className="truncate px-4 py-2 text-sm font-semibold" title={props.root}>{basename(props.root) || props.root}</div>
          {rows.length === 0 && <p className={EMPTY_NOTE}>Esta pasta ainda não tem arquivos Markdown.</p>}
          <ul role="tree" aria-label="Arquivos" className="m-0 flex-1 list-none overflow-auto px-0 py-1" onKeyDown={onKey}>
            {rows.map(({ node: n, level, empty }) => {
              const pad = { paddingLeft: 8 + (level - 1) * 16 };
              if (empty) return <li key={n.path} className="flex h-8 items-center pr-2 whitespace-nowrap text-muted italic" role="none" style={pad}>Vazia</li>;
              const open = props.expanded.has(n.path);
              const Chevron = open ? IconChevronDown : IconChevronRight;
              const Icon = n.isDir ? (open ? IconFolderOpen : IconFolder) : IconMarkdown;
              const isCurrent = !!props.currentPath && samePath(n.path, props.currentPath);
              return (
                <li
                  key={n.path}
                  data-path={n.path}
                  role="treeitem"
                  aria-level={level}
                  aria-selected={!!props.selectedPath && samePath(n.path, props.selectedPath)}
                  aria-expanded={n.isDir ? open : undefined}
                  aria-current={isCurrent ? 'page' : undefined}
                  tabIndex={n.path === tabPath ? 0 : -1}
                  className={`flex h-8 cursor-pointer items-center gap-2 pr-2 whitespace-nowrap -outline-offset-2 hover:bg-panel-strong aria-selected:bg-selected [&_svg]:flex-none [&_svg]:text-icon ${isCurrent ? 'font-semibold' : ''}`}
                  style={pad}
                  onClick={() => { setFocusPath(n.path); if (props.renamingPath !== n.path) activate(n); }}
                  onFocus={() => setFocusPath(n.path)}
                >
                  {n.isDir ? <Chevron size={16} aria-hidden /> : <span className="w-4 flex-none" />}
                  <Icon size={16} aria-hidden />
                  {props.renamingPath === n.path ? (
                    <RenameInput name={n.name} isFile={!n.isDir} onDone={(name) => { if (name !== null) props.onRename(n.path, name); props.onRenameStart(null); }} />
                  ) : (
                    <span className="min-w-0 truncate" title={n.path}>{n.name}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </aside>
  );
}

function RenameInput({ name, isFile, onDone }: { name: string; isFile: boolean; onDone: (name: string | null) => void }) {
  const done = useRef(false);
  const finish = (v: string | null) => { if (!done.current) { done.current = true; onDone(v); } };
  return (
    <input
      className={`${INPUT} h-6 min-w-0 flex-1`}
      aria-label="Novo nome"
      defaultValue={name}
      autoFocus
      // select the name without the extension, like Explorer does
      onFocus={(e) => { const dot = name.lastIndexOf('.'); e.currentTarget.setSelectionRange(0, isFile && dot > 0 ? dot : name.length); }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(e.currentTarget.value);
        if (e.key === 'Escape') finish(null);
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}
