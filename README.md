<div align="center">
# Easy Markdown

Editor de Markdown desktop para Windows, offline e rápido, com preview e exportação para HTML, Word e PDF.

![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8D8?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-2024-000000?logo=rust&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6-D30707)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)

</div>

O Easy Markdown edita os `.md` direto nas suas pastas do Windows, num app nativo leve (Tauri + WebView2), e funciona 100% offline, inclusive a exportação.

## Funcionalidades

- **Editor e preview lado a lado**, com rolagem sincronizada por linha do código-fonte.
- **Markdown do GitHub (GFM):** tabelas, listas de tarefas, tachado, links automáticos e imagens locais no preview.
- **Pasta padrão:** `<seu_usuario>\Easy Markdown` abre ao iniciar; na primeira vez é criada com as notas `Bem-vindo.md` (exemplos) e `Como usar.md` (guia).
- **Pastas de verdade:** abre uma pasta, mostra a árvore de notas, cria, renomeia e exclui. A exclusão vai para a Lixeira do Windows.
- **Salvamento automático seguro:** grava um segundo depois que você para de digitar. Se outro programa mudar o arquivo, o app recarrega ou pergunta qual versão manter.
- **Exportação offline:** HTML autocontido (estilos e imagens embutidos), Word (`.docx`) e PDF, com Pandoc e Typst empacotados no instalador.
- **Barra de formatação e atalhos** para negrito, títulos, listas, tabelas, links, código e mais.
- **Modos Editor, Dividido e Pré-visualização**, sumário de títulos, impressão só do documento.
- **Temas claro, escuro e do sistema**, com JetBrains Mono na interface e no editor.
- **Recentes e arrastar e soltar:** arquivos e pastas soltos na janela abrem direto.
- **Acessível pelo teclado:** árvore navegável com setas, F2 e Delete; barra de ferramentas com uma parada de Tab.

## Decisões de engenharia

Algumas escolhas que fazem diferença no uso real:

| Problema                                                            | Solução                                                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queda de energia no meio de um save corrompe a nota                 | **Escrita atômica:** grava num arquivo temporário na mesma pasta, faz `fsync` e renomeia por cima. Fica o arquivo antigo ou o novo, nunca metade.                                                                                   |
| Um script injetado no preview poderia ler qualquer arquivo do disco | **Escopo de caminhos no Rust:** cada comando confere o caminho contra as pastas que o usuário abriu por um diálogo nativo, recentes ou arrastar, mais a pasta padrão. O webview não recebe permissão de `fs`, `shell` nem `dialog`. |
| HTML do usuário no preview (XSS)                                    | Todo HTML renderizado passa pelo **rehype-sanitize**, com uma **CSP** restrita no Tauri.                                                                                                                                            |
| Digitar em documentos enormes trava o preview                       | **Renderização por blocos:** cada bloco é sanitizado uma vez e guardado em cache; só os blocos alterados são trocados no DOM.                                                                                                       |
| O save sobrescreve uma edição feita em outro programa               | **Detecção de conflito:** o app compara a data de modificação antes de gravar e reage aos eventos de um file watcher.                                                                                                               |
| Arquivo antigo em Latin-1 perde os acentos ao salvar                | Arquivos que não são UTF-8 abrem com aviso e **nunca são salvos automaticamente**, só com Ctrl+S. CRLF e BOM são preservados.                                                                                                       |
| Excluir por engano                                                  | Envio para a **Lixeira do Windows** (crate `trash`), nunca exclusão direta.                                                                                                                                                         |

## Stack

| Camada     | Tecnologias                                                       |
| ---------- | ----------------------------------------------------------------- |
| Desktop    | Tauri 2, Rust 2024, WebView2                                      |
| Interface  | React 19, TypeScript (strict, zero `any`), Vite                   |
| Editor     | CodeMirror 6 com `lang-markdown`                                  |
| Preview    | unified (remark + rehype) + rehype-sanitize                       |
| Exportação | Pandoc e Typst como sidecars                                      |
| Rust       | `notify` (watcher), `trash`, `dunce`, `tokio`, `serde`            |
| Visual     | Tailwind CSS v4 com `light-dark()`, ícones Tabler, JetBrains Mono |
| Testes     | Vitest + Testing Library (jsdom), `cargo test`                    |
| Lint       | oxlint (`.oxlintrc.json`), `cargo clippy` e `cargo fmt`           |

## Arquitetura

```mermaid
flowchart LR
  subgraph UI["Frontend (WebView2)"]
    A[React + CodeMirror] --> S[src/services: clientes IPC tipados]
  end
  subgraph Core["Backend (Rust / Tauri)"]
    C[commands: fs, export, config]
    SC[Scope: lista de caminhos permitidos]
    W[Watcher: notify]
  end
  S -- invoke --> C
  C --> SC
  W -- eventos fs-changed --> S
  C --> P[(Pandoc / Typst)]
  C --> D[(Disco: escrita atômica, Lixeira)]
```

- Componentes React nunca chamam o Tauri direto: toda a comunicação passa por `src/services/`.
- Comandos Rust devolvem `Result<T, String>` com mensagens legíveis, sem `.unwrap()`.
- Detalhes em [`Architecture.md`](Architecture.md), visual em [`Design-System.md`](Design-System.md) e escopo em [`PRD.md`](PRD.md).

## Como rodar

Pré-requisitos: Windows 10/11, [Node.js](https://nodejs.org) 22+, [Rust](https://rustup.rs) 1.92+ e os [pré-requisitos do Tauri](https://v2.tauri.app/start/prerequisites/) (WebView2 e Build Tools do Visual Studio).

```powershell
git clone <url-do-repositorio>
cd easy-markdown
npm install
# antes de rodar: coloque o Pandoc e o Typst em src-tauri/binaries/ (veja abaixo)
npm run tauri dev       # app em modo desenvolvimento
npm run tauri build     # instaladores NSIS e MSI em src-tauri/target/release/bundle
```

### Pandoc e Typst (exportação)

A exportação usa dois programas que o app carrega junto com ele (_sidecars_). Eles são grandes e ficam fora do git, então quem clona o projeto precisa baixá-los uma vez. Sem eles o `npm run tauri dev` e o `npm run tauri build` falham, porque o Tauri exige os arquivos declarados em `tauri.conf.json`.

| Programa | Versão | Onde baixar                                                                                        | Arquivo da release                 |
| -------- | ------ | -------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Pandoc   | 3.14   | [github.com/jgm/pandoc/releases/tag/3.14](https://github.com/jgm/pandoc/releases/tag/3.14)         | `pandoc-3.14-windows-x86_64.zip`   |
| Typst    | 0.15.1 | [github.com/typst/typst/releases/tag/v0.15.1](https://github.com/typst/typst/releases/tag/v0.15.1) | `typst-x86_64-pc-windows-msvc.zip` |

1. Baixe os dois `.zip` acima e extraia.
2. Crie a pasta `src-tauri/binaries/`, se ainda não existir.
3. Copie o `pandoc.exe` e o `typst.exe` de dentro dos zips para essa pasta, **renomeados** com o sufixo que o Tauri espera:

```text
src-tauri/binaries/
  pandoc-x86_64-pc-windows-msvc.exe
  typst-x86_64-pc-windows-msvc.exe
```

1. Confira: `.\src-tauri\binaries\pandoc-x86_64-pc-windows-msvc.exe --version` deve mostrar `pandoc 3.14`, e `.\src-tauri\binaries\typst-x86_64-pc-windows-msvc.exe --version` deve mostrar `typst 0.15.1`.

Outras versões podem funcionar, mas estas são as testadas. O `cargo test` roda uma exportação real com esses dois arquivos e pula esse teste se eles não estiverem lá.

## Atalhos

| Atalho                             | Ação                                           |
| ---------------------------------- | ---------------------------------------------- |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S`     | Novo arquivo / abrir / salvar                  |
| `Ctrl+B` / `Ctrl+I`                | Negrito / itálico                              |
| `Ctrl+Shift+H`, `U`, `O`, `C`, `Q` | Título, lista, lista numerada, tarefa, citação |
| `Ctrl+Shift+K`, `T`, `L`, `G`      | Código, tabela, link, imagem                   |
| `F2` / `Delete` (na árvore)        | Renomear / mover para a Lixeira                |
| `Esc`                              | Fechar menu                                    |

## Testes

| Comando                                           | O que cobre                                                                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                | Tipos (strict)                                                                                                                                                                              |
| `npm test`                                        | Formatação, renderização por blocos, patch do DOM do preview, scroll sync, imagens locais e os fluxos do app (`src/App.*.test.tsx`) em jsdom com um backend falso (`src/test/fakeTauri.ts`) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Escrita atômica, codificação, escopo de caminhos, nomes do Windows, criação da pasta padrão e exportação com os sidecars reais                                                              |
| `npm run lint`                                    | oxlint no frontend (regras de TypeScript, React, unicorn e oxc)                                                                                                                             |
| `npm run cargo:test`                              | `cargo fmt` (reformata os arquivos), `cargo clippy` sem warnings e `cargo test`                                                                                                             |

## Estrutura

```text
src/                  frontend React
  components/         Editor, Preview, Explorer, NavBar, Menu, StartScreen, ui
  services/           clientes IPC tipados (fs, export, events)
  markdown.ts         renderização por blocos + sanitização
  scrollSync.ts       mapeamento linha ↔ pixel do scroll sincronizado
  test/               setup do jsdom, backend falso e helpers dos testes
src-tauri/src/
  commands/           fs.rs, export.rs, config.rs
  services/           scope.rs (caminhos permitidos), watcher.rs
src-tauri/welcome/    notas de boas-vindas copiadas para a pasta padrão no primeiro uso
```

## Roadmap

- [x] **Fase 1:** editor, preview, sistema de arquivos nativo, exportação, temas claro e escuro
- [ ] **Fase 1.5 (atual):** KaTeX e Mermaid no preview, notas de rodapé e realce de código, sumário na barra lateral, instalador assinado
- [ ] **Fase 2:** sincronização com Google Drive
- [ ] **Fase 3:** temas personalizados pelo usuário

## Limites conhecidos

- Fórmulas (`$...$`) aparecem como texto no preview; a exportação as renderiza. Diagramas Mermaid aparecem como código nos dois.
- Os ícones do app ainda são os padrão do Tauri.
- O instalador não é assinado: o SmartScreen avisa na primeira execução.
- Como a pasta padrão abre ao iniciar, a tela inicial com a lista de recentes só aparece se ela não puder ser criada.
