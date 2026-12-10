# Design System

## 1. Direção Visual

- **Estilo:** Técnico e de Produtividade (inspirado na clareza do **Linear**, e ergonomia do **Obsidian**).
- **Princípios:**
  - **Densidade equilibrada:** Controles compactos que maximizam a área útil de escrita e leitura.
  - **Hierarquia por contraste sutil:** Uso de bordas finas (`1px`) e elevação tonal discreta em vez de sombras pesadas.
  - **Foco no texto:** A tipografia do editor e do preview é o elemento principal; a UI ao redor permanece silenciosa.

## 2. Tokens de Cor (CSS Variables — Tailwind CSS v4)

Todos os componentes devem consumir variáveis semânticas (`--bg-primary`, `--text-primary`, etc.), nunca cores hexadecimais hardcoded. Isso garante alternância imediata entre Light/Dark na Fase 1 e viabiliza temas editáveis pelo usuário na Fase 3.

> **Estado atual:** as variáveis abaixo estão em `src/tokens.css`, cada cor escrita uma vez como `light-dark(claro, escuro)`, e são usadas pelas classes do Tailwind. Além das tabelas há `--on-accent` (texto sobre o acento) e, no tema claro, `--accent-hover` `#1D4ED8` e os `--status-*` mais escuros (contraste).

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
