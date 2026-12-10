# PRD

## 1. Visão Geral

O **Easy Markdown** é um editor de Markdown desktop nativo para **Windows**, leve, rápido e 100% funcional offline. Ele oferece uma experiência de escrita focada em produtividade (split-screen, scroll sincronizado, preview em tempo real, atalhos rápidos), sobre uma arquitetura desktop moderna (Rust + Tauri v2 + React + CodeMirror 6) com acesso direto ao sistema de arquivos do Windows.

## 2. Público-Alvo e Problema

- **Problema:** Editores de Markdown na web dependem de navegador, armazenam arquivos em cache do browser e dificultam o fluxo local com pastas do Windows. Editores desktop baseados em Electron consomem muita memória RAM.
- **Solução:** Um app desktop nativo em Tauri v2 com foco técnico/produtividade, leitura e gravação direta em arquivos `.md` locais e exportação de alta fidelidade para HTML, PDF e Word (`.docx`).

## 3. Escopo por Fases (Roadmap)

### Fase 1 — MVP Core (Concluída)

- **Editor Markdown (CodeMirror 6):**
  - Syntax highlighting para Markdown (CommonMark + GFM: tabelas, checklists, footnotes, blocos de código com highlight).
  - Suporte a fórmulas matemáticas (KaTeX) e diagramas (Mermaid) no preview.
  - Barra de ferramentas superior com ações rápidas (Negrito, Itálico, Títulos, Links, Imagens, Código, Citação, Listas, Tabela).
  - Atalhos de teclado padrão (Ctrl+B, Ctrl+I, Ctrl+S, Ctrl+O, Ctrl+N, Ctrl+Shift+P).
- **Preview e Layout:**
  - Modo Split-Screen (Editor à esquerda, Preview à direita) com **scroll sincronizado**.
  - Modos alternáveis: Somente Editor, Split-Screen, Somente Preview.
  - Barra lateral esquerda retrátil: Explorador de arquivos/pastas locais e Sumário (Outline / TOC) do documento ativo.
  - Barra de status inferior: contagem de palavras, caracteres, tempo estimado de leitura, linha/coluna atual e status de salvamento.
- **Sistema de Arquivos Nativo (Windows):**
  - Abrir pasta (Workspace) listando árvore de arquivos `.md`.
  - Abrir arquivo `.md` avulso, criar novo arquivo, renomear, excluir (enviando para Lixeira).
  - Salvamento manual (`Ctrl+S`), Auto-save configurável e detecção de alterações externas no disco.
  - Lista de arquivos/pastas recentes.
- **Exportação Offline de Alta Fidelidade:**
  - **HTML:** Arquivo único autocontido (com CSS embutido).
  - **Word (`.docx`):** Conversão via **Pandoc** (sidecar) mantendo estilos, tabelas, listas e blocos de código.
  - **PDF:** Conversão de alta fidelidade via **Pandoc + Typst** (sidecar) garantindo tipografia limpa, quebras de página corretas e renderização fiel.
- **Temas Base:**
  - Tema **Dark** (padrão) e Tema **Light** técnico/produtividade.

### Fase 1.5 — Lapidação e Pendências da Fase 1 (Atual)

Uma etapa por vez: o agente implementa, o usuário testa, avalia e faz o commit, e só então segue a próxima.

**Já feito antes das etapas (2026-12):**

- Correções da auditoria de código: diálogos que travavam o salvamento, arquivos não UTF-8 fora do auto-save, leitura e escrita fora da thread da UI, "Salvar como" observado e nos Recentes, árvore não relida a cada save.
- Imagens locais (relativas e `C:\...`) no preview, pelo asset protocol do Tauri.
- Interface e mensagens de erro em português do Brasil.
- Ícones `@tabler/icons-react` e fonte JetBrains Mono na interface e no editor.
- Paleta única com `light-dark()` e impressão sempre em cores claras.
- Script `scripts/fetch-sidecars.ps1` e README para o GitHub.
- Pasta padrão `%USERPROFILE%\Easy Markdown`, aberta ao iniciar e criada no primeiro uso com `Bem-vindo.md` (exemplos) e `Como usar.md` (guia).
- Lint com oxlint no frontend e `cargo fmt` + `cargo clippy` no Rust (`npm run lint`, `npm run cargo:test`).
- Correções de foco: "Cancelar" focado nos diálogos destrutivos, teclas da árvore no item focado, editor focado em "Novo arquivo".

**Etapas:**

1. ✅ **Pipeline do preview:** `unified/remark/rehype` com `rehype-sanitize` no lugar de `markdown-it` + DOMPurify, mantendo a renderização por blocos (requisito de 50.000 palavras sem lag) e o scroll sincronizado.
2. **KaTeX e Mermaid** no preview; Mermaid renderizado também na exportação (hoje sai como código).
3. **Preview completo:** footnotes e realce de sintaxe nos blocos de código.
4. **Estado em Zustand:** `workspaceStore`, `editorStore` e `uiStore`, tirando o estado de `App.tsx`.
5. **Tailwind CSS v4 e tokens do `Design-System.md`** (`--bg-primary`, `--text-primary`...) no lugar dos atuais `--c-*`, junto com as pendências visuais da auditoria (`Design-System.md` §6). _Implementada antes das etapas 2–4, aguardando validação._
6. **Estrutura de pastas** do `CLAUDE.md` (`components/layout`, `components/editor`, `components/preview`, `store/`).
7. **Outline na barra lateral esquerda** (hoje fica no menu) e o atalho `Ctrl+Shift+P`.
8. **Instalador:** ícones próprios, build NSIS/MSI com os sidecars empacotados verificado, e assinatura de código.

### Fase 2 — Sincronização em Nuvem (Google Drive)

- Autenticação OAuth 2.0 com conta Google via fluxo nativo/loopback no Tauri.
- Mapeamento de pastas locais com pastas do Google Drive.
- Sincronização manual e automática com detecção básica de conflitos (local vs. remoto).
- Indicador visual de status de sincronização na barra de status.

### Fase 3 — Personalização Avançada e Temas Customizados

- Editor visual/JSON de temas customizados pelo usuário (cores de fundo, texto, destaque, sintaxe e fonte).
- Importação e exportação de arquivos de tema (`.json` ou `.css`).
- Customização de fontes (Editor vs. Preview), tamanho de fonte, largura máxima de linha e espaçamento.
- Templates de exportação customizáveis para `.docx` (reference-doc) e `.pdf` (template Typst).

## 4. Requisitos Não Funcionais

- **Plataforma:** Windows 10 e Windows 11 (x64).
- **Performance:** Inicialização < 1.5s; digitação sem lag em arquivos `.md` de até 50.000 palavras.
- **Offline-First:** 100% dos recursos da Fase 1 devem operar sem conexão com a internet.
- **Segurança:** Isolamento de permissões via Tauri v2 Capabilities; sanitização de HTML no preview para evitar XSS.

## 5. Critérios de Aceite da Fase 1

1. Usuário abre uma pasta do Windows, edita um arquivo `.md` com preview sincronizado e salva diretamente no disco.
2. Exportação para `.html`, `.pdf` e `.docx` funciona offline e gera arquivos íntegros e bem formatados.
3. Alternância entre tema Light e Dark funciona instantaneamente sem recarregar o documento.
4. Build final gera instalador Windows (`.msi` / `.exe` via NSIS) com sidecars empacotados corretamente.
