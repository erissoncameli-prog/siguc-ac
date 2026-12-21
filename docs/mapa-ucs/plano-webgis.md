# Mapa das UCs como WebGIS de trabalho + padrão cartográfico dos relatórios

Plano de 20/12/2026. Nada aqui está implementado: é a proposta para o dono aprovar.
Proposta visual (4 telas) no canvas "Mapa das UCs — WebGIS (proposta)" (claude.ai, artefato privado do dono).

Pedido do dono: *"No mapa de UCs a ideia sempre foi ter um WebGIS que ajude nas tarefas diárias e interações,
além de poder salvar projetos para acompanhamento por usuários"* e *"revisar todos os relatórios que o sistema
emite, especialmente os que têm mapas, no padrão de cartografia profissional, com todos os elementos"*.

---

## 1. Onde estamos (levantamento de 20/12/2026, só leitura)

### 1.1 Mapa das UCs (`pages/mapa.html`, 8.758 linhas)

- **Muita coisa boa e só do SIGUC**: CAR por UC/município/assentamento com titular por RPC com log LGPD, alertas e
  focos lidos do próprio banco com recorte pelo Acre, painel-resumo e análise por alerta, linha do tempo 2001→hoje,
  comparar imagens (Planet, Sentinel, PRODES, MapBiomas, Wayback, Google), medir, GPS, Meio Físico, ZEE com quadro de
  áreas, assentamentos, PRODES por zona de manejo, brigadas com mancha de calor, estações hidrometeorológicas, camadas
  enviadas (GeoJSON/Shapefile/KML) com dado pessoal separado no banco.
- **Mas é uma coleção de painéis, não um WebGIS**:
  - 11 abas no topo; cada aba abre um painel **por cima** do mapa (não dá para ajustar e ver ao mesmo tempo).
  - Painel lateral fixo de 268 px que sempre come mapa; cerca de 20 janelas soltas, cada camada com o seu balão.
  - Não existe: **busca geral** (UC, município, CAR, coordenada), **coordenada do cursor**, **"o que há neste ponto"**
    (o ZEE precisou de gambiarra para responder ao clique), **tabela de atributos**, **exportar o que está no mapa**,
    **lista de camadas ativas com ordem**, **link da vista**, **vistas salvas**, **edição de desenho**.
  - Estado espalhado em dezenas de variáveis globais; legenda montada à mão tema a tema (`_atualizarLegendaMapa`).
  - Preferências na conta só em parte (estilo das UCs, TI, PA, Acre); quais temas estavam ligados fica no aparelho.
  - Ainda há 328 emojis, 891 cores fixas e 1.048 `style=""` na página (ilha clara desde a Onda D).
- **"Projetos de Análise" existem, mas pela metade** (`projetos_analise`, migrations 008/010/011):
  - só cria (polígono via leaflet-draw 1.0.4) e mostra; **nenhuma tela edita, muda status, apaga ou lista**;
  - o gatilho que sincroniza a notificação com o status (010) nunca dispara pela interface;
  - `listar_projetos_mapa()` é chamada pela tela mas **não está em migration nenhuma** (drift);
  - RLS: **qualquer autenticado vê e cria tudo**; não há compartilhamento, membros, diário nem histórico;
  - o projeto é na verdade "um polígono de verificação ligado a um alerta" — não guarda vista, camadas, pontos.
- Outros defeitos achados: ocorrências desenhadas em **posição aleatória** (`Math.random()`, a tabela não tem
  coordenada); `car_marcados` é uma lista **global** (qualquer um desmarca o do outro); `CART.ANO_DADOS='2025'` fixo;
  subtítulo "SIRGAS 2000 / WGS 84"; `focos-count-badge` referenciado e inexistente; leaflet-draw, MiniMap e
  leaflet.heat parados; shpjs/jszip carregados sempre.

### 1.2 O que o DIMA já construiu (etapas A–E do Mapa Interativo, nov/2026)

Peças em `js/mapa-*.js` do DIMA, **todas com tokens que já existem no SIGUC** (só 4 seletores `body.dgm` a trocar
por `body.mesa`): catálogo único de camadas (`MapaCatalogo`), moldura com trilho + gaveta + camadas ativas
ordenáveis + busca + barra de status (`wg*`), painel "Neste ponto" que junta toda janela de camada e o
GetFeatureInfo dos WMS, tabela de atributos (Tabulator), exportar CSV/GeoJSON/KML, link da vista e vistas salvas,
desenho e edição (Leaflet-Geoman Free), analisar área (sem guardar), 3D (MapLibre) e impressão com `Carta.mapa`
(SVG com grade UTM, escala gráfica e numérica, localização no Acre).

**O DIMA decidiu não salvar projetos** — só vistas e preferências por pessoa. Projetos com acompanhamento é o que o
SIGUC acrescenta.

### 1.3 Relatórios com mapa (12 saídas)

| # | Saída | Como o mapa sai |
|---|---|---|
| M1–M4 | Laudo do imóvel CAR (sintético, detalhado, consolidado) e laudo de UC — `js/relatorio-car.js` | Leaflet ao vivo na prévia A4 → `window.print()` |
| M5 | Impressão do Mapa das UCs — `CART.imprimir` | o próprio `#mapa` movido para a folha |
| M6/M7 | CAR na UC (PDF e tela) — `js/car-uc-mapa.js` | SVG próprio + satélite Esri em canvas, virado imagem |
| M8 | Dossiê ao IMAC — `js/car-uc-cancelamento.js` | o mesmo SVG do M6 |
| M9 | Boletim do Tempo (RH) | imagens enviadas por quem monta o boletim |
| M10 | Mapa do Relatório do Biomonitor | impressão da página inteira |
| M11 | Painel de Fogo — minimapa do Território | SVG, só tela |
| M12 | Painel da Água | Leaflet, só tela — **não entra no PDF nem no PPTX** |

Conferência contra os elementos de um mapa profissional (✔ tem · ◐ em parte · ✘ falta):

| Elemento | Laudo CAR/UC | Impressão do mapa | CAR na UC | Dossiê | Boletim | Biomonitor |
|---|---|---|---|---|---|---|
| Título do mapa | ✔ | ✔ | ✘ por quadro | ◐ | ◐ | ◐ |
| Norte | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| Escala gráfica | ✔ | ✔ | ◐ (falta no quadro do Acre) | ✔ | ✘ | ✘ |
| Escala numérica (1:N) | ✘ | ✘ | ✘ | ✘ | ✘ | ✘ |
| Grade de coordenadas rotulada | ◐ (falta no mapa de localização, que diz ter) | ✘ | ◐ (só no zoom) | ◐ | ✘ | ✘ |
| Datum e projeção | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| Legenda fiel ao desenho | ◐ (ver abaixo) | ◐ | ◐ | ✔ | ✘ | ✘ (some na impressão) |
| Fontes dos dados | ◐ lista fixa | ◐ lista fixa, fundo sem nome | ✔ | ✔ | ◐ | ◐ |
| Data da imagem de fundo | ✘ | ✘ (o rótulo some na folha) | ✘ | ✘ | ✘ | ✘ |
| Data de elaboração | ✔ | ✔ | ✔ | ✔ | ◐ | ✘ |
| Autoria / responsável | ✔ | ✘ | ✘ | ✔ | ✘ | ✘ |
| Mapa de localização | ◐ só Acre, só em 2 mapas | ✘ | ◐ | ✘ | ✘ | ✘ |
| Protocolo e paginação | ✔ | ✘ sem protocolo | ✔ | ✔ | ✔ | ✘ |
| Nota de precisão ("não registral") | ◐ | ✘ | ◐ | ✔ | ✘ | ✘ |
| Coordenadas do objeto em texto | ✘ | — | ✘ | ✘ | — | ◐ sem datum |
| Letra legível impressa (≥ 6 pt) | ✘ (≈ 4–5 pt nos rótulos) | ✔ | ✘ (≈ 4,2–5 pt) | ✘ (≈ 5,3 pt) | — | — |

Defeitos de conteúdo achados (o mapa diz uma coisa e a legenda outra):

- **Laudo CAR, mapa de localização**: aberto fixo no zoom 6 — um imóvel de 1.000 ha vira ~1 px; sem limite do Acre
  nem municípios; o rodapé diz "Grade UTM" e não há grade.
- **Laudo CAR, mapa temático**: legenda com classes fixas (aparece "Ilegal" sem haver nada ilegal) e camadas
  desenhadas que não entram na legenda; a UC não é desenhada mesmo quando o laudo aponta sobreposição.
- **Laudo consolidado**: legenda diz "linha vermelha", o mapa usa 6 cores com preenchimento; a grade não acompanha.
- **Laudo de UC**: diz "CAR sobrepostos" e não desenha os CARs.
- **Impressão do mapa**: MapBiomas/Planet/Sentinel aparecem como um quadrado de cor só; medições saem desenhadas e
  fora da legenda; fontes fixas qualquer que seja a camada; sem nome do fundo (Google/Esri); raster a ~96 dpi.
- **CAR na UC**: sem "Agrupar por titular" o PDF **não tem mapa**; não existe o mapa geral da UC com todos os CARs;
  quando só parte do satélite falha, quadro e legenda ficam com cores diferentes; no quadro do Acre a UC tem o
  símbolo do CAR e o limite do Acre não está na legenda.
- **Biomonitor**: a impressão esconde o painel de praias e não há legenda nem escala no Leaflet.

Código cartográfico repetido: 3 desenhos de norte, 2 grades UTM com as mesmas fórmulas (`relatorio-car.js` e
`mapa-moldura.js`, mais uma 3ª definição UTM em `mapa-medicao.js`), 4 jeitos de mapa de localização, limite do Acre
carregado em 6 lugares, 3 conjuntos de símbolos de legenda, rodapé de página montado à mão em cada folha.

Relatórios **sem mapa que deveriam ter**: Água por bacia e ficha de coleta, ficha do ninho, Relatório do Biomonitor
por praia e Relatório Científico (área de estudo), desmatamento por zona de manejo, relatório diário de Recursos
Hídricos (estações), Painel de Fogo (sem exportação), Alertas e Ocorrências (sem exportação), AAP de pesquisa.

---

## 2. Decisões propostas (para o dono aprovar)

### D1 — A tela vira um WebGIS, trazendo as peças do DIMA e mantendo o que é só do SIGUC

Tela 1 do canvas. O mapa ocupa tudo abaixo do topo. Por cima dele:

- **Trilho** à esquerda: Catálogo · Camadas ativas · Projetos · Monitoramento · Análise de área · Ferramentas.
- **Gaveta** ao lado do trilho com a vista escolhida. As 11 abas viram grupos do **Catálogo**; abrir um tema mostra o
  painel dele dentro da gaveta (o mapa continua visível e responde enquanto se ajusta).
- **Camadas ativas**: cartões com olho, opacidade, legenda, enquadrar, configurar e **arrastar para mudar a ordem**.
- **Busca no topo**: UC, TI, assentamento, município, nº do CAR, coordenada em graus ou UTM 18S/19S. Só dados da
  plataforma; nada vai a serviço de fora.
- **"Neste ponto"** à direita: um clique junta tudo o que está naquele lugar (UC, CAR, alerta, ZEE, zona de manejo,
  camada enviada, PRODES/IBGE pelos WMS) com ações: **Guardar no projeto**, **Criar tarefa**, **Relatório do imóvel**.
- **Barra de status** embaixo: graus, UTM, escala digitável, data da imagem, SIRGAS 2000.
- Norte, escala e legenda ficam no mapa; o painel lateral fixo e o minimapa saem.
- Celular (tela 4): trilho vira barra de baixo, "Neste ponto" vira folha de baixo, botão "Anotar com foto".

Sai também: emoji (vira `bico()`), cor fixa do que é moldura (vira token), `onclick` em massa (vira delegação).
O mapa em si continua ilha clara.

### D2 — "Projetos de Análise" viram Projetos de verdade, com acompanhamento

Tela 2 do canvas. **Evoluir `projetos_analise`, não criar outra coisa**: o Painel do Gestor, o Dashboard Executivo e o
"Abrir projeto de análise" do alerta já dependem dela.

Um projeto guarda:

1. **A vista**: enquadramento, fundo e camadas por id do catálogo com opacidade, ordem, filtros e estilo — num jsonb
   inspirado no OGC OWS Context GeoJSON (norma aberta), para poder exportar e reabrir igual. Quem abre vê exatamente
   o que quem salvou via.
2. **Áreas, linhas e pontos** desenhados (não só um polígono), e **feições guardadas** a partir do "Neste ponto"
   (um CAR, um alerta) — cada item com geometria PostGIS, nome e cor.
3. **Diário**: anotações com autor e data, presas a um item ou ao projeto, com foto (bucket privado). Só inclusão.
4. **Pessoas**: dono, editores, leitores e quem **segue**. Visibilidade: só eu · pessoas escolhidas · meu setor
   (lotação, regra do organograma). Fecha a RLS aberta de hoje.
5. **Histórico**: cada mudança registrada (trilha imutável), inclusive a vista.
6. **Tarefas ligadas**: as notificações/tarefas que o projeto já cria passam a aparecer nele, e o status do projeto
   finalmente muda pela tela (o gatilho da 010 passa a funcionar).

**Acompanhamento** — o que o dono pediu com "para acompanhamento por usuários":

- **"O que mudou desde…"** a última visita ou uma data: alertas DETER novos dentro (ou a até N km) das áreas, focos,
  imóveis do CAR que mudaram de situação, imagem nova sem nuvem, área desmatada somada.
- **Avisos escolhidos por projeto** para quem segue: no sino e, se a pessoa quiser, por e-mail. Conferidos por uma
  rotina no banco depois da coleta diária dos alertas (PostGIS, `ST_DWithin` nas áreas do projeto), com dedupe.
- **Relatório A4 do projeto** no padrão da D3 (tela 3 do canvas).

Projetos existentes viram projetos novos com a sua área como 1º item. `listar_projetos_mapa()` entra numa migration.

### D3 — Um padrão cartográfico único para todo relatório com mapa

Tela 3 do canvas. **Fonte única**: `js/mapa-moldura.js` cresce até cobrir o que o `Carta.mapa` do DIMA faz (as duas
são irmãs), e **toda** saída com mapa passa a desenhá-lo como **SVG composto numa folha de tamanho fixo** (A4 ou A3,
retrato ou paisagem), com o fundo montado a partir dos quadrinhos de imagem. Nenhum relatório desenha norte, escala,
grade, inset ou legenda por conta própria.

Elementos obrigatórios da folha:

| # | Elemento | Regra |
|---|---|---|
| 1 | Título do mapa + subtítulo | o quê, onde e o período dos dados |
| 2 | Timbre | Acre à esquerda, SEMA à direita, protocolo (regra do timbre de sempre) |
| 3 | Moldura com borda dupla | o desenho nunca passa dela |
| 4 | Grade de coordenadas | UTM rotulada (E/N) e graus nas bordas; passo "redondo" automático |
| 5 | Norte | um desenho só para o sistema todo |
| 6 | Escala gráfica **e** numérica | a numérica só vale para a folha impressa a 100% — e diz isso |
| 7 | Referência espacial | SIRGAS 2000 · UTM fuso 18S/19S (EPSG:31978/31979) — nunca "WGS 84" |
| 8 | Mapa de localização | Acre no Brasil + retângulo da área no Acre |
| 9 | Legenda | **gerada do que está desenhado**: o que não aparece não entra; raster com a sua paleta |
| 10 | Fontes | **geradas das camadas desenhadas**, com data de cada uma; o fundo com nome e data da imagem |
| 11 | Notas | "medidas sobre o desenho, sem valor registral"; o que o dado não prova |
| 12 | Elaboração | quem gerou, quando, de que projeto/consulta |
| 13 | Paginação | "Página X de Y" e protocolo em toda página |
| 14 | Coordenada do objeto | centro do imóvel/ponto em graus e UTM no texto do relatório |
| 15 | Letra mínima | 6 pt na impressão (hoje há rótulos de 4–5 pt) |
| 16 | Cores acessíveis | as paletas já validadas para daltonismo; legenda nunca só por cor |

**PDF vetorial** (texto pesquisável, linhas finas nítidas em qualquer zoom): **svg2pdf.js + jsPDF** (MIT), gerado no
navegador. Nada de servidor de impressão: o relatório tem nome e dado de propriedade.

### D4 — Ferramentas de fora (pesquisa no GitHub, licenças conferidas no registro do npm em 20/12/2026)

| Uso | Ferramenta | Licença | Situação |
|---|---|---|---|
| PDF vetorial a partir do SVG | svg2pdf.js 2.9 + jsPDF (já usado) | MIT | adotar |
| Coordenadas UTM SIRGAS | proj4js (já vendorizado) | MIT | manter |
| Desenhar vetores da folha em UTM | d3-geo (`geoIdentity().reflectY`) | ISC | adotar (pequeno, sem dependências) |
| Desenho e edição no mapa | Leaflet-Geoman Free 2.20 (troca o leaflet-draw 1.0.4) | MIT | adotar |
| Tabela de atributos | Tabulator 6.7 | MIT | adotar |
| Análise no navegador | Turf 7 (já usado) | MIT | manter |
| Camadas grandes sem travar (CAR, assentamentos, ZEE) | FlatGeobuf 4.8 | BSD | adotar na etapa de desempenho |
| Desenho independente da biblioteca de mapa | terra-draw | MIT | só se um dia sair do Leaflet |
| 3D do relevo | MapLibre GL (como no DIMA) | BSD-3 | opcional |
| Formato do projeto salvo | OGC OWS Context GeoJSON + subconjunto do estilo MapLibre | aberto / ISC | referência do formato |
| Referência de tela de projetos e impressão | MapStore2, QWC2, GeoLibre | BSD/MIT | só para estudar |

**Não usar**: leaflet-easyPrint e leaflet.browser.print (parados, só imagem), inkmap (CeCILL-C, só PNG), cartela e
mapsmith (AGPL/GPL), Leaflet.Graticule (arquivado, sem licença), dom-to-image original (parado), Leaflet 2.0 (beta;
quebra plugins). mapfish-print e QGIS Server só se um dia houver servidor de impressão — e aí com a regra de não
mandar dado pessoal para fora. Biblioteca nova entra no `NOTICE` do mesmo jeito de sempre.

### D5 — CSP (`vercel.json`) antes de portar

`style-src` + `cdn.jsdelivr.net` (Tabulator, Geoman); `connect-src` + `geoservicos.ibge.gov.br` (GetFeatureInfo) e,
se o 3D vier, `s3.amazonaws.com` e `server.arcgisonline.com`. Ou vendorizar as bibliotecas (preferível: o resto do
projeto já faz assim).

---

## 3. Etapas

Cada etapa sai inteira (banco aplicado, testes, linha de base visual) e pode ir à `main` sozinha.

| Etapa | O que entrega | Guarda |
|---|---|---|
| **0 — Base** | catálogo único de camadas registrando os 11 temas; legenda da tela lida do catálogo; `listar_projetos_mapa` versionada; ocorrência sem coordenada **não** é desenhada (sai o `Math.random`); CSP/vendor | testes do mapa existentes + teste do catálogo |
| **1 — Moldura** | trilho, gaveta, catálogo, camadas ativas com ordem, busca, barra de status, celular; emojis e cores fixas da moldura viram `bico()`/tokens | `tests/mapa-*.test.js`, linha de base visual, 390 px sem rolagem lateral |
| **2 — Dados** | "Neste ponto", tabela de atributos, exportar CSV/GeoJSON/KML, link da vista, vistas salvas, preferências na conta como espelho de chaves (todos os temas ligados voltam) | testes novos por peça, com contrafactual |
| **3 — Projetos** | migrations (vista em jsonb, itens com PostGIS, diário, pessoas, histórico; RLS por membro e por setor), desenho/edição com Geoman, guardar do "Neste ponto", lista Meus/Comigo/Do setor | testes SQL em transação desfeita + tela |
| **4 — Acompanhamento** | "o que mudou desde", avisos por projeto (rotina no banco + sino + e-mail), tarefas ligadas, status pela tela, Painel do Gestor atualizado; ROPA se houver dado pessoal novo (fotos do diário) | testes SQL da rotina + tela |
| **5 — Folha cartográfica** | moldura única em SVG (D3, 16 elementos), PDF vetorial, A4/A3; aplicada à impressão do mapa e ao relatório do projeto | `tests/relatorios-mapa-padrao.test.js` ampliado: elementos presentes, letra ≥ 6 pt, legenda = desenho |
| **6 — Relatórios existentes** | laudos CAR/UC, CAR na UC (com mapa geral da UC sempre), dossiê, Biomonitor, Água (mapa no PDF/PPTX), RH; os defeitos da seção 1.3 corrigidos | mesmo teste, um caso por relatório |
| **7 — Opcionais** | analisar área (do DIMA, sem guardar), 3D, FlatGeobuf nas camadas grandes, projeto disponível sem sinal no celular | a decidir |

As etapas 0–2 são as que mudam o uso diário; 3–4 respondem ao "salvar projetos para acompanhamento"; 5–6 respondem à
revisão dos relatórios e podem andar em paralelo com 3–4.

---

## 4. Decisões do dono (20/12/2026)

- **Visibilidade**: projeto novo nasce visível para o **setor** (lotação de quem cria, regra do organograma).
- **Avisos**: **só no sino** (sem e-mail).
- **Ordem**: começar pela **tela do mapa** (etapas 0–2).
- Sem resposta, seguem o padrão proposto: projeto sem sinal no celular fica para a etapa 7; A3 só se pedirem na etapa
  5; a lista global `car_marcados` é revista na etapa 3 (marcar = guardar no projeto).

## 5. Andamento

- **Etapa 0 — entregue (20/12/2026)**:
  - `js/mapa-catalogo.js` (catálogo único, vindo do DIMA, grupos do SIGUC) e `js/mapa-catalogo-camadas.js` (os temas
    registrados na mesma ordem da legenda antiga).
  - `_atualizarLegendaMapa` só lê `MapaCatalogo.legenda()`.
  - Ocorrência desenhada pela `localizacao` real; sem ponto, fica fora do mapa e o painel conta quantas. O banco não
    tinha nenhuma ocorrência em 20/12, então nada some da tela de ninguém.
  - Migration 372 versiona `listar_projetos_mapa()` (estava só no banco).
  - Teste `tests/mapa-catalogo.test.js`. CSP e bibliotecas novas ficam para as etapas 1 e 2, quando forem usadas.
- **Etapa 1 — entregue (20/12/2026)**:
  - `js/mapa-webgis.js` + `css/mapa-webgis.css` (do DIMA, com outro nome: o SIGUC já tem `js/mapa-moldura.js`).
  - Mapa na área toda; trilho (Catálogo · Ativas · Alertas · Projetos · Ferramentas); gaveta com os 11 temas agrupados
    e, no fim, os blocos do antigo painel Exibição; tema abre na gaveta e "Catálogo" volta; clicar no mapa não fecha.
  - Camadas ativas com olho, opacidade (imagens e meio físico), legenda, enquadrar, configurar e ordem lembrada.
  - Busca (UC, TI, assentamento, município, código do CAR no SICAR, coordenada em graus e UTM) e barra de status
    (graus, UTM, escala que se digita, data da imagem, SIRGAS 2000).
  - Celular: trilho embaixo e gaveta como folha de baixo. Comparar imagens fecha a gaveta; popups se afastam dela.
  - Sem emoji na moldura (temas, títulos dos painéis, mapa base). Os ~280 emojis de dentro dos painéis e as cores fixas
    ficam para quando a ferramenta deixar de ser ilha clara.
  - Testes: `tests/mapa-webgis.test.js` (13) no lugar de `tests/mapa-barra-camadas.test.js`.
- **Etapa 2 — entregue (20/12/2026)**:
  - `js/mapa-dados.js`: "Neste ponto" à direita (janelas das áreas + outras áreas no ponto + PRODES/IBGE por
    GetFeatureInfo; balão de ponto continua balão), tabela de atributos (Tabulator 6.7.1 em `js/vendor/`) com procura,
    seleção, "só o que está na tela", retângulo e "o que está dentro", exportar CSV/GeoJSON/KML.
  - `js/mapa-vista.js`: link da vista, vistas salvas, "como deixei" (camadas e fundo voltam ao abrir) e espelho das chaves
    na conta (`preferencias_mapa.dados.chaves`, sem tabela nova).
  - Ações "Guardar no projeto", "Criar tarefa" e "Relatório do imóvel" do "Neste ponto" ficam para a etapa 3 (dependem do
    projeto novo).
  - Testes: `tests/mapa-dados.test.js` (9).
- **Etapa 3 — entregue (20/12/2026)**:
  - Banco: migrations 373 (estrutura, RLS por `projeto_pode`, RPCs), 373b (setor dos projetos antigos, área antiga como
    1º item, ROPA TRAT-023) e 373c ("setor" = a linha do setor: a unidade, acima e abaixo). 27 testes de acesso em produção
    (transação desfeita): `supabase/tests/mapa/10_projetos.sql`.
  - Tela: `js/mapa-projetos.js` — lista Meus/Comigo/Do setor com procura; detalhe com itens (desenhar área/linha/ponto,
    mudar desenho, nome/cor, tirar), vista (guardar/abrir), pessoas (editor/leitor), seguir, diário e histórico;
    "Guardar no projeto" no "Neste ponto"; Geoman 2.20.9 em `js/vendor/`; leaflet-draw saiu do mapa.
  - `car_marcados` continua lista única (RLS aberta a quem está logado): virar "guardar no projeto" fica para quando o dono
    decidir apagar a lista antiga — hoje há 1 imóvel marcado.
  - "Criar tarefa" e "Relatório do imóvel" no "Neste ponto" ficam para a etapa 4 (tarefas ligadas ao projeto).
  - Testes: `tests/mapa-projetos.test.js` (10).
- **Etapa 4 — entregue (20/12/2026)**:
  - Banco: migrations 374 e 374b (aplicadas). "O que mudou desde" (alertas, focos, área desmatada, anotações e alterações),
    avisos a quem segue com escolha por assunto (só sino), rotina diária com dedupe (pg_cron 10:05 UTC), raio em km, visitas,
    tarefas ligadas, situação do projeto fechando a notificação de origem, `criar_projeto_de_notificacao` (o "Criar projeto" do
    Painel do Gestor nunca tinha funcionado). 25 testes em produção (transação desfeita): `supabase/tests/mapa/20_acompanhamento.sql`.
  - Tela: sino no botão Projetos do trilho (o Painel do Gestor só aparece no menu da DEUC), lista de avisos, "N novidades" nos
    cartões, seção "O que mudou" com período e "Mostrar no mapa", raio, janela de avisos ao seguir, seção Tarefas; Painel do
    Gestor com "Abrir no mapa".
  - Ficaram de fora: imóveis do CAR que mudaram de situação e "imagem nova sem nuvem" (os dois vêm de serviço externo, sem
    cópia no banco para comparar); "Criar tarefa" e "Relatório do imóvel" no "Neste ponto" (a tarefa nasce no projeto; o relatório
    do imóvel já está no painel do CAR); relatório A4 do projeto (etapa 5).
  - Testes: `tests/mapa-projetos.test.js` (17).
- **Etapa 5 — entregue (20/12/2026)**:
  - `js/mapa-folha.js` (folha única em SVG, em milímetros, A4/A3, deitada/em pé, com os 16 elementos da D3; legenda e fontes
    geradas do que está desenhado no recorte; nenhum texto abaixo de 6 pt) e PDF vetorial com svg2pdf.js 2.9.0 em
    `js/vendor/` sobre o jsPDF 2.5.2 e a DM Sans já usados. Localização com `data/brasil_contorno.geojson` (Natural Earth,
    domínio público) e o limite do Acre de sempre.
  - `js/mapa-imprimir.js`: "Imprimir" do mapa abre a prévia com título, subtítulo, folha, orientação, fundo, camadas de imagem
    e observação; baixa o PDF. O fundo Google da tela não libera a imagem: sai Esri/OSM e a troca fica escrita nas fontes.
  - `js/mapa-projeto-relatorio.js`: "Relatório (A4)" no projeto — página 1 = a folha com os itens (nome e cor na legenda);
    depois dados, itens com o centro em graus e UTM, o que mudou em 30 dias, tarefas, diário e histórico; timbre e
    "Página X de Y · Prot." em todas.
  - A3 entrou como opção da mesma folha (a pergunta 4 ficou respondida assim).
  - Testes: `tests/mapa-folha.test.js` (7: elementos, letra, papel, conta da escala, legenda = desenho, fundo, PDF vetorial A4/A3,
    relatório do projeto).
- **Etapa 6 — entregue (20/12/2026)**, em 4 lotes:
  - Peça nova `folQuadro` (mapa para dentro de relatório) em `js/mapa-folha.js`.
  - Laudos CAR/UC: os mapas Leaflet viraram quadros; corrigidos os defeitos da seção 1.3 (localização de zoom fixo, legenda com
    classes que não existem, UC não desenhada, consolidado com uma cor na legenda, laudo de UC sem os CARs). Código da grade
    Leaflet removido.
  - CAR na UC: mapa geral da UC sempre (tela e PDF, pela prioridade); satélite parcial tira o fundo de todos os quadros; quadro do
    Acre com a UC em traço e o limite do Acre na legenda. Dossiê ao IMAC: dois quadros vetoriais (imóvel e UC com a área marcada).
  - Água: página do mapa no PDF e slide no PPTX (mesa e público). RH: mapa das estações no relatório diário.
  - Biomonitor: "Mapa em PDF" pela folha (praias pela densidade, ninhos pela espécie, posição estimada vazada).
  - Ficaram de fora: Boletim do Tempo (RH, imagens enviadas por quem monta), Painel de Fogo e Alertas/Ocorrências (sem
    exportação), ficha do ninho, AAP de pesquisa e desmatamento por zona de manejo (relatórios sem mapa; entram quando forem
    revistos).
  - Testes: `tests/relatorios-mapa-padrao.test.js` (+2), `tests/car-uc-relatorio.test.js` (+1), `tests/car-uc-cancelamento.test.js`
    (mapas no dossiê), `tests/agua-relatorios.test.js` (+1), `tests/rh-estacoes.test.js` (+1), `tests/biomonitor-mapa-telacheia.test.js` (+1).
- **Etapa 7 — entregue (20/12/2026; o dono escolheu os quatro opcionais)**:
  - **Analisar área**: `js/mapa-analise.js` + migration 375 (`mapa_analisar_area`); nada gravado; relatório na folha.
  - **Relevo 3D**: `js/mapa-3d.js`, MapLibre 5.6.0 em `js/vendor/`, CSP com Terrain Tiles e Esri em `connect-src`.
  - **Camadas mais leves**: `scripts/camadas-leves.js` — versão de desenho do ZEE Fase III até o zoom 10 (ligar ~470 → ~270 ms,
    cada zoom ~300–480 → ~140–250 ms, medido no navegador); `uc_acre`/`ti_acre` a 6 casas. FlatGeobuf medido e descartado
    (feições do tamanho do estado; o custo é o número de vértices).
  - **Projeto em campo sem sinal**: app `pages/projeto-campo.html` (6º PWA) + migration 377 (`projeto_diario_campo`).
  - Testes: `tests/mapa-analise.test.js` (4), `tests/mapa-3d.test.js` (2), `tests/mapa-zee.test.js` (+2),
    `tests/projeto-campo.test.js` (3), `supabase/tests/mapa/30_diario_campo.sql`.
  - Ficam para depois: foto na anotação de campo, aviso de privacidade próprio do app de campo, APK do app de campo.

## 6. Perguntas que estavam abertas (respondidas acima)

1. **Visibilidade padrão** de um projeto novo: só quem criou, ou o setor inteiro?
2. **Avisos por e-mail** ou só no sino?
3. **Projeto no celular sem sinal** (levar as áreas e anotar offline) entra agora ou fica para depois (etapa 7)?
4. **Folha A3** além da A4?
5. `car_marcados` hoje é uma lista única do sistema: passa a ser **por projeto** (marcar = guardar no projeto)?
6. Ordem: começar pela **tela** (etapas 0–2) ou pelos **relatórios** (etapas 5–6)?
