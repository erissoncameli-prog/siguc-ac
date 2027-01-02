# Vídeo de apresentação do Sigabio, "Da floresta ao contrato"

Três versões da mesma gravação de voz: **horizontal** (1920 × 1080) e **vertical** (1080 × 1920), com 4 minutos e 16 cenas, e **resumida** (150 segundos, 12 cenas). Roteiro no documento "Roteiro do vídeo do Sigabio" (https://claude.ai/artifact/7q46xXHUdxgdyERsfUBW5T, aba "Roteiro de 4 minutos"). **Vídeo, voz, sons e telas não ficam no repositório.**

## Regras
- **A voz conta a história e a tela informa**: número só na tela. Voz = a do dono, clonada na conta dele do ElevenLabs (`voices_list_mine`, modelo `eleven_v4`). Nunca escrever o identificador da voz em arquivo.
- Gravar a voz gasta crédito: só depois do "sim" do dono ao texto, com o custo dito antes.
- Telas de verdade com pessoas, imóveis e números **inventados** (as montagens dos testes), e o aviso "com dados de exemplo" no canto. As duas páginas públicas usam o que está publicado.
- A área de desmatamento é um desenho inventado. Nunca um alerta de verdade nem o nome da unidade.
- Contratos ainda não existem no sistema: selo "Próximo passo" na cena inteira. Não dizer que REM, Progestão e Fundo Clima já são acompanhados.
- O QR do telão leva a sema.ac.gov.br. O nome do gestor da unidade é tirado do painel "Neste ponto".
- Números a conferir antes de gravar: 568 ninhos, cerca de 6.500 filhotes, 35 campanhas em 17 pontos, 195 estudos, 86 setores.

## Arquivos
- `roteiro.json`: o texto, com `|` entre as legendas, e as versões (duração, andamento da voz, cenas). `tempo.py`: o instante de cada palavra, estimado ou tirado da gravação, sempre fechando na duração da versão; faz também `legenda.srt`.
- **Em pé**: `pe(deitado, em pé)` escolhe a medida; a janela fica alta e mostra só parte da tela, para a letra continuar grande. Cena que a versão não tem some sozinha (`em()` devolve um instante que nunca chega).
- `src/cenas.js`: as cenas. **Todo instante sai das palavras**: `em('mapa', 'Toca em')`. Nunca escrever o segundo à mão; mudou a voz, só `tempo.py` roda de novo.
- `src/mundo.js`: mapa em relevo e câmera. `src/organograma.js`, `src/desenhos.js` (praia, casas). `src/base.js`: janelas, celulares, letras.
- `telas.js`: as fotos das telas e as caixas de destaque. `som.py`: voz, trilha e efeitos.

## Refazer (pasta de trabalho `P`, fora do repositório)
1. `python3 scripts/filme-pesquisa/unidades/satelite.py P/sat`; `P/DMSans.ttf` (Google Fonts); logos de Configurações em `P/logos/logoGoverno.png` e `logoSecr.png`.
2. `npm i three@0.180 esbuild @supabase/supabase-js` numa pasta à parte (`NM` = o `node_modules` dela).
3. Servidor na raiz (`python3 -m http.server 5500`) e `NM=… node telas.js P/t`.
4. `sh monta.sh P $NM [completa|curta] [em-pe]`; conferir com `node quadros.js P folha.jpg 4 620 mapa:8 campo:6`. Uma pasta de trabalho por versão (as pastas pesadas podem ser atalhos).
5. Voz: gravar tudo de uma vez, uma linha em branco entre as cenas, com "Siga Bio", "Imac", "Ibama" e "Rem" escritos assim (é como se fala). Salvar `P/voz/voz.mp3` e `P/voz/palavras.json` (a transcrição com o tempo) e repetir o passo 4.
6. `python3 som.py P/d/tempo.json P/sons P/som.wav P/d/voz.wav`. A trilha e os efeitos são os do filme da pesquisa, no fluxo "Lançamento pesquisa SEMA" do ElevenLabs (já pagos).
7. `sh grava.sh P 30 0 240` (uns 15 minutos em 4 núcleos) e `sh junta.sh P P/som.wav saida.mp4`.
