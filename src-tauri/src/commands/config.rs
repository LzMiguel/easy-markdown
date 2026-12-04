//! Recent folders and files, kept by the backend because reopening one is a privileged action
//! (see services::scope). Stored as JSON in %APPDATA%\<identifier>\config.json, written atomically.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

use super::fs::atomic_write;

const MAX_RECENTS: usize = 10;

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Recent {
    pub path: String,
    pub is_dir: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct Config {
    #[serde(default)]
    recents: Vec<Recent>,
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Sem pasta de configuração: {e}"))?;
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Não foi possível criar \"{}\": {e}", dir.display()))?;
    Ok(dir.join("config.json"))
}

fn load(app: &AppHandle) -> Config {
    // a missing or broken config is not worth failing over: start empty
    config_path(app)
        .ok()
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn save(app: &AppHandle, c: &Config) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(c).map_err(|e| e.to_string())?;
    atomic_write(&config_path(app)?, &bytes)
        .map_err(|e| format!("Não foi possível salvar as configurações: {e}"))
}

pub fn push_recent(list: &mut Vec<Recent>, path: &Path, is_dir: bool) {
    let r = Recent {
        path: path.to_string_lossy().into_owned(),
        is_dir,
    };
    list.retain(|x| !x.path.eq_ignore_ascii_case(&r.path));
    list.insert(0, r);
    list.truncate(MAX_RECENTS);
}

pub fn add_recent(app: &AppHandle, path: &Path, is_dir: bool) {
    let mut c = load(app);
    push_recent(&mut c.recents, path, is_dir);
    if let Err(e) = save(app, &c) {
        log::warn!("{e}");
    }
}

pub fn is_recent(app: &AppHandle, path: &str) -> Option<Recent> {
    load(app)
        .recents
        .into_iter()
        .find(|r| r.path.eq_ignore_ascii_case(path))
}

/// Recents that still exist on disk, most recent first.
#[tauri::command]
pub fn recent_list(app: AppHandle) -> Vec<Recent> {
    load(&app)
        .recents
        .into_iter()
        .filter(|r| Path::new(&r.path).exists())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recents_dedupe_case_insensitively_and_cap() {
        let mut l = vec![];
        for i in 0..12 {
            push_recent(&mut l, Path::new(&format!("C:\\n{i}")), true);
        }
        assert_eq!(l.len(), MAX_RECENTS);
        assert_eq!(l[0].path, "C:\\n11");
        push_recent(&mut l, Path::new("c:\\N5"), false);
        assert_eq!(
            l[0],
            Recent {
                path: "c:\\N5".into(),
                is_dir: false
            }
        );
        assert_eq!(
            l.iter()
                .filter(|r| r.path.eq_ignore_ascii_case("C:\\n5"))
                .count(),
            1
        );
    }
}
