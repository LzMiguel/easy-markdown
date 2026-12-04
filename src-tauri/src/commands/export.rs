//! Export through the Pandoc and Typst sidecars, fully offline.
//! HTML: Pandoc standalone page with our CSS and images embedded.
//! DOCX: Pandoc. PDF: Pandoc -> Typst markup, then Typst compiles it. (Pandoc's own
//! `--pdf-engine` only accepts a binary literally named `typst`, which a sidecar is not.)

use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;

use crate::services::scope::Scope;

const TIMEOUT: Duration = Duration::from_secs(120);
const READER: &str = "gfm+tex_math_dollars";

pub const HTML_CSS: &str = "body{font:16px/1.7 'Segoe UI',system-ui,sans-serif;color:#181c24;max-width:78ch;margin:40px auto;padding:0 24px}\
h1,h2{border-bottom:1px solid #d8dee6;padding-bottom:4px}code,pre{font-family:'Cascadia Code',Consolas,monospace;font-size:14px;background:#eef1f5;border-radius:4px}\
code{padding:1px 4px}pre{padding:12px;overflow:auto}pre code{padding:0}blockquote{margin:0;padding-left:12px;border-left:3px solid #d8dee6;color:#57606f}\
table{border-collapse:collapse}th,td{border:1px solid #d8dee6;padding:4px 10px}th{background:#f6f8fa}img{max-width:100%}a{color:#2563eb}";

#[derive(Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Html,
    Pdf,
    Docx,
}

impl ExportFormat {
    fn ext(self) -> &'static str {
        match self {
            Self::Html => "html",
            Self::Pdf => "pdf",
            Self::Docx => "docx",
        }
    }
    fn label(self) -> &'static str {
        match self {
            Self::Html => "Página HTML",
            Self::Pdf => "Documento PDF",
            Self::Docx => "Documento do Word",
        }
    }
}

#[derive(Debug, PartialEq)]
pub enum Tool {
    Pandoc,
    Typst,
}

#[derive(Debug)]
pub struct Step {
    pub tool: Tool,
    pub args: Vec<String>,
}

pub struct Job {
    pub input: PathBuf,    // the markdown, written to a temp file
    pub output: PathBuf,   // where the user chose to save
    pub base_dir: PathBuf, // where relative images resolve: the source file's folder
    pub css: PathBuf,      // HTML only
    pub typ: PathBuf, // PDF only: intermediate Typst file, inside base_dir so image paths still resolve
    pub title: String,
}

fn s(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

/// The commands for one export, in order. Pure, so the tests can run them without Tauri.
pub fn plan(format: ExportFormat, j: &Job) -> Vec<Step> {
    let common = vec![
        s(&j.input),
        "-f".into(),
        READER.into(),
        format!("--resource-path={}", s(&j.base_dir)),
    ];
    let with = |mut base: Vec<String>, more: &[String]| {
        base.extend_from_slice(more);
        base
    };
    match format {
        ExportFormat::Html => vec![Step {
            tool: Tool::Pandoc,
            args: with(
                common,
                &[
                    "-t".into(),
                    "html5".into(),
                    "-s".into(),
                    "--embed-resources".into(),
                    "--mathml".into(),
                    "-c".into(),
                    s(&j.css),
                    "--metadata".into(),
                    format!("title={}", j.title),
                    "-o".into(),
                    s(&j.output),
                ],
            ),
        }],
        ExportFormat::Docx => vec![Step {
            tool: Tool::Pandoc,
            args: with(
                common,
                &["-t".into(), "docx".into(), "-o".into(), s(&j.output)],
            ),
        }],
        ExportFormat::Pdf => {
            // Typst may read any file on the same drive (images in ../ folders), nothing else
            let root = j
                .base_dir
                .ancestors()
                .last()
                .map(s)
                .unwrap_or_else(|| s(&j.base_dir));
            vec![
                Step {
                    tool: Tool::Pandoc,
                    args: with(
                        common,
                        &[
                            "-t".into(),
                            "typst".into(),
                            "-s".into(),
                            "-o".into(),
                            s(&j.typ),
                        ],
                    ),
                },
                Step {
                    tool: Tool::Typst,
                    args: vec![
                        "compile".into(),
                        "--root".into(),
                        root,
                        s(&j.typ),
                        s(&j.output),
                    ],
                },
            ]
        }
    }
}

fn unique() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0)
}

/// Asks where to save, converts, and returns the saved path (None if the user cancelled).
#[tauri::command]
pub async fn export_document(
    app: AppHandle,
    scope: State<'_, Scope>,
    content: String,
    format: ExportFormat,
    suggested_name: String,
    source_path: Option<String>,
) -> Result<Option<String>, String> {
    let Some(fp) = app
        .dialog()
        .file()
        .set_title("Exportar")
        .set_file_name(format!("{suggested_name}.{}", format.ext()))
        .add_filter(format.label(), &[format.ext()])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let output = fp.into_path().map_err(|e| e.to_string())?;
    let tmp = std::env::temp_dir();
    let base_dir = match &source_path {
        Some(p) => scope
            .check(p)?
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| tmp.clone()),
        None => tmp.clone(),
    };
    let id = unique();
    let job = Job {
        input: tmp.join(format!("easy-markdown-{id}.md")),
        css: tmp.join(format!("easy-markdown-{id}.css")),
        typ: base_dir.join(format!(".easy-markdown-{id}.typ")),
        output: output.clone(),
        base_dir,
        title: suggested_name,
    };
    std::fs::write(&job.input, content.as_bytes())
        .map_err(|e| format!("Não foi possível preparar a exportação: {e}"))?;
    if format == ExportFormat::Html {
        std::fs::write(&job.css, HTML_CSS)
            .map_err(|e| format!("Não foi possível preparar a exportação: {e}"))?;
    }

    let result = run(&app, plan(format, &job)).await;
    for f in [&job.input, &job.css, &job.typ] {
        let _ = std::fs::remove_file(f); // temp files go whether the export worked or not
    }
    result.map(|_| Some(s(&output)))
}

async fn run(app: &AppHandle, steps: Vec<Step>) -> Result<(), String> {
    for step in steps {
        let name = match step.tool {
            Tool::Pandoc => "pandoc",
            Tool::Typst => "typst",
        };
        let cmd = app
            .shell()
            .sidecar(name)
            .map_err(|e| {
                format!(
                    "O conversor {name} não está nesta instalação ({e}). Reinstale o Easy Markdown."
                )
            })?
            .args(step.args);
        let (mut events, child) = cmd
            .spawn()
            .map_err(|e| format!("Não foi possível executar o {name}: {e}"))?;
        let mut stderr: Vec<u8> = Vec::new();
        let waited = tokio::time::timeout(TIMEOUT, async {
            while let Some(event) = events.recv().await {
                match event {
                    // lines arrive without their line break
                    CommandEvent::Stderr(line) => {
                        stderr.extend(line);
                        stderr.push(b'\n');
                    }
                    CommandEvent::Error(e) => {
                        stderr.extend(e.into_bytes());
                        stderr.push(b'\n');
                    }
                    CommandEvent::Terminated(p) => return p.code,
                    _ => {}
                }
            }
            None
        })
        .await;
        let code = match waited {
            Ok(code) => code,
            Err(_) => {
                let _ = child.kill(); // don't leave a hung converter running
                return Err(format!(
                    "A exportação passou de {} segundos e foi interrompida.",
                    TIMEOUT.as_secs()
                ));
            }
        };
        if code != Some(0) {
            let msg = String::from_utf8_lossy(&stderr);
            let msg = msg.trim();
            let tail: String = msg
                .chars()
                .rev()
                .take(600)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect();
            return Err(format!("A exportação falhou ({name}): {tail}"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn bin(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("binaries")
            .join(format!("{name}-x86_64-pc-windows-msvc.exe"))
    }

    /// Runs the real sidecars on a document with a table, code, math, a task list, accents and an image.
    #[test]
    fn exports_html_docx_and_pdf_with_the_real_sidecars() {
        if !bin("pandoc").exists() || !bin("typst").exists() {
            eprintln!("sidecars ausentes: veja \"Pandoc e Typst\" no README. Pulando.");
            return;
        }
        let d = tempfile::tempdir().unwrap();
        let src = d.path().join("notes");
        std::fs::create_dir_all(src.join("img")).unwrap();
        // a 1x1 PNG, referenced relatively from the source folder
        std::fs::write(
            src.join("img").join("dot.png"),
            [
                0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 0x49, 0x48, 0x44,
                0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1F, 0x15, 0xC4, 0x89, 0, 0, 0, 0x0D,
                0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0xF8, 0xCF, 0xC0, 0xF0, 0x1F, 0, 0x05,
                0x00, 0x01, 0xFF, 0x89, 0x99, 0x3D, 0x1D, 0, 0, 0, 0, 0x49, 0x45, 0x4E, 0x44, 0xAE,
                0x42, 0x60, 0x82,
            ],
        )
        .unwrap();
        let md = "# Relatório\n\nTexto **negrito** e `código`.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] feito\n\n```js\nconst x = 1;\n```\n\n$$E = mc^2$$\n\n![ponto](img/dot.png)\n";
        let input = d.path().join("in.md");
        std::fs::write(&input, md).unwrap();
        let css = d.path().join("s.css");
        std::fs::write(&css, HTML_CSS).unwrap();

        for format in [ExportFormat::Html, ExportFormat::Docx, ExportFormat::Pdf] {
            let job = Job {
                input: input.clone(),
                output: d.path().join(format!("out.{}", format.ext())),
                base_dir: src.clone(),
                css: css.clone(),
                typ: src.join(".x.typ"),
                title: "Relatório".into(),
            };
            for step in plan(format, &job) {
                let exe = bin(if step.tool == Tool::Pandoc {
                    "pandoc"
                } else {
                    "typst"
                });
                let out = Command::new(exe).args(&step.args).output().unwrap();
                assert!(
                    out.status.success(),
                    "{format:?} {:?} failed: {}",
                    step.tool,
                    String::from_utf8_lossy(&out.stderr)
                );
            }
            let bytes = std::fs::read(&job.output).unwrap();
            match format {
                ExportFormat::Html => {
                    let html = String::from_utf8(bytes).unwrap();
                    assert!(html.contains("<table"), "html has the table");
                    assert!(html.contains("Relatório"), "html keeps accents");
                    assert!(
                        html.contains("data:image/png;base64"),
                        "html embeds the relative image"
                    );
                    assert!(html.contains("<math"), "html renders math as MathML");
                }
                ExportFormat::Docx => assert_eq!(&bytes[..2], b"PK", "docx is a zip"),
                ExportFormat::Pdf => assert_eq!(&bytes[..5], b"%PDF-", "pdf header"),
            }
        }
    }
}
