# Primeiros cadastros — o roteiro que pergunta o que falta

Pedido do dono em 29/12/2026: um roteiro dos cadastros necessários para começar a usar todos os módulos, com preenchimento guiado, que some depois de feito.
Proposta apresentada antes de programar; o dono aprovou "pode começar a etapa 1 com as opções recomendadas". **Cada etapa só vai ao ar com o "sim" dele.**

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | A tela Primeiros cadastros, o aviso na Visão Geral, o item do menu, a faixa no módulo e os 17 passos de pessoas, Frota, Patrimônio e TI | no ar desde 30/12/2026 |
| 2 | Os 18 passos do DEUC, das Brigadas, do Biomonitor, da Água, das Plataformas de Coleta e do Diagnóstico | no ar desde 30/12/2026 |
| 3 | Foto e telefone de cada pessoa, contrato dos monitores, prazos da norma de pesquisa, quem recebe o relatório dos rios e o aviso no sino do que vence todo ano | no ar desde 31/12/2026 |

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
| Chefia dos outros setores | Super Admin | | nenhum cargo de chefia vago ; **pausada** em 02/01/2027, até saírem as portarias |
| Servidores sem conta | quem cuida do Quadro de pessoal (486) | | há pelo menos um cadastrado, sem contar quem tem conta (482); é no Quadro de pessoal |
| Fonte de recurso | Transporte | sim | há uma ativa |
| Contrato de combustível | Transporte | sim | há um ativo (depois da fonte). É o mesmo registro de Contratos (487): cadastrado em qualquer dos dois, termina |
| Veículos | Transporte | sim | há um que não foi baixado |
| Motoristas | Transporte | sim | há um ativo |
| Licenciamento dos veículos | Transporte | | todos têm a data (depois dos veículos) |
| Revisão dos veículos | Transporte | | todos têm revisão programada (depois dos veículos) |
| Compras sem ficha | Patrimônio | sim | o que o Fundo Amazônia e o ASL já compraram tem ficha |
| De quem são os bens dos projetos | Patrimônio | | nenhum projeto "a confirmar", entre os que já compraram algo (486) |
| Vida útil das categorias | Chefia do Patrimônio | | todas conferidas pela contabilidade |
| Horário de atendimento da TI | TI | | conferido |
| Computadores e impressoras | TI | | há pelo menos um |

A conta exata de cada um está em `_rot_conta` (migrations 476, 479, 486 e 487). O texto está em `js/roteiro.js`.

## Os 3 passos de Contratos e Projetos (migration 486)

Primeiro trabalho do agente `primeiros-cadastros` (`docs/roteiro/agente.md`).

| Passo | Quem faz | Trava | Está feito quando |
|---|---|---|---|
| Quem cuida dos contratos | Super Admin | sim | alguém na lista "Quem cuida" de Contratos, com a conta valendo (a chefia da área lê, mas não cadastra) |
| Contratos que estão valendo | quem cuida dos contratos | sim | há um em andamento que não seja de terceirização nem de combustível da frota: esses chegam pela planilha do pessoal e pela pergunta da Frota (487) (depois de quem cuida) |
| Responsável por cada projeto | quem gere os projetos | | todo projeto em andamento e sem tela própria tem responsável |

**Contratos que estão valendo, com o portal nacional (488)**: se há contrato esperando no portal nacional de contratações, o passo diz quantos e abre a lista para conferir e trazer (`contratos.html?roteiro=1&portal=1`).
Sem nenhum, ou antes da primeira consulta, continua mandando à planilha ou ao cadastro à mão. A conta não mudou: trazer do portal é cadastrar contrato. Trouxe um que não seja de terceirização, o passo termina; os que ficarem continuam contados no botão
Portal nacional, e os que forem publicados depois avisam no sino. O número vem de `ct_dados`, e a tela funciona com o banco sem a 488.

## Os 18 passos da etapa 2

| Passo | Quem faz | Trava | Está feito quando |
|---|---|---|---|
| Temporada das brigadas | quem edita Brigadas | sim | nenhuma brigada em uso tem temporada que já acabou ou acaba em 30 dias |
| Contrato dos brigadistas | Brigadas | sim | nenhuma pessoa ativa com contrato vencido: continua, com data nova, ou saiu (depois da temporada) |
| Chefe de cada brigada | Brigadas | sim | toda brigada em uso tem chefe (depois dos contratos, como os três seguintes) |
| Equipe de cada brigadista | Brigadas | | todos com a função Brigadista têm equipe |
| Contato de emergência | Brigadas | | todos têm o telefone |
| Acesso ao aplicativo das Brigadas | Brigadas | | todos têm conta |
| Acesso ao aplicativo do Biomonitor | quem edita o Biomonitor | sim | todo monitor ativo tem conta |
| Cotas de cheia | quem é do DERHQA | sim | toda estação que mede nível tem ao menos uma cota |
| Lugar das estações | DERHQA | | todas têm posição |
| Lugar dos pontos de coleta | quem edita a Água | | todos com a posição conferida em campo |
| Datas da próxima campanha | Água | | há uma campanha com datas |
| Situação das unidades estaduais | quem edita Unidades | | ao menos uma saiu de "Criada" (é como todas vieram na carga) |
| Telefone das unidades | Unidades | | toda estadual tem telefone ou e-mail de trabalho |
| Ano dos planos de manejo | Unidades | | toda estadual com plano tem o ano |
| Modelos de pedido ao IMAC | quem edita o CAR | sim | a versão mais nova de cada modelo foi validada pelo Jurídico |
| Questionário publicado | quem cuida do questionário | sim | há um publicado |
| Campanha com período e lugar | quem cuida do questionário | sim | há uma (depois do questionário) |
| Quem vai aplicar | quem cuida do questionário | sim | há alguém na equipe (depois da campanha) |

- **Estações**: todo gestor e técnico pode editá-las, mas o roteiro só pergunta a quem trabalha no DERHQA. Para os outros seria cobrança errada.
- **Diagnóstico**: nem o Super Admin preenche; ele vê com quem está. Se ninguém cuida, o passo leva a Questionários para indicar alguém.
- **Quem chefia a brigada passa a ter a função Chefe de brigada**: sem ela, o aplicativo não mostra os registros de toda a brigada.

## Os 4 passos da etapa 3

| Passo | Quem faz | Trava | Termina quando |
|---|---|---|---|
| Contrato dos monitores | Biomonitor | sim | nenhum monitor ativo tem contrato vencido (vem antes do acesso ao aplicativo) |
| Quem recebe o relatório dos rios | DERHQA | | há um e-mail na lista. **Só aparece quando houver leitura das estações** |
| Prazos da norma de pesquisa | DEUC que edita Pesquisas | | os 12 prazos foram conferidos |
| Sua foto e seu telefone | cada pessoa | | tem os dois, ou respondeu "Não quero informar" |

- **Foto e telefone são de cada um**: a conta é feita na hora e nunca entra em `roteiro_feitos`. "Não quero informar" não pede motivo e vale só para a pessoa.
- **E-mails do relatório** saíram de `config_sistema`, que qualquer visitante lê, para a tabela fechada `rh_relatorio_emails`. O e-mail só sai quando a chave do serviço de
  envio (`RESEND_API_KEY`) for cadastrada no Supabase.

## O que vence todo ano

Rotina diária `renovacoes_rotina()` (cron `renovacoes-diario`, 5h47 no Acre). Avisa no sino 30 dias antes e de novo quando vence, uma vez cada; para um mês depois.

| O que | Quem recebe | Para onde o aviso leva |
|---|---|---|
| Temporada das brigadas | Brigadas | a mesma pergunta do roteiro |
| Contrato dos brigadistas e dos monitores | Brigadas, Biomonitor | a mesma pergunta, só com quem vence |
| Temporada do Biomonitor sem a próxima | Biomonitor | Administrar Biomonitor |
| Campanha de coleta sem datas | Água | Campanha |
| Substituição de chefia | Super Admin | Estrutura Organizacional |
| Inventário dos bens (um ano) | Patrimônio | Inventários |

- O Super Admin só recebe quando ninguém mais cuida do assunto. Renovou, o aviso sai do sino sozinho.
- Enquanto o roteiro ainda pergunta aquele cadastro, a rotina se cala.
- O contrato de combustível saiu daqui na 487: quem avisa é a rotina dos Contratos (`ct_rotina`), 120, 60 e 30 dias antes, também para quem edita a Frota.
- Já tinham aviso próprio e ficaram de fora: documento de veículo, CNH, credenciamento, autorização de pesquisa, garantia, devolução de bem e revisão anual da LGPD.
- `primeiros-cadastros.html?rever=<passo>` abre uma pergunta só, mesmo já feita (`ROT_REVER`, em `js/roteiro.js`).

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

Quem decide e faz é o agente `primeiros-cadastros` (`docs/roteiro/agente.md`). Os lugares:

1. Linha em `_rot_catalogo`, conta em `_rot_conta` e, se for outro grupo de pessoas, `_rot_pode`, em migration nova. Troque só o trecho, a partir do que está no banco: a 482 e a 483 mudaram pedaços dessas funções.
2. Texto em `ROT_PASSOS` (`js/roteiro.js`) e o que a tela faz em `ROT_FAZER` (`js/roteiro-tela.js` ou `js/roteiro-setores.js`).
3. O teste compara as três listas e reprova se faltar uma.

## Testes

`bash supabase/tests/roteiro/local/rodar.sh` (banco, dados inventados), `tests/roteiro.test.js`, `tests/roteiro-setores.test.js` e `tests/roteiro-renova.test.js` (página real).

## Pôr no ar

Primeiro o site, depois a migration: a tela antiga não conhece os passos novos e não abriria.

## Só o dono pode

- Dizer quem chefia o SETLOG e a DITEC e quem cuida do patrimônio. Sem isso, os passos da Frota, do Patrimônio e da TI ficam todos com o Super Admin.
