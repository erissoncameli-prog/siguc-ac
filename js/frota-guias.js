// ── App Frota — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
// `modos` = perfis do app em que o guia aparece (motorista, gestor, solicitante).
const FROTA_GUIAS = {
  escopo: 'frota-app',
  titulo: 'Ajuda',
  guias: [
    { slug: 'motorista-viagem', modos: ['motorista'], titulo: 'Fazer uma viagem', icone: 'truck', versao: 3, resumo: 'Da saída até a chegada.', passos: [
      { titulo: 'Ache a viagem', icone: 'home', alvo: '.fin-heroi', texto: 'A próxima viagem fica no alto do **Início**. **Ver detalhes** mostra os passageiros e quem pediu.' },
      { titulo: 'Toque em Iniciar viagem', icone: 'check', alvo: '[data-guia="viagem"]', texto: 'Só na hora de sair, já com o veículo na mão.' },
      { titulo: 'Confira o veículo', icone: 'list', texto: 'Marque cada item. Achou defeito? Toque no triângulo e conte o que é. O setor de transporte recebe.' },
      { titulo: 'Número do painel', icone: 'edit', texto: 'Digite o que está no painel, não uma conta de cabeça. Se aparecer **Ler pela câmera**, tire a foto, confira o número e toque em **Usar**. Marque também o tanque.' },
      { titulo: 'Deslize para sair', icone: 'chevron-right', texto: 'Confira o resumo e arraste o botão até o fim. A viagem começa nessa hora.' },
      { titulo: 'Na volta, conclua', icone: 'check', texto: 'Toque em **Concluir viagem** e digite o número do painel na chegada. Sem isso, você não pode ser escalado para outra.' },
      { titulo: 'Sem sinal?', icone: 'refresh-cw', texto: 'Faça tudo do mesmo jeito, da saída à chegada. O app guarda com a hora certa e envia depois.' },
    ] },
    { slug: 'motorista-abastecer', modos: ['motorista'], titulo: 'Registrar abastecimento', icone: 'fuel', versao: 3, resumo: 'No posto, com o cupom na mão.', passos: [
      { titulo: 'Abra o registro', icone: 'fuel', alvo: '[data-guia="abastecer"]', texto: 'No **Início**, toque em **Abastecer**. Se você estiver em viagem, o veículo já vem escolhido.' },
      { titulo: 'Foto do painel', icone: 'camera', texto: 'O app mostra o número que leu e o pedaço da foto. Está igual ao painel? Toque em **Usar**. Se não, digite.' },
      { titulo: 'Foto do cupom', icone: 'camera', texto: 'Pegue o cupom inteiro, com o QR. O app lê a nota e avisa se ela já foi registrada antes.' },
      { titulo: 'Litros e preço', icone: 'edit', texto: 'Copie do cupom. O total é calculado, mas confira: tem de ser igual ao do papel.' },
      { titulo: 'Posto', icone: 'fuel', texto: 'Toque no nome, se ele estiver na lista. Ou escreva.' },
      { titulo: 'Registre', icone: 'check', texto: 'Toque em **Registrar**. O setor de transporte confere depois.' },
    ] },
    { slug: 'motorista-defeito', modos: ['motorista'], titulo: 'Avisar um defeito', icone: 'wrench', versao: 3, resumo: 'Para o veículo ir para a manutenção.', passos: [
      { titulo: 'Abra o aviso', icone: 'wrench', alvo: '[data-guia="defeito"]', texto: 'No **Início**, toque em **Avisar defeito**.' },
      { titulo: 'Conte o defeito', icone: 'edit', texto: 'Diga o que acontece e quando. Por exemplo: barulho na roda da frente ao frear.' },
      { titulo: 'Mande foto', icone: 'camera', texto: 'Até 5, se ajudar a entender.' },
      { titulo: 'Acompanhe', icone: 'list', alvo: '[data-tab="viagens"]', texto: 'O andamento aparece em **Viagens**, em **Manutenção**. Se não for seguro rodar, pare o veículo e ligue para o setor.' },
    ] },
    { slug: 'motorista-avulsa', modos: ['motorista'], titulo: 'Sair sem viagem marcada', icone: 'plus', versao: 3, resumo: 'Só quando não deu para pedir antes.', passos: [
      { titulo: 'Quando usar', icone: 'help', texto: 'Só em saída urgente. O normal é a viagem ser pedida e aprovada antes.' },
      { titulo: 'Abra', icone: 'plus', texto: 'No **Início** ou em **Viagens**, toque em **Sair sem viagem marcada**.' },
      { titulo: 'Preencha', icone: 'edit', texto: 'Escolha o veículo e diga o destino, o motivo e a quilometragem.' },
      { titulo: 'Começa na hora', icone: 'check', texto: 'Ao tocar em **Iniciar viagem**, ela já vale. O setor de transporte vê que foi avulsa.' },
    ] },
    { slug: 'motorista-recusa', modos: ['motorista'], titulo: 'Registro não aceito', icone: 'alert-triangle', versao: 1, resumo: 'Quando o Início mostra um aviso vermelho.', passos: [
      { titulo: 'Leia o motivo', icone: 'alert-triangle', texto: 'O aviso fica no **Início** e diz por que o registro não foi aceito. Toque nele.' },
      { titulo: 'Número do painel errado', icone: 'edit', texto: 'Corrija e toque em **Corrigir e enviar**. A hora da viagem não muda.' },
      { titulo: 'O número está certo?', icone: 'help', texto: 'A última leitura do sistema pode estar errada. Ligue para o setor de transporte e depois toque em **Corrigir e enviar** com o mesmo número.' },
      { titulo: 'Foi engano?', icone: 'trash', texto: '**Apagar este registro** some com ele do celular. Não dá para recuperar.' },
    ] },
    { slug: 'pedir-viagem', modos: ['solicitante'], titulo: 'Pedir uma viagem', icone: 'truck', versao: 2, resumo: 'O pedido vai para o setor de transporte.', passos: [
      { titulo: 'Abra o pedido', icone: 'plus', alvo: '[data-tab="pedir"]', texto: 'Toque em **Pedir**, na barra de baixo. São quatro telas curtas.' },
      { titulo: 'Para onde', icone: 'pin', texto: 'A cidade, o lugar certo e o que vai ser feito. Quem aprova decide por aqui.' },
      { titulo: 'Quando', icone: 'clock', texto: 'Use os horários reais. Se passar do retorno sem ninguém sair, o pedido perde a validade.' },
      { titulo: 'Quem vai', icone: 'users', texto: 'Diga quantas pessoas vão e coloque os nomes. Se alguém precisa de cuidado especial, avise ali.' },
      { titulo: 'Confira e peça', icone: 'check', texto: 'Toque em **Pedir viagem**. Ainda não está aprovada: espere o aviso.' },
      { titulo: 'Parou no meio?', icone: 'refresh-cw', texto: 'O que você digitou fica guardado por um dia. É só abrir **Pedir** de novo.' },
    ] },
    { slug: 'acompanhar-viagem', modos: ['solicitante'], titulo: 'Acompanhar ou cancelar', icone: 'clock', versao: 2, resumo: 'Veja quem vai levar você.', passos: [
      { titulo: 'Suas viagens', icone: 'list', alvo: '[data-tab="viagens"]', texto: 'As que ainda vão acontecer e as que já passaram.' },
      { titulo: 'Quem vai dirigir', icone: 'user', texto: 'Depois de aprovada, a viagem mostra o veículo, o motorista e o telefone dele.' },
      { titulo: 'Desistiu?', icone: 'x', texto: 'Abra a viagem e toque em **Cancelar viagem**. O veículo fica livre para outra pessoa.' },
      { titulo: 'A mesma viagem de novo?', icone: 'refresh-cw', texto: '**Pedir de novo** copia tudo. Só faltam as datas.' },
    ] },
    { slug: 'gestor-aprovar', modos: ['gestor'], titulo: 'Responder um pedido', icone: 'check', versao: 2, resumo: 'Escolher veículo e motorista.', passos: [
      { titulo: 'Veja os pedidos', icone: 'list', alvo: '[data-tab="viagens"]', texto: 'Ficam em **Viagens**, com os que saem primeiro no alto.' },
      { titulo: 'Abra e leia', icone: 'eye', texto: 'Toque no pedido. Leia o motivo e veja se algum passageiro precisa de cuidado especial.' },
      { titulo: 'Toque em Aprovar', icone: 'truck', texto: 'Escolha o veículo e o motorista. Se o grupo não couber, use **Dividir em mais de um veículo**.' },
      { titulo: 'Não dá para atender?', icone: 'x', texto: '**Recusar** pede o motivo. Quem pediu vai ler.' },
    ] },
    { slug: 'gestor-acompanhar', modos: ['gestor'], titulo: 'Acompanhar a frota', icone: 'eye', versao: 2, resumo: 'Quem está na rua e o que está atrasado.', passos: [
      { titulo: 'Em viagem', icone: 'truck', alvo: '[data-tab="viagens"]', texto: 'As atrasadas vêm primeiro. O motorista só pode ser escalado de novo depois de concluir a viagem.' },
      { titulo: 'Defeitos e revisões', icone: 'wrench', alvo: '[data-tab="veiculos"]', texto: 'Aqui ficam os avisos dos motoristas e as revisões. A ordem de serviço é aberta no computador, em Manutenção.' },
    ] },
    { slug: 'app-config', titulo: 'Avisos, PIN e tema', icone: 'sliders', versao: 2, resumo: 'O que há em Perfil.', passos: [
      { titulo: 'Abra Perfil', icone: 'user', alvo: '[data-tab="perfil"]', texto: 'É o último botão da barra de baixo.' },
      { titulo: 'Ligue os avisos', icone: 'bell', texto: 'Assim o celular avisa quando a viagem for aprovada ou estiver perto.' },
      { titulo: 'Claro ou escuro', icone: 'sliders', texto: 'O escuro cansa menos à noite. No sol, prefira o claro.' },
      { titulo: 'PIN', icone: 'key', texto: 'São 4 números que só valem neste celular. Não conte a ninguém.' },
    ] },
  ],
}
