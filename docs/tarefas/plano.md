# Painel de Tarefas no Sigabio — plano, decisões e regras

Trazido do DIMA (mesmo autor) a pedido do dono em 28/12/2026. As seis etapas do conjunto (Pulso e Tarefas) estão em `docs/pulso/plano.md`;
aqui ficam a **etapa 3**, a parte principal das Tarefas, e a **etapa 6**, reuniões, presença e comunicados, adiantada a pedido do dono em 28/12/2026
("as tarefas têm que gerar reuniões e outras atividades, conforme no DIMA"). **Cada etapa só vai ao ar com o "sim" dele.**

## Decisões do dono

- **Quem passa tarefa**: colegas do mesmo setor entre si; para outro setor, só a chefia. Para si mesmo, qualquer um.
- **Quem vê** (28/12/2026, depois de no ar): cada setor só as dele, e só o Super Admin vê todas. A **restrita**, só quem está nela e o Super Admin.
- **Aberto a todos os setores** na mesma decisão, sem esperar o e-mail (etapa 4). Até lá, o aviso é só pelo sino.
- Brigadista, monitor e motorista ficam de fora: para eles, só o Pulso pelo QR Code.

## Regras (todas no banco, migrations 448 a 452 e 457)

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

## Reuniões, presença, agenda e comunicados (migrations 450 a 452)

- **Tipos com campos próprios**: Diligência (para quem vai o pedido, documento, quando responderam), Ação administrativa e Análise ou revisão, além da Reunião.
- **Reunião**: dia, hora, lugar ou link, pauta e quem participa, de qualquer setor. Cada um responde se vai. Mudar o dia ou a hora pede o motivo, avisa todos e pede
  a resposta de novo. O sino lembra um dia e uma hora antes. "Pôr na minha agenda" baixa um arquivo que o calendário do celular abre; remarcada, o mesmo
  arquivo troca o evento em vez de criar outro. Depois da hora, quem organizou escreve **o que foi decidido**, e dali cria as tarefas e a próxima reunião.
- **Uma puxa a outra**: tarefa ou reunião criada a partir de outra leva a unidade, o assunto e a ligação; a ficha das duas mostra o caminho.
- **Lista de presença por QR Code, no modelo de papel da SEMA** (migration 457, 29/12/2026): abre sozinha 15 minutos antes, fecha 2 horas depois. A pessoa
  preenche nome, lotação, e-mail e telefone (se tiver), cor ou raça, idade, gênero e se autoriza compartilhar os dados. Quem tem conta encontra quase tudo
  preenchido. Quem está sem celular é incluído por quem organiza, e para lugar sem internet há a lista em branco para imprimir. Antes da primeira assinatura,
  quem organiza pode desligar o perfil (reunião interna) e ligar o uso de imagem. Sai em PDF deitado e Excel, e cada download fica no histórico.
- **Agenda**: o mês com reuniões e prazos, com os mesmos filtros da lista.
- **Comunicados**: a chefia envia ao setor, o Super Admin a todos. Escrever salva um rascunho; enviar é outro passo, com o número de pessoas à vista, e dá para
  agendar. Quem recebe confirma com "Estou ciente"; quem enviou vê quem falta e lembra, no máximo uma vez por hora.

**Diferente do DIMA, e por quê**: lá, sexo, raça e idade ficam na mesma linha do nome. Aqui ficam ao lado do nome só de quem autoriza; os demais
ficam guardados **sem ligação com a pessoa**, só em totais. O que lá sai por e-mail (convite, link pessoal, lembrete, ciência pelo link) espera a etapa 4.

### Lista de presença: decisões do dono em 29/12/2026

- **Cor, idade e gênero ao lado do nome só de quem autorizar.** De quem não autoriza, a presença vale, o contato fica na tela de quem organiza e o perfil só
  entra nos totais, sem o nome. Era uma regra do sistema nunca ligar os dois; o modelo de papel pede, e a autorização da pessoa passou a decidir.
- **O perfil já vem ligado**; em reunião interna, quem organiza desliga.
- **Idade corrigida**: menos de 18, 18 a 29, 30 a 50, mais de 50 (o papel não tinha lugar para quem tem 18 anos).
- **Lista em branco para imprimir**, com nome, data e horário escritos.
- O papel tinha outros dois erros, corrigidos: "Branca" sumia da linha 21 em diante, e não havia "Prefiro não dizer".
- O endereço no pé vem de Configurações (nº 906). O modelo diz 856: **falta o dono confirmar qual está certo**. O texto da autorização **merece uma leitura do Jurídico**.
- Menor de 18 anos não autoriza sozinho. Uso de imagem continua opcional e separado.

## Uma tela só: Tarefas e Reuniões (29/12/2026)

O dono pediu para juntar as duas telas no mesmo dia em que o painel entrou no ar. A página **Reuniões** virou uma aba de `pages/tarefas.html`, e o endereço antigo leva a ela
(`vercel.json`). Decisões: nome "Tarefas e Reuniões" no menu; quatro abas (Tarefas, Agenda, Reuniões, Comunicados), com a lista e o quadro como dois jeitos de ver a aba Tarefas.
O que se ganhou: clicar numa reunião do painel abre a ficha ali mesmo, e o painel relê quando algo muda.

## Painel de reuniões (migration 458, 29/12/2026)

Aba **Reuniões**: o que pede atenção, reuniões e presenças por mês e por setor, de onde são os participantes, gênero, cor e idade,
o que saiu das reuniões (tarefas concluídas, em andamento e vencidas) e a lista. Filtra por período, setor e projeto, e baixa o relatório do filtro em PDF ou
Excel. Nada é digitado para o painel: tudo sai da lista de presença e das tarefas.

Decisões do dono, sobre a maquete:

- **Página própria**, e não uma quinta aba de Tarefas. *Mudou depois: hoje é uma aba (ver acima).*
- **Cada setor vê o seu; a chefia, também o que fica abaixo; o Super Admin, tudo.** Reunião de outro setor em que a pessoa só foi chamada fica em Tarefas e não
  entra aqui: um pedaço do outro setor pareceria o setor inteiro.
- **Gênero, cor e idade só para a chefia e o Super Admin.** O Super Admin passa a ver o que não via nas reuniões de outros setores.
- **Mulheres, homens e outro**: cis e trans só no arquivo da lista. Vale também para a ficha da reunião, onde "mulher trans: 1" apontaria a pessoa.
- **Lotação com sugestões** na página do QR e em "Incluir quem está sem celular": os setores, dez instituições comuns e os lugares já escritos por 3 pessoas ou
  mais. Quem é de outro lugar continua escrevendo. O que já foi escrito à mão ("Deuc", "Diretoria de Adm e financas") conta no setor certo.
- **Projeto da reunião**: ASL Fase 2, Fundo Amazônia ou nenhum. Em reunião encerrada, muda por "Pôr num projeto", sem reabrir e sem avisar ninguém.

Escolhas desta entrega, que não estavam na maquete: o período abre em **últimos 12 meses** (com "este ano", o painel amanheceria vazio em 1º de janeiro); entrou o
aviso de reunião em que **ninguém assinou a lista**, porque ela fica fora do comparecimento; e o assunto de reunião restrita não vai para o arquivo.

**Quem não autorizou** entra no público em bloco, só com a lista fechada e 5 ou mais respostas dessas na mesma reunião, como já era na ficha: trocar os filtros não
isola ninguém. Quem autorizou entra sempre, mas nada aparece com menos de 5 respostas no filtro.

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
- **Da etapa 6, o que depende de e-mail**: convite e lembrete para quem é de fora, link pessoal da presença e ciência do comunicado pelo e-mail.

A tela "Minhas Tarefas" da Frota (avisos do transporte) passou a se chamar **"Avisos do transporte"**, para não haver duas "Tarefas" no menu.

## Testes

- Banco: `bash supabase/tests/tarefas/local/rodar.sh` (Postgres local descartável; nada toca a produção).
- Tela: `npx playwright test tests/tarefas.test.js tests/tarefas-reunioes.test.js tests/reunioes.test.js`. Os dados vêm das funções de verdade: mudou o formato, refazer com
  `rodar.sh --exemplo > tests/fixtures/tarefas.json` e `rodar.sh --painel > tests/fixtures/reunioes.json`.
- Medido no Postgres local com 2.000 tarefas em aberto: a lista responde em 0,7 s para uma chefia que vê 1.300 e em 1,2 s para o Super Admin, que vê todas.
