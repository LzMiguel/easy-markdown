# Design System

## 1. Direção Visual

- **Estilo:** Técnico e de Produtividade (inspirado na clareza do **Linear**, e ergonomia do **Obsidian**).
- **Princípios:**
  - **Densidade equilibrada:** Controles compactos que maximizam a área útil de escrita e leitura.
  - **Hierarquia por contraste sutil:** Uso de bordas finas (`1px`) e elevação tonal discreta em vez de sombras pesadas.
  - **Foco no texto:** A tipografia do editor e do preview é o elemento principal; a UI ao redor permanece silenciosa.

## 2. Tokens de Cor (CSS Variables — Tailwind CSS v4)

Todos os componentes devem consumir variáveis semânticas (`--bg-primary`, `--text-primary`, etc.), nunca cores hexadecimais hardcoded. Isso garante alternância imediata entre Light/Dark na Fase 1 e viabiliza temas editáveis pelo usuário na Fase 3.

> **Estado atual:** o código ainda usa os tokens `--c-*` de `src/tokens.css`, cada cor escrita uma vez como `light-dark(claro, escuro)`; o tema só troca o `color-scheme`. As tabelas abaixo são o **alvo** da etapa 5 da Fase 1.5 (Tailwind CSS v4 + tokens).

### Tema Dark (Padrão)

| Token              | Valor     | Uso                                |
| ------------------ | --------- | ---------------------------------- |
| `--bg-primary`     | `#0F1117` | Fundo do editor e preview          |
| `--bg-secondary`   | `#161922` | Sidebar, toolbar e status bar      |
| `--bg-elevated`    | `#1E222E` | Modais, dropdowns, hover de itens  |
| `--border-subtle`  | `#262B38` | Divisórias entre painéis (1px)     |
| `--text-primary`   | `#E6E8EE` | Texto principal do documento       |
| `--text-secondary` | `#949BA8` | Labels, ícones inativos, metadados |
| `--text-muted`     | `#5E6575` | Placeholders, números de linha     |
| `--accent-primary` | `#3B82F6` | Ações primárias, foco, item ativo  |
| `--accent-hover`   | `#2563EB` | Hover de botões primários          |
| `--status-success` | `#22C55E` | Arquivo salvo / sincronizado       |
| `--status-warning` | `#F59E0B` | Alterações não salvas              |
| `--status-danger`  | `#EF4444` | Erros / exclusão                   |

### Tema Light

| Token              | Valor     | Uso                             |
| ------------------ | --------- | ------------------------------- |
| `--bg-primary`     | `#FFFFFF` | Fundo do editor e preview       |
| `--bg-secondary`   | `#F6F8FA` | Sidebar, toolbar e status bar   |
| `--bg-elevated`    | `#EEF1F5` | Hover, badges, superfícies      |
| `--border-subtle`  | `#D8DEE6` | Divisórias entre painéis (1px)  |
| `--text-primary`   | `#181C24` | Texto principal                 |
| `--text-secondary` | `#57606F` | Labels e ícones                 |
| `--text-muted`     | `#8C95A6` | Placeholders e números de linha |
| `--accent-primary` | `#2563EB` | Ações primárias e foco          |

## 3. Tipografia

- **UI / Interface:** `'JetBrains Mono'` (empacotada via `@fontsource-variable/jetbrains-mono`, funciona offline), 13px para controles, 11px para status bar com `tabular-nums`.
- **Editor (CodeMirror 6):** `'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace` (14px, line-height `1.65`).
- **Preview (Prose):** `system-ui, 'Segoe UI', sans-serif` (15px, line-height `1.7`, max-width `78ch` centralizado no modo preview-only). Código dentro do preview em JetBrains Mono.

## 4. Layout e Dimensões

- **Toolbar Superior:** Altura `40px`, borda inferior `1px solid var(--border-subtle)`.
- **Sidebar Esquerda:** Largura padrão `240px` (redimensionável entre `180px` e `400px`, retrátil pelo botão _Arquivos_ da toolbar; `Ctrl+B` é negrito).
- **Divisor Split-Screen:** Handle de `4px` com linha central de `1px` que destaca em `--accent-primary` no hover/drag.
- **Status Bar Inferior:** Altura `26px`, fonte `11px` tabular-nums para contadores.
- **Raios de Borda:** `6px` para botões e inputs, `8px` para modais, `4px` para badges/atalhos (`kbd`).

## 5. Padrões de Interação

- **Ícones:** `@tabler/icons-react`, tamanho `16px` na toolbar/sidebar e `14px` na status bar, traço `1.75` (regra global `svg.tabler-icon` em `app.css`). Arquivos Markdown na árvore usam `IconMarkdown`.
- **Tooltips:** Obrigatórios em todos os botões de ícone da toolbar, exibindo nome da ação + atalho (ex: `Negrito (Ctrl+B)`).
- **Feedback de Salvamento:** Ponto ao lado do nome do arquivo quando houver alterações pendentes; some ao salvar. Hoje usa a cor do texto da barra, porque o âmbar (`--status-warning`) não atinge contraste 3:1 sobre as barras; revisar quando as barras mudarem de cor (§6).
- **Estados Vazios:** Quando nenhuma pasta/arquivo estiver aberto, exibir tela inicial limpa com 3 ações diretas: _Novo Arquivo_, _Abrir Arquivo_, _Abrir Pasta_ + lista de recentes. Na prática, a tela inicial só aparece se a pasta padrão (`%USERPROFILE%\Easy Markdown`) não puder ser aberta; com a pasta aberta e nenhum arquivo, o editor mostra "Escolha um arquivo à esquerda ou comece um novo."

## 6. Pendências Visuais (auditoria de 2026-12-03)

Uma auditoria pelos dez princípios de Dieter Rams deu **16/30** à interface. Fluxos, acessibilidade e textos estão bons; a camada visual ainda não segue este documento, e o chrome compete com o texto. Fazer junto com a etapa 5 da Fase 1.5, nesta ordem:

1. **Chrome discreto:** navbar e status bar em `--bg-secondary` com borda de 1px; o acento fica só para foco e item ativo. Hoje a status bar tem fundo azul cheio e a navbar é escura também no tema claro (`app.css`, `.statusbar`; `--c-chrome`).
2. **Um sistema só:** medidas da §4 (navbar 40px, status bar 26px/11px) e escala de 4px, sem os valores avulsos 2px, 6px, 28px e 44px que existem em `app.css`.
3. **Sem becos sem saída:** o Menu precisa abrir mesmo com a barra superior escondida (hoje só abre pela navbar). Trocar os três modos sobrepostos (Pré-visualização, Modo leitura, Modo foco) por um controle segmentado **Editor | Dividido | Preview**.
4. **Menos elementos:** remover o "Exportar" duplicado (navbar e menu) e o CSS sem uso (`.drop-hint`, `.is-dragging`, `.trash-link`, `.trash-list`, `.mr .badge`, `.link`, `.fatal pre`).
5. **Estado de carregamento:** barra fina indeterminada ao abrir pasta ou arquivo.

Manter: navegação por teclado (árvore, toolbar com tabindex rotativo), `:focus-visible`, `prefers-reduced-motion`, Cancelar focado em ações destrutivas e os textos em português.
