mod commands;
mod services;

use commands::{config, export, fs};
use services::{scope::Scope, watcher::Watcher};
use tauri::{DragDropEvent, Emitter, Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .manage(Scope::default())
        .manage(Watcher::default())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Dropped files and folders come from the OS, so they are trusted: put them in scope here,
            // then tell the frontend, which opens them.
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let scope = window.state::<Scope>();
                let opened: Vec<fs::Opened> = paths
                    .iter()
                    .filter_map(|p| {
                        let is_dir = p.is_dir();
                        if !is_dir && !fs::is_markdown(p) {
                            return None;
                        }
                        let c = if is_dir {
                            scope.allow_root(p)
                        } else {
                            scope.allow_file(p)
                        }
                        .ok()?;
                        Some(fs::Opened {
                            path: c.to_string_lossy().into_owned(),
                            is_dir,
                        })
                    })
                    .collect();
                let skipped = paths.len() - opened.len();
                let _ = window.emit(
                    "paths-dropped",
                    serde_json::json!({ "opened": opened, "skipped": skipped }),
                );
            }
        })
        .invoke_handler(tauri::generate_handler![
            fs::read_directory_tree,
            fs::read_markdown_file,
            fs::write_markdown_file,
            fs::file_modified,
            fs::create_file,
            fs::create_folder,
            fs::rename_path,
            fs::delete_to_trash,
            fs::pick_folder,
            fs::pick_file,
            fs::pick_save_path,
            fs::open_recent,
            fs::activate_path,
            fs::default_workspace,
            config::recent_list,
            export::export_document,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| {
            // nothing to propagate to at startup: log it where Windows can show it
            eprintln!("O Easy Markdown não conseguiu iniciar: {e}");
            std::process::exit(1);
        });
}
