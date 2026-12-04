# AGENTS.md — Guia Universal de Desenvolvimento

Este documento define as regras, arquitetura, padrões de código e fluxo de trabalho para qualquer agente de IA atuando no repositório **Easy Markdown**.

## 1. Contexto do Projeto

- **Produto:** Easy Markdown — Editor de Markdown desktop offline para Windows.
- **Experiência base:** split-screen, scroll sincronizado, toolbar e preview em tempo real.
- **Stack atual:** Rust + Tauri v2 (Windows x64) | React 19 + TypeScript + Vite | CodeMirror 6 | unified (remark + rehype) com rehype-sanitize | CSS com tokens `--c-*` | ícones Tabler, fonte JetBrains Mono | Pandoc + Typst (sidecars).
- **Stack planejada (Fase 1.5):** KaTeX, Mermaid, Zustand, Tailwind CSS v4 (ver `Architecture.md`).
- **Documentação de Referência:** Consulte sempre `PRD.md`, `Architecture.md` e `Design-System.md` antes de propor mudanças estruturais.

## 2. Fluxo de Trabalho por Fases (Regra Crítica)

- **Uma etapa por vez:** o trabalho segue as fases e etapas do `PRD.md`. O agente implementa uma etapa e para.
- **Testes e commits são do usuário:** o agente não roda testes (`npm test`, `cargo test`, typecheck, build) e não faz commit nem push.
- **Ciclo:** o agente faz a mudança → o usuário testa e avalia → o usuário faz o commit → só então segue-se para a próxima etapa.
- **Entrega de cada etapa:** arquivos alterados, o que testar (comandos e passos na janela do app) e uma mensagem de commit sugerida (Conventional Commits).
- **Mudanças cirúrgicas:** pequenas, explicáveis e preservando a estrutura existente.

## 3. Regras de Arquitetura e Código

### Frontend (TypeScript / React)

- **TypeScript Strict:** Proibido usar `any`. Tipar todos os retornos de IPC e estados do Zustand.
- **Isolamento de IPC:** Nunca importe `@tauri-apps/api` diretamente dentro de componentes React. Centralize todas as chamadas em `src/services/`.
- **Estilização:** Nunca use cores hex hardcoded em componentes. Hoje: tokens `--c-*` de `src/tokens.css`. A partir da etapa 5 da Fase 1.5: Tailwind CSS v4 com os tokens do `Design-System.md` (`var(--bg-primary)`, etc.).
- **Ícones e fonte:** só `@tabler/icons-react` e JetBrains Mono (via `--font-ui`/`--font-mono`); o texto do preview usa `--font-sans`.
- **Idioma:** todo texto visível ao usuário (rótulos, diálogos, erros do Rust) em português do Brasil; os testes do app localizam elementos por esses textos.
- **Editor:** Toda configuração do CodeMirror 6 (extensões, keymaps, tema) fica encapsulada no componente do editor (`src/components/Editor.tsx`; `src/components/editor/` após a etapa 6).

### Backend (Rust / Tauri v2)

- **Segurança de Arquivos:** Toda escrita de arquivo `.md` deve ser atômica (arquivo temporário + rename). Exclusões devem usar lixeira (`trash`), nunca remoção permanente silenciosa.
- **Erros:** Nunca use `.unwrap()` ou `.expect()` em comandos IPC expostos ao frontend. Retorne `Result<T, String>` com mensagens claras.
- **Permissões:** Toda nova capability do Tauri v2 deve ser declarada explicitamente em `src-tauri/capabilities/default.json`.
- **Sidecars:** Execute Pandoc e Typst de forma assíncrona sem bloquear a thread principal da UI, validando a existência dos binários antes da execução.

## 4. Escopo e Disciplina de Fases

- **Fase 1 (Concluída):** Editor, Preview, Scroll Sync, File-system Windows, Exportação (HTML, PDF, DOCX), Light/Dark.
- **Fase 1.5 (Atual):** Lapidação e pendências da Fase 1, uma etapa por vez (lista em `PRD.md`).
- **Fase 2 (Futuro):** Google Drive Sync. **Não implemente código de OAuth/Drive na Fase 1**, apenas mantenha interfaces limpas.
- **Fase 3 (Futuro):** Editor de temas customizados. **Na Fase 1, garanta apenas que 100% da UI use CSS variables.**

## 5. Comandos de Validação (executados pelo usuário)

O agente não roda estes comandos: lista-os na entrega de cada etapa para o usuário validar.

- Frontend typecheck: `npx tsc --noEmit`
- Testes: `npm test`, `cargo test --manifest-path src-tauri/Cargo.toml`
- Frontend build: `npm run build`
- Rust check: `cargo check --manifest-path src-tauri/Cargo.toml`
- Lint: `npm run lint` (oxlint) e `npm run cargo:test` (`cargo fmt`, `cargo clippy` e `cargo test`)
- Dev desktop (Windows): `npm run tauri dev`

## 6. Convenções de Commit e Entrega

- Commits e push são feitos somente pelo usuário. O agente sugere a mensagem em Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`), em português ou inglês consistente.
- Não modifique `PRD.md`, `Architecture.md` ou `Design-System.md` sem solicitação explícita do usuário.
