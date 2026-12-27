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
