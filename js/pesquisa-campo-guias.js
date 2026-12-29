// Pesquisa em campo: conteúdo dos guias. Dados puros (js/guia-app.js desenha). Regras de texto em docs/ajuda/plano.md (§4).
// Mudou um texto ⇒ versao + 1. O guia nunca troca de tela nem mexe no que foi digitado.
const PESQUISA_GUIAS = {
  escopo: 'pesquisa-app', titulo: 'Ajuda',
  guias: [
    { slug: 'antes-de-ir', titulo: 'Antes de ir a campo', icone: 'download', versao: 1, resumo: 'Faça com internet.', passos: [
      { titulo: 'Atualize', icone: 'refresh-cw', alvo: '#btn-atualizar', texto: 'Toque em **Atualizar** antes de sair. O app guarda as credenciais e as idas no aparelho.' },
      { titulo: 'Confira a data', icone: 'clock', alvo: '#home-dados', texto: 'Aqui aparece de quando são os dados. Sem internet, o app mostra o que foi guardado nesse dia.' },
    ] },
    { slug: 'situacao', titulo: 'Entender a situação', icone: 'clock', versao: 1, resumo: 'De quem é a vez e o que falta.', passos: [
      { titulo: 'O quadro da pesquisa', icone: 'clock', alvo: '#home-minhas', texto: 'Verde-escuro é a sua vez. Claro é a vez da SEMA ou do responsável. Vermelho quer dizer: não vá a campo.' },
      { titulo: 'As etapas', icone: 'list', texto: 'A barra mostra em que etapa o pedido está. Toque em **Andamento** para ver todas.' },
      { titulo: 'Documentos e relatórios', icone: 'link', texto: 'Termo, aviso de ida e relatórios são enviados pelo portal. O botão **Abrir no portal** leva até lá.' },
    ] },
    { slug: 'convidar-equipe', titulo: 'Convidar a equipe', icone: 'users', versao: 1, resumo: 'Para o pesquisador responsável.', passos: [
      { titulo: 'Abra a equipe', icone: 'users', alvo: '#home-minhas', texto: 'Toque em **Equipe** e depois em **Convidar para o app**, ao lado do nome da pessoa.' },
      { titulo: 'Mostre ou envie', icone: 'share', texto: 'A pessoa lê o QR ou digita o código. Ele vale uma vez, por 7 dias, e só para o CPF que está no pedido.' },
      { titulo: 'O que ela vê', icone: 'user', texto: 'A situação da pesquisa, a própria credencial e as coletas da equipe. Não vê documentos nem pareceres.' },
    ] },
    { slug: 'entrar-equipe', titulo: 'Entrar numa equipe', icone: 'plus', versao: 1, resumo: 'Com o código do responsável.', passos: [
      { titulo: 'Tenha uma conta', icone: 'user', texto: 'Crie a conta no portal do pesquisador, com o CPF que o responsável informou no pedido.' },
      { titulo: 'Use o código', icone: 'plus', alvo: '#home-minhas', texto: 'No fim da tela Início, toque em **Entrar numa equipe** e digite o código, ou leia o QR.' },
    ] },
    { slug: 'credencial', titulo: 'Mostrar a credencial', icone: 'user', versao: 2, resumo: 'Para o gestor da UC conferir.', passos: [
      { titulo: 'Abra a credencial', icone: 'user', alvo: '#home-minhas', texto: 'Toque em **Credencial**. O responsável tem a de toda a equipe; cada pessoa tem a sua. Abre até sem internet.' },
      { titulo: 'Leve um documento', icone: 'check', texto: 'A credencial vale junto com o documento de identidade.' },
    ] },
    { slug: 'coleta', titulo: 'Registrar uma coleta', icone: 'edit', versao: 2, resumo: 'Com o ponto, a hora e a foto.', passos: [
      { titulo: 'Toque em Nova coleta', icone: 'edit', alvo: '#home-minhas', texto: 'Preencha o nome comum ou o científico e quem coletou. O ponto vem do GPS.' },
      { titulo: 'Fotografe', icone: 'camera', texto: 'Mostre o material coletado, sem pessoas. Cabem até 5 fotos. Se o celular fechar o app, o que você digitou continua lá.' },
      { titulo: 'Espécie ameaçada', icone: 'alert-triangle', texto: 'Marque a opção. O ponto exato nunca é divulgado.' },
      { titulo: 'Guarde', icone: 'check', texto: 'Fica no aparelho e vai para a SEMA quando houver internet. Com sinal fraco, os dados vão primeiro e as fotos depois. Veja em **Envios** o que ainda falta.' },
    ] },
    { slug: 'corrigir-coleta', titulo: 'Corrigir uma coleta', icone: 'edit', versao: 2, resumo: 'Até a SEMA conferir.', passos: [
      { titulo: 'Abra a lista', icone: 'list', alvo: '#home-minhas', texto: 'Toque em **Ver coletas**. A que precisa de correção mostra o motivo em vermelho. Na equipe, cada um corrige o que registrou.' },
      { titulo: 'Corrija', icone: 'edit', texto: 'Toque em **Corrigir**, mude o que estiver errado e guarde. O ponto só muda se você digitar outro.' },
      { titulo: 'Quando trava', icone: 'check', texto: 'Depois que a SEMA confere, a coleta não muda mais. Fale com o gestor da UC.' },
      { titulo: 'Registrou por engano?', icone: 'trash', texto: 'No fim da tela de correção, use **Excluir esta coleta** e diga o motivo.' },
    ] },
    { slug: 'conferir', titulo: 'Conferir uma equipe', icone: 'search', versao: 2, resumo: 'Para o gestor da UC.', passos: [
      { titulo: 'Leia o QR', icone: 'search', alvo: '#btn-conferir', texto: 'Na aba **Conferir**, toque em **Conferir credencial** e aponte a câmera. Se não ler, digite o número que está embaixo do QR.' },
      { titulo: 'Compare', icone: 'user', texto: 'Veja o nome no documento da pessoa, a validade e se a pesquisa permite coleta.' },
      { titulo: 'Registre', icone: 'check', texto: 'Marque **Regular** ou **Irregular**. Se irregular, conte o que encontrou.' },
    ] },
  ],
}
