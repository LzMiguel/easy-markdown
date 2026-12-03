# Easy Markdown

Editor de Markdown desktop para Windows: Tauri v2 (Rust) + React + TypeScript + CodeMirror 6.
Visão do produto em `PRD.md`, arquitetura em `Architecture.md`, design em `Design-System.md`.

## Rodar

```powershell
npm install
npm run tauri dev     # app em modo desenvolvimento
npm run tauri build   # instaladores em src-tauri/target/release/bundle
```

## Testes

| comando                                           | cobre                                                                         |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                | tipos (strict)                                                                |
| `npm test`                                        | módulos puros: formatação, Markdown por blocos, patch do preview, scroll sync |
| `npm run e2e`                                     | fluxos completos no Chromium com um backend falso (`e2e/fake-tauri.js`)       |
| `cargo test --manifest-path src-tauri/Cargo.toml` | comandos Rust, escopo de caminhos, exportação com os sidecars reais           |

O backend falso reproduz os comandos Rust à mão. O que depende do Windows só se testa na janela real:

- [ ] Abrir pasta: diálogo nativo, árvore só com .md/.markdown/.mdown/.txt
- [ ] Arquivo CRLF criado no Bloco de Notas: editar, salvar, continua CRLF e com acentos
- [ ] Excluir: o arquivo vai para a Lixeira e pode ser restaurado de lá
- [ ] Editar o arquivo aberto no Bloco de Notas: o app recarrega (sem edições) ou pergunta (com edições)
- [ ] Arrastar um .md do Explorer para a janela: abre
- [ ] Fechar no X com texto não salvo (auto-save desligado): pergunta antes
- [ ] Exportar HTML, Word e PDF com imagem e fórmula: abrem no navegador, no Word e num leitor de PDF
- [ ] Abrir um arquivo Latin-1: aviso de codificação
- [ ] F5 no build instalado: não recarrega
- [ ] Imprimir: só o preview

## Limites conhecidos

- Fórmulas (`$...$`) aparecem como texto no preview; a exportação as renderiza. Diagramas Mermaid aparecem como código nos dois.
- Ícones do app ainda são os padrão do Tauri (`src-tauri/icons/`).
- O instalador não é assinado: o SmartScreen avisa na primeira execução.
