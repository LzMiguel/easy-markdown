# Architecture

Este documento descreve o **estado atual** do código. O que ainda é plano da Fase 1.5 aparece marcado como _planejado_, com a etapa correspondente do `PRD.md`.

## 1. Visão Arquitetural

O **Easy Markdown** usa **Tauri v2**: duas camadas que se comunicam por IPC (commands e events).

1. **Backend (Rust):** sistema de arquivos do Windows, escopo de caminhos permitidos, file watcher, recentes, exportação pelos sidecars Pandoc e Typst.
2. **Frontend (React + TypeScript):** interface, editor CodeMirror 6, renderização e sanitização do preview, scroll sincronizado, estado da sessão.

```text
┌────────────────────────────────────────────────────────────────┐
│                  Frontend (WebView2 - Windows)                 │
│  React 19 + TypeScript strict + Vite                           │
│  ├── CodeMirror 6 (editor Markdown)                            │
│  ├── unified + rehype-sanitize (preview por blocos)            │
│  └── src/services/ (clientes IPC tipados)                      │
└──────────────────────────────┬─────────────────────────────────┘
                               │ Tauri IPC (invoke / listen)
┌──────────────────────────────▼─────────────────────────────────┐
│                    Backend (Rust - Tauri v2)                   │
│  ├── commands/fs.rs      leitura, escrita atômica, árvore,     │
│  │                       diálogos, recentes, Lixeira           │
│  ├── commands/export.rs  Pandoc + Typst (sidecars)             │
│  ├── commands/config.rs  recentes em %APPDATA%\...\config.json │
│  ├── services/scope.rs   caminhos que o frontend pode tocar    │
│  └── services/watcher.rs mudanças externas (notify)            │
└────────────────────────────────────────────────────────────────┘
```

## 2. Stack

### Frontend

- **Framework:** React 19 + TypeScript (strict, zero `any`), Vite.
- **Editor:** CodeMirror 6 (`@codemirror/state`, `view`, `commands`, `language`, `lang-markdown`).
- **Preview:** `unified` (`remark-parse` + `remark-gfm` → `remark-rehype` → `rehype-raw`), sanitizado com `rehype-sanitize` (schema do GitHub), bloco a bloco com cache por bloco.
- **Estado:** `useState` + refs em `App.tsx`.
- **Estilo:** Tailwind CSS v4 (sem Preflight). Utilitários nos próprios componentes (o que se repete são constantes em `components/ui.tsx`); `src/app.css` tem só o tema e as regras globais, sem `@apply` de componentes. Cores em `src/tokens.css` (variáveis semânticas, cada uma em `light-dark()`).
- **Ícones:** `@tabler/icons-react` (traço 1.75).
- **Fonte:** JetBrains Mono empacotada (`@fontsource-variable/jetbrains-mono`) na interface e no editor; preview em fonte proporcional.
- **Idioma da interface:** português do Brasil.
- **Lint:** oxlint (`npm run lint`, regras em `.oxlintrc.json`). As regras de React Compiler (`react/refs`, `react/immutability`, `react/set-state-in-effect`) ficam desligadas: o projeto não usa o compilador e guarda o valor mais recente em refs de propósito.

_Planejado (Fase 1.5):_ KaTeX, Mermaid e realce de código (etapas 2–3); Zustand (etapa 4).

### Backend (Rust / Tauri v2)

- **Runtime:** Tauri v2 com a feature `protocol-asset` (imagens locais no preview).
- **Target:** `x86_64-pc-windows-msvc` (Windows 10/11).
- **Plugins:** `tauri-plugin-dialog` (diálogos nativos, chamados só pelo Rust), `tauri-plugin-shell` (sidecars), `tauri-plugin-log` (só em debug).
- **Crates:** `serde`, `serde_json`, `tokio`, `notify-debouncer-mini` (watcher), `trash` (Lixeira), `dunce` (caminhos canônicos sem `\\?\`).
- **Qualidade:** `npm run cargo:test` roda `cargo fmt`, `cargo clippy --all-targets -- -D warnings` e `cargo test`.
- **Pasta padrão:** `%USERPROFILE%\Easy Markdown`, aberta ao iniciar. Na primeira vez é criada com `Bem-vindo.md` e `Como usar.md`, embutidas no binário a partir de `src-tauri/welcome/` (`include_str!`). Se a pasta já existe, nada é recriado.
- **Configuração:** JSON próprio em `%APPDATA%\dev.easymarkdown.desktop\config.json`, gravado de forma atômica. O layout da interface fica no `localStorage`.

### Sidecars de exportação

Em `src-tauri/binaries/` com o sufixo de triple do Tauri, baixados à mão das releases no GitHub (fora do git; passo a passo no README, seção "Pandoc e Typst"):

- `pandoc-x86_64-pc-windows-msvc.exe` (Pandoc 3.14): HTML autocontido e `.docx`; no PDF, converte para Typst.
- `typst-x86_64-pc-windows-msvc.exe` (Typst 0.15.1): compila o PDF. O `--pdf-engine` do Pandoc não aceita um binário com outro nome, por isso são dois passos.

## 3. Estrutura de Pastas

```text
easy-markdown/
├── AGENTS.md, CLAUDE.md          # regras para agentes de IA
├── PRD.md, Architecture.md, Design-System.md
├── src/
│   ├── main.tsx, App.tsx         # App.tsx concentra estado, IO e layout
│   ├── tokens.css, app.css
│   ├── markdown.ts               # renderização por blocos + sanitização + imagens locais
│   ├── format.ts                 # comandos de formatação (funções puras)
│   ├── scrollSync.ts             # âncoras linha ↔ pixel
│   ├── *.test.ts(x)              # testes Vitest, um por módulo; App.*.test.tsx cobrem os fluxos
│   ├── test/                     # setup do jsdom, backend falso (fakeTauri.ts) e helpers
│   ├── components/               # Editor, Preview, Explorer, NavBar, Menu, StartScreen, ui
│   └── services/                 # fs.ts, export.ts, events.ts (únicos que importam @tauri-apps/api)
└── src-tauri/
    ├── tauri.conf.json           # CSP, asset protocol, sidecars, instaladores NSIS/MSI
    ├── capabilities/default.json # só core:default + window:allow-destroy
    ├── welcome/                  # notas de boas-vindas da pasta padrão
    └── src/
        ├── lib.rs                # registro de commands, estado e drag-and-drop
        ├── commands/             # fs.rs, export.rs, config.rs
        └── services/             # scope.rs, watcher.rs
```

_Planejado (Fase 1.5, etapa 6):_ `components/layout/`, `components/editor/`, `components/preview/` e `store/`.

## 4. Contratos IPC (Frontend ↔ Rust)

Todo comando retorna `Result<T, String>` com mensagem em português pronta para mostrar ao usuário. Todo caminho recebido passa por `services/scope.rs`.

| Comando | Retorno | Observação |
| --- | --- | --- |
| `read_directory_tree(path)` | `FileNode[]` | Só pastas e `.md/.markdown/.mdown/.txt`; ignora ocultos, `node_modules` e links; até 5.000 itens e 12 níveis. |
| `read_markdown_file(path)` | `FileContent` | Até 20 MB. Remove BOM, devolve `\n` + `lineEnding` (`lf`/`crlf`) + `lossy` se não era UTF-8. Roda fora da thread da UI. |
| `write_markdown_file(path, content, lineEnding)` | `u64` (mtime) | Escrita atômica; o mtime permite distinguir o próprio save de edições externas. |
| `file_modified(path)` | `u64 \| null` | `null` quando o arquivo sumiu. |
| `create_file(dir, name)` / `create_folder(dir, name)` | caminho | Só dentro de uma pasta aberta; valida nomes do Windows. |
| `rename_path(path, newName)` | novo caminho | Na mesma pasta; permite trocar só maiúsculas. |
| `delete_to_trash(path)` | `()` | Lixeira do Windows. |
| `pick_folder()` / `pick_file()` | `Opened \| null` | Diálogo nativo; o escolhido entra no escopo, é observado e vai para Recentes. |
| `pick_save_path(suggestedName)` | caminho \| `null` | "Salvar como": idem. |
| `open_recent(path)` / `activate_path(path)` | `Opened` | Reabre um recente / ativa um item arrastado para a janela. |
| `recent_list()` | `Recent[]` | Só os que ainda existem. |
| `default_workspace()` | `{ root, welcome \| null }` | Cria `%USERPROFILE%\Easy Markdown` se não existir, põe no escopo, observa e vai para Recentes. `welcome` só vem na criação, para abrir o `Bem-vindo.md` uma vez. |
| `export_document(content, format, suggestedName, sourcePath)` | caminho \| `null` | `format`: `html \| pdf \| docx`; tempo limite de 120 s. |

Eventos do backend: `fs-changed` (caminhos alterados; lista vazia = "pode ter mudado tudo") e `paths-dropped` (itens soltos na janela, já no escopo).

## 5. Decisões Técnicas

- **Escrita atômica:** temporário oculto na mesma pasta, `sync_all`, `rename` por cima do original.
- **Escopo de caminhos:** o webview não tem permissão de `fs`, `dialog` nem `shell`. Só ficam acessíveis caminhos que vieram de diálogo nativo, Recentes, arrastar ou a pasta padrão. O asset protocol libera, só para imagens, as pastas abertas.
- **Conflitos externos:** antes de gravar, o app compara o mtime. O watcher (debounce de 300 ms) recarrega sem edições pendentes ou pergunta com edições. O próprio save não relê a árvore.
- **Codificação:** arquivos não UTF-8 abrem com aviso e não entram no salvamento automático. CRLF é preservado ao gravar.
- **Preview por blocos:** cada bloco de nível superior é renderizado e sanitizado uma vez (cache por HTML); `Preview.tsx` troca só os blocos que mudaram no DOM. Meta: digitar sem travar em 50.000 palavras (conferir manualmente).
- **Scroll sincronizado:** cada bloco recebe `data-line` (linha absoluta) e os elementos internos `data-rel` (linha relativa); a posição é interpolada entre âncoras, com cache até o conteúdo ou a altura mudar.
- **Uma pergunta por vez:** um diálogo novo cancela o anterior, e os atalhos ficam bloqueados enquanto há diálogo aberto. Assim ninguém fica esperando uma resposta que não vem. O foco inicial é posto depois do `showModal()`: "Cancelar" em ações destrutivas, o botão de confirmar nas demais.
- **Foco e teclado:** as teclas da árvore agem sobre o item que tem o foco (`e.target`), não sobre o estado do React, que pode estar uma renderização atrasado. "Novo arquivo" foca o editor num efeito depois da renderização que o monta.
- **Desacoplamento:** componentes React nunca importam `@tauri-apps/api`; tudo passa por `src/services/`.
