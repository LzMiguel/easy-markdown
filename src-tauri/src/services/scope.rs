//! What the frontend may touch: only folders and files the user picked through a native dialog,
//! reopened from Recents, or dropped on the window. Every fs command checks its path here, so a
//! script injected into the webview cannot read or write anywhere else on disk.

use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

#[derive(Default)]
pub struct Scope {
    roots: Mutex<Vec<PathBuf>>,
    files: Mutex<Vec<PathBuf>>,
}

fn canonical(p: &Path) -> Result<PathBuf, String> {
    dunce::canonicalize(p)
        .map_err(|e| format!("Não foi possível encontrar \"{}\": {e}", p.display()))
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    // a panic while holding the lock must not take the whole scope down
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Scope {
    pub fn allow_root(&self, p: &Path) -> Result<PathBuf, String> {
        let c = canonical(p)?;
        let mut roots = lock(&self.roots);
        if !roots.contains(&c) {
            roots.push(c.clone());
        }
        Ok(c)
    }

    pub fn allow_file(&self, p: &Path) -> Result<PathBuf, String> {
        let c = canonical(p)?;
        let mut files = lock(&self.files);
        if !files.contains(&c) {
            files.push(c.clone());
        }
        Ok(c)
    }

    fn allowed(&self, c: &Path) -> bool {
        lock(&self.roots).iter().any(|r| c.starts_with(r))
            || lock(&self.files).iter().any(|f| f == c)
    }

    /// An existing path the user opened (or that is inside an opened folder).
    pub fn check(&self, p: &str) -> Result<PathBuf, String> {
        let c = canonical(Path::new(p))?;
        if self.allowed(&c) {
            Ok(c)
        } else {
            Err(format!(
                "\"{}\" está fora das pastas que você abriu.",
                c.display()
            ))
        }
    }

    /// A path that does not exist yet: `name` inside the existing, allowed folder `dir`.
    pub fn check_new(&self, dir: &str, name: &str) -> Result<PathBuf, String> {
        validate_name(name)?;
        let d = self.check(dir)?;
        if !d.is_dir() {
            return Err(format!("\"{}\" não é uma pasta.", d.display()));
        }
        // a new item must sit inside an opened folder, not just next to an opened file
        if !lock(&self.roots).iter().any(|r| d.starts_with(r)) {
            return Err("Abra uma pasta para criar arquivos nela.".into());
        }
        Ok(d.join(name))
    }
}

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// A plain Windows file or folder name: no separators, no traversal, no reserved names.
pub fn validate_name(name: &str) -> Result<(), String> {
    let n = name.trim();
    if n.is_empty() {
        return Err("O nome não pode ficar vazio.".into());
    }
    if n != name {
        return Err("O nome não pode começar nem terminar com espaço.".into());
    }
    if n.ends_with('.') {
        return Err("O nome não pode terminar com ponto.".into());
    }
    if let Some(c) = n.chars().find(|c| {
        matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (*c as u32) < 32
    }) {
        return Err(format!("O nome não pode conter \"{c}\"."));
    }
    let stem = n.split('.').next().unwrap_or("").to_ascii_uppercase();
    if RESERVED.contains(&stem.as_str()) {
        return Err(format!("\"{n}\" é um nome reservado do Windows."));
    }
    let mut comps = Path::new(n).components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) => Ok(()),
        _ => Err(format!("\"{n}\" não é um nome válido.")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert!(validate_name("notes.md").is_ok());
        assert!(validate_name("Relatório 2026.md").is_ok());
        for bad in [
            "", " a", "a ", "a.", "a/b", "a\\b", "..", "con", "NUL.md", "a:b", "x?",
        ] {
            assert!(validate_name(bad).is_err(), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn only_opened_paths_pass() {
        let dir = tempfile::tempdir().unwrap();
        let inside = dir.path().join("ws");
        std::fs::create_dir_all(inside.join("sub")).unwrap();
        std::fs::write(inside.join("sub").join("a.md"), "x").unwrap();
        std::fs::write(dir.path().join("secret.md"), "x").unwrap();

        let s = Scope::default();
        s.allow_root(&inside).unwrap();
        assert!(
            s.check(inside.join("sub").join("a.md").to_str().unwrap())
                .is_ok()
        );
        assert!(
            s.check(dir.path().join("secret.md").to_str().unwrap())
                .is_err()
        );
        // traversal out of the root resolves to the real path and is refused
        let sneaky = inside.join("sub").join("..").join("..").join("secret.md");
        assert!(s.check(sneaky.to_str().unwrap()).is_err());
        assert!(s.check_new(inside.to_str().unwrap(), "new.md").is_ok());
        assert!(s.check_new(inside.to_str().unwrap(), "..\\x.md").is_err());

        // a single opened file allows that file only, and no new files next to it
        let s2 = Scope::default();
        s2.allow_file(&dir.path().join("secret.md")).unwrap();
        assert!(
            s2.check(dir.path().join("secret.md").to_str().unwrap())
                .is_ok()
        );
        assert!(s2.check_new(dir.path().to_str().unwrap(), "x.md").is_err());
    }
}
