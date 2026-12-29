# Textos de lei do laudo do imóvel (CAR) — para o Jurídico conferir

O painel do imóvel no Mapa das UCs e o laudo em PDF traziam afirmações jurídicas escritas no código, sem revisão. Em 29/12/2026, com o
"sim" do dono, as que afirmavam crime, infração ou restrição de crédito saíram. Enquanto o Jurídico não responder, o sistema diz só que o
desmate precisa ser **verificado**.

O que falta: marcar em cada linha se o texto pode voltar, e com que redação.

| Nº | O que o laudo dizia | Por que saiu | Como está agora |
|---|---|---|---|
| 1 | Desmatamento de depois de 2008 sem autorização é "ilegal" e "configura infração (Art. 38 CF)" | O Art. 38 da Lei 12.651/2012 trata do uso de fogo na vegetação, não de desmatamento. A falta de autorização na base do IBAMA também não prova que ela não exista (pode ser estadual). | "A verificar, sem autorização localizada" |
| 2 | "Art. 38 (crime de desmatamento ilegal)" na lista de referências | O mesmo. Crime ambiental está na Lei 9.605/1998. | Retirado |
| 3 | "Instaurar procedimento administrativo: desmatamento ilegal correlacionado com focos de calor (Arts. 38 e 50 CF)" | Afirma ilegalidade a partir de imagem de satélite. O Art. 50 citado precisa ser conferido. | "Verificar no IBAMA e no IMAC se há autorização, com prioridade: houve foco de calor e desmatamento no mesmo ano" |
| 4 | Imóvel "Vermelho" no SICAR: "Art. 78-A CF: restrição de crédito rural aplicável" | O Art. 78-A liga o crédito à inscrição no CAR. Conferir se vale para a classificação Vermelho. | "Verificar se há restrição (Art. 78-A)" |
| 5 | "Situação de Não Conformidade: Ação Recomendada" | Conclusão jurídica a partir de dado de satélite. | "Pendente de verificação: confirmar a autorização (SINAFLOR)" |
| 6 | Zona de proteção: "Supressão irregular" | O mesmo, no painel da zona de manejo. | "Zona de proteção: apurar" |

## Painel de análise do alerta (Mapa das UCs)

A aba "Legal" do painel antigo citava crimes e penas a partir de um alerta de satélite. Em 29/12/2026 ela virou "O que verificar", sem essas citações.

| Nº | O que o painel dizia | Por que saiu | Como está agora |
|---|---|---|---|
| 7 | Alerta dentro de UC: "Supressão vedada pelo Art. 28 da Lei 9.985/2000" | O Art. 28 proíbe o que for contrário aos objetivos e ao Plano de Manejo, não toda supressão | "Se o Plano de Manejo permite a atividade nesse lugar. Na UC, o que for contrário a ele é proibido (Lei 9.985/2000, art. 28)" |
| 8 | Queimada em UC: "Art. 41 da Lei 9.605/1998, reclusão de 2 a 4 anos, acrescida de multa" | Afirma crime e pena sem apuração | "Se há autorização de queima" |
| 9 | Desmatamento em UC: "Art. 38 CF e Art. 50 da Lei 9.605/1998. Acionar IBAMA/SEMA e MP" | O mesmo, e o Art. 38 do Código Florestal é sobre fogo | "Se há autorização de desmate", com o resultado da base do IBAMA |
| 10 | Mineração em UC: "Art. 44 da Lei 9.985/2000. Comunicar DNPM/ANM" | O Art. 44 trata de ilhas, e o DNPM foi substituído pela ANM. O DETER não traz esse tipo de alerta aqui. | Retirado |
| 11 | Queimada fora de UC: "Art. 38-A CF: uso de fogo exige autorização" | O Código Florestal não tem Art. 38-A | "Se há autorização de queima" |

Continuam no texto, e também merecem leitura:

- Área consolidada até 22/07/2008 (Art. 61-A).
- Reserva Legal de 80% na Amazônia (Art. 12, I) e recomposição (Art. 66).
- Pequena propriedade, até 4 módulos: vale a vegetação que havia em 22/07/2008, sem exigência de recompor (Art. 67).
- Autorização de supressão (Arts. 26 e 27).

Onde mudar: as frases ficam em `js/mapa-car-dados.js` (`cpnTextoAnalise`, `cpnReservaLegal`, `cpnRecomendacao`), usadas pelo painel e pelo PDF, e as
tabelas do laudo em `js/relatorio-car.js`. O teste `tests/mapa-car-painel.test.js` reprova a volta do texto antigo.
