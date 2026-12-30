# Primeiros cadastros — o roteiro que pergunta o que falta

Pedido do dono em 29/12/2026: um roteiro dos cadastros necessários para começar a usar todos os módulos, com preenchimento guiado, que some depois de feito.
Proposta apresentada antes de programar; o dono aprovou "pode começar a etapa 1 com as opções recomendadas". **Cada etapa só vai ao ar com o "sim" dele.**

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | A tela Primeiros cadastros, o aviso na Visão Geral, o item do menu, a faixa no módulo e os 17 passos de pessoas, Frota, Patrimônio e TI | pronta no ramo, espera o "sim" |
| 2 | Os passos do DEUC, das Brigadas, do Biomonitor, da Água, das Plataformas de Coleta e do Diagnóstico | não começou |
| 3 | Último passo de cada pessoa (foto e telefone) e o que vence todo ano, com aviso no sino 30 dias antes | não começou |

## Decisões do dono

1. Cada setor preenche o que é dele. O Super Admin vê tudo e pode fazer tudo.
2. O módulo avisa no alto da tela e deixa usar. Nada é bloqueado.
3. Feito some de vez, para todos. Se o cadastro ficar vazio de novo, quem mostra é a tela do módulo.
4. O que vence todo ano fica fora do roteiro (etapa 3: aviso no sino).
5. "Deixar para depois" lembra em 7 dias, só para quem clicou.
6. Foto e telefone entram como último passo de cada pessoa, opcionais (etapa 3).
7. A etapa 1 primeiro; as outras só depois de novo "sim".

## Os 17 passos da etapa 1

"Trava" = sem isso, algum módulo não funciona. São os que aparecem em "Para começar".

| Passo | Quem faz | Trava | Está feito quando |
|---|---|---|---|
| Setor de cada pessoa | Super Admin | sim | toda conta de mesa ativa tem setor, por lotação ou por cargo |
| Quem chefia o transporte | Super Admin | sim | a unidade dona da Frota tem titular que não é só de consulta |
| Quem chefia a TI | Super Admin | sim | o mesmo, na dona dos Chamados |
| Quem cuida do patrimônio | Super Admin | sim | alguém além do Super Admin edita o Patrimônio |
| Chefia dos outros setores | Super Admin | | nenhum cargo de chefia vago |
| Servidores sem conta | Super Admin | | há pelo menos um cadastrado |
| Fonte de recurso | Transporte | sim | há uma ativa |
| Contrato de combustível | Transporte | sim | há um ativo (depois da fonte) |
| Veículos | Transporte | sim | há um que não foi baixado |
| Motoristas | Transporte | sim | há um ativo |
| Licenciamento dos veículos | Transporte | | todos têm a data (depois dos veículos) |
| Revisão dos veículos | Transporte | | todos têm revisão programada (depois dos veículos) |
| Compras sem ficha | Patrimônio | sim | o que o Fundo Amazônia e o ASL já compraram tem ficha |
| De quem são os bens dos projetos | Patrimônio | | nenhum projeto "a confirmar" |
| Vida útil das categorias | Chefia do Patrimônio | | todas conferidas pela contabilidade |
| Horário de atendimento da TI | TI | | conferido |
| Computadores e impressoras | TI | | há pelo menos um |

A conta exata de cada um está em `_rot_conta` (migration 476). O texto está em `js/roteiro.js`.

## Como funciona

- **Quem diz que está feito é o dado, nunca a pessoa.** `roteiro_passos()` confere os cadastros; o que terminou é gravado em `roteiro_feitos` e não é mais
  perguntado. Quem cadastrar direto na tela do módulo também termina o passo.
- **Nenhum formulário novo.** A tela carrega os arquivos da tela de origem na hora de perguntar e usa os mesmos campos e a mesma gravação. Mudou um campo de
  veículo, muda aqui sozinho.
- **Três jeitos de perguntar**: cadastrar um (veículo, contrato), completar vários numa lista (setor de cada pessoa) e conferir o que já existe (horário da TI).
- **"Não se aplica"** pede o motivo e vale para todos; só o Super Admin volta atrás.
- **"Passar para outra pessoa"** cria uma tarefa em Tarefas e Reuniões. Só aparece quando mais alguém pode fazer aquele cadastro.
- **Quem não tem nada a fazer não vê nada**: nem item no menu, nem aviso, nem faixa.

## Passo novo

1. Linha em `_rot_catalogo`, conta em `_rot_conta` e, se for outro grupo de pessoas, `_rot_gente`, em migration nova.
2. Texto em `ROT_PASSOS` (`js/roteiro.js`) e o que a tela faz em `ROT_FAZER` (`js/roteiro-tela.js`).
3. O teste compara as três listas e reprova se faltar uma.

## Testes

`bash supabase/tests/roteiro/local/rodar.sh` (banco, dados inventados) e `tests/roteiro.test.js` (página real).

## Só o dono pode

- Dizer quem chefia o SETLOG e a DITEC e quem cuida do patrimônio. Sem isso, os passos da Frota, do Patrimônio e da TI ficam todos com o Super Admin.
