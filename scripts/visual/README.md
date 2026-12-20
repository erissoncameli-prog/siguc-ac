# Ferramentas da migração para o visual do DIMA

Apoio à Parte 4 do plano (`docs/visual/plano.md`): converter uma tela de mesa para `body.mesa`.
A receita, as regras e os achados de cada lote estão no `CLAUDE.md`, seção
"Regra do sistema — migração para o visual do DIMA".

| Arquivo | Para quê |
|---|---|
| `conv.py` | `extrair_style(pagina, css, cabecalho)` tira o `<style>` da página para `css/<css>.css` já com as cores em tokens; `cabeca(pagina, [css…])` põe `theme-color`, `mesa.css`, o CSS da tela, `tema.js` e `body.mesa`; `cores_inline(html)` troca cor fixa por token dentro de `style=""`; `em_pagina(pagina, fn)` aplica uma função ao HTML; `edit(caminho, [(antigo, novo)…])` troca trechos exatos e falha se algum não existir. |
| `foto.js` | Fotografa a tela com o Supabase falso, em claro/escuro e 1280/390 px, com dados de exemplo opcionais. |
| `pw.config.js` | Roda os testes com o Chromium já instalado no ambiente. |

Uso típico (na raiz do repositório):

```bash
python3 -m http.server 5500 &                      # servidor local dos testes
python3 - <<'PY'
import sys; sys.path.insert(0, 'scripts/visual')
import conv
conv.extrair_style('frota-contratos', 'frota-contratos', 'Contratos da Frota — só tokens')
conv.cabeca('frota-contratos', ['frota-contratos'])
conv.em_pagina('frota-contratos', conv.cores_inline)
PY
NODE_PATH=node_modules node scripts/visual/foto.js frota-contratos 1280 escuro
npx playwright test tests/visual-casca.test.js tests/ui-estados.test.js --config scripts/visual/pw.config.js --reporter=line
node scripts/inventario-visual.js && bash scripts/guardrails.sh
```

Cuidados que a conversão mecânica NÃO resolve (conferir à mão, tela a tela):

- cor de DADO (gráfico, marcador de mapa, paleta validada) não vira token — `conv.cores` troca tudo que
  está no mapa `MAPA`; em tela com gráfico, restaure as cores de dado ou use um mapa só de neutros;
- texto branco sobre fundo colorido fica `#fff` (o `conv` já protege `color:#fff`);
- emoji → `bico('nome')`; `confirm()`/`alert()`/`prompt()` → `sigucConfirmar`/`sigucAviso`/janela própria;
- gaveta lateral = `.mesa-ov.mesa-gaveta`; janela criada pelo JS leva `mesa-ov` e botão `data-fechar`;
- tabela dentro de `.table-wrap`; aviso = texto colorido em cartão neutro, sem faixa lateral;
- teste de tela convertida grava `siguc_tema` antes de abrir (senão a pergunta Claro/Escuro intercepta cliques).
