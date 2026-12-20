# Progresso — SIGUC-AC

> Diário de passagem de bastão entre contas do Claude e dispositivos. **Leia ao começar, atualize ao parar.**
> Curto: o mais recente em cima. Regras permanentes ficam no `CLAUDE.md`.

## Estado atual — 27/11/2026

- **Última entrega (19/12/2026)**: Visual do DIMA — Parte 0: inventário (`docs/visual/inventario.md`) e guarda das 52 telas
  (`tests/visual-casca.test.js` + `tests/visual/linha-base.json`); Parte 1: `css/mesa.css` + `js/tema.js`; Parte 2: menu de vidro, 6 cores, trilho, foto e menu da conta no topo (52 telas); Parte 3: `js/janelas.js` (pilha de janelas, `sigucConfirmar`/`sigucAviso`) e componentes da mesa; Parte 4, Onda A: Usuários, Histórico de acessos, Saúde do sistema, Meus dados, Configurações, Socioeconômico, as 3 telas de Recursos Hídricos, as 6 da Água e a de Qualidade do Ar em `body.mesa` (Onda A fechada); Onda B inteira: Visão Geral, Equipe, Monitoramento, Ocorrências, Netflora, Unidades, Documentos, Brigadas, Painel do Gestor, Executivo, Fogo e Desmatamento, Estrutura Org., Relatórios, Alertas Ambientais e Pesquisas (30 das 52 telas em `body.mesa`; a contagem anterior, 31 e 34, estava errada).
- **Em andamento**: migração para o visual do DIMA (plano aprovado em `docs/visual/plano.md`). Próximo: Onda C (Frota, Biomonitor e Brigadas de mesa), com o ok do usuário.
- **Pendências e próximos passos por módulo**: seção "Próxima tarefa" no fim do `CLAUDE.md`
  (Diagnóstico Socioeconômico, Recursos Hídricos Fase D, Qualidade da Água).
- **Antes de criar migration**: rodar `list_migrations` no Supabase; não confiar no número do repositório local.
- **Próximo passo**: a definir com o usuário.

## Histórico

### 19/12/2026
- Plano do visual do DIMA aprovado (decisões no `docs/visual/plano.md`). Parte 0 entregue: inventário + guarda com linha de base.
  Achado: Netflora abre sem menu lateral (bug antigo, fica para a Onda B).
- Parte 1 entregue: tokens claro/escuro em `css/mesa.css` (só sob `body.mesa`) e `js/tema.js`; teste `tests/mesa-tema.test.js`.
- Parte 2 entregue: menu de vidro (Verde da marca padrão + 5 cores), trilho, prévia do menu, conta na foto do topo; `sw.js` frota 117 → 118.
- Parte 3 entregue: `js/janelas.js` + componentes em `css/mesa.css`; `sw.js` frota 118 → 119.
- Parte 4, Onda A, 1º lote: Usuários (números do topo, confirmação em janela, ações por id), Histórico de acessos e Saúde do sistema.
- Onda A, 2º lote: Meus dados (estilo da LGPD que nunca carregava) e Configurações (barra Salvar no lugar, Hierarquia como consulta).
- Onda A, 3º lote (20/12): Socioeconômico e Recursos Hídricos; ilha clara para mapas em `css/mesa.css`.
- Onda A, 4º lote (20/12): Água (6 telas) e Qualidade do Ar; título do painel em DM Sans na mesa (público segue serifado).
- Onda B, 1º lote (20/12): Visão Geral, Equipe, Monitoramento, Ocorrências; Netflora voltou a ter menu.
- Onda B, 2º lote (20/12): Unidades, Documentos, Brigadas, Painel do Gestor (prazo em texto, não só faixa), Executivo.
- Onda B, 3º lote (20/12): Fogo e Desmatamento, Estrutura Org., Relatórios; testes de tela convertida passam a fixar o tema antes de abrir.
- Onda B, 4º lote (20/12): Alertas Ambientais e Pesquisas. Corrigido: gavetas laterais sem fundo e gaveta fechada prendendo o Tab (`.mesa-gaveta`).

### 27/11/2026
- Criado este arquivo e a seção "Continuidade entre contas e dispositivos" no `CLAUDE.md`.
