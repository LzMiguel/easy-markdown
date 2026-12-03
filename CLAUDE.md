# CLAUDE

Você está atuando como engenheiro sênior no projeto **Easy Markdown**, um editor de Markdown desktop nativo para **Windows** construído com **Rust + Tauri v2**, **React + TypeScript + Vite + Tailwind CSS v4** e **CodeMirror 6**.

## 1. Visão do Produto e Escopo

- **Objetivo:** Substituir a dependência de navegador do StackEdit por um app desktop rápido, offline-first, com visual técnico/produtividade e acesso direto ao sistema de arquivos do Windows.
- **Referência Funcional:** StackEdit (split-screen, scroll sincronizado, toolbar rápida, outline, preview com GFM, KaTeX e Mermaid).
- **Exportação (Alta Fidelidade):** HTML autocontido, Word (`.docx`) via **Pandoc** sidecar e PDF via **Pandoc + Typst** sidecar.
- **Roadmap:**
  - **Fase 1 (Concluída):** Core completo offline + File-system nativo + Exportação + Light/Dark.
  - **Fase 1.5 (Foco atual):** Lapidação e pendências da Fase 1, em etapas (ver `PRD.md`).
  - **Fase 2 (Não implementar agora):** Sincronização com Google Drive.
  - **Fase 3 (Não implementar agora):** Temas customizados pelo usuário (preparar o terreno usando CSS Variables desde já).

## 2. Fluxo de Trabalho por Fases

- **Uma etapa por vez:** o trabalho segue as fases e etapas do `PRD.md`. O agente implementa uma etapa e para.
- **Testes e commits são do usuário:** o agente não roda testes (`npm test`, `npm run e2e`, `cargo test`, typecheck, build) e não faz commit nem push.
- **Ciclo:** o agente faz a mudança → o usuário testa e avalia → o usuário faz o commit → só então segue-se para a próxima etapa.
- **Entrega de cada etapa:** arquivos alterados, o que testar (comandos e passos na janela do app) e uma mensagem de commit sugerida (Conventional Commits).
- **Mudanças cirúrgicas:** pequenas, explicáveis e preservando a estrutura existente.

## 3. Regras Técnicas Inegociáveis

### Frontend (`src/`)

- **Zero `any`:** TypeScript em modo `strict`.
- **Camada de Serviços:** Componentes React nunca chamam `invoke()` do Tauri diretamente. Toda comunicação IPC vive em `src/services/`.
- **Design System:** Visual técnico/produtividade (estilo Linear/Obsidian). Use Tailwind CSS v4 com variáveis semânticas (`--bg-primary`, `--bg-secondary`, `--border-subtle`, `--text-primary`, `--accent-primary`). Proibido hardcode de hex em componentes.
- **Preview Seguro:** Sempre sanitize o HTML gerado pelo pipeline `unified/remark/rehype` (`rehype-sanitize`) antes de renderizar.

### Backend (`src-tauri/`)

- **Alvo exclusivo Windows:** Otimize caminhos, diálogos e binários sidecar para `x86_64-pc-windows-msvc`.
- **Escrita Atômica:** Salve arquivos `.md` escrevendo em arquivo temporário e renomeando.
- **Exclusão Segura:** Use envio para a Lixeira do Windows (`trash` crate), nunca `std::fs::remove_file` direto para ações do usuário.
- **Tratamento de Erros:** Proibido `.unwrap()` em commands Tauri. Propague erros legíveis via `Result<T, String>`.
- **Tauri v2 Capabilities:** Declare permissões mínimas necessárias em `src-tauri/capabilities/default.json`.

## 4. Estrutura Esperada

- `src/components/layout/` — Sidebar, SplitPane, Toolbar, StatusBar
- `src/components/editor/` — Wrapper e extensões do CodeMirror 6
- `src/components/preview/` — Pipeline Markdown, KaTeX, Mermaid e Scroll Sync
- `src/services/` — Clientes tipados de IPC (Tauri)
- `src/store/` — Stores Zustand (`workspaceStore`, `editorStore`, `uiStore`)
- `src-tauri/src/commands/` — `fs.rs`, `export.rs`, `config.rs`
- `src-tauri/binaries/` — `pandoc-x86_64-pc-windows-msvc.exe` e `typst-x86_64-pc-windows-msvc.exe`

## 5. Checklist de Entrega de Cada Etapa

1. Nenhuma funcionalidade de uma fase futura vazou para a etapa atual.
2. Lista dos arquivos alterados.
3. O que o usuário deve validar: `npx tsc --noEmit`, `npm run build`, `cargo check --manifest-path src-tauri/Cargo.toml`, os testes afetados (`npm test`, `npm run e2e`, `cargo test --manifest-path src-tauri/Cargo.toml`) e os passos manuais em `npm run tauri dev`.
4. Mensagem de commit sugerida. O commit é feito pelo usuário.
5. Respostas ao usuário diretas e práticas.
