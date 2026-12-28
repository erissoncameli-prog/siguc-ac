# Painel de Tarefas no Sigabio — plano, decisões e regras

Trazido do DIMA (mesmo autor) a pedido do dono em 28/12/2026. As seis etapas do conjunto (Pulso e Tarefas) estão em `docs/pulso/plano.md`;
aqui fica a **etapa 3**, a parte principal das Tarefas. **Cada etapa só vai ao ar com o "sim" dele.**

## Decisões do dono

- **Quem passa tarefa**: colegas do mesmo setor entre si; para outro setor, só a chefia. Para si mesmo, qualquer um.
- **Quem vê** (28/12/2026, depois de no ar): cada setor só as dele, e só o Super Admin vê todas. A **restrita**, só quem está nela e o Super Admin.
- **Aberto a todos os setores** na mesma decisão, sem esperar o e-mail (etapa 4). Até lá, o aviso é só pelo sino.
- Brigadista, monitor e motorista ficam de fora: para eles, só o Pulso pelo QR Code.

## Regras (todas no banco, migrations 448 e 449)

- **De quem é a vez** é a conta que organiza a tela (`_tarefa_vez`): `sua`, `conferir` (para você aprovar), `outro`, `acompanha`, `geral`
  ("Outras tarefas": a pessoa vê por causa do setor, por ser chefia ou Super Admin) e `encerrada`.
  Bloqueada, a vez é de quem criou; em revisão, de quem aprova. Por isso tarefa entregue nunca aparece como atrasada.
- **Quem faz entrega; quem criou aprova ou devolve.** Tarefa criada só para si conclui direto. Com subtarefa em aberto, não entrega nem conclui.
- **Ver não é mandar.** O colega do setor e o Super Admin leem e comentam; não mudam, não aprovam e não cancelam. A decisão só passa ao Super Admin
  quando quem criou saiu do sistema ou não respondeu em **10 dias úteis** (sem contar feriado nacional).
- **Setor** é departamento, diretoria ou secretaria. Divisão, núcleo e UC contam no departamento acima. Chefia = quem está cadastrado como chefe no
  organograma, e vale para o que fica abaixo. Com pessoas de dois setores, a tarefa é do setor da primeira, e os dois setores
  veem. Quem passa uma tarefa para outro setor continua vendo, mas os colegas dele não: a tarefa é do setor de quem faz.
- **Pessoa sem setor** só cria tarefa para si e só vê as próprias. Corrige-se em Estrutura Organizacional.
- Mudar o prazo e cancelar pedem o motivo. Editar manda a versão lida: se alguém mudou antes, o banco recusa em vez de apagar o trabalho do outro.
- **Assunto do Sigabio** (demanda ao IMAC, ocorrência, pesquisa, projeto do mapa): `tarefa_assuntos` lê com o acesso de quem abre. Quem não
  pode ver a demanda lê só "fora do seu acesso".
- Aviso no sino para quem precisa agir; quem só acompanha recebe o começo e o fim.
- Nada se apaga: pessoa, subtarefa e arquivo saem com `ativo = false`; tarefa se cancela.

## Quem entra

Todos os perfis de mesa: gestor, técnico, financeiro, secretário, diretor, chefe de departamento, gestor de UC e assistente criam e recebem; o visualizador
participa, mas não cria. Brigadista, biólogo, pesquisador de fora e validadores ficam sem a tela. Para tirar uma pessoa ou incluir uma exceção: Estrutura
Organizacional › Credenciamentos, tela **Tarefas**. Só aparece na lista de "Quem faz" quem tem acesso à tela.

## O que mudou em relação ao DIMA, e por quê

- **Uma tela, um próximo passo.** Cada tarefa mostra um botão principal, o que se espera da pessoa. O resto fica em "Mais opções".
- **Sem arrastar no quadro.** Mudar de situação quase sempre pede um texto (o que foi feito, o que falta), e isso se escreve na ficha.
- **Uma só marca de prioridade**: "urgente".
- **A espera de quem criou também aparece**: quem entregou vê há quantos dias úteis aguarda e cobra por comentário.

## O que ficou para depois

- **Etapa 4**: e-mail por conta Gmail só do Sigabio e cobrança de quem precisa agir.
- **Etapa 5**: tarefas que nascem sozinhas (prazo do IMAC, validação, frota), as **tarefas dos projetos do Mapa das UCs** (hoje em
  `mapa_projeto_tarefas`, com tela própria) e "Minhas tarefas" na Visão Geral. O mapa não veio na etapa 3 porque o painel começou fechado, e quem usa
  o mapa perderia as tarefas de vista. Desde já, uma tarefa pode ser ligada a um projeto do mapa.
- **Etapa 6**: reuniões, lista de presença e comunicados.

A tela "Minhas Tarefas" da Frota (avisos do transporte) passou a se chamar **"Avisos do transporte"**, para não haver duas "Tarefas" no menu.

## Testes

- Banco: `bash supabase/tests/tarefas/local/rodar.sh` (Postgres local descartável; nada toca a produção).
- Tela: `npx playwright test tests/tarefas.test.js`. Os dados vêm das funções de verdade: mudou o formato, refazer com
  `rodar.sh --exemplo > tests/fixtures/tarefas.json`.
- Medido no Postgres local com 2.000 tarefas em aberto: a lista responde em 0,7 s para uma chefia que vê 1.300 e em 1,2 s para o Super Admin, que vê todas.
