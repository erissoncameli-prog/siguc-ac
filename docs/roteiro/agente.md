# Agente dos Primeiros cadastros

Pedido do dono em 02/01/2027: um agente que acompanhe toda função nova e faça o ajuste necessário nos cadastros iniciais. Proposta aprovada no mesmo dia, "com as opções recomendadas".

**Por que existe**: nos dois dias depois de o roteiro ficar pronto, entraram no ar três módulos (Projetos, Quadro de pessoal e Contratos) e nenhum criou pergunta no roteiro.

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | O agente, a lista de decisões, a trava e a pausa das chefias | no ar desde 02/01/2027 |
| 2 | Primeiro trabalho do agente: as perguntas de Contratos e Projetos e o acerto de quatro antigas | no ar desde 02/01/2027 |
| 3 | A ronda de segunda-feira | tarefa criada e provada em 02/01/2027; espera o "sim" para as instruções irem à `main` |

## Decisões do dono

1. O agente prepara tudo e espera o "sim". Nunca publica sozinho.
2. A trava recusa o envio para o site, não só avisa.
3. A ronda é semanal, às segundas-feiras, só numa das contas.
4. A cobrança das chefias fica pausada até saírem as portarias. As perguntas "quem chefia o transporte" e "quem chefia a TI" continuam, porque sem elas a Frota e os Chamados ficam só com o Super Admin.
5. Sem API paga: o agente roda dentro da sessão do Claude e gasta o limite do plano. As revisões por IA do GitHub continuam desligadas.
6. O Quadro de pessoal continua cobrando a portaria das chefias (02/01/2027). A pausa vale só para a pergunta do roteiro.
7. O REM vai ter uma nova fase: continua valendo e entra na pergunta de quem responde por cada projeto (02/01/2027).

## As peças

| Peça | Onde | O que faz |
|---|---|---|
| Agente | `.claude/agents/primeiros-cadastros.md` | decide, ajusta o roteiro, testa e anota |
| Decisões | `docs/roteiro/decisoes.json` | uma linha por módulo ou tabela nova: `passo`, `aviso`, `nada`, `proposta` (falta programar) ou `pendente` (espera o dono), com o motivo |
| Conferência | `scripts/roteiro-decisoes.js` | compara a lista com o que as migrations criam desde a 481 |
| Trava no envio | `.claude/hooks/antes-de-publicar.mjs` | recusa o envio para a `main` sem decisão; ramo de trabalho passa |
| Trava no GitHub | `scripts/guardrails.sh`, item 10 | a segunda conferência, para quem enviar por outro caminho |
| Ronda | tarefa agendada "Ronda dos Primeiros cadastros" (segundas, 6h33 no Acre) + `node scripts/roteiro-decisoes.js --ronda` | segue a seção "Ronda" do agente, numa sessão nova, e manda o resumo ao dono |
| Pausa | migration 485 (`485_roteiro_pausa`) | `roteiro_feitos.como = 'pausado'`, com o motivo |

- A conferência também acusa migration que apague ou renomeie algo numa tabela que o roteiro lê (`muda:<tabela>`): isso derrubaria a tela de Primeiros cadastros de todos.
- Coluna nova não trava, mas aparece na lista: "quem responde por cada projeto" nasceu como coluna.
- **A ronda** compara com a `main` de oito dias atrás, pela data: não guarda nada entre uma semana e outra. Envia ajuste só ao ramo de trabalho da sessão dela. Mudou o que ela faz = mudar a seção "Ronda" do agente, não o texto da tarefa agendada.
  - A tarefa só funciona com o repositório e o conector do Supabase ligados nela. Uma sessão não consegue ligar os dois: é na página da tarefa, em claude.ai/code/routines. Se ela for criada de novo, ligar outra vez.
  - Consulta pronta mora no agente (a da semana) e em `quando`, em `decisoes.json` (uma por decisão em aberto). O teste confere que todas passam sem pedir permissão: sem ninguém por perto, um pedido de permissão para a ronda.
- Conferência com defeito não segura o trabalho no computador; o GitHub confere de novo.

## Testes

`tests/roteiro-decisoes.test.js` (a conferência, a ronda e as duas travas), `tests/roteiro.test.js` (a pausa na tela) e `bash supabase/tests/roteiro/local/rodar.sh` (a pausa no banco).

## A primeira prova (02/01/2027)

O agente analisou os três módulos novos só com o arquivo de instruções. Chegou às mesmas decisões da sessão principal, achou o que ela não tinha visto e apontou defeitos nas instruções e na conferência, já corrigidos. O que ele propôs, feito na etapa 2 (migration 486):

- **Perguntas novas**: quem vai cuidar dos contratos (Super Admin), quais contratos estão valendo hoje (quem cuida) e quem responde por cada projeto (quem gere; só os projetos sem tela própria).
- **Ainda esperam**: quem vai cuidar do Quadro de pessoal (precisa haver conta com lotação na DIGEP) e se os valores dos cargos estão como na lei (precisa a lei sair no Diário Oficial).
- **Perguntas antigas ajustadas**: `servidores` passa a ser de quem cuida do pessoal e diz que a planilha traz os contratos; `donos` conta só projeto que já comprou algo; `contrato` avisa que o combustível ainda se cadastra na Frota; `acesso-monitor` não pede
  acesso de quem está com o contrato vencido.
- **Fora do roteiro, no Quadro de pessoal**: a janela de Cargos da lei conta como não conferidos dois símbolos sem valor, que ela não deixa conferir.
- **O que o teste ensinou**: uma pergunta pode esperar a de outro grupo de pessoas. Quem não vê a primeira ficava esperando para sempre; `roteiro_passos` agora confere a outra pergunta também para essa pessoa.

## A prova da ronda (02/01/2027)

Um agente que nunca viu este trabalho seguiu a seção "Ronda", só lendo. Achou o que importava e apontou o que faltava nas instruções, já corrigido:

- contava os Super Admins como se fossem gente do setor, e nada aparecia como "sem ninguém para cuidar";
- confundia pergunta que espera outra com pergunta que ninguém começou;
- traria as mesmas perguntas toda segunda: agora o que já foi dito vira uma linha só;
- não dizia o que fazer com o que venceu depois de feito (contrato dos monitores) nem com fato de fora do sistema (lei publicada);
- parou num pedido de permissão no meio: numa segunda-feira sem ninguém, teria ficado parado.
