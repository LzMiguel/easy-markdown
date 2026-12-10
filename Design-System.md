# Design System

## 1. Direção Visual

- **Estilo:** Técnico e de Produtividade (inspirado na clareza do **Linear**, e ergonomia do **Obsidian**).
- **Princípios:**
  - **Densidade equilibrada:** Controles compactos que maximizam a área útil de escrita e leitura.
  - **Hierarquia por contraste sutil:** Uso de bordas finas (`1px`) e elevação tonal discreta em vez de sombras pesadas.
  - **Foco no texto:** A tipografia do editor e do preview é o elemento principal; a UI ao redor permanece silenciosa.

## 2. Tokens de Cor (CSS Variables — Tailwind CSS v4)

Todos os componentes devem consumir variáveis semânticas (`--bg-primary`, `--text-primary`, etc.), nunca cores hexadecimais hardcoded. Isso garante alternância imediata entre Light/Dark na Fase 1 e viabiliza temas editáveis pelo usuário na Fase 3.

Esquema de cores do tema [Things](https://github.com/colineckert/obsidian-things) do Obsidian (MIT). Os valores ficam só em `src/tokens.css`, cada cor escrita uma vez como `light-dark(claro, escuro)`, e são usados pelas classes do Tailwind.

| Token              | Claro               | Escuro              | Uso                                |
| ------------------ | ------------------- | ------------------- | ---------------------------------- |
| `--bg-primary`     | `#FFFFFF`           | `#1C2127`           | Fundo do editor e preview          |
| `--bg-secondary`   | `#F6F7F8`           | `#181C20`           | Sidebar, toolbar e status bar      |
| `--bg-elevated`    | `#E2E5E9`           | `#2C313C`           | Hover, avisos, tooltips            |
| `--border-subtle`  | `#EBEDF0`           | `#35393E`           | Divisórias (1px)                   |
| `--text-primary`   | `#222222`           | `#DADADA`           | Texto principal                    |
| `--text-secondary` | `hsl(212 10% 37%)`  | `hsl(212 15% 78%)`  | Labels, ícones, bordas de campo    |
| `--text-muted`     | `hsl(212 10% 67%)`  | `hsl(212 15% 43%)`  | Placeholders                       |
| `--accent-primary` | `hsl(215 75% 60%)`  | `hsl(215 75% 70%)`  | Ações primárias, foco, links       |
| `--on-accent`      | `#1C2127`           | `#1C2127`           | Texto sobre o acento               |
| `--status-success` | `#0CB54F`           | `#44CF6E`           | Sucesso                            |
| `--status-warning` | `#D96C00`           | `#E9973F`           | Alterações não salvas              |
| `--status-danger`  | `#E4374B`           | `#FB464C`           | Exclusão                           |
| `--heading-3`      | `#2E80F2`           | `#2E80F2`           | Título 3                           |
| `--heading-4`      | `#E5B567`           | `#E5B567`           | Título 4                           |
| `--heading-5`      | `#E83E3E`           | `#E83E3E`           | Título 5                           |
| `--emphasis`       | `#FF82B2`           | `#FF82B2`           | Negrito e itálico                  |
| `--quote`          | `#3EB4BF`           | `#3EB4BF`           | Citação                            |
| `--code-bg`        | `#ECEEF1`           | `#303540`           | Código na linha                    |
| `--code-block-bg`  | `#F0F2F5`           | `#282C34`           | Bloco de código                    |

## 3. Tipografia

- **UI / Interface:** `'JetBrains Mono'` (empacotada via `@fontsource-variable/jetbrains-mono`, funciona offline), 13px para controles, 11px para status bar com `tabular-nums`.
- **Editor (CodeMirror 6):** `'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace` (14px, line-height `1.65`).
- **Preview (Prose):** `system-ui, 'Segoe UI', sans-serif` (15px, line-height `1.7`, largura máxima de 90% do painel, centralizado; o editor e o HTML exportado usam a mesma largura). Código dentro do preview em JetBrains Mono.

## 4. Layout e Dimensões

- **Toolbar Superior:** Altura `40px`, borda inferior `1px solid var(--border-subtle)`.
- **Sidebar Esquerda:** Largura padrão `240px` (redimensionável entre `180px` e `400px`, retrátil pelo botão _Arquivos_ da toolbar; `Ctrl+B` é negrito).
- **Divisor Split-Screen:** Handle de `4px` com linha central de `1px` que destaca em `--accent-primary` no hover/drag.
- **Status Bar Inferior:** Altura `26px`, fonte `11px` tabular-nums para contadores.
- **Raios de Borda:** `6px` para botões e inputs, `8px` para modais, `4px` para badges/atalhos (`kbd`).

## 5. Padrões de Interação

- **Ícones:** `@tabler/icons-react`, tamanho `16px` na toolbar/sidebar e `14px` na status bar, traço `1.75` (regra global `svg.tabler-icon` em `app.css`). Arquivos Markdown na árvore usam `IconMarkdown`.
- **Tooltips:** Obrigatórios em todos os botões de ícone da toolbar, exibindo nome da ação + atalho (ex: `Negrito (Ctrl+B)`).
- **Feedback de Salvamento:** Ponto em `--status-warning` ao lado do nome do arquivo quando houver alterações pendentes; some ao salvar.
- **Estados Vazios:** Quando nenhuma pasta/arquivo estiver aberto, exibir tela inicial limpa com 3 ações diretas: _Novo Arquivo_, _Abrir Arquivo_, _Abrir Pasta_ + lista de recentes. Na prática, a tela inicial só aparece se a pasta padrão (`%USERPROFILE%\Easy Markdown`) não puder ser aberta; com a pasta aberta e nenhum arquivo, o editor mostra "Escolha um arquivo à esquerda ou comece um novo."

## 6. Pendências Visuais (auditoria de 2026-12-03)

Resolvidas na etapa 5 da Fase 1.5: barras discretas, medidas da §4 na escala de 4px, controle **Editor | Dividido | Pré-visualização** (substitui os modos leitura e foco), Menu acessível sem a barra superior, "Exportar" só no menu, CSS sem uso removido e barra de carregamento.

Ainda da §4: sidebar redimensionável e divisor arrastável entre editor e preview.

Manter: navegação por teclado (árvore, toolbar com tabindex rotativo), `:focus-visible`, `prefers-reduced-motion`, Cancelar focado em ações destrutivas e os textos em português.
