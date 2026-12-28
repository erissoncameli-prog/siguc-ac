# Filme de lançamento da plataforma de pesquisa

Roteiro aprovado e filme produzido em 27/12/2026 (voz da Isabela; no fim, "Saiba mais em sema.ac.gov.br"). **Os vídeos, os sons e as telas gravadas não ficam
no repositório** (público e pesados demais): aqui está só o que refaz tudo. A prévia do roteiro está no artifact "Roteiro do filme de lançamento" (https://claude.ai/artifact/CRHrHRjUQSnZo5ZcFpUi4A).

## Regras do filme
- Nunca dizer nem mostrar o nome antigo do sistema: `capturar.js` troca por SEMA/AC só na gravação. No filme é "a nova plataforma de pesquisa das unidades de conservação estaduais".
- **O filme fala só das 9 unidades de conservação ESTADUAIS** (pedido do dono, 27/12), nunca da floresta do Acre em geral: na voz, nos letreiros e no mapa (o resto do Acre fica apagado).
- As fotos foram feitas no Acre, não necessariamente dentro das unidades: o letreiro cita o ESTUDO feito no parque e o crédito diz "foto feita no Acre". Nunca pôr o nome da unidade como se fosse o lugar da foto.
- Telas reais com pessoas e pesquisas inventadas. Números e estudos saem de `pesquisa_banco_publico`: conferir de novo antes de gravar a voz. O "45" da cena da busca é o que a página devolve hoje para "palmeiras" (inclui o assunto "Palmeiras e outras plantas").
- Não prometer: prazo de resposta, PDF lido na plataforma, aviso por e-mail, envio automático ao SiBBr.
- Os créditos das fotos (CC BY) e do Copernicus entram no fim do filme.
- Não mostrar a tela de entrada do app de campo: o ícone dela é o das Brigadas.

## Voz (ElevenLabs, modelo eleven_v4)
Isabela `Pxxu743NJcLUqO1QxfD6` (recomendada, 144 s) ou Leo Antonio `EbiSUflQjzm4g7S895SC` (141 s). O texto e o tempo de cada frase estão em `previa.html`.

**Palavra mal pronunciada** (27/12, "Chandless"): gerar de novo só a frase, com a palavra escrita do jeito que se fala, e encaixar com `filme/emenda.py` no lugar da antiga. O resto da voz, a imagem e as legendas
não mudam; depois rodar `som.py` e trocar só o som do vídeo pronto. Nome de unidade de conservação: conferir a pronúncia com o dono antes de gravar.
"Chandless" se fala XÂN-dles: na voz, escrever **Xândles** (escolha do dono; nas legendas e letreiros continua Chandless). Trechos usados: `0:2.35=0:2.3:.12:.12 11.4:16.65=4.3:9.38:11.66:4.6`.

## Refazer os quadros
1. `python3 -m http.server 5500` na raiz do repositório.
2. Salvar a resposta de `pesquisa_banco_publico` em `publico.json` e as logos de Configurações em `logoGoverno.png` e `logoSecr.png`, nesta pasta.
3. `mkdir -p out`, depois `node capturar.js publica portal mesa app`, `node planos-limpos.js` e `node foto.js` (`node foto.js b0 c1` refaz só esses).

## Refazer o filme (pasta `filme/`)
Um único desenho gera o filme (1920 × 1080, 2min44s) e o corte vertical (1080 × 1920, 44 s). A linha do tempo é GSAP; o fundo (satélite, fotos, capas) e a linha são canvas; os papéis e o
mapa em relevo são three.js; as capas dos estudos são as da própria página (`js/pesquisa-capas.js`).
- `src/tempo.js`: a hora de cada coisa, em segundos. `src/cenas.js`: letreiros e telas. `src/geo.js`: fundo. `src/linha.js`: a linha. `src/tres.js`: 3D.
- `vertical.json`: os trechos do corte vertical. `vertical.css`: o arranjo em pé.
- `som.py`: cortes da voz, trilha que abaixa sob a fala, efeitos. **O deslocamento de cada cena mora em `CENAS`**; mudou ali, mudar `tempo.js` junto.
- `legenda.py` e `legendas.js`: arquivo SRT e as legendas desenhadas.

1. Telas: `node telas-filme.js` (servidor na porta 5500), que grava em `filme/a/`. As fontes `DMSans.ttf` e `DMMono.ttf` (Google Fonts) também vão em `filme/a/`.
2. Sons (ElevenLabs) numa pasta: `voz`, `trilha2`, `mata`, `tambor`, `vento`, `impacto`, `papel`, `toque`, `teclas`, `sino`, `sobe` (.mp3) e `palavras.json`, a transcrição da voz com o tempo de cada palavra.
3. `npm i gsap three@0.180 esbuild` numa pasta à parte e `python3 filme/montar.py <projeto> <pasta>/node_modules palavras.json`.
4. `node filme/grava.js <projeto> saida.mp4 0 4` grava um trecho; rodar vários ao mesmo tempo, um por núcleo, e juntar com o ffmpeg. Abre também no HyperFrames (`npx hyperframes render <projeto> --fps 60`), mais lento.
5. O trecho sai em BT.601 (vem de JPEG): converter para BT.709 na junção, senão os verdes mudam no vídeo.

O QR das telas do filme leva a sema.ac.gov.br, nunca a uma credencial.

## Vídeo das nove unidades para a tela inicial (pasta `unidades/`)
1500 × 1200, com voz da Isabela e legenda na imagem. Uma unidade de cada vez, erguida do mapa em relevo: nome, área, barra do que segue sem desmatamento e do que foi desmatado; cada barra sobe para a sequência do
alto e, no fim, as nove aparecem juntas com o total. Fica livre o que a página de entrada cobre (logos, caixa de texto, corte do celular). Duas versões: **página** (1min34s, sem logos, porque a página já as mostra) e
**divulgação** (1min40s, logos no alto e assinatura no fim).
- **Números** em `dados.json`, tirados do banco em 27/12/2026 (PRODES até 2025): área = `prodes_cobertura` classe `area_total`; desmatada = `d2007` + `residuo` + soma de `prodes_uc_ano`, a mesma conta de `pfdCobertura`.
  Saiu PRODES novo ⇒ trocar os números, `ano` e as frases da voz e da legenda que os citam.
- **Floresta do Rio Liberdade usa o limite do decreto de criação** (decisão do dono, 27/12/2026): 126.360 ha. O sistema ainda tem o limite de 76,6 mil ha. `liberdade.py` guarda o memorial do Decreto 9.716/2004 e confere
  cada vértice pelo azimute e pela distância; `liberdade.geojson` é o limite montado (rio, igarapés e BR-364 pelo traçado do zoneamento da SEMA; mede 125,4 mil ha); `prodes_limite.py` mede o desmatamento nele (4.977,7 ha).
  Dessa área, 42,2 mil ha estão hoje na Terra Indígena Rio Gregório.
- **Relevo** em `relevo.js` (three.js); `unidades.js` tem a câmera, os textos e as barras. `encaixa()` acha sozinho o tamanho e o lugar de cada unidade: limite novo não pede ajuste à mão.
- **Tempo** em `tempo.json`: começo de cada unidade, deslocamento de cada trecho da voz e legendas (no tempo da gravação). Os começos caem em múltiplos de 0,6 s, que é a batida da trilha.
- Voz: escrever **Xândles** e **Antimarí**; as legendas ficam com Chandless e Antimary.
- **Logos** (`logos.py`): versão para fundo escuro, sem placa branca. As letras viram claras; o brasão e a barra amarela ficam como são. A página de entrada faz o mesmo em `js/logo-justa.js`.
1. `python3 unidades/satelite.py <sat> [cenas.json] [só estas]` (Sentinel-2 de cada unidade, uns 5 minutos).
2. `sh unidades/monta.sh <projeto> <sat> DMSans.ttf <pasta .bin com esbuild, ao lado do three>`; `python3 unidades/som.py voz.mp3 <sons do filme> som.wav` e, para a página, de novo com `pagina` no fim.
3. `node filme/grava.js <projeto> 0.mp4 0 24.9 index.html 1500x1200` (um trecho por núcleo, até 99,6 s).
4. `sh unidades/junta.sh trechos.txt som-pagina.wav pagina.mp4` e `sh unidades/junta.sh trechos.txt som.wav divulgacao.mp4 <projeto>/a/logos-topo.png`.

## Vídeo "O CAR nas unidades de conservação" (pasta `car/`)
Roteiro aprovado pelo dono em 27/12/2026 (artifact "Roteiro: o CAR nas unidades de conservação", com as fontes e o que ficou de fora). Duas versões, 1500 × 1200: **completa** (2min55s, 13 cenas, logos no alto e assinatura) e
**curta** (1min45s, 8 cenas, sem logos porque a página de entrada já as mostra). Uma tomada de voz só para as duas (Isabela, `eleven_v4`); a curta usa uma frase própria no lugar das cenas 2 a 5.
- `dados.py` baixa o CAR (SICAR) e os alertas (INPE) e conta. O que ele baixa, a voz e os vídeos não ficam no repositório.
- `telas.js` fotografa telas de verdade com dados inventados, pela mesma montagem dos testes; `tempo.py` põe a voz no tempo e calcula cenas, legendas e saltos da trilha; `car.js` anima; `som.py` monta o som.
- **Instante de uma fala = `K(segundo na gravação)`**, no `car.js` e no `som.py`: nunca escrever o segundo do filme à mão. Mudou a voz, só `tempo.py` muda.
- Nunca mostrar número de cadastro, nome, CPF ou município: imóvel de exemplo é desenho inventado, e tela do sistema diz "com dados inventados".
- **85 alertas em 12 meses = todo alerta do INPE que toca a unidade em 0,3 ha ou mais**, com o Rio Liberdade no limite do decreto. O sistema conta pelo centro do desenho e mostra 84.
- Terra pública = Parque Chandless e as cinco florestas; o CAR é permitido nas duas APAs e na ARIE. A frase é sempre "imóvel particular não cabe": comunidade tradicional pode ter cadastro próprio.
- Redeclaração é indício ("pode ter voltado"), nunca fraude. O SICAR não diz quem cancelou nem quando.

Refazer: `monta.sh` (acima) → `python3 car/dados.py` → servidor na raiz e `node car/telas.js <projeto>/t` → `python3 car/tempo.py <projeto>/d` → esbuild de `car/car.js` no projeto, com uma página por versão
(`window.TEMPO = 'd/completa.json'`) → `filme/grava.js` em trechos → `python3 car/som.py <tempo.json> voz.mp3 <sons> som.wav` → `sh unidades/junta.sh trechos.txt som.wav saida.mp4 [logos-topo.png tempo.json]`.
