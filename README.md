# Easy Markdown

Editor de Markdown desktop para Windows, offline e rápido, com preview ao lado do texto e exportação para HTML, Word e PDF.

![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8D8?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-2024-000000?logo=rust&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6-D30707)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)

Editores web como o StackEdit guardam os arquivos no cache do navegador. Editores em Electron pesam centenas de MB de RAM. O Easy Markdown edita os `.md` direto nas suas pastas do Windows, num app nativo leve (Tauri + WebView2), e funciona 100% offline, inclusive a exportação.

## Funcionalidades

- **Editor e preview lado a lado**, com rolagem sincronizada por linha do código-fonte.
- **Markdown do GitHub (GFM):** tabelas, listas de tarefas, tachado, links automáticos e imagens locais no preview.
- **Pastas de verdade:** abre uma pasta, mostra a árvore de notas, cria, renomeia e exclui. A exclusão vai para a Lixeira do Windows.
- **Salvamento automático seguro:** grava um segundo depois que você para de digitar. Se outro programa mudar o arquivo, o app recarrega ou pergunta qual versão manter.
- **Exportação offline:** HTML autocontido (estilos e imagens embutidos), Word (`.docx`) e PDF, com Pandoc e Typst empacotados no instalador.
- **Barra de formatação e atalhos** para negrito, títulos, listas, tabelas, links, código e mais.
- **Modos de leitura e foco**, sumário de títulos, impressão só do documento.
- **Temas claro, escuro e do sistema**, com JetBrains Mono na interface e no editor.
- **Recentes e arrastar e soltar:** arquivos e pastas soltos na janela abrem direto.
- **Acessível pelo teclado:** árvore navegável com setas, F2 e Delete; barra de ferramentas com uma parada de Tab; verificado com axe nos testes.

## Decisões de engenharia

Algumas escolhas que fazem diferença no uso real:

| Problema | Solução |
| --- | --- |
| Queda de energia no meio de um save corrompe a nota | **Escrita atômica:** grava num arquivo temporário na mesma pasta, faz `fsync` e renomeia por cima. Fica o arquivo antigo ou o novo, nunca metade. |
| Um script injetado no preview poderia ler qualquer arquivo do disco | **Escopo de caminhos no Rust:** cada comando confere o caminho contra as pastas que o usuário abriu por um diálogo nativo, recentes ou arrastar. O webview não recebe permissão de `fs`, `shell` nem `dialog`. |
| HTML do usuário no preview (XSS) | Todo HTML renderizado passa pelo **DOMPurify**, com uma **CSP** restrita no Tauri. |
| Digitar em documentos enormes trava o preview | **Renderização por blocos:** cada bloco é sanitizado uma vez e guardado em cache; só os blocos alterados são trocados no DOM. Um teste e2e digita num documento de 50.000 palavras e exige que nenhuma tarefa passe de 150 ms. |
| O save sobrescreve uma edição feita em outro programa | **Detecção de conflito:** o app compara a data de modificação antes de gravar e reage aos eventos de um file watcher. |
| Arquivo antigo em Latin-1 perde os acentos ao salvar | Arquivos que não são UTF-8 abrem com aviso e **nunca são salvos automaticamente**, só com Ctrl+S. CRLF e BOM são preservados. |
| Excluir por engano | Envio para a **Lixeira do Windows** (crate `trash`), nunca exclusão direta. |

## Stack

| Camada | Tecnologias |
| --- | --- |
| Desktop | Tauri 2, Rust 2024, WebView2 |
| Interface | React 19, TypeScript (strict, zero `any`), Vite |
| Editor | CodeMirror 6 com `lang-markdown` |
| Preview | markdown-it + DOMPurify |
| Exportação | Pandoc e Typst como sidecars |
| Rust | `notify` (watcher), `trash`, `dunce`, `tokio`, `serde` |
| Visual | CSS variables com `light-dark()`, ícones Tabler, JetBrains Mono |
| Testes | Vitest, Playwright + axe, `cargo test` |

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
powershell -ExecutionPolicy Bypass -File scripts/fetch-sidecars.ps1   # baixa Pandoc e Typst, uma vez
npm run tauri dev       # app em modo desenvolvimento
npm run tauri build     # instaladores NSIS e MSI em src-tauri/target/release/bundle
```

## Atalhos

| Atalho | Ação |
| --- | --- |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S` | Novo arquivo / abrir / salvar |
| `Ctrl+B` / `Ctrl+I` | Negrito / itálico |
| `Ctrl+Shift+H`, `U`, `O`, `C`, `Q` | Título, lista, lista numerada, tarefa, citação |
| `Ctrl+Shift+K`, `T`, `L`, `G` | Código, tabela, link, imagem |
| `F2` / `Delete` (na árvore) | Renomear / mover para a Lixeira |
| `Esc` | Fechar menu ou sair do modo foco |

## Testes

| Comando | O que cobre |
| --- | --- |
| `npx tsc --noEmit` | Tipos (strict) |
| `npm test` | Formatação, renderização por blocos, patch do DOM do preview, scroll sync, imagens locais |
| `npm run e2e` | 44 fluxos completos no Chromium com um backend falso (`e2e/fake-tauri.js`), incluindo checagem de acessibilidade com axe |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Escrita atômica, codificação, escopo de caminhos, nomes do Windows e exportação com os sidecars reais |

Na primeira vez, instale o navegador do Playwright: `npx playwright install chromium`.

<details>
<summary>Checklist manual (o que só dá para testar na janela real do Windows)</summary>

- [ ] Abrir pasta: diálogo nativo, árvore só com .md/.markdown/.mdown/.txt
- [ ] Arquivo CRLF criado no Bloco de Notas: editar, salvar, continua CRLF e com acentos
- [ ] Excluir: o arquivo vai para a Lixeira e pode ser restaurado de lá
- [ ] Editar o arquivo aberto no Bloco de Notas: o app recarrega (sem edições) ou pergunta (com edições)
- [ ] Arrastar um .md do Explorer para a janela: abre
- [ ] Fechar no X com texto não salvo (auto-save desligado): pergunta antes
- [ ] Exportar HTML, Word e PDF com imagem e fórmula: abrem no navegador, no Word e num leitor de PDF
- [ ] Abrir um arquivo Latin-1 e digitar: aviso de codificação, nada é gravado até o Ctrl+S
- [ ] Imagem relativa (`![](img/x.png)`) aparece no preview
- [ ] F5 no build instalado: não recarrega
- [ ] Imprimir: só o preview, em cores claras mesmo no tema escuro

</details>

## Estrutura

```text
src/                  frontend React
  components/         Editor, Preview, Explorer, NavBar, Menu, StartScreen, ui
  services/           clientes IPC tipados (fs, export, events)
  markdown.ts         renderização por blocos + sanitização
  scrollSync.ts       mapeamento linha ↔ pixel do scroll sincronizado
src-tauri/src/
  commands/           fs.rs, export.rs, config.rs
  services/           scope.rs (caminhos permitidos), watcher.rs
e2e/                  testes Playwright e backend falso
scripts/              download dos sidecars
```

## Roadmap

- [x] **Fase 1:** editor, preview, sistema de arquivos nativo, exportação, temas claro e escuro
- [ ] **Fase 1.5 (atual):** KaTeX e Mermaid no preview, notas de rodapé e realce de código, pipeline unified/rehype, Tailwind v4, sumário na barra lateral, instalador assinado
- [ ] **Fase 2:** sincronização com Google Drive
- [ ] **Fase 3:** temas personalizados pelo usuário

## Limites conhecidos

- Fórmulas (`$...$`) aparecem como texto no preview; a exportação as renderiza. Diagramas Mermaid aparecem como código nos dois.
- Os ícones do app ainda são os padrão do Tauri.
- O instalador não é assinado: o SmartScreen avisa na primeira execução.

## Licença

<!-- Escolha uma licença (por exemplo MIT), adicione o arquivo LICENSE na raiz e atualize esta seção. -->
Ainda sem licença definida.
