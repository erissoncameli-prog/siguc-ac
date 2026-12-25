// ── App Brigadas — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
const BRIGADA_GUIAS = {
  escopo: 'brigadas-app',
  titulo: 'Ajuda',
  guias: [
    { slug: 'primeiros-passos', titulo: 'Conhecer o app', icone: 'help', versao: 1, resumo: 'O que há em cada lugar.', passos: [
      { titulo: 'Funciona sem internet', icone: 'check', texto: 'Registre à vontade no meio do mato. Tudo fica guardado no aparelho e é enviado quando a internet voltar.' },
      { titulo: 'Confira a sua equipe', icone: 'users', alvo: '#home-equipe-wrap', texto: 'Ela aparece embaixo do seu nome. Se hoje você está em outra equipe, troque aqui antes de registrar.' },
      { titulo: 'GPS', icone: 'pin', alvo: '#gps-card', texto: 'Espere aparecer **Bom** ou **Excelente**. Debaixo de árvore demora mais: procure um lugar aberto.' },
      { titulo: 'Três tipos de trabalho', icone: 'list', alvo: '.natureza-grid', texto: 'Toque no que você está fazendo:', lista: ['**Prevenção**: aceiro, educação ambiental.', '**Combate**: apagar fogo.', '**Monitoramento**: ronda, animais, outras ocorrências.'] },
      { titulo: 'A barra de baixo', icone: 'home', alvo: '#pill-nav', texto: 'A fila mostra o que falta enviar. **Dados** traz os seus números.' },
    ] },
    { slug: 'registrar', titulo: 'Fazer um registro', icone: 'edit', versao: 1, resumo: 'Da atividade até salvar.', passos: [
      { titulo: 'Comece', icone: 'home', texto: 'Na tela inicial, toque em **Prevenção**, **Combate** ou **Monitoramento**.' },
      { titulo: 'Atividade', icone: 'list', alvo: '#f-atividade', texto: 'É obrigatória. Escolha a que mais parece com o que você fez.' },
      { titulo: 'Quem acionou', icone: 'bell', alvo: '#f-origem', texto: 'Diga se foi denúncia, morador ou a própria ronda.' },
      { titulo: 'Horário', icone: 'clock', alvo: '.hora-row', texto: 'Coloque o início e o término. O app calcula a duração.' },
      { titulo: 'Área', icone: 'map', alvo: '.area-row', texto: 'Se souber, digite em hectares. Se não, toque em **Medir** e marque os cantos ou caminhe em volta.' },
      { titulo: 'Fotos', icone: 'camera', alvo: '.foto-acoes', texto: 'Até 5. O app coloca a data e o lugar em cada uma.' },
      { titulo: 'Salve', icone: 'check', alvo: '#btn-salvar', texto: 'Toque em **Salvar Registro**. Pode guardar o celular: o envio é automático.' },
    ] },
    { slug: 'registrar-animal', titulo: 'Registrar um animal', icone: 'paw', versao: 1, resumo: 'Vivo, ferido ou morto.', passos: [
      { titulo: 'Dentro do registro', icone: 'edit', alvo: '#btn-add-fauna', texto: 'Toque em **+ Animal**. Dá para colocar mais de um.' },
      { titulo: 'Que animal é', icone: 'search', texto: 'Escolha a classe e depois a espécie. Não conhece? Escolha a mais parecida e capriche na foto: o biólogo confere.' },
      { titulo: 'O que aconteceu', icone: 'list', texto: '**Tipo** e **Condição** são obrigatórios. O resto ajuda, mas pode ficar em branco.' },
      { titulo: 'Foto', icone: 'camera', texto: 'Tire de perto, sem se arriscar. Não toque em animal ferido se não tiver treinamento.' },
      { titulo: 'Confirme', icone: 'check', texto: 'Toque em **Confirmar Animal** e depois salve o registro.' },
    ] },
    { slug: 'educacao', titulo: 'Registrar educação ambiental', icone: 'users', versao: 1, resumo: 'Lista de presença e participantes.', passos: [
      { titulo: 'Escolha a atividade', icone: 'list', texto: 'Em **Prevenção**, escolha a atividade de educação ambiental. Só então aparecem os campos de participantes.' },
      { titulo: 'Lista de presença', icone: 'paperclip', alvo: '#btn-anexar-lista', texto: 'Tire foto da lista assinada ou anexe o PDF.' },
      { titulo: 'Quantas pessoas', icone: 'users', alvo: '#f-pessoas', texto: 'Conte todo mundo, mesmo quem não assinou.' },
      { titulo: 'Participantes', icone: 'user', alvo: '#btn-add-participante', texto: 'Só o nome é obrigatório. CPF e nascimento são dados pessoais: preencha se a pessoa concordar.' },
    ] },
    { slug: 'enviar-corrigir', titulo: 'Enviar e corrigir', icone: 'upload', versao: 1, resumo: 'A fila e o que voltou para arrumar.', passos: [
      { titulo: 'Abra a fila', icone: 'list', alvo: '#nav-fila', texto: 'O número em cima do botão é o que ainda falta enviar.' },
      { titulo: 'Force o envio', icone: 'refresh-cw', alvo: '#btn-sync-fila', texto: 'Com internet, toque nas setas para enviar na hora.' },
      { titulo: 'Voltou para corrigir?', icone: 'edit', texto: 'Aparece um aviso na tela inicial. Leia o que o gestor pediu, toque em **Corrigir**, arrume e salve.' },
      { titulo: 'Não apague a fila', icone: 'alert-triangle', texto: 'Em Configurações há **Zerar fila de registros**. O que ainda não foi enviado se perde para sempre.' },
    ] },
  ],
}
