// Typed clients for the Rust file-system commands (src-tauri/src/commands/fs.rs, config.rs).
// Components never import @tauri-apps/api: everything goes through src/services/.
import { convertFileSrc, invoke } from '@tauri-apps/api/core';

export type FileNode = { name: string; path: string; isDir: boolean; children: FileNode[] };
export type LineEnding = 'lf' | 'crlf';
export type FileContent = {
  path: string;
  name: string;
  content: string; // always \n line endings
  lineEnding: LineEnding;
  modifiedMs: number;
  lossy: boolean; // the file was not valid UTF-8
};
export type Opened = { path: string; isDir: boolean };
export type Recent = { path: string; isDir: boolean };

/** Tauri rejects with the Rust `Err(String)`; turn anything else into a readable message too. */
export const message = (e: unknown) => (typeof e === 'string' ? e : e instanceof Error ? e.message : String(e));

export const readTree = (path: string) => invoke<FileNode[]>('read_directory_tree', { path });
export const readFile = (path: string) => invoke<FileContent>('read_markdown_file', { path });
/** Atomic write. Resolves with the new modification time. */
export const writeFile = (path: string, content: string, lineEnding: LineEnding) =>
  invoke<number>('write_markdown_file', { path, content, lineEnding });
/** null when the file no longer exists. */
export const fileModified = (path: string) => invoke<number | null>('file_modified', { path });
export const createFile = (dir: string, name: string) => invoke<string>('create_file', { dir, name });
export const createFolder = (dir: string, name: string) => invoke<string>('create_folder', { dir, name });
/** Renames in place; resolves with the new path. */
export const renamePath = (path: string, newName: string) => invoke<string>('rename_path', { path, newName });
export const deleteToTrash = (path: string) => invoke<void>('delete_to_trash', { path });

// Opening goes through Rust so only user-chosen paths ever become readable/writable.
export const pickFolder = () => invoke<Opened | null>('pick_folder');
export const pickFile = () => invoke<Opened | null>('pick_file');
export const pickSavePath = (suggestedName: string) => invoke<string | null>('pick_save_path', { suggestedName });
export const openRecent = (path: string) => invoke<Opened>('open_recent', { path });
export const activatePath = (path: string) => invoke<Opened>('activate_path', { path });
/** %USERPROFILE%\Easy Markdown, created on first run; `welcome` is set only then. */
export const defaultWorkspace = () => invoke<{ root: string; welcome: string | null }>('default_workspace');
export const recentList =() => invoke<Recent[]>('recent_list');
/** URL the preview can load a local file from (asset protocol; the backend allows only opened folders). */
export const fileUrl = (path: string) => convertFileSrc(path);

// ---- path helpers (Windows paths from the backend) ----
export const basename = (p: string) => p.slice(Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')) + 1);
export const dirname = (p: string) => p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')));
export const stem = (name: string) => (name.lastIndexOf('.') > 0 ? name.slice(0, name.lastIndexOf('.')) : name);
export const ext = (name: string) => (name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.')) : '');
export const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase(); // NTFS is case-insensitive
/** `p` is `parent` itself or somewhere inside it. */
export const isWithin = (p: string, parent: string) =>
  samePath(p, parent) || p.toLowerCase().startsWith(parent.toLowerCase().replace(/[\\/]$/, '') + '\\');
