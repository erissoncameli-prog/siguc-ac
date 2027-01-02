# PRADA — protótipo e plano de integração

PRADA = Projeto de Recomposição de Áreas Degradadas e/ou Alteradas, peça do PRA-Acre. O Sigabio já faz o diagnóstico do
imóvel (CAR, PRODES, autorizações, embargos, ZEE). O protótipo começa onde ele termina: áreas a recompor, método,
cronograma, mudas, mapas, conferência das regras e minuta em Word.

**Situação (02/01/2027): protótipo, só neste ramo.** Não está no menu, não toca no banco e `docs/` não vai para a Vercel.

## Como abrir e testar

```bash
python3 -m http.server 5500          # na raiz do repositório
# abrir http://localhost:5500/docs/prada/prototipo/

node --test docs/prada/prototipo/testes/*.test.cjs     # 28 testes, ~30 s
# Um HTML só, que abre com dois cliques e sem internet (~17,5 MB; não vai para o repositório):
node docs/prada/prototipo/ferramentas/arquivo-unico.cjs prada-prototipo.html
# Se o Playwright não achar o navegador dele: PW_CHROMIUM=/caminho/do/chromium node --test ...
```

## O que tem em `prototipo/`

| Arquivo | O que faz |
|---|---|
| `js/prada-regras.js` (`prd`) | Contas e regras, sem tela nem rede: prazos, faixas de APP, Reserva Legal, mudas, conferência |
| `js/prada-geo.js` (`prg`) | Área e distância no elipsoide, divisão por etapa, leitura de GeoJSON, KML e shapefile |
| `js/prada-mapa.js` (`prm`) | Folhas cartográficas em SVG (mm, plano UTM), imagens, GeoTIFF enviado, PDF, conferência dos mapas |
| `js/prada-documento.js` (`prw`) | Minuta em Word no padrão dos documentos da SEMA, com as folhas em página deitada e o quadro de vértices; planilha CSV |
| `js/prada-tela.js` (`prt`) | Os seis passos: Imóvel, Áreas, Cronograma, Insumos, Mapas, Conferir |
| `js/prada-exemplo.js` | Imóvel **inventado**, traçado sobre imagens reais, em área que já era pasto em 2008 |
| `ferramentas/` | `imagens.py` refaz os recortes de satélite; `bases.cjs`, os limites leves; `arquivo-unico.cjs` monta o HTML único. Nunca editar `dados/` à mão |

Turf, Proj4js, docx, jsPDF, svg2pdf e toGeoJSON vêm de `js/vendor`. Só `shpjs` e `geotiff` são novas (`prototipo/lib`).

## De onde vem cada regra

| Fonte | O que sai dela | Lida? |
|---|---|---|
| Decreto AC 9.025/2018 | Métodos, prazos (APP 1/5 a cada 2 anos em 10; RL 1/10 em 20), carência, automonitoramento | Sim, no site da SEMA |
| Lei AC 3.349/2017 | PRA-Acre | Numa cópia, não na fonte oficial |
| Catálogo de SAFs do Acre, 2ª edição | Os 12 modelos e as densidades | Sim, no site da SEMA |
| IN SEMA 2/2025 (compensação) | Planta: escala da NBR 8196, vértices, ART | Só os trechos sobre planta, percentual e PRADA |
| Decreto 7.830/2012, art. 2º; IN MMA 2/2014 | Planta em 1:50.000 no mínimo, SIRGAS 2000, o que a planta mostra, imagem georreferenciada | Numa cópia, não na fonte oficial |
| Lei 12.651/2012; Decreto 7.830/2012, art. 19 | Faixas do art. 61-A, arts. 4º, 12, 15, 66 e 67 | **Não relida: conferir** |
| NBR 8196; Decreto 89.817/1984 | Série de escalas; elementos da folha | **Não lidos na íntegra: conferir** |

Sem fonte oficial, e a tela diz isso: 10% para replantio, espaçamentos do plantio de nativas, pixel de até 0,5 mm na folha.

## Forma do Word: de onde veio

A SEMA **não publica um modelo de PRADA** (busca em 02/01/2027: biblioteca de arquivos, páginas e notícias do site). O Word junta peças oficiais:

| Peça do site da SEMA | O que foi usado |
|---|---|
| Nota Técnica nº 18/2026/SEMA, de dezembro de 2026 | Brasão, cabeçalho, endereço, faixas cinza, parágrafos numerados, letra |
| Guia para Elaboração de Subprojetos do PRA (Edital 001/2020, Anexo II) | Ordem dos itens 1 a 10, campos do responsável técnico, grupos de atividades |
| IN SEMA 2/2025, Anexo I (requerimento do CAR e do PRA) | Campos do titular e do imóvel |

Ficaram de fora do guia o orçamento e os valores, que são do convênio. O brasão vem de `sema.ac.gov.br` (`dados/brasao.png`).

Quem define a forma do PRADA é o IMAC (Decreto 9.025, art. 3º, § 3º). Em 29/12/2026 saiu a **IN IMAC nº 7/2026**, que mudou regras do CAR e do PRADA.
Só lemos a notícia da Agência do Acre (30/12/2026): até 4 módulos, o Estado apoia um PRADA simplificado; acima disso, o projeto vai ao IMAC em 60 dias.
**Falta ler a norma** e ver se ela traz modelo. Em 02/01/2027, o site do IMAC não tinha nem a norma nem modelo de PRADA, e `car.ac.gov.br` não respondia.
A norma está no Diário Oficial do Estado de 29/12/2026.

## Mapas

- Quatro folhas: localização e situação, carta-imagem do marco legal, carta-imagem atual e planta. A4; vai a A3 se não couber em 1:50.000.
- A escala numérica vale porque a folha é desenhada em milímetros no plano UTM. Isso difere de `js/mapa-folha.js`, que usa Web Mercator.
- Imagens com data, sensor e fonte: Landsat 5 de 17/07/2008, Sentinel-2 de 23/08/2026 e CBERS-4A (2 m) de 06/08/2025.
  Cobrem das APAs Igarapé São Francisco e Lago do Amapá até o leste de Rio Branco; o CBERS, só o entorno do exemplo.
- Convergência calculada na projeção e declinação pelo WMM 2025, que vale até o fim de 2029.
- A classe de exatidão (PEC) não foi avaliada, e a folha diz isso.
- O brasão e o nome da SEMA ficam no alto da legenda. Quando a legenda precisa do espaço, eles saem.

## Achados no Sigabio (não corrigidos aqui)

1. **Área medida ~0,6% a mais.** `turf.area` mede numa esfera. No imóvel do exemplo dá 356,8 ha, contra 354,6 ha no elipsoide
   (conferido com o pyproj). São 27 usos em 12 arquivos de `js/` e `pages/`. A correção está em `prgArea` (`js/prada-geo.js`).
2. **Reserva Legal em imóvel de até 4 módulos** (`js/mapa-car-dados.js`, `cpnReservaLegal`). O painel diz "sem exigência de
   recompor", mas o art. 67 protege a mata que havia em 22/07/2008: o que foi aberto depois precisa ser recomposto.
3. **Reserva Legal sempre em 80%** (`cpnAnalisarImovel`). Ver a pergunta 3, abaixo.

## Falta decidir ou receber

1. Texto da IN IMAC nº 7/2026 e o modelo de PRADA usado no Escritório do CAR, se houver. A forma do Word é proposta nossa, com peças oficiais (acima).
2. Lista de Espécies da Resolução Conjunta CEMACT/CFE/CEDRFS 01/2018. Até lá, "nativa", "exótica" e "a conferir" são classificação nossa.
3. Jurídico: a redução para até 50% na Zona 1 (Lei 1.904/2007, art. 40, X, na redação da Lei 4.401/2024) fala em "compensação ambiental". Vale também para recompor?
4. Escritório do CAR ou IMAC: há lista de satélites aceitos? Não achamos norma estadual.
5. Qual setor é dono da tela e quem pode ver e editar.

## Integração, em etapas

1. **Tela de mesa**: `pages/prada.html` com `gerarLayout()`, CSS da mesa no lugar de `css/prada.css`, menu e permissão do setor dono.
2. **Abrir pelo painel do CAR**: botão no painel do imóvel que traz limite, situação, módulos, zona (`zimDoImovel`) e PRODES (`cpnAnalisarImovel`).
3. **Imagens**: Sentinel-2 por `/api/sentinel`; Landsat de 2008 e CBERS-4A por leitura parcial no servidor, como em `api/_sentinel-cog.js`.
4. **Banco**: projeto salvo, com RLS e histórico. Nome e documento do titular seguem a regra do CAR (máscara no servidor e registro de acesso).
5. **Acompanhamento**: avisos dos relatórios de automonitoramento, a cada 2 anos da assinatura do TCA.

Piloto sugerido: APA Igarapé São Francisco, que já tem hidrografia, nascentes e APP antropizada no mapa.
