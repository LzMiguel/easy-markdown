//! Watches the open folder (or the folder of a single open file) and tells the frontend which
//! paths changed, debounced, so it can refresh the tree and notice edits made outside the app.

use notify_debouncer_mini::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{DebounceEventResult, DebouncedEventBatch, Debouncer, new_debouncer};
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Default)]
pub struct Watcher(Mutex<Option<Debouncer<RecommendedWatcher>>>);

impl Watcher {
    /// Replaces whatever was watched before: one workspace at a time.
    pub fn watch(&self, app: &AppHandle, path: &Path, recursive: bool) -> Result<(), String> {
        let app = app.clone();
        // Payload: the changed paths, or an empty list when events were missed and anything may have changed.
        let mut debouncer = new_debouncer(
            Duration::from_millis(300),
            move |res: DebounceEventResult| {
                let paths: Vec<String> = match res {
                    Ok(DebouncedEventBatch::Events(events)) => {
                        let mut p: Vec<String> = events
                            .iter()
                            .map(|e| e.path.to_string_lossy().into_owned())
                            .collect();
                        p.sort();
                        p.dedup();
                        p
                    }
                    Ok(DebouncedEventBatch::Rescan) => vec![],
                    Ok(_) | Err(_) => return,
                };
                let _ = app.emit("fs-changed", paths);
            },
        )
        .map_err(|e| format!("Não foi possível observar alterações: {e}"))?;
        let mode = if recursive {
            RecursiveMode::Recursive
        } else {
            RecursiveMode::NonRecursive
        };
        debouncer
            .watcher()
            .watch(path, mode)
            .map_err(|e| format!("Não foi possível observar \"{}\": {e}", path.display()))?;
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = Some(debouncer);
        Ok(())
    }
}
