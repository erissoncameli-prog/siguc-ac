// ── App Frota — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
// `modos` = perfis do app em que o guia aparece (motorista, gestor, solicitante).
const FROTA_GUIAS = {
  escopo: 'frota-app',
  titulo: 'Ajuda',
  guias: [
    { slug: 'motorista-viagem', modos: ['motorista'], titulo: 'Fazer uma viagem', icone: 'truck', versao: 2, resumo: 'Da saída até a chegada.', passos: [
      { titulo: 'Ache a viagem', icone: 'home', alvo: '.fin-heroi', texto: 'A próxima viagem fica no alto do **Início**. **Ver detalhes** mostra os passageiros e quem pediu.' },
      { titulo: 'Toque em Iniciar viagem', icone: 'check', alvo: '[data-guia="viagem"]', texto: 'Só na hora de sair, já com o veículo na mão.' },
      { titulo: 'Confira o veículo', icone: 'list', texto: 'Marque cada item. Achou defeito? Toque no triângulo e conte o que é. O setor de transporte recebe.' },
      { titulo: 'Número do painel', icone: 'edit', texto: 'Digite o que está no painel, não uma conta de cabeça. Marque também o tanque.' },
      { titulo: 'Deslize para sair', icone: 'chevron-right', texto: 'Confira o resumo e arraste o botão até o fim. A viagem começa nessa hora.' },
      { titulo: 'Na volta, conclua', icone: 'check', texto: 'Toque em **Concluir viagem** e digite o número do painel na chegada. Sem isso, você não pode ser escalado para outra.' },
      { titulo: 'Sem sinal?', icone: 'refresh-cw', texto: 'Faça tudo do mesmo jeito, da saída à chegada. O app guarda com a hora certa e envia depois.' },
    ] },
    { slug: 'motorista-abastecer', modos: ['motorista'], titulo: 'Registrar abastecimento', icone: 'fuel', versao: 2, resumo: 'No posto, com o cupom na mão.', passos: [
      { titulo: 'Abra o registro', icone: 'fuel', alvo: '[data-guia="abastecer"]', texto: 'No **Início**, toque em **Abastecer**. Se você estiver em viagem, o veículo já vem escolhido.' },
      { titulo: 'Quilometragem', icone: 'edit', texto: 'A do painel, na hora de abastecer.' },
      { titulo: 'Litros e preço', icone: 'edit', texto: 'Copie do cupom. O total é calculado, mas confira: tem de ser igual ao do papel.' },
      { titulo: 'Fotos', icone: 'camera', texto: 'Tire do cupom e do painel. Veja se dá para ler os números.' },
      { titulo: 'Registre', icone: 'check', texto: 'Toque em **Registrar**. O setor de transporte confere depois.' },
    ] },
    { slug: 'motorista-defeito', modos: ['motorista'], titulo: 'Avisar um defeito', icone: 'wrench', versao: 2, resumo: 'Para o veículo ir para a manutenção.', passos: [
      { titulo: 'Abra o aviso', icone: 'wrench', alvo: '[data-guia="defeito"]', texto: 'No **Início**, toque em **Avisar defeito**.' },
      { titulo: 'Conte o defeito', icone: 'edit', texto: 'Diga o que acontece e quando. Por exemplo: barulho na roda da frente ao frear.' },
      { titulo: 'Mande foto', icone: 'camera', texto: 'Até 5, se ajudar a entender.' },
      { titulo: 'Acompanhe', icone: 'list', alvo: '[data-tab="historico"]', texto: 'O andamento aparece em **Histórico**, em **Manutenções**. Se não for seguro rodar, pare o veículo e ligue para o setor.' },
    ] },
    { slug: 'motorista-avulsa', modos: ['motorista'], titulo: 'Sair sem viagem marcada', icone: 'plus', versao: 2, resumo: 'Só quando não deu para pedir antes.', passos: [
      { titulo: 'Quando usar', icone: 'help', texto: 'Só em saída urgente. O normal é a viagem ser pedida e aprovada antes.' },
      { titulo: 'Abra', icone: 'plus', alvo: '[data-tab="nova"]', texto: 'Toque em **Viagem**, na barra de baixo.' },
      { titulo: 'Preencha', icone: 'edit', texto: 'Escolha o veículo e diga o destino, o motivo e a quilometragem.' },
      { titulo: 'Começa na hora', icone: 'check', texto: 'Ao tocar em **Iniciar viagem**, ela já vale. O setor de transporte vê que foi avulsa.' },
    ] },
    { slug: 'motorista-recusa', modos: ['motorista'], titulo: 'Registro não aceito', icone: 'alert-triangle', versao: 1, resumo: 'Quando o Início mostra um aviso vermelho.', passos: [
      { titulo: 'Leia o motivo', icone: 'alert-triangle', texto: 'O aviso fica no **Início** e diz por que o registro não foi aceito. Toque nele.' },
      { titulo: 'Número do painel errado', icone: 'edit', texto: 'Corrija e toque em **Corrigir e enviar**. A hora da viagem não muda.' },
      { titulo: 'O número está certo?', icone: 'help', texto: 'A última leitura do sistema pode estar errada. Ligue para o setor de transporte e depois toque em **Corrigir e enviar** com o mesmo número.' },
      { titulo: 'Foi engano?', icone: 'trash', texto: '**Apagar este registro** some com ele do celular. Não dá para recuperar.' },
    ] },
    { slug: 'pedir-viagem', modos: ['solicitante'], titulo: 'Pedir uma viagem', icone: 'truck', versao: 1, resumo: 'O pedido vai para o setor de transporte.', passos: [
      { titulo: 'Abra o pedido', icone: 'truck', alvo: '[data-tab="solicitar"]', texto: 'Toque em **Solicitar**.' },
      { titulo: 'Passageiros', icone: 'users', alvo: '#f-passageiros', texto: 'Diga quantas pessoas vão. Embaixo, coloque os nomes. Se alguém precisa de cuidado especial, avise ali.' },
      { titulo: 'Destino', icone: 'pin', alvo: '#f-cidade-destino', texto: 'A cidade e, logo abaixo, o lugar certo.' },
      { titulo: 'Motivo', icone: 'edit', alvo: '#f-finalidade', texto: 'Explique o que vai ser feito. Quem aprova decide por aqui.' },
      { titulo: 'Saída e retorno', icone: 'clock', alvo: '#f-saida', texto: 'Use os horários reais. Se passar do retorno sem ninguém sair, o pedido perde a validade.' },
      { titulo: 'Envie', icone: 'check', alvo: '#btn-solicitar', texto: 'Toque em **Solicitar Viagem**. Ainda não está aprovada: espere o aviso.' },
    ] },
    { slug: 'acompanhar-viagem', modos: ['solicitante'], titulo: 'Acompanhar ou cancelar', icone: 'clock', versao: 1, resumo: 'Veja quem vai levar você.', passos: [
      { titulo: 'Suas viagens', icone: 'list', alvo: '[data-tab="viagens"]', texto: 'As que ainda vão acontecer e as que já passaram.' },
      { titulo: 'Quem vai dirigir', icone: 'user', texto: 'Depois de aprovada, toque na viagem para ver o veículo e o motorista.' },
      { titulo: 'Desistiu?', icone: 'x', texto: 'Cancele assim que souber. O veículo fica livre para outra pessoa.' },
    ] },
    { slug: 'gestor-aprovar', modos: ['gestor'], titulo: 'Aprovar uma viagem', icone: 'check', versao: 1, resumo: 'Escolher veículo e motorista.', passos: [
      { titulo: 'Veja os pedidos', icone: 'list', alvo: '[data-tab="pendentes"]', texto: 'Comece pelos que saem primeiro.' },
      { titulo: 'Toque em Aprovar', icone: 'check', texto: 'Leia o motivo e veja se algum passageiro precisa de cuidado especial.' },
      { titulo: 'Veículo e motorista', icone: 'truck', texto: 'Só aparecem os que estão livres. Se o grupo não couber, use **Dividir em mais de um veículo**.' },
      { titulo: 'Não dá para atender?', icone: 'x', texto: '**Recusar** pede o motivo. Quem pediu vai ler.' },
    ] },
    { slug: 'gestor-acompanhar', modos: ['gestor'], titulo: 'Acompanhar a frota', icone: 'eye', versao: 1, resumo: 'Quem está na rua e o que está atrasado.', passos: [
      { titulo: 'Em curso', icone: 'truck', alvo: '[data-tab="andamento"]', texto: 'As atrasadas vêm primeiro. O motorista só pode ser escalado de novo depois de concluir a viagem.' },
      { titulo: 'Defeitos', icone: 'wrench', alvo: '[data-tab="manutencao"]', texto: 'Aqui você vê os avisos dos motoristas. A ordem de serviço é aberta no computador, em Manutenção.' },
    ] },
    { slug: 'app-config', titulo: 'Avisos, PIN e envio', icone: 'sliders', versao: 1, resumo: 'O que há em Config.', passos: [
      { titulo: 'Abra Config', icone: 'sliders', alvo: '[data-tab="config"]', texto: 'O último botão da barra de baixo.' },
      { titulo: 'Ative os avisos', icone: 'bell', texto: 'Assim o celular avisa quando a viagem for aprovada ou estiver perto.' },
      { titulo: 'PIN', icone: 'key', texto: 'São 4 números que só valem neste aparelho. Não conte a ninguém.' },
    ] },
  ],
}
