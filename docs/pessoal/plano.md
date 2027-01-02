# Quadro de pessoal — proposta (02/01/2027)

**Situação: proposta apresentada, esperando as respostas do dono. Nada construído.** Maquete clicável no artifact "Quadro de pessoal, proposta".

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

## Decisões pedidas (a primeira opção é a recomendada)

1. Diretor vê quem: a própria diretoria, e a DAF vê todos | todos veem todos.
2. Quem cadastra: só o Super Admin, com planilha da DIGEP | também uma ou duas pessoas da DIGEP.
3. Salário de efetivo e comissionado: não registrar | registrar.
4. Chefia sem portaria: salva e cobra | não deixa salvar.
5. CPF: não guardar | guardar, mostrado em parte.
6. A própria pessoa vê a ficha dela em Meus dados: sim | não.
7. Brigadistas e monitores: ficam nos módulos deles | entram aqui também.
8. Começo: etapas 1 e 2 juntas | só a etapa 1.

Falta receber: tabela de símbolos e gratificações em vigor e a lista de pessoal (DIGEP), contratos com a planilha de custos (DILIC), e quem é o adjunto e quem dirige a DAF e a DIMA.
Prazo de guarda da ficha de quem saiu: perguntar à DIGEP e ao Jurídico.
