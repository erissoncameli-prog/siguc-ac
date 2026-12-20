# Visual do DIMA no SIGUC — plano

Aprovado pelo usuário em 19/12/2026. Fonte do visual: repositório `dima-plataforma` (mesmo autor), que já
trocou todas as telas de mesa para um design system com tema claro/escuro. Os dois sistemas vêm da mesma base
(`global.css`, `gerarLayout()`, ícones em pílula, DM Sans) — por isso a migração é por camadas, não reescrita.

Placar da migração: `docs/visual/inventario.md` (gerado por `node scripts/inventario-visual.js`).
Guarda: `tests/visual-casca.test.js` (abre as 52 telas em computador e celular contra `tests/visual/linha-base.json`).

## Decisões (19/12/2026)

1. **Cor do menu**: as mesmas 6 do DIMA à escolha da pessoa (Petróleo, Verde da marca, Floresta, Grafite, Musgo,
   Claro), com **"Verde da marca" como padrão** no SIGUC. A cor de destaque (botões, abas, links, foco) segue a do menu.
2. **Fraunces** fica só no nome "SIGUC" do menu. Todo o resto em DM Sans (vale para números de KPI, regra que já existia).
3. **Temas próprios** do Frota (`frota-wise-theme.css`) e do Biomonitor (`biomonitor-mesa-theme.css`) são
   **aposentados na Onda C**: as telas passam ao padrão único.
4. **Tema escuro**: o padrão continua claro; cada pessoa escolhe o seu (guardado só no aparelho).

## O que vem do DIMA

| Peça | No DIMA | No SIGUC |
|---|---|---|
| Tokens da mesa (claro/escuro) | `css/diagnostico-mesa.css` (`body.dgm`) | `css/mesa.css` (`body.mesa`) |
| Tema | `js/diag-tema.js` (`diag_tema`) | `js/tema.js` (`siguc_tema`) |
| Menu de vidro, aba colada, trilho, cores | `css/sidebar.css` + `js/layout.js` | `css/sidebar.css` + `js/layout.js` (o acordeão de 3 níveis do SIGUC continua) |
| Cor de destaque `--acao-*` | `css/sidebar.css` | idem |
| Janelas com pilha (Esc, Tab, foco) | `adAbrir`/`adFechar` (`js/administracao.js`) | utilitário único na Parte 3 |
| Mini gráficos nos números | `js/kpi-graficos.js` | opcional (Parte 5) |

## Partes

- **Parte 0 — Guarda e inventário** (nada muda na tela): inventário por página e teste da casca das 52 telas. **Entregue 19/12.**
- **Parte 1 — Base de cores e tema** (nada muda na tela): `css/mesa.css` + `js/tema.js` no `<head>`. **Entregue 19/12.**
- **Parte 2 — Menu e barra de cima** (as 52 telas mudam juntas): vidro, aba colada, trilho 72 px, 6 cores, cor
  de destaque, troca de tela animada, foto no topo com menu da conta, seletor de tema, topo no celular.
  `frota-app.html` carrega `global.css` e `layout.js`: subir `VERSOES.frota` no `pwa/sw.js`. **Entregue 19/12.**
- **Parte 3 — Componentes comuns**: janelas com pilha, confirmação em janela própria, abas segmentadas, chips,
  selos, números do topo, tabelas. Regra: sem faixa colorida na lateral nem caixa de fundo tingido. **Entregue 19/12**
  (`js/janelas.js`: pilha só em `body.mesa`, `sigucConfirmar`/`sigucAviso` em todas).
- **Parte 4 — Conversão tela a tela** (ondas no inventário): `body.mesa`, `<style>` → `css/<tela>.css` com
  prefixo, cor fixa → token, emoji → ícone SVG.
  - Onda A: telas simples (Usuários, Configurações, Água, Recursos Hídricos, Ar…). **1º lote entregue 19/12**:
    Usuários, Histórico de acessos e Saúde do sistema (receita da conversão no `CLAUDE.md`). **2º lote**: Meus dados e
    Configurações. **3º lote**: Diagnóstico Socioeconômico, Bacias, Plataformas de Coleta e Boletim. **4º lote (20/12, fecha a
    Onda A)**: Água (Pontos/Etiquetas/Capacitação, Laudos, Conferência, Mapa, Relatórios) e Qualidade do Ar.
  - Onda B: painéis (Dashboard, Executivo, Painel do Gestor, Fogo e Desmatamento, Alertas, Relatórios…). **1º lote
    (20/12)**: Visão Geral, Equipe, Monitoramento, Ocorrências e Netflora (menu corrigido). **2º lote**: Unidades,
    Documentos, Brigadas, Painel do Gestor e Dashboard Executivo. **3º lote**: Painel de Fogo e Desmatamento, Estrutura
    Organizacional e Relatórios (CAR na UC, Solicitações ao IMAC). **4º lote (20/12, fecha a Onda B)**: Alertas
    Ambientais e Gestão de Pesquisa; gaveta lateral passa a ser `.mesa-ov.mesa-gaveta`.
  - Onda C: Frota, Biomonitor e Brigadas de mesa (aposenta os temas de módulo). **Entregue 20/12** em 6 lotes: Frota (Contratos,
    Tarefas, Inspeções, Abastecimentos, Solicitar, Administrar; Desempenho, Manutenção, Painel; Agenda de Viagens, Veículos e
    Motoristas), Biomonitor (Transferência, Equipamentos, Berçários; Validação, Administrar) e Administrar Brigadas. O tema do
    Frota fica só no app de campo; o do Biomonitor só nas duas telas da Onda D. 47 das 52 telas em `body.mesa`.
  - Onda D: telas pesadas (Mapa das UCs — moldura no tema, mapa sempre claro —, relatórios do Biomonitor e
    das Brigadas, Validação de campo, Relatório científico). **Entregue 20/12** em 3 lotes: Relatório Científico e Relatórios
    do Biomonitor (`biomonitor-mesa-theme.css` apagado); Relatórios das Brigadas e Validação de Campo; Mapa das UCs (casca e
    cabeçalho no tema, a ferramenta do mapa como ilha clara; emojis e cores fixas da ferramenta ficam para depois).
    **52 de 52 telas em `body.mesa` — Parte 4 fechada.**
- **Parte 5 — Opcionais**, cada um decidido à parte: mini gráficos, tela de entrada nova, sino no topo.

## Fora do escopo

Apps de campo (Brigadas, Biomonitor, Frota, Água, Socioeconômico), relatórios em PDF e timbre (jsPDF),
páginas públicas (painel público da Água).

## Linha de base (Parte 0)

`tests/visual/linha-base.json` registra, para cada tela, se a casca abre e quantos px ela rola para o lado
(1280 e 390 px) **antes** da migração. Telas que já rolavam de lado no celular estão listadas no próprio arquivo —
são as primeiras candidatas a corrigir na Parte 2/4, e o teste só reprova se piorarem.
