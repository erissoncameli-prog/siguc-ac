# Chamados de TI — plano e decisões (29/12/2026)

**Situação: proposta aceita pelo dono em 29/12/2026 ("aceito as sugestões, pode começar pelo cadastro de equipamentos e chamados"). Etapas 1, 2 e 3 no ar em 29/12/2026, com o "sim" do dono.**
A maquete navegável está no artifact "Chamados de TI — proposta". Regras permanentes no `CLAUDE.md`.

## Recomendação

Módulo próprio dentro do Sigabio, com o GLPI e o Snipe-IT como modelo de fases e de patrimônio. Nenhum código deles é copiado: as licenças são GPL e AGPL.

| Projeto lido | Licença | Por que não usar direto | O que se aproveita |
|---|---|---|---|
| `glpi-project/glpi` | GPL-3.0 | Servidor próprio com PHP 8.3 e MariaDB ou MySQL, outro login | Fases, pausa do prazo, urgência × impacto, vários bens por chamado, nota |
| `grokability/snipe-it` | AGPL-3.0 | Servidor PHP à parte, sem chamados | Ficha do bem, situação, com quem está, manutenção, garantia, conferência |
| `frappe/helpdesk` | AGPL-3.0 | Servidor com o Frappe (Python) | Dois prazos, expediente e feriados, nome da fase para quem pede × quem atende |
| `gastaldellomarco/pcReady` | MIT | React, em italiano, para empresa que cobra por assistência | Mesmo banco (Supabase): histórico de equipamento por chamado |

Se a TI precisar de inventário automático dos computadores da rede, a recomendação muda para o GLPI.

## Desenho

- **Fases**: Recebido → Em análise → Em atendimento → Resolvido → Encerrado. Parado sempre com motivo (quem pediu, peça ou compra, assistência técnica); o prazo não
  conta enquanto não depende da TI. Quem pediu confirma e dá nota; sem resposta em 5 dias úteis, encerra sozinho; reabre em um toque.
- **Prioridade calculada**: "impede você de trabalhar?" × "quem é afetado?". A TI muda com motivo.
- **Prazos sugeridos** (resposta / solução, só no expediente): crítica 1 h / 4 h; alta 2 h / 1 dia útil; normal 4 h / 3 dias úteis; baixa 1 dia útil / 7 dias úteis.
- **Telas**: Abrir chamado, Meus chamados, Atendimento da TI, Equipamentos, Painel, e a página do QR Code sem conta.
- **Um cadastro de bens só**: o do Patrimônio (migration 463), feito no mesmo dia por outra sessão. A TI tem a ficha técnica (configuração, onde está, o que já foi consertado), que se liga ao
  bem pela plaqueta ou pela série e lê de lá nome, setor e responsável. Existe à parte porque o Patrimônio começa vazio e só recebe bem com foto, valor e gestor credenciado; a
  TI precisa atender hoje o computador que ainda não está lá. Chamado e equipamento são N para N.
- **Acesso**: cada pessoa vê os seus, a chefia os do setor, quem atende todos; anotação interna só quem atende. Tudo por função no banco, como em Tarefas.
- **Reaproveita**: `js/lista-detalhe.js`, `js/pagina-qr.js`, `js/qr-scanner.js`, `js/etiqueta-termica.js`, `js/foto-otimizar.js`, sino, dias úteis (`_tarefa_dia_util`), setor e chefia do organograma.
- **Não é um tipo de Tarefa**: lá só a chefia passa tarefa a outro setor, e não há prazo em horas nem pedido sem conta.
- Página sem conta grava nome e telefone: tratamento novo no registro da LGPD.

## Etapas (cada uma só vai ao ar com o "sim" do dono)

1. Equipamento e chamado: cadastro, importação, abrir, fila, ficha, fases, prazos, conversa, fotos, sino.
2. QR Code: etiqueta, página sem conta, leitura pela câmera. **No ar em 29/12/2026.**
3. Painel e relatórios: indicadores, nota, PDF e Excel. **No ar em 29/12/2026.**
4. Vida do equipamento: conserto, garantia, dados apagados antes da baixa e entrega de equipamento novo. **No ar.** Termo, devolução e conferência anual são do Patrimônio.

## Decisões do dono (29/12/2026)

1. **A TI é a DITEC** (Divisão de Tecnologia da Informação, DAF), confirmado pelo dono. A DITINF (CIGMA) não atende chamados. Trocar é uma linha em `modulo_unidades`.
   - **Quem atende** (pedido do dono, 29/12): só o responsável pela DITEC e o Super Admin; todos os outros pedem. O substituto designado, dentro do prazo, conta como responsável. Quem trabalha na DITEC sem chefiar pede, mas não atende.
   - **Menu**: Administrativo › Tecnologia da Informação.
2. Cadastro pronto para todos os bens, começando por TI: atendido pelo Patrimônio.
3. Pedido sem conta pelo QR Code: sim (etapa 2).
4. Prazos da lista acima: aceitos.
5. Compra e equipamento novo com aprovação da chefia: sim.

## Decisões que tomei e o dono pode mudar

- Expediente de partida: segunda a sexta, 8h às 12h e 14h às 18h. A tela avisa que falta conferir, e a chefia da TI muda em **Expediente**.
- Setor sem chefe registrado: o pedido de equipamento sobe até achar um; sem nenhum, decide o Super Admin. O pedido da própria chefia já entra aprovado.
- Colega do setor não vê o chamado do outro; só a chefia.
- A nota (1 a 5) é pedida, mas não é obrigatória.
- Reabrir vale até 30 dias depois de encerrado, e o prazo recomeça.
- Da planilha entram só os itens de informática, a menos que se marque o contrário, e ela nunca troca o que a TI já escreveu.

## Etapa 2: o que decidi e o dono pode mudar

- Um equipamento, um adesivo: o do Patrimônio também abre a página de ajuda. A TI imprime o dela para o que ainda não está no Patrimônio.
- Sem conta, a pessoa deixa nome e telefone ou ramal, não manda foto e não pede equipamento novo. Foto exigiria abrir o armazenamento a visitantes.
- Ela não recebe aviso: acompanha por um link, que vale até 30 dias depois de encerrado. Quem atende liga ou manda o link.
- Limites contra abuso: 3 pedidos abertos por equipamento, 30 por hora no total e 40 mensagens por chamado.
- "Todos os usuários" inclui brigadista, biólogo e validadores. Ficou de fora só o pesquisador externo, que não é da Secretaria.

## Etapa 3: o que decidi e o dono pode mudar

- Só quem atende vê o painel: o responsável pela DITEC, o substituto dele e o Super Admin. A chefia dos outros setores não vê.
- O tempo é medido na hora em que a coisa acontece e fica gravado. Mudar o expediente depois não muda o que já passou.
- "Para resolver" é o tempo do meio (mediana), e não a média: um chamado que ficou meses aberto não estraga o número dos outros. Não conta o tempo parado.
- Reaberto soma o tempo de todas as vezes e só está no prazo se todas estiverem.
- "Chegaram" conta pelo dia do pedido; prazo, tempo e nota, pelo dia em que ficou pronto.
- Com menos de 5 chamados, aparece "3 de 4" em vez de porcentagem.
- "Pede atenção" é sempre sobre agora: sem ninguém atendendo, fora do prazo, parado há 5 dias úteis ou mais, à espera da confirmação de quem pediu.
- Dá para comparar por quem atendeu, com prazo e nota de cada pessoa. É dado de desempenho de servidor: o dono foi avisado e manteve (29/12/2026).
- O relatório não leva quem pediu nem o texto do pedido, só o número do chamado.

## Etapa 4: a vida do equipamento (migration 474; o dono aprovou os quatro itens em 29/12/2026)

O Patrimônio (470) já fazia a entrega com termo, a devolução, o conserto e a baixa. O que faltava entre ele e os chamados:

| Falha | O que foi feito |
|---|---|
| Computador no conserto do Patrimônio continua "Em uso" na TI, e chamado "na assistência" não registra conserto lá (`_pat_modulo_marcar` não conhece `ti_equipamentos`) | Um registro só: a TI manda para a assistência de dentro do chamado (para onde, o que fazer, volta prevista) e vale nos dois; a volta também |
| A garantia só aparece dentro da ficha do equipamento | Aviso no chamado de equipamento na garantia, e no sino da TI 60 dias antes de ela acabar |
| A baixa de computador não pergunta pelos dados gravados nele | A TI confirma que os dados foram apagados (quem e quando); sem isso a baixa por doação, leilão, devolução ou sem uso não anda. Furto e extravio ficam fora |
| O pedido de equipamento novo termina só em texto | A TI escolhe o bem entregue, o chamado fica ligado a ele e o gestor do patrimônio recebe o termo pronto para mandar |

Regra que muda, com o "sim" do dono: a TI registra saída e volta de conserto dos bens de informática, o que era só do gestor do patrimônio. Ele recebe o aviso.

O que decidi e o dono pode mudar:

- **O que guarda dados**: computador, notebook, servidor, celular, tablet e o que a TI não conseguiu classificar. Impressora, monitor, roteador e nobreak ficam fora. Acidente também espera a TI; furto e sumiço, não.
- A TI confirma de três jeitos: apagou os dados, retirou ou destruiu o disco, ou não há dados (com a explicação). Se alguém voltar a usar o equipamento, precisa confirmar de novo.
- O pedido do gestor do patrimônio à TI é um chamado comum, no nome dele, e encerra sozinho quando a TI confirma.
- Mandar para a assistência sem marcar equipamento continua valendo (o técnico que vem à SEMA): aí nada vai para o Patrimônio.
- "Sem conserto" deixa o equipamento "Fora de uso" na TI. A baixa continua sendo pedida pelo gestor e decidida pela chefia.
- Garantia: um aviso só, 60 dias antes, a quem atende. Conserto que passou do dia combinado também avisa, uma vez.
- Equipamento separado para alguém, ou com pedido de apagar os dados, não aparece como livre para outro pedido. Se a pessoa recusa o termo, a TI escolhe outro e o recusado sai do chamado.

Fica para depois de alguns meses de uso: revisão preventiva com data marcada e a lista do que vale a pena trocar (idade, chamados, consertos).
A conferência anual fica na etapa 5 do Patrimônio, com a câmera, para todos os bens de uma vez: não fazer uma segunda só da TI.

## O que falta do dono

1. Registrar quem chefia a DITEC, em Estrutura Organizacional, com a conta dessa pessoa: chefe cadastrado como servidor sem conta aparece no organograma, mas não atende. Até lá, só o Super Admin atende e recebe os avisos.
2. Dizer o expediente da TI.
3. Um exemplo da planilha que o sistema de patrimônio do Estado exporta. A importação já reconhece os nomes de coluna mais comuns e deixa corrigir na tela.

## Como a etapa 1 foi ao ar (29/12/2026)

1. Migration 466 aplicada em seis partes (`466_chamados_ti_1` a `_6`), por causa do tamanho. As 57 funções e as colunas de produção foram comparadas com as do banco de teste: iguais.
2. Caminho inteiro conferido com contas de verdade numa transação desfeita, com uma pessoa posta na DITEC só ali. A numeração foi devolvida ao começo.
3. Nenhum app de campo mudou de versão.

## Como a etapa 2 foi ao ar (29/12/2026)

Migration 469 aplicada antes da tela (a tela antiga funciona com o banco novo; o contrário, não). Conferida com contas de verdade e com visitante sem conta numa transação desfeita. O app Pesquisa em
campo subiu da 8 para a 9, porque usa o mesmo leitor de QR. Nenhum APK.

## Como a etapa 3 foi ao ar (29/12/2026)

Migration 472 aplicada antes da tela. O número 471 já estava com os focos de calor, de outra sessão. As três funções de produção são iguais às do banco de teste. Conferido numa transação desfeita: abrir, assumir,
ligar o equipamento, resolver, reabrir e resolver com contas de verdade; gestor de outro setor e visitante recusados no painel; adesivo antes e depois da baixa. A numeração foi devolvida ao começo.
Nenhum app de campo mudou de versão.

## Como a etapa 4 foi ao ar (30/12/2026)

Migration 474 aplicada antes das telas, em quatro partes (`474_chamados_vida_equipamento_1_tabelas_leitura`, `_2_conserto`, `_3_garantia_dados`, `_4_entrega_avisos`): as telas antigas funcionam com o banco novo; o contrário, não.
Antes de aplicar, as 22 funções que ela altera eram iguais às do banco de teste; depois, as 223 de Chamados e Patrimônio também. Conferido em transações desfeitas, com contas de verdade: quem não é da TI recusado; conserto
registrado pelo chamado e pelo Patrimônio parando e soltando o chamado; equipamento novo do pedido ao termo, com recusa; aceite sem a senha recusado; baixa parada até a TI confirmar os dados; aviso de garantia uma vez só.
Os avisos de segurança do Supabase não têm item novo além do padrão do módulo (tabela fechada, acesso por função). A numeração foi devolvida ao começo. Nenhum app de campo mudou de versão.
