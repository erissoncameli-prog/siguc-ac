# Patrimônio no Sigabio — plano e decisões

Pedido do dono em 29/12/2026: trazer do DIMA (mesmo autor) o módulo de Patrimônio, no grupo Administrativo, com os bens ligados aos projetos. Proposta
apresentada antes de programar; o dono aprovou "pode fazer as etapas 1 e 2 juntas, como recomendado". **Cada etapa só vai ao ar com o "sim" dele.**

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | Cadastro pela nota fiscal, ligação com projetos, o que foi comprado e não tem ficha, etiquetas com QR, relação para a prestação de contas | no ar desde 29/12/2026 |
| 2 | Entrega, empréstimo e devolução com senha, Meus bens, avisos no sino | no ar desde 29/12/2026 |
| 3 | Equipamentos do Biomonitor, das Brigadas, da Água e veículos da Frota ligados ao Patrimônio | pronta no ramo, esperando o "sim" para ir ao ar |
| 4 | Ocorrência, conserto e baixa | a fazer, com novo "sim" |
| 5 | Inventário (conferir tudo com a câmera) | a fazer, com novo "sim" |

## Decisões do dono

1. Começar pelos bens do Fundo Amazônia e do ASL; a estrutura aceita qualquer bem da SEMA.
2. A DAF é a dona do módulo. O gestor do patrimônio é quem o Super Admin credenciar com "editar" (1 ou 2 pessoas); até lá, só ele.
3. Cada setor vê os bens dele, sem valor. Quem tem acesso a um projeto vê os bens do projeto, com valor. O gestor e o Super Admin veem todos.
4. Número próprio na etiqueta (`SEMA-000001`) e um campo para o tombamento do Estado, quando vier.
5. De quem são os bens de cada projeto fica "a confirmar no contrato" até alguém conferir.
6. Nas equipes de campo, quem assina é o responsável por elas. Conta de brigadista e de pesquisador externo não recebe termo.
7. Os 13 bens do DIMA ficam lá (são do projeto com a UNESCO) e entram depois, por transferência.

## O que mudou em relação ao DIMA, e por quê

- **O bem sabe que projeto pagou e que projeto usa.** Lá era um projeto só. "Quem pagou" não muda (só a chefia corrige, com motivo); "serve também a" tem começo e fim.
- **A lista mostra o que falta cadastrar.** Sai do que o Fundo Amazônia e o ASL já compraram, em vez de depender de alguém lembrar.
- **Aceite com senha no lugar do papel.** No DIMA, 12 dos 13 bens estavam em uso sem responsável, porque o termo esperava papel assinado. Aqui o bem só
  fica "em uso" com o nome de alguém: o banco não aceita um sem o outro.
- **Vida útil diz que está a conferir** enquanto a contabilidade da SEMA não confirmar.

## Etapa 3: o que cada lado faz

| Módulo | O que vem do Patrimônio | O que continua lá |
|---|---|---|
| Frota | marca, modelo, chassi | placa, medidor, viagens, manutenção |
| Biomonitor | marca, modelo, série, plaqueta (o número SEMA), data da compra | grupo, categoria, retirada pelo aplicativo |
| Brigadas | série, data da compra | brigada, condição |
| Água | marca, modelo, série, data da compra | o nome que o coletor vê, situação |

- **Bem novo**: o gestor cadastra pela nota e separa para o módulo (veículo vai sozinho para a Frota). Ele aparece no alto da tela do módulo, em "Chegou do Patrimônio", e quem cuida de lá completa.
- **O que já existia no módulo** aparece em Controle de bens, no grupo "Nos outros módulos, sem ficha": cadastrar, ligar a um bem que já tem ficha ou dizer que não é patrimônio.
- Em produção, em 29/12/2026, só há um caso: um equipamento do Biomonitor.
- A baixa num módulo ainda não dá baixa no Patrimônio, nem o contrário: é a etapa 4.
- Nenhum aplicativo de campo muda de versão: a plaqueta com o número do bem já aparece no do Biomonitor.

## Contas (só no banco)

- **Comprado**: item do Fundo Amazônia concluído ou com pagamento; no ASL, demanda com subitem de equipamento finalizado e pago. O ASL não diz a quantidade: a
  compra fica na lista até alguém marcar que não há mais nada.
- **Hoje vale**: linha reta, por mês fechado, do início do uso, até o valor residual.
- **Total de um projeto**: só o que ele pagou. Bem de outra origem usado nele aparece na lista, fora da soma.
- O valor da linha é dividido entre as unidades sem perder centavo; a diferença vai na última.

## O que só o dono pode fazer

- Dizer quem são os 1 ou 2 gestores e credenciá-los (Estrutura Organizacional › Credenciamentos).
- Conferir no contrato de quem são os bens de cada projeto.
- Pedir à contabilidade que confirme a vida útil das sete categorias.
- Conferir, no Fundo Amazônia, as compras em que o pago não bate com o previsto (a tela mostra quais).

## Para colocar no ar

1. Aplicar a migration da etapa antes das telas (as telas novas chamam as funções dela). A 463 já está aplicada; a da etapa 3 é a 465.
2. Conferir as funções e o caminho inteiro numa transação desfeita, com contas de verdade.
3. Juntar à `main`. Nenhum app de campo muda de versão.
