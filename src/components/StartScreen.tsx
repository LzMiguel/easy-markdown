import { IconFilePlus, IconFileText, IconFolderOpen } from '@tabler/icons-react';
import { basename, dirname, type Recent } from '../services/fs';

export function StartScreen({ recents, onNew, onOpenFile, onOpenFolder, onRecent }: {
  recents: Recent[];
  onNew: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onRecent: (path: string) => void;
}) {
  return (
    <div className="start">
      <h1>Easy Markdown</h1>
      <div className="start-actions">
        <button type="button" className="btn primary" onClick={onNew}><IconFilePlus size={16} aria-hidden /> Novo arquivo</button>
        <button type="button" className="btn secondary" onClick={onOpenFile}><IconFileText size={16} aria-hidden /> Abrir arquivo</button>
        <button type="button" className="btn secondary" onClick={onOpenFolder}><IconFolderOpen size={16} aria-hidden /> Abrir pasta</button>
      </div>
      {recents.length > 0 && (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title">Recentes</h2>
          <ul className="recent-list">
            {recents.map((r) => (
              <li key={r.path}>
                <button type="button" onClick={() => onRecent(r.path)} title={r.path}>
                  {r.isDir ? <IconFolderOpen size={16} aria-hidden /> : <IconFileText size={16} aria-hidden />}
                  <span className="recent-name">{basename(r.path) || r.path}</span>
                  <span className="recent-dir">{dirname(r.path)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="start-hint">Você também pode soltar um arquivo .md ou uma pasta nesta janela.</p>
    </div>
  );
}
