# Patrimônio no Sigabio — plano e decisões

Pedido do dono em 29/12/2026: trazer do DIMA (mesmo autor) o módulo de Patrimônio, no grupo Administrativo, com os bens ligados aos projetos. Proposta
apresentada antes de programar; o dono aprovou "pode fazer as etapas 1 e 2 juntas, como recomendado". **Cada etapa só vai ao ar com o "sim" dele.**

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | Cadastro pela nota fiscal, ligação com projetos, o que foi comprado e não tem ficha, etiquetas com QR, relação para a prestação de contas | no ar desde 29/12/2026 |
| 2 | Entrega, empréstimo e devolução com senha, Meus bens, avisos no sino | no ar desde 29/12/2026 |
| 3 | Equipamentos do Biomonitor, das Brigadas, da Água e veículos da Frota ligados ao Patrimônio | no ar desde 29/12/2026 |
| 4 | Ocorrência, conserto e baixa | no ar desde 29/12/2026 |
| 5 | Inventário: a comissão confere tudo com a câmera do celular e assina o resultado | pronta no ramo, esperando o "sim" |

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
- Nenhum aplicativo de campo muda de versão: a plaqueta com o número do bem já aparece no do Biomonitor.

## Etapa 4: o caminho de um bem que quebra, some ou não serve mais

| Caso | Quem registra | O que acontece |
|---|---|---|
| Defeito ou acidente | quem responde pelo bem, quem cuida do módulo dele ou o gestor | conserto (a volta encerra a ocorrência), encerrar, ou baixa se não tem conserto |
| Não foi encontrado | os mesmos; o extravio avisado pelo monitor no aplicativo entra sozinho | "Foi encontrado" encerra; se não aparecer, baixa |
| Furto ou roubo | os mesmos, já sem esperar o boletim | a baixa só anda com o número e o arquivo do boletim |
| Sem uso, doação, leilão, devolvido ao dono | o gestor, com o bem já de volta | pedido de baixa com foto, laudo ou documento |

- **Quem responde pelo bem continua respondendo** no conserto e na ocorrência, até a chefia aprovar a baixa.
- **Baixa**: o gestor pede; decide a chefia da DAF ou o Super Admin, com a senha. Nunca quem pediu nem quem responde pelo bem. Um pedido pode ter vários bens. Vale o que foi lido: se o pedido mudar, a aprovação é recusada.
- **Bem baixado** vale zero hoje, continua na conta do que o projeto comprou e aparece como baixado na relação. O número não volta a ser usado. Se aparecer, a chefia o traz de volta, e a baixa fica no histórico.
- **Módulos**: a baixa aqui marca "baixado" lá. Lá, cadastro com ficha não é baixado direto. No conserto, equipamento do Biomonitor e sonda ficam em manutenção até a volta. **O conserto de veículo é na Frota**, em Manutenção.
- **Relato, boletim e fotos** só para quem registrou, quem respondia pelo bem, o gestor e quem consulta todos. Quem acompanha o projeto lê o tipo, o dia e como terminou.
- **Avisos no sino**: ocorrência nova, furto há 3, 7 e 14 dias sem boletim, conserto atrasado, ocorrência parada a cada 30 dias e baixa sem decisão.
- O termo de baixa diz que não substitui ato ou processo próprio do Estado. **Falta a DAF dizer que ato é esse** (comissão, laudo, processo no SEI): se for obrigatório, vira campo exigido no pedido.

## Etapa 5: o caminho de um inventário

| Passo | Quem faz | O que acontece |
|---|---|---|
| Abrir | o gestor, em Controle de bens › Inventários | escolhe todos os bens, alguns lugares, alguns setores ou um projeto; diz o prazo e a comissão. A lista fica como está naquele dia |
| Conferir | a comissão, no celular, de sala em sala | escolhe o lugar e aponta a câmera: leu, está conferido. Sem sinal, as leituras ficam no aparelho e vão depois |
| Responder pelos que faltam | a comissão | não foi encontrado, ou não deu para conferir (com o motivo). Sem isso, não vai para assinatura |
| Assinar | cada pessoa da comissão, com a própria senha | a última assinatura conclui |
| Regularizar | o gestor | a tela mostra só o que ainda falta, com o caminho de cada um |

- **Bem que já se sabe onde está** (conserto, viagem, empréstimo, furto avisado, baixa pedida) não conta como falta e entra no resultado com o motivo.
- **Quem está com o bem não confere o próprio.** Por isso a comissão tem pelo menos duas pessoas.
- **Nada muda na ficha antes da última assinatura.** Depois: lugar e estado são acertados, e o que não foi encontrado vira ocorrência de extravio, com aviso a quem respondia por ele.
- **Bem achado sem ficha**: a comissão anota o que é, com foto. O gestor cadastra, diz que ficha é ou marca que não é patrimônio.
- **O resultado assinado não muda.** O que é resolvido depois aparece ao lado, sem mexer no relatório; se alguém mexesse no resultado por fora, a tela avisaria.
- O relatório sai em PDF com o timbre, e em planilha, sem valor. Antes da última assinatura, o PDF diz que ainda não vale.
- **Falta a DAF dizer** se a comissão precisa de portaria e de quantas pessoas. Já há um campo para o número do ato, que sai no relatório.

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
- Dizer quem participa da comissão do inventário e perguntar à DAF se ela precisa de portaria.
- Perguntar à DAF que ato a baixa exige no Estado (comissão, laudo, processo) e se o financiador precisa autorizar a baixa de bem de projeto.
- Conferir, no Fundo Amazônia, as compras em que o pago não bate com o previsto (a tela mostra quais).

## Para colocar no ar

1. Aplicar a migration da etapa antes das telas (as telas novas chamam as funções dela). A 463, a 467 e a 470 já estão aplicadas; a 473 (inventário), não.
2. Conferir as funções e o caminho inteiro numa transação desfeita, com contas de verdade.
3. Juntar à `main`. Na etapa 5, só o app Pesquisa em campo muda de versão (o leitor de QR é o mesmo arquivo).
