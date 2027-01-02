# Quadro de pessoal — plano e decisões

**Situação (02/01/2027): etapas 1 e 2 construídas no ramo `claude/gallant-fermi-2t8r5m`, com os testes passando. Falta o "sim" do dono para aplicar a migration 481 em produção e ir para a `main`** (nesta ordem: a tela nova precisa do banco).
Maquete clicável no artifact "Quadro de pessoal, proposta".

## Pedido do dono

Cadastrar também quem não usa o sistema (copa, limpeza) e registrar o vínculo de cada pessoa, cada um com o seu detalhe: efetivo (cargo), comissionado, terceirizado (empresa, contrato,
salário e custo) e outros. Quem chefia, a portaria; quem tem gratificação, qual. Esses detalhes não aparecem no organograma para todos: só Super Admin, secretários e diretores.

## Hoje

- "Servidores sem conta" (migration 468) já serve para quem não usa o sistema, sem dar acesso a nada. Está vazio, e não tem vínculo, portaria nem contrato.
- Quem tem conta aparece no organograma pela conta: 17 das 22 contas de mesa têm setor. As 15 chefias estão sem portaria.
- Dos quatro cargos de secretário e diretor, só um tem ocupante registrado.

## Desenho

- **Um cadastro só.** `servidores` passa a ter todos. Com conta ligada, nome, função, setor e foto são lidos da conta; a lotação continua em `usuario_lotacoes`, porque dá acesso.
- **Vínculo com data**, um vigente por pessoa; o anterior fica. Os campos de cada tipo são dado (`servidor_vinculo_tipos.campos`, como em `tarefa_tipos`).
- **Chefia e gratificação à parte** do vínculo (`servidor_funcoes`): um efetivo ganha e perde as duas sem mudar de vínculo.
- **Terceirizado aponta para o posto do contrato.** Salário (o que a pessoa recebe) e custo (o que a SEMA paga à empresa) são do posto, com data de início: o reajuste muda em um lugar, e o
  valor antigo não se apaga. O posto mostra a vaga sem ninguém.
- **Quem vê = uma conta só**, pelo nível do cargo (`secretario`, `diretor`), titular ou substituto vigente, mais o Super Admin. Nunca pelo perfil. Tabelas sem policy nem GRANT; abrir ficha e
  baixar arquivo ficam registrados.
- **`organograma_dados()` não muda** e nunca devolve vínculo. O detalhe vem de outra função, pedida só ao abrir a pessoa. O teste confere a resposta comum e o PDF.
- Portaria, símbolo e a lista antiga da tela Equipe vão para o cadastro fechado **antes** de começar a preencher.
- Página própria no Administrativo (o menu Sistema é só do Super Admin), sobre `js/cadastro.js` e `js/lista-detalhe.js`.
- **Repositório público**: nome, salário, empresa e contrato reais só no banco. Testes com dados inventados.

## Etapas (cada uma só vai ao ar com o "sim" do dono)

1. Pessoas, vínculo e chefia, com os detalhes no organograma para quem pode.
2. Contratos, postos e planilha com o vínculo.
3. Avisos do que vence (`_renova_itens`) e relatórios por vínculo, setor e contrato.

## Decisões do dono (02/01/2027)

1. **Diretor vê** a própria diretoria; a DAF vê todos.
2. **Cadastram** o Super Admin e também uma ou duas pessoas da DIGEP, que passam a ver tudo.
3. **Salário de efetivo e comissionado** não se registra: só cargo, símbolo e gratificação.
4. **Chefia sem portaria** salva e é cobrada no alto da lista até informar.
5. **CPF** fica guardado e aparece só em parte.
6. **A própria pessoa** vê a ficha dela em Meus dados, sem poder mudar.
7. **Brigadistas e monitores** ficam nos módulos deles.
8. Etapas 1 e 2 juntas.

## Ao aplicar

- A migration 481 leva o símbolo de 3 cargos e as 9 pessoas da antiga lista da Equipe para o cadastro fechado e fecha as duas aberturas. Nada é apagado: `equipe_servidores` fica sem acesso.
- Antes da `main`, passar o caminho real em produção numa transação desfeita (a produção é Postgres 17, o teste local é 16).
- Em 02/01/2027, **nenhuma conta tem lotação na DIGEP**: para liberar quem vai cadastrar, criar a conta em Usuários, registrar a lotação em Estrutura Organizacional e escolher em Quadro de pessoal › Quem cuida.

## Reforma administrativa de 2027 (pesquisa de 02/01/2027)

Projeto da governadora aprovado pela Assembleia em 17/12/2026, com efeito em **06/01/2027**; altera a Lei Complementar 419/2022. Uma manchete fala em sanção no Diário Oficial. **O texto da lei não foi lido**: os sites da Assembleia,
do LEGIS e dos jornais estão fora da rede deste ambiente, e os dados vieram dos resumos da busca.

- **Cargos em comissão**: Natureza Especial (NES-1 e 2), Chefia, Direção e Assessoramento Especial (CDAE-1 a 3), Superior (CDAS-1 a 3) e Intermediário (CDAI-1 a 5). Valores achados: CDAE R$ 13.318,34, 19.251,20 e 20.586,35; CDAS
  R$ 6.232,98, 7.167,93 e 9.479,58; CDAI de R$ 1.902,62 a 5.194,15, sem o valor de cada um. NES sem valor.
- **Auxílio de Serviço Especial (ASE-1 a ASE-9)**, para servidor efetivo e empregado público: R$ 433,15, 606,41, 848,97, 1.188,56, 1.545,13, 2.008,67, (ASE-7 não achado), 4.812,80 e 5.146,59. Até a 6, concede o dirigente do órgão; de
  7 a 9, a governadora. Não se incorpora e não acumula com parcela da mesma natureza. Depende de regulamento.
- **Não achado**: número da lei, mudança na estrutura da SEMA, tabela de funções de confiança e o percentual do efetivo que opta pela própria remuneração. Por isso "Como recebe" não traz percentual.
- Fontes: [A Gazeta do Acre, valores](https://agazetadoacre.com/2026/12/destaques/5o-destaque/auxilios-de-ate-r-51-mil-e-cargos-de-r-205-mil-entenda-a-reforma-administrativa-de-mailza-no-acre/),
  [O Palaciano](https://opalaciano.com.br/acre/mailza-encaminha-reforma-administrativa-a-aleac-com-mudancas-em-secretarias-salarios-e-novos-auxilios/), [Assembleia Legislativa](https://www.al.ac.leg.br/?p=84318),
  [O Alto Acre, aprovação](https://oaltoacre.com/aleac-aprova-reforma-administrativa-do-governo-mailza-assis-por-16-votos-a-dois/).

## Planilha de terceirizados (recebida em 02/01/2027)

- Duas tabelas na mesma aba: contratos (com postos) e pessoas. A tela lê do jeito que veio; conferido com o arquivo real fora do repositório, com banco falso. **Nada foi gravado em produção.**
- O cadastro ganhou fonte de recurso, valor global, valor mensal e município onde a pessoa trabalha.
- **A coluna "Indicação" ficou de fora**: não serve para gerir o contrato, e a Lei 14.133/2021, art. 48, I, proíbe a Administração de indicar quem a empresa contrata. Assunto para o Jurídico.

## Falta receber

- O texto da lei publicada, com os anexos de valores, para conferir a tabela "Cargos da lei".

- DIGEP: a lista de pessoal. DILIC: os contratos que faltam (a planilha recebida é parte deles). Tudo entra pela tela, nunca pelo repositório.
- **Cargos: esperar.** Toda a gestão será nomeada de novo (dono, 02/01/2027); por enquanto não registrar adjunto nem diretores, e não cobrar. Até lá, só as contas de Super Admin veem o que é fechado. Quando as portarias saírem:
  quem chefia em Estrutura Organizacional (a chefia nova encerra a anterior, que fica no histórico) e a portaria no Quadro de pessoal.
- Prazo de guarda da ficha de quem saiu: perguntar à DIGEP e ao Jurídico (o TRAT-034 diz que está por definir).
