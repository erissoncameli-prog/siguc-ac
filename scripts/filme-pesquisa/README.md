# Filme de lançamento da plataforma de pesquisa

Material da proposta de 27/12/2026. **O roteiro espera a aprovação do dono; o filme ainda não foi produzido.**
A prévia com voz e quadros está no artifact "Roteiro do filme de lançamento" (https://claude.ai/artifact/CRHrHRjUQSnZo5ZcFpUi4A).

## Regras do filme
- Nunca dizer nem mostrar o nome antigo do sistema: `capturar.js` troca por SEMA/AC só na gravação. No filme é "a nova plataforma de pesquisa do Acre".
- Telas reais com pessoas e pesquisas inventadas. Números e estudos saem de `pesquisa_banco_publico`: conferir de novo antes de gravar a voz.
- Não prometer: prazo de resposta, PDF lido na plataforma, aviso por e-mail, envio automático ao SiBBr.
- Os créditos das fotos (CC BY) e do Copernicus entram no fim do filme.
- Não mostrar a tela de entrada do app de campo: o ícone dela é o das Brigadas.

## Voz (ElevenLabs, modelo eleven_v4)
Isabela `Pxxu743NJcLUqO1QxfD6` (recomendada, 141 s) ou Leo Antonio `EbiSUflQjzm4g7S895SC` (130 s). O texto e o tempo de cada frase estão em `previa.html`.

## Refazer os quadros
1. `python3 -m http.server 5500` na raiz do repositório.
2. Salvar a resposta de `pesquisa_banco_publico` em `publico.json` e as logos de Configurações em `logoGoverno.png` e `logoSecr.png`, nesta pasta.
3. `mkdir -p out`, depois `node capturar.js publica portal mesa app`, `node planos-limpos.js` e `node foto.js` (com `NODE_PATH=$(npm root -g)`).

Montagem do filme: HyperFrames (Apache 2.0, `npm i hyperframes`) com GSAP. Testado em 1920 × 1080 a 60 quadros por segundo.
