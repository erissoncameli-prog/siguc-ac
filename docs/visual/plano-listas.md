# Plano: a organização das Demandas ao IMAC nas demais telas

Aprovado pelo dono em 27/12/2026 para as etapas 0 e 1. As outras só começam depois de novo "sim".

## Ideia

Uma peça só (`js/lista-detalhe.js` + `css/lista-detalhe.css`). Cada tela declara apenas os grupos, os filtros, a linha, o detalhe e o botão
principal. Regras, permissões, banco, endereços das páginas, PDF e apps de campo não mudam.

| Organização | Telas |
|---|---|
| 1. Fila de decisão: filtros, lista, detalhe | painel-gestor, frota-viagens, frota-abastecimentos, frota-manutencao, frota-tarefas, frota-solicitar, biomonitor-equipamentos |
| 2. Conferência: lista estreita e ficha larga (`fichaLarga`) | pesquisas, agua-conferencia, agua-laudos, validacao-campo, biomonitor-validacao |
| 3. Cadastro | unidades, usuarios, estrutura-organizacional, admin-brigadas, admin-biomonitor, biomonitor-bercarios, frota-veiculos, frota-contratos, frota-inspecoes, agua-pontos, rh-estacoes, socio-questionarios |
| 4. Painel com filtros à esquerda | relatorios, relatorios-biomonitor, relatorios-brigadas, painel-fogo-desmatamento, agua-relatorios |

As outras telas ficam como estão.

## Etapas

| Etapa | O que entra | Situação |
|---|---|---|
| 0 | Peça comum tirada da tela do IMAC, sem mudança visível | feita (27/12) |
| 1 | Avisos, Cancelamentos observados e Pesquisas | feita (27/12) |
| 2 | Água: Conferência e Laudos | no site (27/12) |
| 3 | Frota: Viagens, Abastecimentos, Manutenção, Tarefas, Solicitar | no site (27/12) |
| 4 | Brigadas e Biomonitor: as duas validações e Equipamentos | no site (27/12) |
| 5, 1ª parte | Unidades, Usuários, Estrutura Organizacional, Brigadas, Administrar Biomonitor, Berçários | no site (27/12) |
| 5, 2ª parte | frota-veiculos, frota-contratos, frota-inspecoes, agua-pontos, rh-estacoes, socio-questionarios | pronta no ramo de trabalho (28/12); falta o "sim" para o site |
| 6 | Painéis | opcional |

Cada etapa termina com fotos no computador e no celular, nos dois temas, testes e Ajuda da tela em dia. Só vai para a `main` com o "sim" do dono.

## Converter uma tela

Cadastro não chama `imtCriar` direto: usa `cadTela`, `cadAbrir` e `cadFicha` (`js/cadastro.js`). Exemplo curto: `js/usuarios.js`; com abas: `js/unidades.js`.

1. Na página: `css/lista-detalhe.css`, `js/lista-detalhe.js` antes do script da tela, e a tela em `js/<tela>.js`.
2. Escrever a `def` (campos, marcas, texto da busca, antiga, ordenar). O 1º campo é o principal: "o que fazer" ou "de quem é a vez".
   Cada item cai em um grupo só, e o mais urgente vem primeiro.
3. `imtCriar({...})` com linha, topo, passo, corpo e ação. Ação sobre um item é `tela.formulario(...)`; janela (`imtJanela`) só para cadastro novo.
   Se a tela já tem uma ficha pronta, usada também em outras páginas, ela não é refeita: entra como `propria` (exemplo: `aguaFichaNaColuna`, em
   `js/agua-ficha.js`). A peça cuida do lugar, da seleção e da tela cheia; a ficha, do conteúdo e da pergunta antes de sair.
   Filtro com muitas opções leva `todos: 'Todos os rios'` e vira lista suspensa.
4. Teste (banco falso pronto em `tests/fixtures/banco-falso.js`): o número de cada filtro = as linhas depois do clique; um botão amarelo por vez; o que foi digitado não se perde; celular sem rolar
   de lado e com alvos de 44 px; `tests/fixtures/contraste.js` nos dois temas.
5. Ajuda da tela (`js/ajuda/*.js`, com `SigucAjuda.pecas`): os alvos são `#<id>-grupos`, `#<id>-filtros`, `#<id>-passo` e a ficha.
