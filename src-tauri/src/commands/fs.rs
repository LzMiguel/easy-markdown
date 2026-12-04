//! File-system commands. Every path is checked against services::scope first.
//! Writes are atomic (temp file + rename), deletes go to the Windows Recycle Bin.

use serde::Serialize;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use super::config;
use crate::services::{scope::Scope, watcher::Watcher};

const MAX_FILE_BYTES: u64 = 20 * 1024 * 1024;
const MAX_TREE_ENTRIES: usize = 5_000;
const MAX_TREE_DEPTH: usize = 12;
pub const MD_EXTENSIONS: [&str; 4] = ["md", "markdown", "mdown", "txt"];

// ---------- helpers ----------

fn err(action: &str, p: &Path, e: io::Error) -> String {
    format!("Não foi possível {action} \"{}\": {e}", p.display())
}

fn mtime_ms(p: &Path) -> io::Result<u64> {
    let t = fs::metadata(p)?.modified()?;
    Ok(t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0))
}

pub fn is_markdown(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MD_EXTENSIONS.iter().any(|m| m.eq_ignore_ascii_case(e)))
}

/// Write to a temp file in the same folder, flush it to disk, then rename it over the target,
/// so a crash or power loss leaves either the old file or the new one, never half of one.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let dir = path
        .parent()
        .ok_or_else(|| io::Error::other("sem pasta pai"))?;
    let name = path
        .file_name()
        .ok_or_else(|| io::Error::other("sem nome de arquivo"))?
        .to_string_lossy();
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp = dir.join(format!(".{name}.{}-{nanos}.tmp", std::process::id()));
    let result = (|| {
        let mut f = File::create_new(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, path) // replaces an existing file on Windows (MoveFileEx REPLACE_EXISTING)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

// ---------- tree ----------

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<FileNode>,
}

fn list(dir: &Path, depth: usize, count: &mut usize) -> Result<Vec<FileNode>, String> {
    let mut out = vec![];
    let entries = fs::read_dir(dir).map_err(|e| err("ler", dir, e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        // hidden files, our own temp files, and dependency folders are noise in a notes tree
        if name.starts_with('.') || name == "node_modules" {
            continue;
        }
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_symlink() {
            continue; // never follow links out of the opened folder
        }
        if ft.is_dir() || is_markdown(&path) {
            *count += 1;
            if *count > MAX_TREE_ENTRIES {
                return Err(format!(
                    "Esta pasta tem mais de {MAX_TREE_ENTRIES} notas e pastas. Abra uma pasta menor."
                ));
            }
            let children = if ft.is_dir() && depth < MAX_TREE_DEPTH {
                list(&path, depth + 1, count)?
            } else {
                vec![]
            };
            out.push(FileNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: ft.is_dir(),
                children,
            });
        }
    }
    out.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(out)
}

#[tauri::command]
pub async fn read_directory_tree(
    scope: State<'_, Scope>,
    path: String,
) -> Result<Vec<FileNode>, String> {
    let root = scope.check(&path)?;
    tauri::async_runtime::spawn_blocking(move || list(&root, 0, &mut 0))
        .await
        .map_err(|e| e.to_string())?
}

// ---------- read / write ----------

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileContent {
    pub path: String,
    pub name: String,
    /// Always "\n" line endings; `line_ending` says how to write it back.
    pub content: String,
    pub line_ending: LineEnding,
    pub modified_ms: u64,
    /// The file was not valid UTF-8; unreadable bytes became U+FFFD.
    pub lossy: bool,
}

#[derive(Serialize, serde::Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    Lf,
    Crlf,
}

pub fn decode(bytes: &[u8]) -> (String, LineEnding, bool) {
    let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
    let (text, lossy) = match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_owned(), false),
        Err(_) => (String::from_utf8_lossy(bytes).into_owned(), true),
    };
    let ending = if text.contains("\r\n") {
        LineEnding::Crlf
    } else {
        LineEnding::Lf
    };
    (text.replace("\r\n", "\n"), ending, lossy)
}

pub fn encode(content: &str, ending: LineEnding) -> Vec<u8> {
    let lf = content.replace("\r\n", "\n");
    match ending {
        LineEnding::Lf => lf.into_bytes(),
        LineEnding::Crlf => lf.replace('\n', "\r\n").into_bytes(),
    }
}

fn read_file(p: &Path) -> Result<FileContent, String> {
    let meta = fs::metadata(p).map_err(|e| err("abrir", p, e))?;
    if meta.len() > MAX_FILE_BYTES {
        return Err(format!("\"{}\" é maior que 20 MB.", p.display()));
    }
    let bytes = fs::read(p).map_err(|e| err("ler", p, e))?;
    let (content, line_ending, lossy) = decode(&bytes);
    Ok(FileContent {
        path: p.to_string_lossy().into_owned(),
        name: p
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        content,
        line_ending,
        modified_ms: mtime_ms(p).map_err(|e| err("ler", p, e))?,
        lossy,
    })
}

// async: off the UI thread, so a big file or a slow disk does not freeze the window
#[tauri::command(async)]
pub fn read_markdown_file(scope: State<'_, Scope>, path: String) -> Result<FileContent, String> {
    read_file(&scope.check(&path)?)
}

/// Returns the new modification time, so the frontend can tell its own writes from outside edits.
#[tauri::command(async)]
pub fn write_markdown_file(
    scope: State<'_, Scope>,
    path: String,
    content: String,
    line_ending: LineEnding,
) -> Result<u64, String> {
    let p = scope.check(&path)?;
    atomic_write(&p, &encode(&content, line_ending)).map_err(|e| err("salvar", &p, e))?;
    mtime_ms(&p).map_err(|e| err("salvar", &p, e))
}

/// None when the file is gone.
#[tauri::command]
pub fn file_modified(scope: State<'_, Scope>, path: String) -> Option<u64> {
    scope.check(&path).ok().and_then(|p| mtime_ms(&p).ok())
}

// ---------- create / rename / delete ----------

#[tauri::command]
pub fn create_file(scope: State<'_, Scope>, dir: String, name: String) -> Result<String, String> {
    create(&scope, &dir, &name, false)
}

#[tauri::command]
pub fn create_folder(scope: State<'_, Scope>, dir: String, name: String) -> Result<String, String> {
    create(&scope, &dir, &name, true)
}

fn create(scope: &Scope, dir: &str, name: &str, folder: bool) -> Result<String, String> {
    let p = scope.check_new(dir, name)?;
    let made = if folder {
        fs::create_dir(&p)
    } else {
        File::create_new(&p).map(drop)
    };
    made.map_err(|e| match e.kind() {
        io::ErrorKind::AlreadyExists => format!("\"{name}\" já existe aqui."),
        _ => err("criar", &p, e),
    })?;
    Ok(p.to_string_lossy().into_owned())
}

/// Renames in place: the new name stays in the same folder.
#[tauri::command]
pub fn rename_path(
    scope: State<'_, Scope>,
    path: String,
    new_name: String,
) -> Result<String, String> {
    rename(&scope, &path, &new_name)
}

fn rename(scope: &Scope, path: &str, new_name: &str) -> Result<String, String> {
    let old = scope.check(path)?;
    crate::services::scope::validate_name(new_name)?;
    let dir = old.parent().ok_or("Não é possível renomear uma unidade.")?;
    let new = dir.join(new_name);
    // a case-only rename (água.md -> Água.md) is the same file on Windows, so allow it
    let same_file = new.to_string_lossy().to_lowercase() == old.to_string_lossy().to_lowercase();
    if new.exists() && !same_file {
        return Err(format!("\"{new_name}\" já existe aqui."));
    }
    fs::rename(&old, &new).map_err(|e| err("renomear", &old, e))?;
    if new.is_file() {
        scope.allow_file(&new)?; // a renamed single file stays open
    }
    Ok(new.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn delete_to_trash(scope: State<'_, Scope>, path: String) -> Result<(), String> {
    let p = scope.check(&path)?;
    trash::delete(&p).map_err(|e| {
        format!(
            "Não foi possível mover \"{}\" para a Lixeira: {e}",
            p.display()
        )
    })
}

// ---------- opening: dialogs, recents, drops ----------

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Opened {
    pub path: String,
    pub is_dir: bool,
}

/// Start watching, let the preview load images from it, and remember it. `p` must already be in scope.
pub fn activate(app: &AppHandle, watcher: &Watcher, p: &Path) -> Result<Opened, String> {
    let is_dir = p.is_dir();
    let (target, recursive) = if is_dir {
        (p, true)
    } else {
        (p.parent().unwrap_or(p), false)
    };
    if let Err(e) = watcher.watch(app, target, recursive) {
        log::warn!("{e}"); // the editor still works without live reload
    }
    // read-only, images only (the CSP gives asset URLs to img-src, not to fetch); subfolders like img/ included
    if let Err(e) = app.asset_protocol_scope().allow_directory(target, true) {
        log::warn!("{e}"); // the preview just shows broken images
    }
    config::add_recent(app, p, is_dir);
    Ok(Opened {
        path: p.to_string_lossy().into_owned(),
        is_dir,
    })
}

fn open_path(
    app: &AppHandle,
    scope: &Scope,
    watcher: &Watcher,
    p: PathBuf,
) -> Result<Opened, String> {
    let c = if p.is_dir() {
        scope.allow_root(&p)?
    } else {
        scope.allow_file(&p)?
    };
    activate(app, watcher, &c)
}

#[tauri::command]
pub async fn pick_folder(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
) -> Result<Option<Opened>, String> {
    let Some(fp) = app
        .dialog()
        .file()
        .set_title("Abrir pasta")
        .blocking_pick_folder()
    else {
        return Ok(None);
    };
    let p = fp.into_path().map_err(|e| e.to_string())?;
    open_path(&app, &scope, &watcher, p).map(Some)
}

#[tauri::command]
pub async fn pick_file(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
) -> Result<Option<Opened>, String> {
    let Some(fp) = app
        .dialog()
        .file()
        .set_title("Abrir arquivo")
        .add_filter("Markdown", &MD_EXTENSIONS)
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let p = fp.into_path().map_err(|e| e.to_string())?;
    open_path(&app, &scope, &watcher, p).map(Some)
}

/// Save As: the chosen path becomes an allowed file (created empty), watched and in Recents.
#[tauri::command]
pub async fn pick_save_path(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
    suggested_name: String,
) -> Result<Option<String>, String> {
    let Some(fp) = app
        .dialog()
        .file()
        .set_title("Salvar como")
        .set_file_name(&suggested_name)
        .add_filter("Markdown", &["md"])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let p = fp.into_path().map_err(|e| e.to_string())?;
    if !p.exists() {
        File::create(&p).map_err(|e| err("criar", &p, e))?;
    }
    let c = scope.allow_file(&p)?;
    activate(&app, &watcher, &c).map(|o| Some(o.path))
}

#[tauri::command(async)]
pub fn open_recent(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
    path: String,
) -> Result<Opened, String> {
    // only what the user opened before; anything else must go through a dialog
    let r = config::is_recent(&app, &path).ok_or("Isso não está na sua lista de recentes.")?;
    let p = PathBuf::from(&r.path);
    if !p.exists() {
        return Err(format!("\"{}\" não existe mais.", r.path));
    }
    open_path(&app, &scope, &watcher, p)
}

const WELCOME: [(&str, &str); 2] = [
    ("Bem-vindo.md", include_str!("../../welcome/Bem-vindo.md")),
    ("Como usar.md", include_str!("../../welcome/Como usar.md")),
];

/// Creates `dir` with the welcome notes, only the first time: notes the user deletes stay deleted.
/// Returns the note to show when the folder was just created.
fn seed_default(dir: &Path) -> io::Result<Option<PathBuf>> {
    if dir.exists() {
        return Ok(None);
    }
    fs::create_dir_all(dir)?;
    for (name, text) in WELCOME {
        atomic_write(&dir.join(name), text.as_bytes())?;
    }
    Ok(Some(dir.join(WELCOME[0].0)))
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DefaultWorkspace {
    pub root: String,
    /// Set on first run only.
    pub welcome: Option<String>,
}

/// %USERPROFILE%\Easy Markdown, opened at startup.
#[tauri::command(async)]
pub fn default_workspace(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
) -> Result<DefaultWorkspace, String> {
    let dir = app
        .path()
        .home_dir()
        .map_err(|e| e.to_string())?
        .join("Easy Markdown");
    let welcome = seed_default(&dir).map_err(|e| err("criar", &dir, e))?;
    let root = open_path(&app, &scope, &watcher, dir)?.path;
    let welcome = welcome.and_then(|w| {
        w.file_name()
            .map(|n| format!("{root}\\{}", n.to_string_lossy()))
    });
    Ok(DefaultWorkspace { root, welcome })
}

/// For paths the user dropped on the window (already put in scope by the drop handler).
#[tauri::command]
pub fn activate_path(
    app: AppHandle,
    scope: State<'_, Scope>,
    watcher: State<'_, Watcher>,
    path: String,
) -> Result<Opened, String> {
    let p = scope.check(&path)?;
    activate(&app, &watcher, &p)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_replaces_and_leaves_no_temp_file() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("a.md");
        fs::write(&f, "old").unwrap();
        atomic_write(&f, b"new content").unwrap();
        assert_eq!(fs::read_to_string(&f).unwrap(), "new content");
        let names: Vec<_> = fs::read_dir(d.path())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(names, vec![std::ffi::OsString::from("a.md")]);
    }

    #[test]
    fn line_endings_bom_and_bad_utf8() {
        let (t, e, lossy) = decode(b"\xEF\xBB\xBFa\r\nb\r\n");
        assert_eq!((t.as_str(), e, lossy), ("a\nb\n", LineEnding::Crlf, false));
        assert_eq!(encode("a\nb\n", LineEnding::Crlf), b"a\r\nb\r\n");
        assert_eq!(encode("a\nb", LineEnding::Lf), b"a\nb");
        let (t, _, lossy) = decode(b"Caf\xe9");
        assert!(lossy && t.contains('\u{FFFD}'));
    }

    #[test]
    fn tree_lists_markdown_and_folders_sorted_and_skips_noise() {
        let d = tempfile::tempdir().unwrap();
        let r = d.path();
        fs::create_dir_all(r.join("zeta")).unwrap();
        fs::create_dir_all(r.join("Alpha")).unwrap();
        fs::create_dir_all(r.join(".git")).unwrap();
        fs::create_dir_all(r.join("node_modules")).unwrap();
        for f in [
            "b.md",
            "A.markdown",
            "photo.png",
            ".hidden.md",
            "zeta/inner.md",
        ] {
            fs::write(r.join(f), "x").unwrap();
        }
        let tree = list(r, 0, &mut 0).unwrap();
        let names: Vec<_> = tree.iter().map(|n| n.name.as_str()).collect();
        assert_eq!(names, ["Alpha", "zeta", "A.markdown", "b.md"]);
        assert_eq!(tree[1].children[0].name, "inner.md");
    }

    /// A temp folder opened as the workspace, with notes.md inside.
    fn workspace() -> (tempfile::TempDir, Scope, String) {
        let d = tempfile::tempdir().unwrap();
        fs::write(d.path().join("notes.md"), "x").unwrap();
        let s = Scope::default();
        let root = s
            .allow_root(d.path())
            .unwrap()
            .to_string_lossy()
            .into_owned();
        (d, s, root)
    }

    #[test]
    fn create_file_and_folder_refuse_a_taken_name() {
        let (_d, s, root) = workspace();
        assert!(Path::new(&create(&s, &root, "new.md", false).unwrap()).is_file());
        assert!(Path::new(&create(&s, &root, "Arquivo", true).unwrap()).is_dir());
        // NTFS is case-insensitive: NOTES.md is notes.md
        for (name, folder) in [
            ("notes.md", false),
            ("NOTES.md", false),
            ("Arquivo", true),
            ("new.md", true),
        ] {
            assert_eq!(
                create(&s, &root, name, folder).unwrap_err(),
                format!("\"{name}\" já existe aqui.")
            );
        }
    }

    #[test]
    fn rename_stays_in_the_folder_refuses_taken_names_and_allows_case_only() {
        let (d, s, root) = workspace();
        fs::write(d.path().join("other.md"), "y").unwrap();
        let notes = format!("{root}\\notes.md");
        assert_eq!(
            rename(&s, &notes, "other.md").unwrap_err(),
            "\"other.md\" já existe aqui."
        );
        assert!(rename(&s, &notes, "..\\out.md").is_err());
        let renamed = rename(&s, &notes, "Notes.md").unwrap();
        assert!(renamed.ends_with("\\Notes.md"));
        let moved = rename(&s, &renamed, "Ideias.md").unwrap();
        assert_eq!(fs::read_to_string(&moved).unwrap(), "x");
        assert!(!d.path().join("Notes.md").exists());

        // a single opened file is still allowed under its new name
        let single = Scope::default();
        let f = single.allow_file(Path::new(&moved)).unwrap();
        let back = rename(&single, f.to_str().unwrap(), "b.md").unwrap();
        assert!(single.check(&back).is_ok());
    }

    #[test]
    fn default_folder_is_seeded_once() {
        let d = tempfile::tempdir().unwrap();
        let dir = d.path().join("Easy Markdown");
        assert_eq!(seed_default(&dir).unwrap(), Some(dir.join("Bem-vindo.md")));
        assert!(dir.join("Como usar.md").is_file());
        fs::remove_file(dir.join("Bem-vindo.md")).unwrap();
        assert_eq!(seed_default(&dir).unwrap(), None);
        assert!(!dir.join("Bem-vindo.md").exists());
    }

    #[test]
    fn read_then_write_keeps_crlf_and_flags_non_utf8() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("w.md");
        fs::write(&f, "a\r\nb\r\n").unwrap();
        let r = read_file(&f).unwrap();
        assert_eq!(
            (r.content.as_str(), r.line_ending, r.lossy, r.name.as_str()),
            ("a\nb\n", LineEnding::Crlf, false, "w.md")
        );
        atomic_write(&f, &encode(&(r.content + "c\n"), r.line_ending)).unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"a\r\nb\r\nc\r\n");
        fs::write(&f, b"Caf\xe9").unwrap();
        assert!(read_file(&f).unwrap().lossy);
    }
}
