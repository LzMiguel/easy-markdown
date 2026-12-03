# Architecture

## 1. Visão Arquitetural

O **Easy Markdown** utiliza a arquitetura **Tauri v2**, separando a aplicação em duas camadas bem definidas que se comunicam via IPC (Commands e Events):

1. **Core / Backend (Rust):** Acesso ao sistema de arquivos do Windows, file watcher, persistência de preferências, gerenciamento de processos _sidecar_ (Pandoc e Typst) e, na Fase 2, OAuth/sync com Google Drive.
2. **Frontend / UI (React + TypeScript):** Interface de usuário, editor CodeMirror 6, parser/renderer de preview Markdown, sincronização de scroll e gerenciamento de estado da sessão.

```text
┌────────────────────────────────────────────────────────────────┐
│                  Frontend (WebView2 - Windows)                 │
│  React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand      │
│  ├── CodeMirror 6 (Editor Markdown)                            │
│  ├── Unified / Remark / Rehype + KaTeX + Mermaid (Preview)     │
│  └── Tauri IPC Client (@tauri-apps/api)                        │
└──────────────────────────────┬─────────────────────────────────┘
                               │ Tauri IPC (invoke / listen)
┌──────────────────────────────▼─────────────────────────────────┐
│                    Backend (Rust - Tauri v2)                   │
│  ├── fs_service (Leitura/Escrita, Árvore de pastas, Watcher)   │
│  ├── export_service (Sidecars: Pandoc + Typst)                 │
│  ├── config_service (Settings JSON em %APPDATA%)               │
│  └── [Fase 2] gdrive_service (OAuth2 + Sync Engine)            │
└────────────────────────────────────────────────────────────────┘
```

## 2. Stack Tecnológica Travada

### Frontend

- **Framework:** React 19 + TypeScript (strict mode)
- **Build Tool:** Vite
- **Estilização:** Tailwind CSS v4 (CSS-first config com variáveis CSS para temas)
- **Editor:** CodeMirror 6 (`@codemirror/state`, `@codemirror/view`, `@codemirror/lang-markdown`, `@codemirror/language-data`)
- **Preview Markdown:** `unified`, `remark-parse`, `remark-gfm`, `remark-math`, `remark-rehype`, `rehype-katex`, `rehype-highlight`, `rehype-sanitize`, `rehype-stringify` + `mermaid`
- **Gerenciamento de Estado:** Zustand (estado leve para workspace, abas/arquivo ativo, layout e configurações)
- **Ícones:** `lucide-react`

### Backend (Rust / Tauri v2)

- **Runtime:** Tauri v2 (estável)
- **Target:** `x86_64-pc-windows-msvc` (Windows 10/11)
- **Plugins Tauri Oficiais:**
  - `tauri-plugin-dialog` (abrir pasta, abrir/salvar arquivo)
  - `tauri-plugin-fs` (operações auxiliares seguras)
  - `tauri-plugin-shell` (execução dos sidecars Pandoc e Typst)
  - `tauri-plugin-store` (preferências do usuário e histórico de recentes)
- **Crates Rust:** `serde`, `serde_json`, `tokio`, `notify` (file watcher), `trash` (exclusão segura para a lixeira do Windows)

### Sidecars de Exportação (Alta Fidelidade)

Localizados em `src-tauri/binaries/` seguindo a convenção de triple do Tauri (`-x86_64-pc-windows-msvc.exe`):

- `pandoc-x86_64-pc-windows-msvc.exe` -> Conversão para `.docx` e `.html` standalone.
- `typst-x86_64-pc-windows-msvc.exe` -> Motor de PDF invocado pelo Pandoc (`--pdf-engine=typst`) ou diretamente para PDFs rápidos e fiéis.

## 3. Estrutura de Pastas do Repositório

```text
easy-markdown/
├── AGENTS.md
├── CLAUDE.md
├── PRD.md
├── Architecture.md
├── Design-System.md
├── package.json
├── vite.config.ts
├── tsconfig.json
├── src/                          # Frontend (React + TS)
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── globals.css           # Tailwind v4 + Tokens do Design System
│   │   └── themes/               # Variáveis Light / Dark (Fase 3: custom)
│   ├── components/
│   │   ├── layout/               # Titlebar, Sidebar, StatusBar, SplitPane
│   │   ├── editor/               # CodeMirrorEditor, Toolbar
│   │   ├── preview/              # MarkdownPreview, SyncScroll
│   │   └── modals/               # ExportModal, SettingsModal
│   ├── hooks/                    # useFileSystem, useAutoSave, useScrollSync
│   ├── services/                 # Wrappers tipados para Tauri invoke()
│   ├── store/                    # Zustand stores (editorStore, workspaceStore, uiStore)
│   └── types/                    # Interfaces TypeScript compartilhadas
└── src-tauri/                    # Backend (Rust + Tauri v2)
    ├── Cargo.toml
    ├── tauri.conf.json
    ├── capabilities/
    │   └── default.json          # Permissões granulares Tauri v2
    ├── binaries/                 # Sidecars Windows (Pandoc, Typst)
    └── src/
        ├── main.rs
        ├── lib.rs                # Registro de commands e plugins
        ├── commands/
        │   ├── fs.rs             # Operações de arquivo e árvore de diretórios
        │   ├── export.rs         # Pipeline Pandoc / Typst
        │   └── config.rs         # Leitura/escrita de configurações
        └── services/
            └── watcher.rs        # Monitoramento de mudanças externas
```

## 4. Contratos IPC Principais (Frontend <-> Rust)

Todos os comandos retornam `Result<T, String>` (ou enum de erro serializável com `serde`).

- `read_directory_tree(path: String) -> Vec<FileNode>` — Lista pastas e arquivos `.md`.
- `read_markdown_file(path: String) -> FileContent` — Lê conteúdo UTF-8 e metadados.
- `write_markdown_file(path: String, content: String) -> ()` — Gravação atômica (escreve temp + rename).
- `create_file(path: String) / rename_file(old: String, new: String) / delete_to_trash(path: String)`
- `export_document(input_md: String, format: ExportFormat, output_path: String) -> ExportResult`
  - `ExportFormat`: `Html | Pdf | Docx`

## 5. Decisões Técnicas Críticas

- **Gravação Atômica:** Nunca sobrescrever o `.md` diretamente sem segurança; gravar em arquivo temporário no mesmo diretório e renomear para evitar corrupção em caso de queda de energia.
- **Scroll Sincronizado:** Mapear linhas do CodeMirror 6 com `data-source-line` injetado nos elementos HTML do preview via plugin `rehype`, interpolando a posição suavemente.
- **Desacoplamento:** O frontend nunca acessa APIs do Tauri diretamente dentro de componentes visuais; todas as chamadas passam por `src/services/`. Isso permite evoluir a UI sem tocar no IPC.
