import { IconFilePlus, IconFileText, IconFolderOpen } from '@tabler/icons-react';
import { basename, dirname, type Recent } from '../services/fs';
import { button } from './ui';

export function StartScreen({ recents, onNew, onOpenFile, onOpenFolder, onRecent }: {
  recents: Recent[];
  onNew: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onRecent: (path: string) => void;
}) {
  return (
    <div className="mx-auto w-full max-w-160 flex-1 overflow-auto bg-bg px-4 py-12 text-fg">
      <h1 className="mx-0 mt-0 mb-6 text-[2rem]/10 font-bold">Easy Markdown</h1>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button.primary} onClick={onNew}><IconFilePlus size={16} aria-hidden /> Novo arquivo</button>
        <button type="button" className={button.secondary} onClick={onOpenFile}><IconFileText size={16} aria-hidden /> Abrir arquivo</button>
        <button type="button" className={button.secondary} onClick={onOpenFolder}><IconFolderOpen size={16} aria-hidden /> Abrir pasta</button>
      </div>
      {recents.length > 0 && (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title" className="mx-0 mt-8 mb-2 text-sm font-normal text-muted uppercase">Recentes</h2>
          <ul className="m-0 list-none p-0">
            {recents.map((r) => (
              <li key={r.path}>
                <button type="button" className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md p-2 text-left text-fg hover:bg-panel-strong" onClick={() => onRecent(r.path)} title={r.path}>
                  {r.isDir ? <IconFolderOpen size={16} aria-hidden /> : <IconFileText size={16} aria-hidden />}
                  <span className="flex-none font-semibold">{basename(r.path) || r.path}</span>
                  <span className="min-w-0 truncate text-sm text-muted tabular-nums">{dirname(r.path)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-8 text-sm text-muted">Você também pode soltar um arquivo .md ou uma pasta nesta janela.</p>
    </div>
  );
}
