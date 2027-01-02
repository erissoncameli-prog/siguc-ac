# SIGUC-AC — Sistema de Gestão de Unidades de Conservação do Acre
# Contexto para Claude Code — SEMA-AC / DIMA

## Continuidade entre contas e dispositivos (ler primeiro)

Este projeto é trabalhado com **duas contas do Claude** e em **quatro dispositivos** (Windows de casa, computador da
SEMA, Mac e iPhone/sessões na nuvem). Cada computador tem a **sua cópia**; o GitHub tem a oficial. A conversa não passa
de uma sessão para outra: o que vale é o que está no repositório.

**Regras de sincronização — o Claude segue sem o usuário precisar pedir:**
1. **Ao começar a sessão**: o aviso automático `.claude/hooks/sincronia.sh` diz se há novidades no GitHub ou trabalho
   local não enviado. Antes de qualquer outra tarefa: `git pull --rebase` (se houver alterações locais, `git stash` antes
   e `git stash pop` depois) e ler o `PROGRESSO.md`. Se houver commit ou alteração local sem enviar, contar ao usuário.
2. **Ao terminar cada tarefa**: lembrar o usuário de salvar e oferecer commit + push. Trabalho não enviado fica preso
   neste computador e os outros não o veem.
3. **Quando o usuário pedir "salva o progresso"** (ou avisar que os tokens estão acabando): atualizar o `PROGRESSO.md`
   (feito, pela metade, próximo passo, decisões, o que já foi aplicado no banco ou publicado), depois commit e push na `main`.
4. **Nunca encerrar uma sessão com trabalho sem push sem avisar o usuário.**

Regras e decisões permanentes vão para este `CLAUDE.md`. O `PROGRESSO.md` é o diário curto da passagem de bastão.

### Consultas ao banco: autorizadas pelo dono (02/01/2027)
Toda consulta de leitura ao banco de produção está autorizada, em qualquer sessão: não perguntar antes. `.claude/hooks/consulta-banco.mjs` aprova a consulta sozinho e a manda com
`set transaction read only`, então o próprio Postgres recusa gravar. Um comando `SELECT` por vez; o que não passa por ali pede confirmação como antes.
- **A autorização é só para ler.** Gravação, migration e publicação seguem com o "sim" do dono. Nunca afrouxar o arquivo para deixar passar gravação. Guarda: `tests/consulta-banco.test.js`.
- Consulta com dado de pessoa: trazer só o necessário (contagem, de preferência), e nunca copiar nome, documento ou valor real para o repositório, que é público.

---

## Status do projeto
Stack atual: HTML/JS Vanilla + Supabase. Não migrar para Next.js.
Sistema já tem login, sidebar, layout e páginas funcionando.

## Stack confirmada
- Frontend: HTML5 + JS Vanilla (sem framework)
- Estilo: CSS puro com design system próprio
- Banco: Supabase + PostGIS
- Auth: Supabase Auth (sessionStorage; app Brigadas usa cliente isolado
  com sessão persistente em localStorage, protegida por PIN)
- Deploy: Vercel | Testes: Playwright

## Estrutura de pastas
- index.html → tela de login
- pages/ → dashboard, mapa, unidades (com a aba Documentos e o gestor da UC),
  relatorios (no menu: "CAR nas UCs"), usuarios, historico-acessos, trocar-senha
  - App Brigadas: brigada.html (app de campo), brigadas.html e
    admin-brigadas.html (gestão), relatorios-brigadas.html,
    instalar-brigadas.html (página pública de instalação/atualização)
  - Frota (Setor de Transporte): DUAS superfícies para o MESMO fluxo
    de solicitar/aprovar viagem — páginas web de mesa
    (frota-solicitar.html solicita, frota-viagens.html aprova/recusa)
    E o app unificado de campo/mobile frota-app.html (modos
    solicitante/motorista/gestor, PWA instalável via
    instalar-frota.html, sem shell Capacitor ainda). Gestão de frota:
    frota-veiculos.html, frota-manutencao.html, frota-tarefas.html.
    Abastecimento: motorista registra o evento físico no frota-app.html
    (modo motorista, offline-first); gestão valida e classifica em
    frota-abastecimentos.html (contrato/fonte — motorista nunca vê).
    Cadastro de fontes de recurso e contratos: frota-contratos.html.
    Checklist de inspeção (DVIR): o motorista confere itens no app
    antes do check-out (e no check-in, para os itens marcados); item
    reprovado vira comunicado de defeito no funil que já existia.
    Catálogo e histórico em frota-inspecoes.html.
    frota-administrar.html reúne Manutenção/Abastecimentos/Contratos/
    Veículos e Motoristas/Inspeções em abas (a única entrada no menu
    lateral) —
    cada aba é a página correspondente carregada num iframe com
    `?embed=1` (gerarLayout, js/layout.js, retorna só o conteúdo, sem
    duplicar sidebar/topbar); as 5 páginas continuam existindo e
    funcionando sozinhas, só não têm mais link direto na sidebar.
    O CSP padrão do site é `frame-ancestors 'none'` (vercel.json, anti-
    clickjacking) — essas 5 páginas têm um bloco de headers próprio no
    vercel.json com `frame-ancestors 'self'` + `X-Frame-Options:
    SAMEORIGIN`, senão o navegador bloqueia o iframe. Qualquer página
    nova que precise ser embutida (mesmo padrão) precisa do mesmo
    carve-out — nunca afrouxar o `frame-ancestors 'none'` global.
    Ver regra de duplicação obrigatória em "Regras de desenvolvimento".
- js/ → config.js, layout.js, mapa-cartografia.js, mapa-recorte.js
  (limite do Acre + ponto-em-UC), observability.js,
  queryLogger.js; brigada-offline.js (IndexedDB), brigada-sync.js,
  brigada-captura.js (câmera/GPS/marca d'água), brigada-fauna.js;
  frota-consumo.js, frota-passageiros.js, frota-viagens-status.js
  (status efetivo + blocos da lista de viagens);
  grafico-teclado.js (acesso por teclado a TODO gráfico SVG — ver
  "Regra do sistema — gráficos acessíveis por teclado");
  etiqueta-termica.js (motor de desenho/PDF compartilhado por
  agua-etiqueta.js e biomonitor-etiqueta.js — ver "Regra do sistema —
  etiqueta do frasco de amostra" e "— etiqueta de ninho, berçário e
  lote")
- css/ → sidebar.css, brigada.css (app de campo)
- .claude/skills/ → 7 skills de UI/UX vindas de
  nextlevelbuilder/ui-ux-pro-max-skill (MIT), versionadas no repo em
  vez de instaladas como plugin para valerem também nas sessões web,
  cujo container é efêmero. Procedência, correções de caminho feitas na
  importação e limitações conferidas em `.claude/skills/README.md` —
  ler antes de atualizar, as correções voltam a quebrar a cada
  atualização do upstream.
- data/ → uc_acre.geojson, uc_zonas_acre.geojson, uc_detalhes.json,
  municipios_acre.geojson, ti_acre.geojson
- pwa/ → sw.js (service worker; subir CACHE a cada mudança web),
  manifest.json, icons/mascote.png, icons/mascote-copa.png, mascote-video.mp4
- supabase/migrations/ → 001…060 (ver "Banco")
- api/ → health.js, metrics.js
- app/ → shell nativo Capacitor do Brigadas (APK Android gerado pelo
  workflow brigadas-apk.yml a partir dos mesmos arquivos web;
  build via app/scripts/build-www.mjs — ver docs/app-brigadas.md;
  alterações sempre nos arquivos web)
- app-biomonitor/ → shell nativo Capacitor do Biomonitor (APK Android
  gerado pelo workflow biomonitor-apk.yml a partir de pages/biomonitor.html
  + js/biomonitor-*.js; appId br.gov.ac.sema.siguc.biomonitor — convive com
  o Brigadas; build via app-biomonitor/scripts/build-www.mjs —
  ver docs/app-biomonitor.md; alterações sempre nos arquivos web)
- app-frota/ → shell nativo Capacitor do Frota (APK Android gerado pelo
  workflow frota-apk.yml a partir de pages/frota-app.html; appId
  br.gov.ac.sema.siguc.frota — convive com Brigadas e Biomonitor; build via
  app-frota/scripts/build-www.mjs — ver docs/app-frota.md; alterações
  sempre nos arquivos web)
- app-agua/ → shell nativo Capacitor da Qualidade da Água (APK Android,
  ver docs/app-agua.md — a partir de pages/agua-app.html +
  js/agua-offline.js + js/agua-sync.js; appId br.gov.ac.sema.siguc.agua
  — convive com Brigadas/Biomonitor/Frota; build via
  app-agua/scripts/build-www.mjs; alterações sempre nos arquivos web)

## Nome do sistema: Sigabio (27/12/2026)
O nome visível é **Sigabio** ("Gestão Ambiental e Biodiversidade do Acre"). SIGUC continua só em nome interno, comentário e endereço.
- **Decisão do dono: mudam só o nome e as logos.** Nunca levar a paleta ou o estilo da marca para menu, botão, letra ou fundo de tela: ele viu e recusou.
- Logo do sistema = o mapa do Acre com o nome (`pwa/marca/mapa-nome.svg`); a frase "Gestão Ambiental e Biodiversidade do Acre" embaixo sai de `descricao*.svg`. O quadrado (taco) é só ícone de aplicativo.
- Texto novo já nasce "Sigabio"; `tests/marca.test.js` reprova o nome antigo visível. Logo se troca em `docs/marca/sigabio` e com `scripts/marca/copiar-arquivos.mjs`.
- O que falta no banco: `docs/marca/troca.md`.

## Design system (nunca alterar variáveis sem alinhamento)
--floresta:#0A1A0F | --verde-c:#52B788 | --ouro:#C9A84C | --ouro-c:#F0CB6A
--t1:#F4EFE6 | Fontes: Fraunces (títulos) + DM Sans (UI)

### Regra do sistema — fonte dos números de KPI: nunca Fraunces
Pedido explícito do usuário: Fraunces (`--font-display`, a serifada de
título do design system) NUNCA deve aparecer nos NÚMEROS de card de
KPI (o valor grande — "365", "24 dias" etc.) — o usuário achou o
efeito "cara pura de IA" ao ver os KPIs de Qualidade da Água
(`js/agua-laudo-kpis.js`, cards `.adash-num` + centro da rosca de
"Situação da série"). Corrigido com DM Sans (`var(--font-sans)`) nos
dois lugares — `.adash-num` recebe `style` inline nesse arquivo, e
`_aguaRoscaHTML` (`js/agua-iqa-visual.js`) ganhou o parâmetro
`fonteCentro` para o texto central do donut, com Fraunces como padrão
só para preservar o uso ANTIGO (faixa do IQA, `aguaIqaFaixasRoscaHTML`
— não tocado por este pedido).
- **Escopo da regra**: só o VALOR do KPI (o número grande). Títulos de
  card, cabeçalhos de página e o resto do design system (Fraunces em
  `.pf-nome`, `.sidebar-brand-logo` etc.) continuam como estavam —
  isto não é uma revisão geral de tipografia, é a reação a um caso
  específico que o usuário viu e não gostou.
- Qualquer KPI NOVO (novo módulo, novo painel) que mostre um número
  grande em destaque segue esta regra desde o nascimento: nunca
  Fraunces no valor, DM Sans (`var(--font-sans)`) por padrão.

## Regra do sistema — migração para o visual do DIMA (em andamento, 19/12/2026)
Plano aprovado em `docs/visual/plano.md` (Partes 0–5; decisões: menu "Verde da marca" como padrão entre as
6 cores do DIMA, Fraunces só no nome "SIGUC", temas do Frota/Biomonitor aposentados na Onda C, escuro opcional).
- **Placar**: `docs/visual/inventario.md`, gerado por `node scripts/inventario-visual.js` (CSS e cores fixas dentro
  do HTML, emojis, JS inline e tema de módulo por tela). Rodar de novo a cada tela convertida e commitar junto.
- **Guarda**: `tests/visual-casca.test.js` abre as 52 telas de mesa (Supabase falso genérico em
  `tests/fixtures/supabase-falso.js`, super_admin, banco vazio; Leaflet/Chart.js da cópia em `tests/fixtures/vendor/`)
  em 1280 e 390 px e compara com `tests/visual/linha-base.json`: tela que abria e parou reprova; tela que passa a
  rolar MAIS para o lado reprova. Melhorou? `ATUALIZAR_BASE=1` e commitar a base nova. Fotos em
  `tests/visual/saida/` (fora do git) para comparar antes × depois. Leva ~3 min (servidor: `python3 -m http.server 5500`).
- Linha de base (19/12): 51 de 52 abrem; **Netflora abre sem menu** (`pages/netflora.html` chama `gerarLayout()` e
  descarta o resultado — bug antigo, corrigir na Onda B); 29 telas rolavam de lado no celular e Viagens da Frota
  (248 px) e Pesquisas (503 px) até no computador. Depois da Parte 2 (`min-width: 0` na área de conteúdo): 9 no celular,
  0 no computador. Efeito colateral visto e corrigido: faixa que antes empurrava a página pode passar a ESPREMER
  (etapas de Pesquisas sobrepostas) — item de faixa rolável leva `flex-shrink: 0`.
- Tela nova de mesa entra sozinha no inventário e no teste (qualquer página que chame `gerarLayout('…')`).
- **Parte 1 (19/12) — base de cores e tema, ainda sem tela usando**: `css/mesa.css` (tokens claro/escuro do DIMA,
  valendo SÓ sob `body.mesa`; redefine no escopo os nomes do `global.css`, então `.card/.btn/.form-control`, tabelas,
  selos, avisos e `.modal` seguem o tema; `--pri-*` lê `--acao-*` com o verde da marca de reserva; `--font-display`
  = DM Sans dentro da mesa) e `js/tema.js` (`SigucTema`, `localStorage siguc_tema`, padrão claro). **`js/tema.js` vai
  no `<head>` sem `defer`** — aplica o tema ao ser lido, sem piscar. Escopo dos tokens: `.main-content`, `.modal-overlay`,
  `.perfil-overlay`, `.loading-overlay`, `.mesa-escolha` e `.mesa-ov` — **janela nova anexada ao `<body>` leva
  `.mesa-ov`**, senão fica sem cor. O menu lateral fica fora (cores próprias, Parte 2). Aviso (`.alert`) na mesa =
  texto colorido em cartão neutro, sem caixa tingida. ⚠️ Token nunca aponta para si mesmo (`--erro-bg: var(--erro-bg)`
  anula a cor; veio assim do DIMA e apagava o fundo do selo de erro). `--txt-3` do SIGUC é `#77867D` (o do DIMA dá
  2,94:1 no branco). Guarda: `tests/mesa-tema.test.js` (11, harness `tests/fixtures/mesa-harness.html`): contraste
  AA medido no navegador nos dois temas, nada muda fora de `body.mesa`, menu fora do escopo, seletor e outras abas,
  pergunta da 1ª visita (`SigucTema.perguntar`, só em `body.mesa`).
- **Parte 2 (19/12) — menu de vidro e topo, vale nas 52 telas**: estilos do menu **em `css/global.css`** (carrega antes
  de pintar; `css/sidebar.css` ficou só com a barra de progresso e a entrada da página). 6 cores
  (`SIGUC_MENU_CORES` em `js/layout.js`, `localStorage siguc_menu_cor`; **padrão = Verde da marca, sem atributo**;
  as outras em `html[data-menu-cor]`), cada uma com o par claro/escuro de `--acao-*` (cor de destaque que `css/mesa.css`
  lê). Item ativo = aba na cor do fundo da página (`--sb-aba`; `body.mesa` = `#F3F5F3`/`#0B120E`), curvas por
  pseudo-elemento — só o corpo ABERTO do grupo que tem o ativo deixa de cortar (`:has`). Trilho de 72 px
  (`alternarMenuTrilho`, `siguc_menu_trilho`, só ≥ 769 px): rótulos somem e ficam no `title`; **o acordeão continua** —
  o cabeçalho do grupo vira só a seta, com o nome em `title`/`aria-label`. Cor e trilho são aplicados por `layout.js`
  no `<head>`, antes do 1º desenho (`html.sb-sem-anim` até o menu entrar). **Prévia do menu**: ao sair da tela o menu é
  guardado (`sessionStorage siguc_menu_previa`, com o id da pessoa lido da sessão do supabase-js em sessionStorage) e
  desenhado já no 1º quadro da tela seguinte; troca de tela com View Transitions (`@view-transition`, nomes
  `siguc-menu`/`siguc-aba`) — com ela o link segue direto, sem o esmaecimento de 160 ms. `_SIGUC_SEM_MENU` desliga
  prévia e animação no `?embed=1`.
  **Bloco do nome saiu do menu**: a conta é a foto no topo (`#sidebar-avatar.tb-avatar`, ids mantidos porque
  `js/perfil.js` pinta foto e nome por eles) com menu (`#tb-menu`: Meu perfil, cor do menu, recolher, Sair; Esc fecha e
  devolve o foco, setas andam, clique fora fecha). Lado direito do topo = `.topbar-dir` (Ajuda, seletor de tema SÓ em
  `body.mesa` com `SigucTema`, conta). `.main-content` ganhou `min-width: 0` (sem ele a página inteira rola de lado).
  "SIGUC" em Fraunces é o único texto da mesa nessa fonte. Guarda: `tests/menu-vidro.test.js` (10) +
  `tests/perfil-modal.test.js` (abre o perfil pelo menu da conta).
- **Parte 3 (19/12) — componentes comuns**: **`js/janelas.js`**, carregado pelo `layout.js` em toda tela de mesa (não no
  `frota-app.html`). (1) **Pilha de janelas, só em `body.mesa`**: vigia `.modal-overlay`/`.mesa-ov` (classe `aberto`,
  `style.display` ou `hidden`), leva o foco para dentro, põe `role=dialog`/`aria-modal`, Esc fecha SÓ a de cima clicando o
  botão de fechar da própria janela (`[data-fechar]`, `.modal-close`, `.btn-close`…; sem botão, tira `aberto`), Tab preso, foco
  volta a quem abriu. Esc em CAPTURA na `window` com `stopImmediatePropagation` quando fecha algo — o Esc da tela/mapa não roda
  junto. Fora de `body.mesa` não age (8 telas antigas têm Esc próprio: ligar fecharia duas janelas por tecla). Janela que não
  pode fechar no Esc: `data-esc="nao"`; janela que cuida de si: `data-pilha="propria"`. (2) **`sigucConfirmar({titulo, texto,
  ok, cancelar, perigo})` → Promise<boolean>** e **`sigucAviso({titulo, texto})`** em QUALQUER tela, no lugar de `confirm()`/
  `alert()` (61 e 8 usos em 19/12; trocados tela a tela na Parte 4): texto sempre escapado (parágrafos por linha em branco),
  perigo = botão vermelho e foco em Cancelar, Esc/clique fora = cancelar, z 1200 (acima das janelas, abaixo da LGPD).
  (3) Em `css/mesa.css`: número do topo sem a faixa colorida no alto (cor só no número), chips de filtro `.mesa-chip`
  (`.on`/`aria-pressed`), `.mesa-sec` (cabeçalho de seção), `.mesa-nota`, abas `.mesa-aba` (Parte 1). Guarda:
  `tests/janelas.test.js` (10; contrafactual conferido — sem o `stopImmediatePropagation` e sem a trava de `body.mesa` reprova).
- **Parte 4, Onda A — receita de conversão de uma tela** (1º lote 19/12: Usuários, Histórico de acessos, Saúde do sistema):
  no `<head>` `<meta name="theme-color" content="#F3F5F3">`, `css/mesa.css`, `css/<tela>.css` (prefixo próprio, só tokens) e
  `js/tema.js` sem `defer`; `<body class="mesa">`; o `<style>` da página e todo `style=""` viram classes; números do topo =
  `.kpi-card` (`neutro` = número na cor do texto, `ouro`/`erro` só quando o número pede atenção); filtros = `.mesa-chip` com
  `aria-pressed`; ícones por `bico()`; espera por `skeleton*HTML()`; `confirm()` → `sigucConfirmar` (perigo explica o que
  acontece). Achado junto em Usuários: o `onclick` levava o OBJETO inteiro em JSON (`editarUsuario({...})`) e quebrava com
  apóstrofo no nome — ação de linha recebe o id e busca na lista carregada. Conferir em claro/escuro e 390 px, rodar a guarda.
  2º lote (19/12): Meus dados e Configurações. Achados: (1) `pages/meus-dados.html` nunca chamava `lgpdInjetarCss()` — a lista
  saía sem formatação para quem já tinha dado ciência (o CSS só vinha pelo gate); o tema da mesa sobrepõe o de `js/lgpd.js` por
  especificidade (`body.mesa .main-content .lgpd-md-*`), sem mexer no que os apps de campo veem. (2) Configurações: a barra
  Salvar ficava NO MEIO das abas (antes de Armazenamento) e aparecia em todas; agora no fim do cartão e escondida em Logos (grava
  ao enviar), Hierarquia e Armazenamento. A aba Hierarquia nunca funcionou (arrastar e "Ativo" sem código, e `salvarCfg` não
  grava a ordem): virou consulta, dita na tela. Cores do Armazenamento = classes `arm-c1…c7` com par claro/escuro (nunca hex no
  JS); janelas da LGPD passaram de `.lgpd-gate-ov` para `.modal-overlay` (pilha da mesa); remover logo pede confirmação.
  3º lote (20/12): Diagnóstico Socioeconômico e Recursos Hídricos (Bacias, Plataformas de Coleta, Boletim). **Tela com pilha de
  janelas própria** (Esc e confirmação próprios, como a gaveta do Mapa da Água) marca as janelas com `data-pilha="propria"`
  — senão `js/janelas.js` e a tela agiriam juntas no mesmo Esc. **Ilha clara** (`css/mesa.css`): `.mesa-claro` e todo
  `.leaflet-container` recebem de novo os tokens claros no tema escuro (mapa e papel não escurecem; Onda D usa no Mapa das UCs).
  `css/agua-painel.css` é COMPARTILHADO com o painel público: ajuste de tema dele vai escopado em `body.mesa` (ex.: `css/rh.css`),
  nunca no arquivo. Hidrograma (`js/rh-hidro.js`, também usado no Mapa das UCs): classes `rhh-*` vencem os atributos de cor do SVG
  só no escuro da mesa; fora dela valem os atributos. Achado: Boletim e Plataformas chamavam `toast(…, 'erro'|'sucesso')`, que o
  `toast` não conhece — erro saía azul como informação; trocado para `error`/`success`.
  4º lote (20/12, fecha a Onda A): as 6 telas da Água (Pontos — com Etiquetas e Capacitação, que são abas dela —, Laudos,
  Conferência, Mapa, Relatórios) e Qualidade do Ar. CSS novos: **`css/agua-painel-mesa.css`** (ajustes do painel `adash-*` só
  em `body.mesa`; usado por Relatórios, Bacias, Plataformas, Boletim e Ar — o painel público não o carrega), **`css/agua-mesa.css`**
  (prefixo `aq-`, comum a Pontos, Laudos e Conferência), `css/agua-mapa.css`, `css/ar-qualidade.css`. **Título do painel em DM
  Sans na mesa** (era Source Serif 4; o link do Google Fonts saiu das 5 telas de mesa e ficou só no `agua-publico.html`, que
  segue serifado). Abas de Pontos viraram `.mesa-aba` com `aria-selected`. Avisos da leitura do laudo (identidade divergente,
  não confirmada, confere) = cartão neutro com texto colorido (`.aq-estado`); recorte do papel fica branco nos dois temas.
  `confirm()` de Laudos e Conferência → `sigucConfirmar`. Situação do sensor do Ar por classe (`.arq-s-*`), não pela cor do
  marcador do mapa (o vermelho do mapa perde contraste no escuro). Gaveta do Mapa da Água = `mesa-ov` + `data-pilha="propria"`.
  **Onda B, 1º lote (20/12)**: Visão Geral (`css/dashboard.css`), Equipe, Monitoramento e Ocorrências (CSS comum
  `css/gestao-listas.css`, prefixo `gst-`) e Netflora (`css/netflora.css`). Número do topo nasce `neutro` e só ganha
  `ouro`/`erro` quando o valor pede atenção (Ocorrências críticas/abertas). **Netflora abria sem menu**: chamava
  `gerarLayout()` e jogava o resultado fora (e não mandava para o login sem sessão) — agora monta o layout como as outras
  telas. A página redefinia `.kpi-card` e `.modal-overlay` no próprio `<style>`, por cima do sistema: saiu; a janela "Novo
  inventário" usa `.modal`/`.form-control` do sistema, a gaveta de detalhe é `mesa-ov` com botão `data-fechar` (Esc fecha
  pela pilha), cartão sem faixa lateral colorida, `toast('erro'/'sucesso')` → `error`/`success`.
  **2º lote (20/12)**: Unidades, Documentos (as duas com a mesma árvore de documentos: ícones por `bico()` em
  `TIPO_ICONE`, logo da UC que falha vira folha por `undLogoFalhou`), Brigadas, Painel do Gestor e Dashboard Executivo.
  Telas pesadas: o `<style>` foi para `css/<tela>.css` e as cores fixas — também dentro de `style=""` — viraram tokens por
  um mapa de cores; `style=""` restante fica com token (o tema funciona), convertido em classe quando repetido. Texto
  branco sobre fundo colorido continua `#fff` (`--branco` escurece no tema escuro). Cores de DADOS de gráfico (Executivo)
  ficam fixas. **Painel do Gestor**: a situação do prazo (SLA) era só a faixa colorida na borda do cartão — agora é
  texto ("· vencido", "· menos de 6 h") colorido no próprio prazo; janelas `.modal-bg` ganharam `mesa-ov` + `data-fechar`.
  ⚠️ A guarda `tests/ui-estados.test.js` lê o HTML procurando `table-wrap|table-scroll|overflow-x`: contêiner de rolagem
  de tabela usa a classe do sistema `table-wrap`, nunca uma classe própria só no CSS (Ar, Bacias e Plataformas reprovaram).
  **3º lote (20/12)**: Painel de Fogo e Desmatamento, Estrutura Organizacional e Relatórios (com CAR na UC e Solicitações ao
  IMAC). **Gráfico SVG gerado em JS não muda de arquivo**: no Painel de Fogo só os NEUTROS viraram token (as cores de dado
  validadas ficam fixas) e o escuro acerta os neutros do SVG por seletor de atributo em `css/painel-fogo-desmatamento.css`
  (`svg [fill="#6B7280"]` → `--txt-3`, `[stroke="#E5E7EB"]` → `--lin`…) — `js/painel-fogo-desmatamento.js` intocado.
  Estrutura Organizacional: `var(--verde-c)` (variável que não existe — aba ativa invisível) virou `--pri-600`; os 4
  `confirm()` → `sigucConfirmar`; painel de ajuda = `mesa-ov` + `data-pilha="propria"`. Relatórios: enquadramento do CAR
  (`.caruc-enq`) e avisos = cartão neutro com o rótulo colorido; pino do mapa do CAR segue laranja fixo (igual ao desenho de
  `js/car-uc-mapa.js`). ⚠️ **Teste de tela `body.mesa` define o tema antes de abrir** (`addInitScript` gravando
  `siguc_tema`): sem tema escolhido, a pergunta Claro/Escuro (`#mesa-escolha`) aparece 500 ms depois do layout e intercepta
  os cliques — foi a causa das falhas dos testes do CAR e do teste intermitente de Ajuda da Água. Tela convertida = conferir
  os testes dela. `tests/menu-vidro.test.js` usa `relatorios-brigadas` como "tela ainda não convertida" (Onda D; sai quando as 52 virarem mesa).
  **4º lote (20/12, fecha a Onda B)**: Alertas Ambientais (`css/alertas-ambientais.css`, prefixo `ale-`) e Gestão de Pesquisa
  (`css/pesquisas.css`). Alertas: marcador e janela do mapa ficam com as cores de dado fixas (`COR_SEV`/`COR_TIPO`, ilha
  clara) e ícone por `bico()`; na lista e no painel de análise a severidade é TEXTO colorido (`.ale-sev-*`), sem faixa
  lateral; caixas tingidas da análise (PRODES, focos, enquadramento legal) = `.ale-box` neutra com rótulo colorido; no
  celular o mapa fica em cima e a página rola. Pesquisas: as ~14 janelas criadas pelo JS (`.modal-bg`) levam `mesa-ov` e
  botão `data-fechar` (Esc fecha só a de cima, inclusive a da senha sobre a do despacho); selos de etapa por família de cor
  do tema; tabela dentro de `.table-wrap`; faixa de etapas em `<button>`; `prompt()` da regularização virou janela;
  `toast('erro'|'sucesso'|'aviso')` → `error|success|warning`.
  ⚠️ **Gaveta/painel lateral = `.mesa-ov.mesa-gaveta`** (20/12): `.mesa-ov` sozinho recebe o véu translúcido das janelas
  (`css/mesa.css`) — o detalhe do Netflora, a ajuda da Estrutura Organizacional e a gaveta do Mapa da Água estavam com
  fundo transparente. E a pilha (`js/janelas.js`) só conta gaveta como aberta pela CLASSE (`aberto`/`aberta`): gaveta
  fechada fica no DOM, visível e só deslocada, e entrava na pilha ao carregar, prendendo o Tab nela. Gaveta fechada leva
  também `visibility:hidden` (com atraso igual ao da animação). Guardas: `tests/mesa-tema.test.js` (fundo + toda gaveta de
  `pages/` com a classe) e `tests/janelas.test.js` (gaveta fechada fora da pilha), as duas com contrafactual conferido.
  **Onda C (20/12) — Frota, Biomonitor e Brigadas de mesa; temas de módulo aposentados**: as 11 telas de mesa do Frota, 5 do
  Biomonitor e `admin-brigadas` em `body.mesa` (faltam só as 5 da Onda D). `frota-wise-theme.css` foi apagado (26/12; o app de
  campo usa `css/frota-app.css`); **`biomonitor-mesa-theme.css` só em `relatorios-biomonitor` e `analise-cientifica-biomonitor`**
  (Onda D) — nunca voltar a ligá-los numa tela de mesa. CSS comuns: **`css/frota-mesa.css`** (prefixo `frm-`) e
  **`css/bio-mesa.css`** (prefixo `bim-`); próprios: `frota-administrar`, `frota-dashboard`, `frota-viagens`, `frota-veiculos`,
  `biomonitor-bercarios`, `biomonitor-validacao`, `admin-brigadas`. Os selos **`.fw-badge-*` continuam** (vêm de
  `js/frota-viagens-status.js`, compartilhado com o app): sob `body.mesa` o `frota-mesa.css` os pinta com par claro/escuro, sem
  `.fw-theme`; `.fw-kpi-*` viraram `.kpi-card neutro`. **Número do topo que pede atenção** (atrasados, sem login, manutenção
  vencida, alerta aberto, ocupação alta) troca `neutro` por `erro`/`ouro` só quando > 0 — ⚠️ é preciso **tirar** o `neutro`
  junto (`.kpi-card.neutro` vem depois de `.erro` no `mesa.css` e vence com a mesma especificidade). **Abas embutidas**
  (`frota-administrar.html`, iframe `?embed=1`): as páginas de dentro também são `body.mesa` e seguem o tema da de fora pelo
  evento `storage`; a pergunta Claro/Escuro não abre dentro do iframe (`_SIGUC_SEM_MENU` em `js/layout.js`). **Gráfico Chart.js
  na mesa** (Painel de Frota): texto/linhas/separador lidos dos tokens (`--txt-2`, `--lin`, `--sup`) no `initChart` e redesenho
  em `SigucTema.aoMudar`; as cores de DADO ficam as validadas. `prompt()` virou janela própria (descartar comunicado em
  Manutenção, nova equipe em Brigadas) e os `confirm()` das 17 telas viraram `sigucConfirmar`. Validação de Ninhos perdeu o
  "vidro líquido" (superfície translúcida que não acompanhava o escuro). `scripts/visual/foto.js` serve também o Chart.js local.
  **Onda D (20/12) — as 5 telas pesadas; fecha a Parte 4: as 52 telas de mesa em `body.mesa`.** O tema do Biomonitor de mesa
  (`css/biomonitor-mesa-theme.css`) foi APAGADO. **Gráficos Chart.js dos relatórios** (Biomonitor, Brigadas): cores de texto,
  grade, legenda e contorno lidas dos tokens (`relCoresGrafico`/`brCoresGrafico`), redesenho em `SigucTema.aoMudar`; o PDF do
  Painel do Biomonitor e a impressão (`beforeprint`/`afterprint`) redesenham em cores claras (papel) e voltam — nunca capturar
  gráfico do tema escuro para PDF. `js/chart-rosca-rotulos.js` ganhou `corCentroSub`. **Relatório Científico** = papel
  (`.mesa-claro`, claro nos dois temas). **Tela cheia do mapa do Relatório do Biomonitor**: o `.mapa-outer` levado ao `<body>`
  ganha `.mesa-ov` só pelos tokens (`data-pilha="propria"`; véu anulado no CSS). **Relatórios das Brigadas**: Álbum de Fauna e
  janelas no tema; bug antigo — a janela de validação vinha depois do `<script>` e Cancelar/Salvar ficavam sem ação (agora
  ligados em `DOMContentLoaded`). **Validação de Campo**: as variáveis inexistentes com cor de reserva (`--card-bg`, `--border`,
  `--text-muted`, `--floresta`…) viraram tokens; emojis → ícones. **Mapa das UCs (decisão desta entrega)**: casca, cabeçalho e
  botões no tema; a ferramenta do mapa (`.mapa-container`: faixa de camadas, painel lateral e o mapa) é **ilha clara**
  (`.mesa-claro`) e os painéis do `<body>` (CAR, PRODES, projeto, resumo) seguem claros por estarem fora do `.main-content`.
  Pendente no Mapa: ~280 linhas com emoji (cabeçalhos de painel, abas do CAR, opções) e as cores fixas da ferramenta — trocar
  aos poucos, com os 17 testes do mapa (`tests/mapa-*.test.js`). `tests/menu-vidro.test.js` deixou de ter "tela não convertida".
  ⚠️ **Teste do mapa**: chamada que devolve o mapa vai com chaves (`evaluate(() => { mapaL.closePopup() })`) — sem elas o Playwright
  copia o mapa inteiro para fora e cai com "Execution context was destroyed", que parece navegação. Depois de fechar um balão, esperar
  `toHaveCount(0)` antes do próximo clique (saindo, ele ainda recebe o clique).

## Regra do sistema — estados de interface (foco, espera, desabilitado)
Auditoria de UI feita com a skill `ui-ux-pro-max` (ver
`.claude/skills/README.md`) contra `css/global.css` e as 45 páginas de
mesa. Quatro entregas, todas com número MEDIDO no repositório — nenhuma
estimada. O que virou regra permanente:

- **Foco por teclado é por ELEMENTO, não por lista de classes.**
  `css/global.css` tem um fallback `a/button/summary/[tabindex]/input/
  select/textarea:focus-visible` — controle novo nasce com anel visível
  sem ninguém precisar lembrar. As regras específicas (`.btn`,
  `.form-control`) têm especificidade maior e vencem.
  Na sidebar o anel é `--ouro-claro`: o verde some no fundo
  `--floresta`. **Sempre `:focus-visible`, nunca `:focus`** — clique de
  mouse não pode pintar anel. Motivo de existir: havia 43 regras
  `:hover` contra 3 de `:focus-visible`.
- **Alvo de toque mínimo de 24×24px** (WCAG 2.2 AA) em qualquer
  controle novo. `.btn-xs` media 23,4px em 94 usos e virou 25,4px.
  Conferir com `getBoundingClientRect` no navegador, não no papel.
- **Espera SEMPRE tem retorno visual, e nunca muda o layout.**
  - Botão: `btnEspera(btn)` (js/config.js) → devolve a função que
    restaura. Trava a LARGURA antes de esvaziar o rótulo, senão o botão
    encolhe para o tamanho do giro e a barra de ações pula. **Nunca
    voltar ao padrão `btn.textContent = 'Salvando...'`** — além do
    pulo, ele obriga a repetir o rótulo original no `finally`, que é
    onde desalinhava quando alguém mudava o texto no HTML.
  - Lista/tabela: `skeletonTabelaHTML(colunas, linhas)` /
    `skeletonBlocoHTML(linhas)`. **Nunca `<td>Carregando...</td>`**: o
    texto ocupa uma linha e o dado ocupa N, então a página salta quando
    a consulta volta (CLS). O esqueleto já nasce com a altura final.
  - `prefers-reduced-motion` desliga o brilho e o giro, mantendo a
    reserva de espaço — que é a função principal.
- **`:disabled` tem estilo próprio** em `css/global.css` (vem DEPOIS
  das variantes, para vencer `.btn-primary`/`.btn-danger` sem
  `!important`). Antes não havia uma regra sequer, contra 363 usos do
  atributo: o botão ficava inerte mas sólido e com cor de marca.
- **Toda tabela vive dentro de `.table-wrap`** (ou `.table-scroll`),
  que já existiam. Sem contêiner, no celular a tabela empurra o corpo e
  o usuário rola a tela INTEIRA de lado. Guarda automatizada cobre isso
  em página nova.
- **Escalas `--txt-xs..--txt-2xl` e `--e-1..--e-6`** existem e estão
  VAZIAS de propósito — nenhuma regra as usa ainda. São para adoção
  tela a tela conforme cada uma for tocada; trocar de uma vez os 16
  tamanhos de fonte e os 12 valores de espaçamento em uso mexeria nas
  45 páginas sem teste visual que segurasse a regressão. Regra nova
  que precise de tamanho ou espaço: usar a variável, não um número.
- **Severidade `critica` é o único badge SÓLIDO do sistema**
  (`.badge-critica`). `BADGE_SEVERIDADE` mapeava `critica` e `alta`
  para a mesma classe, apagando na tela uma distinção que o enum
  `severidade_ocorrencia` guarda. Distingue por PREENCHIMENTO, nunca
  por matiz nova — segue legível em daltonismo e em impressão P&B.
- Guardas: `tests/ui-estados.test.js` + `tests/fixtures/estilos-harness.html`
  (que linka `css/global.css` como as páginas reais fazem).
  ⚠️ **Medir estado visual no navegador, nunca lendo o CSS** — e não no
  `sidebar-harness.html`, que não carrega folha de estilo nenhuma e
  devolve a métrica de um elemento sem estilo (erro real cometido
  aqui: 21px para um `.btn-xs`). ⚠️ **`.btn` tem `transition: all .15s`**:
  ler `getComputedStyle().color` logo após `add('carregando')` pega
  `rgba(...,0.65)` no meio da animação — esperar a transição fechar.

## Regra do sistema — baralho de PIN (os 4 apps de campo)
O display de PIN dos 4 apps de campo é `js/pin-baralho.js` +
`css/pin-baralho.css`. Cada dígito cai numa CARTA; quando o PIN
fecha, as cartas deslizam para o centro em cascata de 40 ms e viram
um MONTE que pulsa enquanto o app confere; aprovado, o monte fica
verde com o visto; recusado, o baralho se abre de volta nas quatro
casas e treme. Efeito trazido pelo usuário em vídeo (componente de
OTP), adaptado — ver as três divergências deliberadas abaixo.

- **Fonte única.** Antes eram 4 cópias do mesmo `.pin-dot`
  (`css/agua-app.css`, `css/brigada.css`, `css/biomonitor.css` e um
  `<style>` inline no `frota-app.html`) — mesma lição de
  `js/frota-consumo.js`. Nenhuma página remonta a animação: entra só
  com a cor (`--pin-cor`, no CSS do próprio app) e com o que
  "conferir o PIN" significa ali.
- **O dígito ACONTECE: um filete de luz dá uma volta na borda** da
  carta (~0,7 s, sentido horário) a cada tecla. A 1ª versão só trocava
  a cor da borda — no aparelho ao sol a troca passa despercebida, e foi
  isso que o usuário viu faltando ao comparar com o vídeo. Feito com
  `@property --pin-ang` animando o ângulo de um `conic-gradient` num
  `::before` mascarado (`mask-composite: exclude` + o par
  `-webkit-mask-composite: xor`, que o WebKit ainda exige), de modo que
  sobra só a moldura e a luz acompanha os cantos arredondados. Sem
  suporte a `@property` o filete não gira, só acende e apaga — nunca
  fica um arco parado num canto.
  ⚠️ Redisparar exige `classList.remove` + **reflow forçado**
  (`void el.offsetWidth`) + `add`: sem ler o layout entre os dois, o
  navegador agrupa as mudanças e a animação não recomeça (apagar e
  repetir o mesmo dígito não acendia nada).
- **A casa DA VEZ tem halo constante**, além da borda tingida — é o que
  diz "o toque cai aqui" de relance, sem contar casas preenchidas. Não
  confundir com o filete, que é de uma passada só.
- **A espera é o PRÓPRIO PIN.** O monte se forma por `transform`
  dentro da mesma caixa — nenhum spinner novo entra na tela e nenhuma
  altura muda (a regra de `btnEspera`/`skeleton*HTML` do sistema vale
  igual aqui). Razão de existir: a bolinha acendia e pronto, sem
  dizer que o 4º dígito fechou o PIN nem que o app estava conferindo
  — com sol na tela e luva no dedo, o brigadista digitava de novo.
- **O dígito não fica na tela.** Aparece por 520 ms e vira ponto: o
  vídeo é código de SMS, PIN é credencial. Divergência deliberada.
- **Nada bloqueia o trabalho de campo.** Falha de rede/IndexedDB
  segue o caminho de erro de sempre; sem o arquivo carregado
  `pinBaralhoMontar` não existe, as bolinhas do HTML continuam
  valendo e cada app funciona como antes (todo chamador guarda com
  `typeof pinBaralho... === 'function'`).
- **A navegação vem DEPOIS da animação de aprovado** — se a tela
  trocar dentro do callback de conferência, o visto verde só aparece
  numa tela que já saiu do ar. No Biomonitor isso virou
  `opts.aoAprovar` de `bioIniciarKeypad`; nos outros três é o
  `await pinBaralhoResultado(...)` antes do `entrarHome()`.
- **O monte não se forma na 1ª fase do setup de PIN** (a que só
  guarda o primeiro dígito para confirmar depois): monte significa
  "estou conferindo", e ali não há o que conferir.
- ⚠️ **A cor de cada app entra como FALLBACK do `var()`, nunca como
  declaração do módulo.** `--pin-cor` declarado em
  `.pin-baralho.pin-baralho` (0,2,0) vence o `.pin-display` do app
  (0,1,0) e pinta os quatro de azul — foi a 1ª versão, pega no teste.
- ⚠️ **`.pin-baralho.pin-baralho` com a classe REPETIDA de
  propósito**: o container é o mesmo elemento que já tem
  `display:flex; gap:14px` do app, e no Frota esse CSS é `<style>`
  inline (sempre depois de qualquer `<link>`). Sem a especificidade
  extra, quem vence depende da ordem de carregamento.
- ⚠️ **Dois bugs reais achados pelo teste, não por leitura**: (1) o
  timer que mascara o dígito chegava DEPOIS do visto e trocava o selo
  verde por um ponto — `fechar()` cancela os timers pendentes; (2) o
  ponto da máscara era `<span>` sem `display:block`, então
  largura/altura não se aplicavam e ele nunca aparecia (caixa 0×0).
- Guarda: `tests/pin-baralho.test.js` (13) +
  `tests/fixtures/pin-baralho-harness.html`, com cor propositalmente
  diferente do padrão para pegar a regressão de especificidade. O teste
  do filete compara BYTES de um recorte 1×1 no meio da aresta superior
  (mesma técnica de `tests/mapa-telacheia.test.js`): prova que a luz
  PINTOU a borda, coisa que asserção de classe não prova.
- `pwa/sw.js`: os 4 shells ganharam os 2 arquivos — brigadas 268→269,
  biomonitor 39→40, frota 103→104, agua 24→25. As 4 listas
  `build-www.mjs` dos shells nativos atualizadas em paralelo.
  O filete + halo subiram de novo os 4: brigadas 269→270, biomonitor
  40→41, frota 104→105, agua 25→26 (só os 2 arquivos mudaram, ambos já
  no shell — nenhuma lista precisou mudar).

## Regra do sistema — gráficos acessíveis por teclado
`js/grafico-teclado.js` é a fonte única. Nenhuma tela reimplementa
navegação, realce ou tabela alternativa — mesma lição de
`js/frota-consumo.js` e `js/mapa-recorte.js`.

- **UMA parada de Tab por gráfico**, com as SETAS percorrendo os pontos
  (Home/End nas pontas). **Nunca um `tabindex` por ponto**: o gráfico
  de IQA tem ~35 campanhas, mas o hidrograma de uma estação chega a
  90+ medições, e 90 paradas de Tab dentro de um card inutilizariam o
  teclado na página inteira. É o padrão de cursor virtual da WAI.
- **O helper NÃO recebe uma segunda cópia dos valores** — lê os
  `<title>` que os geradores já colocam em cada forma, os mesmos que
  alimentam o tooltip nativo de mouse. Teclado, leitor de tela e tabela
  alternativa nunca divergem do que o mouse mostra. Gráfico novo que
  ponha `<title>` nos pontos ganha teclado de graça.
- `data-gt-ponto` marca a régua de navegação quando DUAS séries têm
  tooltip (caso do hidrograma: barra de chuva e ponto de nível). Sem o
  marcador, vale toda forma com `<title>`.
- API: `graficoTecladoEnvolver(svg, {rotulo, semTabela})` no gerador.
  O resto é delegação em `document` — não existe `Aplicar(root)` para
  lembrar de chamar, porque os gráficos são remontados a cada troca de
  filtro.
- Degrada em silêncio: sem o arquivo carregado, o gerador devolve
  exatamente o que devolvia antes. Nenhuma página quebra por falta dele.
- Carregar `<script src=".../js/grafico-teclado.js">` ANTES do gerador
  (`agua-iqa-visual.js`/`rh-hidro.js`) e, se o app de campo usar,
  entrar em `SHELLS.agua` (pwa/sw.js) e nas 3 listas de
  `app-agua/scripts/build-www.mjs`.
- Guarda: `tests/grafico-teclado.test.js`.

## Banco — migrations aplicadas
001_initial.sql: usuarios, unidades_conservacao (PostGIS), ocorrencias,
monitoramento_indicadores, monitoramento_registros, documentos,
equipe_servidores. RLS em todas. Trigger touch_atualizado_em().

002_auditoria_acessos.sql: auditoria_acessos, bloqueio após 5 tentativas,
funções verificar_bloqueio() e registrar_tentativa_acesso().

Brigadas/registros de campo (042–060). Principais:
- 042–044: brigadas, brigadistas (funcao, status, foto_url, usuario_id…)
- 045–046: registros_campo + registro_fauna + especies_fauna
- 047/053: VIEW vw_registros_validacao (usada nos relatórios)
- 049: auditoria/sessões do brigadista
- 050: is_chefe_brigada() SECURITY DEFINER (evita recursão de RLS)
- 058_equipes_brigada.sql: tabela equipes_brigada (A/B/C, lider_id),
  brigadistas.equipe_id, registros_campo.equipe_id + duracao_horas;
  trigger preenche registros_campo.equipe (texto) pelo equipe_id;
  seed A/B/C por brigada + trigger ao criar brigada; view atualizada
- 059_rpc_desempenho_brigada.sql: RPC app_desempenho_brigada(desde,ate)
  SECURITY DEFINER → agregados da brigada do chamador (totais, por
  equipe, por brigadista) sem expor linhas (usada na aba Dados do app)
- 060_origem_acionamento.sql: enum origem_acionamento
  (denuncia_193|informacao_populares|ronda_brigada|outro) +
  registros_campo.origem_acionamento; view atualizada

Mapa/alertas:
- 239_limite_acre_recorte.sql: limite_acre (singleton PostGIS),
  geo_ponto_no_acre(lat,lon) e trigger que descarta ponto fora do
  estado em focos_calor/alertas_ambientais. Geometria carregada por
  pg_net, em passo separado — ver "Regra do sistema — recorte pelo
  limite do Acre".

Frota — abastecimento (174–175):
- 174_frota_fontes_contratos.sql: frota_fontes_recurso (orçamentária/
  não orçamentária), frota_contratos_combustivel (1 contrato → 1
  fonte; valor_global só referência, sem controle de saldo na v1).
  Cadastro de mesa (frota-contratos.html), RLS pode_ver/pode_editar.
- 175_frota_abastecimentos.sql: frota_abastecimentos (evento físico
  do motorista + campos de validação da gestão), código
  ABAST-AAAA-NNNN (trigger, molde da 168); RPCs
  frota_registrar_abastecimento (motorista, idempotente por
  uuid_cliente, molde da 173 — nunca aceita contrato/status do
  cliente), frota_validar_abastecimento (gestão, exige contrato_id),
  frota_rejeitar_abastecimento (gestão); view
  vw_frota_abastecimentos_detalhe (SECURITY INVOKER, padrão 165);
  bucket frota-abastecimentos (fotos de cupom/hodômetro).
- 176_frota_localizacao_gps.sql: geometry(Point,4326) + GIST em
  frota_viagens (localizacao_saida/localizacao_chegada) e
  frota_abastecimentos (localizacao); parâmetros p_lat/p_lng
  (DEFAULT NULL) em frota_checkout_viagem, frota_checkin_viagem,
  frota_abrir_viagem_direta e frota_registrar_abastecimento; views
  expõem lat/lng extraídos (ST_Y/ST_X, padrão 047/053). Ver regra do
  sistema abaixo.
- 177_frota_config_gps.sql: tabela singleton frota_config_gps
  (captura_viagens/captura_abastecimento, RLS SELECT autenticado /
  UPDATE pode_editar('frota')), trigger preenche atualizado_por/em.
  Liga/desliga a regra de captura de GPS por categoria — ver seção
  abaixo.
- 178_frota_fix_overload_gps.sql: corrige overload duplicado que a
  176 deixou no banco (CREATE OR REPLACE com lista de parâmetros
  diferente cria função nova em vez de substituir — mesmo cuidado que
  a 173 já tomava com DROP FUNCTION antes de recriar). Sem isso,
  chamadas às RPCs de viagem/abastecimento sem p_lat/p_lng dão "could
  not choose best candidate function". A 176 já foi corrigida no
  arquivo para não repetir o erro em bases novas.
- 179_frota_revoke_trigger_functions.sql: revoga EXECUTE de
  frota_gerar_codigo_abastecimento e
  frota_marcar_atualizador_config_gps (só devem rodar via trigger,
  nunca chamadas direto pelo cliente) — achado pelo advisor de
  segurança do Supabase, mesmo padrão da 165.
- 180_frota_abastecimento_trava_veiculo.sql: frota_registrar_abastecimento
  passa a rejeitar p_veiculo_id diferente do veículo da viagem
  em_andamento do motorista (quando existir) — trava de servidor,
  segunda camada da regra abaixo.
- 196–205 (endurecimento + Fases 1 a 6 do plano em
  docs/frota-analise-e-plano.md — ler o cabeçalho de cada uma):
  196/197 fecham a superfície anônima (zero função frota_* SECURITY
  DEFINER executável por anon); 198 torna check-out/check-in
  idempotentes por uuid_cliente (fim da pílula envenenada na fila
  offline); 199/200 tornam os buckets do Frota privados, com leitura
  por signed URL (js/fotos-privadas.js) e escrita restrita; 201 impede
  escalar motorista com viagem vencida sem check-in
  (vw_frota_viagens_vencidas); 202 expõe motorista_telefone na
  vw_frota_viagens_detalhe; 203/204 são o checklist de inspeção (DVIR)
  — a inspeção viaja DENTRO do check-out/check-in, nunca como chamada
  separada; 205 alerta vencimento de documento e CNH por pg_cron
  (frota_checar_vencimentos + vw_frota_vencimentos).
- 181_frota_fix_checkin_regressao.sql: corrige regressão que a 176
  introduziu em frota_checkin_viagem — ao recriar a função pra
  adicionar localizacao_chegada/p_lat/p_lng, usei o corpo original da
  155 em vez do já corrigido pela 169, perdendo o cast explícito
  ::status_veiculo_frota no CASE que define o status do veículo (erro
  "column status is of type status_veiculo_frota but expression is of
  type text", impedindo TODO check-in) e a chamada a
  frota_checar_manutencao_veiculo() ao final. Lição: ao recriar uma
  RPC pra adicionar parâmetro, sempre partir do CREATE OR REPLACE mais
  recente (não do original), e testar os dois ramos de qualquer CASE
  antes de aplicar em produção.

## Notificações no APK Android (Frota) — sem FCM
O Web Push (PushManager/VAPID, `pages/frota-app.html` + `pwa/sw.js` +
`api/push-send.js`, migrations 164/191/208) funciona em Safari/PWA e
navegadores, mas NUNCA entrega nada dentro do APK gerado pelo
Capacitor — a WebView não tem processo de push nativo por trás (exigiria
Firebase Cloud Messaging, app registrado, credenciais novas na Vercel;
não implementado). Sem isso, `estadoPush()` no APK sempre cai em
'indisponivel' e o Config mostrava "Notificações indisponíveis neste
dispositivo" mesmo com o usuário querendo ativar.
Solução adotada, sem infraestrutura nova: `js/frota-notif-local.js` +
plugin `@capacitor/local-notifications` (só existe dentro do APK —
`fmNotifNativaDisponivel()` guarda tudo; fora do APK essas funções são
no-op e o Web Push de sempre continua valendo).
- **Lembretes de viagem (2h/1h/30min antes)**: AGENDADOS no aparelho
  (AlarmManager) com a hora exata, sempre que `carregarViagensMotorista`/
  `carregarMinhasViagens` carregam a lista — entrega garantida mesmo com
  o app fechado, porque não depende de o processo estar vivo. Mesmas
  janelas do cron server-side (migration 208), IDs derivados por hash
  (viagem+janela+papel) para poder cancelar o que não se aplica mais.
  Reagenda sozinho depois de reboot do aparelho (o plugin já cuida
  disso — `LocalNotificationRestoreReceiver` no manifest dele).
- **Outros avisos** (aprovação/recusa de viagem etc., tabela
  `notificacoes`): notificados na hora durante o tick de sync de 45s que
  já existia (`instalarGatilhosSyncFrota`) — só chegam com o app
  aberto/recente, teto do que dá sem FCM.
- Config do app: `atualizarItemPushConfig` ramifica por
  `fmNotifNativaDisponivel()` — no APK usa `estadoNotifNativa`/
  `ativarNotifNativa` (permissão nativa de notificação do Android); fora
  dele, `estadoPush`/`ativarPushFrota` (Web Push) como sempre.
  `itemPushConfig(estado, acaoAtivar)` ganhou o 2º parâmetro pra isso.
- Se FCM for implementado no futuro (entrega instantânea com app morto),
  isso continua valendo por cima — os lembretes agendados localmente
  cobrem até cenário offline, que nem FCM cobre.
- `app-frota/scripts/build-www.mjs`: novo arquivo entra em `ARQUIVOS_JS`.
  `pwa/sw.js`: `SHELLS.frota` ganha o arquivo, frota v70 → v71.
- **Achado ao testar em produção**: `verificarAtualizacaoFrota()` (Config
  → Verificar atualização) só sabia checar o ciclo do service worker
  (comentário antigo dizia "PWA, sem shell Capacitor ainda" — desatualizado,
  o `app-frota/` já existe). Dentro do APK isso não faz nada (nunca há SW
  registrado — `if ('serviceWorker' in navigator && !window.Capacitor)`),
  então o botão só recarregava a página em silêncio, sem nunca oferecer o
  APK novo. Corrigido no mesmo padrão do Brigadas (`pages/brigada.html`,
  `verificarUpdateAndroid`): no APK, compara `window.FROTA_BUILD` (estampado
  pelo build nativo) com o Release mais novo `frota-v*` no GitHub e oferece
  o `.apk` para download; fora do APK, segue pelo SW como sempre. frota v71
  → v72.

## Regra do sistema — recorte pelo limite do Acre (mapa e alertas)
Alerta e foco de calor só existem no mapa se estiverem DENTRO do
Acre. Não é filtro opcional, não tem toggle: é recorte, sempre ligado.

Causa (medida, não suposta): FIRMS e o WFS do DETER só aceitam
consulta por BOUNDING BOX, e um retângulo em volta do Acre engloba
pedaços de AM, RO, Ucayali (Peru) e Pando (Bolívia). Antes da
correção, 113 de 362 focos FIRMS (31%) e 503 de 1.733 alertas DETER
(29%) gravados não eram do Acre — e apareciam desenhados no mapa. O
BDQueimadas, única fonte que já filtrava de verdade (`estado='ACRE'`),
estava 100% correto: o problema é o bbox, não a fonte.

Geometria em UM lugar só: `js/mapa-recorte.js` (mesma lição do
`js/frota-consumo.js` e do `js/fotos-privadas.js`). Antes,
`pages/mapa.html` e `pages/alertas-ambientais.html` tinham cada um sua
cópia de `_pipGeom` — e nenhuma testava o limite do estado. Nunca
reimplementar PIP numa página.
- API: `geoAcreCarregar()`, `geoNoAcre(lat,lng)`, `geoUCsPreparar(gj)`,
  `geoUCEm(lat,lng)`, `geoClassificar(lista, getLatLng)`,
  `geoLatLngDeGeom(geom)`.
- Desempenho: bbox pré-calculada por anel + classificação feita UMA
  vez na carga (carimba `_noAcre`/`_ucNome`/`_lat`/`_lng` no registro);
  o render só lê o campo. 5.000 focos classificam em ~50 ms. Fazer PIP
  por ponto a cada render trava a página (21 UCs, 49 mil vértices).
- FAIL-OPEN: sem o limite carregado, `geoNoAcre` devolve true — falha
  de rede nunca deve resultar em mapa vazio.

Defesa em 3 camadas (mesmo espírito da trava de veículo do Frota,
migration 180 + app):
1. cliente — `js/mapa-recorte.js`, corrige a tela sem esperar cron;
2. ingestão — `supabase/functions/_shared/acre.ts`, usado por
   `ingest-focos` e `monitorar-alertas`: não gasta escrita com dado que
   será descartado e faz os contadores devolvidos dizerem a verdade;
3. banco — migration 239: `limite_acre` (singleton PostGIS),
   `geo_ponto_no_acre(lat,lon)` e trigger BEFORE INSERT que DESCARTA
   (RETURN NULL) ponto fora do estado em `focos_calor` e
   `alertas_ambientais`. É a garantia dura: vale para qualquer rota de
   ingestão, atual ou futura, sem depender de redeploy.
⚠ A geometria NÃO está embutida na migration (988 vértices, ~21 KB).
É carregada do MESMO arquivo que o cliente usa
(`data/acre_estado.geojson`, servido em produção) via `pg_net`, para
banco e navegador nunca discordarem da divisa. pg_net é assíncrono —
a requisição só sai depois do COMMIT, então a carga é PASSO SEPARADO,
depois de aplicar a migration:
  `SELECT net.http_get('https://siguc-ac.vercel.app/data/acre_estado.geojson');`
  (aguardar) `SELECT limite_acre_carregar();` → depois
  `SELECT limite_acre_limpar_fora();`
`geo_ponto_no_acre` é FAIL-OPEN com `limite_acre` vazia: banco novo se
comporta como antes, nunca rejeitando toda a ingestão por falta do
polígono. Conferir a carga pela área (16,4 milhões de ha).

Filtro dentro/fora de UC vale para TUDO. O rádio `alerta-loc` era lido
só por `renderAlertasMapa` — o rótulo dizia literalmente "Localização
(DETER)" —, então o fogo continuava no mapa inteiro com "Somente
dentro de UCs" ligado. Agora `_filtrarAlertas()`/`_filtrarFocos()` são
a única definição de "o que está no mapa", e o painel-resumo consome
exatamente essas funções (gráficos sempre batem com os marcadores).
Ponto novo de exibição no mapa = usar essas funções, nunca refiltrar
na mão. `_ucNomesEmExibicao()` (não confundir com `_ucNomesVisiveis()`,
que é outra coisa e devolve null sem filtro): com a camada de UCs
desligada, cai para TODAS as UCs — "dentro de UC" é fato geográfico, e
conjunto vazio faria o filtro limpar o mapa sem explicação.

`focos_calor_ac` (953 mil linhas, série histórica 2001-2024) NÃO foi
limpa — apagar ~30% de um arquivo histórico é irreversível. A coluna
`dentro_acre` dela bate 100% com `geo_ponto_no_acre()` (conferido em
2024: 47.805 × 47.805), e é por ela que a linha do tempo filtra.

## Regra do sistema — foto diária do SICAR nas UCs estaduais (migrations 376–376d, 20/12/2026)
Fase 1 do aviso de CAR novo ao gestor (plano e decisões do dono em `docs/car/plano-alerta-car-novo.md`).
- **Escopo = `car_sicar_ucs_monitoradas()`** (fonte única): UCs **estaduais**, ativas, só o que cai **dentro** da UC (sem
  zona de amortecimento nem entorno). Gestores: `unidades_conservacao.gestor_id` (gravado na 379).
- **Quem baixa**: `scripts/car_sicar_foto.py` no workflow `.github/workflows/car-sicar.yml` (diário, 09:37 UTC; também roda no
  push que muda o script). Baixa TODO dia os retângulos das 9 UCs (~7.800 imóveis, ~6 MB) — mais simples e seguro que buscar
  só o que mudou. Trava: por UC, códigos distintos = `totalFeatures`, senão nada é processado e a execução fica `falhou`.
  ⚠️ **O runner do GitHub não conecta direto no SICAR** (conexão expira; 1ª execução, 20/12/2026): os pedidos vão pelo proxy
  do próprio SIGUC (`/api/car-proxy`, o mesmo do Mapa). `CAR_DIRETO=1` pede direto, para rodar de uma máquina no Brasil.
- **A regra mora em `car_sicar_processar(execucao)`** (só postgres executa): grava `car_sicar_imoveis` (foto; inclui cancelados),
  `car_sicar_imovel_uc` (área e % na UC; < 0,01 ha = ruído de divisa) e `car_sicar_eventos` (só inclusão: `novo`,
  `entrou_na_uc`, `saiu_da_uc`, `cancelado`, `reativado`, `situacao_mudou`, `poligono_mudou`, `sumiu`, `voltou`).
  **1ª execução = linha de base, sem evento.** `novo` = nunca visto e inscrito depois da foto anterior (−7 dias); CAR antigo
  que passa a cair na UC = `entrou_na_uc`; quem sumiu e voltou gera só `voltou`.
- **Data de cancelamento confiável = a observada**: `situacao_desde` (foto em que o SIGUC viu a troca) e `situacao_desde_min`
  (foto anterior) — "cancelado entre X e Y". `NULL` = já estava assim na linha de base (data desconhecida). Nunca usar
  `data_atualizacao` do SICAR como data de cancelamento.
- Sem tabela temporária (a função roda duas vezes na mesma transação nos testes): staging em `car_sicar_staging`/`_staging_uc`
  (UNLOGGED, limpas pelo script).
- ⚠️ **Estatística do staging (migration 383)**: a coleta de 21/12/2026 falhou por tempo esgotado. Sem estatística nova o
  planejador acha o staging vazio e refaz o `ST_Subdivide` das UCs uma vez POR IMÓVEL (> 2 min); as execuções de antes só
  passaram porque o autovacuum analisou a tabela no meio da gravação. `car_sicar_processar` agora roda `ANALYZE
  car_sicar_staging` antes da conta e o recorte das UCs é `WITH … AS MATERIALIZED` (1,7 s em produção). Tabela de
  staging nova consultada logo depois de cheia = `ANALYZE` antes, sempre. Leitura por `pode_ver('monitoramento')`; sem dado pessoal (WFS público).
- ⚠️ `NULL` sem tipo num ramo de `UNION ALL` vira `text` — com coluna `uuid` dá "UNION types text and uuid cannot be matched"
  (achado pelo teste, 376b). Tipar o `NULL` (`NULL::uuid`).
- Guarda: `supabase/tests/car/10_foto_sicar.sql` (3 rodadas, produção em transação desfeita; só roda com as tabelas vazias)
  e `python scripts/car_sicar_foto.py --autoteste` (paginação, contagem, eixo trocado; contrafactual conferido).
- **Análise do CAR novo e aviso ao gestor (migrations 378–379c, 21/12/2026)**: a regra mora em `car_sicar_comparar(cod)`
  (só postgres; compara com toda a foto + o staging da execução, **sem AST**): relação do desenho (`mesmo_desenho` ≥ 95% de
  coincidência área comum ÷ união, `desenho_retificado` ≥ 80%, `parte_de_outro` ≥ 50% de um dentro do outro, `sobreposicao`
  ≥ 10%) e chance de redeclaração (alta = ≥ 80% com CANCELADO + mesmo tipo + mesmo município; média = demais casos com
  cancelado parecido; baixa = sem cancelado parecido), com os motivos escritos. Limiares medidos nos 726 CARs de 2025–2026
  (plano, §6). Titular comparado DENTRO do banco (`_car_docs`), guarda só mesmo/outro/desconhecido. O script chama
  `car_sicar_pos_processar(execucao)` logo depois de processar (análise + aviso; idempotente). Aviso = 1 notificação por UC
  por foto (`tipo = 'car'`, `meta.cars`), para `unidades_conservacao.gestor_id` (gravado nas 9 UCs; sem gestor = chefia do
  DEUC); e-mail por pessoa pela fila `car_sicar_avisos_email` → Edge Function `car-aviso-diario` (cron `car-aviso-email`,
  só com pendência), sem nome nem CPF. ⚠️ **`RESEND_API_KEY` não está configurada no Supabase (21/12/2026): nenhum e-mail
  automático do SIGUC sai** (a fila guarda e manda quando a chave entrar). Na tela: Painel do Gestor (`carNovoCardHTML`) e
  filtro "CAR novo (foto diária)" no CAR na UC (`carucBuscarNovos`, link `relatorios.html?uc=<id>&novos=1#car`).
  ⚠️ `text[] || 'literal'` lê o literal como ARRAY ("malformed array literal") — usar `array_append` (379b).
  Guarda: `supabase/tests/car/20_analise_aviso.sql` e 2 testes em `tests/car-uc-relatorio.test.js` (contrafactual conferido).
- **Possível redeclaração em TODO o estoque (migration 386, 22/12/2026)**: o aviso diário só olhava CAR novo, e a foto de
  base é de 20/12 — os CARs que já existiam sobre o desenho de um cancelado nunca apareciam (relato do dono: "confuso onde
  encontrar os CARs redeclarados"). `car_sicar_redeclaracoes` = uma linha por CAR que segue valendo nas UCs da foto e que a
  MESMA `car_sicar_comparar` classifica com chance média ou alta (139 em 22/12: 49 alta, 90 média); refeita todo dia por
  `car_sicar_redeclaracao_atualizar()` dentro de `car_sicar_pos_processar` (~3,5 s; sai com `ativo = false`, nada se apaga),
  com o desenho simplificado dos dois CARs (WFS público, sem titular). Leitura por `vw_car_sicar_redeclaracoes_uc`
  (`pode_ver('monitoramento')`). Na tela do CAR na UC: 1º cartão "Possível redeclaração de CAR cancelado" (clique filtra),
  filtro `redecl` (Com indício / Chance alta / Chance média / Sem indício / **Não analisado** — UC fora da foto diária nunca
  vira "sem indício"), frase direta na linha (`carucRedeclFrase`) e "Ver os dois desenhos" (`carucRedeclMapaSVG`, cancelado
  tracejado laranja × este CAR azul, quadro claro nos dois temas). O filtro `novo` ficou só "Novo nos últimos 90 dias".
  Sobreposição entre CARs agora diz se o outro está cancelado (filtro "Sobrepõe CAR cancelado"). Painel das UCs: coluna
- **PDF das redeclarações** (migration 387, 22/12/2026): botão "PDF das redeclarações (N)" no CAR na UC, só quando há caso.
  `carucMontarPdfRedeclaracoes` (`js/car-uc-relatorio-export.js`): resumo (números, como ler, lista) + uma ficha por CAR com a
  frase, o desenho (`carucRedeclMapaSVG` rasterizado) e o quadro atual × cancelado. Sempre a lista INTEIRA da UC (`_carucRel`), os
  filtros da tela não recortam. A view `vw_car_sicar_redeclaracoes_uc` ganhou situação, tipo, município, áreas e parte na UC do CAR
  atual e tipo/área do cancelado (colunas ao final). No desenho, o cancelado tracejado fica POR CIMA do atual (com o mesmo
  desenho, o contorno dele sumia).
  "Possível redeclaração", o número abre `relatorios.html?uc=<id>&redecl=1#car`. Guardas: 4 testes em
  `tests/car-uc-relatorio.test.js` (contrafactual conferido) e o de CAR em `tests/painel-ucs.test.js`.
- **`data/uc_detalhes.json` é público**: nunca e-mail pessoal nem celular nele (só `.gov.br` e telefone fixo); contato do
  gestor estadual = `gestor_id` → `usuarios`, atrás do login.

## Regra do sistema — sino de avisos no topo (migration 381, 21/12/2026)
O SIGUC não tinha sino: os avisos (`notificacoes`) só apareciam no Painel do Gestor (menu Gestão, só DEUC) e no contador de
Projetos do Mapa. Agora todas as telas de mesa têm o sino ao lado da foto, com o número de não lidos e a lista.
- **Botão no `gerarLayout()`** (`js/layout.js`, `#tb-sino-wrap`, nasce `hidden`) e **lógica em `js/sino.js`** (`SigucSino`),
  carregado pelo próprio `layout.js` como o `janelas.js` — tela nova ganha o sino sem fazer nada. Fora do app do Frota e da
  aba embutida (`?embed=1`). Estilo em `css/global.css` (`tb-sino-*`). Falha na leitura = sino continua escondido.
- **Lê só os avisos da PRÓPRIA pessoa**: `sino_resumo()` (SECURITY INVOKER + `destinatario_id = auth.uid()`; a policy
  `notif_select` deixa gestor/super_admin lerem os de todos, por isso o filtro explícito). Marcar lido = `sino_marcar_lidos(ids)`
  (só os da pessoa, `visualizada` + linha em `notificacoes_historico`, como o Painel do Gestor); `NULL` = todos da janela.
- **Janela de 30 dias** no número e na lista: há ~6.270 alertas de quelônios antigos não lidos (~350 por pessoa) — contar tudo
  deixaria o sino em "99+" para sempre. Os antigos seguem no banco e no Painel do Gestor.
- **Para onde cada aviso leva = `sinoLink(n)`** (fonte única): projeto → `mapa.html?projeto=`, CAR → `relatorios.html?uc=…&novos=1#car`,
  frota por destinatário (`meta.para`: chefe → Viagens, solicitante → Solicitar, motorista → app; defeito → Manutenção), quelônios →
  Relatórios do Biomonitor, cautela → Equipamentos, etc. Tipo/subtipo novo de aviso ⇒ uma linha em `sinoLink` (sem linha, o aviso
  aparece com "sem tela ligada" e só é marcado como lido). O link só leva à tela; quem decide acesso é a tela.
- Atualiza a cada 2 min com a aba à vista, ao voltar para a aba e ao abrir. Esc fecha e devolve o foco; clique fora fecha;
  abrir o sino fecha o menu da conta. Teste de página que conta chamadas ao banco: procurar a RPC pelo NOME (o sino também chama).
- Guarda: `tests/sino.test.js` (8; contrafactual conferido).
- **Quem muda a situação de um aviso (migration 382)**: `avancar_notificacao` (Painel do Gestor, `frota-tarefas.html`,
  `frota-app.html`) não conferia quem chamava — qualquer logado mudava qualquer aviso. Agora só o destinatário, o remetente, para
  quem foi encaminhado (`escalado_para`), gestor/super_admin ativo (os mesmos da policy `notif_update`) e rotina do servidor (sem
  usuário, fora de anon/authenticated); os outros recebem `42501`. Testado em produção (transação desfeita): outro técnico
  recusado; destinatário, gestor e serviço passam; anon sem EXECUTE.

## Regra do sistema — Painel das UCs estaduais (migration 380, 21/12/2026)
`pages/painel-ucs.html` (DEUC › Painel das UCs) compara as UCs
monitoradas (`car_sicar_ucs_monitoradas()`, as 9 estaduais) lado a lado. Decisões do dono: página própria, só as 9
estaduais, índice do último ano com a opção "Média de 5 anos". Proposta aprovada no artifact "Painel das UCs estaduais — proposta".
- **Uma chamada**: `painel_ucs_dados()` (SECURITY DEFINER, `pode_ver('monitoramento')`, sem EXECUTE para anon) devolve área,
  `prodes_uc_ano`, `focos_uc_mes` por ano, anos publicados de cada fonte, CAR (vigentes, cancelados, novos e chance alta em
  30 dias da foto diária) e inscrições no CAR por UC × mês. Só contagens — nada de dado pessoal.
- **Regras em `js/painel-ucs.js` (prefixo `pucs`), nunca na página**: índice = ha ÷ área × 1.000 (ha por 1.000 ha); ano PRODES
  publicado sem polígono = 0; tendência = `pfdTendencia` do Painel de Fogo (Mann-Kendall + Sen, "subindo/caindo" só com
  p < 0,05) — nunca outra conta; temporada de focos só com o FIRMS diário (`focos_resumo_ano.origem <> 'serie_historica'`) é
  PRELIMINAR e fica fora da comparação e da tendência; 0 → 0 é "—", 0 → n é "novo", nunca %. Fogo e desmatamento nunca somados.
- Ano analisado padrão = o último com PRODES E temporada de fogo fechada. Estado no endereço (`#ano=&comp=&ind=&ord=&de=&ate=&uc=`);
  abrir a UC e voltar passam pelo histórico. O link "Abrir no CAR na UC" leva o período (`inscrito_de/ate`).
- **PDF** (`js/painel-ucs-pdf.js`, carregado no clique com as dependências): `puPdfPainel` (4 folhas: números e ranking,
  halteres, tendência + CAR por período, CAR por UC + fontes) e `puPdfUc` (ficha da UC numa folha). Reaproveita os primitivos
  `_agpdf*` de `js/agua-relatorio-pdf.js` (timbre, tabela, rodapé com protocolo), como o PDF das plataformas; os gráficos são
  os MESMOS SVG da tela, em vetor pelo svg2pdf — `pupdfSvgPapel` troca as classes de tema por cor de papel (por isso
  `_pucsTxt` com cor de dado não leva classe: o atributo `fill` sairia repetido e o SVG não abre). Tabela curta não se
  parte e o total sai uma vez (`_pupdfTabelaJunta`); título nunca fica sozinho no pé da página (`_pupdfSecaoTexto`).
- Planilha (ExcelJS): Ranking, Série anual, Notas. Guarda: `tests/painel-ucs.test.js` (13; fixture com a série REAL em
  `tests/fixtures/painel-ucs-dados.json`). `pwa/sw.js`: frota 123 → 124 (`js/layout.js`).

## Fundo Amazônia (migrations 384 e 385)
`pages/fundo-amazonia.html` controla os produtos da SEMA no projeto, com os itens do Plano de Trabalho como base.
- **REPOSITÓRIO PÚBLICO: nenhum valor, pagamento, credor ou responsável real** em migration, fixture ou script. O teste usa dado
  inventado. A carga inicial fica fora do repositório.
- **Contas em `js/fundo-amazonia.js`** (prefixo `fam`), leitura do SICAF em `js/fundo-amazonia-sicaf.js`, nunca na página.
- **O item é do EMPENHO, não do pagamento**: classificar o empenho classifica todos os pagamentos dele.
- **Relatório do SICAF**: um PDF por fonte de recurso. A leitura e a RPC `fa_importar_sicaf` recusam soma diferente do total
  impresso e relatório mais antigo que o último. A nota é a chave: reimportar atualiza. Nota que sumiu é avisada, não apagada.
- **`pago_anterior`** no item é só para exercício sem relatório importado; ao importar aquele ano, zerar (a tela avisa).
- No menu fica no grupo **Projetos** (`js/layout.js`; outro projeto = outro item, com o próprio `modulo:`). O grupo não tem
  `modulo:`: some sozinho para quem não vê nenhum item. `modulos.grupo` continua 'Fundo Amazônia' (é regra de acesso, não rótulo).
- Módulo `fundo-amazonia` sem padrão de grupo: super_admin e diretor editam, secretario vê, o resto precisa ser liberado.
- **Relatório técnico emitido a qualquer hora** (migration 385, aba Relatório): `js/fundo-amazonia-relatorio.js` (`famRel*`)
  monta o Word em ABNT no navegador (`js/vendor/docx-9.19.0.min.js`, carregado no clique) e
  `js/fundo-amazonia-relatorio-tela.js` cuida da aba. **Número sai sempre de `fa_dados()` na emissão; análise é texto
  editável em `fa_relatorio_textos`, com a data a que se refere.** Nunca escrever número calculável dentro do gerador.
  - Encaminhamento = linha de `fa_prazos` com `tipo = 'encaminhamento'`.
  - Fotos em `fa_evidencias` + bucket PRIVADO `fa-evidencias` (quem edita pode apagar o arquivo). ROPA TRAT-024.
  - Dado que falta (SICAF não importado, foto não enviada, texto antigo) AVISA na tela, nunca impede a emissão. O valor
    pago incompleto é dito também dentro do documento.
  - Texto, legenda e foto reais nunca entram no repositório.
- **Painel com duas visões** (22/12/2026, `js/fundo-amazonia-painel.js`, prefixo `fap`; estilo em `css/fundo-amazonia.css`):
  abre na **visão da gestão** (prazo e saldo em destaque, cartão por produto, ritmo, próximas decisões) e o botão do topo
  troca para a **mesa de controle** (`ver=mesa` no endereço: mapa de itens, fila das contratações, financeiro × físico, "Pede
  atenção"). Clicar num item, processo ou produto abre a gaveta `#fam-gaveta`; só quem edita vê o botão de editar.
  - As contas do painel ficam em `js/fundo-amazonia.js`: `famMeses` (vazio sem SICAF; mês do corte sai como parcial),
    `famRitmo` (só meses fechados; `null` sem prazo futuro), `famPrazoFinal`, `famArranjo` (mapa de itens).
  - Sem SICAF importado: avisa que o pago está incompleto e **não** mostra ritmo nem saldo no título.
  - Fotos = as de `fa_evidencias` já enviadas (`famFotos`), assinadas na hora; sem foto, o cartão fica verde.
  - O mapa de itens é uma parada de Tab; as setas andam do maior para o menor.
- Guarda: `tests/fundo-amazonia.test.js`.

## ASL Fase 2 (migration 418, 26/12/2026)
`pages/asl.html`, grupo Projetos: execução do POA 3 da SEMA Acre lida da planilha exportada do Monday, mais as pendências da equipe.
- **REPOSITÓRIO PÚBLICO: planilha, valor, fornecedor e pendência reais só no banco.** Os testes usam dado inventado.
- Leitura e contas em `js/asl.js`, tela em `js/asl-tela.js`. Só entram códigos SEMAAC. A leitura é por posição de coluna: se o Monday mudar a
  exportação, ajustar `aslLer`.
- **Nunca somar o planejado dos subitens**: termo de referência e produtos repetem o mesmo valor. O planejado é o da demanda.
- As cinco faixas (realizado, contratado, em compra, sem compra, parado) somam sempre o planejado; saldo negativo fica em "sem compra".
- Planilha nova = linha nova em `asl_planilhas` (`asl_planilha_enviar`), só depois da comparação confirmada na tela; "Voltar à planilha anterior" usa
  `asl_planilha_usar`. Pendência excluída sai com `excluida_em`, nada se apaga.
- Permissão `asl` sem padrão de grupo: hoje só super_admin; o resto precisa ser liberado. ROPA TRAT-025.
- **Três abas** (27/12/2026): Mesa de decisões, Livro de demandas (`#livro`) e Mapa do recurso (`#mapa`), em `js/asl-visoes.js`; contas em `js/asl.js`.
  O gasto por tipo soma sempre o realizado das demandas: o que nenhum subitem explica sai como "Diferença sem subitem".
- **Tema da demanda não vem da planilha**: fica em `asl_nomes.tema` (migration 429), muda na ficha (`asl_tema_definir`), e a tela diz que é proposta.
- Guarda: `tests/asl.test.js`.

## Regra do sistema — API de dados ambientais para outros sistemas (migration 369, 28/11/2026)
Edge Function **`api-dados-ambientais`** (verify_jwt false), somente leitura. Primeiro cliente: o **DIMA** (Mapa Interativo,
mesmo autor), que LÊ daqui em vez de coletar (decisão E-1 do inventário do mapa do DIMA).
- Chave própria por cliente no cabeçalho `x-api-key`; o banco guarda só o SHA-256 (`api_externa_clientes`, sem policy;
  revogar = `ativo=false`). Trilha em `api_externa_acessos`; limite por minuto por cliente. A chave do DIMA nasce no banco
  do DIMA (`integracao_chaves.siguc_api`) e nunca passou por aqui em claro.
- Rotas: `/v1/alertas?dias` (DETER, sem queimada, 1–90 dias, com polígono simplificado), `/v1/focos?dias` (FIRMS +
  BDQueimadas, 1–30), `/v1/resumo-anual`, `/v1/focos-ano?ano` (`vw_focos_linha_tempo`), `POST /v1/focos-poligono`
  (`focos_linha_tempo_em`: pela view passava do limite de 8 s da API), `/v1/embargos?bbox`, `/v1/asv?bbox&car`, `/v1/coletas` (última coleta de cada fonte).
- Tudo por `fn_apix_*` (SECURITY DEFINER, EXECUTE só service_role). Recorte pelo Acre = o mesmo do mapa
  (`geo_ponto_no_acre`, `dentro_acre`). **ASV sai sem CPF/CNPJ, detentor e nome do imóvel; embargo sai sem a descrição.**
  Campo novo com dado pessoal NÃO entra na API. Regra nova = na função SQL, não na Edge Function.
- **DETER consertado (migration 370, 28/11/2026)**: o job `monitorar-alertas-diario` mandava "Bearer <SERVICE_ROLE_KEY>" (401 todo
  dia, e o cron dizia "succeeded"); `buscarDETER` pedia 200 alertas quaisquer do retângulo (gravava antigos, nunca os recentes); a
  data do evento caía na data da coleta (lia `data_imagem`, que não existe: o campo é `view_date`); tipo sempre desmatamento e sem
  polígono. Agora: `uf='AC'` + últimos 45 dias, data = `view_date`, tipo pela `classname`, polígono gravado (o gatilho calcula área e
  severidade). `ano_deter` é coluna calculada: não gravar. Data/tipo dos DETER antigos corrigidos pelo `raw_data` (2.253 registros; área e severidade deles seguem aproximadas, sem polígono).
  **O `gid` do INPE não identifica o alerta** (muda a cada publicação): de 28/11 a 27/12/2026 o mesmo alerta entrou de novo todo dia. A chave (`fonte_id`)
  é a data da imagem + o ponto, em `supabase/functions/monitorar-alertas/deter.ts`; rodar duas vezes tem de incluir zero. As migrations 433 e 434 tiraram
  3.414 linhas repetidas (guardadas em `alertas_deter_433_copias`, sem acesso pelo cliente) e a base passou a ter tudo o que o INPE publica desde
  08/2024. Buscar um período antigo: `{ "deter": { "desde": …, "ate": … } }` na função (até 200 dias por vez). Guarda: `tests/deter-alertas.test.js`.
  O deploy automático (`.github/workflows/deploy.yml`) falhava desde 27/10 (a CLI pede confirmação): agora com `--yes`.
  As ASV não têm polígono (só ponto): `fn_apix_asv` busca pelo ponto e pelo código do CAR (369b).
- **ASV do SINAFLOR** (Edge Function `sincronizar-sinaflor`, diária 08:00 UTC; leitura do CSV em `asv.ts`): ficou parada de
  06/06 a 25/12/2026 porque o IBAMA passou o cabeçalho para MAIÚSCULAS; a função achava 0 do Acre e respondia 200. Agora o nome da
  coluna é lido sem diferenciar maiúsculas, coluna que falta ou Acre vazio = HTTP 500, e a mesma autorização repetida (uma linha por
  responsável técnico) vira um registro só, senão o upsert recusa o lote. O cron diz "succeeded" de qualquer jeito: conferir a
  carga por `max(atualizado_em)` de `sinaflor_asv`. Guarda: `tests/sinaflor-asv.test.js`.

## Regra do sistema — catálogo único de camadas do Mapa das UCs (WebGIS, etapa 0, 20/12/2026)
Plano em `docs/mapa-ucs/plano-webgis.md` (etapas 0–7; decisões do dono: projeto visível para o setor, aviso só no sino,
começar pela tela). `js/mapa-catalogo.js` (`MapaCatalogo`: `lista`, `ligar`, `ligada`, `opacidade`, `legenda`,
`feicoes`, `enquadrar`, evento `mapa:catalogo`; peça trazida do DIMA) + `js/mapa-catalogo-camadas.js`
(`mapaCatalogoRegistrar(mapaL)`, chamado em `iniciarMapa` logo depois de `CART.init`).
- **A legenda da tela e da impressão sai SÓ do catálogo** (`_atualizarLegendaMapa` → `MapaCatalogo.legenda()`), na
  ordem de registro. **Camada nova no mapa = registrar no catálogo**; sem isso fica fora da legenda (e, nas próximas
  etapas, das camadas ativas, da busca e do projeto salvo).
- O catálogo não guarda estado: cada definição lê as variáveis do tema e chama a função do próprio painel.
  `ligada()` é também a condição de entrar na legenda.
- Ocorrência é desenhada pela coluna `localizacao` (PostGIS) — sem ponto, NÃO entra no mapa (antes ia para uma posição
  sorteada). `_ocorrenciasVisiveis()` é a definição única do que está no mapa (desenho e legenda).
- `listar_projetos_mapa()` versionada na migration 372 (estava só no banco, da `019_projetos_geojson_rpc`).
- Guarda: `tests/mapa-catalogo.test.js` (4).

## Regra do sistema — linha do tempo do mapa lê o banco, nunca constante
Migrations 340/340b/340c. O slider do modo "Anos" (`pages/mapa.html`)
vai até o ano corrente, mas os totais eram constantes no código
(`TL_FOCOS_ANO`/`TL_PRODES_ANO`) paradas em 2024: 2025 e 2026 apareciam
"—" sem explicação. E o total de focos contava a linha BRUTA da série,
com o bbox da importação — 2024 mostrava 96.749, dos quais só 47.805
são do Acre.
- **Foco da linha do tempo = `vw_focos_linha_tempo`**, definição única:
  série histórica (`dentro_acre`) + FIRMS diário (`focos_calor`) nos
  anos que a série não cobre. Do diário entram só os MESMOS sensores da
  série (UM VIIRS por vez + MODIS Terra/Aqua): dois VIIRS juntos ou o
  BDQueimadas contariam o mesmo fogo de novo.
- **O VIIRS é o do Suomi NPP (`'N'`) até 1º/11/2026 e o do NOAA-20 (`'N20'`)
  desde 02/11/2026** (decisão do dono; migration 471): a NOAA aposentou o
  Suomi NPP. Os dois veem quase o mesmo no Acre (menos de 5% de diferença em
  três temporadas). A data mora em `focos_viirs_troca()`; no cliente, só em
  `cpnFocoDaSerie` (`js/mapa-car-dados.js`). Ano já publicado não muda.
- **Coleta diária (`ingest-focos`) grava só por `focos_firms_gravar()`, por DIA
  inteiro** (UTC) e por satélite: ela tira apenas o que a NASA não confirma no
  mesmo período e mantém o id de quem fica (o aviso dos projetos do mapa se
  guia por ele). Nunca voltar a "apagar as últimas N horas": a coleta apagava
  72 h e pedia três dias, e a tarde do dia mais antigo sumia todo dia — a
  temporada de 2026 mostrava 1.390 focos e teve 19.285. Resposta sem o cabeçalho
  do CSV é falha, não "nenhum foco". Guardas: `tests/ingest-focos.test.js` e
  `bash supabase/tests/focos/local/rodar.sh`.
- **Buscar um período de novo**: `focos_recarga_pedir(de, ate)` → esperar →
  `focos_recarga_ler(8)` repetido até `faltam = 0` → `focos_resumo_ano_atualizar()`
  e `focos_mun_atualizar()`. O que havia antes da recarga de 2026 está em
  `focos_calor_copia_471` (apagar depois de conferido).
- **Satélite que para avisa**: a NASA responde 200 com a lista vazia quando o
  satélite não existe mais. `focos_satelites` guarda até que dia cada um foi
  publicado; mais de 3 dias parado ⇒ aviso no sino do Super Admin e "Parado" em
  Saúde do Sistema. Satélite novo ou aposentado = linha nessa tabela, `SENSORES`
  (`supabase/functions/ingest-focos/focos.ts`) e `focos_viirs_troca()`.
- Totais em `focos_resumo_ano` (pg_cron diário 09:45 UTC, depois do
  `ingest-focos`) e `prodes_resumo_ano` (WFS do TerraBrasilis, mesma
  camada que a tela desenha; pg_net em 2 passos — `prodes_resumo_solicitar`
  dom 10:00 → `prodes_resumo_coletar` dom 10:20 UTC). Conferido: os 18
  anos 2008–2025 do WFS batem com as constantes antigas. **Ano ainda
  não publicado pelo INPE nunca grava zero** — fica sem linha.
- Ano ou dia sem dado DIZ que não há dado e por quê, nunca "—" mudo nem zero: ver "imagens da NASA e janela Nova camada".
- ⚠️ **`h.ano::int` na view desligava o índice** (filtro virava
  `(ano)::integer = N`, seq scan de 953 mil linhas, 3,9 s por clique).
  A coluna fica `smallint`, e o ramo do FIRMS é que converte (340b);
  índice parcial `(ano) WHERE dentro_acre` (340c) levou 2024 a 40 ms.
- **A série é da TEMPORADA DE FOGO (1º/jul a 4/nov), nunca do ano
  inteiro** — sempre foi (`MESES_FOGO` do script de importação). Jan–jun
  não é "vão": nenhum ano da série tem. O diário é recortado na mesma
  janela na view (341), senão o ano corrente contaria nov/dez e deixaria
  de ser comparável.
- **Série completada pelo próprio banco** (migrations 341/341b): o FIRMS
  responde via pg_net (o proxy das sessões de desenvolvimento bloqueia;
  o banco não). `focos_serie_verificar` → `focos_serie_solicitar` →
  `focos_serie_coletar`, mesmos produtos (MODIS_SP + VIIRS_SNPP_SP; o
  VIIRS_NOAA20_SP desde a troca, `_focos_serie_satelites`), mesmas 27 janelas de 5 dias, mesma chave única — reimportar é
  idempotente. Validado antes de gravar: a janela 11–15/08/2024
  reimportada casou 1.214/1.214 (MODIS) e 4.230/4.230 (VIIRS) com a
  série. 2025 entrou assim: 22.098 focos no bbox, 14.527 no Acre.
  **Ano PARCIAL nunca entra** — solicitar só enfileira quando o SP cobre
  até 4/nov (o SP sai ~3 meses atrasado); senão `max(ano)` avançaria com
  meia temporada e o ano nunca seria completado. pg_cron mensal (dia 5):
  a temporada de 2026 entra sozinha quando o SP a cobrir (~fev/2027) e
  passa do diário para a série sem mexer em nada.
- ⚠️ `focos_calor_ac.geom` é coluna GERADA (migration 292, aplicada em
  produção mas AUSENTE do repositório) — INSERT que a inclua falha com
  428C9 (341b). O mesmo drift vale para `dentro_acre`/`uc_id`: foram
  criadas pela 292 fora do controle de versão.
- ⚠️ `focos_serie_coletar()` das 54 janelas leva ~90 s (classificação de
  UC por ponto): passa do timeout de 60 s do `execute_sql` do MCP, mas
  continua e COMMITA no banco — conferir por `pg_stat_activity`, não
  rodar de novo por cima.
- Chave do FIRMS está no código (`_focos_firms_chave()`, igual à de
  `ingest-focos` e do script) e está pública no repositório —
  recomendado rotacionar; ao trocar, trocar nos três lugares.

## Regra do sistema — Painel de Fogo e Desmatamento (migrations 342–348)
`pages/painel-fogo-desmatamento.html` (menu Gestão): série histórica de
focos e de desmatamento, com filtro por tipo (os dois / só queimadas / só
desmatamento), por local (Acre todo / todas as UCs / uma UC) e por
período. Gráficos de linha, barra, área, rosca e ranking, em SVG à mão.
- **Agregação e desenho em `js/painel-fogo-desmatamento.js`** (funções
  puras `pfd*`), nunca na página. Cores só das já validadas para
  daltonismo (queimada #EA580C × desmatamento #166534; dentro #2F9E5B ×
  fora #F59E0B), sempre com rótulo e valor ao lado.
- **Fogo e desmatamento NUNCA no mesmo gráfico nem somados**: janela
  diferente (temporada 1º/jul–4/nov × ano-PRODES ago–jul) e unidade
  diferente (focos × hectares).
- Focos por UC: `focos_uc_mes` (ano × mês × UC; `uc_id` NULL = fora de
  UC), preenchida pelo mesmo `focos_resumo_ano_atualizar()` do cron
  diário. `focos_calor` ganhou `uc_id` por trigger
  (`encontrar_uc_por_ponto`), e `vw_focos_linha_tempo` expõe `uc_id` ao
  final.
- Desmatamento por UC: `prodes_uc_ano` = interseção dos polígonos do
  PRODES (mesmo WFS do `prodes_resumo_ano`) com o limite de cada UC,
  calculada no banco (`ST_MakeValid` nos dois lados — sem isso o GEOS
  lança TopologyException). Conferido: 2024 somou 41.144 ha contra
  41.135 do INPE. **"Acre todo" usa a soma dos POLÍGONOS publicada pelo
  INPE (não é a taxa oficial — ver abaixo); o recorte por UC é cálculo do
  sistema** — a página diz isso nas notas.
- **Taxa oficial do INPE ≠ área dos polígonos** (migrations 361/361b,
  `prodes_taxa_ano`): a taxa leva correção de nuvem e outros ajustes
  (2025: 324 km² de taxa × 275 km² de polígonos; 2022: 840 × 1.006). Série
  à parte, desde 2008, lida todo dia do arquivo do próprio painel do
  TerraBrasilis (`app/prodes/dashboard/deforestation/files/rates<ANO>.json`,
  ~24 KB; o nome leva o ano da última estimativa, por isso pede ano−1/ano/
  ano+1). Acre = `loiname` 18278, com trava: 1988 ≠ 620 km² ⇒ nada gravado.
  O ano mais recente nasce `estimada` e vira `consolidada` quando o valor
  muda (o estimado fica em `km2_estimado`) ou a partir de 1º/ago do ano
  seguinte. Na tela: card "Taxa oficial de desmatamento do INPE" **só em
  "Acre todo"** (o INPE não publica taxa por UC/município), estimativa em
  barra vazada; **nunca somada aos polígonos, nunca no gráfico de área nem
  na tendência** (`pfdTaxaOficial`/`pfdTaxaCardHTML`). Ano com taxa e sem
  polígonos: aviso e nota na tendência dizem onde está o número, e
  `prodes_poligonos_verificar()` (cron diário) pede só esse ano até os
  polígonos saírem. ⚠️ Variável de laço com o mesmo nome do apelido da
  consulta (`r`) quebra o PL/pgSQL em toda chamada (361b).
- ⚠️ `prodes_resumo_coletar(p_max)` processa **um ano por chamada** (342c;
  o cron 342d roda `(1)` às 10:20 e 10:40 de domingo): os 18 anos numa
  transação só estouravam o `statement_timeout` de 2 min. O pedido só é
  apagado quando a coleta dá certo (342b) — antes, um erro de
  `round(double precision, int)` apagava os pedidos e gravava zero em
  silêncio. Nunca rodar duas coletas em paralelo: as duas pegam o mesmo
  ano.
- Ano sem dado DIZ que não há dado (faixas de anos, `pfdFaixasAnos`),
  nunca vira zero; ano corrente sai como parcial (ponto vazado).
- **Filtro por esfera** (`escopo = 'esf:federal|estadual|municipal'`,
  campo `unidades_conservacao.esfera`): recorta tudo, a rosca vira "UCs
  federais × restante do Acre" e o ranking mostra só a esfera. Em "Todas
  as UCs" entra a rosca por esfera (rampa de UM azul, separada por
  luminosidade). Esfera sem UC cadastrada não vira opção.
- **Tendência = Mann-Kendall + inclinação de Sen** (`pfdTendencia`), duas
  leituras: período todo e últimos 5 anos FECHADOS. Só diz
  "subindo"/"caindo" com p < 0,05; senão "sem tendência clara". Ano
  parcial e sem dado ficam fora da conta; mínimo 5 anos. Nunca trocar por
  regressão linear: um ano extremo (2022) arrastaria a reta — o teste
  trava isso com uma série de resposta conhecida.
- **Fonte BDQueimadas/INPE** (migration 343, seletor "Fonte dos focos"):
  série do SATÉLITE DE REFERÊNCIA (AQUA_M-T), ANO CIVIL inteiro — a que o
  INPE usa nas estatísticas oficiais. `focos_calor` não serve (todos os
  satélites, só dias recentes). Tabelas `focos_bdq_ref` (pontos, UC por
  junção espacial em lote), `focos_bdq_uc_mes`, `focos_bdq_resumo_ano`.
  **Nunca somada com a do FIRMS** — o painel mostra uma fonte por vez.
  Estado = campo `estado` do próprio INPE (para bater com o número
  oficial). Conferido: 2024 jul–nov = 8.442 × 8.590 do MODIS Aqua da NASA
  (mesmo satélite, outro processamento).
- Importação: Edge Function `importar-bdq-referencia` (arquivos .zip —
  o banco não descompacta), UM ano por chamada (limite de CPU), só ano
  FECHADO e AUSENTE — chamar de novo é no-op, por isso é segura mesmo
  pública (a chave dos crons é a anon). Arquivo do Acre
  (`EstadosBr_sat_ref/AC`, até 2024) e, na falta, o do Brasil
  (`Brasil_sat_ref`, 2025+). O `ingest-focos` diário a aciona quando
  falta ano fechado — o ano entra sozinho quando o INPE publicar, sem
  cron novo. ⚠️ Nunca rodar muitas importações em paralelo: 7 de uma vez
  estouraram o timeout da reagregação (sozinha leva ~1,5 s).
- **Desmatado × floresta que resta** (migration 344, `prodes_cobertura`,
  `pfdCobertura`): rosca (situação no ano do "Até") + área empilhada
  (2007 → ano escolhido), Acre todo e por UC/esfera. **A série anual
  sozinha subestima o desmatado em ~2,7×** (750 mil × 2,7 mi ha): soma o
  acumulado até 2007 (camada própria do PRODES), a série anual e o
  resíduo (desmatamento antigo detectado tarde, no ano da detecção).
  Floresta que resta = área − desmatado − não floresta − rios; o PRODES
  não publica camada de floresta, e área regenerada continua desmatada
  (é floresta primária, não cobertura vegetal) — a tela diz as duas
  coisas. O "De" não se aplica: o que resta é saldo, não soma do período.
  Paleta própria validada no `validate_palette.js` da skill de dataviz
  (floresta #0D9488 — nunca o verde do desmatamento, que leria como
  "mais desmatamento" — × #9A3412 × #F59E0B; cinza neutro).
  Carga: `prodes_cobertura_solicitar()` → `prodes_cobertura_coletar(1)`
  repetido (d2007 por UC vem recortado pelo retângulo da UC, cada UC
  subdividida com `ST_Subdivide` antes de cruzar; a RESEX Chico Mendes
  leva ~46 s). Cron mensal (dia 2) só renova o resíduo.
- ⚠️ **Nunca converter várias respostas grandes do pg_net para JSON numa
  consulta só.** Uma conferência que fazia `content::jsonb` nas 25
  respostas de uma vez (~50 MB) estourou a memória da instância e
  REINICIOU o banco de produção (23/09/2026 22:45 UTC); como
  `net._http_response` é unlogged, as respostas também sumiram. Uma
  resposta por vez (é por isso que os `*_coletar` recebem `p_max`), e
  para conferir, `length()`/`substring()` no texto, nunca parse em lote.
  **Aconteceu de novo** (24/09/2026 00:03 UTC): uma função de depuração
  que juntava várias respostas grandes numa instrução, chamada em sessões
  paralelas, reiniciou o banco pela 2ª vez. Regra dura: UMA resposta por
  chamada, em sequência, nunca em paralelo, nem para "só conferir".
  **3ª vez** (25/09/2026 21:29 UTC): uma página de 2.000 polígonos do
  TerraClass COM geometria (`maxFeatures=2000`, para cruzar com as UCs)
  pedida por pg_net, seguida de `substring(content from '…')` (regex) em
  cima da resposta. O TerraClass tem feições enormes (um polígono de
  floresta sozinho = 2,1 MB; a 1ª página da RESEX Chico Mendes nem
  terminou de chegar). Regra dura nova: **geometria de camada
  vetorial grande NUNCA entra pelo pg_net** — só atributos (sem `geom`
  no `propertyName`), como já faz `terraclass_solicitar`. Antes de
  qualquer regex/`::jsonb`, conferir `length(content)` sozinho. Recorte
  que exige geometria (TerraClass por UC) vai para FORA do banco.
  ⚠️ Depois de um reinício, `net._http_response` volta vazia e o
  contador de `request_id` do pg_net RECOMEÇA em 1: pedido pendente
  nas tabelas `*_pedidos` com id antigo passa a casar com resposta de
  OUTRA requisição. Após reinício, apagar os pedidos pendentes (foi
  feito: `municipios_acre_pedido` id 47 e `focos_serie_pedidos` id
  80085, ambos órfãos desde 23/09).
  CQL do GeoServer do TerraClass (EPSG:4674, WFS 1.1.0): a geometria
  literal em `INTERSECTS` vai em ordem LAT LON (`ST_FlipCoordinates`) —
  em lon/lat devolve 0 feições sem erro.
- **Recorte por MUNICÍPIO** (migration 345): `municipios_acre` (22,
  malha do IBGE carregada por pg_net — `municipios_acre_solicitar()` →
  `municipios_acre_carregar()`, que falha se não vierem exatamente 22) +
  `municipios_acre_sub` (`ST_Subdivide` 256, índice GIST) para a junção
  espacial. Foco ganha `cd_mun` por trigger (`focos_definir_municipio`)
  nas 3 tabelas de focos; agregados `focos_mun_mes`, `focos_bdq_mun_mes`
  (cron diário junto do resumo) e `prodes_mun_ano` (preenchida pelo
  mesmo `prodes_resumo_coletar`); `prodes_cobertura.cd_ibge` para o
  saldo por município — a linha do ESTADO é `uc_id IS NULL AND cd_ibge
  IS NULL`, nunca só `uc_id IS NULL`. Conferido: soma dos municípios =
  total do estado (focos exato; PRODES anual 99,9–100,0%). Pendente: o
  acumulado até 2007 somado por município dá ~1,4% acima do estado —
  conferido (25/09): SÓ o d2007 diverge (área total 0,00%, resíduo
  0,01%, rios −0,25%, não floresta −0,07%), então não é método de área
  nem malha municipal. O estado soma o `area_km` do INPE; o município
  soma `ST_Area(ST_Intersection(ST_MakeValid(geom)))` — suspeita:
  `ST_MakeValid` em polígonos inválidos grandes do d2007. Confirmar
  exige baixar a geometria do d2007 de novo — ver a regra do pg_net
  acima antes de tentar.
- **Filtro "Onde" em ETAPAS** (pedido do usuário — uma caixa só com
  tudo ficava ruim): Acre todo | Municípios | Unidades de Conservação;
  Municípios revela o seletor de município, UCs revela esfera e depois
  UC. Trilha "Acre › Municípios › Feijó" com cada nível clicável para
  voltar. `escopo` (o que o módulo JS lê) é DERIVADO de `nivel/mun/
  esfera/uc` em `pfdSincEscopo()`, nunca editado direto. O recorte vai
  para o endereço (`#onde=mun&mun=…&de=…`) — link copiado abre no mesmo
  filtro; valor que não existe (UC desativada, link antigo) é ignorado
  e cai no padrão. Com município escolhido, o ranking de UCs some (UC
  atravessa divisa) e o ranking dos 22 municípios destaca o escolhido.
- **Leitura do período (parecer SEM custo de API)** — migrations
  346/346b + `pfdParecer`/`pfdParecerHTML`: texto montado por REGRAS a
  partir dos números da tela, do clima e do ENSO. Nenhuma IA: cada frase
  sai de uma comparação medida (último ano × anterior × média; posição da
  estação seca na série; Spearman focos × dias sem chuva e focos ×
  desmatamento, só com ≥ 8 anos e p < 0,05), e o texto diz o que é
  associação e o que a base NÃO mede. Alta com estação mais chuvosa vira
  "o clima não a explica — hipóteses a verificar", nunca uma causa
  inventada. Tabela "Fatores ano a ano" mostra a base de cada frase.
  Clima: ERA5 via Open-Meteo (`clima_mun_dia` → `clima_mun_ano`), estação
  seca jun–set, "dia sem chuva" < 1 mm, no ponto interno de cada
  município; Acre = média ponderada pela área, SÓ quando os 22 municípios
  têm o ano. ENSO: ONI da NOAA (`clima_enso`). UC/esfera usam o clima do
  estado (a tela avisa).
- ⚠️ **Cota do Open-Meteo**: 1 "chamada" a cada 14 dias de dado — a série
  2001→hoje de UM município vale ~670; limite 10.000/dia. Os 22 de uma vez
  deram 17 × HTTP 429. Carga GRADUAL (346b): `clima_solicitar_faltantes(1)`
  a cada 2 h + `clima_coletar(1)` a cada 10 min — a série completa leva ~2
  dias; depois a renovação é incremental (último dia − 30). Nunca voltar a
  pedir os 22 juntos.
- ⚠️ **FIRMS antes de 2012 NÃO é comparável** (achado ao conferir o parecer
  com dado real): o VIIRS S-NPP entra na série em 2012 e detecta muito mais
  focos pequenos — o Acre vai de 3.418 (2011) a 23.974 (2012), e o salto
  aparece igual em todo município. Tendência e comparações da fonte FIRMS
  começam em 2012 (`PFD_FIRMS_VIIRS_DESDE`), a página avisa, e o card de
  tendência dos focos só ajusta a partir daí. Sem o corte, a correlação
  focos × desmatamento de Epitaciolândia dava ρ 0,53 — era o satélite. O
  BDQueimadas (um satélite só) não tem a quebra.
- **Card "Território" + uso do solo (migration 347)**: para QUALQUER
  recorte (Acre, município, esfera, UC) mostra área total, desmatado
  até o "Até" e floresta que resta (mesma `pfdCobertura` do saldo —
  nunca outra conta), com minimapa em SVG (`pfdMiniMapaSVG`, contorno
  simplificado de `painel_recorte_geo(escopo)`, SECURITY INVOKER,
  pedido UMA vez por recorte e cacheado na página). O que a área
  desmatada VIROU vem do **TerraClass** (INPE/Embrapa, WFS
  `TerraClass:tc_transicoes_ac_amz_v6`, bienal 2008–2024): qualifica
  exatamente o polígono que o PRODES marcou, por isso é a fonte certa
  aqui — o MapBiomas é outra metodologia e nunca é somado.
  `terraclass_classes` = legenda OFICIAL (GetLegendGraphic do raster
  2024), com `grupo`; `terraclass_mun` por ano × município × classe,
  carregada por `terraclass_solicitar()` → `terraclass_coletar(1)`
  repetido (pg_net, uma resposta por vez; confere `numberReturned =
  totalFeatures` antes de gravar). Acre = soma dos 22 (cobertura
  99,6–100% da área oficial). `pfdUsoSolo` usa o ano TerraClass mais
  próximo ANTES do "Até" e diz quando o "Até" é anterior a 2008. **UC
  ainda não tem uso do solo** (exige junção espacial) — a tela diz
  isso, nunca mostra o número do estado. Paleta dos 5 usos validada no
  `validate_palette.js` (pastagem #B45309, capoeira #65A30D,
  agricultura #7C3AED, urbano #BE185D, outros #0284C7). Capoeira segue
  contando como desmatada (PRODES = floresta primária).
- **Uso do solo por UC (migration 348, `terraclass_uc`) é calculado
  FORA do banco**: `scripts/terraclass_uc.py` no workflow
  `.github/workflows/terraclass-uc.yml` (manual + mensal, dia 6). Baixa
  do WFS só os polígonos que foram USO em algum ano (filtro CQL tira os
  que são natural em todos os anos — sem isso, um polígono de floresta
  sozinho tem 2,1 MB), paginado de 500 em 500 com conferência de total
  (paginação inconsistente = nada gravado), corta pelo limite da UC e
  mede área GEODÉSICA (pyproj.Geod = mesma medida do
  `ST_Area(geography)`). Grava só os totais pela API de gerenciamento
  com o `SUPABASE_ACCESS_TOKEN` que o deploy já usa — nenhuma chave
  nova, nada no frontend. `--autoteste` (dado sintético, sem rede) roda
  antes de qualquer gravação. Esfera/"todas as UCs" somam as UCs — UC
  sobreposta conta a área comum em cada uma (a tela diz). UC ainda não
  processada diz isso, nunca herda o número do estado. Modo `d2007` do
  mesmo workflow mede o acumulado 2007 etapa por etapa (area_km do INPE
  × área geodésica × depois de make_valid × união × soma das
  interseções com os 22 municípios) — é a investigação dos +1,4%, sem
  gravar nada.
- Guarda: `tests/painel-fogo-desmatamento.test.js` (38), inclusive
  página sem rolagem lateral em 390px.
- `pwa/sw.js`: frota 112 → 113 (`js/layout.js` está no shell do Frota).

## Regra do sistema — alertas e focos no Mapa das UCs (29/12/2026)
`js/mapa-alertas-tema.js` (`alt`): dados, filtros e painel do Catálogo. `js/mapa-alertas-resumo.js` (`ars`): resumo à direita, na moldura do painel do imóvel.
- **Desmatamento, degradação e focos nunca somados**, cada um com o seu período. FIRMS e BDQueimadas veem o mesmo fogo: lado a lado, nunca num total.
- **Três respostas para "onde"** (`altOnde`): dentro das UCs do mapa, em UC que não está no mapa, fora de qualquer UC. O mapa abre só com as estaduais, e foco em UC federal não é "fora de UC".
- **Dia sem dado não vira zero**: a série cobre só o período carregado, e a do DETER para na última imagem publicada. Consulta que falha diz que falhou (`_alt.erro`).
- `_filtrarAlertas()` e `_filtrarFocos()` são a única definição do que está no mapa (desenho, legenda e resumo).
- **BDQueimadas no mapa sai de `alertas_ambientais`** (tipo `queimada`): em `focos_calor` ficam só os últimos dias dele, para o cruzamento de campo.
- O resumo é lido com o mapa em uso: sem véu, clicar no mapa não o fecha. Dá lugar a imóvel, alerta e "Neste ponto" e volta depois; só o ✕ grava que a pessoa não quer (`siguc_resumo_alertas`).
  No celular não abre sozinho. Painel novo que descreva o mapa segue a mesma regra.
- Gráfico: desmatamento #166534, degradação #92400E, foco #EA580C. Nunca #166534 com #DC2626: indistinguíveis para daltônico.
- Coleta diária, troca de satélite e recarga de um período: ver "linha do tempo do mapa lê o banco, nunca constante". O mapa mostra todos os satélites do FIRMS; a série de anos, um VIIRS por vez.
- Guardas: `tests/mapa-resumo-painel.test.js` (9), `tests/mapa-recorte.test.js`; dados inventados em `tests/fixtures/mapa-alertas.js`.

## Regra do sistema — relatório "CAR na UC" (DEUC › CAR nas UCs, migration 350)
Aba "CAR na UC" em `pages/relatorios.html` (a página ganhou abas; a
"Visão geral" é o conteúdo antigo, intacto). Lista os imóveis do CAR que
se sobrepõem a uma UC: nº, situação, classe, tipo, titular, área na UC,
zonas de manejo atingidas e pontos de atenção. Focos, DETER e PRODES são
opcionais. Sem mapa (pedido do usuário). Exporta PDF (timbre), Excel
(ExcelJS) e CSV, que usam a mesma lista de colunas (`carucColunasExportacao`).
- **Decisões do usuário**: geometria do CAR **AO VIVO** do WFS do SICAR
  (`/api/car-proxy`, o mesmo do mapa); a planilha `car_dados_locais` só
  complementa. **CPF/CNPJ sempre mascarado**. Acesso: todo o grupo
  Gestão (`pode_ver('monitoramento')`, o mesmo gate do menu).
- Cálculo em `js/car-uc-relatorio.js` (funções `caruc*`, puras onde
  dá); exportação em `js/car-uc-relatorio-export.js`, carregada só ao
  exportar. Ela reaproveita os primitivos de `js/agua-relatorio-pdf.js`,
  como o `rh-relatorio-pdf.js` já faz.
- **Máscara no SERVIDOR** (`car_mascarar_documento`): o número inteiro
  nunca chega ao navegador. `car_relatorio_uc_cadastro` grava **uma linha
  por imóvel devolvido** em `lgpd_acesso_dado_terceiro`, com as colunas
  novas `origem = 'relatorio_car_uc'` e `uc_id`. Só são enviados os
  códigos que de fato caem na UC: mandar código a mais registraria acesso
  a titular que o relatório nem mostra (o teste trava isso). ROPA
  TRAT-013 e RIPD do CAR v1.2 atualizados.
- **Interseção em turf com `bboxClip` antes de `intersect`**: a UC
  inteira contra cada imóvel seria lenta demais (a Chico Mendes tem 10
  mil vértices). Medido: 2.000 imóveis em 0,4 s.
- **Zonas**: o arquivo `data/uc_zonas_acre.geojson` casa pelo **CÓDIGO
  da UC** (`CARUC_ZONAS_ARQUIVO_UC`), nunca pelo nome. O "São Francisco"
  do arquivo é a APA Igarapé São Francisco (UC-012), não a FLONA. UC fora
  do arquivo usa as camadas "… - Zoneamento" / "… - Zona de Amortecimento"
  do Mapa (`camadas_mapa.uc_id`). Hoje, 7 UCs têm zonas internas:
  Antimary, Chandless, Rio Gregório, Mogno e Rio Liberdade (arquivo),
  mais ARIE Japiim-Pentecoste e APA Lago do Amapá (camadas). A APA
  Igarapé São Francisco só tem zona de amortecimento. UC sem
  zoneamento **diz isso**, nunca mostra tabela vazia. O usuário está em
  busca dos zoneamentos oficiais que faltam; ao chegar, basta subir como
  camada com o `uc_id` certo (sem código novo).
- ⚠️ Duas camadas "Zona de Amortecimento" (ARIE e FE Rio Liberdade)
  contêm feição de zoneamento, não buffer. Só são usadas para imóvel que
  NÃO toca a UC, então não contaminam a lista principal. Vale corrigir a
  camada na origem.
- Enquadramento por categoria (SNUC): proteção integral = conflito;
  RESEX/RDS/FLONA/FLOE = verificar (CAR PCT esperado, IRU indica área a
  regularizar); APA/ARIE/RPPN/MONA/RVS = admitido. Por zona: o código
  decide; sem código, palavra de proteção é testada ANTES da de uso
  ("Uso Restrito" é proteção).
- **Focos** = mesma definição de `vw_focos_linha_tempo`, via
  `focos_linha_tempo_em(geom)`. Existe à parte porque a view não expõe
  geometria e o planner NÃO empurra `ST_Intersects` para dentro do UNION
  ALL (medido: 33 s × ~1 s com o GIST de cada ramo). Mudou a regra da
  view → mudar a função junto. `car_relatorio_uc_ambiental` aceita até
  150 imóveis por chamada (pior caso: 3,7 s); o cliente manda 80.
- **PRODES** via `/api/prodes-proxy` em quadrantes de 0,25°: quadrante
  que bate no teto de 2000 feições (ou falha) divide em 4, até 3 níveis.
  O que continua falhando vira aviso na tela e no PDF, nunca zero
  silencioso. "Após o marco" = anos PRODES ≥ 2009 (o ano PRODES vai de
  agosto a julho).
- **Filtros e classificações** (migrations 351/351b/351c), pedidos
  depois da 1ª entrega:
  - **Titular com mais de um CAR**: o banco agrupa (`titular_grupo`,
    número válido só naquela chamada, numerado pelo menor `cod_imovel`,
    nunca pela ordem do documento; + `titular_cars_estado`). O documento
    nunca sai do servidor, nem como hash: o espaço de CPF é pequeno o
    bastante para qualquer hash fixo ser revertido. **Por isso a lista
    vai numa chamada só** (limite 10.000; medido 2,6 s): em lotes, cada
    lote teria o seu "Titular 1". ⚠️ A 351 falhava em TODA chamada
    (`min(cod_imovel)` ambíguo com a coluna de saída do RETURNS TABLE,
    42702) — achado pelo teste como usuário autenticado logo após
    aplicar; 351b corrige. Em PL/pgSQL com RETURNS TABLE, qualificar
    SEMPRE a coluna.
  - **Homônimo** (mesmo nome normalizado, outro documento) é "verificar",
    nunca "mesma pessoa". **Possível fracionamento** = mesmo CPF com 2+
    imóveis de até 4 MF somando mais de 4; **CNPJ fica de fora** (o
    maior titular do Acre tem 4.030 CARs, órgão de assentamento).
  - **Quanto está na UC**: integral ≥ 95%, majoritário ≥ 50%, parcial ≥
    10%, borda < 10% (quase sempre erro de divisa).
  - **Sobreposição entre CARs** na área analisada, a partir de 0,1 ha,
    por varredura ordenada pelo x mínimo (2.000 imóveis e 11 mil pares
    em 0,6 s).
  - **Prioridade** (Alta/Média/Baixa) com o MOTIVO escrito ao lado:
    Alta = (proteção integral OU zona de proteção) COM (PRODES após 2008
    OU DETER) — só existe se esses dados foram pedidos; Média = CAR em
    PI, zona de proteção, IRU em UC de domínio público, inscrição após a
    criação, fracionamento, classe Vermelho ou sobreposição com outro
    CAR.
  - Classificações que dependem do CONJUNTO (titular, homônimo,
    fracionamento) são calculadas sobre o relatório inteiro ANTES do
    filtro (`carucEnriquecer`) — filtrar nunca muda o que um imóvel é.
  - Filtros: definição única em `CARUC_FILTROS`; cada select conta
    **dentro dos outros filtros** (facetas) e só mostra opção que existe.
    Resumo, tabelas e **exportação seguem o recorte** (decisão do
    usuário), com os filtros escritos no PDF/Excel e `_filtrado` no nome
    do arquivo.
- **Inscrito entre** (21/12/2026, pedido do dono): período da data de inscrição no CAR, guardado em
  `_carucFiltro.inscrito` como `'AAAA-MM-DD|AAAA-MM-DD'` (um lado pode ficar vazio). Regra única `carucNoPeriodo`
  (sem data de inscrição = fora); atalhos `carucPeriodoAtalho` (último mês, 3/6/12 meses, ano corrente). Não entra em
  `CARUC_FILTROS` (não é lista), mas recorta junto (as facetas contam dentro do período), vira chip e vai escrito no PDF
  e no Excel (`rel.filtros`). Link: `relatorios.html?uc=<id>&inscrito_de=…&inscrito_ate=…#car`.
- **Resumo clicável** (3ª rodada, pedido do usuário): todo número de
  card do resumo (KPIs, Titulares, Prioridade, Quanto está na UC,
  Município, Situação, Classe, Tipo, Tamanho, Zonas) é um atalho para o
  MESMO `CARUC_FILTROS` — nunca um filtro paralelo. Atributos montados
  por `_carucClic(chave, valor, n)` (`role=button`, `tabindex`,
  `aria-pressed`, `data-fk/fv/n`); clique delegado em `#caruc-conteudo`
  (+ Enter/Espaço). Clicar liga o filtro, rola até a relação
  (`#caruc-tabela-card`, suave salvo "reduzir movimento") e foca o
  título; clicar de novo DESLIGA, sem rolar. **Invariante travada por
  teste: o número mostrado = linhas depois do clique** — por isso
  situação/classe/tipo/faixa passaram a contar TODOS os imóveis (UC +
  ZA), como o filtro. KPI cujo número não é contagem de imóvel (nº de
  titulares, nº de focos) leva a contagem de imóveis em `data-n`.
- **Agrupar por titular** (`carucAgruparPorTitular`/`carucGrupoRotulo`,
  pelo `titular_grupo` do banco): liga sozinho com o filtro "Mais de um
  CAR nesta UC" ou "Possível fracionamento"; a caixa "Agrupar por
  titular" sobrepõe a escolha automática até limpar os filtros. Grupo
  maior primeiro; imóvel sem titular na planilha fica num bloco final.
  Exportação segue: CSV na ordem agrupada, PDF com linha de cabeçalho
  por titular, Excel com aba "Titulares" a mais, e "Agrupado por
  titular" entre os filtros escritos.
- **Mapa por titular + CARs fora da UC** (4ª rodada, migration 356,
  `js/car-uc-mapa.js`): com "Agrupar por titular" ligado, todo titular
  com **2 ou mais** CARs no recorte ganha, logo abaixo do cabeçalho do
  grupo, o quadro da UC (limite + zonas) com os polígonos numerados
  EXATAMENTE como as linhas da tabela (`.caruc-pino`; o PDF ganha a
  coluna "Nº no mapa"). Fonte única do desenho: o PDF rasteriza o
  MESMO SVG da tela (`carucMapaSvgParaImagem`), nunca outro layout.
  - **Fundo escolhido na consulta** (Satélite × Sem fundo), vale para
    tela E PDF. Satélite = **Esri World Imagery** montada em canvas
    (Web Mercator, a mesma projeção do vetor). O híbrido do Google do
    Mapa das UCs NÃO serve: sem CORS o canvas fica contaminado e não vai
    para o PDF. Falhou o satélite → mapa sem fundo + aviso, nunca some.
    Crédito da imagem na tela e nas notas do PDF.
  - **CARs do mesmo CPF/CNPJ fora da UC**: caixa na consulta, desmarcada
    por padrão (registra acesso a mais titulares). `car_relatorio_uc_fora`
    recebe a MESMA lista do cadastro e numera os titulares do mesmo jeito
    (dense_rank pelo menor `cod_imovel`) — o `titular_grupo` casa sem o
    documento sair do servidor. Só titulares com 2+ na lista; CPF E CNPJ
    sem teto (decisão do usuário; o maior CNPJ devolve 4.027 linhas em
    0,4 s). Log LGPD por imóvel (`origem = relatorio_car_uc_fora`) na
    MESMA instrução que devolve a lista (CTE com INSERT). Geometria
    via WFS do SICAR por `cod_imovel IN (...)` em lotes de 60. Aparecem
    no 2º quadro (Acre inteiro — um CAR em outro município deixaria a UC
    minúscula num quadro só) como F1, F2… e numa sub-lista própria;
    **nunca entram em total nenhum da UC**. Tela e PDF listam até 30 por
    titular; a lista completa vai na aba "Fora da UC" do Excel.
  - **Três quadros, não um** (5ª rodada, relato do usuário com o PDF da
    FE do Afluente): na escala da UC inteira um CAR de ~50 ha ocupa 2–3
    px e some atrás do próprio número — o PDF mostrava só bolinhas. O 1º
    quadro agora é ZOOM nos CARs do titular (bbox deles + folga, lado
    mínimo `CARUC_MAPA_ZOOM_MIN_GRAUS` ≈ 2,2 km), o 2º é a UC inteira
    com um retângulo marcando a área ampliada, o 3º o Acre (só com CARs
    de fora). Contorno com borda escura por baixo; o número fica DENTRO
    do polígono quando cabe e AO LADO, com linha guia, quando não cabe —
    nunca cobre o desenho. Na tela a caixa dos mapas é `sticky` com a
    largura VISÍVEL do card (`_carucAjustarMapaBox`): a linha do mapa
    mede a largura da tabela larga, e o 3º quadro ficava fora da tela.
  - **Tabela do PDF é de LEITURA, não de dados** (`_carucPdfColunas`/
    `_carucPdfNota`): 11 colunas com largura fixa — Nº, CAR, Imóvel,
    Município, Situação/classe, Tipo, Área (ha · %), Zonas, Inscrição,
    Ambiental (focos/DETER/PRODES numa coluna só, só se pedidos),
    Prioridade — e o texto longo (motivo, atenção, sobreposição) numa
    linha própria de largura inteira abaixo de cada imóvel. Agrupado,
    titular/CPF/CARs ficam só no cabeçalho do grupo. Eram ~25 colunas e
    o "Motivo da prioridade" virava uma letra por linha. Excel e CSV
    seguem com TODAS as colunas separadas (`carucColunasExportacao`).
  - ⚠️ `apply_migration`/`execute_sql` do MCP do Supabase **travam
    (timeout de 60 s) em UPDATE de dado** — a função entrou por
    `apply_migration` só com o DDL; o `UPDATE lgpd_tratamentos` (nota
    no ROPA TRAT-013) está no arquivo da 356 mas ficou PENDENTE de rodar
    à mão no SQL Editor. Com TRUNCATE/UPDATE no corpo, a migration
    inteira não aplicava.
- ⚠️ **`--verde-c` NÃO existe em `css/global.css`** (lá é `--verde-claro`),
  apesar de ser o nome usado no design system deste arquivo. Usado
  numa página, dá cor transparente em silêncio: a aba ativa, a barra de
  progresso e o contador do botão de filtros ficavam invisíveis. A
  guarda compara a cor calculada.
- ⚠️ **`.main-content` é item flex com `min-width:auto`**: uma tabela
  larga fazia a PÁGINA inteira rolar de lado no celular (1.410px em
  390px), mesmo dentro do `.table-wrap`. Corrigido com `min-width:0`
  só nesta página; a guarda de 390px pega a volta.
- **Situação ATUAL vem do SICAR ao vivo, nunca da planilha** (17/10/2026):
  `carucSituacaoAtual(l, p)` (e o espelho `_relSituacaoAtual` em
  `js/relatorio-car.js`, relatório do imóvel pelo Mapa — mudou num, muda no
  outro). `car_dados_locais` é um retrato de ago/2025 e NÃO tem nenhum
  cancelado: numa amostra de 3.000 cancelados do WFS, 992 ainda constavam
  "Ativo"/"Pendente" nela — o relatório mostrava "Ativo" com o motivo do
  cancelamento ao lado, ou escondia o cancelamento. A planilha só completa o
  que o WFS não trouxer (inclusive na lista "Fora da UC", que agora pega a
  situação na mesma consulta que baixa os polígonos).
- **`data_atualizacao` do SICAR NÃO é a data do cancelamento** (revisto em 20/12/2026). O SICAR não publica data
  de cancelamento (12 atributos na camada). Em 04/12/2026 um reprocessamento alterou 923 registros no mesmo
  milissegundo e 27.484 (43% do Acre) depois disso — CAR cancelado em 2017 passou a mostrar 2026. A tela diz sempre
  "Cancelado · última atualização no SICAR em …", nunca "Cancelado em". A data de cancelamento confiável passa a ser
  a OBSERVADA pela foto diária do SICAR (`docs/car/plano-alerta-car-novo.md`, Fase 1), só para as UCs estaduais.
- ⚠️ **O SICAR não responde a servidor fora do Brasil** (20/12/2026): o proxy `/api/car-proxy` na região padrão da Vercel
  (`iad1`, EUA) devolvia 502 "fetch failed" — a camada do CAR no Mapa e o relatório "CAR na UC" estavam sem dados — e o runner
  do GitHub também não conecta. O banco (`sa-east-1`) alcança. Por isso o `vercel.json` fixa **`"regions": ["gru1"]`** (São
  Paulo) para as funções da Vercel. Nunca tirar; função nova que fale com o SICAR roda no Brasil.
- **SICAR em manutenção = `api/_sicar-pagina.js`, no proxy** (25/12/2026): a página da Dataprev traz sempre os textos "Acesso negado" e
  "Manutenção"; o que vale é o `<body>` (`data-event` + `data-url`), nunca a palavra. O proxy devolve 503 `{tipo, previsao, error}`,
  lido pelo aviso (`js/api-monitor.js`), pelo relatório, pelo Mapa e pela coleta diária. Resposta de erro do proxy sai `no-store`.
  Saúde do Sistema pede 1 imóvel ao SICAR (proxy no ar não é SICAR no ar): sozinha, no máximo a cada 5 min; o botão consulta na hora.
  Guarda: `tests/sicar-manutencao.test.js`.
- **Leitura do WFS do SICAR (conferida em 20/12/2026)**: paginação sem `sortBy` é estável (ordem do identificador
  interno; 7.425/7.425 distintos); a contagem certa é `totalFeatures` do JSON — `resultType=hits` (XML) para em
  10.000; página de 1.000 com polígono ≈ 740 KB. No `CQL_FILTER` o `BBOX(geo_area_imovel, …)` é **lat, lon**
  (EPSG:4674) — em lon/lat devolve zero sem erro; o `BBOX=` do pedido é lon/lat. No Mapa as páginas vão 3 por vez
  com uma repetição por página (`_carBaixarPaginas`).
- **Embargos ambientais (migrations 360/360b)** — mesmas fontes do Selo
  Verde AC (CSR/UFMG, `csr.ufmg.br/mappiadb/api/run/327`). `embargos_ambientais`
  (IBAMA + IMAC; ICMBio previsto, arquivo público não localizado), SEM nome,
  CPF/CNPJ do embargado nem nome do imóvel — o vínculo é geométrico ou pelo
  nº do CAR. Carga FORA do banco: `scripts/embargos_carga.py` +
  `.github/workflows/embargos.yml` (semanal, e roda no push que muda o
  script — é como se testa de uma branch). IBAMA = CSV nacional de ~210 MB
  (dados abertos, sem nº do CAR → só sobreposição); IMAC = 1 ZIP de shapefile
  por ano em `imac.ac.gov.br/fiscalizacao-autuacoes/` (traz `COD_CAR` →
  casa também pelo número). Upsert por (fonte, chave) e limpeza só no fim:
  fonte que falha nunca esvazia a tabela; `embargos_cargas` registra cada
  tentativa e a tela diz de quando é cada fonte ("sem carga" nunca vira
  "sem embargo"). ⚠️ Ler o CSV do IBAMA direto do fluxo de rede quebrou
  ("I/O operation on closed file") — baixar para disco antes. ⚠️ Os dois
  domínios são recusados pelo proxy das sessões de desenvolvimento (o banco
  e o GitHub Actions alcançam). Regra igual nos dois relatórios:
  `carucEmbargosDoImovel` (CAR na UC) e `_relEmbargos` (relatório do imóvel
  do Mapa) — mudou num, muda no outro. Embargo VIGENTE = ponto de atenção
  e motivo de prioridade (dano na Alta, também na Média). Consulta
  `car_embargos_busca` (retângulo OU nº do CAR); `car_embargos_bbox` (360)
  foi removida (DROP no SQL Editor, 18/10/2026).
- Selo Verde AC (`seloverde.sema.ac.gov.br/consultar-car/`): o relatório por
  CAR é protegido por captcha (`cap.js`, `/imagery/get_by_car_unificado.php`)
  — NÃO é fonte automatizável; usamos as fontes abertas que ele cita.
- Guarda: `tests/car-uc-relatorio.test.js` (29). Página real com stub,
  PDF/Excel/CSV gerados de verdade, e guardas conferidas por
  contrafactual (reprovam sem a correção).
- Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — CAR na UC: inscrições por ano e pedido ao IMAC (migration 368, 25/11/2026)
Extensão da aba "CAR na UC" (`pages/relatorios.html`) + aba nova "Solicitações ao
IMAC". Fonte única: `js/car-uc-cancelamento.js` (regra, modelo, PDF, acompanhamento);
agregação do quadro em `js/car-uc-relatorio.js` (`carucSerieInscricoes`/`carucSerieSVG`).
- **Quantos CARs por situação e por data**: quadro "Inscrições no CAR por ano e
  status" (ano da inscrição × status SICAR ao vivo, linha da criação da UC, coluna
  "Cancelados no ano" pela data da última atualização no SICAR). Números clicáveis =
  filtros `status` e `ano_inscricao` de `CARUC_FILTROS` (o mesmo invariante do resumo).
  Paleta validada no `validate_palette.js` (Ativo #2563EB, Pendente #D97706, Suspenso
  #9333EA, Cancelado #BE123C). Um ponto de teclado por ANO (`data-gt-ponto`).
- **Decisões do usuário**: destinatário IMAC; assina o(a) gestor(a) da UC (nenhuma UC
  tem `gestor_id` — o nome/cargo de quem assina vai no pedido, sugerido pelo usuário
  logado); acompanhamento no sistema; o Jurídico revisa a fundamentação.
- **Nunca pedir cancelamento para tudo** (`carucDossieTipo`, trava repetida no banco
  para APA/ARIE/RPPN/MONA/RVS): proteção integral ≥ 95% = cancelamento; parcial ou
  borda (< 10%) = retificação de perímetro; RESEX/RDS/FLONA/FLOE com IRU ≥ 50% =
  retificação (adequar a PCT ou excluir a área; sem isso, cancelamento); PCT em
  domínio público, CAR já cancelado, imóvel só na ZA e categoria que admite
  propriedade privada = sem pedido.
- **Texto jurídico no banco, versionado** (`car_fundamentacao_modelos`, hash gerado,
  editar = versão nova). Nasce MINUTA com marcas `[CONFERIR …]` onde o artigo não foi
  confirmado; `car_modelo_validar` recusa enquanto houver marca, e o PDF de modelo não
  validado sai com faixa vermelha de MINUTA. Nunca gerado por IA. Placeholders
  `{{...}}` preenchidos por `carucPreencherModelo` — campo sem valor vira "—".
- **Fatos congelados**: `snapshot` (área, %, zonas, ZEE, PRODES/DETER/embargos,
  situação SICAR, geometria simplificada do imóvel) + texto final em
  `fundamentacao_texto`. O dossiê **não leva nome nem CPF/CNPJ do titular** (o nº da
  inscrição basta para o IMAC). PDF em bucket privado `car-dossies` **sem UPDATE nem
  DELETE**; SHA-256 do arquivo em `pdf_sha256` (`car_solicitacao_registrar_pdf`, uma
  vez só). Mapas e bibliotecas são preparados ANTES de pedir o protocolo — o que
  pode falhar devagar não deixa pedido órfão. PDF que não chegou a ser guardado:
  arquivar e emitir outro.
- **Fluxo** (desde a migration 388 o acompanhamento é no Painel do Gestor › Demandas ao IMAC, ver seção própria; o texto
  abaixo descreve a regra original, hoje espelhada pela demanda) (`car_solicitacao_mudar_status`): emitido → enviado ao IMAC (nº do
  ofício obrigatório) → declarante notificado → deferido/indeferido/retificado
  (decisão descrita); aberto → arquivado. Um pedido aberto por CAR+UC (índice único
  parcial). Histórico em `car_solicitacoes_imac_historico`; trilha de auditoria (269)
  nas duas tabelas. "Conferir situação no SICAR" grava a situação ao vivo; CAR que
  aparece cancelado avisa quem emitiu, mas o status do pedido só muda por decisão
  registrada.
- Escrita só por RPC SECURITY DEFINER (`pode_editar('monitoramento')`); leitura
  `pode_ver('monitoramento')`. Log LGPD `origem = dossie_car_imac`; ROPA TRAT-013.
- Guarda: `tests/car-uc-cancelamento.test.js` (8 — regra, os 3 modelos REAIS da
  migration sem `{{` cru, snapshot sem titular, PDF sem titular e com MINUTA/SNUC,
  hash = SHA-256 do arquivo baixado, aba de acompanhamento). O teste "todo número
  clicável" de `tests/car-uc-relatorio.test.js` ganhou tempo e `reducedMotion`
  (mais alvos com o quadro novo).
- Pendente (dado humano): Jurídico resolver os `[CONFERIR …]` e validar os 3
  modelos; cadastrar o gestor das UCs (`unidades_conservacao.gestor_id`).
- Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — Demandas ao IMAC no Painel do Gestor (migration 388, 25/12/2026)
Pedido do dono: acompanhar TODA demanda enviada ao IMAC (não só o dossiê do CAR) e ligar o CAR cancelado no SICAR ao
pedido de origem, porque o IMAC pode nunca responder oficialmente. Decisões: prazo padrão **30 dias**; CAR cancelado visto no
SICAR passa a demanda a **"atendido_sicar" sozinho**; organização por **assunto** (CAR, alertas, ocorrências, embargos,
projetos de análise, outro); os outros departamentos entram depois. Proposta aprovada no artifact "Demandas ao IMAC — proposta".
- **Banco**: `imac_demandas` (protocolo IMAC-AAAA-NNNN, assunto, tipo de documento, situação rascunho → enviado → em_analise →
  respondido / conferir_sicar / atendido_sicar → concluido / arquivado, prazo, ofício, resposta), `imac_demanda_vinculos`
  (car | alerta | ocorrencia | embargo | projeto; rótulo montado no banco; `sicar_no_envio`/`sicar_visto`), `imac_demanda_eventos`
  (linha do tempo, só inclusão), `imac_car_situacao` (CAR fora das UCs da foto). Leitura `pode_ver('monitoramento')`, **escrita
  só por** `imac_demanda_salvar(p)` e `imac_demanda_acao(id, ação, p)` (enviar, em_analise, reiterar, responder, concluir,
  confirmar_sicar, descartar_sicar, arquivar, reabrir, nota) — regra e textos mínimos no banco; a tela (`js/imac-demandas.js`)
  só repete rótulo, prazo e "próximo passo". Leitura da tela: `vw_imac_demandas` e `imac_demanda_detalhe(id)`.
- **Cobrança = evento da mesma demanda** (reiteracoes + 1, prazo recomeça), nunca demanda nova. Resposta "pede complemento"
  deixa reenviar. Concluir sem resposta oficial (atendido/conferir) exige texto. Datas no futuro são recusadas.
- **Documentos** no bucket privado `imac-documentos` (`<demanda_id>/<uuid>.ext`, SHA-256 do navegador, conferido em
  `storage.objects`; sem UPDATE/DELETE).
- **Dossiê do CAR na UC vira demanda** por gatilho (`trg_imac_dossie_ins`; PDF copiado ao ser guardado) e as ações da demanda
  espelham o status antigo do dossiê (`_imac_espelho_car`). `car_solicitacao_mudar_status` agora só recusa (o acompanhamento é no
  Painel). Os 4 dossiês de 2026 entraram como rascunho (emitido ≠ enviado).
- **SICAR**: `imac_sicar_conferir()` roda no fim de `car_sicar_pos_processar` (também na linha de base): compara o estado atual
  do CAR (foto diária; fora das UCs, `imac_car_situacao`, preenchida por `scripts/car_sicar_foto.py` pela lista
  `imac_car_codigos_fora()` → `imac_car_situacao_registrar`) com o do envio. Cancelamento de TODOS os CARs de um pedido de
  cancelamento ⇒ `atendido_sicar` com o evento "cancelado entre X e Y"; outra mudança relevante (cancelado em outro tipo de
  demanda, polígono ou tipo do imóvel mudou) ⇒ `conferir_sicar` (o gestor confirma ou descarta com motivo). CAR já cancelado
  no envio não conta como atendimento. Aviso no sino uma vez por mudança. Consulta `vw_imac_cancelamentos_observados` = CAR
  cancelado observado + o pedido de origem (ou "sem pedido da SEMA").
- **Prazos**: `imac_prazos_rotina()` (pg_cron `imac-prazos-diario`, 11:17 UTC) avisa responsável e gestor da UC 5 dias antes e
  no vencimento, uma vez por prazo (`meta.ref`). Avisos = `tipo 'sistema'`, `meta.modulo='imac'`, subtipos `imac_*`, com
  `demanda_id` (o `sino_resumo` passou a devolver) → `sinoLink` leva a `painel-gestor.html?visao=imac&demanda=<id>`.
- **Tela** (`pages/painel-gestor.html`, abas em `js/painel-gestor.js`): **Demandas ao IMAC (abre aqui) | Cancelamentos observados | Avisos**
  (`?visao=imac|cancelamentos|avisos`), as três sobre a peça comum (ver "Regra do sistema — lista de trabalho em colunas"): `js/imac-demandas-tela.js`
  (`imd*`), `js/imac-cancelamentos.js` (`can*`) e `js/avisos-tela.js` (`avi*`). CSS só do que é próprio em `css/imac-demandas.css` e `css/painel-gestor.css`.
  - **Grupo = próximo passo** (`IMD_PASSOS`/`imdPasso`, saídos de `imdProximoPasso`): Cobrar, Conferir no SICAR, Concluir, Enviar, Aguardando, Concluídas. Nunca
    uma segunda regra de situação. Janela só em "Nova demanda", "Editar" e "Quem acompanha".
  - **Avisos**: abrir marca como visto, mas só quando a PESSOA abre; o que a tela mostra sozinha não conta, e a Ajuda também não abre aviso.
- Aba "Solicitações ao IMAC" de Relatórios segue listando os dossiês e os modelos; o botão "Acompanhar" leva ao Painel.
- **Quem vê o quê (migration 389, pedido do dono)**: vê TODAS as demandas quem é super_admin ou titular vigente (ou substituto
  por `delegacoes_temporarias`) de cargo de nível `secretario`, `diretor` ou `chefe_deuc` — `imac_ve_tudo()`. Pelo CARGO, não pelo
  perfil: no cadastro ninguém tem perfil secretario/diretor/chefe_departamento (12 "gestor", 3 "super_admin"). Os demais veem só as
  demandas das UCs em que são `unidades_conservacao.gestor_id`, mais as que criaram ou de que são responsáveis — `imac_acesso()`, nas
  policies de demanda, vínculos, eventos, arquivos (`imac_pode_pasta`), na `vw_imac_cancelamentos_observados` e nas RPCs SECURITY
  DEFINER (ficha devolve NULL, ação responde "inexistente"; registrar demanda em UC que não gere é recusado). A mesma regra passou a
  valer para os dossiês do CAR na UC (`car_solicitacoes_imac`, histórico e PDF em `car-dossies`). Técnico do DEUC que não gere UC vê só
  o que criou ou de que é responsável. Tela: frase do escopo no topo (`imdEscopoTexto`) e, no formulário, só as UCs que a pessoa gere.
  Guarda: `supabase/tests/car/31_imac_por_uc.sql` (com os cargos reais, transação desfeita).
- **Quem acompanha todas as demandas (migration 390, pedido do dono)**: a chefia (`imac_chefia()` = o antigo `imac_ve_tudo` da 389)
  libera técnicos do DEUC para ver e agir em todas as demandas, como ela. `imac_ve_tudo()` = chefia OU `imac_acompanha()` (mesma
  assinatura: policies e RPCs não mudaram). Designação em `imac_acompanhantes` (motivo ≥ 10, prazo opcional, revogar com motivo, nada
  se apaga, trilha de auditoria; só leitura pelo cliente: a própria pessoa e a chefia), escrita só por `imac_acompanhante_salvar` e
  `imac_acompanhante_revogar`, lista por `imac_acompanhantes_lista()` — tudo só para a chefia. **Só lotados no DEUC ou abaixo dele**
  (`_imac_no_deuc`, por `usuario_unidades`); quem sai do DEUC perde o acesso sozinho. Quem acompanha não libera outras pessoas e é
  avisado no sino (`subtipo imac_acompanhante`). Tela: botão "Quem acompanha" ao lado da frase do escopo (só chefia) e frase própria
  para quem acompanha; leitura da tela por `imac_minha_visao()`. Guarda: `supabase/tests/car/32_imac_acompanhantes.sql`.
- **Registro no SEI (migration 393, pedido do dono)**: campos próprios `imac_demandas.sei_processo` (formato livre por instalação:
  algarismos, ponto, barra e hífen, terminando em `/AAAA-DV`) e `sei_documento` (só algarismos, 5–12), com quem/quando registrou;
  escrita só por `imac_demanda_sei(id, processo, documento)` (mesma permissão das ações; vazio apaga; cada mudança vira evento). O
  antigo "Ofício ou SEI" virou só "Ofício". Tela: passo "Registro no SEI" no formulário, seção no detalhe (copiar, corrigir), linha na
  lista e filtro "Sem registro no SEI" (abertas sem processo). Regras em `imdSeiProcessoOk`/`imdSemSei` (`js/imac-demandas.js`). Janelas sobre a gaveta usam
  `.modal-overlay.imt-ov` (z 300; a gaveta é 250). **Integração com o webservice do SEI** (gerar processo e documento direto no SEI) ainda não existe: depende do cadastro do
  SIGUC como sistema pelo administrador do SEI do Estado (ver PROGRESSO.md). Guarda: `supabase/tests/car/33_imac_sei.sql`.
- Guardas: `supabase/tests/car/30_imac_demandas.sql` (9 passos, produção em transação desfeita) e `tests/imac-demandas.test.js`
  (18; contrafactual conferido); `python scripts/car_sicar_foto.py --autoteste`. Sem mudança em `pwa/sw.js`.

## Regra do sistema — lista de trabalho em colunas (peça comum, 27/12/2026)
`js/lista-detalhe.js` + `css/lista-detalhe.css` (prefixo `imt`): filtros, lista agrupada e detalhe com UM botão principal. Usada por Demandas ao
IMAC, Cancelamentos, Avisos, Pesquisas, Conferência e Laudos da Água, na Frota por Viagens, Abastecimentos, Manutenção, Tarefas e Solicitar, e por Validação de
Campo, Validação de Ninhos e Equipamentos do Biomonitor; as próximas telas e como converter estão em `docs/visual/plano-listas.md`.
- **A tela diz o quê, a peça diz como.** A tela declara `def` (campos de filtro, busca, ordem), linha, detalhe e ações em `imtCriar({...})`. Largura, gaveta,
  contagem dos filtros, fixar, preferências, Esc, foco e a pergunta antes de descartar ficam só na peça: nunca repetir numa tela.
- **1º campo da `def` = o grupo**: o que fazer, ou de quem é a vez. Cada item cai em um grupo só. O número de cada filtro = as linhas depois do clique.
- **Ação = `tela.formulario(...)` dentro do detalhe**; `imtJanela` só para cadastro novo e listas de apoio. Um botão amarelo (`.imt-btn-ouro`) por vez, nenhum na lista.
- **O detalhe é UM elemento, MOVIDO** entre a coluna e a gaveta no `<body>`: refazer ao trocar de largura apagaria o formulário. Quem decide é a largura da
  ÁREA, não a da janela. `fichaLarga: true` = lista estreita e ficha larga, com `.imt-lado` (o que se confere) ao lado de `.imt-resto`.
- **Ficha própria (`propria`)**: tela com ficha pronta, usada também em outras páginas, não a refaz. A peça dá o lugar (coluna, gaveta, **Tela cheia**) e a seleção; a
  ficha confere se pode sair e chama `T.receber(id)`, `T.titulo()` e `T.terminou(id)`. Enquanto há item nela, a peça nunca o troca sozinha.
- Campo com muitas opções leva `todos` (lista suspensa); `valor` pode ser uma lista. Filtros atrás do botão: ele mostra quantos estão ligados e a lista diz "12 de 228".
- Ler de novo o item depois de uma ação: `tela.abrir(id, { manter: true })` (mesma altura, sem esqueleto). `aoDesenhar(ficha)` roda depois de cada desenho do
  detalhe (assinar fotos). Campo `soAgrupar` serve para agrupar e não vira filtro.
- **`imtJanela` também pergunta antes de descartar o que foi digitado**; janela que só pesquisa passa `{ soConsulta: true }`.
- Preferências por aparelho em `localStorage` (`siguc_imac_tela`, `siguc_canc_tela`, `siguc_avisos_tela`, `siguc_pesquisas_tela`, `siguc_agua_conferencia_tela`, `siguc_agua_laudos_tela`); fixadas são por pessoa.
- **Tela montada por `js/<tela>.js`**: `paginasDeMesa()` (`scripts/inventario-visual.js`) procura `gerarLayout('…')` também nos scripts da página. Pesquisas
  escapava do inventário e dos testes de aparência e de Ajuda por isso.
- **O que toda tela repete também está na peça** (bloco "Apoio às telas em colunas"): abas e item no endereço (`imtAbas`, `?ver=`, `?item=`), consulta sem o corte de
  1.000 linhas (`imtTudo`), gravar com aviso (`imtGravar`), abrir o seguinte da fila (`imtSeguinte`), fotos com visor (`imtFotos` + `imtAssinar`).
  - Dia digitado ou gravado é o do computador (`imtDia`), nunca `toISOString()`: depois das 19h, no Acre, ele já dá o dia seguinte.
  - UPDATE direto recusado pela RLS volta sem erro e sem linha: usar `imtMudar`, que confere o que voltou.
  - Algo não salvo fora do formulário (desenho no mapa) = `sujo()`; `formulario(...).aoFechar` desfaz o que ele abriu.
- **Frota (27/12/2026)**: `js/frota-mesa.js` (prefixo `frm`) monta a página e mostra o que é de viagem; cada tela só declara o seu (`fvg`/`fva`/`fvl` viagens,
  `fab`, `fmn`, `fta`, `fso`).
  - Aba de `frota-administrar.html` que é tela em colunas leva `janela: true`: o iframe ocupa o resto da janela e rola por dentro.
  - Variável de CSS que usa token da mesa vai no escopo de `.main-content`, nunca em `body.mesa` (lá o token não existe e a cor cai na reserva).
- **Validações e Equipamentos (27/12/2026)**: `js/validacao-campo*.js` (`vca` lista e decisão, `vcm` mapa, `vce` incêndio evitado, `vcb` animais, `vcf` buscas externas),
  `js/biomonitor-validacao.js` (`bnv`) e `js/biomonitor-equipamentos-mesa.js` (`beq`; `js/biomonitor-equipamentos.js` é do APP).
  - Situação de equipamento com monitor é da cautela: editar o cadastro nunca a grava. Posição estimada de ninho não vem escrita no formulário.
    Com monitor = cautela aberta, mesmo em manutenção; a devolução só libera o que estava `em_cautela` (migration 432).
    `data_hora_evento` é hora de Londres: fonte de fora com hora (vento) é pedida em UTC.
  - Mapa dentro da ficha: destruir antes de refazer, `ResizeObserver` para o tamanho, e em tela cheia a seção vai para o `<body>` (a animação da ficha prende o `fixed`).
- **Cadastros = `js/cadastro.js` (prefixo `cad`) sobre a peça comum (27/12/2026)**: Unidades, Usuários, Estrutura Organizacional, Administrar Brigadas, Administrar
  Biomonitor e Berçários (`uni`, `usr`, `est`, `abr`, `bam`, `ber`). Cada tela declara a lista de campos uma vez: dela saem a ficha, o formulário e o que é gravado.
  - Grava só o que mudou, e coluna que o formulário grava tem de estar na consulta (o teste confere): foi assim que editar uma brigada apagava o contrato.
    Coluna do cadastro que a pessoa não pode mudar fica travada com o motivo, nunca aceita e perdida.
  - `cadTabela` acusa a recusa da RLS, que volta sem erro. Conta e senha vão por `cadServidor` (Edge Function); senha provisória aparece uma vez, em `cadAcessos`.
  - Hora digitada = `t: 'datahora'` (hora do Acre). Campo que depende de outro = `se`. Foto de quem tem conta = `cadFotoDaConta` (vale em todos os apps).
  - Desenho da praia só é enviado se mudou (`js/admin-biomonitor-mapa.js`). Alertas de um berçário se leem na tabela `alertas_quelonios`: a view não traz o berçário.
  - **Atividade do registro de campo = o cadastro da mesa** (`atividades_campo_catalogo`, migration 435): cadastrar já libera o código no banco, e ele nunca sai de lá, porque
    pode haver registro na fila de um celular. O nome nas telas vem de `brigAtividade` (`js/brigada-atividades.js`), nunca de lista própria.
    Guarda: `bash supabase/tests/brigadas/local/rodar.sh`.
- **2ª parte dos cadastros (28/12/2026)**: Veículos e Motoristas (`js/frota-veiculos.js`, `fve`), Contratos (`js/frota-contratos.js`), Inspeções (`js/frota-inspecoes.js`), Pontos e
  Laboratórios da Água (`js/agua-pontos.js`), Plataformas de Coleta (`js/rh-estacoes.js`, `rhe`) e Questionários (`js/socio-mesa.js`, `soc`).
  - A lista abre pelo que falta resolver no cadastro (documento vencido, sem local, sem perguntas). Os prazos da Frota são os de `js/frota-mesa.js` (`frmVencendo`, 30 dias), os
    mesmos do aviso automático.
  - Campo aceita `sug()` (sugestões da lista) e `limpa(texto)` (antes de gravar). `gravar` que devolve `{ desistiu: true }` mantém o formulário aberto sem erro.
  - **Gerar acesso só aproveita conta sem dono** (`recusaDaConta`, em `supabase/functions/_shared/conta.ts`, usada por motorista e brigadista); cadastro novo com acesso próprio entra
    na lista `DONOS`. Guarda: `tests/acesso-conta.test.js`.
  - Lugar no mapa = `cadLugar`/`cadMapaLugar` (`js/cadastro-mapa.js`): coordenada digitada e alfinete são o mesmo campo.
  - Janela que grava e continua aberta chama `salvo()` do `imtJanela`, senão pergunta por mudança que já foi guardada.
  - Hodômetro e vínculo de conta só vão ao banco se a pessoa mudou: antes, salvar qualquer coisa do veículo regravava o hodômetro que os apps já tinham avançado.
  - Aba que só lê ao ser aberta tem de carregar também pelo clique direto na aba, não só pelo botão que leva até ela.
- Contraste e letra: `tests/fixtures/contraste.js`. Guardas: `tests/imac-demandas.test.js`, `tests/painel-gestor-avisos.test.js`, `tests/pesquisa-mesa.test.js`,
  `tests/frota-mesa.test.js`, `tests/validacoes-mesa.test.js`, `tests/cadastros-mesa.test.js`, `tests/frota-cadastros.test.js`, `tests/agua-pontos.test.js`, `tests/rh-estacoes.test.js` e `tests/biomonitor-admin.test.js`. Banco falso com
  memória para tela nova: `tests/fixtures/banco-falso.js` (corta em 1.000 linhas, como a API); aparência nos dois temas e larguras: `tests/fixtures/aparencia.js`.

## Regra do sistema — relatórios do mapa: moldura e cabeçalho únicos (17/10/2026)
> Desde a etapa 6 do WebGIS (20/12/2026) os mapas do relatório do imóvel CAR (laudos) e o "Imprimir" do mapa saem da folha
> cartográfica (`js/mapa-folha.js`, ver "folha cartográfica única"); o que segue abaixo sobre `js/mapa-moldura.js` vale para os
> mapas por titular do CAR na UC e para o relatório de desmatamento por zona de manejo.
Os 4 relatórios que saem do Mapa das UCs e do CAR na UC seguem um padrão só:
relatório do imóvel CAR (`js/relatorio-car.js`), impressão do mapa
(`CART.imprimir`, `js/mapa-cartografia.js`), desmatamento por zona de manejo
(`_zonasImprimir`, `pages/mapa.html`) e CAR na UC (`js/car-uc-mapa.js` +
`js/car-uc-relatorio-export.js`).
- **Moldura cartográfica = `js/mapa-moldura.js`** (fonte única, prefixo
  `mold`): norte, **barra de escala gráfica** (nunca "1:N" — só vale num
  tamanho de impressão; o meio sai na mesma unidade do total), referência
  (`moldReferencia`: Datum SIRGAS 2000, grade UTM da zona, exibição Web
  Mercator — o PROJECAO antigo dizia WGS 84/EPSG:4326, errado), legenda
  (`moldLegendaHTML`; linha branca ganha borda escura), rodapé em SVG
  (`moldRodapeSVG`) e grade UTM em SVG (`moldGradeUtmSVG`, precisa do proj4
  vendorizado; sem ele, sem grade). Mapa novo em relatório usa estas peças.
- **Cabeçalho HTML = mesma ordem do timbre em PDF**: Secretaria (negrito) /
  Diretoria / Departamento · módulo (`cab.linhaModulo`), Acre à esquerda,
  SEMA à direita com protocolo acima. Departamento lido do módulo
  `monitoramento` (`REL_CAB_MODULO`) — o campo genérico de Configurações
  estava "Conservacao", sem acento. Sem logo = espaço vazio, nunca emoji.
- **Fundo dos mapas**: satélite Esri (padrão, com crédito) ou "sem fundo",
  nos dois relatórios com mapa. No satélite o contorno do CAR vira amarelo e
  o da UC branco com traço escuro por baixo (`_relCor`) — verde-escuro some
  na floresta.
- **Impressão do mapa leva o mapa de verdade**: o próprio `#mapa` é movido
  para a folha A4 deitada (`relAbrirPreview`, página nomeada `paisagem`) e
  volta ao fechar. A versão antiga abria uma janela que não copiava o mapa e
  imprimia um aviso no lugar. Na folha os controles de baixo do Leaflet
  somem (a moldura da direita é a oficial).
- **`relAbrirPreview({titulo, modo, html, aoFechar})`** é a prévia única
  (barra Fechar/Imprimir, Esc fecha). "Abrir em nova aba" foi removido:
  abria os mapas em branco e sem DM Sans.
- **CAR na UC**: grade UTM só no quadro ampliado; legenda + referência +
  fundo + data num rodapé SVG único (`carucMapaRodapeSVG`) — a tela mostra e
  o PDF rasteriza o MESMO desenho (antes, legenda HTML na tela e uma linha de
  texto no PDF). Módulo do timbre: "Relatório CAR na UC".
- Guarda: `tests/relatorios-mapa-padrao.test.js` (5, harness
  `tests/fixtures/relatorio-mapa-harness.html`) + `tests/car-uc-relatorio.test.js`
  (29). O teste da impressão reprova a versão antiga do `CART.imprimir`.
- Sem mudança em `pwa/sw.js` (telas de mesa).

## Regra do sistema — Projetos de Assentamento no Mapa das UCs (INCRA)
Terceira seção da guia "Áreas Territoriais" (`pages/mapa.html`), abaixo de UC
e Terras Indígenas. Shapefile do Acervo Fundiário do INCRA (assentamentos
federais do AC, 110 polígonos, SIRGAS 2000), enviado por Pedro Henrique em
07/10/2026.
- **Camada estática** `data/assentamentos_acre.geojson`, no mesmo molde de
  `ti_acre.geojson` — sem tabela no banco. Gerada SÓ por
  `scripts/assentamentos_geojson.py <pasta do shapefile>` (pyshp + shapely;
  `--autoteste` sem arquivo). Versão nova do INCRA = rodar o script de novo,
  nunca editar o GeoJSON à mão.
- Lógica da seção em `js/mapa-assentamentos.js` (prefixo `pa`): liga/desliga,
  resumo (nº, área do polígono, famílias, % do Acre), filtro por modalidade
  (PA, PAE, PDS, PAF — derivada do prefixo do nome), estilo, nomes, janela,
  item de legenda (`paItemLegenda`, vale para tela e impressão) e preferências
  (`siguc_pa_estilo` + `preferencias_mapa.dados.pa`). A página só chama o módulo.
- **Duas áreas, nunca uma escolhida em silêncio**: `area_ato_ha` (do ato de
  criação, texto no .dbf) e `area_poligono_ha` (calculada). Em 10 PAs divergem
  mais de 30% (Taquari 56.951 × 9.456 ha; Santa Rosa 37.460 × 4.956 ha); a
  janela mostra as duas e avisa acima de 10%. O resumo soma a do polígono (o
  que está desenhado).
- Fase = código do SIPRA (3 criado · 4 em instalação · 5 em estruturação ·
  6 em consolidação · 7 consolidado).
- PA Porto Alonso e PA Bandeirante (Porto Acre) têm ~42% do polígono fora do
  limite do Acre de `data/acre_estado.geojson` — dado da fonte, não recortado.
- Sem dado pessoal no arquivo (só o projeto) → fora do ROPA.
- **CAR por assentamento** (18/10/2026): 3º modo da guia do CAR ("Por
  Assentamento", `carregarDadosCARAssentamento(cd_sipra)` em `pages/mapa.html`),
  mesmo caminho da carga por UC — WFS do SICAR no retângulo do PA + só o que
  toca o polígono (`turf.booleanIntersects`); "Incluir entorno" = retângulo
  inteiro (`_carPaBbox`, cache por `pa_<sipra>_<poli|bbox>`). Lista agrupada
  por modalidade (`_popularFiltroCarPA`, lê `paCarregar`). Resumo por tipo do
  cadastro (`_carPaTiposHTML`): AST = o assentamento inteiro, IRU = lotes por
  cima — a nota diz que essa sobreposição é esperada. Detalhe do imóvel mostra
  "Assentamento (INCRA)" (`_carPaAtual`; zerado ao trocar de modo e na
  consulta). Botão "Ver CARs deste assentamento" na janela do PA
  (`data-pa-car`, delegação em `js/mapa-assentamentos.js` →
  `carAbrirAssentamento`). Sem log LGPD novo: a camada mostra o mesmo dado
  público do WFS que os outros modos (nome/CPF só pela `car_consultar_local`).
  Guarda: `tests/mapa-car-assentamento.test.js` (4, página real com o SICAR
  trocado por stub montado com o próprio polígono).
- Guarda: `tests/mapa-assentamentos.test.js` (6) + harness
  `tests/fixtures/mapa-assentamentos-harness.html` (`PA_GEOJSON_URL` aponta o
  arquivo a partir do harness). Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — guia Áreas Territoriais: seções e bloco "Aparência" (18/10/2026)
Relato do usuário: "não consigo configurar cor e linha dos assentamentos". Medido a
1366×768: a coluna flex do painel ESPREMIA as seções (UC com 239 de 412 px; cabeçalho da
TI com 22 de 34), havia rolagem dentro de rolagem (`.areas-sec-body` com `max-height`
própria) e os controles de cor do PA ficavam abaixo da borda do painel.
- **Uma seção aberta por vez**, todas recolhidas no 1º uso, a última lembrada em
  `localStorage['siguc_areas_sec']` (`areasAbrir`). `.areas-sec{flex-shrink:0}` e o corpo
  sem `max-height`: **só `.mlb-dropdown-body` rola**. Não voltar a pôr rolagem no corpo.
- **Cabeçalho = chave liga/desliga + nome + nº no mapa + amostra da cor** (`sec()` em
  `_renderDropdown('areas')`). Os `#uc-toggle`/`#ti-toggle`/`#pa-toggle` MORAM no cabeçalho
  (mesmo id, mesmo handler) e a chave não abre a seção. `areasAtualizarCabecalhos()` é a
  única sincronização (chamada por `_atualizarLegendaMapa`, que toda troca de camada já chama).
- **Bloco "Aparência" único: `js/mapa-aparencia.js`** (`apBlocoHTML`), recolhido, igual nas
  3 camadas: 8 amostras (Okabe-Ito + branco p/ satélite) + "Outra…" (o próprio
  `<input type=color>` com o id de sempre), traço, espessura, opacidade, nomes, "Restaurar
  padrão" e amostra desenhada. **Não aplica estilo**: troca o valor do controle e dispara o
  evento que o handler da camada já escuta (`_aplicarEstiloUCGlobal`, `_aplicarEstiloTI`,
  `paAplicarEstilo`). Camada nova na guia = um `apBlocoHTML({...})` + `apRegistrarCamada`.
- UC tem a amostra **"Cor de cada UC"** (`ucUsarCorPropria`): `_ucCorLinha = ''`. O handler
  da UC lê essa marca — sem isso, mexer na espessura voltava tudo para uma cor só.
- Aparência aberta ⇒ painel estreito (`.mlb-estreito`, 300 px) e o mapa enquadra a camada à
  direita dele (`apAoAlternar`, `fitBounds` com `paddingTopLeft` = largura do painel).
- **UCs por tipo e nível — "Colorir por"** (`js/mapa-uc-tipos.js`, prefixo `uct`): Cada UC
  (cor individual de sempre, `_ucCoresLS`) · Grupo (PI/US) · Categoria · Esfera. Cada tipo tem cor
  editável (mesmas amostras da Aparência) e caixa de mostrar/ocultar, com contagem. **Toda cor de
  preenchimento da camada passa por `uctCor(p)`** (nunca `_ucCorNome` direto num estilo novo) e todo
  filtro de UC visível testa `uctVisivel(p)` (`_renderizarUC` e `_ucsFeaturesVisiveis`).
  **Filtros se somam** (decisão do usuário): grupo/categoria ocultos valem em qualquer modo, junto com a
  esfera — que continua no filtro de sempre (`_ucEsf*`; no modo Esfera a caixa só marca a original e
  chama `toggleUCEsfera`). UC oculta uma a uma no modo "Cada UC" segue oculta nos outros modos, com aviso.
  Legenda (tela e impressão) por tipo via `uctItensLegenda`. Preferências: `siguc_uc_colorir`,
  `siguc_uc_cores_tipo`, `siguc_uc_tipo_ocultos` + `preferencias_mapa.dados.uc_tipos`. Cores iniciais:
  PI vermelho/US azul (convenção do mapa); categoria e esfera em Okabe-Ito + vinho de Paul Tol.
  No modo por tipo, a "Mesma cor do preenchimento" da Aparência faz a borda seguir o tipo.
- ⚠️ Bug antigo corrigido junto: `_ucStatsAtualizar` usava `areaTotal` (inexistente) no quadro "Por
  esfera" — com 2+ esferas ligadas lançava ReferenceError e cortava o resto do redesenho (legenda,
  contadores). Agora usa `areaUC`.
- Guarda: `tests/mapa-areas-aparencia.test.js` (5, página REAL a 1366×768 com stub do
  supabase-js e dos plugins de CDN do Leaflet). Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — ferramentas de medição do Mapa das UCs (24/10/2026)
`js/mapa-medicao.js` (prefixo `med`), fonte única; a página só chama
`medMontar(mapaL)` em `iniciarMapa()`. Coordenada (graus + UTM SIRGAS 2000,
mesma zona/EPSG da moldura), distância (`turf.length`, haversine sem turf) e
área + perímetro (`turf.area`, "não registral"). Ideia do jurema-webgis (Cardeal
Map) — repositório sem licença, nenhum código dele. Plano em
`docs/mapa-ucs/plano-medicao-comparacao.md`.
- **Clique de medição nunca abre popup**: com a ferramenta ligada o container
  ganha `.med-ativa`, que tira o `pointer-events` de `.leaflet-interactive`
  (SVG) E do `<canvas>` do CAR (o renderer canvas trata o clique no próprio
  elemento). Desligar a ferramenta devolve o clique às camadas.
- Duplo clique conclui: `doubleClickZoom` fica desligado só enquanto mede e
  volta como estava. O 1º clique do duplo clique (< 4 px do último vértice)
  não vira vértice repetido.
- Esc/Enter/Backspace em CAPTURA no `document` e só com ferramenta ligada — Esc
  não pode também sair da tela cheia.
- ⚠️ **Bug real achado pelo teste**: o painel é redesenhado pelo próprio clique
  em "Concluir"; o Leaflet só reconhece clique de controle subindo pelos pais
  do alvo, e com o botão já fora da página o clique virava vértice novo. O
  handler da barra faz `stopPropagation()` antes de tudo. Vale para qualquer
  controle Leaflet que reescreva o próprio HTML no clique.
- `iniciarDesenho()` (projeto de análise, leaflet-draw) desliga a medição antes
  — os dois disputam o clique no mapa.
- Nada é gravado. Na impressão (`CART.imprimir`) as medições saem porque são
  camadas do mapa; a barra some.
- Ícones `crosshair`, `ruler`, `polygon` entraram em `BICON_PATHS`.
- Guarda: `tests/mapa-medicao.test.js` (5, página real; contrafactual conferido
  — sem a regra de `pointer-events` o teste do popup reprova).
- `pwa/sw.js`: brigadas 275→276, biomonitor 77→78, frota 114→115, agua 44→45,
  socio 1→2 (só `js/config.js` mudou, e ele está nos 5 shells).

## Regra do sistema — comparação de imagens no Mapa das UCs (24/10/2026)
`js/mapa-comparar.js` (prefixo `cmp`), fonte única; a página chama
`cmpMontar(mapaL, { camadasPorBaixo, prodesAnos })`. Botão no canto superior
esquerdo do mapa (vale também no imersivo); divisor arrastável com Sentinel-2,
mosaico anual do INPE, Esri Wayback, Google, MapBiomas e PRODES, misturáveis.
Ideia do jurema-webgis, sem código dele.
- **Fontes revistas em 28/12/2026 (dono: Sentinel ABERTO como fonte principal)**:
  - **Sentinel-2 = acervo público `sentinel-cogs` da AWS**, sem chave e sem cota: `api/_sentinel-cog.js` lê só os blocos do tile (cor real `TCI.tif`, 10 m;
    miniatura até o zoom 9). `ano=` = em cada quadro, a cena menos nublada de mai–out, perto de 1º/ago; o que ela não cobre é completado pela de outra órbita.
    O Copernicus (`CDSE_CLIENT_ID/SECRET`) é só reserva, chamado se o acervo falhar.
  - Cena sem medição de nuvem (`valid_cloud_cover` falso, vem como 0%) nunca entra; pixel quase preto junto da beirada da faixa não é pintado.
  - Que cenas existem = `data/sentinel/cenas.json` (`scripts/sentinel_cenas.py`, rotina mensal `sentinel-cenas.yml`, que grava na `main`); o que for mais novo o servidor
    procura sozinho. As datas valem para o CENTRO do mapa (caixa de ~0,8°): uma cena é uma faixa.
  - **Mosaico do INPE** (`mapaInpeMosaicoLayer`): WMS do TerraBrasilis, um por ano desde 2000, 30 m, cor falsa que muda de um ano para outro (a tela avisa). O ano
    novo é descoberto pedindo uma imagem mínima.
  - **MapBiomas fechou o acesso público aos arquivos** (403 em tudo, inclusive no link do site deles). `mapaMapbiomasEstado()` avisa no comparador e no painel; volta sozinho.
  - **Planet/NICFI** acabou em jan/2025: só aparece (comparador e painel) se a conta tiver mosaico.
- **Falha da fonte = 502 sem guardar; "sem imagem aqui" = 200.** A "imagem transparente" dos três proxies era um PNG corrompido que o navegador pintava de PRETO, e com 200
  contava como recebida. Imagem vazia = `TILE_VAZIO` de `api/_cog.js` (leitor de COG e PNG comum), nunca base64 colado.
- **Ao abrir, cada fonte é conferida** (`_cmpForaDoAr`, definição única): marca "(fora do ar)", diz o motivo e começa pela primeira que responde, no maior intervalo dela.
  Só o Sentinel segura a abertura; as outras chegam depois.
- **Camadas de uma fonte só**: `mapaPlanetLayer`, `mapaSentinelLayer`,
  `mapaProdesLayer`, `mapaPlanetMosaicos`, `mapaSentinelCenas`
  (`js/mapa-camadas.js`). `pages/mapa.html` passou a carregar esse arquivo e as
  cópias inline (painel Cobertura Vegetal e linha do tempo) usam as mesmas
  funções. Nunca remontar a URL do proxy ou do WMS numa página.
- Duas panes (`cmpEsquerda`/`cmpDireita`, z 250): acima do `tilePane` (base +
  imagens do painel) e abaixo das camadas vetoriais — UC, CAR e alertas seguem
  por cima dos dois lados.
- **Recorte por `clip: rect()` em coordenada de CAMADA**
  (`containerPointToLayerPoint`), refeito a cada move/zoom: as panes andam com o
  pan do mapa. `clip`, não `clip-path`: a pane é caixa 0×0. Contrafactual
  conferido — com coordenada de tela o teste do pan reprova.
- **Decisão do usuário: o comparador nunca liga, desliga nem muda opacidade de
  camada do painel.** Só avisa o que ficou por baixo; o aviso some sozinho
  quando o usuário desliga a camada (escuta `layeradd/layerremove`).
- Divisor = `role="slider"` (setas 2%, Home/End). Arrastar desliga o arrasto do
  mapa só durante o gesto. Esc em captura sai da comparação sem sair da tela
  cheia; com ferramenta de medição ligada, o Esc é da medição.
- Sentinel abre na última época seca FECHADA (a corrente aparece como "parcial" até
  1º/nov). ‹ › pula cena com mais de 30% de nuvem; a lista mostra todas. PRODES lista os anos de
  `prodes_resumo_ano` (via `_tlCarregarResumo`); sem o banco, 2008 → ano − 1.
- Painel com z-index acima dos controles do Leaflet (legenda e caixa de
  informações o cobriam). `CART.imprimir` encerra a comparação antes de montar
  a folha (`cmpSairParaImprimir`) — o recorte não acompanha a A4 nesta fase.
- ⚠️ Nos testes, o `load` da camada chega ANTES do fade dos tiles: medir pixel
  só depois de os `<img>` das panes estarem com opacidade 1.
- **PRODES compara ACUMULADO** (`ate:N` → `mapaProdesLayer({ate})`: camada
  acumulado 2007 + anual com `CQL_FILTER=INCLUDE;year<=N`). O polígono de um
  ano só tem ~7 ha em média e cai em lugares diferentes a cada ano — "só o
  ano" × "só o ano" não mostra mudança, e a tela avisa isso.
- **Regra do usuário (25/10/2026): o MAIOR detalhe de tempo que cada fonte
  tem** — toda data publicada na lista, botões ‹ › para andar data a data,
  nunca um intervalo fixo ("10 anos" era só exemplo).
- **MapBiomas por ano** (fonte `mapbiomas`, Coleção 11, 1985–2025): a MapBiomas
  NÃO publica tiles — só um COG por ano do Brasil inteiro (EPSG:4326, uint8,
  blocos 512, deflate + predictor 2, 10 versões reduzidas). `api/_mapbiomas-cog.js`
  lê por faixa de bytes só os blocos do tile e devolve PNG de paleta (zlib do
  Node, nenhuma dependência; o `_` impede a Vercel de virar função). Rota:
  `/api/geo?svc=tile&ano=AAAA&z&x&y` (a que já existia). Anos, URL e cores em
  `data/mapbiomas-col11-legenda.json` — tirado do catálogo STAC OFICIAL
  (`stac/mapbiomas-brazil/…collection11-coverage`), lido pelo servidor (pintar)
  e pela tela (legenda): nunca uma 2ª tabela de cores. Coleção nova = trocar
  esse arquivo. ⚠️ A rota antiga pedia `collection-8/lclu/coverage/{z}/{x}/{y}.png`,
  que NÃO existe no bucket: o painel Cobertura Vegetal e a estimativa de
  combustível de `validacao-campo.html` recebiam tile vazio em silêncio desde
  sempre — corrigidos junto. A Coleção 11 em `initiatives/brasil/collection11/`
  é LZW SEM versões reduzidas (inviável em zoom baixo); a usada é a do STAC,
  `initiatives/brazil/lulc/collection_11/coverage/`.
- **Esri Wayback** (fonte `wayback`, ~200 versões desde 2014): tiles direto da
  Esri (`img-src https:`); a lista e as "fotos novas nesta área" passam por
  `/api/geo?svc=wayback` (o CSP não libera o domínio em `connect-src`).
  `op=mudancas` usa a tilemap da Esri (mesmo método do app Wayback: cada
  consulta diz em que versão o tile foi publicado e pula para a anterior) e a
  data de CAPTURA vem da camada de metadados da versão. Versão ≠ foto: duas
  versões podem mostrar a mesma imagem — a tela agrupa as fotos novas, o passo
  anda só entre elas e avisa "MESMA foto". ⚠️ A tilemap marca troca de tile
  mesmo com a MESMA foto no ponto (medido em Rio Branco: 14 "mudanças", 9
  fotos distintas de 2011 a 2025): `_cmpWbFotos` agrupa pela data de captura.
  Metadados: subcamada `23 − zoom` (vizinhas se vier vazia). **O servidor de datas da Esri leva de 2 a mais de 12 s por consulta**: a lista vem primeiro (`op=mudancas`) e a data de
  cada foto depois, uma por pedido, 3 por vez (`op=captura`); num pedido só dava 504. Pedido só ao escolher a fonte e no
  botão "Datas desta área", nunca a cada movimento.
- **Google** (fonte `google`): só a foto atual — o Google não publica datas
  antigas por endereço de tile, e a tela diz isso.
- Guarda: `tests/mapa-comparar.test.js` (13, por PIXEL com tiles de cor sólida
  servidos por stub), `tests/sentinel-cog.test.js` (8), `tests/geo-imagens.test.js` (4) + `tests/mapbiomas-cog.test.js` (5, BigTIFF montado em
  memória, sem rede; contrafactual conferido — sem desfazer o predictor reprova).
  Sem mudança em `pwa/sw.js` (nenhum arquivo tocado está em `SHELLS`).

## Regra do sistema — imagens da NASA e janela "Nova camada" no Mapa das UCs (29/12/2026)
- **Imagem do dia da NASA = `mapaNasaLayer` (`js/mapa-camadas.js`), fonte única** (painel do mapa, Linha do Tempo por dia e Validação de Campo). A pessoa escolhe o que ver (`MAPA_NASA`: foto, focos,
  temperatura) e o dia; o satélite sai da lista, na ordem, e passa ao seguinte quando não tem imagem do dia. **Nunca fixar um satélite na tela**: o Suomi NPP parou em 02/11/2026 e o Terra em 1º/12/2026.
  - O endereço leva o nível da grade (`GoogleMapsCompatible_Level9`); sem ele a NASA devolve erro 400, e era por isso que nada aparecia. Focos são desenho, não grade: vêm do WMS.
  - Terra e Aqua deixam faixas pretas sobre o Acre em parte dos dias; VIIRS, não. A foto de hoje só entra depois das 20h (antes vem preta).
- **Linha do Tempo = `js/mapa-linha-tempo.js` (o que se diz de cada ano e dia, funções puras) + `js/mapa-linha-tempo-tela.js` (`_tl`)**, um cartão só. Ano anterior a 2017 usa o mosaico anual do INPE; foto de
  um dia não serve para representar um ano. O dia é sempre o do Acre (`altDia`), nunca o do relógio do computador.
  - **Todos os focos do ano, em quadrados de 5 km** (`mapa_focos_ano`, migration 478): pela API vinham só os primeiros 1.000. De perto (zoom 12), um por um. Ponto pequeno de longe: maior que 4 px vira um tapete sobre o desmatamento.
  - Por dia, os números vêm de `mapa_tempo_dias`: `null` = o Sigabio não tem aquele dia (sombra na barra e o motivo escrito), nunca zero.
  - O que ela desenha é `temporaria` no catálogo e entra na legenda e na folha impressa.
- **PRODES no mapa = `mapaProdesLayer`, sempre com o período no pedido**: sem ele o INPE desenha só até o ano que deixou como padrão, e o ano mais novo sai em branco. `cor` repinta na cor da legenda (tela e folha):
  o INPE dá um amarelo claro diferente a cada ano, que some no satélite.
- Painel "Imagens e desmatamento": cada bloco é `_vegCard`; marcado e opacidade saem da camada que está no mapa, porque o painel é refeito a cada abertura.
- **Nova camada, nome/UC e excluir = `js/mapa-camada-nova.js`** (`ncm`). Primeiro o arquivo, depois o resto; a UC vem da posição do desenho. Tudo confere a linha devolvida: recusa da RLS volta sem erro.
  - **Coluna com dado de pessoa que o gatilho da 367 não reconhece pelo nome (Morador, Telefone, CPF em outra coluna) nasce desmarcada e não é enviada** se a pessoa não marcar. `NCM_GUARDADA` é a mesma lista do banco (o teste compara).
  - Coordenada em metros (shapefile sem `.prj`) é recusada; desenho fora do Acre só avisa.
- Guardas: `tests/mapa-tempo.test.js` (19), `tests/mapa-linha-tempo.test.js`, `tests/mapa-nasa.test.js` (6), `tests/mapa-camada-nova.test.js` (13), `tests/mapa-camadas-kml.test.js`, `tests/validacoes-mesa.test.js`.

## Regra do sistema — camadas enviadas: popup, cor por atributo e dado pessoal (24/10/2026)
Fase 3 do plano em `docs/mapa-ucs/plano-medicao-comparacao.md`. Fonte única
`js/mapa-camadas-config.js` (prefixo `ccf`); `_renderizarCamada` só chama.
Configuração dentro de `camadas_mapa.style_config` (jsonb que já existia — sem
migration de schema): `popup = {titulo, campos:[{campo, rotulo, prefixo,
sufixo, casas}]}` (sem `campos` = mostra tudo, menos os técnicos) e
`colorirPor = {campo, cores:{valor:cor}}` (vence a paleta por nome; até 12
classes, o resto cinza "outros"; legenda de tela e impressão por classe). Editor
no ⚙ da camada, gravado pelo "Salvar estilo" de sempre.
- Campo técnico de KML/shapefile (`tessellate`, `altitudeMode`, `_siguc_pid`…)
  nunca aparece. Área/perímetro/comprimento calculados (turf) saem SEMPRE com
  "Medidas do desenho no mapa — não registrais".
- **Dado pessoal NUNCA no GeoJSON (migration 367).** Achado ao planejar esta
  fase: `camadas_mapa` tem SELECT para todo autenticado e o navegador baixa o
  GeoJSON inteiro — Afluente - Lotes (132 CPFs, 141 nomes), Lago do Amapa -
  Lotes (115 CPFs, 218 nomes) e AN-SAFS (21 proprietários) estavam expostos.
  Decisão do usuário: separar no banco. Trigger `trg_camadas_mapa_extrair_pessoais`
  (BEFORE INSERT/UPDATE OF geojson) move os campos cujo NOME casa com
  `camadas_mapa_campo_pessoal()` (cpf, cnpj, rg, documento, nome_ocupa*,
  ocupante*, propriet*, detentor*, titular*) para `camadas_mapa_dados_pessoais`
  (sem policy) e deixa `_siguc_pid` na feição — vale para todo upload futuro,
  que continua sendo `.insert()` direto da tela. Leitura só por
  `camada_dados_pessoais(camada, pid)`: `pode_editar('mapa')` (hoje só
  super_admin; mais restrito que a policy antiga de edição das camadas, de
  propósito), CPF/CNPJ por `car_mascarar_documento`, uma linha em
  `lgpd_acesso_dado_terceiro` (`origem = mapa_camada`). ROPA TRAT-022. Na tela,
  botão "Ver dados pessoais" no popup; sem permissão, só o aviso.
- ⚠️ Campo pessoal com nome fora da lista (ex.: "Morador") NÃO é pego pelo banco — a
  detecção é pelo nome da coluna; a janela Nova camada segura parte deles (ver acima). Nome novo = ampliar a regex
  da função, e `NCM_GUARDADA` junto, (e reaplicar `UPDATE camadas_mapa SET geojson = geojson`).
- ⚠️ Cópia de segurança `camadas_mapa_backup_367` (RLS sem policy, sem GRANT)
  guarda o GeoJSON ORIGINAL das 3 camadas, com os CPFs — apagar depois de
  conferido (`DROP TABLE` no SQL Editor).
- Guarda: `tests/mapa-camadas-config.test.js` (6, página real; contrafactual
  conferido — `_siguc_pid` fora da lista de técnicos reprova). Sem mudança em
  `pwa/sw.js` (tela de mesa).

## Regra do sistema — camada enviada em KML/KMZ (Mapa das UCs, 11/11/2026)
A janela "Nova camada" (`js/mapa-camada-nova.js`) aceita `.kml` e
`.kmz` além de GeoJSON e Shapefile. Fonte única da conversão: `js/mapa-kml.js`
(prefixo `kml`, a página só chama `kmlLerArquivo(file)`), sobre a
**@tmcw/togeojson 7.1.2** vendorizada (`js/vendor/togeojson-7.1.2.umd.js`,
BSD-2). Depois da conversão o caminho é o de sempre (insert em `camadas_mapa` →
`_renderizarCamada`) — nenhuma migration.
- KML é sempre WGS 84: sem reprojeção. Altitude é DESCARTADA (mapa 2D).
- **Tabela HTML da `description`** (exportação do Google Earth/ArcGIS/QGIS):
  linha com 2 células vira atributo; o resto da tabela (cabeçalho com o nome da
  camada) sai. É isso que faz um CPF escondido na descrição virar a coluna
  `CPF`, que o gatilho da migration 367 tira do GeoJSON — a detecção de dado
  pessoal é pelo NOME da coluna, e dentro de um HTML ela não acharia nada.
- O resto da descrição vira TEXTO puro (`descricao`): HTML de arquivo enviado
  nunca é interpretado (DOMParser + `textContent`).
- `Folder` → atributo `pasta` ("A / B"). Estilo do KML (stroke/fill/icon/styleUrl…)
  é descartado — a cor é a do modal, como no Shapefile (decisão do usuário).
- Não entram, e o status do modal CONTA: `GroundOverlay` (imagem sobreposta),
  `NetworkLink` para fora do pacote (http/https) e Placemark sem geometria. No
  KMZ entram TODOS os `.kml` do zip (doc.kml primeiro) — link para KML interno do
  pacote sai completo e não conta como ignorado.
- Nome do `<Document>` preenche o nome da camada se o campo estiver vazio.
- Guarda: `tests/mapa-camadas-kml.test.js` (5, página real, arquivo entregue pelo
  próprio `<input type=file>`; contrafactual conferido — descrição crua reprova o
  teste de XSS). Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — Meio físico do Acre no Mapa das UCs (Fase 4, 24/10/2026)
Aba "Meio Físico" da barra de camadas (`pages/mapa.html`), fonte única
`js/mapa-meio-fisico.js` (prefixo `mf`). 7 temas — IBGE: geologia,
geomorfologia, pedologia e vegetação (BDiA, 1:250 mil — `BDIA:geol_area`,
`geom_area`, `pedo_area`, `vege_area`) e clima (`CGEO:ANMS2010_03_clima`,
1:5 milhões).
- **Arquivos estáticos** `data/meio_fisico/<tema>.geojson`, gerados SÓ por
  `scripts/meio_fisico.py --gerar` no workflow `.github/workflows/meio-fisico.yml`
  (o IBGE responde 403 nas sessões de desenvolvimento; o runner alcança). O
  workflow grava o commit no próprio branch (`contents: write`; commit do
  GITHUB_TOKEN não redispara workflow). Nunca editar o GeoJSON à mão.
- Recorte pelo MESMO `data/acre_estado.geojson` do mapa, simplificação ~45 m
  (abaixo do que 1:250 mil resolve), coordenadas com 5 casas, só os atributos
  listados em `TEMAS_IBGE`. **Trava**: tema que não cobre 95–105% da área do
  estado NÃO é gravado (paginação, bbox ou eixo errado). `--autoteste` sem rede
  roda antes. `--descobrir`/`--descobrir-ana` listam camadas e contagens — os
  nomes não são adivinhados.
- Desenho = funções da Fase 3 (`ccfPopupHTML`, `ccfCorDaFeicao`,
  `ccfItensLegenda`) sobre um objeto no formato de `camadas_mapa`, com popup e
  "colorir por" declarados em `MF_TEMAS`. Pane `meioFisicoPane` (z 350): acima
  das imagens e da comparação, abaixo das camadas vetoriais (UC por cima).
- Popup e painel SEMPRE dizem fonte, escala e "mapeamento regional — não
  substitui levantamento de campo". Arquivo só baixa ao ligar o tema;
  preferências em `localStorage['siguc_meio_fisico']`.
- **ANA** (mesmo arquivo/aba, `TEMAS_ANA` no script): massas d'água
  (`SNIRH2016/Massa_dagua/0`, 314 no Acre) e micro-regiões hidrográficas
  (`Divisao_de_bacias/2`, 6 no Acre), do ArcGIS do SNIRH (o GeoServer da ANA
  não existe mais; o de metadados dá 403). Baixa por QUADRANTES do retângulo
  (divide em 4 quando bate no teto do servidor; repetido sai pelo id) —
  consulta por `objectIds` voltava vazia e o MapServer não pagina. Trava =
  CONTAGEM (baixado ≠ ids do servidor ⇒ nada gravado); a de área só vale
  para as micro-regiões (massas d'água não recobrem o estado). Geometria do
  ArcGIS (`f=json`) convertida no script (anel horário = contorno). A ANA não
  publica escala no serviço: a tela diz "escala não informada pelo serviço",
  nunca um número inventado.
- ⚠️ **Rios da ANA NÃO entram**: `Rios_principais/0` devolve só atributos,
  SEM geometria (medido 24/10/2026, `f=json`); o script falha alto se um
  servidor fizer isso. Os rios já aparecem pelo WMS do IBGE BC250 (painel
  Cobertura Vegetal → hidrografia); o WFS desse BC250 (`CCAR:*`) dá HTTP 400.
- **Aptidão agrícola — ZEE/UZEE** (Embrapa GeoInfo, `geonode:acre_aptidao_agric`,
  `TEMAS_EMBRAPA` no script, 25/10/2026): cobre só as regiões de consolidação e
  expansão do MacroZEE (~47% do Acre) — trava de CONTAGEM, não de área. Sem legenda
  por extenso na fonte: a classe sai com o código (B/P, B/A, R/P, R/A, N/R) e o
  painel/popup dizem isso (`nota` do tema). Nunca rotular por suposição.
- Não confundir as micro-regiões com a "bacia" de texto de
  `agua_pontos_coleta` (Painel das Bacias): estas são só camada de leitura.
- Guarda: `tests/mapa-meio-fisico.test.js` (6, página real com o arquivo
  servido por stub). Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — ZEE do Acre no Mapa das UCs (25/10/2026)
Aba "ZEE" da barra de camadas (`pages/mapa.html`), fonte única
`js/mapa-zee.js` (prefixo `zee`). Plano e fontes em `docs/mapa-ucs/plano-zee.md`.
- **Fase II carregada (26/10/2026)**: `data/zee/fase2_gestao.geojson`, do
  `Zonas_Gestao_Consolidada.shp` enviado pelo usuário (RAR "ZEE II", WGS 84, 2016)
  — só as 4 ZONAS (Z1 25,5% · Z2 48,2% · Z3 26,2% · Z4 0,2%), SEM subzona: com
  `subzonas: 0` no manifesto a aba não oferece "colorir por subzona". O código
  vem do campo `Label` ("Zona 01" — zero à esquerda; `ler_codigo` aceita) e o
  nome segue a tabela `ZONAS` do script (conferido: mesma numeração do arquivo).
  `.cpg` = "System" (QGIS) → lido como latin-1. O mesmo RAR trouxe
  `FUNDIARIO_250.shp` (459 polígonos de situação fundiária) — NÃO carregado.
- **Fase III carregada (26/10/2026)**: `data/zee/fase3_gestao.geojson`, do
  `ZEE FASE III.zip` (845 MB no Drive do Núcleo do ZEE — baixado pelo workflow,
  nunca pelo chat). Zona/subzona/unidade de manejo (código em `Zon_label`,
  `x.y.0` = sem unidade) e os NOMES DO PRÓPRIO ARQUIVO — a Fase III renomeou as
  zonas, então `--campo-zona-nome` vence a tabela `ZONAS` da Lei 1.904. Trava:
  um código, um nome. Sem escala no metadado → "não informada". 30 feições,
  20 subzonas, 13 unidades (só na Zona 1), 99,8% do Acre, 15,1 MB.
- **Fase III veio de raster vetorizado** (5,9 mi de vértices, 224 mil partes e
  142 mil furos quase todos < 1 ha): conversão passava de 30 min. Caminho rápido
  `ler_preparar` (pyogrio + shapely 2 vetorizado): tira Z → `tirar_miudos`
  (`--area-minima-ha`, 6,25 ha = 1 mm² a 1:250 mil, declarado no manifesto) →
  Douglas-Peucker simples em METROS antes de reprojetar → `make_valid` só no
  inválido → `recortar` do Meio Físico (intocado). ~70 s. Medido com o modo
  `perfil` do workflow (também `extrair`); números em `plano-zee.md`. Sem área
  mínima (base fundiária) segue o simplify topológico de antes. ⚠️ pyogrio:
  passar o nome canônico da codificação (`codecs.lookup(...).name`) — "latin-1"
  o GDAL não reconhece e lê como UTF-8 (quebra no "ç").
- Simplificação feição a feição deixa sobreposições finas nas divisas (0,12% do
  estado na Fase III): clique numa divisa pode abrir a vizinha.
- **Base fundiária do ZEE III** (`data/zee/fase3_fundiario.geojson`, 1.248
  polígonos, `zee_acre.py --fundiario`): camada COMPLEMENTAR da aba
  (`ZEE_COMPLEMENTARES`, liga junto com qualquer fase, cor por tipo, pane
  `zeeCompPane` z 365). **Dado pessoal NUNCA sai**: lista fechada
  `FUND_CAMPOS` — sem `PROPRIET`, `MATRICULA`, `CERTIF`, `CODIGO` (SIGEF),
  `OBSERVACAO`; nome só de área pública (no imóvel rural, nome da fazenda =
  dono). O `--inspecionar` só CONTA campo com nome de dado pessoal
  (`CAMPO_PESSOAL`), nunca imprime — log de Actions pode ser público.
- Pacote com vários shapefiles: `--inspecionar` lista tudo (abre `.rar`/
  `.7z`/`.zip` internos com `unrar`, depois `7zz`/`7z` — o p7zip falha em RAR5)
  e mostra as planilhas `.xlsx` (openpyxl; linha com nome de dado pessoal na 1ª
  célula não sai); `--shp TRECHO` escolhe; ambíguo para e lista.
- **Áreas oficiais** (`data/zee/fase3_quantificacoes.json`, 26/10/2026): área de
  cada zona/subzona/unidade em 2007 (Fase II) e 2020 (Fase III), da planilha
  `quantificacoes ZEE FASE III_Revisao_04062020.xlsx` + tabela de atributos
  (`Area_ha`) — transcrita do log do `--inspecionar` por script, somas conferidas
  contra os totais da SEMA. A variação é calculada pelo SIGUC (as colunas
  "Diferença" da planilha são inconsistentes). Popup mostra área oficial 2020 e
  2007 ao lado da área do desenho; aba ganhou o **quadro de áreas 2007 × 2020**.
- **Classes na aba** (`_zeeClassesHTML`): árvore zona › subzona › unidade com
  caixa de mostrar/ocultar (`pref.ocultos`, salva em `siguc_zee`; ocultar a zona
  trava os filhos), cor atual e área. "Colorir por" ganhou **unidade de manejo**
  (subzona sem unidade conta como uma classe; tons da cor da zona). Classe oculta
  sai do mapa e da legenda, nunca do quadro. ⚠️ Redesenhar o painel no `click`
  tira o botão do DOM e o "clique fora" da barra fecha o painel — por isso
  "Mostrar todas" redesenha no tique seguinte (`setTimeout`).
- **ZEE nos relatórios do CAR** — fonte única `js/zee-imovel.js` (prefixo
  `zim`): recorta o ZEE uma vez pelo retângulo do relatório e parte em células
  de 0,05° (`zimPreparar`; 1,25°×1° ≈ 1,6 s), cada imóvel cruza só as células
  dele (~2 ms). ⚠️ `turf.bboxClip` deixa anel com < 4 pontos e polígono sem
  contorno externo — o `turf.intersect` recusa a geometria inteira; `_zimLimpar`
  tira. "CAR na UC": classe por imóvel (parte na UC/ZA), card "ZEE Fase III"
  clicável = filtro `zee` de `CARUC_FILTROS`, coluna no Excel/CSV, nota no PDF.
  Relatório do imóvel (`_relZee`/`_relZeeHTML` em `js/relatorio-car.js`):
  tabela na folha detalhada, linha na sintética. Falha = "ZEE não conferido",
  nunca "fora do ZEE".
- **Clique no ZEE responde pelo PONTO** (27/10/2026, relato do usuário: "não abre
  nada quando clico"): a pane do ZEE (360) fica abaixo das UCs/TIs (overlayPane 400) e
  do canvas do CAR (carPane 450), que cobre o mapa inteiro — o clique nunca chegava aos
  polígonos, e a Zona 2 coincide com UCs e TIs. `_zeeCliqueMapa` (clique que nenhuma
  camada tratou; o do CAR para a propagação) abre o popup por `zeeNoPonto` (bbox +
  `turf.booleanPointInPolygon`); `_zeePopupAberto` acrescenta "ZEE neste ponto" ao popup
  de outra camada pelo `setContent` (anexar só no DOM some no próximo `update()` do
  Leaflet), com botão `[data-zee-ver]` escutado no documento (o popup corta a propagação).
  O Meio Físico (pane 350) provavelmente tem o mesmo problema — não corrigido aqui.
- **Mapa A0 da Fase III é IMAGEM** (modo `pdf` do workflow, 27/10/2026):
  `MAPA_ZEE_ACRE_FASEIII.pdf` saiu do Illustrator (PDF/X-1 de gráfica), sem
  georreferência, sem camadas (OCG) e sem atributos — o mapa é uma imagem de 5710×4006
  px. UGAI, pistas de pouso e o resto do A0 não existem em arquivo vetorial no pacote
  (só 2 shapefiles: gestão e fundiário). Vetorizar do PDF não serve; pedir os arquivos
  ao Núcleo do ZEE ou usar fonte oficial (ANAC, IBGE).
- Dados SÓ por `scripts/zee_acre.py` (workflow `.github/workflows/zee-acre.yml`,
  modos descobrir/inspecionar/converter/fundiario/extrair/perfil/pdf — `*.ac.gov.br` e o Drive dão 403 nas
  sessões; o runner alcança). Travas: sem `.prj` para; feição sem zona para;
  cobertura fora de 95–105% do Acre não grava. Nomes das zonas vivem SÓ no script
  (`ZONAS`, Lei 1.904/2007); o mapa lê o que vem no arquivo.
- **Fase II e Fase III nunca juntas** no mapa (mesmas cores, polígonos
  sobrepostos). Situação legal sempre escrita: só a Fase II tem lei.
- Cor por zona em Okabe-Ito (`ZEE_ZONA_COR`); subzona = tons da cor da zona.
  Pane `zeePane` z 360 (Meio Físico 350 < ZEE < overlayPane 400) — a Zona 2
  coincide com UCs/TIs, cujo contorno fica por cima.
- Documentos: `data/zee/documentos.json` — acervo (pasta da SEMA no Drive) + 69
  PDFs em 8 grupos recolhíveis, com link do site OFICIAL da SEMA (Drive só para o
  que não está lá). Nova aba, `noopener noreferrer`; o SIGUC não copia o PDF.
  Documento novo = uma linha no JSON. A pasta e o site só têm PDF — nenhum
  arquivo vetorial (conferido pelo `descobrir`, 25/10/2026).
- Guarda: `tests/mapa-zee.test.js` (9, página real; contrafactual conferido —
  pane acima do overlay e link sem `noreferrer` reprovam; base fundiária com
  imóvel rural sem nome; arquivos REAIS: Fase III com 30 feições, um código um
  nome, colorir por subzona e por unidade, ocultar zona, quadro 2007 × 2020,
  clique de verdade abrindo o popup da unidade com a área oficial);
  `tests/car-uc-relatorio.test.js` (+2: classe do ZEE e "não conferido") e
  `tests/relatorios-mapa-padrao.test.js` (+1: relatório do imóvel).
  `tests/mapa-barra-camadas.test.js` passou a contar 11 abas.
- Sem mudança em `pwa/sw.js` (tela de mesa; ícone `map` já existia).

## Regra do sistema — Minha localização e legenda em degradê no Mapa das UCs (Fase 5, 24/10/2026)
Fecha o plano em `docs/mapa-ucs/plano-medicao-comparacao.md`.
- **Minha localização = `js/mapa-gps.js`** (prefixo `gps`), fonte única; a
  página chama `gpsMontar(mapaL, { ucEm })` em `iniciarMapa()`. Botão abaixo da
  barra de medição (ícone `navigation`, novo em `BICON_PATHS`): ponto + círculo
  de precisão (pane `gpsPane`, z 645), coordenada no formato da medição
  (`medCoordenada`/`medCoordenadaTexto` — graus + UTM SIRGAS 2000), precisão,
  e a UC do ponto por `_ucNomePorCoordenada` (`undefined` enquanto o limite das
  UCs não carregou = a linha não aparece; `null` = "Fora das UCs mapeadas").
  "Acompanhar" = `watchPosition`, que só reenquadra quando o ponto sai da área
  central; desligar apaga o desenho e chama `clearWatch`.
- **Nada é gravado nem enviado** — a posição fica no navegador enquanto o botão
  está ligado; por isso não entra no ROPA (os apps de campo GRAVAM a posição e
  têm aviso próprio). Precisão acima de 100 m é avisada: no computador a posição
  vem da rede, e sem o aviso o ponto parece exato. Permissão negada, tempo
  esgotado e falta de HTTPS viram texto no painel, nunca exceção.
- ⚠️ **Canto do Leaflet por cima do outro**: `.leaflet-top` e `.leaflet-bottom`
  têm o mesmo z-index e o de baixo vem depois no DOM — a legenda cobria o painel
  aberto e o "Acompanhar" não recebia clique (achado pelo teste). O canto do
  GPS ganha `.gps-canto-acima` (z 1001) só enquanto o painel está aberto. Mesma
  família do ajuste do painel de camadas da Água.
- **Degradê** em `js/mapa-camadas-config.js` (`colorirPor.modo = 'degrade'`,
  `escala: 'log'`, `inverter`): campo em que TODO valor preenchido é número
  (`ccfFaixaNumerica`, ≥ 2 valores distintos) nasce em degradê ao ser escolhido
  no editor, com opção de voltar para classes. Rampa viridis (`CCF_RAMPA`,
  ordenada, legível em daltonismo e P&B; claro = maior valor), sem valor =
  cinza. Log só com mínimo > 0 — senão cai para linear e o editor avisa. Vale
  para camadas enviadas E Meio Físico (área das massas d'água nasce em log:
  centenas de lagoas pequenas e poucas grandes).
- **Legenda em barra = `simbolo: 'degrade'`** em `CART.legendaAtualizar`
  (`js/mapa-cartografia.js`), com mínimo e máximo; rótulo do campo = o do popup
  quando existe. A impressão copia o MESMO HTML da legenda, por isso a barra é
  desenhada em `<rect>` segmentados, nunca `<linearGradient>`: o id do
  gradiente se repetiria no DOM clonado da folha. `css/relatorio-print.css` tem
  a variante da folha.
- Guardas: `tests/mapa-gps.test.js` (5, posição simulada pelo Playwright),
  `tests/mapa-camadas-config.test.js` (8, inclusive a barra na folha de
  impressão) e `tests/mapa-meio-fisico.test.js` (7).
- `pwa/sw.js`: brigadas 276→277, biomonitor 78→79, frota 115→116, agua 45→46,
  socio 2→3 (só `js/config.js` — o ícone novo — está nos shells).

## Regra do sistema — moldura WebGIS do Mapa das UCs (etapa 1, 20/12/2026)
Substitui a "faixa de abas no topo" (25/10/2026). `js/mapa-webgis.js` (prefixo `wg`, `wgMontar(mapaL)` chamado em
`iniciarMapa` logo depois de `mapaCatalogoRegistrar`) + `css/mapa-webgis.css`; peça trazida do DIMA
(`js/mapa-moldura.js` de lá) com OUTRO nome, porque o SIGUC já tem `js/mapa-moldura.js` (moldura dos relatórios, `mold`).
- **O mapa ocupa a área toda** abaixo da barra de cima (`.page-body` sem padding); por cima: **trilho** `.wg-trilho`
  (`data-wg` = `catalogo | ativas | tema:alertas | tema:projetos | ferramentas`), **gaveta** `#wg-gaveta` (`wgAbrir(vista)`,
  `wgAbrirTema(id)`), **busca + ações** no alto (`.wg-topo`: Imprimir, Tela cheia) e **barra de status** `#wg-status`
  (graus, UTM SIRGAS 2000 por `medCoordenada`, escala 1:N que se digita, data da imagem copiada de `#cart-imgdata-ctrl`).
  O antigo cabeçalho da página, o painel "Exibição" da direita, o botão "Filtros" do celular e o controle de tela
  cheia do Leaflet saíram.
- **Catálogo = os painéis de sempre na gaveta**: `#mapa-layerbar` com os 11 `.mlb-tab` (mesmos ids e `toggleLayerBar`)
  agrupados por `.wg-cat-grupo` e o `#mlb-dropdown` ÚNICO logo abaixo. Abrir um tema esconde a lista
  (`.mlb-com-painel`, `wgTemaMudou()` chamado por `toggleLayerBar`); o `.mlb-close` do cabeçalho vira "Catálogo"
  (voltar). Clicar no mapa **não** fecha mais o tema (o ouvinte de "clique fora" saiu). Os blocos do antigo painel
  Exibição (ocorrências, zonas de manejo, camadas enviadas) ficam no fim do Catálogo (`#wg-mais`, mesmos ids).
  Tema novo = `.mlb-tab` no grupo certo + ramo em `_renderDropdown`, sem emoji no título (`hdr('…')`).
- **Camadas ativas** = cartões do catálogo único: olho, opacidade (quando a definição tem `opacidade` — imagens e meio
  físico), legenda (`CART.simboloSVG/degradeHTML`), enquadrar, configurar (`WG_TEMA`/`WG_BLOCO` → tema ou bloco),
  subir/descer/arrastar pela alça. Ordem da pessoa em `siguc_mapa_ordem`, aplicada por `wgAplicarOrdem` (imagens: z do
  tile; desenhos: z do painel do Leaflet; o painel comum por `bringToFront`). Vista aberta em `siguc_mapa_vista`.
- **Busca** (`_wgIndice` com os GeoJSON de `data/`: UC, TI, município, assentamento; `wgLerCoordenada` graus/UTM 18S–19S;
  código do CAR por `_fetchCARgeomsPorCodigos`). Normaliza por **NFKD** (o arquivo das UCs tem a ligadura "ﬂ").
- **Andam com a gaveta** (variáveis `--wg-esq`/`--wg-status` no `.wg`): controles do Leaflet, `#tl-fab`, `#acre-editor`,
  `#timeline-bar`, `#tl-painel`, `#auto-badge`, `.cmp-painel`. A legenda fica no alto à
  direita (ver "legenda que mede"). Painel novo dentro do `#mapa` = posicionar pelas mesmas variáveis.
- **Celular (≤ 768 px)**: trilho embaixo, gaveta como folha de baixo (nasce fechada), status e ações escondidos
  (Imprimir e Tela cheia ficam em Ferramentas).
- A ferramenta segue **ilha clara** (`.mesa-claro` no `.wg`): a moldura já usa só tokens; o tema escuro dela chega quando
  os painéis dos temas (cores fixas e ~280 emojis ainda) forem convertidos — aí basta tirar o `.mesa-claro`.
- Ícones novos em `BICON_PATHS`: `eye-off`, `grip`, `chevron-up`, `scan`.
- Guarda: `tests/mapa-webgis.test.js` (13 — 1366/768/390 px × normal/tela cheia, tema na gaveta, filtro do catálogo,
  camadas ativas, busca, status, ferramentas, sem emoji). `tests/mapa-barra-camadas.test.js` saiu.
- `pwa/sw.js`: brigadas 278→279, biomonitor 80→81, frota 120→121, agua 47→48, socio 4→5 (só `js/config.js`).


## Regra do sistema — legenda que mede e paleta das UCs (Mapa das UCs, 25/12/2026)
Pedido do dono: a legenda e o cartão "UCs do Acre" estavam "com cara de IA". Escolheu a "legenda que mede" entre três propostas.
- **Um painel só**: `js/mapa-legenda.js` (`lgmAtualizar`, `#mapa-legenda`, estilos `.lgm-*` em `css/mapa-webgis.css`). Cada cor traz a
  área ou a contagem; a 1ª linha diz quanto do Acre está no mapa. O cartão antigo e o controle de legenda do `CART` não voltam.
- **Nada é listado no painel**: tudo vem de `MapaCatalogo.legendaGrupos({ ocultas: true })`. Item da legenda pode levar `curto`, `titulo`,
  `valor` + `unidade` ('ha' | 'n') e `chave`/`ligado`/`alternar(on)` (a caixa de mostrar/ocultar). `legenda()` sem `ocultas` = só o desenhado.
- A folha impressa (`js/mapa-folha.js`) usa os mesmos itens: título da camada uma vez, classe e medida (`folMedida`), e empilha as camadas
  na ordem da tela (altura do painel do Leaflet; antes o ZEE saía por cima das UCs).
- **Paleta das UCs = `UCT_PADRAO.categoria`** (`js/mapa-uc-tipos.js`), igual ao `cor` de `data/uc_acre.geojson` (o teste compara). Um tipo, uma
  cor; o federal do mesmo tipo é o tom claro (Parque Nacional, Floresta Nacional). Medida contra a floresta do satélite, as zonas do ZEE e
  daltonismo em `tests/mapa-legenda.test.js`: cor nova passa pelo teste. Cor clara sobre papel ou mapa base claro escurece por `folCorNoPapel`.
- Soma com Terras Indígenas: só UC federal se sobrepõe a TI (cerca de 115 mil ha contados duas vezes), e o painel diz isso.
- No celular nasce fechada, atrás do botão "Legenda". Preferência em `siguc_mapa_legenda`.
- O nome do parque é **Chandless** nos arquivos de `data/` (estava "Chandles", sem casar com o cadastro).

## Regra do sistema — dados do Mapa das UCs: "Neste ponto", tabela, exportar e vistas (WebGIS etapa 2, 20/12/2026)
`js/mapa-dados.js` (prefixo `wd`) e `js/mapa-vista.js` (prefixo `wv`), peças do DIMA (mesmo autor), montados em `iniciarMapa`
logo depois de `wgMontar`. Estilos no fim de `css/mapa-webgis.css`.
- **"Neste ponto"** (`#wg-detalhes`, à direita, só no computador): `L.Popup.prototype.openOn` é interceptado — a janela de
  uma camada de ÁREA (bindPopup de UC, TI, assentamento, zona, ZEE, meio físico, camada enviada) vira item do painel; as
  outras áreas ligadas no ponto entram por ponto-no-polígono (até 5 por camada); PRODES e hidrografia do IBGE respondem por
  GetFeatureInfo (`geoservicos.ibge.gov.br` entrou no `connect-src` do `vercel.json`). **Balão de PONTO continua balão**
  (`_wdEhPonto`: marcador/círculo — carrossel de fotos e botões próprios). No celular, com medição, desenho de projeto ou
  seleção por retângulo, ficam os balões de sempre. O CAR segue no painel próprio (abrir o CAR fecha o "Neste ponto").
  ⚠️ **O Leaflet PARA o clique quando a camada abre a própria janela** (o mapa não recebe `click`): a captura da janela é
  que agenda o resto (`_wdAgendarApos`, uma vez por clique). Janela que se completa depois de aberta (zonas de manejo da
  UC, `popup.on('add')`) precisa também de `popup._wdAoMostrar = el => …` — o painel chama isso com o conteúdo.
- **Tabela de atributos** (`#wg-tabela`, embaixo): Tabulator 6.7.1 **guardado em `js/vendor/`** (MIT, licença ao lado),
  carregado no 1º uso. Linhas = folhas da camada (`wdFolhas(id)`; agrupamento de marcadores entra), área calculada,
  procura sem acento, "só o que está na tela", seleção por retângulo, "O que está dentro" de uma área do painel (os
  assentamentos ou o CAR de uma UC). Abre pelo painel, pelo cartão em Camadas ativas (`wdPodeTabela`) e por Ferramentas.
- **Exportar** (CSV com `;`, BOM e centro em graus; GeoJSON; KML) só o que a tabela mostra (filtrado ou selecionado), sem
  campos `_*`. CSV não deixa texto começar por `= + - @` virar fórmula na planilha.
- **Vistas**: link `#v=lat,lng,zoom&b=fundo&l=id~opacidade,…&car=modo~chave` (`wvLink`/`wvCopiarLink`, só ids e
  coordenadas; a área do CAR = nome da UC, do município ou código SIPRA, por `carAreaAtual`/`carAbrirArea` em
  `pages/mapa.html`). Vistas salvas em `siguc_mapa_vistas` (Ferramentas). **"Como deixei"** (`siguc_mapa_ultima`, gravado
  a cada mudança de camada ou de fundo): ao abrir sem link, camadas e fundo voltam; o enquadramento e a área do CAR não.
- **Preferências na conta**: a tabela de sempre (`preferencias_mapa`, migration 064) ganhou `dados.chaves` = espelho das
  chaves de `WV_CHAVES_CONTA` (`js/mapa-vista.js`). Chave nova de preferência do mapa que deva valer em outro aparelho
  entra nessa lista. `_prefsCarregar` agora roda ANTES de montar o mapa (até 4 s) e **só se grava na conta depois de ler a
  conta** (`_prefsLido`): aparelho novo sem rede não apaga a cópia.
- Ícones novos em `BICON_PATHS`: `link`, `bookmark`, `box-select`.
- Guarda: `tests/mapa-dados.test.js` (9; contrafactual conferido — sem o agendamento pela captura, a UC some do painel;
  sem `_wdEhPonto`, o balão de ponto vira painel).
## Regra do sistema — projetos de acompanhamento do Mapa das UCs (WebGIS etapas 3 e 4, migrations 373–374b, 20/12/2026)
Pedido do dono: "salvar projetos para acompanhamento por usuários". Tela em `js/mapa-projetos.js` (prefixo `pj`) +
`css/mapa-projetos.css`, no tema "Projetos" da gaveta (`pjPainelHTML`/`pjMontarPainel`); a janela antiga `#proj-overlay` e o
leaflet-draw (unpkg) saíram do mapa.
- **Um projeto** = dados (título, tipo, situação, UC, observações), **itens** no mapa (`projeto_itens`: área, linha, ponto ou
  feição guardada do "Neste ponto", PostGIS 4326, cor, `origem` jsonb ≤ 8 KB, medida em ha/m calculada no banco), a **vista**
  (`projetos_analise.vista` = o mesmo objeto de `wvAtual()`), **pessoas** (`projeto_pessoas`, editor|leitor), quem **segue**
  (`projeto_seguidores`), **diário** (`projeto_diario`, só inclusão) e **histórico** (`projeto_eventos`). Nada se apaga:
  item e pessoa saem com `ativo = false`.
- **Quem vê = `projeto_pode(projeto, 'ver'|'editar'|'gerir')`, fonte única** (policies e RPCs). super_admin tudo; quem criou e
  o responsável tudo; `privado` = mais ninguém (nem gestor); gestor vê e gere o resto; editor escolhido edita (desenha,
  guarda feição e vista), nunca gere (dados e pessoas); leitor e setor só veem; `setor` = **a linha do setor de quem criou**
  (`projeto_mesmo_setor`: a própria unidade, acima e abaixo — CBIO não vê projeto do DEUC). Criador sem lotação ⇒ vê quem
  tem o módulo Mapa (fail-open; 14 de 71 servidores tinham lotação em 20/12/2026). Diário e seguir: basta ver.
- **Escrita só por RPC** SECURITY DEFINER (`projeto_salvar`, `projeto_item_salvar`/`_remover`, `projeto_vista_salvar`,
  `projeto_pessoas_salvar`, `projeto_seguir`, `projeto_diario_anotar`); tabelas novas com SELECT pela policy e sem escrita
  pelo cliente. Leitura da tela: `projetos_listar()` (relação meu|comigo|setor) e `projeto_detalhe(id)` (jsonb). Camada do mapa:
  `projetos_itens_mapa()`. Erro `projeto: texto` → a tela mostra só o texto. Trilha de auditoria em `projetos_analise` e
  `projeto_pessoas`. ROPA TRAT-023.
- `projetos_analise.geom` é LEGADO: a área antiga virou o 1º item (373b). `notificacoes.projeto_id` (FK) passou a existir —
  as migrations 010/011 nunca tinham sido aplicadas e o Painel do Gestor embutia `projeto:projetos_analise` sem a coluna.
- **Desenho**: Leaflet-Geoman Free **2.20.9 guardado em `js/vendor/`** (MIT), carregado no 1º uso (`pjGeoman`) e ligado no mapa
  já criado (`L.PM.reInitLayer`). Barra `#pj-barra-desenho` com Concluir/Cancelar; Esc em captura cancela sem sair da tela
  cheia. **Enquanto desenha, o "Neste ponto" não abre** (`pjDesenhando()` em `_wdAtivo`) — sem isso o clique do desenho dentro
  de uma UC abria o painel e a área não fechava.
- **"Guardar no projeto"** no "Neste ponto" (`pjGuardarFeicao`): lista só projetos que a pessoa edita (ou "Novo projeto…");
  guarda uma CÓPIA do desenho e até 20 atributos (sem campos `_*`); feição com mais de 20 mil vértices é simplificada.
- Alerta → projeto (`abrirModalProjeto(alerta)`, `?alerta_projeto=` de Alertas Ambientais) cria o projeto e o ponto "Local do
  alerta" (centro do polígono do DETER). Títulos antigos com emoji aparecem limpos (`_pjTitulo`; o dado não mudou).
- Janela do projeto = `.modal-overlay.mesa-ov.pj-ov` (z 700: acima do mapa em tela cheia, que é 300).
- **Etapa 4 (migrations 374/374b, 20/12/2026) — acompanhamento:**
  - **Avisos = notificações** (`notificacoes.projeto_id`, `meta.subtipo` = `projeto_alertas|projeto_focos|projeto_diario|projeto_mudancas`)
    para quem segue, com a escolha de cada um em `projeto_seguidores.avisar_*` (`projeto_avisos_salvar`). Só no sino, sem e-mail
    (decisão do dono). **O sino é o botão Projetos do trilho do mapa** (contador `#wg-n-projetos` + lista "Avisos" no painel,
    `pjAvisosAtualizar` a cada 5 min): o Painel do Gestor só existe no menu da DEUC e quem segue de outro setor nunca veria o aviso
    lá. Um aviso não lido por assunto: o próximo soma nele (`meta.contagem`), sem enxurrada. Quem fez a mudança não é avisado.
    Regra em `_projeto_avisar` (interna), chamada por `_projeto_evento` (menos vista e criação) e pelo diário.
  - **Rotina diária** `projeto_avisos_rotina()` (pg_cron `projeto-avisos-diario`, 10:05 UTC, depois de alertas 09:00 e focos 09:15):
    alertas e focos dos últimos 3 dias que caem nas áreas do projeto ou até `projetos_analise.raio_km` (0–20; ponto/linha sem raio =
    200 m), só projetos em rascunho/análise com quem siga; dedupe em `projeto_avisos_enviados` (um aviso por alerta/foco por projeto).
  - **"O que mudou desde…"** = `projeto_mudancas(projeto, desde)` (desde NULL = última visita, `projeto_visitas`; senão 30 dias):
    alertas (pela data em que o sistema os recebeu), focos, área desmatada somada, anotações e alterações de OUTRAS pessoas. A tela lê
    as novidades ANTES de `projeto_marcar_visto` (que também marca os avisos do projeto como lidos) — o contrário zeraria tudo; o teste
    trava a ordem. A visita usa `clock_timestamp()` (374b): com `now()` a alteração feita na mesma transação contava como novidade.
    "Mostrar no mapa" desenha alertas (vermelho) e focos (laranja) numa camada temporária, fora do catálogo.
  - **Tarefas ligadas**: `projeto_tarefa_criar` (quem edita; destinatário que não vê o projeto entra como leitor; prazo vira `sla_prazo`)
    → notificação `meta.subtipo = 'tarefa_projeto'`; conclui quem recebeu ou quem edita (`projeto_tarefa_concluir`). A seção Tarefas
    lista também a notificação de origem (Painel do Gestor). Projeto **concluído/arquivado resolve** a notificação de origem e as
    tarefas; **em análise** põe a de origem em análise (gatilho `trg_projeto_sincronizar_notificacoes`).
  - **Painel do Gestor**: `criar_projeto_de_notificacao` nunca tinha existido no banco (só no arquivo da 010) — o botão "Criar projeto"
    dava erro. Recriada no modelo novo: setor de quem cria, a área do alerta vira item, quem cria passa a seguir. A 010 previa também
    `projetos_analise.notificacao_id`: **não entra** (duas chaves entre as tabelas tornariam ambíguo o embed `projeto:projetos_analise`
    do Painel). Card do projeto no Painel ganhou "Abrir no mapa" (`mapa.html?projeto=<id>`, `pjAbrirDoEndereco`).
  - `projeto_pode` virou atalho de `projeto_pode_u(uid, projeto, ação)` (interna), usada pela rotina e pelos avisos.
  - Relatório A4 do projeto = etapa 5 (folha cartográfica).
- Guardas: `supabase/tests/mapa/10_projetos.sql` (27 casos de acesso e validação) e `20_acompanhamento.sql` (25: o que mudou,
  avisos com escolha e soma, rotina com dedupe, visita, raio, tarefas, Painel do Gestor), rodados em PRODUÇÃO numa transação que
  termina com RAISE — nada fica gravado. ⚠️ Nesses testes a troca de usuário (`set_config`) fica FORA do bloco `BEGIN…EXCEPTION`:
  o erro desfaz o `set_config` feito dentro dele e o resto do teste passa a rodar como outra pessoa. `tests/mapa-projetos.test.js`
  (17, página real + banco falso; contrafactual conferido: sem a trava do desenho, com botões para leitor, com a visita marcada
  antes de ler as novidades e com o raio liberado para leitor, reprova).
## Regra do sistema — folha cartográfica única (WebGIS etapas 5 e 6, 20/12/2026)
`js/mapa-folha.js` (prefixo `fol`) é a fonte ÚNICA de mapa impresso nas saídas novas (decisão D3 de
`docs/mapa-ucs/plano-webgis.md`). Usada hoje por "Imprimir" do Mapa das UCs (`js/mapa-imprimir.js`, chamado por `CART.imprimir`)
e pelo "Relatório (A4)" do projeto (`js/mapa-projeto-relatorio.js`). Os relatórios antigos (laudos CAR, CAR na UC, dossiê…)
passam para ela na etapa 6 — até lá seguem com `js/mapa-moldura.js`.
- **A folha inteira é UM SVG em milímetros** (A4 297×210 / A3 420×297, deitada ou em pé). O mesmo SVG é a prévia na tela e o
  PDF: **vetorial**, pelo svg2pdf.js 2.9.0 (`js/vendor/`, MIT) sobre o jsPDF 2.5.2 e a DM Sans de `js/biomonitor-pdf-fonts.js`,
  tudo carregado no 1º uso (`folCarregarLibs`). Só o fundo e as camadas de imagem são raster (ladrilhos montados num canvas,
  `folQuadroTiles`). Nada sai do navegador. Nunca voltar a "fotografar" a tela nem a imprimir o `#mapa` da página.
- **16 elementos**: timbre (Acre à esquerda, SEMA à direita, protocolo), título e subtítulo, moldura dupla, grade UTM rotulada
  (E/N) + graus nas bordas, norte, escala gráfica **e** numérica (a numérica diz que vale só na folha a 100%), referência
  (SIRGAS 2000 + fuso UTM), localização (Acre no Brasil + a área no Acre), legenda, fontes, notas ("sem valor registral"),
  elaboração (quem, quando, de onde), coordenada do centro em graus e UTM, "Página X de Y · Prot.". `folMontar` devolve
  `elementos`; bloco que não cabe sai e vira aviso.
- **Legenda e fontes são GERADAS do que foi desenhado** (`folLerMapa` lê o catálogo único): camada ligada sem desenho no
  recorte não entra; dentro da camada, classe entra se a cor dela foi usada (se nenhuma casar, entram todas). O que não está
  no catálogo entra por `extras` (itens do projeto). Camada nova no mapa = registrar no catálogo, como já era a regra.
- **Letra mínima 6 pt** (`FOLHA_LETRA_MIN_PT`, o próprio `_folTexto` não desce disso). Texto sempre com `font-weight`
  explícito e `folDesenharNoPdf` põe a fonte normal antes do SVG: o svg2pdf só troca de fonte quando acha que mudou, e o
  negrito deixado pela tabela (autotable) vazava para a folha inteira (achado no teste).
- **A DM Sans do PDF não tem ′ nem ″**: minutos e segundos saem com `'` e `"` (o PDF apagava os dois em silêncio). Caractere
  novo na folha = conferir no PDF de verdade.
- **Fundo**: o Google da tela não libera a imagem (canvas contaminado). "Como na tela" troca satélite/híbrido por Esri World
  Imagery e ruas por OSM, e a troca fica escrita nas fontes (`FOLHA_FUNDO_DA_TELA`). Fundo que falha = folha sem fundo + aviso;
  camada de imagem que o servidor não libera = fora da folha + aviso. Nunca imagem em branco calada.
- Relatório com várias páginas: página 1 em branco, texto (autotable) a partir da 2, conta o total, desenha a folha na 1 e o
  timbre/rodapé (`folTimbreSVG`/`folRodapeSVG`, o mesmo desenho) nas outras.
- Prévia = `folAbrirPrevia` (`.modal-overlay.mesa-ov.fol-ov`, z 700, acima do mapa em tela cheia; a folha é papel, branca nos
  dois temas, `css/mapa-folha.css`).
- Guarda: `tests/mapa-folha.test.js` (7; `FOLHA_SAIDA=<pasta>` guarda os PDFs). Contrafactual conferido: legenda sem o filtro
  por cor, camada sem desenho na legenda e o negrito vazando reprovam.
- **Etapa 6 — os relatórios antigos passaram para ela**, pelo **`folQuadro`** (só o mapa, de W×H mm, para dentro de relatório
  HTML ou PDF: moldura dupla, grade, norte, escala gráfica e numérica, localização no canto; legenda e fontes geradas do
  desenho) + `folDesenhos(gj, estilo)` + `folLegendaGrupos` + `folLegendaHTML`/`folLegendaPdf`. Quem usa:
  laudos CAR/UC (`js/relatorio-car.js`, `_relDesenharQuadro`: localização = o Acre inteiro sem satélite, com municípios e o
  imóvel marcado; detalhe com a UC quando há sobreposição e só as classes PRODES desenhadas; consolidado com uma cor e um nome
  por imóvel; laudo de UC desenha os CARs sobrepostos), CAR na UC (`carucMapaGeral`: **mapa geral da UC sempre**, tela e PDF),
  dossiê ao IMAC (dois quadros vetoriais), Água (página do mapa no PDF e slide no PPTX, `js/relatorio-mapas.js`
  `aguaRelMapaQuadro`, só quando a página passa as coordenadas — mesa e público passam), RH (mapa das estações no relatório
  diário, `rhRelMapaQuadro`) e Biomonitor ("Mapa em PDF" = `folAbrirPrevia` com praias e ninhos). Os mapas por titular do CAR
  na UC seguem com `js/car-uc-mapa.js` (SVG próprio, numerado como a tabela).
- Recorte que atravessa fusos UTM (mais de 4° de longitude, ex. o Acre inteiro) usa **grade em graus** — a UTM dava leste
  negativo ("-0 E"). Referência diz qual grade.
- `folDesenharNoPdf` chama o svg2pdf **pela função** (`svg2pdf.svg2pdf`), não `pdf.svg`: o jsPDF copia os plugins na criação, e
  um documento criado antes de o svg2pdf carregar não tem o método. E troca o `width="180mm"` por número: com "mm" o svg2pdf
  aumentava o desenho (o mapa saía da página).
- PowerPoint não lê o SVG: `folQuadroParaPng` (imagem) + legenda em texto ao lado.
- Página que usa quadro: `<script src="../js/vendor/proj4-2.11.0.min.js">` (grade UTM) e `../js/mapa-folha.js` antes de quem chama;
  `css/mapa-folha.css` quando mostra quadro na tela.

## Regra do sistema — Mapa das UCs: analisar área, 3D, camadas leves e projeto em campo (WebGIS etapa 7, 20/12/2026)
Os 4 opcionais do plano (`docs/mapa-ucs/plano-webgis.md`, etapa 7), todos escolhidos pelo dono.
- **Analisar área** (`js/mapa-analise.js`, prefixo `wan`, vista `analise` da gaveta + botão "Analisar" no trilho, "Analisar esta
  área" no "Neste ponto" e nos itens de área dos projetos): desenhar (Geoman, `pjDesenharForma` de `js/mapa-projetos.js`),
  enviar (KML/KMZ/GeoJSON/shapefile .zip) ou escolher uma área, faixa opcional (`turf.buffer`). Cruza no navegador UC, TI,
  assentamentos, municípios (arquivos de `data/`), ZEE II e III (`_zeeCarregar`/`zim*`) e PRODES (`carucBuscarProdes`, a mesma
  rotina do CAR na UC, `js/car-uc-relatorio.js` carregado sob demanda; até 1 milhão de ha); no banco, numa chamada,
  `mapa_analisar_area(geojson)` (migration 375, `pode_ver('mapa')`, até 5 milhões de ha, ~2 s para 870 mil ha): alertas 90 dias,
  focos 7 dias e por ano (`focos_linha_tempo_em`, só até 1 milhão de ha), embargos sem descrição, **ASV sem CPF/CNPJ/detentor/
  nome do imóvel**, ocorrências só para quem vê Ocorrências. CAR opcional até 300 mil ha (SICAR). **Nada é gravado.** Relatório
  na folha cartográfica (`wanRelatorio`, mesmo molde do relatório do projeto). A gaveta fecha enquanto desenha (ela cobria o mapa).
  Testes: `tests/mapa-analise.test.js` (4).
- **Relevo 3D** (`js/mapa-3d.js`, prefixo `w3d`, botão "3D" no alto e em Ferramentas): MapLibre GL 5.6.0 **guardada em
  `js/vendor/`** (BSD-3, licença ao lado), Terrain Tiles (s3.amazonaws.com) + Esri até o nível 17; CSP `connect-src` ganhou
  `https://s3.amazonaws.com` e `https://server.arcgisonline.com` (a MapLibre busca os ladrilhos por fetch). Camadas ligadas do
  catálogo por cima com a cor da 1ª linha da legenda; altitude = terreno ÷ exagero; Esc (captura) volta ao 2D no lugar do 3D.
  Testes: `tests/mapa-3d.test.js` (2; o navegador do teste roda com SwiftShader).
- **Camadas mais leves** (`scripts/camadas-leves.js`, reprodutível, nunca editar os arquivos à mão; `--conferir` só confere):
  medido — o ZEE Fase III (716 mil vértices, raster vetorizado) parava a tela ~0,3–0,5 s a cada zoom; canvas piorou o arrasto.
  Até o zoom 10 o mapa desenha `data/zee/fase3_gestao_visual.geojson` (mapshaper 0.6.102 só no script, `-simplify 20%
  keep-shapes`, 295 mil vértices; mesmas feições, ordem e propriedades, conferido pelo script; `gerado.origem_sha256`); o
  arquivo inteiro só é baixado ao aproximar (`ZEE_VISUAL`, `_zeeZoomMudou`). **Clique, áreas, relatórios e análise usam o inteiro
  quando ele já veio** (`_zeeReg` prefere o inteiro). Versão de desenho com nº de feições diferente do manifesto é ignorada.
  O workflow `zee-acre.yml` roda o script ao converter. `uc_acre` (16 casas decimais) e `ti_acre` (8) foram a 6 casas
  (4,6 → 1,1 MB e 1,9 → 1,6 MB). FlatGeobuf não entrou: as feições do ZEE cobrem o estado inteiro (filtro por retângulo não
  ajuda) — o que pesa é o número de vértices.
- **Projeto em campo sem sinal** (`pages/projeto-campo.html` + `js/projeto-campo.js`, `js/projeto-campo-offline.js` (IndexedDB
  `siguc_projetos_v1`), `js/projeto-campo-sync.js`, `css/projeto-campo.css` sobre a base `css/socio-app.css`): 6º PWA
  (`VERSOES.projetos`, escopo próprio; sem APK). Login SIGUC + PIN; "Levar para o campo" guarda o `projeto_detalhe` no aparelho;
  sem internet abre o desenho, os limites das UCs/municípios (no shell) e a posição (watchPosition só com a tela do projeto
  aberta; satélite só com internet). Anotação guardada no aparelho e enviada pela fila com `projeto_diario_campo` (migration 377,
  idempotente por `uuid_cliente`; `projeto_diario` ganhou `origem`, `registrado_em`, `lat/lng/precisao_m`); o ponto só vai se a
  pessoa deixar marcado. Erro `projeto: …` = "não enviada" com o motivo; queda de rede = pendente. Na mesa: botão "Levar para o
  campo" no projeto e, no diário, selo "em campo" + "Ver o ponto no mapa". ROPA TRAT-023 atualizado. **Mudou
  `css/socio-app.css`? Subir também `VERSOES.projetos`.** ⚠️ A base visual zera as transições com "reduzir movimento": o mapa do
  app nasce com `zoomAnimation: false` nesse caso — com a animação ligada a camada ficava presa em escala 16× (achado no teste).
  Testes: `tests/projeto-campo.test.js` (3) e `supabase/tests/mapa/30_diario_campo.sql` (produção, transação desfeita).
  Pendente: foto na anotação de campo e o aviso de privacidade próprio (`lgpd_documentos`, `app = 'projetos'`).

## Regra do sistema — painel do imóvel do CAR no Mapa das UCs (29/12/2026)
Clicar num imóvel abre o painel no lugar do "Neste ponto", com três abas (Imóvel, Análise, Marcados). O da zona de manejo e o do alerta usam a mesma moldura, um de cada vez
(`cpnFecharOutros`).
- **Uma fonte para a tela e para o PDF: `js/mapa-car-dados.js`** (prefixo `cpn`): situação, UC, focos, autorizações, desmatamento, frases e recomendação.
  `js/relatorio-car.js` só monta as folhas. Tela em `js/mapa-car-painel.js`; zona em `js/mapa-zona-painel.js` (`zp`); estilo em `css/mapa-car-painel.css`.
- **Falha de consulta nunca vira zero nem "não há"**: o `/api/prodes-proxy` devolve 200 com a lista vazia e `_error` quando o INPE falha, e a RLS de `sinaflor_asv` devolve
  vazio para alguns perfis (por isso `mapa_asv`). Cadastro: `null` = fora da planilha; erro = "não foi possível consultar".
- **Focos do imóvel = `mapa_analisar_area` (polígono)**. O `/api/focos-proxy` conta o retângulo em volta: só serve para as últimas horas, filtrado pelo desenho.
- **UC pelo desenho do imóvel**, nunca por `_carUCAtual`, que guarda também município ("mun_…"), assentamento e consulta. Módulos fiscais: `m_fiscal` do SICAR.
- Ano PRODES 2008 = consolidado (marco 2009, como no CAR na UC). Desmate sem autorização localizada = **"a verificar"**: nada de crime, infração ou "ilegal" até o Jurídico
  responder `docs/car/textos-para-o-juridico.md`.
- Embargos: `cpnEmbargos` sobre `_relEmbargos`, a mesma regra do PDF. **CPF/CNPJ só por `cpnMascararDoc`, no formato de `car_mascarar_documento`**: dois recortes diferentes do mesmo
  número, juntos, mostrariam ele inteiro.
- O nome do titular só é pedido quando vai ser mostrado (aba Imóvel e relatório): cada consulta fica registrada. Marcados é uma lista só, de todos: tirar todos pergunta antes.
- Aparência é prévia (`cpnPrevia`, lida por `_estiloCAR`) até salvar. Desenho da análise no mapa entra no catálogo (`car-analise`, `zona-analise`), que faz a legenda.
- **CAR no Catálogo = `js/mapa-car-tema.js`** (`ctm`): situação e cor (`CAR_SITUACOES`, usada também na legenda), aparência guardada na conta. O painel da gaveta é refeito a cada
  abertura: estado sai de variável, nunca do que está marcado na tela. "Analisado, aguardando…" é "Já analisado", não "Aguardando análise".
- **Por município = o município que o SICAR informa**, nunca o retângulo em volta (Rio Branco dava 17.670 imóveis; são 8.454).
- **Consultar = `js/mapa-car-consulta.js`** (`ccs`). Nome e documento na planilha (`car_buscar_local`, migration 465: sem acento, palavras em qualquer ordem, até 500), situação sempre do
  SICAR. Busca por pedaço do número só pede o titular até 10 resultados: cada pedido fica registrado como acesso.
- **Alerta = `js/mapa-alerta-painel.js`** (`alp`): "No alerta" lê dentro do desenho do DETER (`alertas_ambientais.poligono`); "Em volta", 5 km. A UC inteira se lê no Painel de Fogo.
- Janela do CAR = `.modal-overlay.mesa-ov.car-ov` (z 700, acima do mapa em tela cheia).
- Guardas: `tests/mapa-car-painel.test.js` (19), `tests/mapa-car-consulta.test.js` (11), `tests/mapa-alerta-painel.test.js` (7), com a página de teste em `tests/fixtures/mapa-car.js`;
  `supabase/tests/car/35_busca_car.sql`. Contrafactual conferido.

## Regra do sistema — painéis na tela cheia do mapa
Em `pages/mapa.html`, TODO painel do nível do `<body>` (CAR, PRODES,
projeto de análise, análise do alerta, painel-resumo, barra de
progresso) sumia no modo imersivo. Eram DUAS causas independentes —
corrigir só uma não resolvia:
1. **Empilhamento**: `.mapa-wrapper.imersivo` tinha `z-index:2000` e os
   painéis vão de 600 a 800. O wrapper pintava por cima, e isso
   acontecia ANTES de qualquer fullscreen — por isso o sintoma aparecia
   até no Safari do iPad, que não tem `requestFullscreen` fora de
   `<video>`. Agora o wrapper é `z-index:300`: ele só precisa cobrir a
   sidebar (100; 200 no mobile). **Manter a faixa 600–800 livre** é o
   que faz painel novo aparecer sem entrar em lista nenhuma.
2. **Top layer**: `requestFullscreen()` era chamado no wrapper, o que o
   promove à top layer, onde só ele e seus DESCENDENTES são pintados —
   um irmão não renderiza nem com `z-index:99999` (medido). Agora a
   tela cheia é pedida em `document.documentElement`. Quem dá o visual
   imersivo é a classe `.imersivo` (`position:fixed; inset:0`), não o
   fullscreen nativo; pedir na raiz não muda nada visualmente e mantém
   a página inteira dentro da subárvore.
Mesma família da armadilha da barra do Frota: um ancestral muda as
regras de renderização dos descendentes. Elemento novo que precise
aparecer no imersivo = ficar na faixa acima de 300 e NÃO virar irmão
de um elemento em fullscreen.
Os painéis da direita (imóvel, zona, alerta, resumo) moram dentro do `.wg` e por isso já acompanham a tela cheia.
Guarda: `tests/mapa-telacheia.test.js`. A verificação é por PIXEL de
propósito — `checkVisibility`, `getBoundingClientRect` e
`elementFromPoint` reportam o painel como visível nos dois bugs, porque
descrevem o layout, não o que foi pintado. Não precisa decodificar PNG:
compara-se o recorte 1×1 do painel com o do fundo; bytes iguais = o
painel não pintou nada ali.

## Relatórios de consumo de combustível
Cálculo em UM lugar só: `js/frota-consumo.js`
(`frotaConsumoVeiculo` / `frotaConsumoAgregado` / `frotaConsumoTexto`).
Nunca reimplementar nas páginas — antes eram 3 cópias do mesmo bloco,
com o mesmo bug. No cliente, sem RPC/view nova.

Método: agregado por odômetro — km total ÷ litros totais. A janela vai
do 1º ao último abastecimento; os litros que contam são os de TODOS
menos o do PRIMEIRO (o combustível dele foi queimado antes da janela
começar; já o do último repõe o gasto que o odômetro dele mesmo já
mede). Km/L para hodômetro, L/h para horímetro (embarcações).
NÃO usa `tanque_cheio` — campo que o motorista marca por hábito, não
por medição. Precisa de 2+ abastecimentos com km entre eles.
Guarda de cauda: abastecimento recente sem km rodado (odômetro igual
ao anterior) é descartado — jogaria litros no denominador sem km no
numerador. Erro de fronteira (nível do tanque no 1º vs último) é
inerente ao método agregado e se dilui com o histórico.
Base: migration 192 garante medidor sempre crescente; a view
vw_frota_abastecimentos_detalhe já traz litros_final/valor_final
ajustados e placa/modelo/medidor.

Três superfícies consomem a função (todas devem ser tocadas juntas):
- App do motorista (aba Resumo, `renderFmResumo` em js/frota-motorista.js):
  números do próprio motorista, por veículo usado. Conta abastecimentos
  pendentes+validados (rejeitados ficam fora — dado contestado).
- Mesa (ficha do veículo em `js/frota-veiculos.js`, seção Consumo): só abastecimentos VALIDADOS (mesma regra do
  restante do módulo — contrato/fonte já classificados pela gestão).
- Dashboard (frota-dashboard.html → consumoPorVeiculo): só validados;
  KPI geral da frota usa `frotaConsumoAgregado` (soma km ÷ soma
  litros), nunca média das médias — senão uma moto que rodou 200 km
  pesa igual a uma caminhonete que rodou 20.000.
Divergência intencional: o app conta pendentes e as telas de mesa não,
então o mesmo veículo pode mostrar números diferentes nas duas.

## Regra do sistema — barra inferior do app Frota fora do que anima
A `.fm-abas` (barra de abas do frota-app.html) vive num host próprio,
`#fm-nav-host`, IRMÃO de `#app` — nunca dentro da `.fm-shell`. Montada
por `montarBarraNav(modo)`; `montarBarraNav(null)` limpa (obrigatório em
toda tela sem abas: login, seletor de perfil, carregamento inicial).

Motivo: `transform` diferente de `none` num ANCESTRAL faz o elemento
virar containing block dos descendentes `position: fixed` (CSS
Transforms L1). Enquanto a barra era filha da `.fm-shell` — animada por
`entrarModo` via `fwTransicaoTela` —, ela se posicionava pelo fim do
DOCUMENTO em vez da viewport: sumia nas abas que rolam (Dados,
Histórico, Config, Viagem, Solicitar), "voltava" só ao rolar até o fim,
e a área de toque descolava da pintada (barra visível, botões mortos).
A regressão voltou 3 vezes porque foi diagnosticada como bug de
composição do WebKit; não é — reproduz no Chrome desktop.

Três travas, todas necessárias:
1. Barra fora de qualquer contêiner animado (acima).
2. `.fw-tela-*` usam `fill-mode: backwards`, NUNCA `both` — com `both`
   o `transform: translateX(0)` do keyframe final persiste para sempre.
   `fwTransicaoTela` ainda remove a classe no `animationend` (filtrando
   `ev.target`, que o evento borbulha).
3. Nada de `transform`/`will-change: transform` na própria barra — o
   centramento usa margem negativa, não `translateX(-50%)`.

Guarda: `tests/frota-app-barra.test.js` (17 testes, 3 modos, com a luz da barra) — barra na
viewport, zero transform nos ancestrais, fixa ao rolar, e clique real
chegando ao botão. Qualquer elemento fixo novo no app deve seguir a
mesma regra.

## Regra do sistema — barra de vidro dos apps de campo (28/12/2026)
Frota, Água, Brigadas e Biomonitor têm a mesma barra de botões: `css/barra-vidro.css`, fonte única do formato e do vidro (classe `barra-vidro` no `<nav>`).
- **Escolha do dono**: vidro na cor de cada app e **todo botão é um círculo do mesmo tamanho nos quatro** (60 px; só encolhe, sempre redondo, quando não cabe).
- Cada app declara no próprio CSS só `--bv-n`, `--bv-gap`, `--bv-cor`, `--luz-cor` e `--luz-cor-alerta`. Botão de ação (Registrar, Novo ninho) = `bv-acao`.
- **Nome de 10 px**: exceção do dono à letra mínima de 14 px do app no sol, só na barra. É a maior com que "Campanha" cabe; nome novo mais comprido não cabe.
- O brilho reduzido do fundo (`brightness(.6)`) é o que mantém a letra legível. Mexeu na cor ou na transparência ⇒ o teste mede de novo sobre seis fundos.
- Nada opaco atrás da barra (o degradê da Frota saiu): sem conteúdo passando, não há vidro. Sem suporte ao desfoque, a barra fica lisa.
- Os apps Diagnóstico, Projetos e Pesquisa em campo seguem com a barra antiga de `css/socio-app.css`.
- ⚠️ Foto com `deviceScaleFactor: 2` do Playwright mostra o texto nítido na beira do vidro: é defeito da emulação. Para fotografar, `--force-device-scale-factor=2`
  no navegador e `viewport: null`.
- Guarda: `tests/barra-vidro.test.js` (10, página real dos quatro).

## Regra do sistema — anel/bastão da barra de navegação (os 4 apps de campo)
**No Frota** a barra é a `.fm-abas`. A entrega 2 tinha tirado a luz e o dono sentiu falta: **não tirar de novo**.
- O módulo mede o `<button>`: nada de `transform` nele (mediria o tamanho encolhido); quem encolhe ao toque é o ícone.
- O selo leva `fm-badge fm-selo`: é por `fm-badge` que a luz fica âmbar na aba com número.
- `fmSelo` só mexe no `hidden` se mudou: regravar o atributo no meio da troca de aba corta a luz no caminho.
- **`.fm-shell` corta a largura** (`overflow-x: clip`): a tela que entra de lado alargava a página por 240 ms, e no celular a barra fixa
  alargava junto (a luz parava fora do ícone).
- `touch-action: none` na barra é o que deixa arrastar a luz com o dedo; gesto cortado pelo Android devolve a luz à aba aberta (`fmLuz`).

O que segue descreve a primeira versão da luz (o módulo não mudou); o formato da barra hoje é o de `css/barra-vidro.css`.

A aba ativa das 4 barras (Brigadas, Biomonitor, Frota, Água) tinha um
preenchimento translúcido estático que trocava de botão por classe —
o olho não acompanhava de onde veio. Proposta apresentada como
Artifact (dois vídeos de referência analisados quadro a quadro, com o
efeito implementado e medido no laboratório antes de codar — nunca
supondo número). Trocado por um indicador em anel/bastão: um
`<rect rx>` SVG com duas pontas independentes que **circunda** o
botão (nunca cobre ícone nem rótulo — diferente da 1ª proposta, uma
pílula de vidro preenchida, descartada por medir fantasma duplo no
rótulo de 9px mesmo depois de ajustar escala/amortecimento).

- **Regra que segura tudo**: sempre um ANEL numa aba (`ax === bx`, o
  retângulo vira círculo) ou um BASTÃO reto entre duas. Nunca uma
  curva, nunca uma ponta solta no ar. Duas molas independentes —
  cabeça (`ax`) fixa, cauda (`bx`) com rigidez que cresce conforme a
  DISTÂNCIA que falta (nunca a velocidade, que passa por zero no
  sobrepasso). Constantes calibradas por varredura numérica para a
  nossa geometria (350–420ms), não copiadas do vídeo de referência
  (que dava ~600ms nesta geometria — barra tocada o dia inteiro em
  campo pede mais rápido).
- **Fonte única**: `js/luz-nav.js` + `css/luz-nav.css` — mesma lição
  de `js/pin-baralho.js`/`js/frota-consumo.js`. API de uma função:
  `luzNavMontar('.pill-nav')`, chamada de dentro da função central de
  troca de tela que cada app já tem (`mostrarTela` do Brigadas/Água,
  `bioMostrarTela`, `montarBarraNav` do Frota) — nenhuma tela nova
  precisa chamar nada. O resto é `MutationObserver` na classe `.ativa`
  que essas funções já tocam.
- **Raio do anel vem do PRÓPRIO botão** (`getBoundingClientRect`),
  nunca fixo — cobre os 52px de Brigadas/Água/Biomonitor, os 48px do
  Frota normal, os 54–56px da aba primária do Frota e as reduções nos
  breakpoints de 380px/330px, tudo sem config por app.
- **Cor**: uma por app (`--luz-cor`, sempre `var()` com fallback —
  nunca declarada dentro do módulo, mesma armadilha documentada em
  `css/pin-baralho.css`: declarar ali venceria a barra e pintaria os
  4 apps iguais). Reaproveita os tokens que já existiam —
  `var(--soft)` em Brigadas/Água, `var(--bio-soft)` em Biomonitor,
  `var(--verde-c, #52B788)` no Frota (não `--fw-green`, que é só das
  telas de login/PIN — achado lendo o próprio uso do app antes de
  inventar cor nova). **Exceção semântica**: crachá de pendência
  visível (Fila, o pontinho de update no Config) puxa a cor para
  `--luz-cor-alerta` — detecção genérica por 3 nomes de classe de
  badge conhecidos (`.pill-badge`/`.bio-pill-badge`/`.fm-badge`),
  nenhuma tela precisa marcar nada.
- **Empilhamento**: a luz é `z-index:1` DENTRO da barra; os botões
  sobem para `z-index:2` só quando `.tem-luz` está presente (gate que
  também é a degradação em silêncio — sem o módulo carregado, nenhum
  z-index novo entra e a barra funciona exatamente como antes). O
  crachá, filho do botão, herda a camada de cima de graça — não
  precisou de z-index próprio.
- **Arrastar a luz pela barra**: solta imantada na aba mais próxima
  via `.click()` no botão — nunca reimplementa o que aquele clique
  faz. ⚠️ **Achado testando, não suposto, dois bugs reais**: (1) um
  toque comum já É um `pointerdown`+`pointerup` (é assim que o
  navegador gera o `click` nativo) — sem um limiar de movimento
  (6px), TODO toque também disparava a lógica de arrasto, com
  `.click()` sintético por cima do clique nativo que ia acontecer de
  qualquer jeito; (2) `setPointerCapture` chamado já no `pointerdown`
  (antes de saber se ia virar arrasto de verdade) redireciona o ALVO
  do `pointerup`/`click` sintetizado para a `nav` em vez do botão — o
  clique comum PARAVA DE NAVEGAR, em silêncio, porque
  `ev.target.closest('button')` no listener de clique da página
  passava a ver a nav como alvo. As duas correções: só marcar
  `arrastando` (e só capturar o ponteiro) depois que o movimento
  passa do limiar; um toque parado nunca chama nada além do que já
  chamava.
- **A chamada explícita de `luzNavMontar` NUNCA também sincroniza
  quando a barra já está montada** — outro bug real pego pelo teste:
  chamar `sincronizar()` ali TAMBÉM, além de deixar o
  `MutationObserver` interno entregar a mesma mutação, gravava
  `ultimoAtivo = destino` antes do observer rodar; quando o observer
  entregava a mesma troca de classe logo depois, via `ultimoAtivo ===
  ativo` e interpretava como "nada mudou" — o voo era cancelado antes
  do 1º quadro, sempre. `religar()` com o nó já certo não faz nada; só
  a 1ª montagem (ou o Frota recriando a barra do zero) sincroniza.
- **Só o Frota precisa da chamada explícita depois do 1º boot** — é o
  único app que RECRIA a `<nav>` inteira (troca de modo:
  motorista/gestor/solicitante), então `montarBarraNav(modo)` chama
  `luzNavMontar('.fm-pill-nav')` de novo a cada troca; a função é
  idempotente e religa sozinha no nó novo.
- **Peso do traço segue o ALONGAMENTO, não a velocidade** — mesma
  razão da cauda: a velocidade da cabeça passa por zero no
  sobrepasso, e um peso preso a ela afinaria o traço bem no meio do
  voo. O CSS do vídeo de referência liga a `--speed`, mas o
  COMENTÁRIO ao lado já explicava pelo alongamento — a implementação
  segue o comentário.
- **Contraste do rótulo inativo subiu de `.45`/`.5` para `.62`** nas
  4 barras, na mesma entrega (pedido explícito do usuário, registrado
  já na proposta) — `rgba(255,255,255,.45)` sobre `#0A1A0F` media
  ≈3,4:1, abaixo do mínimo de 4,5:1 para texto de 9px.
- Guarda: `tests/luz-nav.test.js` (12 testes) +
  `tests/fixtures/luz-nav-harness.html` (3 barras com a geometria
  real dos 4 apps — página vazia dedicada, mesmo motivo do
  `pin-baralho-harness.html`: as páginas reais declaram `let db`
  próprio e colidem). Os 12 cobrem a regra central (nunca forma
  aberta, amostrado quadro a quadro), o bastão abrindo de verdade, o
  peso engrossando, empilhamento (z-index + pixel do crachá), zero
  `transform` em ancestral, clique funcionando com a luz em voo,
  arrasto com solta imantada, cor não vazando entre 2 barras na mesma
  página, degradação em silêncio, `reduzir movimento`, raio
  acompanhando botões de tamanho diferente (Frota) e sobrevivência à
  barra sendo recriada do zero. `tests/frota-app-barra.test.js` (14,
  página real) e as suítes de Água/Biomonitor com página real
  (`agua-app-fluxo.test.js`, `biomonitor-login.test.js`) continuam
  passando sem alteração — confirma que a integração não regrediu o
  que já existia.
- `pwa/sw.js`: brigadas 270→271, biomonitor 43→44, frota 106→107,
  agua 34→35 (`js/luz-nav.js` + `css/luz-nav.css` nos 4 shells — os 4
  apps tocados na mesma entrega). Os 4 `build-www.mjs` nativos
  atualizados em paralelo (Biomonitor/Água transpilam para ES2017;
  Frota deriva a lista de sanidade de `ARQUIVOS_JS`/`ARQUIVOS_CSS`,
  só duas linhas mudaram lá).

## Passageiros da viagem (migration 235)
O que era texto livre (`frota_viagens.lista_passageiros`, migration
184 — "um nome por linha") virou registro estruturado: tabela
`frota_viagem_passageiros` (nome, `sexo` reaproveitando o enum
`sexo_participante` da 084, `necessidade_especifica`). Editor e
exibição vivem em UM arquivo, `js/frota-passageiros.js` — mesma
lição do `js/frota-consumo.js`; nunca remontar a lista na página.
API: `fpFormHTML({compacto})` (compacto = app, campos empilhados),
`fpPayload`/`fpDefinirLista`/`fpLimpar`, `fpDaViagem` (normaliza as
duas gerações de dado — cai no texto livre nas viagens antigas),
`fpResumoHTML`, `fpAlertaNecessidadesHTML`. Guarda:
`tests/frota-passageiros.test.js`.
- Solicitação passou a usar a RPC `frota_solicitar_viagem`
  (SECURITY **INVOKER**, não DEFINER): viagem + passageiros na mesma
  transação — com tabela filha, dois `.insert()` deixariam viagem sem
  os nomes se o segundo falhasse. A policy `frota_viag_insert` (158)
  continua sendo quem autoriza; a RPC não amplia privilégio nenhum.
- O `passageiros` (número) passa a ser derivado da lista quando ela
  existe, e segue editável para quem ainda não sabe os nomes.
- É por causa do ALERTA na aprovação que a necessidade é coletada:
  `#ap-alerta-necessidades` existe nas DUAS superfícies
  (frota-viagens.html e frota-app.html modo gestor) — par obrigatório.
- LGPD: necessidade específica é dado de saúde (Art. 5º, II) →
  `TRAT-017` no ROPA, base legal Art. 11, II, "b" + dever de
  acessibilidade (Lei 13.146/2015). Campo opcional, 200 caracteres,
  e purgado 90 dias depois da viagem por pg_cron
  (`frota_purgar_necessidade_passageiros`) — o nome fica os 5 anos da
  prestação de contas, a condição de saúde não. As sugestões de
  necessidade são lista FIXA no código: alimentar
  `frota_registrar_sugestao` (o catálogo aprendido da manutenção)
  espalharia o dado de um passageiro para todos os solicitantes.
- Vínculo com a base de usuários (migration 236): o campo nome tem
  busca incremental em `usuarios` (`fpNomeAlterado`/`fpBuscarUsuarios`
  em js/frota-passageiros.js) — quem já é cadastrado entra com
  telefone pronto. `frota_viagem_passageiros.usuario_id` guarda só o
  VÍNCULO (uuid); o telefone nunca é copiado pra linha, é resolvido ao
  vivo via join na view (`vw_frota_viagens_detalhe.passageiros_lista`),
  mesmo padrão de solicitante_nome/motorista_nome — não descola se a
  pessoa trocar de telefone depois. Sem RPC privilegiada nova: achado
  ao desenhar isto — a policy de SELECT de `usuarios` em produção
  (`usuarios_auth_select`) já libera qualquer autenticado a ler
  nome/telefone/cargo de qualquer colega, e essa policy NÃO está em
  nenhuma migration do repositório (drift, aplicada fora do controle
  de versão) — diverge do que a migration 001 e o ROPA (TRAT-001)
  descrevem. Não foi alterada nesta entrega; fica registrada como
  pendência de governança, não como bug desta funcionalidade.
  Passageiro vinculado NÃO é notificado (decisão de produto — só quem
  tem conta e foi de fato escalado/solicitou recebe notificação hoje).
- Divisão em vários veículos distribui os NOMES, não só o número
  (migration 236): `frota_aprovar_viagem_multipla` aceita
  `passageiro_ids` por alocação e reaponta cada linha de
  `frota_viagem_passageiros` pra viagem-filha certa — quem não é
  citado em nenhuma alocação fica na viagem-mãe (primeira alocação, id
  não muda), sem caso especial no código. Isso resolve sozinho o
  "ficar no histórico da viagem" e a visibilidade certa por motorista
  (a RLS da 235 delega pra policy da própria `frota_viagens`: o
  motorista da filha só vê os nomes apontados pro veículo dele). Na
  tela de aprovação (`_fvaDividir` em `js/frota-viagens-aprovar.js`/`ativarModoMultiploG` no app), a
  distribuição inicial é automática e igualitária (round-robin, só
  quando a viagem tem lista estruturada — `fpDistribuirLinhas`); o
  gestor remaneja depois pelo seletor de cada chip (`fpMoverPassageiro`
  /`fpChipsLinhaHTML`) — sem drag-and-drop, o projeto não tem essa
  dependência em lugar nenhum. Guarda: `tests/frota-passageiros.test.js`.
- Motorista revê os passageiros no check-out (`abrirModalCheckout`,
  `co-resumo`) — visível e destacado, SEM travar a ação: nada pode
  impedir o trabalho de campo (regra do sistema).
- Ainda em aberto: a RPC de divisão (186) não copia
  `cidade_origem`/`cidade_destino` para as viagens-filhas — lacuna
  anterior a esta entrega, sem relação com passageiros.

## Regra do sistema — capacidade do veículo e divisão automática
`frota_veiculos.capacidade_passageiros` = **passageiros ALÉM do
motorista** (caminhonete cabine dupla de 5 lugares = 4). Está no
`COMMENT` da coluna e no rótulo do cadastro (`frota-veiculos.html`).
Antes o rótulo era só "Capacidade (passageiros)" e a frota entrou com
os dois significados misturados — Ônix Plus (5 lugares) cadastrado
como 4, Amarok/L200/Triton (também 5) como 5 —, então o sistema
achava que uma caminhonete levava 5 passageiros e **um veículo só
"cobria" um grupo de 6**: a aprovação abria com um veículo e todos
dentro. Migration 242 fixa o significado e corrige os dados.

Quantos veículos um grupo precisa é decisão do BANCO, nunca de um
número fixo na tela. `frota_veiculos_para_grupo(inicio, fim, total)`
(migration 242) é a definição única — escolhe os veículos (maior
capacidade primeiro, até cobrir o grupo) e já devolve a **cota** de
cada um, dividida proporcionalmente à capacidade (largest remainder:
6 passageiros em 2 caminhonetes = 3 e 3). Antes essa regra existia em
DUAS cópias, `frota_sugerir_alocacao` (192b) e
`frota_sugerir_motorista_escala` (190, que decide quantos motoristas
sugerir) — podiam discordar na mesma viagem. Mesma lição do
`js/frota-consumo.js`.
- Moto, quadriciclo e embarcação ficam FORA da sugestão automática (o
  gestor continua podendo escolhê-los à mão — viagem fluvial existe).
  Sem isso, a voadeira de teste (capacidade 6) era sugerida para
  viagem por estrada, e uma moto sem capacidade preenchida valia 4
  lugares pelo `COALESCE(cap, 4)`.
- O `> 4` fixo saiu das duas telas de aprovação: `abrirAprovar` chama
  `frota_sugerir_alocacao` e abre o modo múltiplo quando vêm **2+
  veículos**, com o grupo já repartido entre as linhas. O aviso do
  topo é montado por `fpAvisoDivisaoHTML` e diz também quando a frota
  disponível NÃO cobre o grupo.
- **Veículo e motorista só vêm pré-selecionados em viagem
  INTERMUNICIPAL**, onde existe rodízio ("o da vez",
  `frota_sugerir_motorista_escala`). Em viagem municipal o sistema
  divide o grupo — quantos veículos e quantos passageiros em cada —
  mas deixa os dois campos em branco para o gestor escolher: sem
  rodízio por trás, pré-selecionar seria só pegar o de maior
  capacidade da lista, sem critério. O texto do aviso muda junto
  (`preSelecionado`) — a tela não promete o que não fez.
- `fpDistribuirLinhas` respeita a cota de cada linha; sem cota (linha
  que o gestor adicionou à mão) cai no rodízio igualitário de antes.
  Cada linha avisa quando passa da capacidade do veículo escolhido —
  avisa, nunca bloqueia.
- Superfícies tocadas juntas (regra de duplicação): `frota-viagens.html`
  e `frota-app.html` modo gestor. Guarda:
  `tests/frota-passageiros.test.js`.

## Regra do sistema — status efetivo e blocos da lista de viagens
Toda lista de viagem, em QUALQUER superfície, se divide em três blocos:
**Em andamento**, **Próximas** (crescente — a mais perto primeiro) e
**Passadas** (decrescente). No app do solicitante os dois blocos longos
são SUB-ABAS em chip (`fmChipsHTML`, o mesmo controle do Histórico do
motorista) e "Em andamento" fica FIXA acima delas — é a única que exige
atenção agora e quase sempre tem 0 ou 1 card; esconder atrás de aba
faria caçar o que devia saltar aos olhos. Na mesa, "Minhas viagens"
agrupa por eles e a Agenda de Viagens abre por "o que fazer", com
"Quando" (os três blocos) no Agrupar por. Definição única em
`js/frota-viagens-status.js` (`fvStatus`, `fvGrupo`, `fvAgrupar`,
`fvLabel`, `fvBadge`, `fvExplicacao`, `fvAtrasada`, `fvAtivas`) —
mesma lição do `js/frota-consumo.js`: antes eram 4 cópias de
STATUS_LABEL (frota-app, frota-solicitar, frota-viagens,
frota-dashboard) e nenhuma noção de tempo. Nunca remontar rótulo,
badge ou agrupamento numa página.

**Viagem que passou do retorno previsto sem check-out não aconteceu**
(migrations 240/241, status `nao_realizada`, terminal como
recusada/cancelada). Antes ela ficava `aprovada` para sempre:
"Aguardando saída" eterno no app do motorista, KPI de aprovadas
inflado, fila de aprovação do gestor entupida com data vencida e
nenhum histórico para o solicitante. (A `vw_frota_viagens_vencidas`,
201, cobre o caso INVERSO: a que saiu e não fez check-in — essa
continua "Em andamento", com selo de atraso.)
- Corte pelo RETORNO previsto, nunca pela saída: sair duas horas
  atrasado é rotina; o que caracteriza "não realizada" é a janela
  inteira fechar sem o veículo se mover.
- **Duas velocidades, de propósito.** Exibição: `status_efetivo` na
  `vw_frota_viagens_detalhe` deriva SEM carência — a viagem cai em
  "passadas" no minuto seguinte ao vencimento, sem esperar cron.
  Gravação: `frota_encerrar_viagens_nao_realizadas()` por pg_cron
  horário (`20 * * * *`) só materializa após 12h, para o check-out
  feito offline em campo ainda encontrar a viagem aberta (mesmo
  cuidado da 198 com a pílula envenenada da fila).
  **Exibição lê `status_efetivo`/`fvStatus(v)`; `v.status` é o
  registro, não o que se mostra.**
- `motivo_nao_realizacao`: `sem_inicio` (venceu aprovada, sem
  check-out) × `sem_aprovacao` (venceu solicitada, gestão nunca
  respondeu). Um enum só, dois motivos — a distinção vive no texto.
- Notificação só para viagem vencida há menos de 7 dias: encerrar
  passivo antigo é certo, avisar todo mundo sobre viagem de um mês
  atrás é barulho que ninguém resolve. `sem_aprovacao` não notifica a
  gestão (o SLA da 207 já cobra o mesmo fato).
- **Check-out tardio REABRE** (`frota_checkout_viagem` aceita
  `nao_realizada` e limpa as marcas): nada se perde e a fila offline
  nunca trava. Só falha se o slot já tiver sido dado a outra viagem no
  período — aí a mensagem manda abrir viagem avulsa.
- Aprovar viagem de janela vencida é bloqueado no banco pelo trigger
  `trg_frota_viagem_aprovacao_vencida` (BEFORE UPDATE, cobre
  `frota_aprovar_viagem`, a múltipla e qualquer caminho futuro sem
  recriar função grande — lição da 181). As duas superfícies de
  aprovação avisam antes de abrir o modal.
- `nao_realizada` não conta como uso em lugar nenhum (consumo, %
  de conclusão, rodízio de motorista — este já olhava só `concluida`).
- Superfícies tocadas juntas (regra de duplicação): app solicitante,
  app motorista (some do Início, entra no Histórico), app gestor (sai
  da fila de aprovação), `frota-solicitar.html`, `frota-viagens.html`
  (grupo "Não aconteceram" + filtro de situação + linha do tempo), `frota-dashboard.html` (rosca, KPI e CSV).
- Guarda: `tests/frota-viagens-agrupamento.test.js`.

## Regra do sistema — trava de veículo no abastecimento
O abastecimento nunca deve poder ser lançado num veículo diferente do
que o motorista está de fato usando. Defesa em 2 camadas:
1. App (frota-app.html, fmViagemAtivaDoMotorista): antes de abrir o
   modal de abastecimento — de qualquer entrada (Início, aba Viagem,
   ou card da viagem) — detecta se o motorista tem viagem
   em_andamento (inclusive check-out feito offline, ainda não
   sincronizado, consultando a fila local). Se achar, trava o veículo
   (esconde o seletor). Só mostra o seletor livre quando não há
   nenhuma viagem em andamento — nesse caso, exclui da lista veículos
   em_manutencao/baixado (fmListaAtivos).
2. Banco (frota_registrar_abastecimento, migration 180): valida de
   novo, server-side — se o motorista tem viagem em_andamento, o
   veículo enviado TEM que ser o dela, senão rejeita. Protege contra
   cache desatualizado ou qualquer chamada fora do fluxo da tela.
Qualquer novo ponto de entrada de abastecimento no app deve chamar
abrirAbastecimento (que já aplica a trava) em vez de montar o modal
na mão.

## Regra do sistema — App Frota do motorista: funciona sem sinal (migration 406, 26/12/2026)
Entrega 1 da revisão do app ("campo confiável", com a viagem no centro). Antes, sem sinal, a saída ficava na fila e a tela
não mudava: o motorista não conseguia abastecer nem concluir, e a hora gravada era a do envio.
- **O que a pessoa faz vale na hora no aparelho.** `_viagens` e `_abastecimentos` são sempre a PROJEÇÃO (lista do servidor + fila),
  montada por `fmReprojetar()` com `js/frota-campo.js` (`fcp*`, regras puras, testáveis em Node). Nunca escrever nelas direto.
  `salvo_em` é a hora em que a lista foi PEDIDA: resposta antiga não desfaz o que já foi feito.
- **Uma porta só para gravar: `fRegistrarAcao(tipo, payload, fotos)`** (`js/frota-sync.js`) → `enviado | guardado | recusado | perdido`.
  Botão novo do motorista usa ela, nunca `db.rpc` direto.
- **Queda de rede não é recusa** (`fcpErroDeRede`; o iPhone diz "Load failed"): não conta tentativa. Recusa fica no Início com o motivo e o
  botão Resolver (`fmResolverRecusa`), e segura o que depende dela (`fcpBloqueio`: chegada espera a saída).
- **A fila tem dono** (`fOfflineUsuario(id)` no login): celular emprestado não mistura registros. `ordem` é um contador, não a data.
- **Hora = a do toque** (`p_ocorrido_em`, `p_data_hora`). O banco guarda as duas (`checkout_em` × `checkout_recebido_em`) e a mesa avisa
  quando chegou depois (`fvRecebidoDepois`). Relógio errado (futuro, mais de 30 dias) cai na hora do servidor (`_frota_momento`).
  Leitura do painel é comparada com o que existia NAQUELE momento (`_frota_leitura_ate`).
- **RPCs**: `frota_viagem_saida`, `frota_viagem_chegada`, `frota_viagem_avulsa` (o id da viagem é o uuid do aparelho). Os nomes antigos
  só repassam, para o APK antigo; regra nova entra nas novas.
- **Rascunho em tudo** (`fRascunhoSalvar`, 24 h, por pessoa; `fmRascunhoLigar` nas folhas). Conferência nasce em branco.
- **Tela em `js/frota-motorista.js` + `css/frota-motorista.css`**: Início (`fin-`), etapas da saída e da chegada (`fet-`), folhas que sobem do pé
  (`.fm-folha`), `fmPerguntar` no lugar de `confirm()`. Texto a partir de 14 px, alvo a partir de 44 px (uso no sol, com uma mão).
- Faltam o aviso com o app fechado (Firebase) e a entrega 4 (cupom lido pela câmera).
- Guardas: `tests/frota-campo.test.js` (servidor falso em `tests/fixtures/frota-servidor-falso.js`; não depende de internet),
  `bash supabase/tests/frota/local/rodar.sh` (43 conferências).

## Regra do sistema — App Frota: casca dos três perfis (entrega 2, 26/12/2026)
A página `pages/frota-app.html` é só esqueleto e lista de scripts. **Um arquivo por parte**: `js/frota-casca.js` (estado, abas, folhas, botão
voltar, vibração, tema, linhas e números), `frota-acesso.js` (abertura, login, PIN, escolha do perfil; é o último e começa o app),
`frota-cargas.js` (o que vem do servidor e quando), `frota-registros.js` (abastecer, defeito, sair sem viagem marcada), `frota-motorista.js`,
`frota-solicitante.js`, `frota-gestor.js`, `frota-perfil.js`. Arquivo novo entra na página, em `SHELLS.frota` e no `build-www.mjs`.
- **Não carrega `js/layout.js`** nem o menu de computador. Estilo em `css/frota-app.css` (tokens `--ca-*`, claro e escuro por `html[data-tema]`;
  a escolha é a mesma da mesa, `js/tema.js`) + `css/frota-motorista.css`. Cor nova = token nos dois temas; o teste mede o contraste.
- **Abre pelo que está guardado**: sessão, PIN, `usuario_cache`, `perfil_cache` e o último perfil (`siguc_frota_modo`) no aparelho ⇒ PIN na
  hora, e a conta é conferida por trás (`fConferirAcesso`). Nunca pôr `await db.auth...` antes da primeira tela: com a sessão vencida e sem
  sinal, `getSession()` leva 25 s e devolve vazio (medido com a biblioteca real). Sem nada guardado = esqueleto, nunca "nenhuma viagem".
- Sessão encerrada pelo servidor: o motorista continua registrando e vê "Entre de novo no app"; gestão e quem pede vão ao login.
- **Abas**: `FM_ABAS`/`FM_MODOS` na casca; ir para uma aba é `fmAba(id)`. Tela só desenha por `fmPintar(html)`, que não refaz o que não mudou.
- **Voltar** (`_fmVoltarPara`): folha → etapa → Início → segundo plano. No APK pelo `@capacitor/app`; no Chrome pelo `CloseWatcher`. Janela nova
  que cobre a tela precisa entrar nessa função.
- **Folhas**: `fmFolha` (montada na hora) ou `fmAbrirFixa` (escrita na página); pergunta = `fmPerguntar`, texto = `fmEscrever`. Confirmação
  que deu certo = `fmConfirmou` (vibra e avisa).
- Consulta de tela = `fmBuscar` (prazo, faixa "Sem sinal"; `null` = não veio, mantém o que havia). Cópia guardada com dono por `fmGuardar`; a
  necessidade específica do passageiro **não** é guardada para gestão e quem pede (`_fmSemSaude`): é dado de saúde.
- **Folha abre na hora, com a lista guardada** (`fmListaVeiculos`), e a lista nova entra por trás sem desfazer a escolha. Nunca `await` de
  servidor antes de abrir uma folha: com sinal fraco o toque fica até 8 s sem resposta.
- Pedir viagem tem quatro passos com TODOS os campos `f-*` no DOM; rascunho de 24 h. Prazo estourado no envio não repete sozinho.
- Android: `SystemBars` com `insetsHandling: css` (`--safe-area-inset-*`), abertura verde em `styles.xml`, `allowBackup=false`.
- Guarda: `tests/frota-app.test.js` (24: sessão vencida, último perfil, voltar, pedido, aprovação, contraste e letra nos dois temas a 320 px).

## Regra do sistema — App Frota: atualização sem APK, erros e avisos (entrega 3, migrations 411 e 412, 26/12/2026)
Entrega 3 da revisão, menos o aviso com o app fechado (depende da conta do Firebase, que o dono ainda vai criar). Como funciona, em `docs/app-frota.md`.
- **`js/frota-atualiza.js` não depende de nenhum outro arquivo do app**: se uma tela quebrar, é por ele que chega o conserto. Vem antes dos outros
  na página, só depois de `js/app-erros.js`.
- **Versão desfeita encontra o banco interno da mais nova**: mudança no IndexedDB (`js/frota-offline.js`) só ACRESCENTA. Nunca apagar nem
  renomear store, e cada conexão fecha a si mesma em `onversionchange`.
- **Qual versão é boa ou ruim, quem sabe é o plugin** (baixadas, bloqueadas, próxima). Nunca anotar isso no `localStorage`: no Android ele demora
  segundos para ir ao disco e se perde se o app fechar.
- **Versão instalada não é versão na tela**: o service worker troca por trás, e `reg.update()` já não acha nada. Dizer "você está na mais nova" exige conferir as duas
  (`_fWebNova`). O aviso é a faixa `.fm-nova`; versão nova nunca chega em silêncio.
- Subir o contador da Frota em `pwa/sw.js` publica APK **e** pacote de telas. Mexer em `app-frota/android`, na configuração ou em plugin obriga todo
  celular a baixar APK à mão: juntar essas mudanças e avisar o dono.
- `capacitor.config.json` fica com `SEM-CHAVE` no repositório. Nunca gravar a chave verdadeira nele.
- **Erros do aplicativo** (`js/app-erros.js`, Saúde do Sistema, só para quem administra): guardados no celular e enviados com sinal. O banco apaga
  e-mail, números e textos entre aspas (`_app_erro_limpar`) e não guarda quem é a pessoa. "Resolvido" só reabre em versão mais nova. Outro app usa o
  mesmo arquivo com o próprio `data-app`, já aceito pela tabela, e chama `aeEnviar(db)`. Falha tratada que merece ser vista: `aeRegistrar(erro, 'arquivo.js')`.
- **Um aviso por viagem, por pessoa e por papel** (`frota_notificar`): o andamento novo atualiza o mesmo aviso, que volta a ser não lido; o texto
  anterior fica em `notificacoes_historico`. Aviso novo de viagem passa por essa função, com `viagem_id` e `para` no `meta`. `criado_em` é a data do
  último andamento, e só ela grava esse campo (é o que dispara o envio ao celular).
- Guardas: `tests/frota-atualiza.test.js` (13), `tests/app-erros.test.js` (5), `bash supabase/tests/frota/local/rodar.sh` (73) e, num Android de verdade, o job
  `atualizar` de `frota-apk-conferir.yml` (quatro repetições: foi a repetição que achou a volta para a versão errada).

## Regra do sistema — App Frota: menos digitação (entrega 4, migration 416, 26/12/2026)
O app lê a foto que a pessoa já tira: o QR do cupom diz qual é a nota, e a foto do painel sugere o hodômetro. Medições em `docs/app-frota.md`.
- **Fonte única: `js/leitor-foto.js`** (painel em processo à parte, `js/leitor-foto-painel.js`). Lê da FOTO, não de câmera ao vivo: assim não precisa
  de permissão nova no Android nem de APK novo. A foto não sai do aparelho para ser lida.
- Motor e modelos (5,5 MB, `js/vendor/leitor/`) ficam FORA do pacote: o app baixa uma vez, com internet, e confere a impressão digital que está no
  código. Trocou arquivo ⇒ trocar o nome e o SHA-256 em `LFT_ARQUIVOS`. O `vercel.json` libera a pasta para o app (`Access-Control-Allow-Origin`) e
  o `pwa/sw.js` não a guarda de novo.
- **Leitura é ajuda, nunca condição**: sem o leitor, ou sem ler, digita-se como sempre. O número do painel **nunca entra sozinho**: aparece com o pedaço
  da foto, e a pessoa toca em Usar.
- **Quem diz qual número do painel é o hodômetro é a última leitura do veículo** (`lftEscolher`). Sem ela, ou na dúvida entre dois, não sugere nada: sem ela,
  6 das 37 fotos medidas saíam erradas.
- **Tesseract não serve para painel** (2 de 37); PP-OCRv3 encolhido, 33 de 37 e nenhuma errada. Para cupom, ZXing no lugar da jsQR (46 × 40 de 48).
- **Cupom repetido é acusado, nunca recusado**: registro recusado prenderia a fila do celular. O app pergunta, a mesa mostra o selo e pergunta antes de
  validar. Rejeitado não conta. Regras do cupom em `js/frota-cupom.js` (`fcu*`, app e mesa) e, igual, em `_frota_cupom_chave` no banco.
- O QR traz a chave (posto, mês, série, número), **não traz litros nem preço**. Link da nota só abre se o endereço for `.gov.br`: ele vem de um papel.
- O app grava por `frota_abastecimento_com_cupom`; `frota_registrar_abastecimento` continua sendo a regra (e o nome do app antigo).
- Postos: os da própria pessoa primeiro, depois os da frota (`frota_postos_recentes`, 180 dias); mesmo posto = mesmo CNPJ ou mesmo nome.
- Guardas: `tests/frota-cupom.test.js` (13), `bash supabase/tests/frota/local/rodar.sh` (93) e o leitor num Android de verdade
  (`frota-apk-conferir.yml`).

## Regra do sistema — localização GPS em Frota (configurável)
Toda viagem (check-out e check-in, inclusive viagem avulsa) e todo
abastecimento capturam a localização do aparelho no momento da ação.
Captura é feita no app (frota-app.html, função `fmObterGps`), de forma
silenciosa e melhor esforço — sem tela própria, sem watchPosition em
segundo plano, e NUNCA bloqueia a ação se o GPS falhar, for negado ou
demorar (timeout de 6s; segue com lat/lng null). A coordenada só é
exibida na plataforma de mesa (frota-viagens.html,
frota-abastecimentos.html — função `frmMapa`, link para o Google
Maps), nunca no app do motorista. Qualquer nova ação do motorista que
"inicie" ou "encerre" algo no módulo Frota deve seguir essa mesma
regra — capturar via `fmObterGpsSeAtivo` e persistir a coordenada.

Liga/desliga por categoria (177_frota_config_gps.sql): tabela singleton
`frota_config_gps` (captura_viagens / captura_abastecimento), editável
só por quem edita 'frota'. Na mesa: botão "Localização" no alto de
frota-viagens.html (viagens: checkout/checkin/avulsa) e de
frota-abastecimentos.html (abastecimento), `frmGps*` — independentes entre si. O
app lê e cacheia essa config no IndexedDB (fmAtualizarConfigGps,
refeita a cada tick de sync de 45s); fail-safe = true sempre que não
houver linha, cache ou conexão — a captura só fica desligada depois
que a config "desligada" chegou ao aparelho pelo menos uma vez. Quando
desligada, o app nem solicita permissão de geolocalização
(fmObterGpsSeAtivo curto-circuita antes de chamar fmObterGps).

## Regra do sistema — fotos em bucket privado (LGPD)
TODO bucket com imagem de pessoa ou dado pessoal é PRIVADO. Nenhum
`getPublicUrl` serve arquivo: quem exibe assina na hora, com
`js/fotos-privadas.js` (helper único, compartilhado pelos 3 apps —
nasceu como js/frota-fotos.js na migration 200 e virou genérico na
210). Nunca reimplementar assinatura numa página — é a mesma lição do
js/frota-consumo.js.
- Privados: frota-* (200), brigadistas, registros-campo,
  biomonitor-fotos (210), pesquisa-documentos.
- Públicos de propósito: só `config-logos` (marca institucional) e `tela-inicial` (imagens da página de entrada).
- API: `fotoAttr(url, fallback)` no template (render síncrono) +
  `assinarFotos(container)` depois de injetar o HTML; `fotoUrlAssinada
  (url)` para uso imperativo (.src, window.open, fetch de PDF). Nomes
  `frota*` seguem como alias.
- O que fica GRAVADO no banco continua sendo a URL pública — ela vale
  como endereço (bucket + caminho), não como acesso. Sem migração de
  dados.
- Sempre ter fallback: offline a assinatura falha, e avatar deve cair
  nas iniciais, nunca em imagem quebrada. Fotos ainda na fila offline
  são blob:/data: — `fotoRef` devolve null e o chamador exibe direto.
- O helper resolve o cliente Supabase certo (`_fotoDb`): Brigadas
  reatribui o global `db`, mas o Biomonitor usa `window._bioDB_client`.
- ⚠️ Tornar um bucket privado QUEBRA o cliente antigo. Aplicar a
  migration só DEPOIS do deploy do código que assina (ver cabeçalho
  das migrations 200 e 210).

## Regra do sistema — formato/tamanho de foto (todos os apps)
TODA foto enviada ao Storage é otimizada ANTES do upload por
`js/foto-otimizar.js` (fonte única — mesma lição de
`js/frota-consumo.js`/`js/mapa-recorte.js`; nenhuma tela reimplementa
redimensionamento/reencode/EXIF). Motivo: Frota (defeito/abastecimento/
checklist) e os cadastros de mesa (veículo/motorista/brigadista/
equipamento Biomonitor/boletim RH) subiam o arquivo CRU do celular
(3–12 MB, sem redimensionar nem recomprimir), enchendo o Storage.
- **Formato: WebP com fallback JPEG.** `fotoWebpSuportado()` detecta o
  encode UMA vez (`canvas.toDataURL('image/webp')`); sem suporte, cai
  para JPEG. WebP rende ~25–35% menor na mesma qualidade. O Chromium/
  WebView já emite WebP no formato ESTENDIDO (VP8X + ICCP) — o injetor
  de EXIF cobre esse caso (liga a flag de EXIF + anexa chunk `EXIF`) E
  o formato simples (monta o VP8X do zero).
- **Alvo documental: lado máx 1600px, qualidade ~0,80** (`otimizarFoto`).
  Evidência é lida em tela, não impressa — cupom/hodômetro seguem
  legíveis. A pipeline de campo (`js/brigada-captura.js`, marca d'água)
  também caiu de 1920 → 1600 (`B_FOTO_MAX`), com o encode final em
  `fotoCanvasParaBlob` (WebP/JPEG + EXIF).
- **EXIF GPS nos DOIS contêineres**: `fotoInjetarExif` detecta o tipo do
  blob e injeta APP1 (JPEG) ou chunk RIFF `EXIF` (WebP). O construtor do
  bloco TIFF (`fotoConstruirTiffGps`) é único; `bInjetarExifGps` em
  `brigada-captura.js` ficou como DEGRADAÇÃO (só JPEG) para quando o
  módulo não estiver carregado.
- **FAIL-SAFE**: qualquer falha de decode/encode devolve o arquivo
  ORIGINAL — otimizar nunca pode impedir o registro (regra do trabalho
  de campo). Resultado que sairia MAIOR que o original (imagem já
  pequena) também devolve o original. Todo chamador guarda com
  `typeof otimizarFoto === 'function'`.
- **Avatares NÃO mudaram**: `js/avatar-foto.js`/`js/perfil.js` já
  reduzem a 512px/JPEG 0,85 (já otimizado, e a troca de foto passa pela
  RPC delicada `perfil_atualizar_foto` com validação de path — não
  reskinar por baixo).
- **NÃO migra arquivos já existentes** — só uploads novos (mesma
  filosofia das migrations de privacidade de bucket). A URL gravada é
  só endereço; a extensão (`fotoExtDoTipo`) acompanha o tipo do blob.
- Superfícies tocadas (todas na mesma entrega): campo
  (`brigada-captura.js` → Brigadas/Biomonitor/Água), Frota app
  (`capturarFotoDefeito`/`capturarFotoAbastecimento`/
  `capturarFotoChecklist`), mesa (`frota-veiculos.html`,
  `admin-brigadas.html`, `biomonitor-equipamentos.html`,
  `rh-boletim.html` — só imagem; PDF sobe intacto).
- Guarda: `tests/foto-otimizar.test.js` (8) +
  `tests/fixtures/foto-otimizar-harness.html` — reduz de verdade no
  Chromium real, EXIF nos dois contêineres decodificando, fail-safe.
- `pwa/sw.js`: `js/foto-otimizar.js` nos 4 shells — brigadas 273→274,
  biomonitor 58→59, frota 110→111, agua 41→42. Os 4 `build-www.mjs`
  nativos atualizados em paralelo (o arquivo entra ANTES de
  `brigada-captura.js`/das telas que o usam).

## Regra do sistema — exportar .xlsx: ExcelJS, nunca o pacote "xlsx"/SheetJS
Sempre que uma tela precisar gerar um Excel de verdade (não CSV) com
formatação (cabeçalho colorido, linha destacada, congelar painel),
vendorizar **ExcelJS** (`js/vendor/exceljs-4.4.0.bare.min.js` —
`dist/exceljs.bare.js` oficial do pacote, feito pra browser, sem
polyfill), carregado sob demanda como jsPDF/pptxgenjs. Duas armadilhas
medidas nesta entrega (`js/agua-relatorio-xlsx.js`), não achadas por
suposição:
1. O pacote **`xlsx` (SheetJS) do npm está travado numa versão com CVE
   de prototype pollution + ReDoS sem correção** — a SheetJS parou de
   publicar release corrigida no npm e moveu para `cdn.sheetjs.com`
   por fora. `npm install xlsx` sempre vem vulnerável.
2. **Mesmo pegando a build corrigida direto do CDN oficial deles, a
   build Community NÃO escreve estilo de célula de verdade.** `cell.s
   = {fill:...}` é aceito sem erro, mas o fill nunca aparece no
   `styles.xml` do arquivo gerado — confirmado abrindo o .xlsx e
   inspecionando o zip, não por documentação. Cor de célula, negrito,
   painel congelado só funcionam de verdade com o SheetJS Pro
   (pago) ou com outra biblioteca. ExcelJS é MIT puro e escreve tudo
   isso corretamente (confirmado do mesmo jeito: zip aberto,
   `styles.xml` com o fill real, `s="N"` na célula).
Nunca tentar `xlsx`/SheetJS de novo pra formatação — é retrabalho
já feito.

## Regra do sistema — timbre institucional (logo Acre × logo SEMA) nos relatórios
TODO relatório (PDF ou impressão/HTML) tem a logo do Governo do Acre
na margem ESQUERDA e a da SEMA na margem DIREITA — nunca as duas do
mesmo lado — e cada logo SEMPRE mantém a proporção original da
imagem, nunca esticada num quadrado fixo.

Achado real: os dois relatórios desenhados com jsPDF (Água e
Biomonitor) tinham `pdf.addImage(logo, fmt, x, y, 11, 11)` — um
quadrado fixo de 11×11mm que força qualquer logo não-quadrada a
esticar/espremer, com as duas logos empilhadas do lado esquerdo.

Fonte única do timbre em jsPDF: `js/relatorio-cabecalho-pdf.js`
(`relatorioPdfDesenharCabecalho`) — mesma lição do
`js/frota-consumo.js`/`js/mapa-recorte.js`, nunca reimplementar o
desenho do cabeçalho numa página nova. A função usa
`pdf.getImageProperties()` para pegar a proporção real da imagem e
encaixa dentro de uma caixa máxima (object-fit:contain, nunca
estica); o texto institucional fica centralizado no espaço entre as
duas logos, e o bloco "SIGUC-AC / Prot. XXX" (que antes ficava no
canto superior direito) passa a ficar ACIMA da logo da SEMA, na faixa
livre entre o topo da página e o início das logos — senão colidiria
com a logo que passou a ocupar aquele canto. Usado por
`js/agua-relatorio-pdf.js` e `js/biomonitor-relatorio-ninho.js` (este
último também gera a ficha de campo via
`js/biomonitor-relatorio-campo.js`, sem cópia).
- Toda página que carregue um dos dois geradores de PDF precisa
  incluir `<script src=".../js/relatorio-cabecalho-pdf.js">` ANTES do
  respectivo `agua-relatorio-pdf.js`/`biomonitor-relatorio-ninho.js` —
  e entrar em `SHELLS.agua`/`SHELLS.biomonitor` (pwa/sw.js) e nas
  listas `ARQUIVOS_JS` dos builds nativos
  (`app-agua/scripts/build-www.mjs`, `app-biomonitor/scripts/build-www.mjs`).
- Relatórios em HTML/impressão (sem jsPDF) seguem a MESMA regra de
  posicionamento, com CSS: `js/relatorio-car.js` + `css/relatorio-print.css`
  (`.rel-cabecalho`: logo à esquerda, `.rel-inst` centralizado
  flex:1, `.rel-logo-secr-col` — logo da SEMA + protocolo empilhados —
  à direita) e a capa de `pages/analise-cientifica-biomonitor.html`
  (`.ac-capa-logos { justify-content: space-between }`, logos já eram
  proporcionais por `object-fit: contain`, só a POSIÇÃO mudou). CSS
  com `object-fit: contain` (nunca `cover`/`fill`) em qualquer `<img>`
  de logo institucional é a regra equivalente em HTML.
- Qualquer relatório novo (PDF ou impressão) que precise do timbre
  institucional segue essa regra desde o nascimento — logo Acre à
  esquerda, logo SEMA à direita, proporção preservada.

Fonte das logos em si: SEMPRE `config_sistema.dados.logos`
(`governo_url`/`secretaria_url`, gravados em Configurações →
Institucional/Privacidade, `pages/configuracoes.html`). Nenhum
relatório tem URL de logo fixa no código — todos leem
`getCabecalhoRelatorio()` (`js/config-sistema.js`) no momento de
gerar o documento, com a única exceção da ficha de campo do
Biomonitor (`js/biomonitor-relatorio-campo.js`, `_biocampoBuscarCab`),
que consulta a MESMA coluna só porque `pages/biomonitor.html` usa
cliente Supabase isolado (`window._bioDB_client`, sem o `db` global
que `getCabecalhoRelatorio()` precisa) — não é uma segunda fonte,
é a mesma fonte lida por outro cliente.
`getConfigSistema()` cacheia em memória por aba (`_configSistemaCache`)
para não bater no banco a cada relatório; `invalidarConfigCache()`
(chamada por `_salvarDados()` em `pages/configuracoes.html` a cada
troca) zera o cache da PRÓPRIA aba e grava um timestamp em
`localStorage` (`siguc_config_sistema_atualizado`) — o evento
`storage` do navegador dispara nas OUTRAS abas/páginas já abertas
(nunca na que fez a mudança, é assim que o evento funciona), zerando
o cache delas também. Efeito: trocar a logo em Configurações já vale
para um relatório gerado logo em seguida, mesmo numa aba que já
estava aberta antes da troca — sem precisar recarregar a página.

## Regra do sistema — foto de perfil sincronizada em todos os apps
UMA FOTO SÓ por pessoa, com fan-out em vez de join (migrations 261/289
— ler o cabeçalho da 261 para o motivo: os 3 apps de campo são
offline-first e leem `foto_url` da própria linha, cacheada no
IndexedDB; um join no servidor sumiria com o avatar sem rede, cenário
normal de campo). `usuarios.foto_url` é a fonte; a função interna
`_perfil_propagar_foto(usuario_id, url)` copia o endereço para
`brigadistas`/`frota_motoristas`/`monitores_biodiversidade` `WHERE
usuario_id = usuario_id` — Água não entra (usa `usuarios.foto_url`
direto, sem tabela de identidade própria).

Duas RPCs chamam o mesmo fan-out, para as duas direções de troca:
- `perfil_atualizar_foto(p_url)` — a PRÓPRIA pessoa troca a foto, em
  QUALQUER superfície (modal "Meu Perfil" na mesa, ou dentro de
  Brigadas/Frota/Biomonitor). `auth.uid()` é o alvo; valida que o
  endereço está em `avatares/<uid>/…`.
- `admin_atualizar_foto_usuario(p_usuario_id, p_url)` (289) —
  super_admin/gestor define a foto de OUTRA pessoa no cadastro
  (`pages/usuarios.html`, criação e edição). Mesma validação de
  endereço, mas contra a pasta do ALVO, não de quem chama.

**Bucket único: `avatares/<uid>/…`, privado desde a 261.** Os apps de
campo tinham cada um o próprio bucket (`brigadistas`, `frota-
motoristas`, `biomonitor-fotos`) e trocavam a foto gravando DIRETO lá
+ direto na própria tabela — a troca ficava presa naquele app, nunca
voltava para `usuarios` nem para os outros dois. Corrigido: os 3 apps
agora sobem para `avatares` e chamam `perfil_atualizar_foto` (helper
único `fotoGuardarMinha`, `js/foto-ajuste.js`) — e SÓ
DEPOIS disso, opcionalmente, também atualizam a própria linha direto
(idempotente com o que a RPC já fez; é o que sustenta um cadastro de
campo sem `usuario_id` — PIN-only —, caso em que a RPC não tem o que
propagar). Os buckets antigos continuam existindo (fotos já gravadas
antes desta entrega), só não recebem upload novo do fluxo de troca de
foto própria.

**Moldura + menu "Ver foto / Ajustar posição / Trocar foto" únicos**
(`js/avatar-foto.js` + `css/avatar-foto.css`): anel dourado afastado
da borda sólida branca, sem glow/gradiente animado — de propósito,
para não parecer o clichê visual de "gerado por IA". Tocar a foto abre
um bottom sheet (Ver em tela cheia / Trocar / Cancelar); sem foto
ainda, vai direto para trocar. Cada tela só monta o HTML
(`.avatar-foto-wrap` → `.avatar-foto-anel` + `.avatar-foto` +
`.avatar-foto-badge`) e registra o que "ver"/"trocar" significam ali
com `avatarFotoRegistrar(id, {temFoto, verFoto, trocarFoto})` — nunca
reimplementar o menu numa página. Usado em `pages/usuarios.html`
(cadastro/edição), no modal "Meu Perfil" (`pf-foto`, retrofit) e no
card de config do Biomonitor (`bio-config-avatar`, que antes ia direto
pro seletor de arquivo, sem "ver"). Frota já tinha um menu próprio
(`#modal-foto-mot-menu`) e Brigadas o "liquid glass" documentado
abaixo — nenhum dos dois foi reskinado nesta entrega, só a
sincronização por baixo; unificar o visual deles fica para quando for
pedido.

Carregamento: `css/avatar-foto.css` e `js/avatar-foto.js` são
estáticos nas páginas que já os usam (`usuarios.html`,
`brigada.html`, `biomonitor.html`, `frota-app.html` — sempre ANTES do
JS de página que os referencia). No modal "Meu Perfil", que roda nas
~45 páginas de mesa, o carregamento é sob demanda
(`_perfilCarregarAvatarFoto` em `js/perfil.js`), mesmo padrão de
`_perfilCarregarFotos` — nunca pendurar em cada página.

`pwa/sw.js`: brigadas 263→264, biomonitor 31→32, frota 93→94 (os 3
ganharam `js/avatar-foto.js`; brigadas/biomonitor também
`css/avatar-foto.css`).

**Achado depois do deploy — Água tinha o desenho pronto, mas nunca
leu nem exibiu a foto.** `pages/agua-app.html` já tinha `.home-avatar`/
`.config-avatar` com CSS "liquid glass" e `cursor:pointer` prontos —
pareciam clicáveis mas não tinham handler NENHUM, e a query de login
nem selecionava `foto_url` (`prosseguirAposAuth`, só `id, nome_completo,
perfil, ativo, deve_trocar_senha`). Corrigido: `foto_url` entra na
query e em `App.coletor` (cacheado offline junto); `agAtualizarAvatar()`
pinta os dois avatares via `fotoUrlAssinada`; `agRegistrarAvatarMenu()`
liga os dois ao menu Ver/Trocar (`avatarFotoClicar`/`avatarFotoRegistrar`
de `js/avatar-foto.js`) — chamado em `entrarHome()` e `carregarConfig()`.
Troca sobe pelo MESMO `fotoGuardarMinha` dos outros 3 apps,
mas aqui sem gravação redundante na própria tabela: Água NÃO tem tabela
de identidade própria (migration 261) — o "coletor" É a linha de
`usuarios`, então a RPC `perfil_atualizar_foto` já grava a única linha
que existe. `pwa/sw.js`: agua 17→18 (`js/avatar-foto.js` +
`css/avatar-foto.css` no shell). `app-agua/scripts/build-www.mjs`
atualizado em paralelo (mesmo sem o APK ser gerado ainda) para não
divergir do que os outros 3 `build-www.mjs` já fazem.

### Enquadrar a foto antes de guardar (29/12/2026, mesa e os 4 apps de campo)
Todo retrato do sistema é um círculo com o meio da foto; em foto em pé, isso cortava a cabeça. `js/foto-ajuste.js` (prefixo `fja`, estilo em `css/foto-ajuste.css`) é a
única janela de enquadrar: Meu perfil, Usuários, brigadistas, motoristas, servidores sem conta (também no envio de várias fotos) e a foto da própria pessoa nos apps.
- **A foto sobe já enquadrada**, por isso nenhuma tela que mostra retrato muda. Tela nova que receba foto de pessoa usa `fotoAjustar` + `fotoGuardar`, nunca envia o arquivo cru.
- **Dois arquivos por foto**: `<base>-<x>-<y>-<lado>.jpg` (o endereço no banco) e `<base>-inteira.jpg`, para ajustar de novo sem escolher o arquivo. Os números do nome são
  onde o círculo estava. Trocar ou remover apaga os dois, sempre por `fotoApagar`; foto antiga, sem esse nome, é um arquivo só.
- Abre no alto quando a foto é em pé, e aproximar mantém o círculo no alto. Se gravar falhar, a janela continua aberta e o que subiu é tirado.
- **Apps de campo usam a mesma janela** (`.fja-app`; na mesa ela usa `.modal`): cada app declara só `--fja-cor` (e a Frota as cores dos dois temas e `--fja-z`) no próprio CSS. A foto da própria
  pessoa sobe sempre por `fotoGuardarMinha`, e o app guarda o endereço novo no aparelho, porque o arquivo antigo é apagado. Erro aparece dentro da janela: o aviso de cada app ficaria atrás dela.
  Botão voltar: `fotoAjusteVoltar` em `_fmVoltarPara` e `_agVoltarPara`. Aparelho com versão antiga do app ainda corta no meio.
- "Ajustar posição" no menu do retrato: a tela registra `ajustar` em `avatarFotoRegistrar`. As Brigadas têm menu próprio (`#avatar-menu`).
- Guardas: `tests/foto-ajuste.test.js` (16, mesa) e `tests/foto-ajuste-apps.test.js` (20, página real dos 4 apps); conferem a cor do que foi gravado.

## LGPD — governança de dados pessoais
Plano em 5 fases; 0 a 2 entregues. Migrations 209–212.
- **ROPA vivo no banco** (`lgpd_tratamentos`, migration 211): 16
  tratamentos mapeados, cada um apontando as TABELAS REAIS que o
  materializam (coluna `tabelas`). Tabela nova com dado pessoal =
  entrada nova no ROPA, na mesma entrega. É o que permite auditar o
  registro contra o schema em vez de acreditar nele.
- **BASE LEGAL NUNCA É CONSENTIMENTO** para o núcleo do sistema. SEMA
  é órgão público: Art. 7º, III (política pública) e Art. 7º, II
  (obrigação legal). Consentimento só no que é de fato opcional (foto
  de perfil, push). Construir sobre consentimento criaria direito de
  revogação que quebraria registros de guarda permanente.
- **Documentos versionados** (`lgpd_documentos` +
  `lgpd_documento_versoes`, migration 212): texto vive no banco, não em
  HTML. `hash_sha256` é coluna GENERATED — não pode divergir do texto.
  Editar = criar versão nova, o que volta a cobrar aceite de todos.
- **Aceite** (`lgpd_aceites`): aponta para a VERSÃO, referencia
  `auth.users` (único âncora comum a servidor, brigadista, monitor,
  motorista e pesquisador). Sem policy de UPDATE/DELETE — é registro
  de prova. Só entra pela RPC `lgpd_registrar_aceite` (idempotente).
- **Gate de ciência**: disparado por `carregarUsuario()` (js/config.js),
  que carrega `js/lgpd.js` dinamicamente. Deliberadamente NÃO é
  `<script>` em cada página — assim nenhuma página nova nasce sem o
  controle. Os 3 apps de campo não chamam `carregarUsuario` e por isso
  não são bloqueados: são offline-first e um gate dependente de rede
  poderia travar um brigadista em campo. FAIL-OPEN: se a RPC falhar, o
  gate não aparece e o sistema segue.
- **Página pública** `pages/privacidade.html` (sem login): a política é
  o único documento com `publico = true`, porque fala também de quem
  não é usuário (CPF vindo da API do SICAR — 53 mil titulares).
  Encarregado/DPO vem de `config_sistema.dados.encarregado`, editável
  em Configurações → Privacidade, sem migration nem deploy.
- **Aviso de campo** (`js/lgpd-campo.js` + migration 213): documento
  próprio, curto, exibido DENTRO dos 3 apps — brigadista/monitor/
  motorista são 4 dos 5 tratamentos de alto risco. Regra que manda no
  arquivo: NADA pode impedir o trabalho de campo. Texto cacheado em
  localStorage e reexibido sem rede; ciência gravada local primeiro e
  sincronizada depois; falha de envio fica pendente e retenta na
  próxima abertura, sem reexibir nem barrar. Reler em Configurações de
  cada app.
- O aviso de campo NÃO entra em `lgpd_pendencias_aceite()` (o gate de
  mesa) — senão todo servidor administrativo veria aviso sobre GPS de
  brigadista. Superfície própria: RPC `lgpd_aviso_campo(p_app)`.
- **Documentos dedicados por app** (migrations 222/223): o Aviso de
  Campo era UM texto genérico, idêntico nos 3 apps, listando as
  atividades dos três juntas ("viagem, abastecimento, ocorrência...")
  — um monitor lia sobre abastecimento, que nunca faz. `lgpd_documentos`
  ganhou coluna `app` (NULL = documento geral; slug — Aviso de Campo por
  app), reaproveitando o MESMO vocabulário de `lgpd_tratamentos.modulo`
  (211): `brigadas`|`biomonitor`|`frota`|`pesquisa`. Constraint virou
  `UNIQUE(tipo, coalesce(app,''))`. App novo no futuro = INSERT de uma
  linha com o `app` dele — zero migration de schema.
  `lgpd_aviso_campo(p_app)` recebe o slug; `p_app DEFAULT NULL` +
  fail-open (RPC devolve vazio, nunca erro) cobre cliente antigo em
  cache de PWA. ⚠️ Ao mudar a assinatura de `lgpd_aviso_campo()` de
  zero para um parâmetro, `CREATE OR REPLACE` criou uma função NOVA em
  vez de substituir (mesmo erro da 178/173 com Frota) — "function ...
  is not unique" ao chamar sem argumento. Corrigido na 224 com `DROP
  FUNCTION` explícito antes. Vale para qualquer RPC deste projeto: se a
  lista de parâmetros muda, `DROP FUNCTION` primeiro, sempre.
  O `aviso_campo` genérico antigo foi DESATIVADO (`ativo=false`), não
  apagado — preserva o histórico de aceite de quem já usava os 3 apps;
  os 3 avisos novos nasceram como documentos novos, do zero (v1.0), não
  como versão nova do antigo.
- **Cache do aviso de campo é por app** (`js/lgpd-campo.js`): como os 3
  apps são páginas na MESMA origem, compartilham `localStorage` — sem
  isso, abrir dois apps no mesmo aparelho faria um sobrescrever o cache
  do outro. Cada HTML declara `window.LGPD_CAMPO_APP` ('brigadas'/
  'biomonitor'/'frota') ANTES de carregar `lgpd-campo.js`; o arquivo lê
  isso no load (top-level, não dentro de função) para escolher a RPC
  certa e escopar as chaves de cache.
- **Achado ao revisar o texto do GPS**: o Aviso de Campo dizia "não há
  acompanhamento contínuo... a leitura acontece só no instante da
  ação" para os 3 apps igualmente. Falso para 2 deles — Brigadas
  (`bGpsIniciar`, js/brigada-captura.js) e Biomonitor (`bioIniciarGPS`,
  js/biomonitor-quelonios.js) usam `watchPosition` (contínuo) enquanto
  a tela principal está aberta, para indicador ao vivo na tela e —
  no Biomonitor — checar proximidade de praia/ninho. Só o Frota
  (`fmObterGps`) é `getCurrentPosition` pontual, como o texto sempre
  disse. A ressalva que salva a alegação: o watch é só LOCAL — nunca
  vira stream pro servidor. O que É gravado é uma localização única no
  login (`brigadista_iniciar_sessao`/`bio_monitor_iniciar_sessao`) e a
  localização de cada registro salvo; o "ping" de sessão a cada 5 min
  (Brigadas, `brigadista_ping_sessao`) é só heartbeat de presença —
  não carrega coordenada nenhuma. Textos novos (223) descrevem isso com
  precisão, um por app. RIPD de geolocalização segue com a redação
  antiga ("nenhum dos apps usa watchPosition") — pendente de correção
  numa próxima revisão, mesmo mecanismo da migration 220.
- **Aviso — Pesquisa** (`tipo='aviso_pesquisa'`, migration 223): o
  portal do pesquisador não tinha nada específico sobre o que de fato
  coleta (CPF/RG/documentos do projeto, sem GPS/foto) — só Política e
  Termo genéricos. Gate PRÓPRIO em `portal-pesquisador.html`
  (`lgpdPesquisaVerificar`), sem a complexidade offline do
  `lgpd-campo.js` — o portal sempre tem conexão quando carrega, então
  chama `lgpd_registrar_aceite` direto, sem cache/fila local.
- **CLIENTE SUPABASE — use sempre `sigucDb()` (js/config.js)**, nunca
  `window.db` direto. `db` é `let`, então NÃO é propriedade de window:
  quando um app faz `db = clientePróprio`, o `window.db` publicado pelo
  config.js continua apontando para o cliente de mesa, SEM sessão.
  Ordem correta: `_bioDB_client` → `db` → `window.db`. Biomonitor usa
  só `window._bioDB_client`; Brigadas e Frota reatribuem `db`.
- **Canal do titular / "Meus dados"** (`lgpd_solicitacoes_titular`,
  migrations 214/215): serve as 5 populações (servidor, brigadista,
  monitor, motorista, pesquisador) com UMA tabela e DUAS RPCs, porque
  todas ancoram em `auth.users` — mesmo motivo de `lgpd_aceites`.
  `lgpd_meus_dados()` (SECURITY INVOKER — só agrega o que a RLS de
  cada tabela de identidade já libera para o próprio dono) devolve
  cadastro + aceites + histórico de solicitações; `usuario_id` tem
  `DEFAULT auth.uid()`, então o INSERT do cliente manda só
  `{tipo, descricao}`. Trigger carimba `respondido_por`/`respondido_em`
  no servidor (nunca confia no cliente) e notifica automaticamente:
  nova solicitação → todo `super_admin`/`gestor` (não existe papel de
  "encarregado" no sistema de permissões); resposta → o titular.
  `vw_lgpd_solicitacoes` resolve o nome cruzando as 5 tabelas de
  identidade, porque nem todo titular tem linha em `usuarios`.
  Renderer único em `js/lgpd.js` (`lgpdMontarMeusDados` /
  `lgpdAbrirMeusDados`) — página inteira em `pages/meus-dados.html`
  (mesa, link fixo no rodapé da sidebar, visível a qualquer perfil) e
  modal nos 3 apps de campo (Configurações → Meus dados). Administração
  das solicitações em Configurações → Privacidade.
- **RIPD** (migrations 217/218): dois relatórios de impacto, reusando
  `lgpd_documentos` (mesmo `tipo` enum, `exige_aceite=false`,
  `publico=false`) em vez de tabela própria — RIPD É um texto
  versionado com data de vigência, a mesma coisa que Política/Termo/
  Aviso. `ripd_geolocalizacao` cobre os 4 tratamentos de trabalhador
  (TRAT-005/006/009/011); `ripd_car` cobre o TRAT-013 (volume + titular
  de terceiro). ⚠️ Novo valor de enum SÓ pode ser usado depois de
  commitado — precisa de uma migration própria só para o `ALTER TYPE
  ... ADD VALUE`, antes de qualquer INSERT que o use (erro real visto
  ao aplicar: "unsafe use of new value ... must be committed").
- **Log de acesso a dado de terceiro** (`lgpd_acesso_dado_terceiro`,
  migration 216): SELECT não dispara trigger no Postgres, então o
  único jeito de garantir o registro é o cliente passar por uma RPC.
  `car_consultar_local(cod_imovel)` substitui o
  `.from('car_dados_locais').select('*').eq(...)` que
  `_buscarDadosLocais` (pages/mapa.html) fazia direto — mesma
  permissão de antes (`pode_ver('mapa')`), só passa a gravar quem viu
  o nome/CPF de qual imóvel.
- **Busca do CAR sem CPF no retorno** (`car_buscar_local`, migration
  221 — fechou o risco residual que o RIPD v1.0 tinha registrado como
  conhecido): `_consultaCARLocal` (pages/mapa.html) parou de fazer
  select direto, que devolvia a linha bruta (com `cpf_cnpj`) pro
  navegador. Achado ao investigar: esse select também FURAVA o log da
  216 — `confirmarConsultaCAR` pré-populava `_carDadosLocais` com a
  linha bruta da busca, então abrir o detalhe de um imóvel achado por
  busca nunca chamava `car_consultar_local`. Corrigido nas duas
  frentes: a RPC de busca não devolve `cpf_cnpj`, e `_buscarDadosLocais`
  só reaproveita cache que já tem a chave `cpf_cnpj` (prova de que
  passou pela RPC de log) — cache "leve" da busca não serve mais pra
  isso. RIPD do CAR atualizado pra v1.1 documentando a correção (RIPD
  não exige aceite, então nova versão não pede ciência de novo).
- **Revisão anual como mecanismo, não só texto** (`lgpd_revisoes` +
  `lgpd_checar_revisao_anual`, migration 220): pg_cron mensal (dia 1,
  09h UTC) notifica quem edita Configurações → Privacidade se a última
  revisão passou de 12 meses (ou nunca houve uma). Dedupe pelo mesmo
  padrão da 207 (frota) — não notifica de novo enquanto já houver
  notificação pendente do mesmo subtipo. Marcar revisão feita é ação
  manual do admin (botão em Configurações → Privacidade), não
  automática — não faz sentido o sistema se autodeclarar revisado.
- **Plano de Resposta a Incidente** (Art. 48, migration 220): também
  documento versionado (`tipo='plano_incidente'`), com detecção →
  classificação de gravidade → contenção → comunicação (interna, ANPD,
  titulares) → documentação → revisão pós-incidente.
- Fechou o plano de 5 fases (0 a 5, todas as migrations 209–221
  aplicadas em produção, migration 210 já aplicada após o deploy).
- **Portal do pesquisador** (`perfil-pesquisador.html`) tem card 5
  "Seus dados e seus direitos": lê Política/Termo e canal do titular
  (formulário + histórico de solicitações), reaproveitando
  `lgpdMarkdown`/`lgpdDocumentoVigente` de `js/lgpd.js` (funções puras,
  não dependem de `config.js`) — mesmo padrão de shim local de
  `esc`/`formatData`/`toast` já usado em `pages/privacidade.html`. Sem
  gate bloqueante de propósito (mudaria comportamento de quem já usa o
  portal, decisão de produto que não foi tomada).
### ⚠️ LGPD — pendências que dependem de decisão/dado humano (não é código)
Plano tecnicamente completo (0 a 5, migrations 209–221 em produção),
mas 3 itens não podem ser preenchidos por uma sessão de Claude Code —
não é falta de tempo, é que fabricar qualquer um deles seria simular
conformidade em vez de entregá-la. Ficam aqui até alguém trazer o dado:

1. **Nome do Encarregado (DPO)**. Campo pronto em Configurações →
   Privacidade (`config_sistema.dados.encarregado`: nome/e-mail/
   telefone/portaria) — só preencher quando a portaria de designação
   sair. Até lá, `pages/privacidade.html` mostra o canal institucional
   da secretaria no lugar do nome.
2. **Confirmação se há menor de idade nas atividades de educação
   ambiental**. `lgpd_tratamentos.dado_de_menor = true` para TRAT-007
   (`registro_participantes`) está marcado por PRECAUÇÃO, não por
   confirmação — a tabela guarda `data_nascimento` e a área nunca
   confirmou se há escolares. Se confirmado, o Art. 14 passa a exigir
   consentimento específico de responsável e a coleta de CPF de menor
   precisa ser reavaliada quanto à necessidade (Art. 6º, III). Pedir
   isso à coordenação de educação ambiental.
3. **Primeira revisão anual**. Mecanismo armado (`lgpd_revisoes` +
   `lgpd_checar_revisao_anual`, pg_cron mensal) mas ZERO linhas em
   `lgpd_revisoes` — ninguém revisou ROPA/RIPD/políticas/log do CAR
   ainda. Botão "Marcar revisão feita" em Configurações → Privacidade
   já funciona; precisa de um super_admin/gestor de fato ler os
   documentos e clicar.

Quando qualquer um desses chegar, é edição pontual — não precisa
reabrir o plano.

## Regra do sistema — grupo DEUC no menu (25/12/2026)
O grupo "Gestão" virou **"DEUC — Departamento de Unidades de Conservação"** (levantamento tela a tela e decisões do dono no
artifact "Menu da DEUC"). Objetivo: de 10 telas para 5 + Brigadas, em 3 etapas; tela só sai do menu depois que o destino faz
o que ela fazia, e o endereço antigo é redirecionado no `vercel.json` (`redirects`).
- **Só o rótulo do menu mudou.** `modulos.grupo = 'Gestão'` no banco é chave das permissões padrão por perfil: não renomear. O id
  do grupo em `js/layout.js` segue `gestao` (preferência de acordeão salva).
- **A chave `monitoramento` continua ATIVA** mesmo sem a tela Monitoramento: é o proxy do departamento no menu e a permissão do
  CAR, do IMAC e dos painéis. Nunca desativar em `modulos`.
- **Brigadas de Incêndio é subgrupo da DEUC, com permissão própria** (`brigadas`). Por isso o `modulo:` da DEUC é por ITEM: no
  grupo, esconderia Brigadas de quem a tem sem ser da DEUC. Grupo do menu pode ter `itens` E `subgrupos`.
- **Fogo e Desmatamento tem entrada própria** ("Fogo e Desmate no Acre"): cobre o Acre todo e os municípios; dentro do Painel
  das UCs pareceria só das UCs (decisão do dono). O rótulo é curto porque o menu corta por volta de 22 letras.
- **Etapa 1 (feita)**: saíram Monitoramento e Netflora (nunca tiveram registro; tabelas mantidas, telas no histórico do git) e a
  tela Documentos repetida (`documentos.html` → aba de Unidades). `relatorios.html` = "CAR nas UCs", sem "Visão geral"; a aba
  "Solicitações ao IMAC" virou "Modelos de fundamentação" (`#sol`) — o acompanhamento é no Painel do Gestor. Guarda: `tests/sidebar-grupos.test.js`.
- **Etapa 2 (feita, migration 392)**: Alertas Ambientais e Ocorrências saíram; tudo no **Mapa das UCs** (endereços antigos →
  `mapa.html?tema=alertas|ocorrencias`; `?ocorrencia=<id>` abre o balão dela).
  - **Alertas**: período 7/15/30 dias (padrão 30) pela data do EVENTO (`data_referencia`), nunca pela de chegada
    (`data_deteccao`: uma recarga da base punha avisos de meses atrás nos "últimos 7 dias"). Carga por `_buscarTudo` (a API corta
    em 1.000 linhas em silêncio; `.limit()` maior não resolve). "Atualizar agora" = gestor/super_admin.
  - **O filtro do painel de Alertas vive em `_alertaFiltro`** (`_alertaFiltroLer()`), nunca lido direto das caixas: o painel some
    ao abrir outro tema, e a atualização automática lia "nada marcado" e limpava os alertas do mapa.
  - **Ocorrências = `js/mapa-ocorrencias.js`** (prefixo `moc`): nasce de um clique no mapa, UC pelo ponto
    (`encontrar_uc_por_ponto`), ponto fora do Acre recusado; sem ponto fica na lista com "Marcar no mapa". UPDATE recusado pela RLS
    volta com zero linhas e sem erro: conferir sempre o `.select('id')`.
  - Marcador de alerta, foco e ocorrência leva `feature` (é o que a tabela e a exportação leem). Balão aberto por código =
    `openPopup()` do próprio marcador; `L.popup()` solto cai no painel "Neste ponto".
  - `promover_registro_a_ocorrencia` (Validação de Campo das Brigadas) falhava sempre (`criado_por` não existia): coluna criada,
    e a ocorrência leva ponto e área. Guardas: `tests/mapa-ocorrencias.test.js` (9), `supabase/tests/mapa/40_ocorrencias.sql`.
- **Etapa 3 (feita, migration 394)**:
  - **Painel do Gestor abre nas Demandas ao IMAC**; os avisos são a última aba, com o número de pendentes. Link para a caixa de
    avisos leva sempre `?visao=avisos` (sem isso cai nas demandas). Só avisos da DEUC: `js/avisos-deuc.js`, filtro no servidor
    por causa do limite de 200.
  - **Gestor(a) da UC = `unidades_conservacao.gestor_id`, visto e trocado em Unidades.** Ele decide quem vê as demandas ao IMAC e
    quem recebe aviso de CAR novo: só `imac_chefia()` troca, e só por usuário ativo (gatilho `trg_uc_gestor_so_chefia`; rotina do
    servidor passa). A tela só desabilita o campo. UC estadual sem gestor e gestor com conta desativada aparecem em vermelho.
  - **Equipe saiu** (endereço antigo → Unidades). A tabela `equipe_servidores` ficou no banco (cargo e vínculo), sem tela.
  - Guardas: `tests/unidades-gestor.test.js` (9), `tests/painel-gestor-avisos.test.js`, `supabase/tests/car/34_gestor_da_uc.sql`.

## Regra do sistema — autorizações de desmate (ASV) no Mapa das UCs (migrations 395/395b, 25/12/2026)
Tema "Autorizações de desmate" do Catálogo, `js/mapa-asv.js` (prefixo `asv`), dados de `mapa_asv()` (`pode_ver('mapa')`, sem CPF/CNPJ,
detentor nem nome do imóvel).
- **O IBAMA publica só o ponto central** (`sinaflor_asv.geom` é sempre nulo): "dentro da UC" = o ponto cai na UC; linha de transmissão
  pode atravessar uma UC com o ponto fora. A tela diz isso; nunca desenhar círculo do tamanho da área. Consulta nova de ASV por área usa o
  ponto (`mapa_analisar_area` procurava o polígono e mostrava 0 em qualquer lugar).
- **Situação = `situacao_atual(sinaflor_asv)`, fonte única**: "Emitida" com prazo encerrado = vencida, calculada na leitura. A coluna
  `status` é o que o IBAMA disse: não usar em tela. No cliente: `select('status:situacao_atual')`.
- Filtros (localização × situação) recortam mapa, legenda, lista e tabela por `asvVisiveis()`. Autorizações no mesmo ponto saem juntas no balão.
- UC mais próxima pelo índice (`<->`) e só então a distância em metros: medir as 21 UCs em `geography` levava 3 s.
- Balões do mapa abrem depois da coluna de botões e abaixo da "Linha do Tempo" (`_wgFolgaPopups`).
- Guardas: `tests/mapa-asv.test.js` (5), `supabase/tests/mapa/50_asv.sql`.

## Regra do sistema — menu e Visão Geral (decisões do dono, 29/12/2026)
- **Principal só tem o que é de todos os setores**: Visão Geral, Tarefas e Reuniões, Pulso da Equipe, Organograma. Tela de um assunto fica no grupo do departamento.
- **Mapa das UCs e Unidades ficam no DEUC, sem `modulo:`**: quem não é do DEUC (11 das 22 contas de mesa) continua vendo os dois, e para essa pessoa o grupo aparece só com eles.
- O grupo do Biomonitor se chama "Coordenadoria de Biodiversidade", como no organograma (CBIO). O id do grupo segue `biomonitor`.
- **Uma tela inicial** (`pages/dashboard.html`, `js/visao-geral.js`, prefixo `vg`): juntou a Visão Geral e o Dashboard Executivo. Abre nas estaduais; filtro no endereço (`?esfera=`).
  - Consulta que falha mostra "—" e diz o que faltou, **nunca zero** (o Executivo pedia coluna que não existe e mostrou 0 alertas por meses). O que está zerado vira uma linha em
    "Pede atenção", e coluna só de traços não aparece. Quadro novo só entra se disser algo com o dado de hoje.
  - Uma conta só: ocorrência aberta = não resolvida nem arquivada; crítica = só a crítica; alerta conta pela data em que aconteceu.
  - "Para você" usa `tarResumo` e `tarProxima` (`js/tarefas.js`), os mesmos números da tela de Tarefas.
  - A situação das unidades saiu porque as 21 estão como "Criada". Volta quando o DEUC atualizar o cadastro.
- Guardas: `tests/visao-geral.test.js` (21), `tests/sidebar-grupos.test.js`.

## Regra do sistema — aviso vai para o departamento dono do módulo, nunca por perfil (migration 391, 25/12/2026)
Os alertas de ninho iam a todo `perfil` gestor/super_admin (13 a 16 pessoas por alerta, a maioria do DEUC). Perfil não diz
departamento: quem diz é `modulo_unidades` + `usuario_unidades()`.
- Avisos do Biomonitor = **`biomonitor_destinatarios(grupo)`** (interna): lotados ou com cargo na unidade dona do módulo (CBIO) +
  coordenador ativo do grupo; lista vazia ⇒ super_admin (alerta nunca se perde). Usada em `quelonio_emitir_notificacoes` e na cautela
  pendente. Vencimento de cautela e ocorrência de equipamento seguem com validador + super_admin.
- Quem entra ou sai da CBIO: mudar a lotação em Estrutura Organizacional, nunca a função.
- **O que é aviso do DEUC = `AVISOS_DEUC` (`js/avisos-deuc.js`)**, usado no Painel do Gestor e no "prazo vencido" da Visão
  Geral. É lista do que ENTRA: aviso de outro departamento fica fora sozinho; aviso novo do DEUC precisa entrar nela.
- Guardas: `supabase/tests/biomonitor/10_avisos_debio.sql`, `tests/painel-gestor-avisos.test.js` e `tests/visao-geral.test.js`.

## Regra do sistema — sidebar de mesa (grupos recolhíveis)
A sidebar (`js/layout.js`, `gerarLayout()`, usado pelas 45 páginas de
mesa) tinha 7 grupos soltos, 37 links — lista comprida demais. Virou
acordeão de 2 níveis, sem tocar nenhuma das 45 páginas (só
`js/layout.js` + `css/global.css`, que já é a fonte única do menu).
- **Grupo → acordeão.** Cada `nav-section` virou um `<button>`
  (`.nav-section-toggle`) que abre/fecha um `.nav-grupo-corpo`. O grupo
  da página atual **nasce sempre aberto**, calculado dentro do próprio
  `gerarLayout()` (que já recebe `paginaAtiva`) — nunca escondido atrás
  de um acordeão fechado. Os demais respeitam a preferência salva em
  `localStorage['siguc_nav_grupos']` (por `toggleNavGrupo(id)`); sem
  preferência salva, começam fechados.
- **Superbloco é só um divisor, não um acordeão próprio.** `grupo.super`
  (`'Diretoria Técnica'` ou `'Administrativo'`) emite um `<div
  class="nav-super">` antes do primeiro grupo daquela leva — a função
  compara `grupo.super` com o super do grupo anterior renderizado, só
  imprime de novo quando muda. Frota — Transporte é o único grupo em
  `'Administrativo'`; DEUC (com Brigadas)/Coordenadoria de Biodiversidade/DERHQA
  ficam em `'Diretoria Técnica'`. `Principal` (só o que é de todos os setores) e
  `Sistema` (Usuários/Estrutura Org./Configurações/Saúde do Sistema,
  renomeado de "Administração" nesta entrega) ficam SEM `super` —
  blocos fixos no topo e no fim. Não confundir os dois "administra":
  `Sistema` é administração DO SOFTWARE; `Administrativo` é área da
  SEMA (onde Frota mora, e onde um Almoxarifado/Patrimônio futuro
  entraria sem reabrir a estrutura).
- **Colapso por `grid-template-rows: 0fr → 1fr`, nunca
  `transform`/`max-height` com transform.** Mesma armadilha documentada
  na barra do app Frota (`transform` num ancestral vira containing
  block de descendentes `position:fixed`) — aqui não há `position:fixed`
  dentro da nav, mas a regra do projeto é não introduzir `transform` de
  novo num ancestral da sidebar sem necessidade. O chevron (`.nav-chevron`)
  gira via `transform: rotate()`, mas é folha (SVG), não ancestral de
  nada.
- Rail de ícones (recolher a barra inteira, não só os grupos) foi
  avaliado e adiado por decisão do usuário — só o acordeão por grupo
  entrou nesta entrega.
- `pwa/sw.js`: só `VERSOES.frota` sobe (81→82) — `js/layout.js` E
  `css/global.css` estão nos DOIS lugares do shell do Frota (`<link>`/
  `<script>` em `frota-app.html` E `SHELLS.frota`). Brigadas/Biomonitor
  não sobem: `css/global.css` está em `SHELLS.brigadas` mas
  `brigada.html` não o referencia (entrada obsoleta no shell, não
  mexida aqui) e `biomonitor.html` não usa nenhum dos dois arquivos.
- Guarda: `tests/sidebar-grupos.test.js`. `gerarLayout()` exige
  `appState`/`t`/`esc` (de `js/config.js`) e `config.js` por sua vez
  exige o global `supabase` do CDN — o teste carrega os arquivos numa
  página vazia dedicada (`tests/fixtures/sidebar-harness.html`) com um
  stub de `window.supabase.createClient`, porque nenhuma página real do
  projeto serve de base: todas já declaram seu próprio `let db` no
  escopo global, e isso colide com o `let db` de `config.js` (dois
  `<script>` clássicos no mesmo documento compartilham o mesmo escopo
  léxico para `let`/`const` — a segunda declaração quebra o parse da
  página inteira, silenciosamente, sem lançar no `<script>` em si).

## Regra do sistema — subgrupo na sidebar (3º nível, DERHQA)
`gerarLayout()` aceita `subgrupos` dentro de um grupo — acordeão
ANINHADO. Hoje só o DERHQA usa: o grupo é o DEPARTAMENTO ("Recursos
Hídricos e Qual. Ambiental") e cada tema é um subgrupo — "Qualidade da
Água" (as 6 páginas de sempre), "Bacias Hidrográficas" e "Qualidade do
Ar" (declarados em `js/layout.js`, ainda sem página). Plano completo em
`docs/recursos-hidricos/plano.md`.
- **Não virou `super:`**: `super` é a MACROÁREA da SEMA (Diretoria
  Técnica × Administrativo) e o DERHQA está dentro da Diretoria Técnica
  — além de `super` não recolher, e o departamento precisar continuar
  sendo acordeão.
- Subgrupo é o MESMO mecanismo do grupo, um nível abaixo: mesma classe
  `.nav-grupo` (+ `.nav-subgrupo`), mesmo `toggleNavGrupo`, mesma
  preferência em `siguc_nav_grupos` (ids únicos entre grupos e
  subgrupos), mesmo colapso por `grid-template-rows` — nunca
  `transform`. Grupo E subgrupo da página atual nascem abertos (só o
  grupo não bastaria: o link ficaria escondido um nível abaixo).
- **Subgrupo sem item não renderiza**, e grupo sem subgrupo visível
  também não — é o que mantém Bacias/Ar declarados e invisíveis.
- **Gate de permissão por SUBGRUPO**, não no grupo: um `modulo:` no
  grupo esconderia o departamento inteiro de quem tem acesso a Bacias
  mas não à Água.
- ⚠️ **Bug real achado pelo teste ao aninhar**: `.nav-grupo.aberto
  .nav-grupo-corpo` é seletor DESCENDENTE — abrir o grupo abria também
  o corpo do subgrupo (e girava o chevron dele). As duas regras usam
  combinador de FILHO (`>`) desde então (`css/global.css`). Nível novo =
  mesmo cuidado.
- **`modulos.grupo` NÃO é rótulo, é regra de acesso.** O rename NÃO
  tocou `modulos.grupo` da chave `agua` (segue 'Gestão'): é a chave de
  fallback de `nivel_catalogo_perfil` → `grupo_permissoes_padrao`, e
  `agua` não tem NENHUMA linha em `perfil_permissoes_padrao` — todo o
  acesso dela vem do padrão de 'Gestão'. Trocar o grupo tiraria acesso
  de todo mundo em silêncio. Rótulo de menu vive em `js/layout.js`.
- Migration 303: `bacias` e `ar` nascem no catálogo `ativo = false`
  (só super_admin até existir tela, como `agua` na Fase 0) e
  `exige_lotacao = false`, ligadas ao DERHQA em `modulo_unidades` (é o
  que faz `modulo_departamento()` acertar o cabeçalho do primeiro
  relatório). Páginas novas nascem `rh-*`/`ar-*` — as `agua-*` não são
  renomeadas (quebraria `pwa/sw.js`, builds Capacitor, testes e links).
- Guarda: `tests/sidebar-grupos.test.js` (21 testes, 3 do subgrupo).
- `pwa/sw.js`: frota 97 → 98 (`js/layout.js` E `css/global.css` estão no
  shell do Frota).

## Recursos Hídricos — Fase B: Painel das Bacias (migration 304)
`pages/rh-bacias.html`, primeira tela do subgrupo Bacias Hidrográficas.
Plano e histórico em `docs/recursos-hidricos/plano.md` (Fase B).
- **NÃO existe polígono de bacia no sistema.** A divisão vem do texto
  `agua_pontos_coleta.bacia` (Purus/Juruá/Madeira + 1 sem bacia), e a
  tela **diz isso num aviso fixo** — nunca fingir recorte geográfico
  que não foi feito. Quando o arquivo oficial chegar, entra a tabela
  `bacias_hidrograficas` no molde do `limite_acre` (migration 239,
  geometria carregada por pg_net do mesmo arquivo que o cliente usa) e
  a bacia do ponto passa a ser derivada por ponto-em-polígono.
- Razão de existir (não é cópia do painel da Água): `agua-relatorios`
  sempre olha UM recorte; aqui a leitura é COMPARATIVA entre bacias.
  Escolher uma bacia destaca e recorta o MAPA, mas **nunca some com as
  outras da tabela** — senão a tela perde o sentido.
- Agregação nova em `js/agua-relatorio-dados.js` (`aguaRelPorBacia`,
  `aguaRelSerieBacia`), puras — nunca na página. **IQA médio de bacia é
  NÚMERO, nunca faixa** (classificar média = recalcular o que
  `agua_iqa_faixa()` faz no banco); por isso o gráfico é chamado com
  `semLegenda` (opção nova de `aguaIqaGraficoHTML`).
- Mapa é o MESMO `aguaPainelMapaCriar`, com `opts.referenciaSempre`
  (novo, ADITIVO — as outras duas telas não mudam): aqui o assunto é a
  rede hidrográfica, então limite/municípios/hidrografia IBGE aparecem
  também no mapa de ruas, não só no satélite.
- **`css/agua-painel.css` (novo) é a contraparte em CSS de
  `js/agua-painel.js`** — os ~270 linhas de `.adash-*`/`.adet-*` eram
  copiadas no `<style>` de `agua-relatorios.html` e `agua-publico.html`;
  esta seria a 3ª cópia. As três páginas linkam a mesma folha; mudança
  visual do painel entra AQUI e vale para as três (o par de duplicação
  obrigatória mesa ⇄ público continua valendo igual).
- Migration 304 ativa o módulo `bacias` (molde da 256 para `agua`).
  `exige_lotacao` fica FALSE de propósito: leitura agregada do que já é
  público, sem laudo nem dado pessoal.
- Fail-open: se o Leaflet não carregar, o card do mapa some e os
  números continuam — painel em branco por causa da camada visual é
  pior que painel sem mapa.
- Guarda: `tests/rh-bacias.test.js` (9). O Leaflet é servido de
  `tests/fixtures/vendor/` por `page.route` (unpkg oscila na política
  de rede do sandbox); a PÁGINA segue no CDN em produção.
- `pwa/sw.js`: frota 98 → 99 (`js/layout.js`), agua 19 → 20
  (`js/agua-relatorio-dados.js`).

## Recursos Hídricos — Fase C: Plataformas de Coleta (migrations 305-307)
`pages/rh-estacoes.html` — estações hidrometeorológicas (nível, chuva,
vazão) da ANA/estado/terceiros. Plano completo em
`docs/recursos-hidricos/plano.md` (Fase C).
- **Duas tabelas**: `rh_estacoes` (inventário + COTAS cadastradas em cm
  — atenção/alerta/inundação, nunca calculadas) e `rh_medicoes` (série,
  uma linha por leitura, com `origem` telemetria/convencional/
  importação/manual). Não confundir com `agua_pontos_coleta` — aquele é
  onde a SEMA amostra pro IQA; estação é infra de terceiro, série
  própria. RLS pelo módulo `bacias` (mesma leitura de rede
  hidrográfica).
- **`situacao_cota` é DERIVADA em `vw_rh_estacoes_detalhe`**, nunca no
  cliente. Estação SEM cota cadastrada é NULL → "Sem cota cadastrada",
  NUNCA "normal" (mesma distinção de `conama_violacoes` nulo na Água).
- **Testado contra a ANA de verdade, do banco (pg_net), antes de
  desenhar**: a API telemétrica atual responde 401 (existe, exige
  credencial); o SOAP antigo não responde mais. `ingest-hidro`
  (Edge Function) está publicada e PRONTA, mas sem
  `ANA_HIDROWEB_ID`/`ANA_HIDROWEB_SENHA` nos secrets devolve
  `sem-credencial` sem gravar nada — ligar é cadastrar os 2 secrets +
  agendar o cron comentado na migration 307, nunca no frontend.
- **Hidrograma em SVG** (`js/rh-hidro.js`): nível em linha + chuva em
  barra invertida do topo, cotas como linha tracejada SEMPRE rotulada
  (nunca só cor). Mesmas 4 cores de cota já validadas contra
  daltonismo em `js/agua-iqa-visual.js` — nunca uma paleta nova.
- **`aguaPainelMapaBase()`** (novo, em `js/agua-painel.js`): a base
  cartográfica (tiles, rosa dos ventos, escala, camadas de referência,
  config) foi extraída de `aguaPainelMapaCriar` para servir também o
  mapa de estações, com `legendaFn` injetável — cada tela usa sua
  própria legenda sobre a mesma base.
- **Camada no Mapa das UCs** (`pages/mapa.html`), pedido do usuário
  "igual os CAR": aba "💧 Rec. Hídricos", checkbox liga/desliga,
  círculos por `rhCotaCor`, popup com link pra tela dedicada.
- **Relatório diário por RIO** (`rh_relatorio_diario`, nunca por
  estação — é a leitura operacional real), em 4 formatos: tela, PDF
  (`js/rh-relatorio-pdf.js`, reaproveita os primitivos de
  `js/agua-relatorio-pdf.js` — `linhaModulo` parametrizado pra sair
  "Recursos Hídricos" no timbre), CSV e e-mail diário
  (`hidro-relatorio-diario`, destinatários na tabela fechada
  `rh_relatorio_emails`, botão "Quem recebe" no relatório por rio —
  lista vazia é decisão válida, o aviso de cota segue por notificação
  mesmo sem e-mail).
- **Notificação de cota** (`rh_checar_cotas`, cron de HORA em hora —
  não 1×/dia como o resto do projeto, porque cheia é rápido; dedupe por
  `ref` evita spam) para super_admin/gestor/diretor/chefe_departamento/
  tecnico.
- **Tela em colunas (28/12/2026, `js/rh-estacoes.js`)**: a lista abre pelo que falta em cada estação; mapa, relatório por rio e leituras em abas ou na ficha.
  Importar planilha: hora escrita é a do Acre, ponto com menos de três casas é decimal, e leitura de estação que a planilha não identifica fica de fora, dita na tela.
  As cotas de estiagem aparecem na ficha; o aviso automático segue só para as de cheia.
- **O dia é o do Acre** (migration 436): `rh_relatorio_diario` e o Boletim contam da meia-noite à meia-noite daqui. Guarda: `supabase/tests/rh/10_relatorio_diario.sql`.
- **Boletim do Tempo**: a chuva é lida inteira (`rhBoletimTudo`) e os focos vêm contados do banco por município (`rh_boletim_focos`, desde 01/01/2026).
  Focos = só `fonte = 'FIRMS'`, todos os satélites (decisão do dono, 29/12/2026); mudou a função, muda `RH_BOLETIM_FOCOS_FONTE`, o texto da tela e do PDF. O número não é o do Painel
  de Fogo (um VIIRS por vez, só a temporada) nem o oficial do INPE. Guarda: `tests/rh-boletim.test.js`.
- Guarda: `tests/rh-estacoes.test.js` (22) — cota nunca calculada no cliente, sem-cota nunca vira
  "normal", planilha nunca inventa data.
- `pwa/sw.js`: agua v20 → v21 (`agua-relatorio-dados.js`,
  `agua-relatorio-pdf.js`, `agua-iqa-visual.js` — todos no shell do app
  de campo da Água).

## Enums do banco
perfil_usuario: super_admin | gestor | tecnico | financeiro | visualizador |
  brigadista | biologo | secretario | diretor | chefe_departamento |
  gestor_uc | assistente_admin | pesquisador_externo | validador_brigada |
  validador_fauna
  (lista completa — achado na Fase 3 do LGPD que este arquivo trazia
  só 5 valores; brigadista/monitor/motorista/pesquisador TÊM linha em
  `usuarios`, com perfil próprio, então também alcançam a mesa/sidebar
  se logarem com e-mail+senha em vez do PIN do app de campo)
categoria_uc: PI|REBIO|ESEC|MONA|RVS|FLONA|RESEX|RDS|RPPN|APA|ARIE
grupo_uc: protecao_integral | uso_sustentavel
esfera_uc: federal | estadual | municipal | privada
status_uc: criada|regularizada|em_regularizacao|decreto_suspenso|em_revisao
severidade_ocorrencia: critica|alta|media|baixa
tipo_ocorrencia: incendio|desmatamento|invasao|caca_pesca_ilegal|
  mineracao_ilegal|contaminacao|especie_invasora|outro
status_ocorrencia: aberta|em_atendimento|resolvida|arquivada

## Helpers globais (js/config.js)
db, appState.usuario, appState.perfil, t(), esc(), formatBRL(),
formatNum(), formatData(), toast(), carregarUsuario(), iniciais(),
BADGE_CATEGORIA, BADGE_SEVERIDADE, BADGE_STATUS_OC, BADGE_STATUS_UC
Ícones: BICON_PATHS, bico('nome'), bIconsAplicar(root) (ver Regras).
Estados de espera: btnEspera(btn) → função que restaura;
skeletonTabelaHTML(colunas, linhas), skeletonBlocoHTML(linhas)
(ver "Regra do sistema — estados de interface").

## Estrutura organizacional SEMA-AC
Separação CARGO (permanente) x OCUPANTE (substituível por portaria).

Hierarquia institucional:
visualizador < tecnico < gestor < super_admin
pesquisador_externo < analista_uc < gestor_uc < chefe_deuc < diretor_dima < secretario

Pessoas chave:
- Secretário: Quelyson Souza de Lima (Decreto nº 24-P, de 02/01/2027)
- Diretor DIMA: Erisson Cameli Santiago

### Organograma em vigor (Portaria SEMA nº 287/2026, DOE nº 14.425 de 29/12/2026; migrations 460 a 464)
O organograma da SEMA está cadastrado inteiro. O cadastro é a tela; migration não se edita.
- **Vale o texto do art. 2º da portaria**, não o desenho (arts. 3º e 8º). Nome e sigla são os dela (art. 6º), sem corrigir. Conferência item por item:
  `supabase/tests/estrutura/20_portaria_287.sql` (nenhuma linha = igual). Portaria nova = migration nova e essa lista refeita.
- Fora do texto e ativas: DIAA (só no desenho, mantida por decisão do dono) e a UGAI do Antimary, na DIGAIS. OUV e PRES/SIMAMC são siglas nossas: a portaria não dá.
- **Setor que muda de nome é o mesmo registro, renomeado**: chefia, lotação, telas e histórico ficam. O nome antigo vai sozinho para `anteriores` e continua
  achando o setor na busca e na lista de presença. DEBIO virou CBIO, DITLOG virou SETLOG, DUC virou DIVGUC, e `SECRETARIA` virou `SEMA`.
- **O que conta como setor em Tarefas, Pulso, Comunicados e Reuniões = `_unidade_e_setor()`**, única conta disso: secretaria, gabinete, diretoria, centro,
  departamento, coordenadoria e a assessoria ligada à Secretaria ou a um gabinete. Divisão, setorial, núcleo e assessoria de diretoria são do setor de cima. Colegiado nunca conta.
- Regra que precisa de um setor pela sigla (`_pesq_titular('CBIO')`, `'DEUC'`, `'DIMA'`, `'SEMA'`): trocar a sigla exige trocar a função junto. A tela não deixa mudar sigla.
- Diretorias e CIGMA são ligados à Secretaria; assessorias, Controle Interno e Ouvidorias, ao GABIN. Nada disso fica abaixo do Gabinete do Adjunto.
- NUFERG cuida de três UCs (Mogno, Liberdade, Gregório); o gestor de cada UC continua sendo `unidades_conservacao.gestor_id`.
- **Tela do organograma (migration 465, `pages/organograma.html`, prefixo `org`)**: aberta a todos os perfis de mesa, com três jeitos de ver (Explorar, Ver tudo, Pessoas). Tudo vem de
  `organograma_dados()`; a tela só desenha. Muda-se a estrutura em Estrutura Organizacional, que perdeu a aba "Organograma".
  - Aparece quem tem conta ativa e setor, mais os servidores sem conta, com nome, função, foto e setor. **Nunca e-mail, telefone nem perfil.** O número de chefias vagas é só do Super Admin.
  - **O que o setor faz** fica em `unidade_funcoes` (sem policy nem GRANT). Vale para todos quando tem `fonte` (documento) ou aprovação; sem as duas é rascunho, e o texto só sai do banco para quem
    pode aprovar: a chefia do setor ou de cima (`_org_chefia`, qualquer tamanho de setor) e o Super Admin. Mudou o texto, a fonte cai. Texto escrito pelo Claude entra sempre como rascunho.
  - Setor novo nasce sem texto e aparece assim. As cores são do ramo ligado à Secretaria e só reforçam a sigla. De longe o desenho mostra a sigla; de perto, o nome.
  - **Quem não tem conta** entra pelo Quadro de pessoal (ver a regra própria, migration 482). Não dá acesso a nada. O organograma mostra só nome, função, setor, chefia e foto: **`organograma_dados()` nunca devolve vínculo, portaria,
    salário nem CPF**, e o PDF também não. O detalhe é pedido à parte (`pessoal_ficha`), ao abrir a pessoa, e só por quem pode.
    - Chefia com conta (`cargo_ocupacoes`) vence a marcada no Quadro, que só aparece no organograma ("Chefia só no organograma").
    - Foto só com a autorização da pessoa (o banco recusa sem ela), no bucket fechado `servidores`. Saiu da Secretaria: a foto e o arquivo são apagados. Fotos em lote: exige dois nomes iguais e uma pessoa só, e nunca troca
      sozinho a foto de quem já tem.
  - **PDF = `js/organograma-pdf.js`** (prefixo `orp`): organograma inteiro em A3, folha de um setor em A4 e caderno com sumário. Vetor, com o timbre comum. **Texto em rascunho nunca entra**, nem para quem aprova: o
    arquivo circula fora do sistema. Letra de 6 pt para cima; a sigla nunca é cortada; APA e ARIE só abreviam quando o nome não cabe. O tamanho das caixas é calculado: setor novo não pede ajuste.
  - Guardas: `bash supabase/tests/organograma/local/rodar.sh` (99), `tests/organograma.test.js` (20), `tests/organograma-pdf.test.js` (5), `tests/pessoal.test.js` (31).
- GABIN, COORD/CIGMA, OUV, REGAR, SIMAMC, FEMAF e CEMAF só agrupam: o cargo de chefia deles fica inativo. A chefia do CIGMA se registra no CIGMA.
- Guardas: `supabase/tests/estrutura/` (compara o acesso de cada pessoa antes e depois), `supabase/tests/tarefas/local/60_o_que_e_setor.sql`, `tests/cadastros-mesa.test.js`.

## Regra do sistema — Acesso por organograma
Plano completo, com o levantamento contra produção que justifica cada
escolha, em `docs/acesso-por-organograma.md`. Resumo do que existe hoje
(migrations 262–269, todas com verificação real contra o banco, não só
lidas — snapshot 1656/1656 sem divergência, cadeia de hash 9/9 sem
quebra):

- **`usuario_lotacoes`**: onde cada servidor trabalha (histórico, não
  estado — mudar de setor fecha uma linha e abre outra). Diferente de
  `cargo_ocupacoes` (chefia, 1 titular por unidade) — quem ocupa cargo
  é lotado por DERIVAÇÃO (`usuario_unidades()`), nunca digitado duas
  vezes. Tela: aba "Pessoas" em `estrutura-organizacional.html`.
- **`modulo_unidades`**: qual setor é DONO de cada módulo, com herança
  pela árvore (`alcance_por_lotacao()`) — descendente da unidade dona
  herda o mesmo nível; ancestral (chefia acima) herda só `visualizar`.
  Tela: aba "Acesso por Setor", só super_admin.
- **`credenciamentos`**: exceção de acesso fora do setor, sempre com
  prazo (`data_fim` obrigatória) e justificativa (mín. 20 caracteres,
  checado no banco), só concedida por super_admin,
  `teto_do_perfil()`-capada (nunca eleva além do que o perfil já
  alcança em algum módulo hoje). Cron diário avisa vencimento. Tela:
  aba "Credenciamentos", só super_admin.
- **`nivel_efetivo()`** (v2, migration 267): mesma assinatura de
  sempre. Ordem: super_admin → credenciamento vigente → override
  individual (`usuario_permissoes`, válvula de escape) →
  **`modulos.exige_lotacao = false`** (hoje, em TODO módulo): cai no
  padrão de sempre (`perfil_permissoes_padrao` > `grupo_permissoes_padrao`
  > sem_acesso) → se `true`: alcance por lotação, capado pelo teto do
  perfil, com fail-open para o padrão de sempre se o módulo não tiver
  dono cadastrado.
- **Motorista da Frota vê os veículos e só o que é dele** (migration 423, decisão do dono em 26/12/2026, no lugar da 418, que abria o módulo): viagens,
  abastecimentos, defeitos, conferências e as fotos que enviou. O módulo continua `sem_acesso` para ele: nunca dar `visualizar` a motorista para resolver
  uma tela (abriria dados dos colegas, contratos e multas); falta leitura ⇒ policy por linha (`motorista_id` = o cadastro dele). Férias ou afastado
  segue vendo o próprio histórico; inativado, não. Do próprio cadastro ele troca só a foto (419, `trg_frota_mot_situacao`; campo novo que possa alterar
  entra nessa função). Teste: `supabase/tests/frota/acesso_motorista.sql` (32, produção, transação desfeita).
- **`trilha_auditoria`** (migration 269): genérica (`tabela`/
  `registro_id`, sem nada específico de módulo), trigger ligado nas 4
  tabelas acima. Só super_admin lê; **nem o super_admin escreve** —
  só o trigger grava (`REVOKE` + `SECURITY DEFINER`). Cadeia de hash
  encadeado + `trilha_auditoria_verificar()`. Selo diário
  (`trilha_auditoria_selos`) é gerado e gravado, mas o ENVIO para fora
  do banco não está implementado (exigiria embutir `SERVICE_ROLE_KEY`
  num cron — anti-padrão que o projeto evita).

- **O menu Sistema inteiro é só do Super Admin** (decisões do dono, migrations 437 e 438, 28/12/2026): Usuários, Histórico de acessos, Estrutura Organizacional, Configurações e
  Saúde do Sistema, no menu, na página e no banco. Só ele cria conta, muda perfil, desativa, registra quem chefia, substituição e lotação. Tela nova ali = `perfis` do grupo +
  `cadEntrar(['super_admin'])` + `is_super_admin()` na policy.
  - Continuam para todos: ler nome, cargo, setor e quem chefia (várias telas usam) e cuidar do próprio perfil. Quem cuida do módulo segue criando o acesso de campo (brigadista,
    motorista, monitor) pela rotina do servidor, a única sem trava, e trocando a foto pelo cadastro (`admin_atualizar_foto_usuario`).
  - Link de outra tela para uma conta = `cadConta` (`js/cadastro.js`), que some para os outros.
  - `config_sistema` é lida até sem login (logos, tela de entrada): nunca guardar nela dado pessoal nem segredo.
  - Guardas: `supabase/tests/usuarios/` (10 e 20), `tests/menu-sistema.test.js`.

**Regra permanente, vale a partir de agora**: policy nova que decide
acesso a MÓDULO usa `pode_ver`/`pode_editar`, nunca `perfil = '...'`
direto. Se aparecer `perfil = '...'` numa policy nova, é dívida técnica
e precisa de justificativa escrita no commit.

**Antes de converter uma policy EXISTENTE para `pode_ver`/`pode_editar`,
comparar o array de perfis hard-coded contra o que
`perfil_permissoes_padrao`/`grupo_permissoes_padrao` concede hoje para
o módulo.** Achado real (não hipótese): na maioria das tabelas testadas
(`documentos`, `equipe_servidores`, `netflora_*`, `unidades_conservacao`,
`camadas_mapa`, `alertas_ambientais`, `monitoramento_indicadores`) o
catálogo DIVERGE da regra real — converter às cegas amplia ou reduz
acesso de verdade, silenciosamente. `config_sistema` foi a única
convertida (migration 268) porque as duas fontes coincidiam
exatamente. Ver §3.2 de `docs/acesso-por-organograma.md` para a lista
completa classificada (o que já foi convertido, o que tem drift, o que
é dono-do-registro/app-de-campo e fica como está).

Guarda: `tests/permissao-organograma.test.js` cobre a metade
client-side (`appState.permissoes` alimentado por `minhas_permissoes`
em `carregarUsuario()`, fail-open). A metade em SQL não tem guarda
automatizada ainda — foi verificada por transações com `ROLLBACK`
durante as migrations, não por teste que rode sozinho.

**Consumidor real de `modulo_unidades` — departamento certo no
cabeçalho dos relatórios (migration 299).** Achado ao investigar por
que o PDF da Qualidade da Água mostrava "Departamento de Unidades de
Conservação": `getCabecalhoRelatorio()` (js/config-sistema.js) sempre
leu UM campo genérico único (`config_sistema.dados.departamento`),
compartilhado por TODO relatório do sistema, não importa o módulo.
`modulo_unidades` já resolvia isso desde a migration 265 (`agua` →
DERHQA, `biomonitor` → CBIO, `frota` → SETLOG...) — só nunca tinha
sido consumida por um relatório.
- `getCabecalhoRelatorio(moduloChave)` ganhou parâmetro OPCIONAL: com
  ele, `departamento`/`siglaDep` vêm da nova função
  `modulo_departamento(chave)` (lê `modulo_unidades`); sem ele,
  comportamento idêntico ao de sempre — nenhuma das ~10 páginas que já
  chamavam a função sem argumento precisou mudar. Módulo sem dono
  cadastrado cai no campo genérico de Configurações (fail-open, nunca
  fica sem departamento nenhum).
- **Achado colateral**: 4 telas do Biomonitor (`js/biomonitor-analise.js`,
  `js/biomonitor-analise-comparativa.js`, `js/biomonitor-relatorio-ninho.js`,
  `pages/relatorios-biomonitor.html`) já faziam
  `cab.departamento = 'Departamento de Biodiversidade'` na mão, uma
  cópia do mesmo workaround em cada arquivo, para o MESMO bug que a
  Água tinha — só que a Água nunca ganhou cópia nenhuma, por isso
  aparecia errada e o Biomonitor não. As 4 cópias foram substituídas
  por `getCabecalhoRelatorio('biomonitor')`.
- **Cabeçalho do PDF virou 3 linhas** (`js/relatorio-cabecalho-pdf.js`,
  compartilhado por Água e Biomonitor): Secretaria (negrito) /
  Diretoria / Departamento + nome do módulo — antes eram 2 linhas,
  com Diretoria e Departamento espremidos numa string só
  (`linhaModulo` pré-formatada pelo chamador). Agora a função lê
  `cab.diretoria`/`cab.departamento` direto, e `linhaModulo` (opcional)
  é só o sufixo pequeno da 3ª linha ("Qualidade da Água",
  "Biomonitoramento"). Cabe no espaço já reservado (`AGPDF_TOPO`/
  `BIOPDF_TOPO` não mudaram) — confirmado extraindo o texto de um PDF
  gerado de verdade, as 3 linhas saem separadas.
- **Nome do DERHQA corrigido**: a migration 004 tinha criado o nó no
  organograma com `nome = sigla` como placeholder ("DERHQA"), nunca
  preenchido por extenso — agora "Departamento de Recursos Hídricos e
  Qualidade Ambiental".
- ⚠️ **Achado testando como `anon` de verdade**: `modulo_departamento()`
  respondia para `anon` mesmo só com `REVOKE ALL ... FROM PUBLIC` —
  mesma lição da 165/249/252b/297, o `ALTER DEFAULT PRIVILEGES` do
  projeto concede EXECUTE a `anon` por NOME em toda função nova.
  Corrigido com `REVOKE EXECUTE ... FROM anon` explícito antes do
  `GRANT ... TO authenticated`; a chamada aninhada de dentro de
  `agua_publico_cabecalho()` (SECURITY DEFINER) continua funcionando
  para o painel público — `current_user` é o dono durante toda a
  cadeia, o REVOKE só fecha a chamada DIRETA.
- Guarda: `tests/agua-publico.test.js` (migration 299 — SECURITY
  DEFINER + REVOKE de anon + fallback) e
  `tests/agua-relatorios.test.js` (PDF de verdade, as 3 linhas
  separadas, nunca mais "Departamento de Unidades de Conservação" no
  relatório da Água).

## Módulos — situação

### Já implementado
- Login + auth Supabase
- Sidebar + layout compartilhado (gerarLayout)
- Páginas: todas as listadas em pages/
- Auditoria de acessos com bloqueio
- GeoJSONs do Acre
- Estrutura Organizacional (`unidades_organizacionais`, `cargos`,
  `cargo_ocupacoes`, `delegacoes_temporarias`) — ver
  `pages/estrutura-organizacional.html` e "Regra do sistema — Acesso
  por organograma" acima

### App Brigadas (campo) — implementado
- Offline-first (IndexedDB) + sync; login Supabase + PIN; câmera/GPS/
  marca d'água; catálogo de espécies; auditoria de sessão.
- Registro de ocorrência: atividade, "Acionada por?"
  (origem_acionamento), equipe, horário (início/término →
  duracao_horas calculada e persistida), apoio do CBMAC
  (integrada_cbmac; só em natureza combate), área, fotos (até 5)
  e fauna.
- Fotos: câmera nativa do SO (input capture) + galeria; no APK usa o
  plugin Capacitor Camera (CAMERA/PHOTOS). Marca d'água sempre aplicada.
- Equipes A/B/C: equipe é atributo do brigadista; no app o seletor fica
  na tela inicial (ao lado do nome), pré-preenchido e trocável; gestão
  (renomear/líder/criar/excluir) em admin-brigadas.html.
- Tela inicial: foto do brigadista (avatar) com borda "liquid glass";
  tocar → menu (ver em tela cheia / trocar foto por galeria ou câmera).
  Nome em Arial; brigada e equipe como chips.
- Fila de envio: tamanho do arquivo, nº de fotos, data/hora da ocorrência
  e do envio; mostra os 6 últimos com "Ver mais".
- Aba Dados: resultados individuais + desempenho da brigada (totais,
  ranking por equipe e por brigadista) via RPC app_desempenho_brigada.
- Relatórios (relatorios-brigadas.html): ranking de equipes por
  registros/área/fauna resgatada/horas.
- Config: QR de instalação (aponta para
  siguc-ac.vercel.app/pages/instalar-brigadas.html), verificar
  atualização, alterar PIN, catálogo, zerar fila, sair.
- Atualização: ver "Regra do sistema — aviso de versão nova".
- Modo Copa (sazonal): de 11/06 a 19/07/2026 troca o mascote por
  icons/mascote-copa.png (fallback seguro p/ mascote.png) com brilho
  dourado. Controlado em brigada.html (ehModoCopa/aplicarMascoteCopa).

### A implementar (ordem de prioridade)
B) Alertas Ambientais → 005_alertas_ambientais.sql
   Fontes: DETER-B, BDQueimadas, FIRMS, PRODES
   Cron 06h BRT + cruzamento PostGIS ST_Within + e-mail ao gestor

C) Painel do Gestor (Inbox de notificações)
   Status: GERADA→ENVIADA→VISUALIZADA→EM_ANÁLISE→ENCAMINHADA→RESOLVIDA
   SLA automático + escalamento hierárquico

D) Gestão de Pesquisa (13 etapas)
   Submissão → triagem → análise → AAP (PDF+QR) → execução → relatórios
   Integração SISBIO/SISGEN. Bloqueio por inadimplência.

## Versionamento (OBRIGATÓRIO — vale para TODA sessão)
- `pwa/sw.js` é um único arquivo compartilhado pelos PWAs (Brigadas,
  Biomonitor, Frota, Água), mas cache e versão são ISOLADOS por app:
  cada página registra o SW com `scope` próprio (`/pages/brigada.html`,
  `/pages/biomonitor.html`, `/pages/frota-app.html`,
  `/pages/agua-app.html`), e o SW deriva `APP` do
  `self.registration.scope` para escolher o app shell e o nome do
  cache (`siguc-<app>-vN`). O objeto `VERSOES` no topo do arquivo
  guarda o contador de cada um.
  **Esse mesmo contador agora também dispara o build do APK
  automaticamente** — ver `.github/workflows/apk-auto-trigger.yml` e a
  regra de APK em "Regras de desenvolvimento" abaixo. Não é um sistema
  paralelo: é o MESMO incremento que esta seção já exige.
- A CADA implementação concluída, ANTES do commit/deploy, INCREMENTAR
  em `pwa/sw.js` SÓ o contador do app que a entrega tocou (vN → vN+1
  dentro de `VERSOES.brigadas`, `VERSOES.biomonitor` ou
  `VERSOES.frota`) — não mexer nos outros dois. Se a entrega tocar
  mais de um app (ex.: um JS compartilhado como `js/config.js` ou
  `brigada-captura.js`, usado por Brigadas E Biomonitor), incrementar
  todos os apps afetados.
- Isso invalida o cache do service worker daquele app e garante que os
  aparelhos (web/PWA e app de campo) recebam a versão nova. Sem isso,
  os usuários continuam vendo a versão antiga.
- Obrigatório sempre que a entrega tocar arquivos web (HTML/JS/CSS/PWA)
  daquele app específico. Entregas só de banco/migrations (sem
  arquivos web) dispensam o incremento — na dúvida, incremente.
- Se adicionar/remover arquivo do app shell de um app, atualizar
  também a lista correspondente em `SHELLS` (mesmo arquivo).
- Mencionar a nova versão no commit (ex.: "sw.js: biomonitor v1 → v2").
- Esta regra é permanente e deve ser seguida em todas as sessões, sem
  precisar ser solicitada novamente.

## Regra do sistema — fotos e vídeos da tela de entrada (migration 431, 27/12/2026)
Cadastro em Configurações › **Tela inicial**, como no DIMA; nunca imagem fixa no `index.html` (as antigas apontavam para uma pasta que não existe).
- Lista em `config_sistema.dados.tela_inicial`, lida sem login; **só `tela_inicial_salvar()` grava** (até 15 itens, endereço só do bucket público
  `tela-inicial` ou de `data/tela-inicial/`). Sem dado pessoal; o crédito do autor sai na tela.
- **A mesma peça desenha a entrada e a prévia**: `js/tela-inicial.js` + `css/tela-inicial.css`. Cadastro em `js/configuracoes-tela-inicial.js` (prefixo `tin`):
  nada sobe antes de "Publicar", e arquivo removido só é apagado depois de a lista nova estar gravada.
- Vídeo começa sem som (o navegador não deixa de outro jeito) e toca até o fim; o que tem som ganha o botão "Ligar o som". Nasce parado com "reduzir movimento", economia de dados ou rede de celular. O botão de parar é obrigatório.
- Vídeo com texto e legenda próprios: 1500 × 1200, nada importante acima de y 170, abaixo de y 900 nem a menos de 190 da lateral (logo, caixa de texto e corte do celular). Modelo em
  `scripts/filme-pesquisa/unidades/`.
- Tocar vídeo do Storage depende do `media-src` no `vercel.json`.
- **O iPhone só entrega imagem de vídeo depois de tocar** (`loadeddata` nunca vem antes): quem lê vídeo espera `loadedmetadata`. No cadastro, só o erro do navegador recusa o arquivo; sem capa, o vídeo entra
  com aviso.
- **`config_sistema.dados` é regravado inteiro**: quem grava parte de `_cfgDoBanco()` (Configurações), nunca da cópia lida ao abrir a tela.
- Logos do topo = `js/logo-justa.js`. Na entrada vão soltas sobre a imagem, em versão clara (`logoNoEscuro`: só bloco de uma cor e pouco contraste muda; o brasão nunca); logo sem fundo transparente volta para a placa
  branca. Nas páginas do pesquisador, sempre na placa branca.
- Guardas: `tests/tela-inicial.test.js` (19), `supabase/tests/config/10_tela_inicial.sql`.

## Regra do sistema — só a `main` publica na Vercel (26/12/2026)
O plano gratuito aceita 100 publicações por dia, e as prévias dos ramos `claude/*` gastavam quase tudo: em 26/12 a `main` ficou horas sem chegar ao
site. `git.deploymentEnabled` no `vercel.json` desliga a prévia de `claude/*`; ramo que ainda não juntou a `main` continua gastando.
- Depois de publicar na `main`, conferir o estado "Vercel" do commit: recusa por limite NÃO é repetida sozinha, e só a próxima publicação na `main`
  aceita leva o que faltou. O QA verde não diz que o site mudou.
- Juntar as mudanças antes de enviar para a `main`: cada envio é uma publicação.

## Regra do sistema — e-mails do Supabase Auth (26/12/2026)
O modelo do e-mail de nova senha é `supabase/templates/nova-senha.html` (o `<title>` é o assunto). Mudou na `main`, a rotina
`.github/workflows/auth-emails.yml` (`scripts/auth-emails.mjs`) grava no Supabase e confere: **não editar no painel, que a próxima gravação desfaz**.
- Só `js/portal-entrar.js` dispara e-mail do Auth. Modelo novo = arquivo + linha em `MODELOS`. O registro do GitHub é público: nunca imprimir a configuração.
- Sem remetente próprio (Resend com o domínio no DNS), o Supabase só entrega para a equipe do projeto: **pesquisador comum não recebe o link de nova senha**.

## Regra do sistema — action de workflow sempre pinada em SHA
Todo `uses:` de `.github/workflows/` aponta para um SHA de 40
caracteres, com a versão legível em comentário ao lado
(`uses: actions/checkout@11d5960a…  # v4.4.0`). Nunca `@v4`, `@v2`,
`@main`.
- **Motivo**: tag e branch são MÓVEIS — o dono da action repontar `v4`
  troca, em silêncio, o código que roda com os segredos do repositório
  (foi assim nos comprometimentos do `trivy-action` e do
  `kics-github-action`). O SHA é imutável.
- Achado ao investigar por que o job `sast` era vermelho em TODO PR:
  dos 37 achados do Semgrep, **34 eram exatamente isto** e 3 eram a
  `MainActivity` exportada (falso positivo, ver abaixo) — nenhum era
  código do sistema. O `sast` estava vermelho havia tanto tempo que
  virou paisagem, e um vermelho permanente não avisa mais nada.
- **Como pinar**: `git ls-remote https://github.com/<repo>
  refs/tags/<tag>^{}` devolve o commit real da tag (para tag anotada é
  o `^{}` que dá o commit, não o objeto da tag). Conferido contra o
  log do próprio CI, que imprime o SHA resolvido de `actions/checkout`.
  `supabase/setup-cli@v1` é BRANCH, não tag (`refs/heads/v1`).
- **Atualizar action** = trocar o SHA e o comentário na mesma linha. O
  comentário não é decoração: sem ele ninguém sabe qual versão está
  presa nem quando atualizar.
- Guarda: item 7 de `scripts/guardrails.sh` (roda no job `guardrails`,
  em segundos, e reprova o PR que reintroduzir tag móvel). ⚠️ A 1ª
  versão da guarda usava regex de negação ("não parece SHA") e **não
  pegava `@v4`** — achado rodando o contrafactual, não lendo. Agora
  extrai a referência depois do `@` e cobra 40 hexadecimais exatos.
  Sempre testar guarda nova reintroduzindo de propósito o que ela
  deveria pegar.
- **`nosemgrep` só vale na linha do match ou na IMEDIATAMENTE
  anterior.** Os 3 `AndroidManifest.xml` (agua/biomonitor/frota) têm a
  justificativa em comentário e a marca `<!-- nosemgrep: <rule-id> -->`
  colada no `<activity>` — a 1ª versão punha a marca no topo de um
  comentário de 8 linhas e não suprimia nada. Verificado com o Semgrep
  de verdade, com contrafactual (sem a marca: 1 achado; com ela: 0).
  A activity de LANÇAMENTO tem de ser exportada — desde o Android 12
  declarar `android:exported` é obrigatório para quem tem
  `intent-filter`, e sem isso o app não instala.
- Não dá para rodar `semgrep --config p/owasp-top-ten` nas sessões de
  desenvolvimento: `semgrep.dev` responde 403 na política de rede
  (mesma limitação já documentada para os domínios da ANA/IBGE). Regra
  local com o mesmo `id` serve para validar supressão; o ruleset
  completo só roda no CI.

## Regras de desenvolvimento
- FUNÇÃO NOVA: antes de pedir o "sim" do dono, chamar o agente `primeiros-cadastros` — ver "Regra do sistema — Primeiros cadastros".
- VERSIONAMENTO: a cada implementação concluída, subir a versão do cache
  do(s) app(s) afetado(s) em `pwa/sw.js` (vN → vN+1) — ver seção
  "Versionamento" acima.
- Manter design system — nunca alterar variáveis CSS sem alinhamento
- ESTADOS DE INTERFACE: controle interativo novo nasce com foco visível
  (`:focus-visible`, nunca `:focus`), alvo de ≥24×24px, `:disabled` com
  estilo, espera por `btnEspera()`/`skeleton*HTML()` e tabela dentro de
  `.table-wrap` — ver "Regra do sistema — estados de interface". Nunca
  `btn.textContent = 'Salvando...'` nem `<td>Carregando...</td>`.
- GRÁFICO NOVO: pôr `<title>` em cada ponto e envolver com
  `graficoTecladoEnvolver()` — ver "Regra do sistema — gráficos
  acessíveis por teclado". Nunca um `tabindex` por ponto.
- Novos JS em js/ seguindo padrão do projeto
- Novas páginas em pages/ com gerarLayout() obrigatório
- Novas tabelas sempre com RLS habilitado
- Migrations numeradas sequencialmente
- Funções SQL com SECURITY DEFINER quando acessam auth.*
- MIGRATIONS SEMPRE APLICADAS: toda migration criada (arquivo novo em
  supabase/migrations/) deve ser aplicada no banco de produção
  (projeto SIGUC-AC, id atqtybcsvepdabsvgaly) via mcp__Supabase__apply_migration
  na mesma entrega — nunca deixar só o arquivo no repositório sem
  rodar no banco. Depois de aplicar, checar mcp__Supabase__get_advisors
  (type security) por avisos novos introduzidos pela migration. Regra
  permanente, sem precisar ser pedida de novo.
- Commits em português, pequenos e descritivos
- NUNCA expor SERVICE_ROLE_KEY no frontend
- ÍCONES: nunca usar emoji em UI (botões, chips, navegação, marcadores
  de lista). Padrão único = SVG de traço 24×24, fill none, stroke
  currentColor, stroke-width 2, cantos arredondados (estilo Feather/
  Lucide), registrado em js/config.js (BICON_PATHS). Em HTML estático
  use data-icon="nome" (bIconsAplicar injeta); em JS use bico('nome').
  Ícone novo = adicionar um path no MESMO estilo em BICON_PATHS.
- APK Android — REGRA MUDOU (decisão do usuário, substitui a regra
  antiga de "só gerar quando pedido ou já houver acúmulo"): agora TODO
  app gera APK novo SOZINHO sempre que atualiza, sem precisar pedir.
  Mecanismo: `.github/workflows/apk-auto-trigger.yml` dispara em todo
  push a `main` que mexa em `pwa/sw.js`, compara o `VERSOES` de antes ×
  depois do commit, e roda `gh workflow run` no `<app>-apk.yml`
  correspondente a cada contador que subiu. Não olha lista de arquivo
  nenhuma — usa o PRÓPRIO contador que a regra "Versionamento" abaixo
  já obriga subir a cada entrega que toca o shell de um app. Efeito
  prático: **subir o contador de `VERSOES[app]` em `pwa/sw.js` (regra
  de sempre, inalterada) agora TAMBÉM é o gatilho do build do APK** —
  nenhum passo extra precisa ser lembrado além do que já era
  obrigatório. Isso vale para os 4 apps (brigadas/biomonitor/frota/
  agua), inclusive Água, que não tinha nenhum APK gerado até esta
  decisão — o primeiro build saiu desta mesma entrega.
  Continua tudo igual: mudança web/PWA vai à produção normalmente,
  service worker invalidado pelo contador de sempre — só que agora,
  além disso, o Android também recebe um Release novo sem intervenção.
  ⚠️ **A comparação é com o estado ANTES DO PUSH** (`github.event.before`,
  checkout com histórico inteiro), não com o commit anterior: em
  20/12/2026 a etapa 1 do Mapa das UCs foi à `main` em 2 commits, a
  subida dos contadores estava no 1º e o disparo (que olhava só HEAD~1)
  não gerou APK nenhum. Sem o "antes" (branch nova), cai no HEAD~1.
- DUPLICAÇÃO OBRIGATÓRIA — Frota tem o MESMO fluxo em duas superfícies
  (páginas web de mesa E o app unificado frota-app.html). Qualquer
  mudança FUNCIONAL num dos pares abaixo (alerta novo, validação nova,
  campo novo, RPC nova chamada na aprovação/solicitação etc.) tem que
  ser replicada no outro par na MESMA entrega — nunca só um lado.
  Antes de marcar a tarefa como concluída, checar explicitamente se o
  par existe e foi tocado:
  - Solicitar viagem: `js/frota-solicitar.js` ⇄ app (`js/frota-solicitante.js`,
    `pedAbrir`/`solicitar`)
  - Aprovar/recusar viagem: `js/frota-viagens-aprovar.js` e `fvgAcao` ⇄ app (`js/frota-gestor.js`,
    `abrirAprovar`/`confirmarAprovar`/`fgRecusar`)
  Esse padrão de "página de mesa" + "app unificado" cobrindo o mesmo
  fluxo tende a se repetir conforme o módulo Frota crescer — ao criar
  uma tela nova de mesa que já tenha equivalente no app (ou vice-versa),
  aplicar a mesma regra e documentar o par aqui.
  EXCEÇÃO por decisão de produto — Abastecimento: o par não é
  simétrico. REGISTRO do evento físico (litros/valor/fotos) só existe
  no app (`frota-app.html`, modo motorista, função
  `confirmarAbastecimento`) — motorista não tem acesso de mesa.
  VALIDAÇÃO/classificação por contrato só existe na mesa
  (`js/frota-abastecimentos.js`, função `fabAcao`) — não replicada no modo gestor do app na v1
  (decisão registrada ao criar o fluxo). Se "lançar abastecimento"
  for adicionado a uma tela de mesa, ou "validar" for adicionado ao
  app, replicar nos dois lados na mesma entrega, como nos pares acima.
  EXCEÇÃO por decisão de produto — Checklist de inspeção (DVIR,
  migrations 203/204): assimétrico pelo mesmo motivo do abastecimento.
  REGISTRO da inspeção só existe no app (`frota-app.html`, funções
  `etAbrir` / `etInspecao`, em `js/frota-motorista.js`, enviado junto do check-out e
  do check-in — nunca como chamada separada, ver cabeçalho da 204),
  porque quem confere o veículo é o motorista, em campo. CONFIGURAÇÃO
  do catálogo e leitura do histórico só existem na mesa
  (`frota-inspecoes.html`). Se "registrar inspeção" for para uma tela
  de mesa, ou o catálogo virar editável no app, aplicar a regra dos
  pares acima.

## Regra do sistema — cálculos de ovos/filhotes do Biomonitor (UM lugar só)
Mapa completo, com o histórico do bug encontrado e das 4 fontes de
dado, em `docs/biomonitor-calculos-ovos-filhotes.md` — LER antes de
mexer em qualquer cálculo de postura/eclosão/descarte/predação/
berçário. Resumo (migration 320, 24/08/2026):

Achado real: `vw_descartes_ovos` nunca expunha a coluna `causa`
(existe na tabela desde a 123) — `relatorios-biomonitor.html` já
consultava essa coluna, a query falhava (42703, coluna não existe) e a
seção "Descarte de ovos por causa" ficava sempre zerada, EM SILÊNCIO
(Supabase não lança exceção JS em erro de coluna; devolve
`data:null, error:{...}` e o código não checava `error`). Junto com
isso, cinco RPCs/views tinham fórmulas DIVERGENTES da mesma regra de
negócio (viáveis calculado 2x em SQL diferente; mortalidade de
berçário com 3 caminhos; "eclodidos" contando `em_bercario`/`soltado`
em alguns lugares e não em outros) e cálculos que só existiam na
Análise Científica (a tela mais recente e mais fácil de estender)
nunca chegavam ao relatório oficial nem ao PDF por ninho.

- **"Ovos viáveis/perdidos por causa"**: fórmula única em
  `vw_ninho_ovos` (migration 124) — `viaveis = postura − Σ
  descartes_ovos.qtd`. Toda RPC/view nova faz `JOIN vw_ninho_ovos`,
  nunca refaz a soma.
- **"Mortalidade em berçário"**: fórmula única em
  `vw_lotes_bercario_mortalidade` (migration 133) — individual se o
  lote tem filhotes rastreados, senão `ocorrencias_bercario` agregada,
  nunca abaixo do confirmado em `solturas_filhotes.mortalidade`. Toda
  RPC nova faz `JOIN vw_lotes_bercario_mortalidade`.
- **Checklist de superfícies** (ao adicionar cálculo novo, marcar
  quais foram tocadas): app de campo (`bio_dados_aba`), mesa/admin
  (`vw_praias_biomonitor`), relatório web (`bio_relatorio_completo`),
  PDF por ninho + ficha de campo + validação (`vw_ninhos_validacao`),
  Análise Científica (`bio_analise_detalhada`/`bio_analise_praias`),
  tela de Berçários. Um cálculo que nasce só na Análise Científica é o
  padrão de falha mais comum — ao adicionar algo lá, perguntar
  explicitamente se o relatório oficial e o PDF por ninho também
  precisam.
- **Nome de campo igual em toda RPC** (`taxa_eclosao_pct`,
  `total_ovos_viaveis` etc.) — nunca um sinônimo novo pro mesmo dado.
- **Coluna nova numa view existente entra SEMPRE ao final da lista** —
  `CREATE OR REPLACE VIEW` rejeita (erro 42P16) reordenar ou inserir
  no meio. Mesmo cuidado do `DROP FUNCTION` antes de mudar assinatura
  de RPC, documentado em vários pontos deste arquivo.
- **Testar a query do cliente contra o schema real** antes de assumir
  que uma coluna existe — foi assim que o bug acima foi encontrado, não
  lendo código.

**Perda do REGISTRO do ninho por causa + desfecho dos ovos (migrations
349/349b).** `descartes_ovos` tem `motivo` (grosso, único que o registro
do ninho preenche) e `causa` (fina, só a visita preenche). `vw_ninho_ovos`
separava as perdas só por `causa`: o descarte do registro entrava no total
e em nenhuma causa — o gráfico "Perdas de ovos por causa" do Painel dizia
"nenhuma perda" com 26 ovos descartados (12 predação, 3 humana, 11
natural), e o do detalhado jogava os 26 em "Natural". Agora causa efetiva
= `causa` ou, vazia, o `motivo` com equivalente (predação/humana); natural
sem causa vira `perda_natural` (coluna nova ao final). "Desfecho dos ovos"
(relatório e app) ganhou `ovos_em_incubacao`/`ovos_ninho_perdido` (viáveis
de ninho sem eclosão) e "Descartados" passou a somar `descartes_ovos`
(registro + visitas), não a coluna legada `ninhos_quelonios.ovos_descartados`.
- As RPCs grandes foram alteradas por troca pontual no corpo ATUAL de
  produção (`pg_temp.mig349_trocar`, aborta se o trecho não aparecer
  exatamente 1×) — nunca recopiando o corpo de uma migration antiga.
- ⚠️ `kpis` de `bio_relatorio_completo` já usa 98 dos 100 argumentos de
  `jsonb_build_object`: campo novo entra em `|| jsonb_build_object(...)`.
- ⚠️ `CREATE OR REPLACE VIEW` sem `WITH (security_invoker = true)` ZERA a
  opção da view (achado pelo advisor, corrigido na 349b) — repetir o WITH.
- Número e percentual NA rosca/pizza + total no centro:
  `js/chart-rosca-rotulos.js` (fonte única, aplicado em `mkChart` de
  `pages/relatorios-biomonitor.html` a toda rosca/pizza; vai para o PDF
  do Painel porque é desenhado no canvas). Fatia < 4% sem texto, sempre
  com número e % na legenda. Cores de desfecho dos ninhos e de perdas por
  causa em `DESFECHO_NINHO`/`PERDA_CAUSA`, compartilhadas por Painel e
  detalhado. Guarda: `tests/chart-rosca-rotulos.test.js`. `pwa/sw.js`:
  biomonitor 64 → 65 (barras do app com número · %).

## Biomonitor — histórico de validação do ninho + IP real no login (migration 353)
Achado ao investigar 25 ninhos da Praia da Curva Grande "em correção"
(24/09/2026, motivo "CORRIGIR CODIGO DO NINHO") que a equipe não se
lembrava de ter pedido: só sobrevivia o último `validado_por`, então
não havia como provar quem fez o quê.
- `ninhos_validacao_historico`: uma linha por mudança de
  `status_validacao` ou de `numero_ninho` (de → para, motivo, quem,
  perfil). Gravada SÓ pelo trigger `trg_ninhos_historico_validacao`
  (SECURITY DEFINER, sem policy de escrita); leitura por
  `pode_ver('biomonitor')`. Antes de 02/10/2026 só existe o último
  estado conhecido (`status_de` NULL). Botão "Histórico" nos cards e na
  tabela de `biomonitor-validacao.html`.
- `registrar_tentativa_acesso` grava o IP visto pelo SERVIDOR
  (`request.headers`: cf-connecting-ip → x-forwarded-for → x-real-ip).
  O `obterIP()` do cliente chama api.ipify.org, que o CSP bloqueia —
  por isso `auditoria_acessos.ip_address` era nulo em 100% das linhas.
- `bioGerarNumeroNinho` lê a sigla da praia do SERVIDOR quando há rede
  (e atualiza o cache): a cópia local desatualizada gerou 18 ninhos
  "PR-…" em vez de "PRCG-…".
- O par atual (número/praia) acompanhar a correção é a migration 352
  (`trg_ninhos_sincronizar_atual`). ⚠️ `trg_ninhos_seguir_origem` ficou
  no banco NEUTRALIZADO (`RETURN NEW`) e DESLIGADO (`DISABLE TRIGGER`),
  criado à mão nesta investigação; o DROP está no fim da 353 e não
  rodou porque o MCP do Supabase pede confirmação para DROP e expirava
  — rodar à mão no SQL Editor quando possível (sem efeito até lá).
- `pwa/sw.js`: biomonitor 65 → 66.
- **Migration 354** (não existe placa física — o número do sistema É a
  identidade): os 18 `PR-TR-2026-001…018` viraram `PRCG-TR-2026-007…024`
  na mesma ordem, e os 25 da praia voltaram para `pendente` (histórico
  anotado como correção administrativa). `PRCG-C-2026-007` (pitiú) não
  mudou: o catálogo hoje dá sigla `IA` ao pitiú e o código do app tinha
  `C`; outros 4 pitiús de outras praias também usam `C`, então trocar só
  este criaria inconsistência — pendência de decisão, não de código.
- `bioSyncPullNinhos` passa a trazer `numero_ninho`/`praia_id` corrigidos
  no servidor (antes só o par atual): sem isso o aparelho ficava com o
  número antigo e o card lia a divergência como "Transferido de …".
  Não sobrescreve edição local ainda não enviada. `pwa/sw.js`:
  biomonitor 66 → 67.

## Regra do sistema — envio interrompido nos apps de campo (28/12/2026)
App fechado no meio de um envio deixa o registro em `enviando`. **Todo app com fila precisa recuperá-lo na sincronização seguinte e contá-lo no
número da Fila.** Biomonitor: `bioSyncRecuperarInterrompidos`; Brigadas: `bSyncRecuperar`; Frota e Água já tinham.
- **Perguntar ao servidor (pelo `uuid_cliente`) antes de reenviar**: o que já chegou pode ter sido validado ou corrigido, e o reenvio gravaria a cópia
  velha por cima. No Biomonitor, `envio_em` = o `sincronizado_em` enviado, e é por ele que se sabe se foi aquele envio que chegou.
- Erro na pergunta não é "não chegou": o registro fica como está. Tipo novo de registro no Biomonitor entra em `BIO_SYNC_TABELAS`.
- A baixa de dados nunca passa por cima de lote ou filhote ainda não enviado (`bioOfflineNaoEnviados`).
- Guarda: `tests/envio-interrompido.test.js` (12; reprova o código antigo e o reenvio sem pergunta).

## Regra do sistema — ninhos abertos no app Biomonitor (offline e sem travar, migrations 357/357b)
Achado em 07/10/2026, às vésperas das eclosões: a aba "Ninhos Abertos"
ficava vazia para os monitores. Quatro causas independentes:
- **RLS (357)**: a 263 trocou o SELECT de grupos/programas/temporadas/
  equipamentos para `pode_ver('biomonitor')` — monitor de campo não tem
  linha em `usuarios`, então perdeu a leitura. `vw_ninhos_validacao.grupo_id`
  vinha do JOIN em grupos e virava NULL: 568 ninhos visíveis na tabela,
  0 na view. Corrigido com policy ADICIONAL só do próprio grupo
  (`bio_meu_grupo_ids()`, SECURITY DEFINER, monitor ativo) — nunca o
  `USING(true)` antigo — e a view passou a usar `n.grupo_id` (357b).
  **Policy nova de tabela de configuração do Biomonitor precisa considerar
  o monitor de campo, que não passa por `pode_ver`.** Testado como monitor
  (568), super_admin (568) e autenticado sem vínculo (0).
- **Limpeza de 7 dias** (`bioOfflineLimparConfirmados`) apagava ninhos,
  lotes e filhotes — e o pull os gravava com a data do sync ORIGINAL, então
  saíam na mesma sincronização. Agora esses três só saem se forem de OUTRA
  temporada (`BIO_LIMPEZA_BASE_TRABALHO`); eventos enviados seguem limpos.
- **Pull** (`bioSyncPullNinhos`) trazia 200 ninhos com poucos campos. Agora
  pagina TODOS da temporada pela view, com `BIO_NINHO_COLUNAS` (a mesma
  lista da aba Abertos), e grava via `bioSyncMesclarNinhosServidor`: ninho
  com envio pendente nunca é sobrescrito, só recebe validação/localização.
- **"Carregando do servidor…" eterno**: `navigator.onLine` fica true sem
  internet de verdade (dados desligados com Wi-Fi, sinal fraco). A aba abre
  PRIMEIRO pelo aparelho e só depois tenta o servidor com prazo
  (`bioComTimeout`, 8 s lista / 20 s sync e histórico); abrir a aba com
  sinal já guarda os ninhos no aparelho. Número de sequência descarta a
  resposta de filtro antigo. O cliente do app também tem prazo global de
  45 s em toda chamada REST (`global.fetch` em `pages/biomonitor.html`;
  Storage e Auth fora). **Consulta nova da qual uma tela do app dependa
  passa por `bioComTimeout`.**
- Guarda: `tests/biomonitor-abertos-offline.test.js` (5, reprovam o código
  antigo). `pwa/sw.js`: biomonitor 69 → 70.
- **Sincronizar ao abrir e ao voltar + aviso de preparo para campo**
  (pedido do usuário). Abrir o app com internet já rodava `bioSyncTudo`
  (envio + download de ninhos/lotes/filhotes/solturas/ocorrências); faltava
  voltar do SEGUNDO PLANO (o monitor deixa o app aberto) — agora
  `visibilitychange` sincroniza se a última passou de 5 min. O listener de
  reconexão mandava `monitorId: null` (fixado no boot); agora usa o
  monitor logado. `bioAvisoPreparoCampo` (popup `#bio-campo-overlay`) diz,
  a cada abertura, de quando são os dados do aparelho e lembra de abrir
  com internet antes de área sem sinal: online mostra "atualizando…" e
  troca pelo resultado do sync DESTA abertura (`bioSyncTudoAguardando` —
  `bioSyncTudo` sai na hora se outro já roda, e isso não pode ser lido
  como "terminou"); aparece a CADA abertura — do zero ou de volta do
  segundo plano depois de 5 min (`_bioOcultoEm`, listener de
  `visibilitychange` em `js/biomonitor-sync.js`; nunca sobre tela de
  login/PIN). ⚠️ A 1ª versão mostrava o sucesso 1×/dia e só na abertura do
  zero — no celular "abrir o app" quase sempre é voltar do segundo plano,
  e o usuário relatou "o popup parou de funcionar" (biomonitor 72 → 73).
  Dados com mais de 24 h = alerta de desatualizado. Nunca bloqueia;
  não aparece em modo treinamento. Guarda:
  `tests/biomonitor-aviso-campo.test.js` (6); os testes de guia marcam
  `BioApp._avisoCampoFeito` para o popup não interceptar o tour.
  `pwa/sw.js`: biomonitor 70 → 71.
- **Histórico do ninho offline** (relato do usuário, 08/10/2026: offline o
  card só mostrava a "Localização" — nenhuma transferência — e a visita
  feita offline não aparecia). Transferências/visitas/berçário/solturas
  vinham do servidor NA HORA e nunca ficavam no aparelho. Agora ficam no
  próprio registro do ninho (`eventos_cache` + `eventos_cache_em`, sem
  store nova nem bump de schema), gravados por `bioOfflineGravarEventosCache`
  no sync (`bioSyncPullNinhos`, lotes de 150 ids) e a cada consulta online
  da aba. Offline o card junta o cache + o que foi feito NESTE aparelho
  depois dele (visitas e transferências pendentes ou enviadas após
  `eventos_cache_em` — nunca duplicando a já enviada). ⚠️ Consulta de
  histórico com erro NÃO pode virar "sem histórico" (apagaria o cache):
  `bioBuscarEventosServidor` marca o mapa com `_falhou` (não enumerável —
  validação e PDF por ninho seguem iguais) e quem guarda descarta.
  Salvar visita voltava para a lista ANTIGA — agora recarrega
  (`bioCarregarAbertos`). Guarda: +3 em
  `tests/biomonitor-abertos-offline.test.js` (8; os 3 reprovam o código
  antigo). `pwa/sw.js`: biomonitor 71 → 72.

## Regra do sistema — posição ESTIMADA do ninho (Biomonitor, migrations 358/358b/358c)
Os 568 ninhos da temporada 2026 foram achados em campo SEM o app, anotados
em planilha e lançados depois: 471 sem coordenada e 97 com o GPS do celular
na hora da DIGITAÇÃO (~105 km da praia, nenhum dentro do polígono). Por
decisão do usuário, cada ninho recebeu uma posição SORTEADA dentro do
polígono da praia de ENCONTRO (`praia_id`, nunca `praia_atual_id`).
- `bio_distribuir_ninhos_poligono(p_praia_id)` (sem GRANT, só SQL Editor):
  semente fixa por praia, recuo de 1 m da borda, `ST_Within` conferido
  ponto a ponto, espaçamento mínimo (0,6·√(área/n), 0,5–3 m) — nunca
  sobreposto, nunca fora. Idempotente: só pega ninho sem ponto ou com ponto
  fora do polígono. Resultado em 09/10/2026: 502 posicionados, 502/502
  dentro, menor distância 1,50 m. **66 ninhos de 6 praias sem polígono**
  (Acreana, Teteo, dos 4, Merenda, Basá, Piquete) seguem sem posição —
  desenhar o polígono e rodar a função de novo.
- `localizacao_estimada` = true marca o ponto como SIMULADO. A coordenada
  antiga fica em `localizacao_anterior`; `bio_desfazer_posicao_estimada()`
  devolve. Mapa do relatório: marcador VAZADO; validação e PDF dizem
  "estimada". **Ponto estimado nunca entra em análise espacial.**
- Trigger `trg_ninhos_protege_posicao_estimada`: a fila offline reenvia
  `localizacao` no upsert — o GPS do escritório voltaria por cima. Só
  substitui a estimativa um ponto DENTRO da praia de encontro (GPS de campo
  real) ou a correção da mesa (`biomonitor_corrigir_localizacao_ninho`,
  GUC `bio.loc_manual`); nos dois casos a marca sai.
- `bio_mapa_ninhos` passou a plotar a posição de ENCONTRO; o ponto de
  acesso da praia de destino (decisão da 333) só vale para ninho sem
  posição nenhuma. As linhas de transferência seguem origem→destino.
- ⚠️ `apply_migration` do MCP expira com `DROP TRIGGER IF EXISTS` (pede
  confirmação): usar `CREATE OR REPLACE TRIGGER` (PG14+).
- `pwa/sw.js`: biomonitor 73 → 74 (`js/biomonitor-relatorio-ninho.js`).

## Regra do sistema — tela cheia do mapa do relatório do Biomonitor
`pages/relatorios-biomonitor.html`, aba Mapa: botão de tela cheia no
controle do Leaflet (abaixo do zoom, `#mapa-fs-btn`, `mapaAlternarTelaCheia`).
Entram o mapa, o painel de praias/camadas e os filtros (`.mapa-outer`).
- **O `.mapa-outer` é MOVIDO para o `<body>`** enquanto está em tela
  cheia (um comentário marca o lugar e ele volta ao sair). O `.fade-in`
  da página usa `animation-fill-mode: both` e deixa `transform` no
  ancestral, que prende o `position:fixed` à caixa da página — medido:
  sem mover, o mapa abria a 268 px da esquerda. Mesma armadilha da barra
  do app Frota.
- **Fullscreen nativo é pedido no `<html>`, nunca no mapa** (regra do
  Mapa das UCs): o painel do ninho (`#mapa-slide-panel`, z 2100) e a
  barra de comparação (z 2000) vivem no `<body>` e continuam por cima. A
  tela cheia usa z 1500. É opcional: quem dá o visual é a classe
  `.tela-cheia`, então funciona também no iPad.
- Esc fecha o painel do ninho primeiro e depois a tela cheia; com o
  fullscreen nativo o navegador consome o Esc e o `fullscreenchange`
  sai junto. Re-aplicar filtros sai da tela cheia antes de re-renderizar.
- Guarda: `tests/biomonitor-mapa-telacheia.test.js` (4), contrafactual
  conferido. Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — Relatório Científico da Temporada (Biomonitor, migration 359)
`pages/analise-cientifica-biomonitor.html` + `js/biomonitor-analise.js`
(montagem) + `js/biomonitor-analise-ciencia.js` (funções puras: IC,
fase, postura, funil, calendário, achados — testáveis fora do DOM).
Revisão de 10/2026 conferida contra a temporada 2026/2027 em produção.
- **Perdas por causa vêm de `vw_ninho_ovos`** em `bio_analise_detalhada`
  — a seção dizia 0 predados com 26 ovos perdidos no registro (mesmo
  defeito da 349). Ganhou `ovos_natural`.
- **Eclosão no padrão da literatura (Miller 1999)**, chaves NOVAS em
  `bio_analise_detalhada.eclosao`: `ovos_incubados` (por ninho aberto,
  MAIOR(viáveis, vivos+mortos+não nascidos)), `taxa_sucesso_eclosao_pct`
  ((vivos+mortos) ÷ incubados), `taxa_emergencia_pct` (vivos ÷
  incubados), `taxa_ovos_nao_eclodidos_pct`,
  `taxa_mortalidade_filhote_ninho_pct`. As antigas `taxa_eclosao_pct` e
  `taxa_mortalidade_embrionaria_pct` NÃO mudaram de valor (outras telas
  as leem); no relatório aparecem como "vivos ÷ ovos abertos". Levar as
  novas ao relatório oficial/PDF por ninho/app fica para entrega própria
  (checklist de superfícies da regra de cálculos de ovos).
- **`bio_analise_complementar`** (nova, mesma guarda das irmãs): datas
  reais dos eventos, funil, praias de PROTEÇÃO (destino da
  transferência, m² por ninho), postura por espécie, tempo até a
  transferência, calendário de eclosão previsto, completude.
- **Fase pelos eventos, nunca por terços da janela**: a temporada vai de
  27/03 a 27/02 e todos os ninhos caíam no "meio". `accFaseBiologica`:
  postura até 7 dias após o último encontro → incubação → eclosão (1ª
  abertura ou previsão já iniciada) → soltura.
- **Praia de proteção não é praia de desova**: sai da densidade e da
  contagem da rede (`acPraiasDesova`).
- Visual (skill ui-ux-pro-max): 5 partes (A–E) com índice lateral ≥1280px,
  "Principais achados" por regras, selos Observado/Referência/Estimado,
  KPI em DM Sans tabular, gráficos novos em SVG com `<title>` +
  `graficoTecladoEnvolver`, nenhum gráfico com dois eixos Y, paleta de
  espécie validada no `validate_palette.js` (iaçá deixou o azul-claro
  que reprovava em contraste).
- Achado de dado: 14 transferências com data anterior ao encontro do
  ninho — o relatório aponta e recomenda corrigir na Validação.
- Completude separa **"Posição no mapa (dentro da praia)"** (campo +
  estimada, 502/568 — as estimadas estão todas dentro do polígono da
  praia de encontro) de **"Posição por GPS de campo"** (0/568, a única
  que entra em análise espacial). Mostrar só a 2ª fazia parecer que a
  correção das posições (358) não tinha valido.
- Guarda: `tests/biomonitor-relatorio-cientifico.test.js` (11),
  contrafactual conferido (fonte monoespaçada e praia de proteção na
  rede reprovam). Sem mudança em `pwa/sw.js` (tela de mesa).

## Regra do sistema — nome de espécie do Biomonitor vem do catálogo
A SEMA renomeou o pitiú para **Iaçá** em Administrar › Espécies
(`especies_quelonio_catalogo`, 21/09/2026) e metade do sistema seguiu
mostrando "Pitiú": 9 listas fixas de nome, uma por tela. O código interno
continua `pitiU` (enum `especie_quelonio`, histórico) — a espécie é o
Iaçá, *Podocnemis sextuberculata* (confirmado pela SEMA em 03/10/2026).
- **Fonte única: `js/biomonitor-especies.js`** (mesma lição de
  `js/frota-consumo.js`). Página registra seu mapa com
  `bioEspNomes({...})` — o próprio objeto é atualizado quando o catálogo
  chega, então quem já guardou a referência lê o nome certo — e chama
  `await bioEspCarregar(db)` logo depois do `carregarUsuario()`. Nome
  avulso: `bioEspecieNome(cod)`/`bioEspecieSigla(cod)`. **Nunca uma lista
  de nomes nova numa página**; o mapa da página é só reserva.
- Lê o catálogo INTEIRO, inclusive desativadas (ninho antigo nunca sai
  com o código cru); cache em `localStorage['siguc_bio_especies_catalogo']`
  aplicado já no carregamento do arquivo (nome certo na 1ª pintura e
  offline). Administrar › Espécies chama `bioEspDefinir` ao recarregar a
  lista. ⚠️ O app já tinha um `const bioEspNome` global em
  `js/biomonitor-quelonios.js` — por isso as funções do arquivo novo se
  chamam `bioEspecieNome`/`bioEspecieSigla` (duas declarações iguais
  quebram o parse da página inteira).
- App: `bioCarregarEspecies` busca todas, entrega ao helper e deixa só as
  ATIVAS nos chips; `bioEspObj(cod)` substituiu as 19 buscas
  `BIO_ESPECIES.find(...)`, caindo no catálogo completo para espécie
  desativada. Reserva embutida = Iaçá/IA.
- Fundamentação (`js/biomonitor-fundamentacao.js`): `pitiU` passou a ter
  os parâmetros de *P. sextuberculata* (antes era *P. erythrocephala*, a
  irapuca — ninhos de Iaçá eram comparados com outra espécie).
  `cabecudo` (desativado) = *Peltocephalus dumerilianus* (catálogo
  corrigido pela SEMA em 03/10/2026). Na fundamentação ele ficou SEM
  parâmetros de referência (nulos → "—" na tela, pivotal genérica
  aproximada na TSD) — preencher com fonte antes de reativar; nunca
  herdar os do Iaçá de novo.
- Guarda: `tests/biomonitor-especies.test.js` (5), inclusive varredura que
  reprova "Pitiú" fixo em `pages/` e `js/`.
- `pwa/sw.js`: biomonitor 67 → 68 (`js/biomonitor-especies.js` no shell;
  as 3 listas de `app-biomonitor/scripts/build-www.mjs` atualizadas);
  68 → 69 (cabeçudo = *P. dumerilianus* nas reservas e na fundamentação).

## Regra do sistema — fechamento da temporada do Biomonitor (migrations 398–398d, 25/12/2026)
Temporada 2026/2027: 409 dos 568 ninhos ficaram sem eclosão lançada e só existe o total informado pela equipe (~6.500 filhotes
soltos em 17/12; 50 ninhos comidos por cachorro na Praia Berçário 01 JE; o resto gorou). Decisão do dono: o total entra
AGREGADO por praia berçário e marcado como estimado. **Nunca criar eclosão ou soltura inventada por ninho.**
- `bio_fechamentos_temporada` guarda só o INFORMADO; a parte estimada é derivada em `bio_fechamento_temporada()` (informado −
  contado). Registro real que chegar depois reduz a estimativa sozinho e o total não muda. Sem tela de cadastro: outra
  temporada = nova migration de dados, no molde da 398c.
- Ninho sem registro individual = status **`encerrado`** (+ `fechamento_id`): fora de "em incubação", dos alertas de atraso e da
  lista padrão do app (filtro "Encerrado"; o botão Eclosão continua lá). Tela com lista de status de ninho inclui `encerrado`.
- **O número em destaque é o da temporada** (migration 443, 28/12/2026): `bio_taxas_temporada()` = filhotes ÷ ovos postos, em todos os ninhos (2026: 52,2%), desenhado por
  `bioTaxasHTML`/`bioTaxasResumo`. A taxa dos ninhos conferidos (66,9%) é outra coisa e sempre diz de quantos ninhos é: mostrá-la sozinha fez parecer 70% de sucesso.
- **`taxa_eclosao_pct` tem uma fórmula só**, em `vw_ninho_eclosao` (vivos ÷ incubados). Ninhos com filhote é estimativa e aparece sempre com a faixa. Contas e limites em
  `docs/biomonitor-calculos-ovos-filhotes.md`.
- Quando o filtro corta os encerrados, a taxa da temporada vem nula com o `motivo`: a tela diz por quê, nunca calcula por fora.
- Sucesso de nidificação, predação e eficiência dos conferidos **excluem** os encerrados do denominador; taxa de transferência olha
  `praia_atual_id <> praia_id`, não o status. Total do fechamento não aparece com filtro de UC, localização ou espécie.
- **Cartões e roscas somam a parcela estimada** (Visão Geral, Painel, PDF do Painel e aba Dados do app), por `bioFechamentoParcela`; o cartão
  diz "contados + estimados". As tabelas por praia, espécie e monitor seguem só com o contado.
- **Lote cancelado não volta pelo celular** (migration 442): o envio é aceito e não muda nada, e a soltura dele chega anulada. Reativar um lote é só por migration.
- Quadro único `js/biomonitor-fechamento.js` (`bioFechamentoHTML`): relatório, Relatório Científico e aba Dados do app.
- Estado anterior dos registros alterados em `bio_fechamento_398_backup` (sem acesso pelo cliente). Lote repetido de berçário
  = `cancelado` E sem ninho/berçário/grupo/temporada, porque as RPCs não filtram `cancelado`.
- **Corrigir o nascimento na mesa = `biomonitor_corrigir_nascimento()`** (migration 444, botão na Validação de Ninhos, só quem edita o módulo). Mudar os vivos muda junto o lote do berçário e a
  soltura: nos três o número é o mesmo, e é isso que mantém contados + estimados = 6.500. Os números antigos vão para `ninhos_validacao_historico.mudancas`.
  - Depois da correção (`eclosoes_ninho.corrigido_em`), o envio atrasado de um celular não traz o número velho de volta (gatilhos `trg_*_z_*nascimento_corrigido` e `trg_eclosao_z_corrigida`).
  - "Contagem não fecha" = coluna `a_conferir` de `vw_ninho_eclosao`, nunca conta própria na tela. Conferido e mantido (`diferenca_aceita`) sai da lista.
- Guardas: `tests/biomonitor-fechamento.test.js`, `tests/validacoes-mesa.test.js`, `supabase/tests/biomonitor/30_taxas_temporada.sql` e `40_corrigir_nascimento.sql`.

## Regra do sistema — impressão dos relatórios do Biomonitor (28/12/2026)
Relatórios, Relatório Científico e Comparativo usam a mesma folha: `css/biomonitor-impressao.css` (A4 em pé) e `js/biomonitor-impressao.js`. Nunca `@media print` na folha da tela.
- **O gráfico é uma imagem do tamanho da tela.** Ao imprimir, a folha vale por um instante também na tela, com a página em 182 mm, e cada gráfico é redesenhado nessa largura; depois tudo volta.
- O que cortava: caixa com rolagem (é fatiada entre páginas), coluna `1fr` com gráfico dentro (não encolhe: usar `minmax(0, 1fr)`) e o recuo animado do menu (a medida saía 240 px menor).
- O que a página precisa fazer antes da medida vai em `bioImpressaoAntes(fn)`: a ordem dos `beforeprint` na `window` é a de registro, mesmo com captura.
- Timbre = `bioImpressaoTimbreHTML`. Na aba Mapa, Imprimir abre a folha do mapa.
- Guarda: `tests/fixtures/impressao.js` mede a página no instante da impressão (largura, rolagem, gráfico, legenda, bloco maior que a folha), usada por
  `tests/biomonitor-impressao.test.js` e `tests/biomonitor-relatorio-cientifico.test.js`. Usar sempre com `tests/fixtures/biomonitor-relatorio.js` (nomes compridos e todos os gráficos).

## Regra do sistema — fotos nos relatórios do Biomonitor (migrations 445 a 446b, 28/12/2026)
Painel, Detalhado, Relatório Científico, PDF do Painel, ficha do ninho e a aba Fotos do ninho no mapa leem a mesma `bio_fotos_temporada()` (mesmos filtros das taxas; `p_ninho_ids` para
ficha e mapa) por `js/biomonitor-fotos.js` (prefixo `bfo`). Nenhuma tela lê `foto_urls` para relatório nem monta figura própria.
- **Foto repetida sai uma vez**, com "A mesma foto está em N registros": a soltura em lote guarda a mesma imagem em cada registro. Quem diz que é a mesma é o `eTag` do arquivo. Arquivo que não existe fica de fora.
- Foto sempre inteira, na proporção dela, nunca cortada: a data e o lugar estão escritos na imagem.
- **"Tirar"** vale para os relatórios do Biomonitor naquele computador (`siguc_bio_fotos_fora`) e não apaga nada: pode haver rosto na foto.
- Botão de imprimir em tela com foto chama `bioFotosProntas()` antes de `window.print()`. Tela que gera PDF com foto ou logo carrega `js/fotos-privadas.js`: sem ele, as duas somem sem erro.
- **Foto que não é de um ninho** (câmera da equipe, dia da soltura) é da TEMPORADA: tabela `bio_fotos_mesa`, posta, corrigida e excluída em Relatórios por `js/biomonitor-fotos-mesa.js`
  (prefixo `bfm`), só por quem edita o módulo. Sai sempre, fora do limite por etapa; não sai em ficha de ninho nem com filtro de UC, praia ou localização.
  - Data desconhecida fica vazia ("Data não informada"), nunca suposta. Legenda sem nome de quem aparece. **Imagem criada por IA não entra**: conferir o arquivo antes de pôr foto em lote.
  - Foto real nunca entra no repositório, nem em teste.
- Guardas: `tests/biomonitor-fotos.test.js`, `supabase/tests/biomonitor/50_fotos_relatorio.sql` e `60_fotos_da_mesa.sql`.

## Biomonitor — Anomalias congênitas em filhotes (migration 321)
Registro de eclosão ganhou contador `filhotes_anomalia` (SUBCONJUNTO
de `filhotes_vivos`, CHECK `<=`, nunca um 4º balde somado ao total —
filhote deformado ainda é filhote vivo, segue o fluxo normal) + tipo
por catálogo fechado (`anomalia_filhote_tipo`: casco/membro/corpo/
albinismo/outro), múltipla escolha por eclosão. No berçário,
`filhotes_bercario.anomalia` é flag INDEPENDENTE de `doente`
(migration 144) — anomalia é congênita (conhecida desde a eclosão,
toggle direto sem ocorrência), doente é adoecimento durante o
cuidado (passa por ocorrência, captura causa/data).
- Propagado às mesmas 5 superfícies da regra acima, na mesma entrega:
  app (`bio_dados_aba`, KPI + contador/chips no form de eclosão +
  toggle na tela do indivíduo), mesa/admin (`vw_praias_biomonitor`,
  popup do mapa), relatório web (`bio_relatorio_completo`, KPI + taxa
  + quebra por tipo), PDF por ninho + validação (`vw_ninhos_
  validacao`, coluna "Anomalia" na tabela de filhotes individuais),
  Análise Científica (`bio_analise_detalhada`).
- **Achado ao aplicar**: `vw_praias_biomonitor` em produção tinha
  DRIFT — colunas `grupo_id`/`grupo_nome`/`area_m2` existiam no banco
  sem nenhuma migration commitada, e a correção de fan-out + eclodidos
  (inclui `em_bercario`/`soltado`) da migration 146 nunca chegou a
  essa view em produção (sobrescrita por esse drift, que partiu de uma
  versão anterior). Corrigido junto, reconstruindo a view do
  `pg_get_viewdef()` real de produção — nunca do arquivo de migration
  local, que pode estar desatualizado. Lição: antes de `CREATE OR
  REPLACE VIEW` numa view antiga, conferir `information_schema.columns`
  contra produção, não só o histórico de migrations do repositório.
- `pwa/sw.js`: biomonitor v34 → v35.

## Biomonitor — medidas do casco na biometria do filhote (migration 366)
Biometria individual (`biometrias_individuais`) tem 5 medidas:
comprimento da carapaça (`comprimento_cm` — a coluna manteve o nome, só o
rótulo mudou), largura da carapaça, comprimento do plastrão, **largura do
plastrão** (`largura_plastrao_cm`, nova) e peso.
- **Largura do plastrão é medida própria, nunca copiada da carapaça**
  (decisão do usuário, 21/10/2026). O plastrão é a placa ventral, sempre
  mais estreita que a carapaça (que inclui os marginais); espelhar faria a
  razão plastrão/carapaça dar 1 por construção. Protocolo: MAIOR largura do
  plastrão — texto no verbete `largura-plastrao` (`js/biomonitor-guias.js`).
- "Comprimento" virou "Comprimento da carapaça" em todo lugar: formulário
  individual, biometria por amostragem (`comprimento_medio_cm`), histórico,
  PDF por ninho, mesa de berçários, gráficos de crescimento do app, do
  relatório e da Análise Científica.
- `vw_filhotes_bercario` ganhou `ultimo_largura_plastrao_cm` ao final.
- **Figura "onde medir" na Ajuda**: `js/biomonitor-biometria-figura.js`
  (`bioBiometriaFiguraHTML(destaque)`, SVG desenhado no código — abre
  offline). Carapaça = medidas por CIMA (A comprimento, B largura);
  plastrão = medidas da BARRIGA (C comprimento, D largura). Cada uma das
  4 medidas do formulário tem um "?" (verbetes `comprimento-carapaca`,
  `largura-carapaca`, `comprimento-plastrao`, `largura-plastrao`) que abre
  a mesma figura com só a sua medida acesa; D leva junto a largura da
  carapaça tracejada. Todas as linhas de medida em VERMELHO (#DC2626,
  pedido do usuário) — carapaça × plastrão se distinguem pela vista e letra. O guia "Berçário" ganhou o passo "Biometria: onde
  medir" com as quatro. O motor (`js/guia-app.js`) passou a aceitar
  `figura` (função declarada no código) em passo e verbete — genérico,
  serve a qualquer app; sem o módulo carregado, o verbete abre só com
  texto.
- Guarda: `tests/biomonitor-biometria-medidas.test.js` (9 — consistência de
  fonte: cada medida atravessa formulário → envio → download → PDF; e a
  figura acendendo a medida certa em cada "?").
- `pwa/sw.js`: biomonitor 74 → 75 (medida) → 76 (figura, arquivo novo no
  shell e nas 3 listas de `app-biomonitor/scripts/build-www.mjs`) → 77
  (linhas em vermelho); agua
  43 → 44 (`js/guia-app.js`/`css/guia-app.css` estão no shell da Água).

## Biomonitor — Equipamentos em cautela (migrations 226/227/228)
Cadastro do bem é SEMPRE na mesa (`biomonitor-equipamentos.html`,
perfil tecnico/gestor/super_admin): descrição, plaqueta física
(texto livre, opcional) + código interno gerado por trigger
(`BIOEQ-AAAA-NNNN`, molde da 175 do Frota), foto (bucket já privado
`biomonitor-fotos`, migration 210 — sem bucket novo). A cautela —
um ou mais equipamentos entregues de uma vez — é assinada pelo
monitor no app (`pages/biomonitor.html` → Configurações → Meus
equipamentos → `js/biomonitor-equipamentos.js`), reaproveitando o
padrão de documento versionado do LGPD: `lgpd_documentos` ganhou o
tipo `termo_equipamento` (enum novo, migration 226 — commitada
separada da 227 por causa da regra de ADD VALUE do projeto) e a
assinatura em si é um `lgpd_aceites` (ancorado em `auth.users`,
mesma âncora comum a todos os perfis). Tabelas próprias
`biomonitor_cautelas`/`biomonitor_cautela_itens` guardam qual
monitor está com qual equipamento, com devolução por item (permite
devolução parcial de uma cautela com vários itens). RPC
`biomonitor_registrar_cautela` (chamada pelo app, idempotente por
`uuid_cliente`, fila offline no IndexedDB — store `cautelas`,
sincronizada por `bioSyncCautelas`) e RPC
`biomonitor_devolver_equipamentos` (só mesa — decisão de produto:
devolução nunca é feita pelo monitor no app, só a gestão confirma o
recebimento físico do bem). Relatório de patrimônio (quem está com
o quê, histórico) é a própria `biomonitor-equipamentos.html`, view
`vw_biomonitor_cautelas_detalhe`. `pwa/sw.js`: biomonitor v22 → v23
(novo `js/biomonitor-equipamentos.js` no shell).

Cadastro do bem (228): campos fixos comuns (`categoria` enum, `marca`,
`modelo`, `numero_serie`, `data_aquisicao`, `fornecedor`) + `grupo_id`
(FK `grupos_biomonitor` — bem pertence a um grupo de monitoramento,
não a um pool geral da SEMA, decisão de produto) + `especificacoes
jsonb` para os campos que só fazem sentido por categoria (ex.: IMEI
de GPS, motor de embarcação — catálogo `ESPEC_CAMPOS` em
`biomonitor-equipamentos.html`, evita tabela nova a cada tipo de
equipamento). Valor de aquisição/nota fiscal ficaram de fora por
decisão de produto (fora do escopo, não é dado financeiro que o
cadastro pretende rastrear). Efeito colateral: `biomonitor_registrar_
cautela` passa a validar que o equipamento é do MESMO grupo do
monitor (mesmo espírito da trava de veículo do Frota, migration 180)
— o cache de equipamentos do app (`bioSyncCacheEquipamentos`) já
filtra por `grupo_id` do monitor pra não mostrar o que ele não pode
pegar. `pwa/sw.js`: biomonitor v23 → v24.

Prazo de devolução + alertas + ocorrências (229/230): toda cautela
tem `data_prevista_devolucao` (obrigatória) — o monitor escolhe o
prazo (7/15/30 dias) ao assinar no app, a RPC `biomonitor_registrar_
cautela` ganhou o parâmetro `p_dias_prazo` (assinatura antiga sem
esse parâmetro foi `DROP FUNCTION`ada, regra do projeto — CREATE OR
REPLACE com lista de parâmetros diferente cria overload em vez de
substituir). A cautela nasce pendente de validação; a mesa confirma
via RPC `biomonitor_validar_cautela` (pode ajustar a data), e quem
valida vira o "dono" da cautela para efeito de alerta — junto com o
monitor e todo `super_admin` (rede de segurança se ninguém validou
ainda). `biomonitor_checar_cautelas_vencidas` roda via pg_cron
(diário, 09h15 UTC), dois avisos por cautela (3 dias antes + no
vencimento) com dedupe por `ref` no `meta` da notificação — mesmo
molde de `frota_checar_vencimentos` (migration 205). Novo valor
`'biomonitor'` em `tipo_notificacao` (migration 229, própria por
regra do ADD VALUE). `biomonitor_devolver_equipamentos` resolve os
avisos pendentes da cautela quando ela é totalmente devolvida.

Ocorrência de equipamento (dano/defeito/extravio/perda): o monitor
reporta a qualquer momento pelo app (não só na devolução), mesmo com
a cautela ainda aberta — tabela `biomonitor_equipamento_ocorrencias`,
RPC `biomonitor_reportar_ocorrencia_equipamento` (idempotente por
`uuid_cliente`, fila offline). Notifica os mesmos destinatários do
alerta de vencimento (validador da cautela relacionada + todo
super_admin). A mesa trata em `biomonitor-equipamentos.html`
(RPC `biomonitor_tratar_ocorrencia_equipamento`), podendo mudar o
status do bem (disponível/manutenção/baixado) no mesmo passo.
`pwa/sw.js`: biomonitor v24 → v25.

## Biomonitor — Antecipação de eclosão por temperatura (migration 322)
Temperatura acima da faixa pivotal não é só risco de feminização
(094_alertas_quelonios.sql): também ACELERA o desenvolvimento
embrionário e antecipa a eclosão. A previsão armazenada em
`ninhos_quelonios.data_prevista_eclosao` (117) era estática — só
espécie + data de postura, nunca revista pela temperatura real
observada nas visitas. Fechado reaproveitando 100% do mecanismo já
existente (mesma tabela de parâmetros por espécie, mesmas funções de
avaliação já disparadas a cada leitura de temperatura, mesmo motor de
alerta/notificação/dedup, mesmo cron agregado) — nenhum mecanismo
paralelo.
- `data_prevista_eclosao` ORIGINAL nunca é sobrescrita (é o
  compromisso assumido no achado do ninho, referência para o
  `desvio_dias` já calculado por `bio_monitoramento_eclosao`). A
  previsão revista mora em colunas NOVAS: `ninhos_quelonios.
  temp_media_observada` (média de TODAS as leituras — `temperatura_c`
  do encontro + `visitas_ninho.temperatura_substrato_c` de cada
  visita; NULL com menos de 2 leituras — uma leitura isolada não é
  sinal), `data_prevista_eclosao_ajustada` e
  `dias_antecipacao_estimados` (positivo = antecipada; piso em
  `incubacao_dias_min` do catálogo da espécie, nunca ajuste absurdo
  por um pico isolado de calor).
- `bio_recalcular_previsao_ajustada(ninho_id)` faz a conta; chamada
  DE DENTRO de `avaliar_ninho_quelonio`/`avaliar_visita_ninho` (094) —
  não ganhou trigger própria, então usa os MESMOS gatilhos que já
  disparavam a cada gravação de temperatura. `trg_ninho_alertas` ganhou
  `data_encontro` na lista de colunas do `UPDATE OF` (a previsão
  ajustada também depende da data do achado, não só da temperatura).
- Alerta por ninho (`parametro='antecipacao_eclosao'`, severidade
  `media`) dispara quando `dias_antecipacao_estimados >=
  antecip_alerta_dias_min` (novo campo editável em
  `parametros_incubacao_quelonios`, por espécie, default 5 dias) —
  mesmo texto de providência (`prov_antecipacao`, editável) reforçando
  visitas e preparo do berçário com antecedência, "para acompanhamento
  científico da temporada" (pedido explícito do usuário). Dedup por
  ninho, um alerta por vez (mesmo padrão do `atraso_eclosao`).
- Alerta agregado NOVO em `quelonio_avaliar_agregados()` (bloco 5.4):
  "Temporada quente — antecipação sistemática" por praia+temporada,
  quando a MÉDIA de antecipação dos ninhos com leitura suficiente
  passa do limiar — mesmo raciocínio do alerta de feminização de praia
  (5.1), nunca confundir ninho isolado com sinal de temporada.
- `acelera_dias_por_grau` (novo campo, `parametros_incubacao_quelonios`,
  default 1,5 dia/°C acima do pivotal) é o fator científico —
  parametrizável pelo biólogo/gestor, nunca hardcoded, mesma filosofia
  dos demais limiares de TSD desta tabela.
- `vw_ninhos_previsao_eclosao` e `vw_ninhos_validacao` ganharam as 3
  colunas novas SEMPRE ao final (mesmo cuidado da 117 — `CREATE OR
  REPLACE VIEW` não aceita reordenar; `vw_ninhos_validacao` recriada
  via `DROP VIEW` primeiro). `bio_monitoramento_eclosao()` ganhou a
  lista `antecipados` (piso de exibição 3 dias, mais baixo que o
  limiar do alerta — dá visão cedo ao time científico sem
  necessariamente notificar) e o contador correspondente.
- Consumido em `pages/relatorios-biomonitor.html` (novo bucket
  "Possível antecipação (temperatura)" no painel de eclosão + linha no
  card de alertas ativos), no card do ninho no app
  (`js/biomonitor-quelonios.js`, aviso abaixo da previsão normal,
  reaproveitando a classe visual `faixa-atencao`) e no PDF por ninho
  (`js/biomonitor-relatorio-ninho.js`, linha extra na Identificação
  quando a antecipação é relevante).
- `pwa/sw.js`: biomonitor v35 → v36.

## Regra do sistema — link de download do APK (páginas de instalação)
Página de instalação NUNCA aponta para
`/releases/latest/download/siguc-<app>.apk`. `latest` é do REPOSITÓRIO
inteiro, e este repositório publica Release de 4 apps na mesma
sequência (`brigadas-v*`, `biomonitor-v*`, `frota-v*`, `agua-v*`):
quem buildou por último vence o `latest`, e como esse Release só tem o
`.apk` DELE, o link dos outros 3 devolve **404**. Com o build
automático (`apk-auto-trigger.yml`, disparado pelo contador `VERSOES`
de `pwa/sw.js`), qual app está quebrado muda sozinho ao longo do dia —
foi assim que apareceu, com a Água 404 numa hora e as 3 restantes 404
na hora seguinte (medido: com `agua-v0.0.6` publicada, `latest` do
frota e do brigadas devolvia 404 e a da água 200).
- Fonte única: `api/apk-latest.js` (`/api/apk-latest?app=<slug>`) —
  filtra os Releases pela TAG do app pedido, pega o mais recente NÃO
  rascunho/pré-lançamento e redireciona (302) para o asset. Nasceu como
  `api/biomonitor-apk-latest.js` (só um app) e virou genérico; a rota
  antiga segue viva por rewrite no `vercel.json`, para não quebrar QR
  ou link já impresso. **Um arquivo por app estouraria o limite de
  Serverless Functions do plano Hobby** — mesma consolidação de
  `/api/health`.
- **Resolvido no SERVIDOR, não no navegador**: o CSP do site
  (`vercel.json`) não libera `api.github.com` em `connect-src`, e não
  deve — é domínio de terceiro. Assim o HTML fica com um `<a href>`
  comum, que funciona sem JS (o usuário abre no celular, em campo).
- **Slug sempre por whitelist** — nunca concatenado cru no filtro de
  tag. E o fallback (API do GitHub fora do ar ou limite de requisição
  estourado) é a página de Releases filtrada, nunca uma tela de erro.
- App novo = uma linha em `APPS` no arquivo, mais nada.
- Não mexe em `pwa/sw.js`: `pages/instalar-*.html` e `api/` não estão
  em nenhum `SHELLS`.
- Guarda: `tests/apk-latest.test.js` (6 testes, sem rede — a resposta
  da API é injetada; verificado que reprova a versão antiga).

## Regra do sistema — aviso de versão nova nos apps de campo (28/12/2026)
Brigadas, Biomonitor e Água usam `js/app-versao.js` (prefixo `av`); a Frota tem a dela (`js/frota-atualiza.js`, `js/frota-perfil.js`). Nunca copiar para a página.
- **Android pergunta ao site** (`/api/apk-latest?app=…&info=1`), nunca à lista do GitHub: os quatro apps vêm misturados nela, e a Água ficava fora das 5 que o aviso lia.
- **Navegador e iPhone**: a versão nova se instala por trás da tela aberta. `avIniciar` escuta a troca desde a carga da página, num `<script>` próprio no fim dela; dentro
  do `boot()`, depois de uma espera, a troca passava sem aviso. O número no rodapé é o da TELA, não o do que está guardado.
- Guardas: `tests/app-versao.test.js` e `tests/frota-versao-nova.test.js`, com service worker de verdade (`tests/fixtures/site-sw.js`).

## Regra do sistema — logos do Acre e da SEMA nos sete apps de campo (28/12/2026)
Pedido do dono: as duas logos em toda tela de login, senha e PIN, vindas de um lugar só. O cadastro é Configurações › Logos (`config_sistema.dados.logos`).
- **Só `js/logo-justa.js` busca e prepara logo para tela** (entrada, páginas do pesquisador e apps); relatório lê por `getCabecalhoRelatorio()`. Nunca outra cópia numa página.
- App: `logosNoApp()` uma vez, logo depois do `config.js`. Tela de login, senha ou PIN nova leva a classe `com-logos` e `<div class="logos-faixa" data-logos-app></div>` (`css/logos-app.css`).
  Tela montada depois da abertura chama `logosPintar()`; marca d'água de foto usa `logosBrancas()` (Brigadas, Biomonitor e Água),
  e o desenho (`js/brigada-captura.js`) não deixa as logos cobrirem o texto nem o texto sair da foto.
- A cópia fica no aparelho (`siguc_logos_app`): aparece antes do login e sem internet, e troca na próxima abertura com internet. Tirada de Configurações, some.
- O brasão dos Bombeiros no PIN das Brigadas é arquivo fixo, fora do cadastro.
- Guarda: `tests/logos-app.test.js`.

## Variáveis de ambiente
SUPABASE_URL=https://atqtybcsvepdabsvgaly.supabase.co
SUPABASE_ANON_KEY=(pública, já em config.js)
SUPABASE_SERVICE_ROLE_KEY=(somente Edge Functions, nunca no frontend)
RESEND_API_KEY=(e-mail de alertas)
CDSE_CLIENT_ID / CDSE_CLIENT_SECRET=(Copernicus; opcionais, reserva do Sentinel aberto)
PLANET_API_KEY=(Planet/NICFI Basemaps; só no servidor — usada pelos
  proxies /api/planet-tiles e /api/planet-mosaics. Nunca no frontend)

## Qualidade da Água (IQA) — migrations 248–256
Módulo IRMÃO de Brigadas/Biomonitor/Frota, não aninhado no Biomonitor
(`grupos_biomonitor` exige `uc_id NOT NULL` e a maioria dos pontos fica
fora de UC). Plano completo e histórico das decisões em
`docs/qualidade-agua/plano.md` — ler antes de mexer.

**O CÁLCULO DO IQA VIVE EM UM LUGAR SÓ: `agua_calcular_iqa()`**
(migration 249). Nenhuma página reimplementa a conta em JavaScript —
mesma lição de `js/frota-consumo.js` e `js/mapa-recorte.js`. Tela nova
que precise do índice lê `vw_agua_coletas_detalhe`; não recalcula.
Junto vêm `agua_iqa_q` (curvas), `agua_od_saturacao`, `agua_iqa_faixa`
e `agua_conama_violacoes`.

- **Cadastro (248):** `agua_pontos_coleta` (código ANA + `codigos_alias`
  para as grafias erradas da planilha, PostGIS, classe de
  enquadramento), `agua_campanhas` (quatro por ano, ver a 416),
  `agua_coletas` (campo e laboratório na MESMA linha — é sempre 1:1) e
  `agua_laboratorios`. RLS em todas por `pode_ver`/`pode_editar('agua')`.
  O módulo `agua` nasceu em `modulos` com **`ativo = false`**: durante
  as Fases 0 e 1 só super_admin alcança as tabelas, que é o certo numa
  fase sem tela. Ativar é UPDATE de uma linha, na entrega que criar a
  página.
- **Bruto grava, derivado deriva.** `temp_ar` e `temp_amostra` são
  colunas; o ΔT sai na view. Se a SEMA adotar ponto de controle a
  montante no futuro, é troca de view, não migração de dados. Vale
  igual para a saturação de OD (grava-se mg/L) e para os sólidos
  totais (grava-se dissolvidos e suspensão separados).
- **A FAIXA É DERIVADA, NUNCA DIGITADA.** Na planilha, 9 das 268
  classificações contradiziam o próprio valor (IQA 44,15 marcado BOA).
  No sistema isso deixa de ser possível.
- **Valor censurado (`<1`)**: a coluna numérica guarda METADE do limite
  de detecção e `agua_coletas.censurados` (jsonb) guarda de qual limite
  veio — senão `0,5` no banco vira resultado medido que ninguém
  reconcilia com o laudo.
- **IQA e conformidade CONAMA são leituras SEPARADAS**: um rio pode ter
  IQA "Boa" e violar o limite de turbidez. `agua_conama_violacoes`
  devolve a LISTA do que está fora (array vazio = conforme; NULL = a
  classe do ponto não tem limites cadastrados, que NÃO é o mesmo que
  conforme). Limites em tabela (`agua_limites_conama`), não em código:
  só a Classe 2 está validada, as outras entram por INSERT.
- **Piso de peso**: abaixo de 0,60 de peso medido a função devolve NULL
  em vez de um índice montado com dois parâmetros; os pesos são
  renormalizados pelo que existe, senão faltar dado pareceria piora do
  rio.
- Guarda: `tests/agua-iqa.test.js` — regressão contra as 268 linhas com
  IQA da série histórica, chamando a função DE VERDADE por RPC (uma
  cópia em JS no teste seria o que a migration existe para impedir).
  Erro mediano 0,695 (baseline do plano: 1,75). ⚠ A comparação usa ΔT
  neutro de propósito: a série histórica foi calculada SEM o termo de
  temperatura.
- **Fase 1 ENTREGUE (migration 253)**: as 450 coletas de
  `docs/qualidade-agua/serie-historica.csv` estão em `agua_coletas` —
  **111 `completo`, 339 `quarentena`**. Ponto casado por
  `codigos_alias`, campanha por `ano+ordem`, os dois com `DO $$` de
  sanity ANTES do insert (falha alto se alguma linha não casar, em vez
  de um `INNER JOIN` descartar em silêncio). Quarentena por pH fora de
  0–14, OD >150% da saturação (`agua_od_saturacao`), sólidos em
  suspensão preenchidos (339 linhas — o critério que domina, de
  propósito, é a pendência de unidade ainda sem resolver) e um achado
  desta entrega: linha 271 com o ano da campanha (2022) e a data da
  coleta (2026) divergindo por mais de 1 ano (1 dígito trocado, não
  campanha nova) — quarentena, sem corrigir por suposição. Censurado
  (`<1`) vai para `censurados` (bruto) + metade do limite na coluna
  numérica. IQA da planilha NÃO foi gravado. Bloco de import gerado por
  `scripts/agua_gerar_migration_serie_historica.py` (csv.reader de
  verdade, guardado no repo para reexecutar se o CSV mudar). Tela de
  conferência: `pages/agua-conferencia.html` (lista quarentena, edita
  campo a campo, promove a `completo` ou mantém com observação — sem
  RPC nova, grava direto via `pode_editar('agua')`). Detalhe completo
  em `docs/qualidade-agua/plano.md`, seção "Fase 1 — ENTREGUE".
- **Fase 2 ENTREGUE (migrations 254–256)**: a mesa. `agua_valor_plausivel()`
  (254) é a definição única de "esse valor faz sentido?" — reusa os
  MESMOS limites que a 253 já validou (pH 0–14 impossível/4–9
  improvável; OD >150% da saturação impossível/>130% improvável);
  nenhuma página reimplementa faixa nenhuma. Bucket `agua-laudos` (255,
  privado desde o nascimento — PDF+imagem, 10 MB). Duas páginas novas:
  `pages/agua-pontos.html` (CRUD de pontos — com mapa Leaflet na hora
  de salvar, EWKT `SRID=4326;POINT(lng lat)` direto do cliente, mesmo
  padrão de `admin-biomonitor.html` — e de laboratórios) e
  `pages/agua-laudos.html` (fila de `status='aguardando_lab'` +
  lançamento: cada campo checado por `agua_valor_plausivel` ao perder
  o foco, salvar bloqueia `'impossivel'` e pede `confirm()` para
  `'improvavel'`). Sidebar ganhou o grupo "Qualidade da Água" (3 links,
  incluindo a Conferência da Fase 1 que não tinha entrada ainda).
  **Módulo ATIVO** (migration 256) — confirmado que `tecnico`/`gestor`
  (já com `editar` no grupo `'Gestão'`) cobrem quem opera a mesa;
  `biologo` não precisou de permissão nova.
- **Fase 4 ENTREGUE (sem migration)**: `pages/agua-mapa.html`, mapa
  dedicado — eixo temporal por campanha real com coleta (35, não
  intervalo contínuo de anos), ponto sem coleta na
  campanha fica VAZADO (nunca some), gaveta lateral (`#amapa-gaveta`,
  não modal, fecha só no ✕) com IQA e conformidade CONAMA em blocos
  SEPARADOS (nunca um substitui o outro; terceiro estado "sem limites
  cadastrados" tratado à parte de "conforme"). Reaproveita
  `js/mapa-recorte.js` só para desenhar a linha do limite do Acre —
  **não filtra os 17 pontos de coleta por `geoNoAcre`**: diferente de
  focos/alertas (ingeridos por bbox, precisam do recorte para não trazer
  lixo de outro país/estado), os pontos são cadastrados um a um pela
  SEMA; Assis Brasil (fronteira Acre-Peru-Bolívia) cai ~72 m fora do
  polígono simplificado de `data/acre_estado.geojson` e sumiria do mapa
  se o mesmo filtro fosse aplicado — ver comentário em
  `montarMarcadores()`. UC de cada ponto vem do `uc_id` já cadastrado
  (autoritativo), não recalculada por `geoUCEm()`. Guarda:
  `tests/agua-mapa.test.js`.
  **Camada de hidrografia (rios) NÃO entrou** — domínios de dado
  geoespacial testados (ANA/SNIRH, IBGE, MMA, INPE, SEMA-AC) devolveram
  403 na política de rede da sessão que tentou; pendência documentada
  em `docs/qualidade-agua/plano.md`, seção "Fase 4 — ENTREGUE", para
  quando uma sessão tiver esses domínios liberados.
- **Fase 3 (app de campo) ENTREGUE** — depois desta rodada, ver seção
  própria "Qualidade da Água — app de campo (Fase 3)" abaixo.
- **Fase 5 ENTREGUE (sem migration)**: `pages/agua-relatorios.html` —
  relatório por bacia hidrográfica nos dois formatos pedidos, PDF
  (`js/agua-relatorio-pdf.js`, timbre oficial, molde jsPDF do
  Biomonitor) e PPTX (`js/agua-relatorio-pptx.js`, gráfico de linha
  nativo da evolução do IQA por ponto, paleta de
  `scripts/gerar-pptx.js`). Fonte única dos dados/agregação em
  `js/agua-relatorio-dados.js`, nunca recalcula IQA/CONAMA — lê
  `vw_agua_coletas_detalhe` pronta. Bacia NULA (Rio Iquiri) vira "Sem
  bacia definida", nunca quebra; coleta em quarentena aparece marcada,
  nunca escondida. jsPDF/autotable/pptxgenjs vendorizados em
  `js/vendor/` (turf/proj4 já eram; jsPDF passou a ser também, nesta
  entrega, para permitir validar os dois arquivos de verdade dentro da
  política de rede da sessão). Fecha o plano original de 5 fases — ver
  "Fase 5 — ENTREGUE" em `docs/qualidade-agua/plano.md` para o
  detalhe completo e o que ficou pendente (hidrografia, ícone do app,
  sólidos em suspensão — nenhum deles reaberto por esta fase).

⚠ Dois aprendizados desta entrega que valem para TODA função nova:
`REVOKE ... FROM PUBLIC` não fecha nada no Supabase (o `ALTER DEFAULT
PRIVILEGES` do projeto concede EXECUTE a `anon` por NOME — revogar do
papel pelo nome), e toda função precisa nascer com `SET search_path =
public`, senão o advisor de segurança acusa.

## Qualidade da Água — app de campo (Fase 3, migrations 257–260)

App de campo offline-first para a coleta de amostras: `pages/agua-app.html`
+ `js/agua-offline.js`/`js/agua-sync.js` (molde de
`brigada-offline.js`/`brigada-sync.js`, simplificado — coleta é linha
única, sem filhos tipo fauna/participantes), câmera/GPS via
`js/brigada-captura.js` reaproveitado sem alteração, shell nativo
`app-agua/` (appId `br.gov.ac.sema.siguc.agua`, convive com os outros
3), `.github/workflows/agua-apk.yml`. Primeiro APK da Água gerado na
entrega de Recursos Hídricos (Fase C) — junto com a mudança de regra
que faz todo app buildar sozinho quando atualiza (ver "Versionamento"
mais acima e a regra de APK em "Regras de desenvolvimento").

**Quem coleta — decidido nesta entrega**: os MESMOS técnicos que já
usam a mesa (`tecnico`/`gestor`/`biologo`), não uma população de campo
sem conta (diferente do Brigadas). Por isso **não existe tabela de
identidade nova** — `agua_coletas.coletor_id` (desde a Fase 0) é
preenchido com `auth.uid()` direto, e `pode_editar('agua')` (já em
produção) já autoriza o app a gravar. ROPA sem entrada nova: TRAT-018
(migration 251, Fase 0) já previa GPS pontual + foto para esta fase.

**GPS é PONTUAL** (`bGpsUmaLeitura`), não contínuo como Brigadas/
Biomonitor — só compara com a coordenada cadastrada do ponto
(auditoria), sem indicador ao vivo. Divergência acima de 150 m vira aviso não
bloqueante, nunca trava o salvamento.

Bucket próprio `agua-fotos-campo` (privado desde o nascimento,
diferente de `agua-laudos` — que é o PDF do laudo, lançado pela mesa).
Idempotência por `uuid_cliente` (upsert simples, molde Brigadas — sem
elevação de privilégio a proteger como no Frota).

**Dois achados só visíveis testando contra o banco de verdade** (guardar
para qualquer migration futura deste tipo):
1. Índice UNIQUE **parcial** (`WHERE x IS NOT NULL`) não é alvo válido
   de `ON CONFLICT (x)` do PostgREST/supabase-js — o Postgres só infere
   índice parcial quando a cláusula ON CONFLICT repete o mesmo
   predicado, o que o upsert do cliente não faz. Toda sincronização
   falhava. Corrigido (257b) para UNIQUE CONSTRAINT normal — que já
   trata múltiplos NULL como não-conflitantes sem precisar de índice
   parcial nenhum.
2. `c.*` numa view (`vw_agua_coletas_detalhe`) expande no momento da
   CRIAÇÃO da view, não a cada consulta — coluna nova na tabela base
   não aparece na view até ela ser recriada. `CREATE OR REPLACE VIEW`
   só aceita ACRESCENTAR coluna ao final da saída, nunca no meio:
   corrigir exige enumerar as colunas antigas explicitamente e só
   então acrescentar a nova (migration 260).

Guarda: `tests/agua-app-fluxo.test.js` (Playwright, cliente Supabase
stub — rede real bloqueada neste tipo de ambiente de execução).
Contrato do lado do banco conferido à parte via `execute_sql` contra
produção (mesmo padrão da Fase 2), linha de teste apagada ao final.

Detalhe completo — inclusive um bug real de geração de CSS achado
nesta entrega (`sed` de cabeçalho mal calculado corrompeu
`css/agua-app.css` e derrubou a regra `[hidden]`, fazendo todas as
telas do app renderizarem sobrepostas) — em
`docs/qualidade-agua/plano.md`, seção "Fase 3 — ENTREGUE".

**Pós-lançamento (fora do plano de 5 fases) — Histórico de IQA no
app.** Nova aba "Histórico" na barra inferior: gráfico de linha do IQA
por campanha para um ponto escolhido + lista "Minhas coletas" do
próprio técnico. Cor por faixa e o gráfico SVG saem de
`js/agua-iqa-visual.js` (novo, reaproveitado também por
`agua-mapa.html` — mesma lição de `js/frota-consumo.js`, nunca
reimplementar em cada tela); a paleta antiga do IQA falhava o
validador de daltonismo do skill de dataviz (Ruim×Regular
indistinguíveis sob deuteranopia) e foi corrigida junto. Coleta em
quarentena NUNCA é escondida do histórico — mesma cautela do mapa,
aparece com preenchimento fraco + rótulo "em conferência" (achado ao
usar: filtrar por `status='completo'` deixava o gráfico praticamente
vazio a partir de 2022, quase toda a série recente ainda em
quarentena). "Fora do limite" mostra o(s) parâmetro(s) que violou(aram)
(`conama_violacoes` da view), não só a bandeira genérica.

**Pós-lançamento — detalhe da coleta + exportar ficha em PDF.** Tocar
num card do Histórico (por ponto ou "Minhas coletas") abre um modal
(`#coleta-overlay`, busca a linha inteira por id na hora — as listas
só trazem os campos que já usam) com todos os dados: identificação,
cartões de IQA/CONAMA, os ~22 parâmetros medidos (violado destacado),
observações e anexos (foto/laudo, assinados via
`js/fotos-privadas.js`). Botão "Exportar PDF" gera uma ficha de UMA
coleta — `aguaRelMontarPdfColeta()`, nova função em
`js/agua-relatorio-pdf.js` (Fase 5), reaproveitando os MESMOS
primitivos de desenho do relatório por bacia (nunca uma segunda
implementação de layout de PDF no módulo) — e compartilha o arquivo
com `js/compartilhar-arquivo.js` (**novo, arquivo compartilhado**:
lógica de 3 camadas — nativo Capacitor → Web Share API → baixar —
extraída de `js/biomonitor-relatorio-campo.js`, que virou wrapper fino
em cima dela; Água é o 2º consumidor, mesma lição de
`js/frota-consumo.js`, então centralizou em vez de copiar pela 2ª vez).
Isso trouxe o motor de PDF (jsPDF + autotable vendorizados,
`config-sistema.js`, `agua-relatorio-dados.js`, `biomonitor-pdf-fonts.js`)
como dependência nova do shell do app de campo — carregado sob demanda
(só quando o botão é usado), exige conexão (mesma trava que o
Biomonitor já usa nesse caso). Achado ao mexer no build nativo: o
Capacitor do app-biomonitor nunca tinha `js/biomonitor-equipamentos.js`
na lista de cópia do `build-www.mjs` (gap da entrega das migrations
226-228, sem relação com esta) — corrigido junto, pois bloqueava
validar o build do próprio `app-agua`. Guarda: novo teste em
`tests/agua-relatorios.test.js` (`aguaRelMontarPdfColeta`, PDF de
verdade aberto com pdf-parse) e em `tests/agua-app-fluxo.test.js`
(modal + exportação de ponta a ponta, PDF real gerado localmente sem
CDN). `pwa/sw.js`: agua v5 → v6, biomonitor v25 → v26 (ganhou
`compartilhar-arquivo.js` no shell).

**Pós-lançamento — Painel visual em `pages/agua-relatorios.html`.** A
tela de Relatórios (formulário + 6 KPIs + lista) virou um painel de
cards, com o layout inspirado num modelo de dashboard trazido pelo
usuário — só o ESTILO (cabeçalho com pílulas, KPI invertido, medidor
semicircular, barras com valor rotulado, card de ranking); cores e
fontes seguem o design system. Os botões PDF/PPTX viraram um menu
"Exportar" e os filtros, uma gaveta com contador — nenhum filtro foi
perdido. Gráficos novos moram em `js/agua-iqa-visual.js`
(`aguaIqaGaugeHTML`, `aguaIqaBarrasHTML`, `aguaIqaFaixasBarraHTML`,
ao lado do `aguaIqaGraficoHTML` que já existia) e as agregações em
`js/agua-relatorio-dados.js` (`aguaRelPorCampanha`, `aguaRelIqaPorPonto`,
`aguaRelDistribuicaoFaixas`, `aguaRelVariacaoIQA`,
`aguaRelViolacoesRanking`) — a página não desenha SVG nem agrega nada.
**Classificar uma MÉDIA numa faixa seria recalcular no cliente**: por
isso as barras de magnitude usam escala de um tom só (verde) em vez da
paleta de faixa, e o KPI de IQA médio mostra só o número. Chip de
campanha recorta a EXIBIÇÃO de um card, nunca o relatório exportado.
Quarentena entra em tudo, marcada. **Paleta do IQA corrigida**:
`Péssima` #9F1239 → **#86198F** (contra `Ruim` #C2410C dava ΔE 12,3 em
visão normal, abaixo do piso 15 do validador do skill de dataviz — só
apareceu agora porque as duas faixas nunca tinham se encostado antes da
barra segmentada); badge do mapa acompanhou (`badge-erro` →
`badge-roxo`). Duas armadilhas de layout documentadas no código: classe
com `display` vence o `[hidden]` de global.css (precisa de regra
`[hidden]` própria), e filho de card `flex-column` esticado pela grade
precisa de `flex-shrink:0`, senão o conteúdo vaza por cima do vizinho.
Guarda: +8 testes em `tests/agua-relatorios.test.js` (o CDN do
supabase-js precisa ser bloqueado por `page.route`, senão sobrescreve o
stub e a página redireciona pro login; o `require` do `pdf-parse` virou
preguiçoso porque o binding nativo dele derrubava a coleta inteira).
`pwa/sw.js`: agua v11 → v12; brigadas 262 → 263, biomonitor 30 → 31,
frota 86 → 87 (js/config.js ganhou 3 ícones e está no shell dos 4).

**O painel também é a PRIMEIRA PÁGINA do PDF** (`js/agua-relatorio-pdf.js`).
A capa era identificação + 6 números; virou o mesmo painel, na mesma
ordem (KPIs → distribuição por faixa → CONAMA + ranking → IQA por ponto
→ evolução por campanha), desenhado com os primitivos do jsPDF (não é o
SVG da tela rasterizado — sairia serrilhado) e alimentado pelas MESMAS
funções de `js/agua-relatorio-dados.js`. Diferença deliberada: sem chip
para escolher ponto, o PDF traça a **média da bacia por campanha**; o
gráfico de barras mostra os 10 melhores pontos ("(10 de N)" no título) e
o detalhamento das páginas seguintes continua trazendo todos. Dois bugs
corrigidos junto: (1) `AGPDF_IQA_COR` era cópia da paleta que havia
DIVERGIDO da tela ('Boa' lima em vez de verde; 'Péssima' no vermelho
pré-correção) — agora deriva de `AGUA_IQA_FAIXA_COR`, com fallback local;
(2) `_agpdfNovaPagina` incondicional depois da capa inseria folha em
branco quando a nota de quarentena transbordava sozinha — virou
condicional, com teste travando a contagem exata de páginas. ⚠️ Ao
escrever asserção sobre texto extraído de PDF: a legenda sai colada na
seguinte ("…Boa 2Regular 1…"), então `\b` não serve depois do número
(usar `(?!\d)`), e títulos de bloco/seção estão em CAIXA ALTA.
`pwa/sw.js`: agua v12 → v13.

**E no PPTX (slide 2)**: "Resumo do período" virou "Painel do período"
com os mesmos blocos (KPIs, distribuição por faixa, rosca da
conformidade CONAMA com os TRÊS estados, IQA médio por ponto); slides 3
e 4 seguem iguais. Diferença deliberada em relação ao PDF: aqui os
gráficos são **nativos** (`addChart` do pptxgenjs), porque num deck quem
apresenta precisa editar/copiar o gráfico — no documento impresso, não.
`js/agua-relatorio-pptx.js` não está em shell de app (só a mesa usa),
então não mexe em `pwa/sw.js`. ⚠️ PPTX renderizado não pôde ser
conferido (sem LibreOffice/PowerPoint na máquina) — a verificação é
estrutural sobre o XML do .pptx, e é isso que o teste trava.

**Rosca em vez de barra, escopo "Acre todo" e mapa dinâmico no
painel.** Três pedidos numa sessão: distribuição por faixa virou rosca
(`aguaIqaFaixasRoscaHTML`, substituiu `aguaIqaFaixasBarraHTML` — removida,
sem outro consumidor); `Acre todo` é o valor `''` do seletor de bacia e
agora o PADRÃO (nada mais de "escolha uma bacia" antes de ver algo) —
`aguaRelBuscarTodasColetas()` busca sem filtro nenhum, e `aguaRelMontar()`
ganhou `opts.bacia` pra recortar CLIENT-SIDE dentro do que já foi
carregado; a gaveta de Filtros ganhou um campo "Bacia" que só habilita
quando o cabeçalho está em "Acre todo" (senão seria redundante) — é por
aí que "quero mais detalhe" vira "aplico bacia + rio na gaveta" sem
voltar ao cabeçalho. Mapa novo reaproveita tudo de `pages/agua-mapa.html`:
o ESTILO do marcador (preenchimento por faixa + borda por CONAMA +
opacidade da quarentena) foi extraído pra `aguaIqaEstiloMarcador()` em
`js/agua-iqa-visual.js` e as duas telas passaram a chamar a mesma
função — nunca duas cópias do mesmo desenho. Diferença: o mapa dedicado
colore pela campanha selecionada no eixo temporal; o do painel colore
pela coleta MAIS RECENTE do recorte já filtrado (nunca média
classificada numa faixa). Container do mapa fica FORA de `#rl-conteudo`
(que é reconstruído a cada filtro) — nasce uma vez, só troca marcador,
preserva zoom entre filtros. `pwa/sw.js`: agua v13 → v14. Achado
testando: um bug de ÍNDICE na fixture do TESTE (não no app) fazia todo
marcador cair na mesma longitude — destructuring posicional com
contagem errada de blanks; corrigido indexando por `p[6]`/`p[7]` em vez
de contar vírgulas no olho.

**Pós-lançamento — emblema + rio nas telas de bloqueio do app.** As 4
telas com `.lock-screen` de `agua-app.html` (entrar, criar senha, digitar
PIN, criar PIN) trocaram a gota plana em SVG pelo emblema do app
(`/pwa/icons/icon-agua-512.png`, o mesmo do launcher) e ganharam um rio
animado ao fundo, com resposta ao toque. Tudo em `js/agua-rio.js` (novo);
nenhuma página redesenha nada.
- **Campo de fluxo, nunca senóide.** A 1ª tentativa animava ondas
  mudando de FASE: curva que muda de forma sem sair do lugar não é lida
  como correnteza, o olho vê fio luminoso se contorcendo. O que vale é
  partícula advectada (nasce no topo, deixa esteira, morre embaixo) — o
  padrão VIAJA. Três coisas fazem parecer rio, e mexer nelas é mexer no
  efeito: turbulência de ROTACIONAL (divergência zero, os fios se
  enrolam em vez de se cruzarem), PERFIL DE CANAL (meio rápido, margem
  quase parada — sem isso é chuva caindo, não rio) e ESTEIRA
  (`destination-out` tirando alpha, nunca `clearRect`).
- ⚠ **A diferença finita do rotacional tem de ser dividida por 2·d.**
  Sem normalizar, a deriva lateral fica em ~1 px/s contra 46 px/s de
  descida — chuva reta, sem redemoinho. Foi o defeito real da 1ª versão,
  achado medindo o campo, não olhando a tela. Ao normalizar, o outro
  extremo aparece: o `vy` chega a −62 (água SUBINDO). Calibragem final
  por varredura numérica (`curl` 30, amortecimento 0,22 no eixo
  vertical) + piso em `_campo`: a turbulência amassa a descida, nunca a
  inverte.
- ⚠ **Calibragem é proporcional à tela, nunca em pixel absoluto.** Com
  escala fixa o redemoinho tem sempre ~139 px: numa tela de 274 é um
  meandro calmo, numa de 430 vira rabisco miúdo e o fundo parece
  ARRANHADO. `_calibrar()` amarra o tamanho do redemoinho à LARGURA e a
  velocidade à ALTURA (a água leva ~12 s para atravessar em qualquer
  aparelho).
- ⚠ **Quem morre de idade renasce ESPALHADO, não no topo.** A travessia
  (~12 s) é mais longa que a vida de um filete (3–9 s), então quase
  nenhum completa o percurso; mandar todos de volta ao topo amontoava a
  água na faixa de cima e deixava a metade de baixo vazia. Só quem sai
  pela borda volta pelo topo.
- **Toque na água**: a onda não é só um anel desenhado por cima — ela
  EMPURRA o campo de fluxo ao passar (`_campo` soma o empurrão radial),
  então os filetes se afastam do dedo de verdade, com anel, clarão curto
  e respingos balísticos. Escutado na `.lock-screen` em CAPTURA, não no
  canvas (que é `pointer-events:none`): assim apertar uma tecla do PIN
  também ondula — cada dígito vira uma gota na água.
- ⚠ **Armadilha de CSS achada aqui**: `.lock-screen > *` tem a MESMA
  especificidade que `.lock-rio` e vem depois no arquivo, então vencia
  com `position: relative` — e canvas relative vira item do flex,
  empurrando o conteúdo das 4 telas. O `position: absolute` precisa ser
  repetido na regra `.lock-screen > .lock-rio`. Empilhamento:
  0 rio · 1 vinheta · 2 conteúdo.
- **Bateria (aparelho de campo)**: as 4 telas coexistem no DOM, então
  sem trava rodariam 4 rios ao mesmo tempo. `IntersectionObserver` só
  anima a tela à vista, e `visibilitychange` para com o app em segundo
  plano. Com "reduzir movimento" o rio desenha um quadro parado e o
  toque nem é instalado.
- ⚠ **`/pwa/icons/…` NÃO existe dentro do APK.** O emblema é a primeira
  `<img>` de caminho absoluto do app; sem cópia explícita, as 4 telas do
  APK abririam com imagem quebrada (o site serve pela Vercel, o shell
  nativo não tem nada fora de `www/`). `app-agua/scripts/build-www.mjs`
  passou a copiar `pwa/icons/` e ganhou uma trava para `<img src="/…">`
  não embarcada — irmã da que já existia para `<script src="/js/…">`.
  Qualquer imagem nova de caminho absoluto precisa entrar na lista.
- Guarda: `tests/agua-rio.test.js` (5 testes). A verificação do desenho é
  por PIXEL do próprio canvas (`getImageData`, canal alpha), não por
  screenshot — a vinheta do CSS fica POR CIMA do rio, então um
  screenshot mediria os dois misturados. Cobre também o emblema
  carregando de fato (`naturalWidth > 0` pega caminho errado, que a olho
  nu só some), o canvas não roubando o toque das teclas, e as telas
  escondidas com ZERO pixel pintado.
- `pwa/sw.js`: agua v15 → v16 (`js/agua-rio.js` e o ícone no shell).

**Pós-lançamento — emblema na faixa institucional da Home.** O mesmo
emblema entrou na `.faixa-inst` do `tela-home`, na coluna do MEIO da
grade (entre Governo do Acre e SEMA) e transbordando ~27 px para baixo
da faixa — a estrutura já existia no molde de `brigada.css` (grade
`1fr 96px 1fr`, `.faixa-mascote` absoluto, `margin-bottom` da faixa
reservando o espaço); só estava sem ocupante, porque Água não tem
mascote. Animação própria de água: `agua-emblema-boia` (sobe/desce de
leve) + `agua-emblema-halo` (o brilho ciano respirando junto), no lugar
do `mascote-respira` herdado.
- 70 px, não os 86 px do molde: lá o mascote é foto circular, aqui é um
  squircle cheio — no mesmo tamanho pesa demais e invade o conteúdo.
- `border-radius: 0` (mesma razão do `.lock-mascote`) e `cursor:pointer`
  removido: no Brigadas tocar o mascote abre menu, aqui não faz nada.
- ⚠ **TODO keyframe do emblema precisa repetir `translateX(-50%)`** — é
  ele que centra na coluna do meio (`left:50%`). Um keyframe sem isso
  joga a arte meia largura para a direita NO MEIO do ciclo, defeito que
  ninguém liga à animação depois. O teste amostra o ciclo inteiro
  (4,6 s) cobrando o centro em todos os quadros; conferido que reprova
  de fato (34,77 px de desvio com um keyframe quebrado de propósito).
- O `filter` do drop-shadow vive só nos keyframes do halo: declarado
  também na regra base, sobrescreveria a animação e o brilho não
  pulsaria.
- Guarda: +2 testes em `tests/agua-rio.test.js` (7 no total).
- `pwa/sw.js`: agua v16 → v17. Nenhum arquivo novo entra no shell, mas
  `css/agua-app.css` e `pages/agua-app.html` (os dois tocados aqui) JÁ
  estão nele e a v16 já tinha ido para produção — sem o incremento, quem
  abrisse com a v16 em cache não receberia o emblema.

**Pós-lançamento — Painel PÚBLICO (link para o site da SEMA), sem
login.** `pages/agua-publico.html` — mesmo painel de
`pages/agua-relatorios.html` (KPIs, rosca por faixa, medidor CONAMA,
barras por ponto, evolução por campanha, mapa, exportação PDF/PPTX),
publicável como link no site institucional. Decisão de acesso: só link
direto, sem iframe — `frame-ancestors 'none'` global do `vercel.json`
continua valendo também para esta página (nenhum carve-out novo).
Quarentena ENTRA, marcada como dado preliminar (mesma regra do painel
de mesa) — sem isso a série de 2022 em diante fica quase vazia no
público. Exportação de PDF e PPTX aberta a qualquer visitante.

- **Nunca duas cópias do painel**: os cards saíram de dentro de
  `agua-relatorios.html` para `js/agua-painel.js` (novo —
  `aguaPainelHTML()`, pura, devolve string; `aguaPainelMapaCriar()`,
  cria o Leaflet + desenha o limite do Acre + atualiza marcador) — as
  DUAS páginas chamam as mesmas funções. Mesma lição de
  `js/frota-consumo.js`: um ajuste futuro no painel vale para as duas
  telas de graça, nunca diverge.
- **`anon` já tem GRANT de tabela em tudo** (padrão do Supabase) — o
  que hoje bloqueia leitura pública é só a RLS de
  `agua_coletas`/`agua_pontos_coleta` (`pode_ver('agua')`, que desde a
  281 exige lotação). Afrouxar essa RLS para "ou lotação ou anon"
  seria abrir a MESMA porta para qualquer chamada direta ao Supabase, e
  o alvo aqui é uma superfície bem mais estreita. Solução: migration
  297, três funções `agua_publico_*` **SECURITY DEFINER** (dono
  `postgres`, que tem `BYPASSRLS` — mesmo mecanismo que já sustenta
  `is_chefe_brigada()`/`nivel_efetivo()`), cada uma com **lista
  explícita de colunas no `RETURNS TABLE`** — nunca `SELECT *`, nunca a
  view interna `vw_agua_coletas_detalhe`. O que não está na lista não
  pode vazar por descuido futuro:
  - `agua_publico_coletas()` — ponto/campanha/data/status/IQA/CONAMA.
    FICAM DE FORA (não existem como coluna, não é `WHERE` escondendo):
    `coletor_id`/`coletor_nome`/`criado_por` (identifica o SERVIDOR,
    não o rio), `localizacao`/`lat`/`lng`/`gps_confirmacao` (GPS do
    aparelho do técnico), `foto_url`/`laudo_url`/`observacoes`/
    `quarentena_motivo`, `linha_origem_planilha`, `laboratorio_id`.
  - `agua_publico_pontos()` — id/nome/lat/lng já extraídos
    (`ST_Y`/`ST_X`), para o mapa. A página pública nem carrega
    `js/mapa-recorte.js` — não precisa parsear geom bruto.
  - `agua_publico_cabecalho()` — só o timbre (nomes + URLs das logos),
    mesmas chaves de `getCabecalhoRelatorio()`; sem endereço/telefone/
    e-mail/responsáveis técnicos (não usados pelo timbre).
  - IQA e CONAMA continuam calculados pelas MESMAS funções da view
    interna (`agua_calcular_iqa`/`agua_conama_violacoes`) — chamadas
    de DENTRO da função SECURITY DEFINER, então o `REVOKE` de `anon`
    em `agua_conama_violacoes` (migration 252b, ela não é pura) segue
    valendo para chamada DIRETA e não se aplica aqui dentro (mesmo
    mecanismo de sempre: dentro do corpo de uma SECURITY DEFINER,
    `current_user` é o dono). Confirmado rodando como `anon` de
    verdade (`SET LOCAL ROLE anon`): as três funções respondem, e
    `SELECT FROM agua_coletas` direto continua dando "permission
    denied for function pode_editar" — a RLS de mesa não mudou em
    nada.
- **Sem protocolo institucional no PDF/PPTX público.**
  `gerar_protocolo_relatorio()` incrementa uma sequência COMPARTILHADA
  por todos os relatórios do sistema — não é apropriado deixar
  visitante anônimo incrementá-la a cada exportação. O rodapé do
  documento público usa o texto fixo "Acesso público — não
  protocolado" no lugar do número; a RPC nunca é chamada por
  `agua-publico.html`.
- **Página autônoma de propósito**: sem `gerarLayout()`, sem
  `carregarUsuario()` — e portanto sem gate de LGPD/perfil (os dois só
  existem DENTRO de `carregarUsuario()`, nunca chamada aqui) e sem
  redirecionamento para `index.html`. Ainda carrega `js/config.js`
  (única fonte de `esc`/`bico`/`formatNum`/`BICON_PATHS`/`toast` — 
  reaproveitar em vez de duplicar) mas nunca chama a função que
  dispara login; cabeçalho institucional próprio (`.apub-*`, logo Acre
  à esquerda/SEMA à direita — mesma regra de timbre do projeto) no
  lugar da sidebar.
- Guarda: `tests/agua-publico.test.js` — trava a LISTA DE COLUNAS lendo
  o texto da migration 297 (nenhuma das proibidas aparece no
  `RETURNS TABLE`), que a página nunca chama `.from()`/`db.auth` (stub
  sem os dois — travaria com "is not a function" se a página tentasse),
  render de ponta a ponta sem sessão, quarentena marcada, mapa a partir
  de `agua_publico_pontos()`, e que a exportação nunca chama
  `gerar_protocolo_relatorio`.
- Sem mudança em `pwa/sw.js`: `agua-publico.html` não é PWA/app de
  campo, não entra em nenhum `SHELLS`.
- **Regra permanente, pedida pelo usuário**: `pages/agua-relatorios.html`
  (mesa) e `pages/agua-publico.html` (link público) são o mesmo par de
  "duplicação obrigatória" que já existe para o Frota (ver "Regras de
  desenvolvimento" acima) — mudança visual/funcional nos CARDS ou no
  MAPA do painel (novo KPI, gráfico novo, filtro novo, campo novo na
  tabela) entra em `js/agua-painel.js`, então já vale para as duas
  telas de graça. Mas toda vez que a tela de MESA ganhar algo que a
  função compartilhada não cobre (nova RPC de dado, novo campo que
  não está na whitelist de `agua_publico_coletas()`/`agua_publico_pontos()`/
  `agua_publico_cabecalho()`, nova ação que dependa de sessão), quem
  entrega a mudança decide explicitamente se o público também ganha —
  e se ganhar, é migration nova na whitelist (nunca afrouxar RLS nem
  expor a view interna), nunca herdado por acidente.

**Pós-lançamento — Base legal, "Entenda o cálculo do IQA" e rebrand
azul do painel (migration 298).** Pedido do usuário, aplicado nas DUAS
telas (mesa e público) via `js/agua-painel.js`, junto com o par de
duplicação obrigatória acima.

- **Card "Base Legal e Conformidade"** (`aguaPainelBaseLegalHTML`):
  sempre mostra a Resolução CONAMA nº 357/2005 (Art. 14/15 — texto
  citado a partir do PDF oficial que o usuário enviou, conferido
  linha a linha contra os limites já cadastrados em
  `agua_limites_conama`, DOU nº 053 de 18/03/2005) — **texto fixo no
  cliente**, nunca gerado/inventado. Atos ADICIONAIS (portaria
  estadual etc.) são cadastrados em Configurações → Qualidade da Água
  (`config_sistema.dados.agua.base_legal`, array de
  `{titulo, orgao, data, link, ementa}` — mesmo padrão de
  `responsaveis_tecnicos`/`encarregado`, sem migration nem deploy para
  editar). Migration 298 só amplia `agua_publico_cabecalho()` com a
  chave `baseLegal` (mesma assinatura, `CREATE OR REPLACE` seguro) —
  a mesa lê `config_sistema` direto via `getConfigSistema()` (já
  autenticada), o público via essa RPC. Card aparece INDEPENDENTE do
  filtro/recorte de coletas (inclusive com "Nenhuma coleta encontrada").
- **Popup "Entenda o cálculo do IQA"** (`aguaPainelExplicacaoIqaHTML`,
  botão novo no cabeçalho, reaproveita `.modal-overlay`/`.modal` de
  `css/global.css`): pesos e faixas são os NÚMEROS REAIS de
  `agua_calcular_iqa()`/`agua_iqa_faixa()` (migration 249) — OD 17%,
  Coliformes termotolerantes 15%, pH 12%, DBO 10%, Nitrogênio total
  10%, Fósforo total 10%, ΔT 10%, Turbidez 8%, Sólidos totais 8%;
  faixas Ótima ≥79 / Boa 51–78 / Regular 36–50 / Ruim 19–35 / Péssima
  <19. Se o cálculo mudar lá, este texto tem que ser atualizado junto
  — é comentário no próprio código, não teste automatizado.
- **Rebrand azul do painel** — só a cor de MARCA (pílulas, cabeçalho
  institucional, chip ativo, card escuro do KPI: `#2563A8` →
  `#164070`, variáveis `--adash-azul`/`--adash-azul-esc` escopadas em
  `.adash`, nunca a `--verde-medio` global — o resto do SIGUC-AC
  continua verde). **A paleta da FAIXA do IQA (Ótima/Boa/Regular/Ruim/
  Péssima, verde→vermelho, validada contra daltonismo) e o semáforo de
  delta positivo/negativo (`--sucesso`/`--erro`) NÃO mudaram** —
  decisão confirmada com o usuário: são semântica ambiental e
  universal, não "verde de marca".
- **Título em Source Serif 4** (`<link>` do Google Fonts nas DUAS
  páginas, não em `css/global.css` — só este painel diverge do
  Fraunces sitewide, escolha deliberada do usuário após comparar um
  rascunho publicado como Artifact). CSP já cobria (`style-src`/
  `font-src` já liberam `fonts.googleapis.com`/`fonts.gstatic.com`).
- Guarda: `tests/agua-publico.test.js` ganhou os testes da migration
  298 (estrutural, sem depender de rede) e 3 testes de render (card
  sempre visível, atos adicionais somando à CONAMA, popup com os
  pesos/faixas reais) — estes 3 últimos dependem do CDN real do
  Leaflet (unpkg.com) para a página terminar de montar, mesma
  limitação de rede já documentada para `tests/agua-relatorios.test.js`
  (não é regressão: confirmado visualmente com screenshot renderizado
  via stub de `L`, nas duas telas).
- Sem mudança em `pwa/sw.js` (nenhuma das duas páginas é PWA/app de
  campo).

**Pós-lançamento — Componentes cartográficos oficiais no mini-mapa do
painel ("Mapa dos pontos de coleta").** Pedido do usuário: o mapa do
painel (não o `pages/agua-mapa.html` dedicado — o card menor dentro do
próprio painel de Relatórios/público) ganhou os mesmos componentes já
padrão do Mapa das UCs (`pages/mapa.html`), em escala reduzida pro
tamanho do card — nunca reimplementados do zero:
- **Rosa dos ventos**: mesmo SVG de `_adicionarRosaDosVentos()`
  (`pages/mapa.html`), copiado verbatim para `js/agua-painel.js`
  (`_aguaPainelRosaDosVentos`) — mesma identidade visual "oficial" em
  todo o sistema, só menor (40px em vez de 52px).
- **Escala**: `L.control.scale()` nativo do Leaflet, métrica, mesma
  configuração de `js/mapa-cartografia.js` (`_adicionarEscala`).
- **Legenda**: mesmas categorias de `pages/agua-mapa.html`
  (`#amapa-legenda`) — preenchimento = faixa do IQA, borda = CONAMA
  (conforme/violação), preenchimento fraco = quarentena — nunca uma
  terceira cópia da legenda; lê `AGUA_IQA_FAIXA_COR`/`_ORDEM` de
  `js/agua-iqa-visual.js`, a mesma fonte que os marcadores já usam
  (`aguaIqaEstiloMarcador`), então nunca diverge da cor real do ponto.
- **Satélite**: alternância de 2 estados (Mapa/Satélite) — não o
  painel completo de basemaps de `pages/mapa.html` (MapBiomas/PRODES/
  Sentinel/Planet — overkill pra um card de 380px), só a MESMA fonte
  de tile de satélite já usada lá (Google, `lyrs=s`, mesmos
  subdomínios `mt0-3`) e no minimapa (`_adicionarMiniMapa`, `lyrs=y`)
  — nunca um provedor de imagem novo.
- Tudo em `aguaPainelMapaCriar()` (`js/agua-painel.js`), então vale
  para as duas telas de graça — mesmo par de duplicação obrigatória.
- Guarda: `tests/agua-relatorios.test.js` e `tests/agua-publico.test.js`
  ganharam 1 teste cada (rosa/escala/legenda visíveis, toggle de
  satélite troca o estado ativo sem quebrar os marcadores) — mesma
  limitação de rede (Leaflet via unpkg.com) já documentada acima;
  confirmado funcionando via stub de `L` fora da suíte automatizada
  (rosa/escala/legenda/toggle, os 4 renderizando e o clique trocando
  de tile de verdade).

**Pós-lançamento — Pino gota-d'água + popup de detalhe do ponto, com
exportação de UMA coleta (migration 300).** Pedido do usuário, com
proposta apresentada e aprovada ANTES de codar (Artifact de comparação
de 3 formas de marcador): o círculo simples do mapa do painel virou um
pino "gota d'água" (Opção A), e clicar nele abre um popup com o
detalhe da coleta mais recente do ponto + botão para exportar só
aquela ficha em PDF.
- **Forma do pino, não a cor/semântica**: `_aguaPainelPinSVG`/
  `_aguaPainelPinIcon` (`js/agua-painel.js`) trocam `L.circleMarker`
  por `L.marker` + `L.divIcon` com um SVG de gota (recorte branco +
  glifo de gota dentro) — a cor de preenchimento (faixa do IQA), a
  borda (conformidade CONAMA) e a opacidade reduzida (quarentena)
  continuam vindo de `aguaIqaEstiloMarcador()`, sem nenhuma mudança de
  semântica. `aguaPainelMapaCriar().atualizar(rel, geoms, onClique)`
  ganhou o 3º parâmetro (opcional) — cada página decide o que "clicar
  no pino" faz; sem ele, comportamento idêntico a antes.
- **Dado ambiental, não pessoal — decisão confirmada com o usuário
  antes de codar.** O popup só teria IQA/CONAMA que o mapa já mostra
  sem os ~21 parâmetros medidos (pH, turbidez, OD...) — por isso a
  migration 300 ampliou `agua_publico_coletas()` com esses parâmetros
  + `classe_enquadramento`. Continuam de fora, sem mudança nenhuma:
  coletor/GPS do aparelho/foto/laudo/observações/hora/código da
  amostra (ausência de coluna no `RETURNS TABLE`, nunca `WHERE`
  escondendo) — mesma disciplina de whitelist da 297. `CREATE OR
  REPLACE` não aceita mudar a lista de colunas (lição repetida da
  178/224/173/297) — `DROP FUNCTION` explícito antes.
- **`aguaPainelColetaDetalheHTML(ponto, c)`** (`js/agua-painel.js`) é
  pura e compartilhada pelas duas telas — mesmo par de duplicação
  obrigatória do painel. Campos que só existem na mesa (`coletor_nome`,
  `laboratorio_nome`, `quarentena_motivo`, `observacoes`) usam
  `!== undefined` para sumir de vez no público (ausência de coluna) em
  vez de aparecer como "—" (campo existe, só está vazio) — mesma
  distinção que o resto do projeto já usa para dado ausente vs. dado
  vazio. IQA/CONAMA calculados pela MESMA função do mapa/relatório,
  nunca recalculados no popup.
- **Exportar** reaproveita `aguaRelMontarPdfColeta()`/`aguaRelBaixarPdf()`
  (`js/agua-relatorio-pdf.js`, já existentes desde o detalhe de coleta
  do app de campo — pós-lançamento anterior) sem nenhuma alteração:
  na mesa (`agua-relatorios.html`) usa `getCabecalhoRelatorio('agua')`
  + `gerarProtocolo()`, como o PDF por bacia já fazia; no público
  (`agua-publico.html`) usa o `_cab`/`PROTOCOLO_PUBLICO` já lidos para
  o PDF por bacia — nunca chama `gerar_protocolo_relatorio()` (regra
  da Fase pública, visitante anônimo não protocola).
- Guarda: `tests/agua-relatorios.test.js`/`tests/agua-publico.test.js`
  — seletor do marcador trocou de `path.leaflet-interactive`
  (`L.circleMarker`) para `.adash-mapa-pin` (`L.divIcon`) em todos os
  testes de mapa existentes, + 1 teste novo por tela (clique abre o
  popup, botão de exportar visível, público sem "Coletor"/"Laboratório").
  Mesma limitação de rede (unpkg.com) documentada acima; confirmado
  funcionando via stub de `L` fora da suíte (pino SVG, callback de
  clique, HTML do popup com IQA/CONAMA/parâmetro violado destacado).
- Sem mudança em `pwa/sw.js` (nenhuma das duas páginas é PWA/app de
  campo).

**Pós-lançamento — Limite do Acre, municípios e hidrografia SEMPRE
carregados no mapa do painel, inclusive no satélite.** Pedido do
usuário: o satélite não tem nenhum rótulo político/hidrográfico (ao
contrário do mapa de ruas, que já traz alguns do OpenStreetMap) — as
mesmas camadas de referência que `pages/mapa.html` (Mapa das UCs) já
oferece como TOGGLE entram aqui como parte fixa do mapa, sem menu de
camadas (o card do painel não tem espaço para um).
- **Municípios**: mesmo arquivo `data/municipios_acre.geojson` de
  `pages/mapa.html` (`_carregarMunicipios`/`_renderizarMunicipios`),
  desenhado com `L.geoJSON` + rótulo permanente por polígono
  (`.adash-mapa-mun-label`, mesmo estilo visual de `.subbacia-label`
  de lá — nunca uma segunda folha de CSS para o mesmo rótulo).
- **Hidrografia (rios/massas d'água)**: MESMO serviço WMS de
  `pages/mapa.html` (`HIDRO_WMS_URL`/`HIDRO_WMS_LAYERS` → IBGE BC250,
  `geoservicos.ibge.gov.br`) — nunca uma segunda fonte. Lá é opcional
  (`VEG_LAYERS.hidrografia`); aqui entra sempre ligada, na mesma
  transparência.
- **Limite do Acre** já entrava sempre ligado desde o desenho original
  do mapa do painel (`desenharLimiteAcre`, sem mudança aqui).
- Ordem de pilha: `_trocarBase()` (satélite/ruas) já chamava
  `camadaBase.bringToBack()` — reaproveitado sem alteração, garante
  que trocar de basemap nunca cobre a hidrografia (mesmo tilePane) nem
  os polígonos de município (overlayPane, sempre acima de tile).
  Pinos ficam acima de tudo por padrão do Leaflet (markerPane).
- Tudo em `aguaPainelMapaCriar()` (`js/agua-painel.js`), então vale
  para as duas telas de graça — mesmo par de duplicação obrigatória do
  painel. Legenda (`_aguaPainelLegendaHTML`) ganhou a seção "Camadas de
  referência" citando as três, para quem olha o mapa saber o que está
  vendo.
- Guarda: +1 teste por tela em `tests/agua-relatorios.test.js`/
  `tests/agua-publico.test.js` (rótulo de município visível sem
  precisar ligar nada, inclusive depois de trocar pra satélite) + a
  legenda ganhou a asserção da nova seção nos testes já existentes.
  Hidrografia (tile WMS de verdade) é rede externa que este sandbox já
  bloqueia para os outros componentes — confirmada fora da suíte via
  stub de `L` (2 camadas geoJSON + 1 camada WMS anexadas ao mapa,
  nomes de município reais nos tooltips).
- Sem mudança em `pwa/sw.js` (nenhuma das duas páginas é PWA/app de
  campo).

**Pós-lançamento — Configurar cor/espessura das delimitações e
mostrar/ocultar nomes dos municípios.** Pedido do usuário, em cima da
entrega anterior (limite do Acre + municípios + hidrografia sempre
carregados): um botão de engrenagem (`.adash-mapa-config-ctrl`,
`_aguaPainelControleConfigCamadas`) abre um painel flutuante com cor e
espessura do limite do Acre, cor e espessura dos municípios, e um
checkbox para mostrar/ocultar o nome de cada município — mudança ao
vivo (sem botão "Aplicar"), mesmo espírito dos outros controles do
mapa do painel.
- **Preferência de EXIBIÇÃO, não dado do banco** — persistida em
  `localStorage` (`siguc_agua_painel_camadas`, mesmo padrão de
  `siguc_nav_grupos`/`siguc_resumo_largura`), por navegador, sem RPC
  nova. `_aguaPainelCamadasCarregar`/`_aguaPainelCamadasSalvar`
  (`js/agua-painel.js`) leem/gravam com fallback pro padrão
  (`AGUA_PAINEL_CAMADAS_PADRAO`) se o storage estiver vazio, corrompido
  ou indisponível (modo privado) — nunca quebra o mapa por isso.
- **A legenda reflete a cor ao vivo**: `_aguaPainelLegendaHTML(cfg)`
  ganhou o parâmetro `cfg` (antes hardcoded `#1F4E2C`/`#6366f1`) — ao
  mudar a cor no painel de configuração, o chip "Limite do Acre"/
  "Municípios" na legenda muda junto, nunca fica com a cor errada.
  Guarda a referência do container da legenda
  (`_legendaCtl.getContainer()`) para reescrever o innerHTML no mesmo
  handler que restila as camadas.
- **Restilo sem recarregar dado**: `setStyle()` nas duas camadas
  (`L.geoJSON` já desenhadas) — não refaz o `fetch` dos geojson. O
  toggle de nomes precisa de `unbindTooltip`+`bindTooltip` (o
  `permanent` do tooltip do Leaflet não é uma propriedade que dá para
  só atualizar, é preciso re-vincular) + `openTooltip()` quando volta a
  mostrar.
- Ícone de engrenagem é o MESMO padrão SVG de traço 24×24 já usado no
  resto do projeto (não passou por `BICON_PATHS`/`bico()` porque este
  arquivo não depende de `js/config.js` — é usado também pelo painel
  público, que roda sem sessão).
- Tudo em `js/agua-painel.js`, então vale para as duas telas de graça
  (mesmo par de duplicação obrigatória) — inclusive no público, onde o
  ajuste é só uma preferência local do navegador do visitante, sem
  nenhum dado sensível envolvido.
- Guarda: +1 teste por tela em `tests/agua-relatorios.test.js`/
  `tests/agua-publico.test.js` (abrir o painel, trocar cor/espessura,
  legenda atualiza, ocultar nomes esconde o rótulo). `input[type=color]`
  não é preenchível por `page.fill()` no Playwright — o teste seta
  `.value` e dispara `input` manualmente. Mesma limitação de rede
  (unpkg.com) documentada acima; confirmado funcionando via stub de `L`
  fora da suíte (restilo das duas camadas, legenda atualizada, toggle
  de tooltip, persistência em localStorage).
- Sem mudança em `pwa/sw.js` (nenhuma das duas páginas é PWA/app de
  campo).

**Pós-lançamento — Painel de configuração sobrepondo a legenda +
padrão amarelo contínuo.** Dois ajustes pedidos pelo usuário em cima da
entrega anterior:
- **Painel escondido atrás da legenda**: `.leaflet-top` e
  `.leaflet-bottom` do Leaflet nascem com o MESMO z-index (1000) — o
  canto `bottomright` (legenda) vem depois no DOM que o `topright`
  (onde mora o botão de engrenagem), então sempre pintava por cima
  quando os dois se sobrepunham num mapa baixo como este card. Um
  z-index local no painel flutuante não resolve — a disputa é entre os
  CANTOS (ancestrais), não entre os elementos dentro de cada canto.
  Corrigido com `.adash-mapa-wrap .leaflet-top.leaflet-right {
  z-index:1001 }`, escopado ao card do painel (não mexe em nenhum outro
  mapa do sistema). O painel é temporário — só existe enquanto aberto —
  então sobrepor a legenda é o comportamento certo.
- **Padrão novo**: `AGUA_PAINEL_CAMADAS_PADRAO` passou a `acreCor:
  '#FACC15', acrePeso: 2.6, munCor: '#FACC15', munPeso: 2` — linha
  contínua amarela nas duas delimitações, limite do Acre 30% mais
  espesso que os municípios (2,6 = 2 × 1,3, exato). O `dashArray: '4
  6'` que fazia os municípios tracejados foi removido (linha contínua,
  como pedido); os sliders de espessura do painel de configuração
  ganharam `step="0.1"` (eram `step="1"`) para conseguir alcançar essa
  proporção com precisão ao ajustar manualmente depois.
- Preferência já salva em `localStorage` continua valendo — quem já
  tinha mudado a cor antes desta entrega não é resetado; o padrão novo
  só vale para quem nunca configurou nada.
- Tudo em `js/agua-painel.js` + CSS das duas páginas, então vale para
  as duas telas de graça (mesmo par de duplicação obrigatória).
- Guarda: confirmado fora da suíte via stub de `L` (cor/espessura
  inicial das duas camadas batendo com o padrão novo, proporção exata
  1,3×) — mesma limitação de rede (unpkg.com) documentada acima para o
  z-index (depende de CSS/Leaflet real renderizando, não testável pelo
  stub).
- Sem mudança em `pwa/sw.js` (nenhuma das duas páginas é PWA/app de
  campo).

**Pós-lançamento — Limite do Acre/municípios só na visão satélite +
satélite virou híbrido (nome de rio nativo).** Correção pedida pelo
usuário sobre a entrega anterior: o limite do Acre, os municípios e a
hidrografia (as 3 "camadas de referência") tinham virado sempre
visíveis, inclusive no mapa de ruas — errado, porque o de ruas (OSM) já
tem seus próprios limites/rótulos, então a camada nova só duplicava
informação. A intenção sempre foi só para o satélite, que não tem nada
disso.
- **Visibilidade adiada, não condicionada no desenho.** Os 3 desenhos
  (limite do Acre, municípios, hidrografia) carregam do mesmo jeito de
  antes, mas não chamam mais `.addTo(mapa)` direto — cada um se
  registra em `_registrarCamadaReferencia(layer)`
  (`aguaPainelMapaCriar`, `js/agua-painel.js`), que adiciona/remove do
  mapa conforme `_modoAtual` ('ruas' por padrão, `_atualizarCamadas
  Referencia()` roda de novo a cada clique no toggle Mapa/Satélite).
  Evita condição de corrida: os 3 fetches terminam em momentos
  diferentes, bem depois do primeiro render — sem esse registro central,
  cada um teria que saber sozinho se deve ou não estar visível no
  instante em que termina de carregar.
- **Satélite → híbrido**: `AGUA_PAINEL_TILE_SATELITE` trocou de
  `lyrs=s` (satélite puro, sem rótulo nenhum) para `lyrs=y` — o MESMO
  id do botão "Híbrido" de `pages/mapa.html` e do minimapa de lá
  (`_adicionarMiniMapa`). É o mosaico que já traz nome de rio/cidade
  como rótulo nativo do Google, sem depender só da geometria (sem
  nome) da WMS de hidrografia do IBGE — nunca uma segunda fonte de
  tile, só troca de camada dentro da mesma fonte. O botão continua
  rotulado "Satélite" na UI (é como o usuário se refere à visão), só o
  mosaico por trás mudou.
- Legenda ganhou "(só satélite)" no título da seção "Camadas de
  referência", pra não confundir quem olha o mapa de ruas sem ver
  nenhuma delas.
- Tudo em `js/agua-painel.js`, então vale para as duas telas de graça
  (mesmo par de duplicação obrigatória do painel).
- Guarda: os testes de "mapa nasce com..." viraram "fica oculto no
  mapa de ruas, aparece ao trocar pra satélite, some de novo ao
  voltar" nas duas suítes; o teste do painel "Configurar camadas"
  agora troca pra satélite antes de abrir o painel (as delimitações
  não existem no DOM em mapa de ruas). Confirmado fora da suíte via
  stub de `L`: as 3 camadas ficam fora do mapa (`hasLayer` = false) em
  ruas, entram ao trocar pra satélite, saem de novo ao voltar — e o
  tile do satélite é `lyrs=y`.

## Regra do sistema — alertas comparativos no lançamento (Água)
Entrega 1 do plano em `docs/qualidade-agua/plano-leitura-laudo-e-alertas.md`
(migrations 302/302b). A checagem física de valor isolado que existia
(`agua_valor_plausivel`, 254) ganhou a camada COMPARATIVA que nunca
teve: o valor lançado é comparado com o histórico do próprio ponto,
com os demais parâmetros da mesma amostra e com a própria campanha.

**A malha vive em UM lugar só: `agua_avaliar_coleta()`** — nenhuma
tela reimplementa limiar (mesma lição de `js/frota-consumo.js` e
`js/mapa-recorte.js`). `js/agua-alertas.js` é avaliador FINO: chama a
RPC, compara número com número e desenha. Seis tipos, três níveis:
`bloqueio` (só `fisico`; impede salvar **na mesa**), `confirmar`
(pede `confirm()`), `informar` (nunca interrompe).
- **Violação CONAMA NÃO é alerta de digitação** e não entra na malha.
  Turbidez de 300 UNT em rio amazônico em cheia é resultado
  verdadeiro e grave; tratá-la como suspeita ensina o técnico a
  ignorar avisos. Continua em bloco separado (`agua_conama_violacoes`).
- **A régua é por ponto E por época do ano** (quatro, migration 416), com
  degradação DECLARADA: `ponto_campanha` → `rio_campanha` → `ponto` → `rio`
  → `serie`, mínimo n=8. A mensagem é obrigada a dizer qual base usou e com que
  `n` — "atípico para este ponto (mediana 45, n=31)" é acionável,
  "valor atípico" não é.
- **Estatística robusta (quartis ± 3×IQR, em escala log para os
  parâmetros multiplicativos)**, nunca média + desvio padrão: a série
  tem outlier real (turbidez p95 = 588 contra mediana 90) que
  arrastaria a faixa até não alertar nada. `k = 3,0` foi MEDIDO contra
  as 452 coletas de produção (dispara em 12,2% das `completo` × 22,0%
  das `quarentena` — ~2× mais na população já suspeita, em todos os
  cortes testados), não arbitrado.
- **Contexto de campanha**: se os outros pontos da mesma campanha
  saíram da faixa no mesmo sentido, é evento hidrológico e o alerta
  cai para informativo. Sem isso a primeira cheia dispara 17 alertas
  falsos e a malha perde credibilidade na primeira semana.
- **No app, NADA bloqueia** — nem valor fisicamente impossível ("nada
  pode impedir o trabalho de campo", regra do sistema). O app é
  offline-first: cacheia as faixas (`vw_agua_baseline_ponto`, já na
  unidade natural do parâmetro) no store `config` do IndexedDB e usa
  `aguaAlertasDoBaseline`, que é COMPARAÇÃO PURA — nenhuma regra
  duplicada em JS, e o critério novo do banco passa a valer assim que
  sincronizar. Exceção deliberada e documentada à regra "um lugar só".
- **Avaliação da coleta INTEIRA, com debounce de 500 ms — nunca uma
  chamada por campo**: as regras de coerência (ortofosfato × fósforo
  total, E. coli × termotolerantes, SDT × condutividade) só existem
  olhando o conjunto.
- ⚠️ **View que agrega série histórica não pode ser consultada dentro
  de laço** — achado real desta entrega: `vw_agua_baseline_ponto`
  custa 200 ms por avaliação e a 302 a chamava até 22× por chamada
  (~4 s; um lote de 452 estourou o timeout de 60 s). A 302b lê uma vez
  e itera em memória (750 ms). Vale para qualquer RPC futura.
- **Superfícies tocadas juntas** (regra de duplicação):
  `agua-laudos.html` (lançamento), `agua-conferencia.html` (promover
  de quarentena exige resolver bloqueios; manter em quarentena
  continua livre) e `agua-app.html` (campo, offline).
- Guarda: `tests/agua-alertas.test.js` (12 testes) — o mais importante
  exercita a página REAL do app e cobra que a coleta seja salva
  mesmo com alerta na tela.
- `pwa/sw.js`: agua 19 → 20.
- **Achado de dado, novo**: ortofosfato dissolvido > fósforo total em
  273 de 310 coletas (88%) — e NÃO é a conversão PO₄/P (daria fator
  fixo 3,07): razão mediana 8,6, quartis 2,9 e 30,9, persistente em
  todos os anos. Nada foi corrigido — é conferência humana com o laudo
  físico, como os sólidos em suspensão.

## Regra do sistema — leitura assistida do laudo em PDF (Água)
Entrega 2 do plano em `docs/qualidade-agua/plano-leitura-laudo-e-alertas.md`
(migrations 304/305/306), em cima da malha de alertas da Entrega 1.
`pages/agua-laudos.html` lê o PDF do laboratório e PROPÕE o
preenchimento, campo a campo, com o recorte da imagem ao lado —
NUNCA grava nada sozinho.

**Achado que mudou a arquitetura logo na abertura**: os laudos reais
enviados são digitalização de mesa scanner (Epson Scan 2, 200 dpi,
zero fonte embutida) — não texto extraível. `pdf.js` renderiza a
página em canvas; `tesseract.js` faz OCR sobre o recorte de cada
célula (`js/agua-laudo-ocr.js`, único lugar do pipeline — nunca
reimplementar numa página). Os dois vendorizados em `js/vendor/`
(~10 MB, carregado só quando o técnico escolhe um PDF).

- **Gabarito por POSIÇÃO FIXA**, não busca de texto —
  `agua_laudo_templates` (por laboratório, versionado, `campos` +
  `campos_identidade` em jsonb, fração 0–1 da página). Medido nas 17
  páginas do lote real: a posição de cada linha varia no máximo
  ~17 px numa página de 3508 px — ruído do scanner, não do conteúdo.
- ⚠️ **A borda da tabela fica colada acima do valor.** Recorte que a
  inclua faz o OCR fundir régua+dígitos e devolver string VAZIA
  (medido: "3,17"→"" com a borda dentro; sem ela, "3,17" a 87% de
  confiança). Toda caixa do gabarito começa ABAIXO do rótulo
  (deslocamento positivo), nunca em cima — vale para qualquer
  template novo de outro laboratório.
- ⚠️ **Casas decimais são constante do TEMPLATE, nunca lidas do
  OCR.** O glifo da vírgula é pequeno demais em 300 dpi para o OCR
  situar com segurança — achado real: "3,17" foi lido "3,47" (troca
  1↔4) numa célula limpa, sem sinal de baixa confiança. O parser lê
  só os DÍGITOS e insere o separador na posição fixa do template.
- **Nada entra no banco sem confirmação humana campo a campo**, e a
  conferência mostra o RECORTE DA IMAGEM, nunca o texto OCR
  re-digitado — um texto errado reexibido pareceria tão correto
  quanto um certo. `agua_coletas.origem_dados` (jsonb) guarda, por
  campo, se veio de `parser`/`digitado`/`corrigido_apos_parser`.
- **Trava de identidade bloqueia TODO autofill** se data da coleta ou
  procedência do laudo divergirem da coleta aberta na tela — nada é
  proposto, só o confronto aparece. É a defesa contra lançar o laudo
  do ponto A na coleta do ponto B.
- **Extração determinística, nunca por LLM** — o laudo é prova
  jurídica; um número plausível que não está no papel é o pior modo
  de falha possível aqui.
- Calibração medida contra o motor de OCR de verdade, não estimada:
  40/42 (95%) em teste offline (poppler); 10–11/14 (71–79%) no
  navegador real — a diferença é o decodificador JPEG do Chromium
  divergir sutilmente do poppler em casos-limite. Toda falha medida
  foi string vazia, nunca número errado silencioso.
- `agua_atualizar_coleta` ganhou `origem_dados` na whitelist —
  mudança CIRÚRGICA no corpo (assinatura intacta, sem `DROP
  FUNCTION`); trocar a lógica de merge por COALESCE quebraria o NULL
  explícito que a tela de conferência usa para limpar
  `quarentena_motivo`.
- Guarda: `tests/agua-laudo-parser.test.js` (19, leitor de verdade no Chromium) contra **laudos FICTÍCIOS** de `tests/fixtures/laudos/`, desenhados por
  `scripts/laudo_ficticio.py` no lugar em que o laboratório imprime e estragados como scanner. **Laudo real nunca entra no repositório, que é público**
  (nome, registro e assinatura de pessoas); `scripts/guardrails.sh`, item 9, reprova qualquer outro PDF, Word ou Excel. Mudou o leitor ⇒ conferir também com um laudo
  real, fora do repositório: imagem limpa lê melhor que scanner.
- ⚠️ **A trava de identidade NÃO pode comparar texto de OCR
  literalmente — bug real relatado em produção: "não consegui fazer
  ele ler o laudo em PDF".** Medido no navegador contra os dois
  laudos reais do QUILAB: em um deles o ANO sai com dígito trocado
  ("24/09/2025" lido "24/09/2095") e a procedência vem com letra a
  mais ("Rio Iquiri" → "Rio Iqguiri"). A 1ª versão comparava data por
  IGUALDADE e procedência por SUBSTRING exata, então UM caractere
  errado do scanner bloqueava todo o preenchimento e ainda acusava,
  em vermelho, que o laudo era de outra amostra. É o mesmo modo de
  falha que a migration 309 já tinha documentado para `recebimento`
  — só que `data_coleta`, que é quem BLOQUEIA, nunca ganhou a
  proteção. **Ilegível nunca é contradição**: `aguaLaudoConferirIdentidade`
  passou a devolver TRÊS estados — `divergente` (contradição real:
  dia/mês de outro dia, ano plausível e diferente, procedência de
  outro ponto → bloqueia como sempre), `nao_confirmado` (nada legível
  o bastante; a tela mostra o RECORTE do papel e o técnico libera com
  o olho dele — nunca há botão de escape para `divergente`) e
  `confere` (data E lugar confirmados; ver a regra de 26/12/2026 abaixo). Ano
  implausível (fora de 2015..ano+1) com dia e mês batendo é ruído de
  scanner, não outra amostra; procedência casa por semelhança
  (Levenshtein com tolerância de 1 erro a cada 4 letras, exigindo a
  MAIORIA das palavras significativas do nome — casar uma palavra só
  faria "Rio Acre" bater com qualquer laudo que cite um rio).
  Guarda: 6 testes novos em `tests/agua-laudo-parser.test.js` (18 no
  total), verificado que reprovam a versão antiga.
- **Os recortes da identidade agora são EXIBIDOS.** Eram calculados e
  devolvidos por `aguaLaudoProcessarPdf` desde a Entrega 2 e nenhuma
  tela mostrava — a mesma razão de mostrar o recorte de cada valor
  (só a imagem do papel desempata quando o OCR erra) vale para a
  identificação, e é o que sustenta a liberação manual.
- Sem mudança em `pwa/sw.js`: `agua-laudos.html` é tela de mesa, não
  app de campo.
- Pendente para a Entrega 3: cadastro de template pela mesa (hoje é
  SQL direto), `agua_prazos_analise`, segundo laboratório (estrutura
  já suporta, falta amostra para calibrar).

## Regra do sistema — Água: campo sem sinal e lançamento na mesa (entregas 1 a 5 da revisão, migrations 408, 410, 415, 416, 425 e 426, 26/12/2026)
Objetivo: não perder nem trocar dado. Decisões do dono para as entregas 2 a 5 (26/12/2026): quatro campanhas por ano; CONAMA com parâmetro
faltando = "3 de 6 avaliados", fora do percentual; senha uma vez por sessão, com justificativa só ao mudar valor já gravado; coleta sem GPS,
foto ou medição nunca trava, o app pergunta o motivo.
**App** (regras puras em `js/agua-campo.js`):
- **Abre pelo que está guardado** (sessão, PIN, coletor) e confere a conta por trás; nunca `await db.auth…` antes da primeira tela
  (com a sessão vencida e sem sinal leva 25 s). Conta só é barrada com `ativo` falso numa linha devolvida; resposta vazia não conta.
- **Fila**: `aOfflinePegar` tira da fila só o que está pendente e fora de correção; "enviando" de uma sessão que morreu volta sozinho. Queda de
  rede não é recusa. O envio é `agua_coleta_enviar` (ver Banco); a recusa `agua: texto` vai como está para a pessoa.
- **PIN**: quatro erros livres, depois o teclado espera 1, 2, 5 e 15 minutos (`aPinEspera`, conta em `pin_erros`). Nunca apaga a fila.
- Rascunho por pessoa, com o `uuid` da coleta fixo desde que o formulário abre. Data = dia no aparelho (`aDiaLocal`). A posição é lida com a coleta
  aberta e só vai junto se foi lida no dia da coleta (`agGpsDaColeta`).
- **Número digitado = `type="text" inputmode="decimal"` + `aLerNumero`** (vírgula ou ponto; `NaN` = ilegível, nunca vira vazio), no app e na mesa.
**App, telas (entrega 4)**: quatro abas (Campanha, Histórico, Envio, Perfil) e a coleta em quatro etapas (Local, Medir, Amostra, Conferir).
- `pages/agua-app.html` tem o formulário e o envio; `js/agua-campanha.js`, a tela Campanha, os avisos e as folhas; as contas (campanha, distância,
  preparo, etapa da recusa, motivos) ficam em `js/agua-campo.js`.
- **Etapa nunca trava**: vai e volta por `agIrEtapa`, e o que falta aparece em amarelo em Conferir. Só número ilegível segura no campo.
- **Faltou GPS, foto ou medição**: `agPerguntarFaltas` pergunta em um toque e sempre deixa salvar sem dizer. O do GPS o aparelho preenche.
  Vai em `faltas_motivos` (códigos de `A_FALTAS`; o banco descarta código estranho e motivo do que não faltou, nunca recusa a coleta). A mesa mostra com
  `aFaltasTexto`; o painel público não recebe. Motivo novo = linha em `A_FALTAS`.
- **A posição da tela Campanha não sai do aparelho** (nem é gravada nele) e só é lida depois que a pessoa toca em "Ver o ponto mais perto de mim".
- Nada de `confirm()`: `agPerguntar`/`agFolha`. Folha nova entra no botão voltar por `_agVoltarPara`. Letra a partir de 14 px, toque a partir de 44 px, sem
  rolagem lateral a 320 px (o teste mede todas as telas).
- Passo de guia numa etapa usa `tela: 'tela-form#medir'`.
**Mesa (entrega 5, migration 426)**:
- **Uma ficha só: `js/agua-ficha.js`** (`aguaFichaAbrir`, prefixo `fi-`) lança, confere, corrige, devolve à conferência, exclui e mostra o histórico.
  É janela em Campanha, Mapa e Relatórios (`agua-campanha.html?coleta=<id>`) e coluna em Lançar Laudos e Conferência (`aguaFichaNaColuna`, 27/12/2026).
  Tela nova da Água que mexa em coleta usa ela; peças comuns em `js/agua-lancamento.js`.
- **Conferência e Lançar Laudos = `js/agua-fila.js`** sobre a peça comum: lista estreita, ficha ao lado, aba Números, filtros e coleta aberta no endereço. Cada
  tela só declara a lista, os filtros e a linha. Salvar passa para a seguinte; excluída fica na tela enquanto dá para desfazer; se a lista não atualizar, a ficha
  continua. A lista da Conferência abre por campanha (os laudos de papel são por campanha). Guarda: `tests/agua-fila.test.js`.
- **Tudo que espera resposta guarda a ficha e confere no fim** (`const f = _ficha`; `f === _ficha`): salvar, enviar arquivo, alertas, leitura do
  papel. Nunca reler a janela depois de um `await`. Salvando, a janela não fecha; com algo digitado, pergunta antes.
- **Valor lido do papel é conferido um por um, sem botão de confirmar todos**: o leitor trocou 0,297 por 0,257 com confiança alta. O recorte fica junto do
  campo; valor que já estava gravado nunca é trocado, só comparado.
- **Senha uma vez por sessão** (8 horas no banco, `agua_reauth_valida()`; na aba, `js/reautenticar.js`). **Motivo só ao mudar valor já gravado**, ao tirar de
  completa e ao excluir: quem decide é `_agua_muda_gravado`, e `aguaMudancas` repete a conta para avisar antes. Vai ao banco só o que mudou.
- **Duas pessoas na mesma coleta**: `p_versao` = `atualizado_em` da ficha aberta. `VERSAO_ANTIGA` não grava nada: a ficha mostra o que a outra mudou e devolve o
  que foi digitado.
- **Lote** (`js/agua-lote.js`): um PDF com vários laudos, um por página; `aguaLaudoSugerir` diz de que coleta é cada uma e a pessoa confirma. Cada coleta
  guarda só a página dela (pdf-lib em `js/vendor/`). Fora do lote, PDF de várias páginas pergunta: pode ser um laudo só.
- **Campanha** (`pages/agua-campanha.html`, contas em `js/agua-painel-campanha.js`): a ordem da cabeceira para a foz é a do código da ANA. `data_inicio`, `data_fim` e
  `pontos_previstos` (nulo = todos os ativos) são planejamento: não decidem a campanha de coleta nenhuma. Comparar anos é sempre na mesma época.
- Histórico = `agua_coleta_historico` (quem vê o módulo lê; sem e-mail nem IP). A trilha inteira segue só do super_admin.
- Filtro e aba vão no endereço (`aguaLerEndereco`/`aguaGravarEndereco`); a lista vem antes dos gráficos.
- **Identidade do laudo = data E lugar**, contra todos os pontos: 12 dos 17 dividem rio, então o rio sozinho dá `nao_confirmado`. "Acre",
  "Branco" e "Tarauacá" são rio e nome de município: o lugar é lido fora do trecho "Rio X".
- **"<1"** grava metade do limite na coluna e o limite em `censurados`; o campo mostra "<1" de volta.
- `aguaAlertasAvaliar` devolve `null` quando não deu para conferir (`[]` = nada a conferir): a mesa avisa e pergunta antes de salvar.
- Select de laboratório leva o da própria coleta mesmo inativo (senão salvar o apagaria).
**Banco (410)**:
- **Quem envia do campo é `agua_coleta_enviar(p)`**: grava uma vez por `uuid_cliente`, acha a campanha e só aceita correção de quem coletou enquanto
  a mesa não mexeu (`alterada_mesa_em`). Campo novo do formulário = `A_SYNC_CAMPOS` + a função.
  Para mudar a função, partir da que está em PRODUÇÃO: a 416 a alterou por trechos, e o arquivo da 410 está velho.
- **Coleta, ponto, laboratório, sonda e gabarito só mudam pelas funções** (senha; motivo sempre no cadastro e, na coleta, como dito em Mesa); prazos e limites, só super_admin; tudo na trilha.
  Tabela nova da Água nasce sem UPDATE/DELETE para o cliente e sem nada para `anon` (o painel público usa `agua_publico_*`).
- **Laudo e foto não se trocam nem se apagam**: `aSubirArquivo` põe a impressão digital (SHA-256) no nome. Laudo novo = nova linha em
  `agua_laudo_arquivos`; a mesa mostra as versões e confere o arquivo guardado.
- **[compat]** Aparelho abaixo da versão 54 ainda grava direto: as policies de UPDATE e os gatilhos `trg_*_a_direta` existem só para ele e saem
  quando não houver mais nenhum. A 271 foi substituída: não aplicar.
- Sair da mesa encerra só aquela sessão (`js/layout.js`, `scope: 'local'`): o padrão da biblioteca derruba também o app no celular.
**Campanhas e números (415 e 416)**:
- **São quatro campanhas por ano, duas em cada período de certificação** (semestre; o 1º é jan–jun/2017). Quem diz a campanha é o banco, pela data
  da coleta (`_agua_campanha_da_data`, gatilho; janeiro ainda é a campanha de dezembro). O cliente não manda campanha; `aCampanhaDaData`
  (`js/agua-campo.js`) repete a regra só para mostrar no formulário, e o teste SQL compara as duas em 1.096 dias.
- O nome vem pronto da view: `campanha_nome` ("dez/2026"), `campanha_rotulo` ("20º período, 2ª campanha") e `campanha_mes` para ordenar. Nunca
  montar o nome nem ordenar por `ordem`: ela é a **época do ano** (primeira a quarta), só a régua dos alertas a usa.
- As 450 coletas da planilha têm a campanha fixada na 416 (a planilha tem datas erradas); mudar a data delas não troca a campanha.
- **"Conforme" só com os seis itens medidos.** Sem violação e faltando item = "3 de 6 avaliados", fora do percentual; o percentual é conformes ÷
  (conformes + com violação). Regra na tela, no PDF, no PPTX, no Excel e no público por `aguaConama`, `aguaValorTexto` ("< 1", até quatro
  casas), `aguaIqaTexto` e `aguaCampanhaTexto` (`js/agua-iqa-visual.js`): nunca `toFixed` nem texto próprio numa tela.
- O app baixa a régua só dos 6 parâmetros de campo: com os 22 passaria de 1.000 linhas, e a API corta sem avisar.
- Gráfico de evolução em tela estreita rola dentro do cartão (`rolar: true`) e nasce na campanha mais nova.
**Painel**: cor de texto e grade dos gráficos por `--agv-*` (`js/agua-iqa-visual.js`; só a mesa define, em `css/agua-painel-mesa.css`). No escuro só
Ótima e Péssima mudam de tom. O cartão azul nunca recebe o fundo do tema.
**Service worker, os 7 apps**: a versão nova só entra com TODOS os arquivos do shell, e arquivo do shell não é mais atualizado um a um. Sem subir o
contador o aparelho fica no arquivo antigo: `scripts/versoes-apps.js` (guardrails, item 8) reprova.
Guardas: `tests/agua-campo.test.js` (22; passos comuns em `tests/fixtures/agua-app-passos.js`), `agua-mesa-lancamento` (25) e `agua-campanha-mesa` (16; banco falso em
`tests/fixtures/agua-mesa.js`), `agua-painel-tema` (8), `sw-instalacao`, `agua-laudo-parser` (19),
`agua-campanhas` (4); `bash supabase/tests/agua/local/rodar.sh` (53 + 28 + 15 + 39, Postgres local).

## Regra do sistema — gabarito de laudo e prazo de preservação (Água)
Entrega 3 do plano em `docs/qualidade-agua/plano-leitura-laudo-e-alertas.md`
(migrations 307/308/308b/309), fechando duas das quatro pendências da
Entrega 2 (as outras duas — segundo laboratório, OCR não-SIMD —
continuam sem amostra/necessidade real, registradas como estão).

- **Cadastro de gabarito pela mesa** (aba "Gabaritos de laudo" em
  `pages/agua-pontos.html`): editor de JSON, não calibrador visual —
  medir a posição de cada campo contra um laudo real é trabalho de
  quem está olhando o PDF (como a Entrega 2 fez para o QUILAB); a tela
  cadastra o resultado dessa medição, não faz a medição. Editar (não
  criar) exige reauth + justificativa, mesmo tratamento de
  `agua_atualizar_ponto`/`agua_atualizar_laboratorio` — mudar o
  gabarito muda o que o parser propõe em todo lançamento futuro.
- **Prazo de preservação** (`agua_prazos_analise`, 18 parâmetros do
  Standard Methods 24ª ED — a mesma norma citada no laudo — em tabela,
  nunca código): `agua_prazo_preservacao_alertas(data_coleta,
  data_recebimento, parametros[])` compara o intervalo coleta→
  recebimento contra o prazo de cada parâmetro presente na amostra.
  **Sempre informativo, nunca bloqueia** — estourar o prazo não é
  "resultado errado", é "resultado com validade comprometida", e isso
  tem de ficar registrado, não impedir o lançamento.
- **Recebimento no laboratório é PROXY do início da análise** — este
  laudo não imprime data de análise em si, só coleta e recebimento.
  Aproximação FAVORÁVEL: a análise só pode ocorrer depois do
  recebimento, então o alerta é piso do atraso real, nunca alarme
  inflado. Campo novo: `agua_coletas.data_recebimento_laboratorio`.
- ⚠️ **Recebimento NUNCA entra na trava de identidade.** Validado com
  OCR de verdade: dia/mês saem corretos, mas o ano erra ocasionalmente
  um dígito (mesmo modo de falha da Entrega 2 — "3,17"→"3,47").
  Bloquear autofill por causa desse campo geraria falso bloqueio
  demais. `aguaLaudoExtrairDataPlausivel()` só propõe a data quando o
  ano cai num intervalo plausível (2015 até ano atual+1); fora disso,
  `null` — o texto lido fica só como referência, o técnico digita.
- Guarda: +2 testes em `tests/agua-laudo-parser.test.js` (12 no
  total).
- Sem mudança em `pwa/sw.js`: `agua-pontos.html` e `agua-laudos.html`
  são telas de mesa, não app de campo.

**Filtros da conferência** (`js/agua-conferencia.js`, sobre a peça comum): por onde começar, tipo de problema, campanha, ano, bacia, rio,
município e ponto, tudo sobre a lista já carregada.
- **Filtro COMBINA com a busca e com os outros**, e só oferece o que existe na lista, com a contagem.
- **Tipo de problema é DERIVADO por palavra-chave, nunca gravado** (`AGC_MOTIVO`): `quarentena_motivo` é frase com o valor medido dentro. Coleta com
  dois problemas responde aos dois filtros. Motivo que não casa vira "Outro motivo" e **continua visível**: esconder linha por falta de rótulo
  perderia trabalho de conferência.
- Lista vazia por FILTRO diz outra frase que lista zerada. Guarda: `tests/agua-conferencia-filtros.test.js` (7).

**Exclusão de coleta é LÓGICA** (`excluido_em`/`excluido_por`/
`exclusao_justificativa`, RPC `agua_excluir_coleta`, migration 270),
nunca `DELETE`. `vw_agua_coletas_detalhe` e as `agua_publico_*` já
escondem a excluída; **toda tela que ler a TABELA `agua_coletas` direto
tem de filtrar `.is('excluido_em', null)`** — achado ao excluir as 3
coletas de teste da 2ª campanha de 2026 (migration 355): Conferência e
Laudos liam a tabela sem o filtro e continuariam mostrando/contando as
excluídas. Guarda: `tests/agua-conferencia-filtros.test.js` (o banco
falso devolve uma coleta excluída se a página não pedir o filtro). Excluir e
desfazer ficam na ficha da coleta (`agua_restaurar_coleta`, migration 426).

## Regra do sistema — etiqueta do frasco de amostra (Água, Fase 1 — migration 325)
Impressão térmica Bluetooth portátil, pedida pelo usuário. Plano
completo (requisito de compra da impressora, 5 peças, riscos) em
`docs/qualidade-agua/plano-etiqueta-frasco.md`. **Fase 1 ENTREGUE**
(tudo que não depende da impressora chegar); Fase 2 (transporte
Bluetooth + driver do modelo comprado) fica para quando a impressora
for definida — o requisito de compra já está escrito, nenhuma marca
foi homologada ainda.

- **O código só existe depois do sync** (`codigo_amostra`, trigger da
  migration 273) — mas a etiqueta precisa dele OFFLINE, em campo, e
  DEFINITIVO (o mesmo do laudo, nunca um provisório a reconciliar
  depois). Solução: **reserva de bloco** — `agua_reservar_codigos(qtd)`
  (RPC, migration 325) consome o MESMO contador
  (`agua_coletas_contador`) que o trigger usa, então nunca colide. O
  app guarda os códigos reservados no IndexedDB (store `config`
  reaproveitada, chave `etq_codigos_reservados` — sem bump de schema)
  e só tira um do pool (FIFO) no momento de SALVAR, nunca ao abrir o
  formulário — abandonar a tela não pode "gastar" um código à toa.
- **Buraco na numeração é consequência aceita e DECLARADA**, não bug:
  um código reservado que nunca vira coleta (reservou 20, usou 12)
  deixa `COL-2026-0042` inexistente para sempre — nunca reciclado
  (reciclar abriria dois frascos físicos com o mesmo código). RPC
  `agua_codigos_reservados_pendentes()` lista o que ficou pendente,
  auditável em vez de misterioso (`pages/agua-pontos.html`, aba
  "Etiquetas"). Marcação de uso é AUTOMÁTICA — trigger
  `trg_agua_marcar_codigo_usado` (AFTER, roda depois do BEFORE INSERT
  da 273) —, `js/agua-sync.js` não precisou de nenhuma mudança.
- **Só oferece imprimir quando o código veio do POOL.** Se o coletor
  digitou o código à mão no campo (texto de ajuda: "preencha só se o
  frasco já tiver etiqueta própria"), o overlay de etiqueta nunca abre
  — imprimir a nossa por cima de uma etiqueta que já existe não faz
  sentido. Achado ao escrever o teste: sem essa distinção, TODO
  salvamento (inclusive o de `tests/agua-app-fluxo.test.js`, que
  sempre digita um código) abriria o overlay e bloquearia o clique
  seguinte do teste — a distinção corrigiu o teste E é o comportamento
  certo de produto ao mesmo tempo.
- **Fonte única do desenho: `js/agua-etiqueta.js`** (mesma lição de
  `js/frota-consumo.js`) — canvas raster (40×60 mm, 203 dpi, QR
  desenhado direto dos módulos de `js/qrcode-generator.js`, sem
  `<img>` assíncrona) alimenta o preview na tela, o PDF de N vias
  (`aguaEtiquetaMontarPdfVias`) e o PDF em lote de mesa
  (`aguaEtiquetaMontarPdfLote`) — a MESMA imagem, nunca uma segunda
  implementação em texto vetorial. Isso também é o que vai alimentar o
  bitmap da impressora na Fase 2, sem duplicar o layout de novo.
- **3 pontos de entrada no app** (`pages/agua-app.html`): pós-salvar
  (só quando código veio do pool, acima), card da Fila (reimpressão
  100% offline — código/ponto/coletor já estão no registro local +
  cache de pontos) e detalhe da coleta no Histórico (dados já vêm
  prontos de `vw_agua_coletas_detalhe`). Overlay único
  (`#etiqueta-overlay`), nunca 3 implementações.
- **Mesa** (`pages/agua-pontos.html`, aba nova "Etiquetas"): busca
  coletas já sincronizadas (código/ponto/período) e gera PDF em lote —
  plano B para quando a térmica falha em campo — mais o relatório de
  reservados pendentes acima. Decisão tomada ao codar (diverge do
  plano original, que cogitava `agua-conferencia.html` para o
  relatório): ficou junto do resto de Etiquetas, mais coeso que
  misturar com a tela de conferência de laudo, que é sobre outra
  coisa.
- Config do app ganhou "Etiquetas de amostra": reservar (exige
  conexão), contador de quantos restam offline.
- `pwa/sw.js`: agua v26 → v27 (`js/agua-etiqueta.js` no shell).
  `app-agua/scripts/build-www.mjs` atualizado nas 3 listas.
- Guarda: `tests/agua-etiqueta.test.js` (5 testes — desenho com
  conteúdo real por contagem de pixel preto, pool FIFO sem duplicar,
  salvar com/sem código digitado, reimpressão pela Fila sem rede, e o
  bug real abaixo). A tela de mesa tem teste em `tests/agua-pontos.test.js`.
- **Bug real, achado com a etiqueta impressa de verdade**: o código
  da amostra em fonte fixa (5,5mm bold monoespaçado) era mais largo
  que os 40mm da etiqueta — vazava por baixo/por cima do QR, que
  ficava ao lado. Corrigido com **auto-ajuste de fonte**
  (`_aEtqAjustarFonte`, mede com `ctx.measureText` e reduz até caber —
  nunca um tamanho fixo pra texto de largura variável) e **o QR
  desceu pra baixo do bloco de texto** (nunca mais ao lado — o código
  sozinho já ocupa a largura toda). Etiqueta ganhou também
  **coordenada do ponto cadastrado** (`Coord: lat, lng`, 5 casas —
  não é o GPS do aparelho na hora da coleta, é a coordenada
  autoritativa do cadastro) e o rótulo "Coleta:" na data, pra não
  confundir com a data de impressão. Guarda: 2º teste em
  `tests/agua-etiqueta.test.js` mede a margem direita reservada (tem
  que ficar branca na altura do código — prova que não vaza) e uma
  faixa mais abaixo (tem que ter o QR — prova que ele só mudou de
  lugar, não sumiu).
- **Nome do rio** (`ponto_rio`/`agua_pontos_coleta.rio`) entrou na
  MESMA linha do código ANA (`Rio Acre · ANA 12345678`), não numa
  linha própria — a etiqueta já estava apertada com QR + rodapé fixos
  (ver acima), e uma linha nova custaria altura que não sobra. Some
  sozinho quando o ponto não tem rio cadastrado. Propagado às 4
  superfícies que montam `dados` pra `aguaEtiquetaDesenhar` (pós-
  salvar e Fila em `agua-app.html`, do cache local `ponto.rio`;
  Histórico do app e lote de `agua-pontos.html`, de `ponto_rio` da
  view — que já existia, só não estava no `select`). Guarda: 3º teste
  em `tests/agua-etiqueta.test.js`, comparativo (mais pixel preto com
  `rio` do que sem, e desenha sem quebrar quando falta).
- `pwa/sw.js`: agua v28 → v29.

**Pós-lançamento — ler a etiqueta por câmera em `agua-laudos.html`.**
O QR da etiqueta (acima) só carrega o texto puro do `codigo_amostra` —
não tinha, em nenhuma tela, quem o LESSE de volta. `js/qr-scanner.js`
(novo, genérico — não sabe nada de "coleta"/"laudo", reaproveitável
por qualquer tela que precise ler QR).
- **Quem lê (25/12/2026)**: a API nativa `BarcodeDetector` se ela disser que lê `qr_code` (Android, Mac); senão a **jsQR 1.4.0**
  (`js/vendor/`, Apache-2.0, a mesma do DIMA), baixada na 1ª leitura — vale para Windows, iPhone e Firefox. Sem câmera no
  navegador, `qrScannerSuportado()` é falso e o botão some; a busca manual continua.
- Página nova com leitor = bloco próprio de `Permissions-Policy` no `vercel.json` (`camera=(self)`); o teste reprova sem ele. App
  offline: pôr também a jsQR no `SHELLS`.
- **Escanear abre direto a coleta** (`lzEscanearQR` em
  `agua-laudos.html` chama `abrirLaudo(id)` quando o código bate com
  algo na fila de `aguardando_lab`). Se o código existir mas já tiver
  laudo lançado, a mensagem diz o status real (nunca "não encontrado"
  — são erros diferentes: um é "typo/etiqueta de outra amostra", o
  outro é "alguém já lançou isso").
- **Escopo desta entrega**: só abre a coleta certa por leitura de
  câmera. NÃO é a "trava de identidade" que confronta data/procedência
  do laudo OCR com a coleta (Entrega 2 de
  `docs/qualidade-agua/plano-leitura-laudo-e-alertas.md`) — são coisas
  diferentes que compartilham a palavra "identidade": aquela compara
  dois DOCUMENTOS (laudo × coleta); esta só troca "procurar na
  tabela" por "apontar a câmera".
- ⚠️ **Achado pelo teste, não por leitura**: `await video.play()` em
  alguns navegadores/streams sem track nunca resolve nem rejeita —
  travava a função inteira antes de o loop de detecção começar.
  Corrigido disparando `play()` sem aguardar (dispara e segue pro
  loop; funciona igual numa câmera de verdade, que resolve rápido).
- Guarda: `tests/qr-scanner.test.js` (8; a jsQR lê um QR de verdade
  num vídeo gerado),
  `tests/fixtures/qr-scanner-harness.html` (módulo não depende de
  config.js/Supabase).
- Sem mudança em `pwa/sw.js`: `agua-laudos.html` é tela de mesa, não
  app de campo.
- Pendente, se algum dia fizer sentido: o mesmo botão em
  `agua-conferencia.html` e na busca da aba Etiquetas de
  `agua-pontos.html` — `js/qr-scanner.js` já está pronto pra isso,
  só falta o `<script>` e a chamada em cada página.

**Pós-lançamento — bug real: nome do coletor sempre em branco para
coleta feita pelo app (migration 326).** Achado ao testar a etiqueta
("nome do coletor não aparece"): `agua_coletas.coletor_nome` é uma
coluna de TEXTO LIVRE que **nunca foi preenchida por ninguém** —
conferido em produção, não suposto: das 453 coletas, 450 (série
histórica) não têm `coletor_id` nem `coletor_nome`, e as 3 feitas pelo
app de campo (Fase 3) têm `coletor_id` (é `auth.uid()`) mas
`coletor_nome` sempre NULL. `vw_agua_coletas_detalhe` sempre expôs
`c.coletor_nome` cru, nunca resolveu pelo `coletor_id` — então TODO
lugar que lê esse campo (modal de detalhe da coleta, ficha em PDF, e
agora a etiqueta) mostrava "—" ou ficava em branco pra qualquer coleta
do app, desde que a Fase 3 existe. Não é bug da etiqueta — só foi ela
que tornou o buraco visível.
- Corrigido na view: `coletor_nome` vira `COALESCE(c.coletor_nome,
  u.nome_completo)` via `LEFT JOIN usuarios u ON u.id = c.coletor_id` —
  texto livre antigo tem prioridade (preserva o que um dia possa ter
  sido digitado à mão), nunca o contrário.
- **Segurança**: a view é `security_invoker = true` — o JOIN novo não
  abre nada que não estivesse aberto (a policy `usuarios_auth_select`
  já libera qualquer autenticado a ler nome de qualquer colega, mesmo
  ponto já registrado na seção de passageiros do Frota acima).
  Recriada a partir do `pg_get_viewdef()` REAL de produção, não do
  arquivo de migration 249 local (mesma cautela de sempre — achado de
  drift documentado em `vw_praias_biomonitor`, migration 321).
- **Efeito colateral bom**: a ficha de coleta em PDF
  (`aguaRelMontarPdfColeta`) e o modal de detalhe no Histórico do app
  também ganharam o nome do coletor de graça — liam a mesma view, o
  mesmo bug os afetava, ninguém tinha notado porque "—" não chama
  atenção como um espaço em branco na etiqueta impressa chama.
- Sem mudança em nenhum arquivo web — é fix só de banco
  (`vw_agua_coletas_detalhe`), efeito imediato sem precisar de deploy.

**Pós-lançamento — avisar ANTES de coletar se há código reservado.**
Relato real do usuário: "o botão de imprimir etiqueta não apareceu na
tela onde realizo a coleta". Comportamento CORRETO (sem código
reservado no pool, não há código definitivo pra imprimir — só depois
do sync), mas silencioso: o coletor só descobriria que precisava
reservar em Configurações DEPOIS de salvar, e nem isso — o app
simplesmente não oferecia nada, sem dizer por quê.
- A dica do campo "Código da coleta" (`#f-codigo-dica`) agora avisa
  ANTES, ao abrir o formulário (`atualizarDicaCodigoAmostra()`): com
  pool cheio, diz quantos códigos tem disponíveis; sem pool, diz que a
  etiqueta só sai depois de sincronizar e aponta o caminho
  (Configurações › Etiquetas de amostra).
- O toast pós-salvar também deixou de ser genérico quando não havia
  nada pra imprimir — diz explicitamente "sem código reservado" em vez
  de só silenciar a oferta de etiqueta.
- Guarda: +1 teste em `tests/agua-etiqueta.test.js` (dica muda de
  "sem código reservado" pra "1 código reservado disponível" ao
  reservar).
- `pwa/sw.js`: agua v29 → v30.

## Regra do sistema — etiqueta de ninho, berçário e lote (Biomonitor, migration 328)
Mesmo pedido do frasco da Água ("mesmo modelo"), mas os três objetos
são bem diferentes entre si — plano com o levantamento completo e os
protótipos apresentados antes de codar em
`docs/biomonitor/plano-etiqueta-ninho-bercario.md`.

- **Motor de desenho compartilhado com a Água**: `js/etiqueta-termica.js`
  (novo — extraído de `js/agua-etiqueta.js` nesta entrega, 2º
  consumidor da mesma lição de `js/frota-consumo.js`) tem só o que não
  sabe nada de domínio — canvas na resolução mm×dpi, auto-ajuste de
  fonte (`etqAjustarFonte`), quebra de linha simples (`etqLinhasDeTexto`),
  desenho de QR (`etqDesenharQR`, lê `js/qrcode-generator.js`) e
  montagem de PDF a partir de PNGs (`etqMontarPdfDePngs`/
  `etqBaixarPdf`, jsPDF vendorizado). `js/agua-etiqueta.js` teve a API
  pública mantida intacta (nenhuma das 12 telas/testes que a usam
  mudou) e passou a chamar essas peças por baixo. `js/biomonitor-
  etiqueta.js` (novo) só tem os TRÊS layouts do Biomonitor.
- **Achado que mudou o desenho, antes de codar**: `numero_ninho` já
  nasce no CLIENTE, na hora do cadastro (`bioGerarNumeroNinho`,
  100% offline, sem trigger de banco) — diferente do
  `codigo_amostra` da Água, o ninho NUNCA precisou de reserva de
  código. Berçário é cadastro raro e sem concorrência de campo (1 em
  produção) — resolvido com uma SEQUENCE simples, sem a complexidade
  de pool/reserva da Água.
- **`bercarios.codigo`** (migration 328): berçário não tinha
  identificador curto algum, só `nome` (texto livre) — o QR da placa
  precisa de algo pra CARREGAR e, se a leitura falhar (sol forte, tela
  suja), algo pra DIGITAR à mão; um uuid não serve pra isso. Trigger
  `bio_gerar_codigo_bercario()` gera `BERC-NN` (`SEQUENCE
  bercarios_codigo_seq`, sem ano no prefixo — molde de `BIOEQ-AAAA-NNNN`
  simplificado), com backfill dos berçários já existentes e a mesma
  trava de segurança de sempre (`REVOKE ALL ... FROM PUBLIC, anon,
  authenticated` — função só deve rodar via trigger). `vw_bercarios_
  resumo` recriada com `codigo` sempre AO FINAL da lista de colunas
  (a partir do `pg_get_viewdef()` real de produção, não do arquivo de
  migration local — mesma cautela da 321).
- **Três layouts, três decisões de produto diferentes** (confirmadas
  com o usuário via protótipo antes de codar):
  - **Ninho — adesivo QR pequeno (30×54mm — cresceu de 30×40mm num
    pedido pós-lançamento, ver abaixo), NUNCA substitui a placa
    manuscrita.** Ninho fica exposto ao sol/chuva na praia por até
    ~160 dias (jabuti/muçuã) — a placa física já resolve durabilidade;
    o adesivo só acelera abrir o registro escaneando em vez de
    digitar o número. Código + praia + monitor + data/hora de
    cadastro + QR — a ficha COMPLETA (ovos, condições, fotos...)
    continua sendo o "PDF completo" (`bioGerarPDFCampo`/`js/biomonitor-
    relatorio-ninho.js`, já existente — a etiqueta não duplica isso).
  - **Berçário — placa completa (40×60mm), ambiente controlado.**
    Estrutura fixa, mesma lógica da etiqueta de frasco: estático (tipo,
    capacidade, responsável, UC) + QR. **Nunca imprime número que muda
    todo dia (ocupação atual)** — isso já é `vw_bercarios_resumo` ao
    vivo; o rodapé só diz "escaneie o QR acima" pra ver.
  - **Lote — etiqueta de balde/bandeja (40×60mm)**, presa dentro do
    berçário pra não confundir levas de ninhos diferentes no mesmo
    tanque: origem (ninho), espécie, quantidade de entrada, data — e
    um campo MANUSCRITO "Vivos hoje: ___" (mesma razão do campo
    "Preservação" da etiqueta de frasco — esse número muda a cada
    visita, imprimir um valor fixo o tornaria mentira no dia seguinte).
    QR carrega `lote_id` (uuid — preferido o `server_id`, pós-sync;
    sem sync ainda, cai no `uuid_cliente`, nunca bloqueia campo).
- **Nome do berçário é texto livre, sem limite de tamanho** — o
  auto-ajuste de fonte sozinho não bastava (achado pelo teste: no
  tamanho mínimo, um nome de 60+ caracteres ainda vazava a largura
  útil da placa). `bioEtiquetaBercarioDesenhar` quebra em até 2 linhas
  no tamanho mínimo antes de aceitar o vazamento, com reticências se
  sobrar uma 3ª linha — nunca deixa o texto sair da placa impressa.

**Pós-lançamento — praia, monitor e data/hora de cadastro na etiqueta
de ninho.** Pedido explícito do usuário: a etiqueta (que só tinha
código+QR) precisava dizer quem registrou, onde e quando, sem abrir o
app. `BIO_ETIQUETA_NINHO_MM` cresceu de 30×40mm para 30×54mm (a altura
é a que sobra pra imprimir em rolo contínuo; a largura de 30mm não
muda — é a mesma bobina). `bioAbrirEtiquetaNinho(n)` passa
`praia`(`praia_atual_nome ?? praia_nome`, mesmo fallback de
`bioNinhoCardInner`)/`monitor_nome`/`criado_em` — os três já vêm no
objeto `n` sem select novo, sempre presentes (`monitor_nome` é
carimbado em `_local:true` na criação offline; `criado_em` é gravado
no instante do cadastro, nunca a data de encontro do ninho, que é
`data_encontro`).
- **Truncamento, não quebra de linha** — diferente do nome do
  berçário (placa de 40mm, cabe 2 linhas), a etiqueta de ninho tem só
  30mm de largura: `_bioEtqLinhaTruncada` primeiro encolhe a fonte
  (`etqAjustarFonte`) e, se ainda não couber no tamanho mínimo, corta
  caractere a caractere até caber com "…" no final — nunca deixa
  praia/monitor vazarem a largura da etiqueta.
- Guarda: `tests/biomonitor-etiqueta.test.js` ganhou 3 testes (nova
  dimensão com conteúdo real, comparação com/sem os campos novos, e o
  caso de praia com nome extremamente longo truncando sem vazar).
- `pwa/sw.js`: biomonitor v49 → v50.
- **Overlay único no app** (`#bio-etq-overlay`, `js/biomonitor-
  quelonios.js`), reaproveitando o chrome visual de `#bio-qr-overlay`
  (`.bio-qr-overlay`/`.bio-qr-card`/`.bio-qr-fechar`, já existente) —
  mesmo padrão de `abrirEtiquetaOverlay` em `pages/agua-app.html`, só
  que um overlay serve os TRÊS tipos (`_bioEtqAbrir` guarda qual
  função de desenho/PDF usar). Botão "Etiqueta" entra no card do ninho
  (ao lado de "Gerar PDF") e por lote no histórico de ninhos do
  berçário (`tela-detalhe-lote`) — cada lote sua própria etiqueta,
  nunca uma por berçário (um berçário pode ter vários lotes ativos ao
  mesmo tempo, de ninhos diferentes). Placa do berçário é ação de
  MESA, não de campo — botão "Imprimir placa" em `admin-biomonitor.html`
  (aba Berçários), baixa o PDF direto (mesa não precisa do fluxo de
  compartilhamento mobile).
- **`compartilharArquivo`/`js/vendor/jspdf-2.5.2.umd.min.js` entram no
  shell offline do Biomonitor** (diferente da mesa, que carrega jsPDF
  por CDN como já fazia `js/biomonitor-relatorio-ninho.js`): a
  etiqueta usa o MESMO motor que a Água, cujo `etqCarregarJsPDF()`
  aponta pro arquivo vendorizado (`../js/vendor/jspdf-2.5.2.umd.min.js`,
  caminho relativo que resolve certo tanto em `pages/biomonitor.html`
  quanto na raiz do app nativo) — sem vendorizar, o APK abriria o
  overlay mas travaria ao tentar montar o PDF, offline ou não (caminho
  relativo local, nunca alcançaria a internet). `app-biomonitor/
  scripts/build-www.mjs` ganhou `mkdirSync(join(WWW, 'js/vendor'))` e a
  cópia do arquivo (transpilado, mesmo padrão do `app-agua`), nas 3
  listas de sanidade.
- Guarda: `tests/biomonitor-etiqueta.test.js` (8 testes) — os 3
  desenhos com conteúdo real por contagem de pixel, o caso do nome
  comprido (mesma técnica de margem-direita-tem-que-ficar-branca de
  `tests/agua-etiqueta.test.js`, medindo só a ALTURA da linha do nome —
  medir desde y=0 pega a faixa preta do cabeçalho e dá falso positivo,
  erro real cometido ao escrever este teste), e o overlay do app
  (abre com o número certo, ninho sem número nenhum não abre nada pra
  imprimir).
- `pwa/sw.js`: biomonitor v47 → v48 (`js/etiqueta-termica.js`,
  `js/biomonitor-etiqueta.js` e `js/vendor/jspdf-2.5.2.umd.min.js` no
  shell); agua sem mudança de versão (só o arquivo interno mudou, API
  idêntica).

**Achado real, relatado pelo usuário logo após o deploy**: a barra de
ações do card do ninho (`.bio-nfc-acoes`) era `display:flex` sem
`flex-wrap`. Com status `encontrado`/`transferido` + `status_validacao
='em_correcao'`, o card mostra até 6 botões ao mesmo tempo (Corrigir,
+Transferência, Eclosão, Visita, Gerar PDF, Etiqueta) — o 6º (o botão
novo) estourava a largura do card em tela de celular, em vez de
encolher ou quebrar linha. Corrigido com `flex-wrap:wrap` +
`.bio-nfc-acoes .bio-btn-sm { flex:1 1 auto; min-width:84px }`: acima
de 4 botões, a barra passa a ocupar 2 linhas em vez de vazar. Guarda:
teste novo em `tests/biomonitor-etiqueta.test.js` que renderiza o
card com os 6 botões numa viewport de celular (390px) e mede
`scrollWidth - clientWidth` do card — confirmado que reprova sem o
`flex-wrap` (regressão de propósito, revertendo o CSS antes de rodar).
`pwa/sw.js`: biomonitor v48 → v49.

## Regra do sistema — guias de introdução e treinamento (migration 327)
Interface de treinamento do sistema. Fonte ÚNICA: `js/guia-app.js` +
`css/guia-app.css` — nenhuma página desenha overlay de guia, navegação
de passos, destaque de elemento ou marcação de "já visto" (mesma lição
de `js/frota-consumo.js`). A página só declara CONTEÚDO
(`js/agua-guias.js`, app de campo; `js/ajuda/agua.js`, telas de
mesa) e chama `guiaDefinir`/`guiaAutoDefinir`.

- **NADA bloqueia.** Todo guia é dispensável, todo passo tem "Pular",
  Esc fecha. Treinamento não é gate — diferente do aceite de LGPD, e
  pela mesma razão que "nada pode impedir o trabalho de campo".
- **Conteúdo no CÓDIGO, não no banco**: precisa abrir offline no
  primeiro dia, em aparelho que nunca sincronizou. `lgpd_documentos` é
  para documento com valor jurídico e aceite versionado; guia não é
  isso. Se um dia a SEMA quiser editar sem deploy, a migração é
  aditiva (tabela + cache, com o código como fallback — molde de
  `js/lgpd-campo.js`).
- **Um conteúdo só serve de cartilha E de tour.** Passo com `alvo`
  vira destaque sobre o elemento real quando ele está VISÍVEL, e
  cartão de texto quando não está — é o que permite ler o mesmo guia
  em Configurações e dentro da tela. ⚠️ Achado pelo teste: a 1ª versão
  PULAVA passo de alvo invisível, e o guia "Fazer uma coleta" (todos
  os passos no formulário) ficava VAZIO fora dele e se marcava como
  concluído sem exibir nada. Só passo `soTour: true` é pulado.
- **`aoTrocarTela` nunca abre o formulário cru** (`tela-form` só é
  montada por `abrirFormulario`, com estado zerado) — ali o passo cai
  no cartão de texto, que é o certo.
- **Entrada na mesa é o botão "Ajuda" da topbar** (`js/layout.js`),
  que nasce ESCONDIDO e só aparece onde há catálogo — as 45 páginas
  ganham o ponto de entrada sem exibir botão inerte. `guiaAutoDefinir`
  espera a topbar surgir (o layout é injetado dentro do init
  assíncrono da página), o que deixa uma linha por página.
- **Registro de capacitação** (migration 327, `capacitacao_conclusoes`,
  transversal — `escopo` = 'agua-app'/'agua-mesa'/…, módulo derivado do
  prefixo): grava local primeiro e sincroniza depois; falha de envio
  fica na fila e retenta, nunca interrompe nada (fail-open). RLS só do
  próprio titular; o relatório da gestão passa por
  `capacitacao_relatorio` (SECURITY DEFINER, whitelist no RETURNS
  TABLE, acesso por `pode_ver` — nunca `perfil = '...'`). Tela: aba
  "Capacitação" em `agua-pontos.html`. ROPA: TRAT-020. App novo não
  precisa de migration — só passa a gravar com o escopo dele.
- **Modo treinamento** (app de campo, Configurações): o fluxo inteiro
  sem nada chegar ao sistema. A coleta de treino NUNCA entra no store
  `registros` do IndexedDB — o isolamento não depende de um `if` no
  sync — e NUNCA consome código do pool reservado (código gasto não
  volta à numeração); a etiqueta sai com o código `TREINO`, jamais um
  real. Faixa amarela fixa em todas as telas (irmã das telas, sem
  `transform` em ancestral — mesma regra da barra do app Frota).
- Guardas: `tests/agua-guia.test.js` (16) e `tests/agua-guia-mesa.test.js`
  (9). O segundo varre as 5 telas de mesa cobrando que nenhum
  identificador global seja declarado duas vezes — foi assim que se
  achou `const AGUA_STATUS_LABEL` duplicado entre
  `js/agua-laudo-kpis.js` e o inline de `pages/agua-laudos.html`, que
  quebrava o PARSE e deixava a página de Laudos SEM RENDERIZAR NADA
  (introduzido em #337, corrigido aqui — o da página virou
  `LZ_STATUS_FRASE`). Mesma armadilha do `let db` já documentada.
- `pwa/sw.js`: agua 30 → 33; frota 105 → 106 (`js/layout.js` e
  `css/global.css` estão no shell do Frota). `app-agua/scripts/
  build-www.mjs` atualizado nas 3 listas + cópia do CSS.
- Plano e o levantamento por trás das escolhas:
  `docs/qualidade-agua/plano-treinamento.md`.

**Extensão ao app Biomonitor** (`pages/biomonitor.html`, mesmo motor,
conteúdo próprio em `js/biomonitor-guias.js`, escopo `biomonitor-app`):
11 guias (primeiros passos, antes de ir a campo, registrar ninho,
visita, transferência, eclosão, berçário/soltura, ocorrência,
equipamentos, Abertos×Histórico×Fila, modo treinamento), botão "Ajuda
desta tela" em 11 cabeçalhos, 4 verbetes "?" nos campos mais confusos
(número do ninho, GPS, postura estimada, anomalia). Entrada em
Configurações › Ajuda e treinamento, junto do botão Modo treinamento.

- **O modo treinamento aqui NÃO podia copiar o desenho da Água.** O
  app da Água tem UM ponto de gravação (`salvarRegistro`); o Biomonitor
  tem 15+, espalhados por um fluxo aninhado (ninho → visita →
  transferência → eclosão → berçário → soltura → biometria →
  ocorrência → equipamento) — marcar "não gravar" em cada call site
  seria fácil de esquecer um. Desenho adotado em vez disso: **banco
  IndexedDB inteiro separado** (`siguc_biomonitor_treino_v1`, MESMO
  schema do real), escolhido num ÚNICO ponto —
  `bioOfflineInit()` (`js/biomonitor-offline.js`) — que decide qual
  banco abrir lendo `localStorage['siguc_bio_modo_treinamento']`.
  Nenhum dos 15+ `bioOfflineSalvar*`/`bioOfflineListar*` nem nenhuma
  das chamadas em `js/biomonitor-quelonios.js`/
  `js/biomonitor-equipamentos.js` precisou ser tocado — todas já
  passam por `bioOfflineInit()`, então todas passaram a operar no
  banco de treino automaticamente, LEITURA e ESCRITA, o que é o que
  permite treinar o ciclo completo (visitar/transferir/eclodir o MESMO
  ninho de treino depois de criado, porque a tela "Abertos" volta a
  encontrá-lo no mesmo banco isolado).
- ⚠️ **A fonte da verdade do flag é `localStorage`, nunca o
  IndexedDB.** `bioOfflineInit()` precisa saber qual banco abrir ANTES
  de conseguir ler qualquer coisa — se o flag morasse dentro de um dos
  dois bancos, decidir qual abrir dependeria de já ter aberto um deles
  (referência circular). `localStorage` não tem esse problema.
- **Segunda camada, independente da primeira**: `bioSyncTudo()`
  (`js/biomonitor-sync.js`) recusa rodar com o treino ligado, ANTES de
  checar `_bioSyncEmAndamento`/`navigator.onLine`. Mesmo que a primeira
  camada falhasse por algum motivo, o banco de treino nunca seria
  sincronizado — e mesmo que o guard do sync falhasse, o treino nunca
  teria chegado ao banco real. As duas se sustentam sozinhas; nenhuma
  depende da outra pra a garantia valer.
- **Upload de foto está coberto de graça**: as 9 fotos de coleta só
  sobem ao Storage de DENTRO dos `bioSync*` (nunca no momento de
  salvar) — guardar `bioSyncTudo()` já impede a foto de treino de subir,
  sem precisar de um guard próprio.
- **Ativar o treino SEMEIA os caches de referência** (praias,
  berçários, equipamentos — dado público do grupo, não pessoal) do
  banco real para o de treino, ANTES de virar a chave — senão o
  coletor abriria o treino sem nenhuma praia pra escolher. Cópia num
  sentido só (real → treino); nunca o inverso.
- **Desativar APAGA o banco de treino inteiro**
  (`indexedDB.deleteDatabase`) — nunca deixa lixo crescendo num
  aparelho de campo; reativar depois recria do zero.
- Guarda: `tests/biomonitor-guia.test.js` (12 testes) — os mais
  importantes percorrem o ciclo completo em treino (ninho salvo e
  ainda visível na mesma sessão), confirmam que o banco REAL fica vazio
  mesmo com o treino ativo, e que nem `bioSyncTudo()` explícito nem o
  auto-sync disparado por `bioEntrarNaHome()` tocam nenhuma das
  tabelas que os 12 uploaders gravam — mesmo com um cliente Supabase
  que conta toda chamada. ⚠️ Achado ao escrever o teste, não bug do
  app: `bioSyncTudo()` é chamado por `bioEntrarNaHome()` em
  fire-and-forget (sem `await`) — o teste precisa esperar
  `_bioSyncEmAndamento` voltar a `false` antes de zerar os contadores,
  senão uma chamada tardia do sync LEGÍTIMO (treino ainda desligado
  nesse instante) vaza pro período que o teste de isolamento mede.
- `pwa/sw.js`: biomonitor 41 → 42 (`js/guia-app.js`,
  `js/biomonitor-guias.js`, `css/guia-app.css` no shell).
  `app-biomonitor/scripts/build-www.mjs` atualizado nas 3 listas
  (copiar+transpilar, sanidade, verificação de operadores ES2021) +
  cópia do CSS.

**Pós-lançamento — entrada mais visível + faixa de treino
inconfundível.** Achado real do usuário testando em produção: a
entrada do treinamento só existia em Configurações (texto numa lista)
e a faixa de treino, fina e sem ícone, passava despercebida. As duas
correções entraram no motor compartilhado (`js/guia-app.js` +
`css/guia-app.css`), então valem para os dois apps de graça.

- **Botão flutuante persistente** (`guiaBotaoFlutuante()`): círculo
  com o ícone de ajuda, sempre visível acima da barra de abas (nunca
  só na Home), com flutuação suave e um anel pulsante enquanto
  `guiaAlgumConcluido()` for falso — some sozinho assim que a pessoa
  abre o primeiro guia, sem precisar de uma segunda chave de "já
  visto" no localStorage. Um balão de fala ("Precisa de ajuda? Toque
  aqui!") aparece junto na primeira vez e fecha sozinho em 6s ou ao
  tocar em qualquer lugar — reforço temporário, não um segundo convite
  pra dispensar.
- **Posição depende da altura da barra de abas, que varia por app** —
  `--guia-fab-bottom` entra como variável da PÁGINA (fallback do
  `var()`, nunca declarada no módulo — mesma regra de `--guia-cor` e
  de `--pin-cor` em `css/pin-baralho.css`), calculada a partir do
  `--nav-h`/`--bio-nav-h` de cada app.
- **Some junto com o overlay do guia** (`body.guia-aberto .guia-fab`):
  sem isso ficaria visível (só sem clique, porque o overlay intercepta
  o toque) atrás do tour em modo transparente (destaque sobre
  elemento real), o que confundia mais do que ajudava.
- **Visibilidade segue a mesma regra de sempre**: cada app já tinha um
  critério de "é tela de bloqueio?" pra esconder nav/faixa
  institucional (`mostrarTela`/`bioMostrarTela`) — o botão flutuante
  só ganhou mais uma linha nesse MESMO critério
  (`guiaBotaoFlutuanteVisivel`), não um crivo próprio.
- **Faixa de treino**: de uma linha de texto fina (32px) pra um bloco
  com ícone pulsante, texto em duas linhas e fundo de listras
  diagonais animadas (`repeating-linear-gradient` com
  `background-position` animado) — o mesmo padrão visual de "ambiente
  de teste" usado por ferramentas de deploy. Ícone e bloco de texto
  (`.treino-faixa-icone`/`.treino-faixa-texto`) são regra ÚNICA em
  `css/guia-app.css`; só cor de fundo, listras e botão continuam por
  app (a cor de alerta é `--alerta`/`--bio-alerta`, próprias de cada
  design system).
- **Moldura em volta da tela inteira** (`body.modo-treino::after` /
  `body.bio-modo-treino::after`, `box-shadow: inset ... 3px`): reforço
  que não depende de olhar pro topo da tela — mesmo rolando um
  formulário longo, a moldura (fixa, `position:fixed;inset:0`) segue
  visível nas bordas. Nunca cobre nada (`pointer-events:none`).
- `prefers-reduced-motion` desliga a flutuação do botão, o pulso do
  anel, o balão e as listras animadas — a moldura e o texto continuam.
- Guarda: +4 testes em `tests/agua-guia.test.js` e +3 em
  `tests/biomonitor-guia.test.js` (botão visível/escondido conforme a
  tela, abre a central de guias, balão aparece e some ao clicar,
  faixa com ícone e moldura aplicada). ⚠️ O botão flutua sem parar via
  CSS — os testes de clique precisam de
  `page.emulateMedia({ reducedMotion: 'reduce' })` antes, senão o
  Playwright nunca considera o alvo "estável" pra clicar (o elemento
  está de fato se movendo o tempo todo).
- `pwa/sw.js`: agua 33 → 34, biomonitor 42 → 43 (só `js/guia-app.js` e
  `css/guia-app.css` mudaram — já estavam nos dois shells, nenhuma
  lista nova).

**Pós-lançamento — botão "Sair" do modo treinamento maior e mais
contrastado.** Relato real do usuário testando em produção: o botão
"Sair" da faixa era pequeno (26px, fundo quase transparente) demais
sobre o fundo já listrado, difícil de mirar e de enxergar como
clicável. Correção no motor compartilhado: `.treino-faixa-sair`
(`css/guia-app.css`) — alvo de toque 36px (bem acima do mínimo de
24px do projeto), fundo sólido `rgba(0,0,0,.34)` em vez de `.2`, ícone
de X junto do texto "Sair" (mais área clicável sem precisar de texto
maior). Cada app só define a COR do botão (a de alerta diverge pouco
entre eles); formato/tamanho é regra única, mesma lição do ícone/texto
da faixa. A faixa cresceu de 46px para 54px pra acomodar o botão maior
sem espremer — as 4 reservas de `padding-top` (`.tela`/`.bio-tela` nas
duas apps + a extra do `#tela-home` do Biomonitor) subiram junto.
Guarda: +1 teste por app (`boundingBox()` do botão ≥34×34px, clique de
verdade desliga a faixa). `pwa/sw.js`: agua 34 → 35, biomonitor 43 → 44.

**Pós-lançamento — bug real: `env(safe-area-inset-top)` no padding
ERRADO, faixa colada atrás do relógio do Android.** Segundo relato do
mesmo usuário, com screenshot: o ícone/texto/botão da faixa nasciam a
9px do topo FÍSICO da tela, atrás do relógio e dos ícones de
sinal/bateria do Android. Causa raiz, não suposição: `padding: 9px
14px calc(9px + env(safe-area-inset-top, 0px))` é shorthand de TRÊS
valores (`top | left-right | bottom`) — a correção de notch tinha ido
pro padding de BAIXO, não pro de CIMA, que é o lado que precisa de
folga num elemento `position:fixed;top:0`. Achado ao reler o próprio
CSS depois do screenshot, não por teste (nenhum teste media o valor
antes, só a existência/visibilidade da faixa).
- **Duas causas, duas correções.** Mesmo corrigindo o lado, sobrava o
  problema de fundo: **Android não reporta `env(safe-area-inset-top)`
  de forma confiável** mesmo em tela cheia (`viewport-fit=cover` já
  estava lá) — o valor real observado era 0. `max(28px, calc(9px +
  env(safe-area-inset-top, 0px)))` no padding-top resolve os dois
  regimes: piso fixo de 28px quando o navegador devolve 0 (Android, o
  caso medido), e cresce sozinho num notch de iOS que reporte valor
  maior — nunca um `env()` sozinho de novo neste elemento.
- **A reserva de espaço abaixo da faixa (`padding-top` de
  `.tela`/`.bio-tela`) tem que espelhar a MESMA fórmula**, não um
  número solto — senão diverge silenciosamente do que a faixa
  realmente ocupa (sub ou sobra de espaço) toda vez que a fórmula da
  faixa mudar. As 4 reservas (Água + as 3 do Biomonitor, que usa
  `var(--bio-treino-h, ...)`) foram reescritas com o mesmo
  `max(28px, calc(9px + env(...)))` mais a parte fixa de baixo/
  conteúdo (45px), em vez de reincidir no número mágico.
- **Conferido com `env(safe-area-inset-top)` real do Chromium**
  (headless não simula status bar do Android, então a medida foi por
  `getComputedStyle`, não por screenshot comparando com o relato) —
  `paddingTop` passou de `9px` pra `28px`, altura total da faixa 73px.
- Guarda: +1 teste por app trava `paddingTop >= 28` mesmo com
  `env(safe-area-inset-top)` em 0 (que é como o Chromium do CI sempre
  reporta, então o piso é o que garante a passagem — sem o `max()` o
  teste reprovaria).
- `pwa/sw.js`: agua 35 → 41, biomonitor 44 → 47 (números pulam porque
  outra sessão mesclou 6 PRs de faixa institucional/nav no meio —
  version bump combinado no merge, não perdido).

## Regra do sistema — ajuda da tela nas telas de mesa (25/12/2026, em fases)
Plano, fases e regras de texto em `docs/ajuda/plano.md` (solução B, escolhida pelo dono; primeiro acesso = convite dispensável).
- **`js/ajuda.js` (`SigucAjuda`) carregado pelo `layout.js`**; o botão Ajuda só aparece em tela que está em `TELAS`. Conteúdo em
  `js/ajuda/<grupo>.js`, baixado ao abrir; glossário único em `js/ajuda/geral.js`. Tela nova = linha em `TELAS` + entrada no grupo.
- **O guia nunca grava**: passo só clica em botão que ABRE algo (`dentro.abrir`); o de salvar é só destacado. `tests/ajuda.test.js`
  reprova passo que clique em salvar/enviar/resolver e `alvo` que não existe na tela. **Tela mudou ⇒ conferir o guia dela.**
- "Me mostre" explica (abre a janela e a fecha ao sair); "Fazer comigo" deixa a tela viva e avança quando a pessoa age.
  Mecânica no motor `js/guia-app.js`, só com `cat.balao` — os apps de campo não usam.
- **Esc com guia aberto é só do guia**: `js/janelas.js` cede a vez por `guiaEstaAberto()`. Antes fechava o formulário de trás.
- Quem vê: tela = a que está no menu da pessoa; guia com `nivel: 'editar'` some para quem só visualiza. Progresso e convite por
  pessoa no aparelho; conclusão em `capacitacao_conclusoes`, escopo `<módulo>-mesa` (sem migration).
- Passos nas telas em colunas usam `SigucAjuda.pecas` (`aba`, `ficha`, `nova`, `salvar`), que também aproxima a aba escondida na faixa do celular.
- **Tela que é aba de outra (iframe `?embed=1`)**: botão da aba com `data-ajuda-tela="<tela>"` e entrada em `DENTRO` (`js/ajuda.js`). A gaveta
  mostra a ajuda da aba aberta; o guia abre a aba em tela inteira, porque dentro do iframe o destaque sairia do lugar.
- Guia cuja tarefa depende de um botão leva `requer: '<seletor>'`: sem o botão na tela, o guia some.
- `acao: 'clique'` nunca com alvo amplo (o mapa inteiro): qualquer zoom avançaria o guia. Lista `<select>` usa `acao: 'escrever'`.
- **Apps de campo e Portal (fase 5, 25/12/2026)**: motor no modo antigo (sem `cat.balao`), conteúdo em `js/<app>-guias.js` (brigada, frota, socio,
  projeto-campo, portal). O guia nunca troca de tela (apagaria o formulário). Frota: `modos` por perfil, remontado em `montarBarraNav`.
  `js/guia-app.js`/`css/guia-app.css` agora estão em TODOS os shells: mudou o motor ⇒ subir os 6 contadores de `pwa/sw.js` (4 APKs).
  Arquivo novo de guia entra no `SHELLS` e no `build-www.mjs` do app. Guarda: `tests/ajuda-campo.test.js`.
- `tests/ajuda-telas.test.js` percorre todo guia na página real (4 larguras/temas) e reprova qualquer gravação. Tela nova entra lá.
- **Toda tela de mesa tem ajuda** (fase 4, 25/12/2026); `tests/ajuda.test.js` reprova tela nova sem conteúdo. Exceção: `brigadas.html` (nenhuma
  tela leva até ela). A Água veio do catálogo antigo (`js/agua-guias-mesa.js`, apagado) com os MESMOS slugs: não renomear, a aba Capacitação
  de `agua-pontos.html` lê os títulos por `SigucAjuda.guiasDoEscopo('agua', 'agua-mesa')`.

## Regra do sistema — Pulso da Equipe (migrations 447 e 449, 28/12/2026)
Questionário curto e anônimo aberto por QR Code, vindo do DIMA (mesmo autor). Plano, decisões do dono e contas em `docs/pulso/plano.md`.
- **Anonimato, que nunca muda**: `pulso_respostas` não tem pessoa, data nem hora — **não acrescentar coluna que identifique**. Resultado só com
  5 respostas **e** encerrado (`_pulso_liberado` é a única conta disso); com resultado, não reabre. Setor com menos de 5 entra em "Demais setores" e o
  banco evita que ele apareça por diferença (`_pulso_por_setor`). **Nunca devolver nem exportar resposta individual.**
- Nenhuma tabela `pulso_*` tem policy nem GRANT: tudo por função. O visitante só executa `pulso_publico_ciclo` e `pulso_publico_responder`.
- **Quem vê** (`_pulso_papel`): **cada setor só o dele; só o Super Admin vê todos** (decisão do dono). O setor é o de quem criou, gravado na hora
  (`pulso_ciclos.setor_id`), e não muda se a pessoa mudar. Quem é só do setor lê, mostra o QR, baixa e repete; mudar e encerrar é de quem criou e de até
  5 convidados (o Super Admin encerra, reabre e convida, mas não muda perguntas). **A página do QR diz, antes de responder, quem vai ver o resultado**:
  mudou quem vê, muda `js/pulso-responder.js` junto, e nunca para questionário que já tem resposta. Evolução mostra um setor por vez.
- Módulo `pulso`, grupo Principal, aberto a todos os perfis de mesa. Brigadista, monitor e motorista respondem pelo QR, sem tela.
- Perguntas são dado do questionário (`pulso_ciclos.perguntas`) e travam, com título e prazo, na 1ª resposta. A `chave` liga a mesma pergunta de um mês ao outro.
- Página do QR (`pages/pulso-responder.html`, `js/pulso-responder.js` sobre `js/pagina-qr.js`): pública, sem supabase-js nem registro de uso; no aparelho fica só um número sorteado.
  Os rótulos da escala são os mesmos de `js/pulso.js` (o teste confere).
- Mesa: `js/pulso-tela.js` (lista e ficha na peça comum), `pulso-editar.js`, `pulso-exportar.js`; QR em tela cheia por `js/qr-projetar.js` e arquivos por
  `js/baixar-arquivo.js`, os dois comuns com a lista de presença. Todo arquivo baixado sai de `pulso_exportar`,
  que registra em `pulso_exportacoes`. No PDF, `ctx.linhaModulo` é obrigatório: sem ele o timbre comum escreve "Qualidade da Água".
- Área clara dentro de janela (`.mesa-ov`): a `.mesa-claro` vai num elemento de DENTRO; na mesma tag, o tema escuro vence e o texto some.
- Aviso de convite no sino: `sistema` / `pulso_convite` (`meta.pulso_id`). LGPD: TRAT-027.

## Regra do sistema — Painel de Tarefas (migrations 448 a 452, 457 e 458, 28 e 29/12/2026)
Tarefas entre pessoas da equipe, vindo do DIMA (mesmo autor). Plano, decisões do dono e etapas em `docs/tarefas/plano.md`.
- Nenhuma tabela `tarefa*` tem policy nem GRANT: tudo por função, e o visitante não executa nenhuma. **Quem vê** = `_tarefa_papel_com` (`_tarefa_papel` é o atalho) e **de quem é a vez**
  = `_tarefa_vez`, as únicas contas disso; a tela só desenha o que `tarefas_lista` e `tarefa_detalhe` devolvem (`pode`, `vez`), nunca decide.
- **Cada setor vê só as dele; só o Super Admin vê todas**, também as restritas (decisão do dono). O setor é o de quem faz; a chefia vê também o que fica abaixo.
  O colega do setor (`setor`) e o Super Admin (`super`) **só leem e comentam**: mudar é de quem criou, de quem faz e da chefia; o Super Admin só decide se quem
  criou saiu ou passou de 10 dias úteis sem responder (`admin`). Restrita: nem o setor nem a chefia. Passa tarefa: mesmo setor; para outro, só a chefia (`_tarefa_passa`).
- A situação só muda por `tarefa_situacao` (quem faz entrega, quem criou aprova). Editar manda `versao`. Nada se apaga (`ativo = false`).
- Módulo `tarefas` aberto a todos os perfis de mesa desde a 449 (o visualizador só vê; campo e gente de fora, `sem_acesso`).
- Assunto novo ligado à tarefa: check de `tarefas.assunto_tipo`, `tarefa_assuntos` (SECURITY INVOKER de propósito: título só para quem pode ler) e `TAR_ASSUNTO`.
- Arquivos no bucket privado `tarefas-anexos/<tarefa>/`; os tipos aceitos são os mesmos em `TAR_ARQUIVOS` (o teste confere).
- Mesa: `js/tarefas.js` (regras puras), `tarefas-tela.js` (lista, ficha, quadro na peça comum) e `tarefas-form.js`. Aviso no sino: `sistema` / `tarefa_*`
  (`meta.tarefa_id`). LGPD: TRAT-028. As tarefas dos projetos do Mapa (`mapa_projeto_tarefas`) seguem à parte até a etapa 5.
- `frota-tarefas.html` não é daqui: são os avisos da Frota, e no menu se chama "Avisos do transporte".
- **Campos por tipo**: `tarefa_tipos.campos` descreve o que o tipo pede e `tarefas.dados` guarda; `_tarefa_dados` confere e a tela desenha dali (`tfCampoTipo`).
  Tipo novo com campo é linha na tabela, sem mudar a tela. `tarefas.origem_id` liga a atividade à que a gerou.
- **Reunião é uma tarefa `tipo = 'reuniao'`** (450): quem organiza é o único responsável, quem foi chamado é `observador` com `resposta`, e pode ser de qualquer
  setor. `a_fazer` quer dizer marcada; só conclui (com o que foi decidido), reabre ou cancela. Hora sempre a do Acre (`dados.dia/hora/ate`, UTC-5). Remarcar
  pede motivo e zera as respostas. Lembretes no sino por `_tarefa_lembrar`, cron `tarefas-lembretes`, a cada 5 minutos. Fica fora do Quadro; aparece na Agenda.
- **Lista de presença** (451 e 457), nas nove colunas do modelo de papel da SEMA: uma por reunião, abre 15 minutos antes e fecha 2 horas depois. Página `pages/presenca.html`
  (`js/presenca-assinar.js`), sem conta: o visitante só executa `presenca_publica` e `presenca_publica_assinar`.
  - **Cor, idade e gênero ficam ao lado do nome só de quem autorizou o compartilhamento** (decisão do dono; o CHECK `presenca_perfil_so_autorizado` garante). De quem não autorizou, a
    resposta vai para `presenca_perfis`, sem nome, hora nem ligação com a assinatura: **não acrescentar coluna que ligue os dois**. Só soma nos totais com a lista fechada e 5 ou mais.
  - Cada um desses dados por pessoa sai só no arquivo, nunca na tela. `presenca_exportar` já não devolve contato nem perfil de quem não autorizou: a tela não esconde, não recebe.
  - Menor de 18 conta como "não". A autorização nunca vem marcada, nem para quem tem conta (o resto vem preenchido). O perfil vem ligado; quem organiza desliga em reunião interna.
  - PDF, Excel e folha em branco em `js/tarefas-presenca.js`; o pé da folha usa o endereço de Configurações. As opções são as mesmas nas duas telas e no banco (o teste confere).
  - Textos com versão (`presenca_autorizacoes`, `presenca_termos`) não se editam: texto novo é linha nova. Contato na tela só para quem organiza e a chefia.
- **Uma tela só, "Tarefas e Reuniões"** (`pages/tarefas.html`, decisão do dono, 29/12/2026), com quatro abas: Tarefas, Agenda, Reuniões, Comunicados. Lista e Quadro são dois jeitos de ver a aba
  Tarefas (`TF.modo`; no endereço, `?ver=quadro`). Quatro abas é o que cabe no celular sem rolar: parte nova entra dentro de uma delas. Ir para uma aba é `tfIr`; abrir uma ficha de
  outra aba é `tfAbrirNaLista`. O que muda em Tarefas marca `RE.velho`, e o painel relê quando a aba abre.
- **Painel de reuniões** (458, aba Reuniões, sem módulo próprio: usa `tarefas`; o filtro "pede atenção" é `?pede=`), nenhuma tabela nova. `reunioes_painel()` manda uma linha por reunião, **sem nome**
  (a pessoa vira um número que só vale naquela chamada), e a tela faz as contas (`js/reunioes.js`, prefixo `reu`; tela `re`; arquivo em `js/reunioes-relatorio.js`).
  - Quais reuniões entram e em quais a pessoa vê o público = `_reunioes_visiveis`, única conta disso. Chamado de outro setor não entra: seria um pedaço do outro setor.
  - **Gênero, cor e idade só por `reunioes_publico`**: chefia (do setor que chefia) e Super Admin, já somados e com a trava de 5. Nunca mandar por reunião para a tela somar. Cis e
    trans não saem dali nem aparecem na ficha, só no arquivo da lista.
  - Reunião em que ninguém assinou fica fora do comparecimento, nunca 0%.
  - Projeto da reunião = campo `projeto` do tipo `reuniao`; projeto novo é opção nova em `tarefa_tipos.campos`, sem mudar a tela. Encerrada muda por `reuniao_projeto`.
  - Lotação escrita à mão vira setor em `_presenca_lotacao`. As sugestões vão para a página pública: lugar escrito por menos de 3 pessoas não entra nelas.
- **Comunicados** (452): a chefia envia ao próprio setor, o Super Admin a todos. Enviado não muda; corrigir é outro, ligado por `retifica_id`. Ciência só na plataforma.
- Mesa das partes novas: `js/tarefas-reuniao.js` (`tr`: ficha, presença, agenda), `js/tarefas-presenca.js` (`tr`: arquivos da lista) e `js/tarefas-comunicados.js` (`tc`). Sino: `reuniao_*` e `comunicado_*`.
  LGPD: TRAT-029 (presença) e TRAT-030 (comunicados). Aviso por e-mail não existe ainda (etapa 4): quem é de fora recebe o convite copiado por quem organiza.
- Ícone só da mesa entra em `js/layout.js`, não em `js/config.js` (que está nos apps de campo e pede versão nova de todos).

## Regra do sistema — Chamados de TI (migrations 466, 469, 472 e 474, 29/12/2026)
Pedido de suporte à TI, do pedido à confirmação de quem pediu, ligado aos equipamentos. Decisões do dono e etapas em `docs/chamados/plano.md`.
- **REPOSITÓRIO PÚBLICO: pessoa, plaqueta e planilha reais só no banco.** Ideias do GLPI, do Snipe-IT e do Frappe Helpdesk; nenhum código deles (GPL e AGPL).
- Nenhuma tabela (`chamado*`, `ti_equip*`) tem policy ou GRANT: tudo por função, erro `chamado: texto`. As únicas contas são `_ch_papel` (quem vê), `_ch_vez` (de quem é a vez), `_ch_prazos`
  (os dois prazos) e `chamado_detalhe.pode`; a tela só desenha.
- **Todos pedem; só atendem o responsável pela DITEC, o substituto dele e o Super Admin** (decisão do dono). É a conta de `_ch_ti`: quem ocupa o cargo da unidade dona do módulo (`modulo_unidades`). Estar lotado lá
  ou ter "editar" no módulo não basta. Mudou de divisão = trocar a linha, nunca a função. Sem responsável, o aviso vai ao Super Admin (`_ch_plantao`).
- `visualizar` no módulo **abre** chamado, também para brigadista; de fora, só o pesquisador externo. A anotação interna e a foto dela, só quem atende.
- Menu: Administrativo › Tecnologia da Informação (Solicitar chamado e Chamados de TI).
- **Prazo só conta no expediente** (`chamado_expediente`, sem feriado nacional) e para enquanto depende de quem pediu, de peça ou da assistência. A resposta de quem pediu faz voltar sozinho.
- **Equipamento novo passa pela chefia do setor**; a TI só vê depois. Setor sem chefe: sobe até achar um; sem nenhum, o Super Admin. O pedido da própria chefia já entra aprovado.
- **`ti_equipamentos` é a ficha técnica, não um segundo patrimônio**: com `bem_id`, nome, série, plaqueta, setor e responsável são lidos de `pat_bens` na hora. `_ch_sincronizar` traz o que é de informática e liga pela
  plaqueta ou pela série o que a TI já tinha. Valor, nota e fornecedor nunca saem por aqui, e quem procura pelo número vê o que é, nunca com quem está.
- Planilha: a conferência não grava; o que já existe só recebe campo vazio. Procurar por linha dentro do laço passou do tempo limite (20 s em 500 linhas): os índices são montados uma vez.
- **QR Code** (469): o adesivo abre `pages/chamado-qr.html` (`js/chamado-qr.js`, prefixo `cq`, sobre `js/pagina-qr.js`), sem conta. O visitante só executa as quatro `chamado_publico_*`.
  - O adesivo da TI leva um código sorteado (`ti_equipamentos.qr`, `?e=`); o do Patrimônio (`?bem=SEMA-…`) também serve. **Plaqueta e série não valem sem conta**: daria para varrer o cadastro. A página diz só o tipo e o número.
  - Quem pede sem conta não é `solicitante_id`: é `chamados.nome`, com `origem = 'qr'`, e `de_fora` nas mensagens e no histórico. Não recebe aviso; acompanha por `chamados.acompanhar` (`?c=`), que não mostra nome, telefone
    nem anotação interna e vale até 30 dias depois de encerrado. Limites no banco: 3 abertos por equipamento, 30 por hora, 40 mensagens. No aparelho fica só o código do link.
  - Sem foto na página sem conta: visitante não grava no Storage.
- **Painel** (472, aba Painel, só quem atende): `chamados_painel()` manda uma linha por chamado, **sem quem pediu**, e a tela faz as contas (`js/chamados-painel.js`, prefixo `chp`; tela e arquivo em `-tela.js` e
  `-relatorio.js`). O tempo é medido pelo gatilho `_ch_medir` quando acontece e fica gravado: nunca recalcular na leitura.
  - "Chegaram" vale pelo dia do pedido; prazo, tempo e nota, pelo dia em que ficou pronto. "Pede atenção" não olha o período. Menos de 5 = "3 de 4", nunca porcentagem. Tempo = mediana.
  - Peças de painel com números (cartão, barras, colunas, barra dividida) = `js/painel-pecas.js`; no PDF, `js/painel-pdf.js`; estilo em `css/reunioes.css`. São as mesmas do Painel de reuniões: painel novo usa essas.
- **Vida do equipamento (474)**, em `js/chamados-vida.js` (prefixo `chv`):
  - **Um conserto, um registro**: `pat_consertos` para o que está no Patrimônio, `ti_consertos` para o que só a TI tem; `_ch_conserto` lê os dois. A TI registra a saída (dentro de "Avisar que parou") e a volta, e o gestor é
    avisado. Se quem manda é o gestor, o chamado aberto para sozinho. Mudou a regra do conserto = `_pat_conserto_abrir`/`_fechar`, que servem aos dois lados.
  - "Em conserto" nunca se marca à mão. Com ficha no Patrimônio, a situação vem de lá; a TI só diz "Fora de uso".
  - **Computador, notebook, servidor, celular (e "outro" de informática) só têm baixa depois que a TI confirma que os dados foram apagados** (`_ch_dados`, a única conta). Furto e extravio não esperam. Alguém recebeu o bem
    depois: a confirmação não vale mais. O gestor pede por `pat_dados_pedir`, que abre um chamado (`chamados.para = 'dados'`).
  - Equipamento novo: a TI escolhe entre os livres (`_ch_livre`) e o bem só muda de mãos pelo termo do Patrimônio (`_ch_entrega` diz em que pé está). O que só a TI tem muda na hora.
  - Garantia: aviso no sino 60 dias antes, uma vez por data (`garantia_avisada`). Garantia, conserto e dados não vão para quem pediu; o custo do conserto de um bem só se lê no Patrimônio.
- Folha de etiquetas = `js/etiqueta-bem.js` (`etb`), a mesma do Patrimônio. Ler com a câmera = `js/qr-scanner.js`; `chmLerCodigo` diz o que o QR lido quer dizer.
- Telas: `js/chamados.js` (regras puras, prefixo `chm`), `-tela.js`, `-abrir.js` e `-equipamentos.js` (`che`). `?abrir=1&numero=` vem de Meus bens. Sino: `sistema` / `chamado_*`. Rotina `chamados-rotina`. LGPD: TRAT-032.
- Guardas: `bash supabase/tests/chamados/local/rodar.sh` (341), `tests/chamados.test.js` (43), `tests/chamados-vida.test.js` (21), `tests/chamado-qr.test.js` (18), `tests/chamados-painel.test.js` (25). `rodar.sh --exemplo` refaz `tests/fixtures/chamados.json`.

## Regra do sistema — Patrimônio (migrations 463, 467, 470 e 473, 29/12/2026)
Bens da SEMA ligados aos projetos, vindo do DIMA (mesmo autor). Plano, decisões do dono e etapas em `docs/patrimonio/plano.md`.
- **REPOSITÓRIO PÚBLICO: nota, valor, fornecedor, série e nome reais só no banco.** Os testes usam dado inventado.
- Nenhuma tabela `pat_*` nem `projetos_institucionais` tem policy ou GRANT: tudo por função, erro `patrimonio: texto`. **Quem vê** = `_pat_papel` e **quem vê valor** =
  `_pat_ve_valor`, as únicas contas disso; a tela só desenha o que `pat_dados` e `pat_bem` devolvem (`pode`).
- Gestor = nível `editar` no módulo `patrimonio` (credenciamento feito pelo Super Admin). Corrigir valor, corrigir quem pagou e anular = `_pat_chefia`.
- **Bem em uso tem responsável, e vice-versa** (CHECK). O responsável só muda por termo aceito (`pat_termo_decidir`) ou devolução (`pat_devolver`), os dois com a senha digitada nos
  últimos 5 minutos: na tela, `reautenticar({ sempre: true })`. O gestor nunca aceita por outra pessoa nem recebe o próprio bem. O aceite leva a impressão digital do termo lido.
- **Quem pagou × quem usa** = `pat_vinculos.papel` (`comprado` | `usado`). A ligação é com o código do item, porque a planilha do ASL é trocada inteira.
- **O que falta cadastrar** sai de `_pat_plano()` (itens com `fa_itens.gera_bem` e subitens de equipamento do ASL), nunca de conta na tela. Projeto novo = linha em
  `projetos_institucionais`; com plano próprio dentro do Sigabio, também um ramo em `_pat_plano` e `pat_itens`.
- Total de projeto = `patSoma`: bem comprado por outro projeto fica fora da soma. A relação de um projeto não leva nome de pessoa; a etiqueta não leva nome nem valor.
- Bucket privado `patrimonio`, `<id da entrada ou do bem>/<uuid>`. Nota e fotos sobem antes, na pasta da entrada; o id nasce no navegador e repetir o envio não duplica.
- Telas: `pages/patrimonio.html` (`js/patrimonio-tela.js`, `-entrada.js`, `-arquivos.js`, regras puras em `js/patrimonio.js`) e `pages/meus-bens.html` (`js/patrimonio-meus.js`, prefixo `pam`).
  Dentro do Fundo Amazônia (aba Bens) e do ASL: `js/patrimonio-projeto.js`; sem acesso ou sem rede, a tela do projeto continua inteira.
- **Equipamento dos módulos aponta para o bem** (467): `bem_id` em `frota_veiculos`, `biomonitor_equipamentos`, `equipamentos_brigada` e `agua_equipamentos`. O gestor separa
  (`pat_bens.modulo`; veículo já nasce separado para a Frota) e quem cuida do módulo completa na tela dele. Os quatro cadastros são lidos por uma visão só, `pat_registros`.
  - **O que é do bem vem do bem**: marca, modelo, série e data da compra são copiados por gatilho (`_pat_registro_antes`) a cada gravação. A tela trava esses campos (`pmoCampos`); mudar é na
    ficha do bem. Coluna nova que venha do bem entra no gatilho e em `PMO_VEM`.
  - **Quem está com o bem agora** = retirada aberta no Biomonitor ou viagem em andamento (`pat_registros.com`); quem responde é quem aceitou o termo. Nesses dois casos não se recebe de volta.
  - Cada unidade é um bem: linha de brigada com 5 unidades vira 5 linhas. O valor da compra fica só no Patrimônio (a tabela da brigada é lida por todos).
  - Telas dos módulos: `js/patrimonio-modulo.js` (`pmo`), que some sem erro se o banco não responder. Módulo novo com equipamento = ramo na visão, em `_pat_modulo_tabela`, no gatilho e em `PAT_MODULO`.
- **Ocorrência, conserto e baixa (470)**: `pat_bens.situacao` só ganhou `baixado` (final). Furtado, no conserto e com baixa pedida saem de `pat_ocorrencias`, `pat_consertos` e `pat_baixas`:
  nunca criar outra situação para isso. **O que impede de mexer num bem agora = `_pat_preso`** (termo, conserto, baixa pedida, bem sumido); função nova que mova bem chama ela.
  - Registra ocorrência = `_pat_avisa` (gestor, quem responde, quem edita o módulo dele). Uma aberta por bem. Furto só vai para baixa com número e arquivo do boletim.
  - **Baixa = duas pessoas**: o gestor pede (`pat_baixa_pedir`), a chefia decide com a senha (`pat_baixa_decidir`), nunca quem pediu nem quem responde pelo bem; a tabela também recusa.
    O bem baixado conta como ficha e como compra do projeto, vale zero, e só `pat_bem_reaver` o traz de volta.
  - Baixa aqui = baixado no módulo (`_pat_modulo_marcar`). No módulo, cadastro com ficha não é baixado direto (`pmoSemBaixa`). **Gravação que venha de celular nunca dá erro por isso**: o gatilho mantém
    "baixado" em silêncio. Conserto de veículo é na Frota.
  - Lista nova que leia `pat_bens` exclui `anulado` **e** `baixado` (a 470 já trocou nos Chamados de TI).
  - Relato, boletim e fotos (`pat_arquivos.tipo = 'documento'`) não saem para colega de setor nem para quem acompanha o projeto; por isso o histórico nunca leva o relato.
  - **Computador e celular**: a baixa espera a TI confirmar que os dados foram apagados, e a TI também registra conserto (474, ver Chamados de TI).
  - Telas: `js/patrimonio-aviso.js` (`pav`: registrar e completar, em qualquer tela) e `js/patrimonio-baixa.js` (`pab`: gestor e chefia).
- **Inventário (473)**: o gestor abre, a lista fica como estava naquele dia e **só a comissão confere** (2 a 10 pessoas; a primeira preside). Quem responde pelo bem não confere o próprio. Um bem não fica em
  dois inventários ao mesmo tempo.
  - **O que já se sabe onde está = `_pat_ausentes`** (conserto, viagem, empréstimo, furto avisado, baixa pedida), única conta disso: não conta como falta. Motivo novo entra nela.
  - Leitura vale pela hora em que foi feita: a mais nova vence, reenviar não duplica, e uma recusada não segura as outras (`pat_inventario_conferir` devolve só as que não entraram).
  - **Só na última assinatura a ficha muda** (`_pat_inv_concluir`): lugar e estado, e só se o cadastro ainda diz o que dizia na conferência; o que não foi achado vira extravio (se já tinha defeito aberto, é
    a mesma ocorrência que muda de tipo). A assinatura leva a impressão digital do resultado (`_pat_inv_hash`); reabrir derruba todas.
  - Achado sem ficha se resolve de três jeitos: cadastrar (`pat_entrada` com `achado` na linha), ligar a uma ficha ou dizer que não é patrimônio.
  - Tela `pages/patrimonio-inventario.html` (`js/patrimonio-conferir.js`, `pcf`), feita para o celular: cada leitura fica no aparelho (IndexedDB `siguc_inventario`, por pessoa) até o banco confirmar. Contas
    e aba em `js/patrimonio-inventario.js` (`pin`); PDF e planilha, sem valor, em `js/patrimonio-inventario-arquivos.js`. A posição do celular não é lida.
  - Câmera que lê um atrás do outro = `qrScannerSeguido` (`js/qr-scanner.js`, que está no app da Pesquisa: mudou, sobe `VERSOES.pesquisa`).
- Avisos no sino: `sistema` / `patrimonio_*` (termo, prazo, devolução e resposta levam a Meus bens; `patrimonio_inventario`, ao inventário; o resto, à ficha). Rotina diária `patrimonio-lembretes`. LGPD: TRAT-031.
- Guardas: `bash supabase/tests/patrimonio/local/rodar.sh` (423), `tests/patrimonio.test.js` (35), `tests/patrimonio-modulos.test.js` (20), `tests/patrimonio-baixa.test.js` (29) e `tests/patrimonio-inventario.test.js` (38). `rodar.sh --exemplo` refaz os dados de `tests/fixtures/patrimonio.json`.

## Regra do sistema — Todos os projetos (migration 481, 02/01/2027)
O painel e a ficha dos projetos da Secretaria. Decisões do dono e etapas (contratos vêm depois) em `docs/projetos/plano.md`. Não confundir com os projetos do Mapa das UCs (`projetos_analise`, `projeto_*`, `pj`): aqui é tudo `prj`.
- **REPOSITÓRIO PÚBLICO: valor, documento e nome reais só no banco.** Os testes usam dado inventado.
- **A lista é uma só: `projetos_institucionais`** (a do Patrimônio). Encerrar num lado vale no outro, e o campo "Projeto" das reuniões é refeito por gatilho, também quando o nome muda. Projeto novo nunca pede programação.
- Nenhuma tabela `prj_*` tem policy nem GRANT: tudo por função, erro `projetos: texto`. **Quem vê o quê = `_prj_papel`** (gere | cuida | ler | resumo), a única conta disso. `resumo` é toda a equipe de mesa: nome, vigência,
  setor, responsável e andamento. Valor, entrega, prazo, documento e histórico não saem do banco para ela.
- **Cada projeto se mede do seu jeito** (`medida`): entregas ou metas do ano, as duas em `prj_itens` (meta tem `ano`). Trava na primeira cadastrada. Meta `concluida` = cumprida por nós; `certificada` = o financiador confirmou.
- **Fundo Amazônia e ASL só são lidos** (`_prj_andamento`, `_prj_prazos_abertos`), e só para quem abre a tela deles. Nunca copiar número nem avisar prazo deles por aqui.
- **Barra = o que já foi concluído.** O que não diz isso (ASL) fica sem barra.
- Avisos por `prj_rotina` (diária): prazo e entrega a 60, 30, 7 e 1 dia, vencido por quatro semanas; fim do projeto a 120, 60 e 30. Subtipos `prj_*`, com `projeto_codigo`.
- Quem cuida ou acompanha um projeto vê os bens dele no Patrimônio (`_pat_escopo`).
- Tela: `js/projetos.js` (contas e frases puras) e `js/projetos-tela.js`. Bucket privado `projetos`, `<código>/<uuid>.ext`. LGPD: TRAT-034.
- Guardas: `bash supabase/tests/projetos/local/rodar.sh` (114), `tests/projetos.test.js` (28). `rodar.sh --exemplo` refaz `tests/fixtures/projetos.json`.

## Regra do sistema — Contratos (migrations 484, 485, 487 e 489, 02/01/2027)
`pages/contratos.html` (Administrativo › Contratos): todo contrato da Secretaria, com vigência, saldo, entregas, gestor e fiscal. Decisões do dono e etapas em `docs/projetos/plano.md`.
- **REPOSITÓRIO PÚBLICO: número, empresa, valor e nome reais só no banco.** Os testes usam dados inventados. CPF de contratado não se registra.
- Nenhuma tabela `ct_*` tem policy nem GRANT: tudo por função, erro `contratos: texto`. **Quem vê o quê = `_ct_papel`** (gere | cuida | ler | resumo), a única conta disso. `resumo` é toda a equipe: lista, vigência, saldo e nome de
  gestor e fiscal; item controlado em reais vai só em porcentagem. Valor, preço, entrega, documento e histórico não saem do banco para ela.
- **Quem gere**: Super Admin e até duas pessoas escolhidas por ele (`ct_cuidador`). A chefia da DAF e a da Secretaria leem tudo.
- **Uma lista só.** Contrato de terceirização é o MESMO registro do Quadro de pessoal (`terc_contratos`, mesmo `id`): dois gatilhos levam a mudança de um lado ao outro, e `pg_trigger_depth` evita a volta. Coluna nova que seja do contrato entra nos
  dois. Postos, salário e custo continuam só lá. O aviso de vencimento sai só por aqui (a 484 tirou do `_pes_renova`).
- **Três tipos**: `consumo` (saldo), `mensal` (não deixar vencer) e `unica` (prazo de entrega). Usado, saldo, ritmo e quando acaba = `_ct_itens`, só no banco; a tela só faz a frase.
- **`usado_antes` nulo quer dizer "ninguém informou"**: o saldo é "no máximo" e não há previsão. Nunca tratar como zero.
- Entrega acima do saldo é recusada; o acréscimo entra antes, pelo termo. O id da entrega nasce no navegador (repetir não duplica). Entrega não se apaga: anula-se, com motivo.
- Valor, vigência e quem paga, depois de informados, só mudam com motivo; com entrega registrada, valor, quantidade e quem paga, só a chefia da DAF, a da Secretaria e o Super Admin.
- Quem paga (`quem_paga`) usa os códigos de `projetos_institucionais` e `sema`. A ficha do projeto leva a `contratos.html?projeto=`.
- **Execução (485)**, com a ficha em `js/contratos-execucao.js` (prefixo `cex`):
  - **Prazo, quantidade, valor e reajuste mudam por termo** (`ct_termo`). `ct_salvar` e `ct_item_salvar` só corrigem erro de digitação. Só o último termo se anula.
  - **Limite e prazo máximo = `_ct_limite`**, com os números de `ct_regras`, que são referência até a DAF ou a chefia conferir. Passar deles não é proibido: pede a justificativa. Período novo não gasta o limite; acréscimo e redução não se compensam.
  - **Recebido e pago = `_ct_dinheiro`**. `a_pagar` sai nulo quando um dos lados não é conhecido por inteiro: a tela diz o que falta, nunca compara pela metade. `pago_antes` vale até `pago_ate`, e só soma pagamento de depois.
  - **Pagamento é do EMPENHO** (`0000000000/0000`, com o ano, como no SICAF). O relatório é lido no navegador pelo leitor do Fundo Amazônia (`js/contratos-sicaf.js`, prefixo `cts`) e só o que é de empenho ligado a contrato vai para o
    banco. **Nunca guardar o nome do credor nem o histórico**: o relatório traz diária e folha. O que o Fundo Amazônia já leu aparece sozinho (`_ct_pagos`).
  - **Mês a mês**: só mês que acabou, cobrado a partir do mês em que o contrato entrou aqui. Corrigir guarda a linha de antes.
  - Passo novo da prorrogação = `_ct_passos` e `CTR_PASSOS` (o teste compara).
- Avisos por `ct_rotina` (diária): vigência a 120, 60 e 30 dias (com o que falta para prorrogar) e vencido por quatro semanas; saldo que acaba mais de 30 dias antes do contrato; entrega única atrasada; mês por conferir; prazo de problema.
  Subtipos `ct_*`, com `contrato_id`.
- Planilha (`js/contratos-planilha.js`, prefixo `ctp`, baixada no clique) usa o leitor de `js/pessoal-planilha.js`; `ct_importar` grava todos ou nenhum, e o que já existe só recebe o que está vazio.
- Tela: `js/contratos.js` (frases puras, prefixo `ctr`) e `js/contratos-tela.js`. Bucket privado `contratos`, `<id>/<uuid>.ext`. LGPD: TRAT-036.
- **Ligações (487)**:
  - **Combustível é o MESMO contrato da Frota** (`frota_contratos_combustivel`, mesmo `id`, `ct_contratos.combustivel`), com gatilhos nos dois sentidos, como a terceirização. Tem um item só, em reais, do valor do contrato, e o
    uso é a soma dos abastecimentos validados, feita só em `_ct_movimentos`. `saldo_atual` da Frota é conta: nunca gravar. Cadastra-se num lado ou no outro; depois do primeiro uso, prazo, valor e encerramento só em Contratos.
    Da Frota são a fonte de recurso e as observações. O abastecimento não diz o combustível nos carros flex, por isso não há conta por litro de cada um.
  - **Bem nasce da entrega**: item com `vira_bem` (ligado sozinho na entrega única que não é reforma). O fiscal registra a entrega, o gestor do patrimônio é avisado e a entrada abre preenchida (`patEntrada`, 4º parâmetro).
    `pat_entradas` guarda contrato e entrega; `pat_bens.contrato_item_id`, o item. O que falta = `_ct_entrega_bens`, a única conta disso. Entrega com ficha não se anula. O gestor do patrimônio abre a nota da entrega, e nada mais.
  - **Contratos do projeto** = `_ct_do_projeto`, na ficha do projeto. O pago de um projeto, quando mais de um paga o contrato, sai do empenho (`_ct_pago_por`); pagamento que não diz de quem é deixa a conta "incompleta", e isso é dito.
  - **Relatório** (`js/contratos-relatorio.js`, prefixo `crl`, baixado no clique): PDF e Excel, de todos ou de quem paga, e a ficha de um contrato. Tudo sai de `ct_exportar`, que só leva o que a pessoa vê por inteiro e registra quem
    baixou (`ct_exportacoes`). Total incompleto leva `*` ou `**`, com a explicação embaixo; o teste confere que a lista de pagamentos fecha com o pago do banco.
- **Portal nacional de contratações (489)**: `scripts/contratos_portal.py` (toda segunda-feira, `contratos-portal.yml`) pergunta ao PNCP o que a Secretaria publicou (CNPJ do Estado, unidade 23) e guarda em `ct_portal`. Nada vira cadastro
  sozinho: a pessoa confere em "Portal nacional" (`js/contratos-portal.js`, prefixo `cpo`) e `ct_portal_trazer` passa pela mesma `ct_importar` da planilha.
  - **O portal não tem termo aditivo**: o vencido pela data de lá só entra com a data nova, dita por quem traz. Mudou lá depois de trazido, o cadastro daqui não muda.
  - O que já está aqui = `_ct_portal_contrato` (trazido, ou mesmo número com o mesmo CNPJ ou a mesma empresa); quantos esperam = `_ct_portal_esperam`. Únicas contas disso.
  - Item só entra quando o que a empresa ganhou na compra soma o valor do contrato: o portal liga item à compra, não ao contrato. Quantidade errada daria saldo errado.
  - O registro do GitHub é público: o script só escreve quantidades. CPF não é guardado. Enviar o script de um ramo roda a consulta sem gravar.
- Guardas: `bash supabase/tests/contratos/local/rodar.sh` (327), `tests/contratos.test.js` (38), `tests/contratos-execucao.test.js` (39), `tests/contratos-ligacoes.test.js` (28), `tests/contratos-portal.test.js` (19) e `python scripts/contratos_portal.py --autoteste`. `rodar.sh --exemplo` refaz `tests/fixtures/contratos.json`; `--exemplo-ligacoes`, `contratos-ligacoes.json`.

## Regra do sistema — Quadro de pessoal (migrations 482, 483 e 488, 02/01/2027)
`pages/quadro-pessoal.html` (Administrativo › Gestão de Pessoas): todos que trabalham na Secretaria, com ou sem conta, e o vínculo de cada um. Plano e as 8 decisões do dono em `docs/pessoal/plano.md`.
- **REPOSITÓRIO PÚBLICO: nome, CPF, salário, empresa, contrato e portaria reais só no banco.** Os testes usam dados inventados.
- Nenhuma tabela (`servidores`, `servidor_*`, `terc_*`, `pessoal_*`) tem policy ou GRANT: tudo por função, erro `pessoal: texto`.
- **Quem vê = `_pes_escopo`, única conta disso, pelo CARGO (titular ou substituto de hoje), nunca pelo perfil**: Super Admin, secretário e adjunto veem todos; diretor, a própria diretoria e o que fica abaixo; o diretor acima do setor dono
  do módulo (DIGEP, em `modulo_unidades`) vê todos. O menu lê `pessoal_nivel()` por `minhas_permissoes`; credenciamento não vale para este módulo.
- **Quem cadastra**: Super Admin e até duas pessoas da DIGEP escolhidas por ele (`pessoal_cadastrador`), que passam a ver tudo. Saiu do setor, perde o acesso sozinha.
- **Uma pessoa, uma linha em `servidores`.** Quem tem conta aparece sem ninguém cadastrar, e a linha nasce na primeira gravação com o MESMO id da conta. Nome, função, setor e foto dela são lidos da conta; a lotação segue em
  `usuario_lotacoes`, que dá acesso. Brigadista e monitor ficam nos módulos deles. Ganhou conta = ligar (`servidor_conta`), nunca cadastrar de novo.
- **Vínculo com data, um por vez** (`servidor_vinculos`); mudar fecha o anterior na véspera. O que cada tipo pede é dado (`servidor_vinculo_tipos.campos`): tipo ou campo novo é linha na tabela, sem mudar a tela.
  `obr` não salva sem; `cobra` salva e fica na lista do que falta.
- **Chefia sem portaria salva e é cobrada no alto da lista.** Quem chefia se registra na Estrutura Organizacional; a portaria, o símbolo e a gratificação, aqui (`servidor_funcoes`). `cargos.simbolo` e `cargo_ocupacoes.portaria` ficam
  sempre vazios (CHECK): são tabelas lidas por qualquer conta.
- **Salário e custo são do posto do contrato, com data**: reajuste é linha nova; correção usa a mesma data, pede motivo e guarda o valor errado. Salário de efetivo e de comissionado não se registra (decisão do dono).
- **Símbolos de cargo em comissão e faixas do auxílio dos efetivos = `servidor_simbolos`**, com valor e data; nenhum valor no código. Lei nova ou reajuste é linha com data nova, pela tela ("Cargos da lei"). Os que valem
  a partir de 06/01/2027 foram conferidos com a Lei Complementar nº 528/2027. **Sem valor na lei é `valor` nulo com a nota, nunca o valor antigo**: é o caso das funções de confiança (FCPE), cujo anexo a lei trocou. Fontes em `docs/pessoal/plano.md`.
- **Efetivo, empregado público (CLT, do antigo IGESAC) ou cedido em cargo em comissão continua com o vínculo dele**: o cargo é `servidor_funcoes` com `especie = 'comissao'`, e a ficha nunca mostra o salário do cargo. Faixa do auxílio: uma por vez, nome e valor da tabela.
- **Planilha lê duas tabelas, juntas ou separadas: contratos e pessoas.** Os contratos entram antes (`pessoal_importar_contratos`, todos ou nenhum), para cada pessoa achar o posto. "015/2024" e "15/2024" são o mesmo contrato (`_terc_numero`
  no banco, `srvNumero` na tela). Na dúvida sobre setor ou posto, pergunta; nunca adivinha. CPF em mais de um nome não entra em ninguém. **Coluna "Indicação" não é lida nem guardada.**
- **CPF só em `servidor_cpf`, sem gatilho de trilha** (ela guardaria o número). Nenhuma função devolve o CPF inteiro, nem para o Super Admin.
- Abrir ficha e baixar portaria ficam em `pessoal_acessos` (só o Super Admin vê). A portaria vai no bucket fechado `pessoal`, e o caminho só sai por `pessoal_arquivo`.
- "Saiu da Secretaria" encerra o vínculo e **não** desativa a conta: avisa o Super Admin. A própria pessoa vê a ficha em Meus dados (`pessoal_minha`), sem o custo do posto.
- O que falta em cada ficha = `_pes_falta`, única conta disso; a tela só escolhe o grupo (`PES_SIT`).
- **Relatórios** (483, aba da tela): `pessoal_relatorio()` manda uma linha por pessoa, **sem nome**, e a tela faz as contas (`js/pessoal-relatorio.js`, prefixo `prl`; arquivo em `-relatorio-arquivo.js`). Cada pessoa conta num setor só, e cada linha
  da tabela é o total depois do clique. Valor mensal e vagas, só para quem vê todos.
  - **O PDF nunca leva nome; a planilha leva a relação, sem CPF nem salário**, e só sai por `pessoal_exportar`, que registra quem baixou (`pessoal_exportacoes`).
- **O que vence avisa no sino** por `_pes_renova`, dentro da rotina que já existe (`_renova_itens`): prazo de vínculo a 60 e 30 dias. O do contrato sai por `ct_rotina` (484, ver Contratos), também para quem cuida do pessoal. Vai para quem cuida do pessoal; sem ninguém, para o Super Admin.
  **Aviso nunca leva nome de pessoa** (gestor lê os dos outros), e a chave leva a data: contrato renovado avisa de novo na data nova. A janela de 120 dias da tela (`PRL_JANELA`) é a mesma (o teste compara).
- Telas: `js/pessoal.js` (regras e a parte fechada da ficha, também no organograma e em Meus dados), `-tela.js`, `-cargos.js` (`pcg`), `-contratos.js` (`pec`), `-planilha.js` (`srv`) e `-relatorio.js` (`prl`). Sino: `sistema` / `pessoal_*`. LGPD: TRAT-035.
- Guardas: `bash supabase/tests/pessoal/local/rodar.sh` (230) e `tests/pessoal.test.js` (63). `rodar.sh --exemplo` refaz `tests/fixtures/pessoal.json`.

## Regra do sistema — Primeiros cadastros (migrations 476, 479, 480, 485 e 486, 02/01/2027)
O roteiro que pergunta, um por vez, o que falta para usar cada módulo, e some quando está feito. Plano, decisões do dono e os passos em `docs/roteiro/plano.md`.
- **Feito é o que o dado diz, nunca a pessoa.** A conta de cada passo é `_rot_conta`, e quem pode fazer é `_rot_pode`, que usa a regra do próprio módulo; a tela só desenha o que `roteiro_passos()` devolve.
  Terminou uma vez, fica em `roteiro_feitos` e não volta a ser perguntado, mesmo que o cadastro fique vazio depois (decisão do dono).
- **Nenhum formulário próprio**: `ROT_FAZER` (`js/roteiro-tela.js`) carrega os arquivos da tela de origem na hora e usa os campos e a gravação dela (`FVE_CAMPOS`, `fveGravar`, `estLotarGravar`…). Mudou o nome de um
  deles ⇒ conferir o roteiro. Arquivo de tela de cadastro não se inicia sozinho: quem chama `xxxIniciar()` é a página.
- Passo novo = `_rot_catalogo` + `_rot_conta` (migration nova), `ROT_PASSOS` (`js/roteiro.js`) e `ROT_FAZER` (`js/roteiro-tela.js`; os do DEUC, Brigadas, Biomonitor, Água, estações e Diagnóstico em `js/roteiro-setores.js`). **No ar, o site vai antes da migration.** O teste compara as três listas.
- **Avisa, nunca bloqueia.** `js/roteiro-aviso.js` (`SigucRoteiro`), carregado pelo `layout.js`, cuida do item do menu, da faixa no alto do módulo e do evento `roteiro`, que a Visão Geral escuta. Quem não tem nada a
  fazer não vê nada; o resumo fica no aparelho (`siguc_roteiro`) para não perguntar ao banco a cada página.
- Tela aberta pelo roteiro leva `?roteiro=1` e mostra "Voltar ao roteiro".
- Muita gente de uma vez = `linhas` com `parte` (uma brigada por vez) e `todos` ("Preencher todos"). Linha vazia nunca é gravada, e só vai ao banco o que mudou.
- Chefe de brigada se grava por `abrChefeGravar` (`js/admin-brigadas.js`): dá também a função Chefe de brigada, que é a que o aplicativo lê.
- **O que vence todo ano é aviso no sino, nunca passo novo**: `_renova_itens` diz o que é e `renovacoes_rotina` (diária) avisa 30 dias antes e no vencimento. Só entra ali o que não tem rotina própria. Item novo = ramo em
  `_renova_itens` + linha em `RENOVA` (`js/sino.js`). O aviso abre `primeiros-cadastros.html?rever=<passo>`: a mesma pergunta, mesmo já feita (`ROT_REVER`).
- **Foto e telefone (`quem = 'todos'`) são de cada pessoa**: a conta não vai para `roteiro_feitos`, senão a resposta de um valeria para todos.
- Passo que ainda não tem utilidade volta `oculto` e não é perguntado (relatório dos rios sem leitura das estações).
- Quem recebe o relatório dos rios fica em `rh_relatorio_emails` (fechada), nunca em `config_sistema`. Prazos da norma de pesquisa mudam só por `pesq_prazo_conferir`.
- **A produção é Postgres 17, o teste local é 16**: `record` esvaziado com `NULL` e lido depois passa no 16 e quebra no 17. Usar variáveis simples; toda migration com função passa pelo caminho real em produção, em transação desfeita, antes da `main`.
- **Pausar uma pergunta** (o dono mandou esperar) = linha em `roteiro_feitos` com `como = 'pausado'` e o motivo, por migration. Ninguém é cobrado, nem no sino, e o Super Admin volta a perguntar com um clique. As
  chefias estão assim desde 02/01/2027, até saírem as portarias.
- **Agente `primeiros-cadastros`** (`.claude/agents/primeiros-cadastros.md`; decisões do dono em `docs/roteiro/agente.md`): **chamar antes de pedir o "sim" do dono** em toda entrega que crie ou mude módulo, tabela, tela de cadastro ou regra de quem
  pode o quê, e quando uma decisão dele mudar o que se cobra das pessoas. Ele decide (pergunta, aviso no sino, nada, proposta ou pendente), ajusta, testa e anota em `docs/roteiro/decisoes.json`. **Nunca publica**: o ajuste vai no mesmo "sim" da entrega.
  - **Ronda de segunda-feira** (tarefa agendada, só numa das contas): uma sessão nova segue a seção "Ronda" do agente, com `node scripts/roteiro-decisoes.js --ronda`. Prepara no ramo dela, nunca publica.
  - Sessão aberta antes de o arquivo existir não acha o agente pelo nome: usar `general-purpose` com "leia e siga `.claude/agents/primeiros-cadastros.md`".
  - **A trava recusa**: módulo ou tabela nova sem decisão não vai para a `main` (`.claude/hooks/antes-de-publicar.mjs`, antes do envio; `scripts/guardrails.sh`, item 10, no GitHub). Coluna nova não trava, mas aparece em
    `node scripts/roteiro-decisoes.js --lista`. Nunca pôr uma decisão só para passar: o motivo é lido na ronda.
  - Sem API paga: o agente roda dentro da sessão e gasta o limite do plano. Entrega em que tudo nasce do uso (histórico, arquivo, contador) não precisa dele: a própria sessão anota `nada`, com o motivo.
- Guardas: `bash supabase/tests/roteiro/local/rodar.sh` (168), `tests/roteiro-decisoes.test.js` (23), `tests/roteiro.test.js` (39), `tests/roteiro-setores.test.js` (13) e `tests/roteiro-renova.test.js` (11).

## Regra do sistema — encerrar sessão: só a deste app (26/12/2026)
`signOut()` sem argumento derruba TODAS as sessões da pessoa, em todos os apps e no computador. Toda chamada declara o escopo:
- **`{ scope: 'local' }`** na saída pedida pela pessoa, no "esqueci o PIN" e na limpeza de sessão (conta que não é deste app, senha provisória).
- **`{ scope: 'global' }`** só com `usuarios.ativo = false` respondido pelo servidor, e na troca de senha por recuperação. "Não encontrado
  aqui" é local: monitor do Biomonitor pode não ter linha em `usuarios`, e pesquisador pode ser também servidor. No Brigadas e na Água,
  conta desativada também tira o acesso pelo PIN (`barrarConta`, `agBarrarConta`); a fila fica no aparelho.
- **Falha de rede não é resposta**: conferir o `error` da consulta antes de encerrar. Com `local` a biblioteca apaga a sessão mesmo sem
  internet, então confundir as duas coisas desconecta de verdade. Sessão vencida sem rede = `AuthRetryableFetchError` no `getSession()`.
- Mesa: `carregarUsuario()` sem resposta mostra "Sem conexão com o servidor" e só recarrega quando ele responde (repetir a consulta não
  adianta: a biblioteca devolve o mesmo erro por 60 s). Biomonitor sem resposta abre pelo PIN de quem já usa o aparelho (`monitor_dono`).
- **Tela de mesa sem login vai para a entrada**: `if (!await carregarUsuario()) { location.href = '../index.html'; return }` é a primeira linha da tela.
  Chamar sem olhar a resposta deixava a tela aberta e vazia. Guarda: `tests/sem-login.test.js` (toda tela de mesa; nenhum pedido ao banco antes de entrar).
- Guarda: `tests/sair-escopo.test.js` (reprova chamada sem escopo).

## Regra do sistema — identidade do monitor no app Biomonitor (migration 323)
Quem autentica é `monitores_biodiversidade.usuario_id` → `auth.users`.
`monitores_biodiversidade.email` é só CADASTRO: editá-lo NÃO troca o
e-mail de login. Os dois divergindo é a causa real de "Usuário não
vinculado a nenhum grupo de monitoramento" com o monitor ativo e o
grupo certo — a pessoa entra com o e-mail que a tela mostra, autentica
(é outra conta dela, a de mesa), e `bio_monitor_atual()` não acha
monitor para aquele `auth.uid()`. Achado em produção com 1 monitor
(cadastro gmail, login outlook).
- **Nunca diagnosticar esse erro pelo cadastro do monitor** — o cadastro
  costuma estar certo. Conferir `auth.users.email` do `usuario_id`.
  `bio_monitores_login_info()` (SECURITY DEFINER, whitelist de colunas
  no molde da 297, só `pode_editar('biomonitor')`) expõe e-mail real,
  último acesso e a flag `divergente`; `admin-biomonitor.html` mostra
  isso na coluna "Login app", que antes só dizia "Com login".
- `gerar-login-monitor` passou a gravar em `monitores_biodiversidade.
  email` o e-mail REALMENTE provisionado, para os dois nunca nascerem
  divergentes, e ganhou as travas que o `gerar-login-brigadista` já
  tinha: reaproveitar uma conta existente do Auth **troca a senha
  dela**, então recusa se a conta já é de um usuário do sistema
  (`usuarios`) ou de outro monitor. Sem isso, gerar login para um
  monitor com o e-mail de um super_admin derrubaria o acesso dele.
- **Nenhuma tela de erro do app pode ser beco sem saída.** O ramo
  "não é monitor" mostrava a tela de login sem chamar
  `bioIniciarTelaLogin()` (botão "Entrar" sem handler) e sem
  `signOut()` — e a sessão do Biomonitor é persistida em localStorage,
  então o app reabria nesse estado para sempre. Toda tela de login
  mostrada fora do fluxo normal precisa de signOut + rebind; o rebind é
  idempotente (`_bioLoginBind`), porque é chamado de vários pontos.
- Monitor NÃO ganha linha em `usuarios` (diferente de brigadista e
  motorista, cujas Edge Functions dão upsert lá) — por isso não aparece
  em `pages/usuarios.html`. É como o fluxo sempre funcionou; unificar
  depende de decidir qual `perfil` um monitor teria (o enum
  `perfil_usuario` não tem valor para isso hoje), então é decisão de
  produto, não bug.
- Guarda: `tests/biomonitor-login.test.js` (verificado que reprova a
  versão antiga). `pwa/sw.js`: biomonitor v38 → v39.
- **Achado junto, mesma tela**: o `.select()` que alimenta a lista de
  monitores em `admin-biomonitor.html` trazia 8 das 17 colunas que o
  modal de edição grava. Efeito triplo — campo abre em branco com dado
  no banco, salvar sobrescreve o que havia com `null`, e `data_inicio`
  (obrigatória na validação) vinha sempre vazia, barrando até uma
  edição que só queria corrigir o CPF. **Regra: toda coluna que um
  formulário GRAVA precisa estar no `select` que o alimenta** — vale
  para qualquer tela de cadastro do projeto, não só esta. Guarda:
  `tests/biomonitor-admin.test.js` (campos do formulário × colunas
  pedidas ao banco).

## Regra do sistema — Gestão de Pesquisa (migrations 396 a 405, 25/12/2026; app de campo, 453 a 456)
Plano, decisões, ordem de publicação e o que ficou de fora em `docs/pesquisa/plano.md`. Norma: IN SEMAPI nº 1/2021; os prazos ficam em
`pesquisa_prazos_regras` (`conferido = false` até comparar com o DOE nº 13.117).
- **Quem pode = `pesquisa_pode` e `_pesq_papel`; de quem é a vez = `_pesq_vez`** (fontes únicas). A tela só lê `posso` e `vez`. O próprio
  pesquisador nunca confere, dá parecer nem decide, mesmo sendo servidor. Quem decide é o titular da DIMA; super_admin não decide.
- **Escrita só pelas funções `pesq_*`**, com erro `pesquisa: texto` (a tela mostra o texto). `_pesq_*` nunca com EXECUTE para o cliente:
  toda migration nova termina com o bloco de permissões da 400c. Coluna nova que o pesquisador edite = `GRANT UPDATE (coluna)`.
- **Mesa = lista por "de quem é a vez" e ficha larga** (`js/pesquisa-mesa.js` sobre a peça comum `js/lista-detalhe.js`): `psmVez` põe cada pesquisa num grupo só e
  `psmProximo` dá a frase e o botão principal. Conferir, dar parecer e decidir são formulários dentro da ficha, com os documentos ao lado.
- **Rótulo, prazo em texto e envio de arquivo em `js/pesquisa-regras.js`** (mesa, portal e app). Documento é avaliado só depois de aberto e com o
  SHA-256 do arquivo baixado. Credencial, termos e planilha de coletas em `js/pesquisa-impressos.js`.
- Bucket `pesquisa-documentos`: `<pesquisa_id>/<arquivo>`. O código de acompanhamento mostra o andamento; documento só com a conta.
- **App `pages/pesquisa-campo.html`** (`VERSOES.pesquisa`, sem APK): grava no aparelho e a fila envia. Função chamada pela fila tem de ser
  idempotente (`uuid`). O gestor recebe o SHA-256 do código do QR, nunca o código. Mudou `css/socio-app.css` ⇒ subir também `VERSOES.pesquisa`.
- **No app, cada um vê o que é seu (migration 455, 29/12/2026; decisões do dono)**. Tudo vem de `pesq_app_dados()`; `pesq_app_pacote` só existe para o app antigo.
  - **De quem é a vez = `agoraDe()`** (`js/pesquisa-campo-pesquisas.js`), função pura; fora do campo ela usa `psqVezPesquisador`, a mesma do portal. Frase nova entra ali, nunca na tela.
  - **Equipe**: conta própria ligada a `pesquisa_equipe.user_id` pelo convite do responsável (8 letras, uma vez, 7 dias; no banco só o SHA-256) e pelo CPF do pedido. Não ganha `ver` em `pesquisa_pode`:
    sem documentos, pareceres, CPF, e-mail nem código de acompanhamento. Só tem o QR da própria credencial. Leitura nova para a equipe entra em `pesq_app_dados`/`pesq_campo`, nunca em policy.
  - Vê as coletas de todos daquela pesquisa e **corrige só as que registrou** (`_pesq_autor`; `possoMudar` na tela). O responsável corrige todas.
  - Quem é da equipe nunca confere, dá parecer nem decide aquela pesquisa, mesmo sendo servidor (`_pesq_impedido`).
  - **Conferir credencial = aba própria**, só para o gestor da UC e quem analisa o pedido (`_pesq_confere_campo`). O resto do DEUC acompanha pela mesa.
- **Coleta: foto e correção (migration 453, 29/12/2026)**, em `js/pesquisa-campo-coletas.js`. O dado vai antes da foto: sinal fraco não prende o registro por causa da imagem.
  - A coleta tem um `uuid` só. O que não saiu do aparelho é corrigido no mesmo registro da fila (`rev`: resultado de envio antigo não apaga a correção); o que já saiu vira
    correção com código próprio (`correcao`). Reenvio sem esse código nunca muda nada.
  - Corrige-se até a SEMA dizer que confere. "Não confere" volta para a conferência quando corrigida. A versão anterior fica em `pesquisa_coleta_correcoes`; foto e coleta retiradas não se apagam.
  - Foto: até 5, JPEG, bucket `pesquisa-documentos`, nome `foto-coleta_<uuid>_<16 do SHA-256>`. A de espécie ameaçada segue a regra do ponto: só o pesquisador, a equipe dele e quem confere (`pesquisa_arquivo_pode`).
  - Abrir a câmera pode fazer o celular fechar o app: o formulário guarda rascunho (7 dias) com o ponto já lido, que a posição de agora não substitui.
- **Câmera**: o `vercel.json` a bloqueia no site todo (`camera=()`); página que lê QR precisa de bloco próprio, como a do app.
- **Público** (`pesquisa_banco_publico`, `pages/pesquisas-publicas.html`): sem nome do pesquisador e sem ponto de coleta. Relatório só com
  `pesq_relatorio_liberar`, pela Edge Function `pesquisa-relatorio-publico`. Espécie ameaçada sai do Darwin Core com ponto de 0,1 grau.
- **Estudos do acervo (migrations 413/414)**: `acesso` = `aberto` | `resumo` | `restrito`; vazio = não localizado, e a página diz isso.
  Endereço só entra quando o título é o mesmo (obra parecida do mesmo autor não vale). **Quem confirma é a CBIO**
  (`pesq_estudo_confirmar`); mudou o estudo, a confirmação cai. Repetido = `ativo = false`, nunca apagado. Tela em `js/pesquisa-acervo.js`.
- **PDF dos estudos no site (migration 417)**: só aparece com motivo (licença com a página de prova, documento da SEMA ou autorização
  anexada), CBIO confirmou arquivo e estudo, e a publicação ligada por super_admin com o parecer do Jurídico (**nasce desligada**). A conta
  é `_pesq_pdf_publico`, em um lugar só; trocar o arquivo ou editar o estudo tira do ar. Bucket fechado `pesquisa-acervo`, sem UPDATE nem
  DELETE; o público lê por link de 5 minutos da Edge Function `pesquisa-relatorio-publico` (`{ estudo }`). Leitor: `js/ler-pdf.js`, que fica
  dentro do `.portal`, senão perde as cores do tema.
- **Capa e PDF sem autorização (migration 420)**: motivo `pendente` = guardado só para a equipe; o banco não deixa confirmar nem publicar. A
  autorização entra depois por `pesq_arquivo_motivo`, que derruba a confirmação. A capa é a primeira página do PDF (JPEG, `capa-<sha256>.jpg`):
  também é parte da obra, então o público só vê a de PDF já liberado. A carga de 26/12/2026 pôs 133 PDFs (37 com motivo, 96 pendentes).
- **Autorização dos autores (migration 427)**: `js/pesquisa-autores.js` (prefixo `pau`). O e-mail sai pela caixa do setor; o SIGUC monta, guarda o que foi
  pedido, lembra no sino em 30 dias e registra a resposta. Situação do estudo = `_pesq_aut_situacao`, em um lugar só. O texto nasce rascunho e o banco não
  aceita pedido antes do parecer do Jurídico; texto mudado volta a rascunho. Autorizou = a resposta vira o motivo do PDF; recusou ou cancelou = o PDF sai do ar.
  Contato (nome e e-mail) só por função, fora da trilha de auditoria para que a remoção seja completa; nunca em migration, teste ou commit. ROPA TRAT-026.
- **Página pública com assuntos (migration 428)**: voo, assuntos, unidade e busca só escolhem um filtro da mesma lista. Assunto = `pesquisa_estudos.assuntos`; assunto novo entra
  em cinco lugares: a trava do banco, `PP_ASSUNTO` (`js/pesquisas-publicas.js`), `PAC_ASSUNTO` (`js/pesquisa-acervo.js`) e a capa (`PCP` e `PCP_ARTE`). Na lista, um botão por
  estudo; citação, pedido e explicação ficam na página dele (`?estudo=`).
- **Capa ilustrada = `js/pesquisa-capas.js`** (`pcpCapa`), para estudo sem PDF liberado: desenho pelo assunto, variado pelo código do estudo, nada tirado do PDF. A capa verdadeira vence.
  Assunto novo entra também ali (`PCP` e `PCP_ARTE`). Autores saem como no cadastro: abreviar por regra trocava crédito.
- **O voo = `js/pesquisas-voo.js` + `css/pesquisas-voo.css`**: rolar aproxima, do Acre visto por satélite até a lista (nove paradas `.pv-p`). Um canvas, sem biblioteca. Números sempre
  de `textosDoVoo()`; parada cujo estudo saiu da lista perde a frase e o botão. "Reduzir movimento" = cenas paradas; link de estudo ou de filtro não baixa as imagens.
  Imagens e contornos só por `scripts/pesquisas_voo.py` (UC nova = `--mapa`): Sentinel-2 e fotos CC BY feitas no Acre, com crédito no rodapé.
- **Logos do topo = `config_sistema.dados.logos`** (`ptLogos`, `js/portal.js`; corte em `js/logo-justa.js`): a margem vazia do arquivo é cortada e a versão pequena fica no aparelho (o original pesa 640 KB). Sempre na
  placa branca, Acre à esquerda: as letras somem no fundo escuro. A página é sempre escura (`.pp-noite`).
- E-mail: a `pesquisa-email` só aceita o id de um e-mail que o banco já pôs na fila. Evento novo = linha em `AVISOS`.
- Data pura (`AAAA-MM-DD`) nunca passa por `new Date()`: no Acre volta um dia. Usar `psqData`.
- Guardas: `bash supabase/tests/pesquisa/local/rodar.sh` (110 conferências, Postgres local), `tests/pesquisa-mesa|acesso|campo.test.js`.
- **Neste ambiente os testes de tela rodam com `--config scripts/visual/pw.config.js`**; sem ela falham por falta do navegador.

## Regra do sistema — páginas do pesquisador (26/12/2026)
Login, cadastro, senha, `portal-pesquisador` (Minhas pesquisas), Meus dados, pedido, acompanhamento, pesquisas publicadas e conferência do QR.
- **Base comum: `js/portal.js` + `css/portal.css`** (tokens de `css/mesa.css` no escopo `.portal`): topo, rodapé, tema, `esc`, `$`, avisos e `db`. Página nova
  não declara esses nomes nem monta topo próprio. Sem `<style>`, `style=""` nem cor fixa no HTML.
- **`db` só existe depois de `ptPronto`**: começar por `ptIniciar(fn)`. Foi por usar antes que as telas ficavam presas em "Carregando".
- **O portal abre no que falta fazer**: a vez vem de `psqVezPesquisador`, com `pesq_detalhe` nas etapas de termos e relatórios (só a linha da pesquisa
  cobraria de novo o termo já enviado).
- **Privacidade = `pages/privacidade-pesquisador.html`** (sem login; texto no banco, tipo `politica_pesquisa`, migration 422; nota jurídica em
  `docs/pesquisa/privacidade.md`). Tipo próprio: `lgpdDocumentoVigente('politica_privacidade')` espera uma linha só. Campo novo, QR, app ou serviço de fora ⇒ versão nova
  do texto **e** do `aviso_pesquisa` (é ele que pede a ciência).
- **Policy de escrita `FOR ALL` também roda na leitura do visitante**: se consulta `usuarios`, a página pública cai com "permission denied for function" (a política geral
  ficou fora do ar de 12/08 a 26/12/2026). Policy de escrita leva `TO authenticated`; tabela lida sem conta entra em `supabase/tests/lgpd/10_politica_sem_conta.sql`.
- **Rascunho do pedido** em `localStorage`, por conta (`ptRascunhoChave`): tem CPF da equipe, então some ao enviar, ao sair e depois de 60 dias. Pedido que caiu
  no meio do envio continua o MESMO (`enviado`), nunca abre outro. Arquivo não entra no rascunho.
- Guarda: `tests/pesquisa-acesso.test.js` (contraste, letra e largura a 360 px nos dois temas, em todas as páginas).

## Regra do sistema — Diagnóstico Socioeconômico (migrations 362/362b/362c)
Questionários de campo de VÁRIOS instrumentos, cada um DONO de um departamento.
Plano, formato da estrutura e decisões em `docs/socioeconomico/plano.md`. Fase 1
(banco + interpretador) entregue em 18/10/2026; mesa, app de campo, indicadores e
retenção são as Fases 2–5. Nada veio do DIMA (nem fichas, nem estrutura).
- **Modelo**: `socio_instrumentos` (dono = `unidade_org_id`) → `socio_questionarios`
  (versão; publicada = imutável, hash SHA-256 gerado) → `socio_campanhas` (período,
  território, equipe em `socio_campanha_aplicadores`) → `socio_fichas`. UC é
  OPCIONAL: cada campanha diz se exige município/UC e quais aceita.
- **Acesso = `fn_socio_pode_de(uid, instrumento, acao)`, fonte única** (`ver`,
  `ler_fichas`, `aplicar`, `treinar`, `gerir`, `ver_identificacao`, `admin`). NÃO
  usa `pode_ver`/`nivel_efetivo`: o módulo é aberto a todos, o instrumento não.
  Departamento = `usuario_unidades()` (lotação + cargo) com herança para baixo;
  chefe (titular do cargo da unidade) é gestor nato; gestor designa
  gestor/aplicador/leitor SÓ entre quem é do departamento. Chefia acima vê só
  estrutura e agregados. Outro departamento: `socio_pedir_acesso` (agregados |
  leitor | aplicador, justificativa ≥ 20, prazo ≤ 1 ano) → decide o GESTOR do
  dono (nunca quem pediu, nunca o super_admin). **super_admin vê o catálogo mas
  NÃO lê ficha** sem pedir; troca o dono (`socio_transferir_instrumento`) e
  corrige papéis só com justificativa (vai para a `trilha_auditoria`).
  ⚠️ Sem lotação nem cargo = sem departamento, e NÃO há fail-open (medido em
  18/10/2026: 14 de 71 usuários ativos têm lotação). Cadastrar a lotação antes
  da 1ª campanha.
- **Identificação separada**: `socio_fichas_identificacao` (nome, GPS, colunas
  `identificacao` da lista) só para o gestor e o próprio entrevistador — leitor e
  quem é de fora nunca. A lista do domicílio mora em jsonb na ficha
  (`socio_fichas.linhas`), sem tabela de moradores: reenviar regrava sem apagar.
- **Escrita só por RPC** `socio_*` (SECURITY DEFINER; nenhuma policy de escrita —
  não criar). Envio = `socio_enviar_ficha` (idempotente por `uuid_cliente`, código
  `<CODIGO>-…`, treino = `TRE-` e aceita rascunho; carência de 15 dias após o fim
  da campanha para ficha concluída a tempo). Validação = `socio_mudar_status`.
  Erros no formato `socio:<codigo>: <texto>`.
- **Interpretador em DOIS lugares, idênticos**: SQL (`fn_socio_*`, 362b) e
  `js/socio-regras.js`. Regra nova entra nos dois e no teste cruzado. O que no
  DIMA era fixo do questionário de domicílio aqui é declarado na estrutura:
  `lista`, `derivada` (`total_linhas`, `existe_linha`, `maior_nivel`) e
  `coerencia` (`igual_total_linhas`, `nega_linha`). `length()` do Postgres conta
  caracteres — o JS usa `Array.from(s).length`, nunca `.length`.
- `fn_socio_validar_estrutura(jsonb)` devolve a lista de erros legíveis (salto
  para pergunta posterior, chave/opção repetida, derivada inválida…): rascunho
  salva com erro, publicar não.
- Notificação: `tipo = 'sistema'` + `meta.modulo = 'socio'` + `meta.subtipo`.
  ROPA: TRAT-021.
- Guarda: `supabase/tests/socio/rodar.sh` (Postgres 16 local + stub do SIGUC):
  ~70 asserções de acesso e fluxo + 1.800 casos aleatórios JS × SQL. Contrafactual
  conferido (super_admin lendo ficha e JS divergente reprovam).
- **Mesa = `pages/socio-questionarios.html`, tela em colunas (refeita em 28/12/2026)**, no grupo "Diagnóstico Socioeconômico" do menu, sem `modulo:` (aberta a todos).
  Abas: Questionários (`socq`), Campanhas (`socc`), Fichas (`socf`), Números, Pedidos de acesso (`soca`), Comunidades (`socm`). Estado comum em `SOC` (`js/socio-mesa.js`, que
  vem antes dos outros `js/socio-*.js` da mesa); versões em `js/socio-versoes.js`. A tela só esconde botão: quem decide é o banco.
  - Fichas lidas por `socFichasGarantir`, uma vez e todas (`imtTudo`; `socio_fichas_lista` para em 2.000, e a tela avisa).
  - Rascunho aberto por duas pessoas: antes de salvar confere `atualizado_em` e pergunta. Publicar só aparece com tudo salvo e sem pendência.
  - Campanha encerrada só oferece reabrir dentro do período. Município e UC recortam os números, não a planilha (a tela diz).
  - Erro do banco `socio:<codigo>: <texto>` → `socRpc` mostra só o texto. Modelo do editor em `js/socio-previa.js`, conferido pelo `rodar.sh`.
  - Guardas: `tests/socio-questionarios.test.js` (23 com a aparência) e `tests/socio-mesa-fase4.test.js` (16), dados em `tests/fixtures/socio-mesa.js`.
- `pwa/sw.js`: frota 113 → 114 (`js/layout.js` está no shell do Frota).
- **App de campo — Fase 3** (`pages/socio-app.html`, migration 363; detalhe em
  §8 do plano): 5º app offline, PWA com escopo próprio (`VERSOES.socio`,
  `SHELLS.socio`; sem APK ainda — o `apk-auto-trigger.yml` só avisa e pula app
  sem workflow). Login SIGUC + PIN (`pin-baralho`), cliente isolado com sessão em
  `localStorage['siguc-socio-session']`. Tudo vem de `socio_app_pacote()` (uma
  chamada; guardado no IndexedDB `siguc_socio_v1`) e a ficha guarda a CÓPIA da
  versão aplicada. Formulário desenhado da estrutura por `js/socio-form.js`
  (salto, lista, derivada, especifique, "Não respondeu"; nenhuma regra própria —
  tudo de `js/socio-regras.js`); armazenamento em `js/socio-offline.js` (fotos
  como BYTES, nunca Blob — iPhone); fila em `js/socio-sync.js`: foto antes da
  ficha em `socio-fotos/<uuid_cliente>/…`, depois `socio_enviar_ficha`
  (idempotente). Erro `socio:<codigo>` → ficha "Com problema", com Corrigir;
  outro erro → segue pendente. Correção mantém uuid, código e `finalizada_em`.
  ⚠️ `FileList` de `<input type=file>` é VIVA: zerar o `value` antes de ler
  esvazia a lista — copiar com `Array.from` primeiro (bug real achado no teste).
  Guarda: `tests/socio-app.test.js` (8, página real + Supabase falso + "internet"
  ligada/desligada por `page.route`; contrafactual conferido) e o bloco 7b do
  `supabase/tests/socio/10_testes.sql` (pacote e policies do bucket).
  `pwa/sw.js`: socio 1 (novo).
- **Campanhas e fichas (migration 364; §9 do plano)**. Leituras montadas no banco: `socio_campanhas_resumo` (quem vê), `socio_campanha_equipe`
  (gestor), `socio_fichas_lista` (filtra por `fn_socio_pode_ver_ficha`) e `socio_ficha_detalhe` (identificação/fotos = `null` para quem não pode — a tela
  só desenha o que veio). Escrita: `socio_salvar_campanha`, `socio_situacao_campanha`, `socio_definir_aplicador`, `socio_mudar_status`
  (devolver/descartar com motivo) e `socio_vincular_comunidade` (mesmo município). Respostas desenhadas pela estrutura da VERSÃO da ficha.
  Guarda no banco: bloco 9b do `10_testes.sql`.
- **Fase 5** (migration 365 + Edge Function `socio-expurgo`; detalhe em §10 do
  plano): aba Números (`js/socio-indicadores.js`) lê `socio_indicadores` —
  só validadas, sem treino, **nada por pergunta abaixo de 5 fichas** no recorte,
  número sem mínimo/máximo, texto livre nunca. Exportação por `socio_exportar`
  (ExcelJS, carregado no clique), registrada em `socio_exportacoes` na mesma
  transação; leitor sem texto livre; identificação só para o gestor que pedir.
  Retenção diária `fn_socio_aplicar_retencao` (prazo do TRAT-021; treino 30 dias)
  limpa os campos, nunca apaga linha; arquivo vai para `socio_expurgo_arquivos`
  e a Edge Function remove do Storage. Guarda no banco: bloco 9c do `10_testes.sql`.

## Próxima tarefa
**Visual do DIMA no SIGUC** — Partes 0 a 3 entregues (guarda, base de cores/tema, menu de vidro e topo, janelas e
componentes) e a Parte 4, Ondas A e B (em produção desde 20/12/2026) e **Onda C** (20/12, Frota/Biomonitor/Brigadas de mesa —
temas de módulo aposentados nas telas de mesa) e **Onda D** (20/12): **as 52 telas de mesa em `body.mesa`**, Parte 4 fechada.
Fica do Mapa das UCs: emojis e cores fixas da ferramenta (ilha clara). Depois: Parte 5 (opcionais, cada um decidido à parte). Plano em `docs/visual/plano.md`; ferramentas da conversão em `scripts/visual/` (ver o `README.md` de lá).

**Diagnóstico Socioeconômico** — as 5 fases do plano estão entregues. O que fica
para depois (§5 do plano, linha "depois"): áudio + transcrição local, editor
visual de questionário, APK do app de campo, visita com vários instrumentos no
mesmo domicílio. Antes da 1ª campanha real: cadastrar a lotação de quem vai usar
(sem lotação não há departamento) e o aviso de campo (`lgpd_documentos`,
`app = 'socio'`).

**Recursos Hídricos e Qualidade Ambiental (DERHQA)** — Fases A, B e C
ENTREGUES (ver "Recursos Hídricos — Fase B" e "— Fase C" acima).
Próximo passo é a Fase D (Qualidade do Ar) — só estrutura reservada
(subgrupo na sidebar + chave `ar` inativa no catálogo), nada
implementado. O polígono das bacias segue pendente: sem ele, o Painel
das Bacias agrega pelo campo de texto do cadastro do ponto. O ingestor
automático da ANA (`ingest-hidro`) está pronto e publicado, mas
desligado até a SEMA concluir o cadastro de credencial no HidroWeb —
ver §C.3 do plano. O usuário enviou o Atlas de Vulnerabilidade a
Inundações da ANA (pôster A0, 2013) — hidrografia + trechos inundáveis,
SEM polígono de bacia; é tema próprio para uma camada futura,
registrado em §B.4 do plano.

Histórico da Fase A: Fase A ENTREGUE
(sidebar reorganizada: o grupo agora é o departamento e Qualidade da
Água virou subgrupo; migration 303 criou `bacias` e `ar` no catálogo,
inativas). Próximo passo é a **Fase B — Bacias Hidrográficas**
(dashboard + relatórios sobre as bacias do Acre e as plataformas de
coleta da ANA/estado), planejada em `docs/recursos-hidricos/plano.md`.
Bloqueio conhecido e medido: `dadosabertos.ana.gov.br`, `snirh.gov.br`
e `geoservicos.ibge.gov.br`/`servicos.ibge.gov.br` devolvem 403 no
proxy das sessões de desenvolvimento — a geometria das bacias precisa
de uma sessão com esses domínios liberados (ou do arquivo trazido pela
SEMA); o navegador em produção alcança esses serviços normalmente.

Módulo Qualidade da Água (IQA): as 5 fases do plano original estão
ENTREGUES (ver `docs/qualidade-agua/plano.md`, seções "Fase 0" a "Fase
5 — ENTREGUE"). Fase 5 fechou o plano: `pages/agua-relatorios.html`
gera relatório por bacia hidrográfica em PDF (documento de registro —
`js/agua-relatorio-pdf.js`, timbre oficial, padrão jsPDF do
Biomonitor) E PPTX (apresentação executiva — `js/agua-relatorio-pptx.js`,
gráfico nativo de evolução do IQA), sempre lendo `vw_agua_coletas_detalhe`
pronta, nunca recalculando IQA/CONAMA. Sem migration nesta fase.
Pendências que sobraram, nenhuma delas tarefa de código de uma sessão
só (ver "Fase 5 concluída — plano original fechado" no plano para o
resumo): **camada de hidrografia** do mapa (Fase 4, bloqueada por
política de rede — domínios já identificados), **ícone do app Água**
(placeholder do Capacitor) e **sólidos em suspensão** (conferência
humana pendente, `pages/agua-conferencia.html`). Módulo Qualidade da
Água não tem mais fase planejada em aberto — trabalho futuro nele é
extensão nova, não retomada de plano. Ao criar qualquer migration
neste ou em outro módulo, rodar `mcp__Supabase__list_migrations`
primeiro — não assumir o número pelo que está no repositório local.

**Sólidos em suspensão — parcialmente resolvido (migration 318).** A
SEMA enviou a planilha corrigida (Verificação de Dados, 17/07/2024) e
108 das 339 linhas quarentenadas por essa suspeita de unidade
(g/L×mg/L) tinham de fato o valor errado — corrigido no banco
(dividido por 1000, exatamente como a planilha nova confirma célula a
célula) e a linha promovida para `completo` (107 delas; a 108ª, linha
61, já estava `completo` com o valor errado). As outras **231 linhas
continuam pendentes**: a planilha corrigida não mudou o valor delas,
então seguem esperando alguém da SEMA com o laudo físico, usando
`pages/agua-conferencia.html`. Não é mais tarefa de código para as 108
resolvidas; para as 231 restantes, segue igual a antes. Achado extra
na mesma comparação: linha 335, `nitrogenio_amoniacal` estava 250 mg/L
(vírgula deslocada), corrigido para 2,5 — não muda o status de
quarentena dessa linha (motivo é outro, sólidos, ainda não conferido).
`docs/qualidade-agua/serie-historica.csv` foi atualizado para refletir
a planilha corrigida.

**Ícone do launcher do app Água** ainda é o placeholder genérico do
Capacitor (`app-agua/android`) — trocar por arte própria antes do
primeiro APK real. (Nota: esta pendência já foi resolvida numa entrega
posterior — ver "~~Ícone do app Água~~ — resolvido" em
`docs/qualidade-agua/plano.md`, seção "Decisões ainda abertas"; este
parágrafo ficou desatualizado e não foi reescrito agora, fora do
escopo desta entrega.)

**Painel público (link para o site da SEMA) — ENTREGUE.**
`pages/agua-publico.html` + migration 297 (`agua_publico_coletas`/
`agua_publico_pontos`/`agua_publico_cabecalho`, SECURITY DEFINER) — ver
o parágrafo "Pós-lançamento — Painel PÚBLICO" acima, na seção da Fase 3
do app de campo, para o desenho completo (whitelist de colunas, sem
protocolo institucional, `js/agua-painel.js` compartilhado com a tela
de mesa).

**Acesso por organograma**: as 9 frentes do plano
(`docs/acesso-por-organograma.md`) — lotação, amarração módulo↔setor,
credenciamento, `nivel_efetivo()` v2, trilha de auditoria — estão
ENTREGUES na infraestrutura (migrations 262–269), todas com
`modulos.exige_lotacao = false`, ou seja **nada mudou de acesso para
ninguém ainda**. Falta: (1) inventariar/converter o resto das ~125
policies com `perfil` direto que sobraram (ver §3.2 do plano — a
maioria tem DRIFT confirmado entre o catálogo de permissões e a RLS
real, não é conversão mecânica); (2) ligar `exige_lotacao` módulo a
módulo, o que depende de dado humano (lotação de cada servidor + qual
setor é dono de cada módulo) e do relatório `vw_impacto_lotacao()`
rodado antes de cada virada. Ver seção "Regra do sistema — Acesso por
organograma" acima para o resumo do modelo.
