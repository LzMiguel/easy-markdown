import { FilePlus, FileText, FolderOpen } from 'lucide-react';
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
        <button type="button" className="btn primary" onClick={onNew}><FilePlus size={16} aria-hidden /> New file</button>
        <button type="button" className="btn secondary" onClick={onOpenFile}><FileText size={16} aria-hidden /> Open file</button>
        <button type="button" className="btn secondary" onClick={onOpenFolder}><FolderOpen size={16} aria-hidden /> Open folder</button>
      </div>
      {recents.length > 0 && (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title">Recent</h2>
          <ul className="recent-list">
            {recents.map((r) => (
              <li key={r.path}>
                <button type="button" onClick={() => onRecent(r.path)} title={r.path}>
                  {r.isDir ? <FolderOpen size={16} aria-hidden /> : <FileText size={16} aria-hidden />}
                  <span className="recent-name">{basename(r.path) || r.path}</span>
                  <span className="recent-dir">{dirname(r.path)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="start-hint">You can also drop a .md file or a folder on this window.</p>
    </div>
  );
}
