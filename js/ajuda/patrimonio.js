// Ajuda — Patrimônio: Controle de bens e Meus bens.
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { aba, ficha, salvar: SALVAR } = SigucAjuda.pecas
  const LISTA = aba('pat', 'bens'), PROJ = aba('pat', 'projetos'), LUGARES = aba('pat', 'listas')
  const FICHA = ficha('patl', 'pat-ficha')
  const NOVO = { abrir: '[data-pat="novo"]', janela: '#pe-origem', fechar: '.imt-janela .modal-close' }
  const BAIXAR = { abrir: '[data-pat="baixar"]', janela: '.imt-janela [name="pat-op"]', fechar: '.imt-janela .modal-close' }

  SigucAjuda.registrar({
    palavras: {
      'termo-de-bem': { nome: 'Termo de responsabilidade', texto: 'O documento em que a pessoa confirma que recebeu o bem e responde por ele. Aqui o aceite é com a senha: não precisa imprimir nem assinar.' },
      'tombamento': { nome: 'Tombamento', texto: 'O número da plaqueta do Estado. É diferente do número SEMA, que o Sigabio dá na hora do cadastro. Quando a plaqueta chegar, escreva o número em **Editar**.' },
      'titularidade': { nome: 'De quem são os bens', texto: 'Em projeto financiado, o contrato diz se o bem é da SEMA desde a compra ou só depois da doação. Enquanto ninguém conferir, fica **A confirmar**.' },
      'boletim': { nome: 'Boletim de ocorrência', texto: 'O registro do furto ou do roubo na polícia. O Sigabio pede o número e o arquivo: sem os dois, a baixa do bem não anda.' },
      'baixa': { nome: 'Baixa', texto: 'O bem deixa de fazer parte do patrimônio. O gestor pede e outra pessoa da chefia aprova com a senha. A ficha e o número continuam guardados.' },
      'vida-util': { nome: 'Vida útil', texto: 'Por quantos anos o bem perde valor na conta. O Sigabio usa a referência federal até a contabilidade da SEMA confirmar.' },
    },
    telas: {
      'patrimonio': {
        titulo: 'Controle de bens', escopo: 'patrimonio-mesa',
        resumo: 'Cada bem tem uma ficha: quem comprou, com que nota, onde está e quem responde por ele.',
        partes: [
          { titulo: 'A lista', alvo: '#patl-grupos', dentro: LISTA, texto: 'Vem primeiro o que precisa de alguém: baixas para decidir, ocorrências, avisos, empréstimos atrasados, bens sem responsável e compras que ainda não têm ficha.' },
          { titulo: 'Comprado e sem ficha', texto: 'O Sigabio olha o que o Fundo Amazônia e o ASL já compraram e mostra o que falta cadastrar. Some da lista quando todas as unidades têm ficha.' },
          { titulo: 'Nos outros módulos, sem ficha', texto: 'Equipamento que a Frota, o Biomonitor, uma brigada ou a Água já cadastrou e ainda não está no Patrimônio. Cadastre, ligue a um bem que já existe ou diga que não é patrimônio.' },
          { titulo: 'No dia a dia', texto: 'A ficha mostra em que módulo o bem é usado e com quem está agora: a retirada no aplicativo do Biomonitor ou a viagem em andamento. Quem responde pelo bem continua sendo quem aceitou o termo.' },
          { titulo: 'Quem vê o quê', texto: 'Cada setor vê os bens dele. Quem cuida de um projeto vê os bens do projeto, com o valor. O gestor do patrimônio vê todos.' },
          { titulo: 'O botão amarelo', alvo: '#patl-passo', dentro: FICHA, texto: 'Mostra o próximo passo daquele bem: entregar, receber de volta, mandar para o conserto, pedir a baixa ou anexar a nota.' },
          { titulo: 'Ocorrências, consertos e baixa', texto: 'O que aconteceu com o bem fica na ficha: defeito, furto, a oficina, o custo e o termo de baixa. O relato e o boletim só aparecem para quem registrou, quem respondia pelo bem e quem cuida do patrimônio.' },
          { titulo: 'Quem pagou e quem usa', texto: '**Quem pagou** é o projeto da compra e não muda. **Serve também a** mostra outros projetos em que o bem é usado.' },
          { titulo: 'Projetos', alvo: '#pat-projetos .pat-proj', dentro: PROJ, texto: 'Item por item, quantas unidades compradas já têm ficha. A relação de bens daqui serve para a prestação de contas.' },
          { titulo: 'Lugares e categorias', alvo: '#pat-listas .pat-lista', dentro: LUGARES, texto: 'Lugares são salas, depósitos e bases. As categorias guardam a vida útil usada na conta do valor de hoje.' },
        ],
        palavras: ['termo-de-bem', 'tombamento', 'titularidade', 'boletim', 'baixa', 'vida-util'],
        guias: [
          { slug: 'bens-cadastrar', titulo: 'Cadastrar bens pela nota fiscal', icone: 'plus', versao: 1, requer: '[data-pat="novo"]', passos: [
            { titulo: 'Comece aqui', alvo: '[data-pat="novo"]', dentro: LISTA, acao: 'clique', texto: 'Uma nota pode ter vários bens. Cada unidade ganha o próprio número.', faca: 'clique em **Cadastrar bens**.' },
            { titulo: 'Escolha a nota', alvo: '.pat-arq', dentro: NOVO, texto: 'PDF ou XML. O Sigabio lê e preenche as linhas. Sem a nota à mão, preencha você e anexe depois.' },
            { titulo: 'Quem pagou', alvo: '#pl-destino-0', dentro: NOVO, texto: 'Em cada linha, escolha o item do projeto. Material de consumo não vira bem: marque **Consumo**.' },
            { titulo: 'Quantidade e valor', alvo: '.pat-linha .pat-tres', dentro: NOVO, texto: 'O valor é o da linha inteira. O Sigabio divide entre as unidades sem perder centavo.' },
            { titulo: 'Fotos', alvo: '.pat-fotos-ent', dentro: NOVO, texto: 'A de frente é obrigatória. Unidades iguais usam a mesma foto; depois dá para trocar em cada ficha.' },
            { titulo: 'Onde estão', alvo: '#pe-local', dentro: NOVO, texto: 'Escolha um lugar da lista ou escreva um novo.' },
            { titulo: 'Agora é com você', alvo: SALVAR, dentro: NOVO, texto: 'Confira e clique em **Cadastrar**. O próximo passo é entregar a quem vai responder.', nota: 'O guia não cadastra por você. Para desistir, feche no X.' },
          ] },
          { slug: 'bens-entregar', titulo: 'Entregar, emprestar e receber de volta', icone: 'user', versao: 1, soMostrar: true, requer: '[data-pat="novo"]', passos: [
            { titulo: 'Abra o bem', alvo: '#patl-grupos .imt-linha', dentro: LISTA, texto: 'Procure em **Sem responsável** ou em **Guardados**.' },
            { titulo: 'Entregue', alvo: '#patl-passo', dentro: FICHA, texto: 'O botão amarelo vira **Entregar a alguém**. Escolha a pessoa e, se for empréstimo, a data para devolver.' },
            { titulo: 'A pessoa aceita', texto: 'Ela recebe um aviso no sino e aceita com a senha dela, no computador ou no celular. Só então o bem fica no nome dela.' },
            { titulo: 'Receba de volta', texto: 'Na ficha, use **Receber de volta**: diga como o bem voltou e onde vai ficar. A sua senha vale como assinatura, e a pessoa recebe o comprovante.' },
          ] },
          { slug: 'bens-modulos', titulo: 'Levar um bem para a Frota, o Biomonitor, as Brigadas ou a Água', icone: 'link', versao: 1, soMostrar: true, requer: '[data-pat="novo"]', passos: [
            { titulo: 'Abra o bem', alvo: '#patl-grupos .imt-linha', dentro: LISTA, texto: 'Veículo novo já vai separado para a Frota. Para os outros, use a ficha.' },
            { titulo: 'Separe', alvo: '#pat-ficha', dentro: FICHA, texto: 'Em **No dia a dia**, clique em **Separar para um módulo** e escolha onde vai ser usado. Os iguais podem ir junto.' },
            { titulo: 'Quem cuida de lá completa', texto: 'O bem aparece no alto da tela do módulo. A pessoa informa só o que é de lá: placa, grupo, brigada ou nome da sonda. Marca, modelo e série vão daqui.' },
            { titulo: 'O que já existia lá', texto: 'Procure o grupo **Nos outros módulos, sem ficha**. Ao cadastrar por ele, a ficha já sai ligada ao cadastro do módulo.' },
          ] },
          { slug: 'bens-ocorrencia', titulo: 'Bem que quebrou, sumiu ou foi furtado', icone: 'alert-triangle', versao: 1, soMostrar: true, requer: '[data-pat="novo"]', passos: [
            { titulo: 'Abra o bem', alvo: '#patl-grupos .imt-linha', dentro: LISTA, texto: 'O que já foi avisado está em **Ocorrências abertas**. Para um aviso novo, abra a ficha do bem.' },
            { titulo: 'Registre', alvo: '#pat-ficha', dentro: FICHA, texto: 'Em **Ocorrências**, clique em **Registrar uma ocorrência**. Quem está com o bem faz o mesmo em **Meus bens**.' },
            { titulo: 'Defeito ou acidente', texto: 'O botão amarelo vira **Mandar para o conserto**. Informe a oficina e quando deve voltar. Na volta, diga como ficou: se foi consertado, a ocorrência se encerra sozinha.' },
            { titulo: 'Furto ou bem que sumiu', texto: 'O bem continua no nome de quem responde por ele. No furto, ponha o número e o arquivo do boletim. Se aparecer, use **Foi encontrado**. Se não, peça a baixa.' },
            { titulo: 'Veículo', texto: 'O conserto do veículo é na Frota, em Manutenção. Aqui ficam o acidente, o furto e a baixa.' },
          ] },
          { slug: 'bens-baixa', titulo: 'Pedir e aprovar a baixa', icone: 'check', versao: 1, soMostrar: true, requer: '[data-pat="novo"]', passos: [
            { titulo: 'Abra o bem', alvo: '#patl-grupos .imt-linha', dentro: LISTA, texto: 'O pedido parte da ficha. Se o bem está com alguém e não sumiu, receba de volta antes.' },
            { titulo: 'Peça', alvo: '#pat-ficha', dentro: FICHA, texto: 'Use **Pedir a baixa**, no botão amarelo ou em **Mais opções**. Escolha o motivo, explique e mande a foto, o laudo ou o documento. Bens iguais podem ir no mesmo pedido.' },
            { titulo: 'Outra pessoa decide', texto: 'A chefia recebe um aviso, lê o pedido em **Baixa para a chefia decidir** e aprova com a senha, ou recusa dizendo por quê. Quem pediu e quem responde pelo bem não decidem.' },
            { titulo: 'Depois', texto: 'O bem sai da lista e do nome da pessoa, e o termo de baixa fica na ficha. No cadastro da Frota, do Biomonitor, da brigada ou da Água ele também aparece como baixado.' },
            { titulo: 'O bem apareceu', texto: 'A chefia abre a ficha e usa **O bem voltou**. Ele volta guardado, com o mesmo número.' },
          ] },
          { slug: 'bens-relacao', titulo: 'Baixar a relação ou as etiquetas', icone: 'download', versao: 1, passos: [
            { titulo: 'Filtre antes', alvo: '#patl-grupos', dentro: LISTA, texto: 'O arquivo sai com os bens que estão na lista. Em **Filtros**, escolha o projeto, o setor ou a pessoa.' },
            { titulo: 'Baixe', alvo: '[data-pat="baixar"]', dentro: LISTA, acao: 'clique', texto: 'Serve para a planilha, para o PDF com o timbre e para as etiquetas.', faca: 'clique em **Baixar**.' },
            { titulo: 'Escolha o formato', alvo: '.imt-janela [role=radiogroup]', dentro: BAIXAR, texto: 'A etiqueta tem o número e um QR que abre a ficha. Ela não leva nome nem valor.' },
          ] },
        ],
      },
      'meus-bens': {
        titulo: 'Meus bens', escopo: 'patrimonio-mesa',
        resumo: 'Os bens que estão no seu nome e os que esperam você aceitar.',
        partes: [
          { titulo: 'Para aceitar', texto: 'Confira o bem na mão antes. Aceitar com a senha põe o bem no seu nome. Se não recebeu ou algo está errado, recuse e diga por quê.' },
          { titulo: 'Com você', alvo: '#pam', texto: 'Por estes bens você responde. O termo de cada um fica guardado aqui, em PDF.' },
          { titulo: 'Devolver', texto: '**Quero devolver** avisa o gestor. O bem só sai do seu nome quando ele recebe e assina. Guarde o comprovante.' },
          { titulo: 'Quebrou ou sumiu', texto: 'Use **Avisar um problema** logo e conte o que houve. Em furto ou roubo, registre na polícia e ponha aqui o número e o arquivo do boletim. Dá para enviar o aviso antes e o boletim depois.' },
          { titulo: 'Com baixa', texto: 'Se a chefia aprova a baixa de um bem que estava com você, ele sai do seu nome. O termo de baixa fica aqui.' },
        ],
        palavras: ['termo-de-bem', 'tombamento', 'boletim'],
        guias: [
          { slug: 'bens-meus', titulo: 'Aceitar, devolver e avisar um problema', icone: 'user', versao: 2, soMostrar: true, passos: [
            { titulo: 'Os seus bens', alvo: '#pam', texto: 'O que espera você aceitar vem em cima, com a borda amarela. Embaixo, o que já está no seu nome.' },
            { titulo: 'Aceitar', texto: 'O Sigabio pede a sua senha: ela vale como assinatura. Depois disso você pode baixar o termo quando quiser.' },
            { titulo: 'Devolver ou avisar', texto: 'Em cada bem há **Quero devolver** e **Avisar um problema**. O gestor do patrimônio recebe na hora e responde por aqui.' },
            { titulo: 'Furto', texto: 'O bem fica no seu nome até a chefia aprovar a baixa. Para isso falta o boletim: use **Pôr o boletim** assim que tiver o número e o arquivo.' },
          ] },
        ],
      },
    },
  })
})()
