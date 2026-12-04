# Como usar o Easy Markdown

## Arquivos e pastas

- **Pasta padrão:** `%USERPROFILE%\Easy Markdown` abre sempre que o app inicia. Guarde suas notas aqui.
- **Abrir outra pasta:** menu → *Abrir pasta…*, ou arraste uma pasta para a janela.
- **Abrir um arquivo:** `Ctrl+O`, ou arraste um arquivo `.md` para a janela.
- **Novo arquivo:** `Ctrl+N`, ou o botão de novo arquivo no explorador.
- **Nova pasta, renomear e excluir:** use os botões no topo do explorador, ou `F2` (renomear) e `Delete` (excluir) no item selecionado. Excluir manda para a Lixeira do Windows.
- **Renomear o arquivo aberto:** clique no nome dele na barra superior.

## Salvar

- O **salvamento automático** grava um segundo depois que você para de digitar. Ligue ou desligue no menu.
- `Ctrl+S` salva na hora; *Salvar como…* grava uma cópia em outro lugar.
- Se o arquivo mudar fora do app, o Easy Markdown recarrega ou pergunta qual versão manter.

## Formatação

Use a barra de ferramentas ou os atalhos:

| Ação            | Atalho         |
| --------------- | -------------- |
| Negrito         | Ctrl+B         |
| Itálico         | Ctrl+I         |
| Título          | Ctrl+Shift+H   |
| Riscado         | Ctrl+Shift+S   |
| Lista           | Ctrl+Shift+U   |
| Lista numerada  | Ctrl+Shift+O   |
| Tarefa          | Ctrl+Shift+C   |
| Citação         | Ctrl+Shift+Q   |
| Código          | Ctrl+Shift+K   |
| Tabela          | Ctrl+Shift+T   |
| Link            | Ctrl+Shift+L   |
| Imagem          | Ctrl+Shift+G   |
| Desfazer        | Ctrl+Z         |
| Refazer         | Ctrl+Y         |

## Imagens

Coloque a imagem na mesma pasta da nota (ou numa subpasta) e use um caminho relativo:

```md
![Descrição](imagens/foto.png)
```

## Visualização

A barra de botões à direita controla a exibição:

- **Pré-visualização** e **Rolagem sincronizada** (a pré-visualização acompanha o editor).
- **Modo leitura** mostra só a pré-visualização; **Modo foco** deixa só o editor (`Esc` sai).
- **Barra superior** e **Barra de status** aparecem ou somem.
- O menu → *Sumário* lista os títulos do arquivo para pular direto até eles.
- O tema (escuro, claro ou do sistema) troca no menu.

## Exportar

Menu → *Exportar*:

- **HTML:** um arquivo só, com estilos e imagens dentro.
- **PDF:** diagramado com Typst.
- **Word (.docx):** títulos, listas, tabelas e código mantêm seus estilos.

Tudo funciona offline.
