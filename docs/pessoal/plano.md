# Quadro de pessoal — plano e decisões

**Situação (02/01/2027): as três etapas no ar, com as migrations 482 e 483 aplicadas e conferidas. A 488 (lei publicada) está pronta no ramo, à espera do "sim" do dono.**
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

## Etapa 3: o que foi decidido ao construir

- **Relatórios** numa aba da própria tela: por vínculo, por setor (com tudo abaixo dele), por contrato e o que vence em 120 dias. Diretor vê só a diretoria dele.
- **PDF sem nomes**, para enviar; **planilha com a relação**, sem CPF nem salário. Fica registrado quem baixou, e só o Super Admin vê.
- **Avisos no sino** para quem cuida do pessoal (hoje ninguém, então vão para o Super Admin). Contrato com 120 dias de antecedência, porque renovar ou licitar leva tempo; prazo de vínculo com 60.
- Sem e-mail e sem aviso para o secretário ou o diretor da DAF. Se o dono quiser, é uma linha em `_pes_renova`.

## Ao aplicar

- A migration 482 leva o símbolo de 3 cargos e as 9 pessoas da antiga lista da Equipe para o cadastro fechado e fecha as duas aberturas. Nada é apagado: `equipe_servidores` fica sem acesso.
- Antes da `main`, passar o caminho real em produção numa transação desfeita (a produção é Postgres 17, o teste local é 16).
- Em 02/01/2027, **nenhuma conta tem lotação na DIGEP**: para liberar quem vai cadastrar, criar a conta em Usuários, registrar a lotação em Estrutura Organizacional e escolher em Quadro de pessoal › Quem cuida.

## Reforma administrativa de 2027 (conferida com a lei publicada em 02/01/2027)

**Lei Complementar nº 528, de 1º/01/2027**, Diário Oficial nº 14.428, de 02/01/2027, com efeitos a contar de **06/01/2027**; altera a Lei Complementar nº 419/2022. Veio do Projeto de Lei Complementar nº 33/2026. Comparados item por item, os 20
valores de cargo em comissão e de auxílio são os do projeto, que já estavam no sistema.

- **O que a lei trouxe e o projeto não tinha**: o art. 6º, II, vincula à SEMA os **técnicos em gestão ambiental** do quadro em extinção do IGESAC (Lei nº 3.779/2021). São concursados, regidos pela CLT. Daí o vínculo "Empregado público".
- **Cargos em comissão** (anexos I a IV): NES-1 secretário e NES-2 secretário adjunto (90% e 80% da remuneração da governadora); CDAE-1 coordenadoria R$ 13.318,34, CDAE-2 assessoria especial 19.251,20, CDAE-3 diretoria 20.586,35;
  CDAS-1 a 3 R$ 6.232,98, 7.167,93 e 9.479,58; CDAI-1 a 5 R$ 1.902,62, 2.663,66, 3.462,76, 4.328,46 e 5.194,15. Os CDAE são nomeados pela governadora. Substituem DAE e CAS.
- **Auxílio de Serviço Especial** (art. 55-A e anexo VI), para efetivo e empregado público, como ressarcimento de despesa: ASE-1 a 9 R$ 433,15, 606,41, 848,97, 1.188,56, 1.545,13, 2.008,67, 3.329,58, 4.812,80 e 5.146,59. Até a 6, ato do
  secretário; de 7 a 9, da governadora. Não se incorpora, não acumula com indenização da mesma natureza e depende de regulamento.
- **Funções de confiança para efetivos (FCPE-1 a 11)**, R$ 120 a 2.500, já existiam (LC 419/2022, art. 52, II e § 6º). A lei não revogou a função, mas o Anexo IV, que trazia os valores, virou a tabela do CDAI, e a FCPE-12 (diretor) acabou. Quem tinha foi dispensado em 31/12/2026.
  Por isso, a partir de 06/01/2027 elas aparecem **sem valor**. **Confirmar com a DIGEP ou o Jurídico se continuam e quanto valem.**
- **Efetivo em cargo em comissão** pode optar pelos vencimentos do cargo de origem (Estatuto do Servidor, LC 39/1993, art. 44, § 5º). Daí as duas opções de "Como recebe".
- **Decreto nº 17.540-P, de 30/12/2026** (Diário Oficial de 31/12): exonerou os comissionados e dispensou as funções de confiança em 31/12/2026, e os diretores em 05/01/2027; revogou também as gratificações não permanentes. Exceções: gestantes e
  estabilidade de até cinco meses após o parto.
- **Nomeações de 02/01/2027** (mesmo Diário): secretário (Decreto nº 24-P) e secretário adjunto (Decreto nº 46-P) do Meio Ambiente, e a presidência do IMAC (nº 62-P) e do IMC (nº 63-P). Os diretores ainda não.
- **SEMA**: passa a executar a política de bioeconomia (a SEPLAN coordena). Nenhuma mudança de diretoria. O PL nº 250/2026 põe a Polícia Militar e os Bombeiros no SIMAMC, sem mexer no CIGMA.
- Fontes: lei no Diário Oficial nº 14.428 (enviado pelo dono), [projeto](https://sapl.al.ac.leg.br/media/sapl/public/materialegislativa/2026/20265/plc-n-33-msg-n-2464-poder_executivo.pdf), [LC 419/2022 no LEGIS](https://legis.ac.gov.br/detalhar/5365),
  [LC 39/1993](https://app.al.ac.leg.br/legisla-e/legislacao/visualizar/6548), [Diário Oficial](https://diario.ac.gov.br/), [A Gazeta do Acre](https://agazetadoacre.com/2026/12/destaques/5o-destaque/auxilios-de-ate-r-51-mil-e-cargos-de-r-205-mil-entenda-a-reforma-administrativa-de-mailza-no-acre/).

## Planilha de terceirizados (recebida em 02/01/2027)

- Duas tabelas na mesma aba: contratos (com postos) e pessoas. A tela lê do jeito que veio; conferido com o arquivo real fora do repositório, com banco falso. **Nada foi gravado em produção.**
- O cadastro ganhou fonte de recurso, valor global, valor mensal e município onde a pessoa trabalha.
- **A coluna "Indicação" ficou de fora**: não serve para gerir o contrato, e a Lei 14.133/2021, art. 48, I, proíbe a Administração de indicar quem a empresa contrata. Assunto para o Jurídico.

## Falta receber

- A resposta da DIGEP ou do Jurídico sobre as FCPE, e a lista dos empregados públicos que vêm para a SEMA.
- O regulamento do Auxílio de Serviço Especial (a lei manda regulamentar quem recebe e em que condições).

- DIGEP: a lista de pessoal. DILIC: os contratos que faltam (a planilha recebida é parte deles). Tudo entra pela tela, nunca pelo repositório.
- **Cargos: esperar.** Toda a gestão será nomeada de novo (dono, 02/01/2027); por enquanto não registrar adjunto nem diretores, e não cobrar. Até lá, só as contas de Super Admin veem o que é fechado. Quando as portarias saírem:
  quem chefia em Estrutura Organizacional (a chefia nova encerra a anterior, que fica no histórico) e a portaria no Quadro de pessoal.
- Prazo de guarda da ficha de quem saiu: perguntar à DIGEP e ao Jurídico (o TRAT-035 diz que está por definir).
