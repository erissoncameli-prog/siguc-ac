// Ajuda — Sistema: usuários, acessos, estrutura, configurações, saúde e Meus dados. Regras de texto em docs/ajuda/plano.md (§4).
// Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const aba = a => ({ abrir: `[data-aba="${a}"]`, janela: '#tab-' + a })
  const cfg = a => ({ abrir: `[data-aba="${a}"]`, janela: '#pane-' + a })
  const N_US = { abrir: '[onclick="abrirModal()"]', janela: '#f-nome', fechar: '#modal-usuario .modal-close' }
  const N_OC = { abrir: '[onclick="abrirModalOcupacao()"]', janela: '#ocup-cargo', fechar: '#modal-ocupacao .modal-close' }
  const N_LO = { abrir: '[onclick="abrirModalLotacao()"]', janela: '#lot-usuario', fechar: '#modal-lotacao .modal-close' }
  const N_CR = { abrir: '[onclick="abrirModalCredenciamento()"]', janela: '#cred-usuario', fechar: '#modal-credenciamento .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'usuarios': {
      titulo: 'Usuários', escopo: 'usuarios-mesa',
      resumo: 'Quem entra no Sigabio e com qual perfil.',
      partes: [
        { titulo: 'Números do alto', alvo: '#us-kpis', texto: 'Quantas contas existem e quantas estão ativas.' },
        { titulo: 'Lista', alvo: '#tbody', texto: 'Cada linha mostra o perfil, a UC e a última entrada.' },
        { titulo: 'Perfil não é setor', texto: 'O **perfil** diz o que a pessoa pode fazer. O **setor** onde ela trabalha fica em Estrutura Org., na aba **Lotações**.' },
        { titulo: 'Equipe de campo', texto: 'Brigadistas e monitores são cadastrados em Administrar, dentro de Brigadas e do Biomonitor.' },
      ],
      palavras: ['perfil', 'lotacao', 'uc'],
      guias: [
        { slug: 'usuario-novo', titulo: 'Criar um usuário', icone: 'user', versao: 1, requer: '[onclick="abrirModal()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModal()"]', acao: 'clique', texto: 'Busque antes pelo nome: a pessoa pode ter uma conta desativada.', faca: 'clique em **Novo usuário**.' },
          { titulo: 'Nome', alvo: '#f-nome', dentro: N_US, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
          { titulo: 'E-mail', alvo: '#f-email', dentro: N_US, acao: 'escrever', texto: 'É com ele que a pessoa entra. Confira letra por letra.', faca: 'escreva o e-mail.' },
          { titulo: 'Perfil', alvo: '#f-perfil', dentro: N_US, texto: 'Na dúvida, escolha o menor. **Super Admin** pode tudo: dê a pouquíssimas pessoas.' },
          { titulo: 'Lotação', alvo: '#f-lotacao', dentro: N_US, texto: 'O setor onde a pessoa trabalha. Algumas telas dependem disso.' },
          { titulo: 'Senha inicial', alvo: '#f-senha', dentro: N_US, texto: 'Ela vai trocar na primeira entrada. Entregue a senha só a ela.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar', dentro: N_US, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'usuario-saiu', titulo: 'Senha esquecida ou pessoa que saiu', icone: 'key', versao: 1, soMostrar: true, passos: [
          { titulo: 'Ache a pessoa', alvo: '#busca', texto: 'Busque pelo nome ou e-mail.' },
          { titulo: 'Esqueceu a senha?', alvo: '#tbody', texto: 'Na linha dela, **Redefinir senha** cria uma nova. Só o Super Admin vê este botão. Confirme antes quem está pedindo.' },
          { titulo: 'Saiu da SEMA?', texto: '**Desativar** tira o acesso e guarda tudo o que ela registrou. Se voltar, é só clicar em **Ativar**.' },
          { titulo: 'Quer ver quando entrou?', alvo: '[href="historico-acessos.html"]', texto: 'O **Histórico de acessos** mostra as entradas e as tentativas erradas.' },
        ] },
      ],
    },

    'historico-acessos': {
      titulo: 'Histórico de Acessos', escopo: 'usuarios-mesa',
      resumo: 'Quem entrou, quem saiu e quem errou a senha.',
      partes: [
        { titulo: 'Tipos', alvo: '#filter-chips', texto: '**Falhas** são tentativas com senha errada. Depois de 5 seguidas, a entrada é bloqueada por um tempo.' },
        { titulo: 'Período', alvo: '#fil-de', texto: 'Escolha as datas para ver um período.' },
      ],
      palavras: ['ip'],
      guias: [
        { slug: 'acessos-ver', titulo: 'Conferir um acesso estranho', icone: 'search', versao: 1, soMostrar: true, passos: [
          { titulo: 'Veja as falhas', alvo: '[data-tipo="falha_login"]', texto: 'Clique em **Falhas**. Muitas seguidas no mesmo e-mail merecem atenção.' },
          { titulo: 'Busque', alvo: '#fil-busca', texto: 'Escreva o e-mail para ver só aquela pessoa.' },
          { titulo: 'Confira com ela', texto: 'Na maioria das vezes é só senha esquecida. Se não foi ela, redefina a senha em **Usuários**.' },
        ] },
      ],
    },

    'estrutura-organizacional': {
      titulo: 'Estrutura Organizacional', escopo: 'estrutura-mesa',
      resumo: 'Os setores da SEMA, quem chefia cada um e onde cada servidor trabalha.',
      partes: [
        { titulo: 'As abas', alvo: '.tabs', texto: '**Unidades** são os setores. **Cargos** diz quem chefia. **Lotações** diz onde cada um trabalha.' },
        { titulo: 'Para que serve', texto: 'É por aqui que o Sigabio sabe a quem mandar cada aviso e quem vê o quê em algumas telas.' },
        { titulo: 'Delegações', alvo: '#tab-delegacoes', dentro: aba('delegacoes'), texto: 'Quando o chefe sai de férias ou viaja, registre aqui quem responde no lugar dele e até quando.' },
        { titulo: 'Sem lotação', alvo: '#tab-lotacoes', dentro: aba('lotacoes'), texto: 'O alto da aba **Lotações** avisa quem ainda não tem setor. Quem chefia já entra sozinho.' },
      ],
      palavras: ['lotacao', 'credenciamento', 'perfil'],
      guias: [
        { slug: 'setor-chefe', titulo: 'Registrar quem chefia um setor', icone: 'user', versao: 1, requer: '[onclick="abrirModalOcupacao()"]', passos: [
          { titulo: 'O que precisa existir', texto: 'O setor na aba **Unidades** e a pessoa em **Usuários**. O cargo de chefia é criado junto com o setor.' },
          { titulo: 'Abra o registro', alvo: '[onclick="abrirModalOcupacao()"]', dentro: aba('cargos'), acao: 'clique', texto: 'Está na aba **Cargos**.', faca: 'clique em **Registrar ocupação**.' },
          { titulo: 'Cargo', alvo: '#ocup-cargo', dentro: N_OC, acao: 'escrever', texto: 'O cargo que a pessoa vai ocupar.', faca: 'escolha o cargo.' },
          { titulo: 'Servidor', alvo: '#ocup-usuario', dentro: N_OC, acao: 'escrever', texto: 'A mesma pessoa pode ocupar mais de um cargo.', faca: 'escolha a pessoa.' },
          { titulo: 'Data e portaria', alvo: '#ocup-inicio', dentro: N_OC, texto: 'Use a data da nomeação e, embaixo, o número da portaria.' },
          { titulo: 'Agora é com você', alvo: '#ocup-btn-salvar', dentro: N_OC, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'setor-lotacao', titulo: 'Dizer onde um servidor trabalha', icone: 'pin', versao: 1, requer: '[onclick="abrirModalLotacao()"]', passos: [
          { titulo: 'Abra a lotação', alvo: '[onclick="abrirModalLotacao()"]', dentro: aba('lotacoes'), acao: 'clique', texto: 'Está na aba **Lotações**.', faca: 'clique em **Nova Lotação**.' },
          { titulo: 'Servidor', alvo: '#lot-usuario', dentro: N_LO, acao: 'escrever', texto: 'Se a pessoa não aparecer, crie antes em **Usuários**.', faca: 'escolha a pessoa.' },
          { titulo: 'Unidade', alvo: '#lot-unidade', dentro: N_LO, acao: 'escrever', texto: 'O setor onde ela trabalha de fato.', faca: 'escolha o setor.' },
          { titulo: 'Principal', alvo: 'label[for="lot-principal"]', dentro: N_LO, texto: 'Marque se este é o setor principal. Cada pessoa só tem um.' },
          { titulo: 'Agora é com você', alvo: '#lot-btn-salvar', dentro: N_LO, texto: 'Clique em **Salvar**. Se ela mudou de setor, encerre também a lotação antiga.', nota: NAO_SALVA },
        ] },
        { slug: 'setor-credenciar', titulo: 'Liberar uma tela para quem é de outro setor', icone: 'key', versao: 1, requer: '[onclick="abrirModalCredenciamento()"]', passos: [
          { titulo: 'Abra o credenciamento', alvo: '[onclick="abrirModalCredenciamento()"]', dentro: aba('credenciamentos'), acao: 'clique', texto: 'Use só para exceção, com prazo para acabar.', faca: 'clique em **Conceder credenciamento**.' },
          { titulo: 'Servidor', alvo: '#cred-usuario', dentro: N_CR, acao: 'escrever', texto: 'Quem vai receber o acesso.', faca: 'escolha a pessoa.' },
          { titulo: 'Módulo', alvo: '#cred-modulo', dentro: N_CR, texto: 'Libere só o que ela precisa.' },
          { titulo: 'Nível', alvo: '#cred-nivel', dentro: N_CR, texto: 'Se for só para consultar, escolha **Visualizar**.' },
          { titulo: 'Prazo', alvo: '#cred-prazo', dentro: N_CR, texto: 'O acesso termina sozinho no fim do prazo.' },
          { titulo: 'Justificativa', alvo: '#cred-justificativa', dentro: N_CR, texto: 'Pelo menos 20 letras. Fica guardada para consulta futura.' },
          { titulo: 'Agora é com você', alvo: '#cred-btn-salvar', dentro: N_CR, texto: 'Confira e clique em **Conceder**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'configuracoes': {
      titulo: 'Configurações', escopo: 'configuracoes-mesa',
      resumo: 'O que vale para o Sigabio inteiro: nome e logos nos relatórios, privacidade e avisos por e-mail.',
      partes: [
        { titulo: 'Identidade e Logos', alvo: '#pane-identidade', dentro: cfg('identidade'), texto: 'Aparecem no alto de todos os relatórios. Confira a prévia antes de salvar.' },
        { titulo: 'Tela inicial', alvo: '#tin-previa', dentro: cfg('tela-inicial'), texto: 'As fotos e os vídeos que passam na página de entrada, antes do login. A prévia mostra como fica.' },
        { titulo: 'Relatórios', alvo: '#pane-relatorios', dentro: cfg('relatorios'), texto: 'O rodapé e o número de protocolo. Não mude o sequencial sem necessidade: pode repetir número.' },
        { titulo: 'Privacidade', alvo: '#pane-privacidade', dentro: cfg('privacidade'), texto: 'Os documentos, os pedidos de quem quer saber sobre os próprios dados e o encarregado.' },
        { titulo: 'Qualidade da Água', alvo: '#pane-agua-legal', dentro: cfg('agua-legal'), texto: 'As normas que aparecem no painel da Água e quem recebe por e-mail o relatório diário dos rios.' },
        { titulo: 'Armazenamento', alvo: '#pane-armazenamento', dentro: cfg('armazenamento'), texto: 'Quanto espaço os arquivos e os dados ocupam.' },
      ],
      palavras: ['lgpd', 'encarregado', 'titular'],
      guias: [
        { slug: 'config-logo', titulo: 'Trocar uma logo dos relatórios', icone: 'image', versao: 1, soMostrar: true, passos: [
          { titulo: 'Prepare a imagem', texto: 'PNG, SVG ou JPG, com até 2 MB. De preferência com fundo transparente.' },
          { titulo: 'Abra Logos', alvo: '#pane-logos', dentro: cfg('logos'), texto: 'A do Governo fica à esquerda e a da Secretaria, à direita.' },
          { titulo: 'Atenção', texto: 'A logo vale assim que é enviada, sem botão de salvar. Os próximos relatórios já saem com ela.' },
        ] },
        { slug: 'config-tela-inicial', titulo: 'Trocar as fotos e os vídeos da tela inicial', icone: 'camera', versao: 1, soMostrar: true, passos: [
          { titulo: 'Anexe', alvo: '#tin-soltar', dentro: cfg('tela-inicial'), texto: 'Escolha fotos deitadas ou vídeos curtos. Cabem 15 ao todo.' },
          { titulo: 'Escreva a legenda e o crédito', alvo: '#tin-lista .tin-campos', dentro: cfg('tela-inicial'), texto: 'O crédito é o nome de quem fez a imagem. Ele aparece junto dela na página de entrada.' },
          { titulo: 'Ponha na ordem', alvo: '#tin-lista .tin-botoes', dentro: cfg('tela-inicial'), texto: 'Use as setas ou arraste pela alça, à esquerda. Os outros dois botões trocam o arquivo e removem.' },
          { titulo: 'Publique', alvo: '#tin-publicar', dentro: cfg('tela-inicial'), texto: 'Só muda para o público quando você clica em **Publicar na tela inicial**.' },
        ] },
        { slug: 'config-titular', titulo: 'Responder um pedido sobre dados pessoais', icone: 'shield', versao: 1, soMostrar: true, passos: [
          { titulo: 'Veja os pedidos', alvo: '#lgpd-solic-lista', dentro: cfg('privacidade'), texto: 'Aparecem primeiro os que esperam resposta. O prazo é de 15 dias.' },
          { titulo: 'Entenda o que foi pedido', texto: 'Pode ser ver, corrigir ou apagar dados. Fale com o encarregado se tiver dúvida.' },
          { titulo: 'Responda', texto: 'Clique em **Responder**. A pessoa lê exatamente o que você escrever.' },
        ] },
      ],
    },

    'saude-sistema': {
      titulo: 'Saúde do Sistema', escopo: 'saude-mesa',
      resumo: 'Mostra se o Sigabio e os serviços de fora estão funcionando agora.',
      partes: [
        { titulo: 'Status geral', alvo: '.saude-head', texto: 'O resumo de tudo. Atualiza sozinho a cada 30 segundos.' },
        { titulo: 'Serviços essenciais', alvo: '#saude-essenciais', texto: 'Sem eles o Sigabio para. Se algum ficar vermelho, avise o suporte.' },
        { titulo: 'Integrações externas', alvo: '#saude-externas', texto: 'Serviços de outros órgãos, como o SICAR. Se um parar, só a parte que depende dele fica sem dados.' },
        { titulo: 'Erros dos aplicativos', alvo: '#saude-erros-card', texto: 'O que deu errado no App Frota, nos celulares. Só quem administra o sistema vê.' },
      ],
      palavras: ['sicar', 'integracao'],
      guias: [
        { slug: 'saude-ver', titulo: 'Descobrir por que algo não carrega', icone: 'search', versao: 1, soMostrar: true, passos: [
          { titulo: 'Olhe o status geral', alvo: '.saude-head', texto: 'Se está tudo certo aqui, o problema pode ser a sua internet.' },
          { titulo: 'Veja quem parou', alvo: '#saude-externas', texto: 'Se for um serviço de fora, não há o que fazer no Sigabio: é preciso esperar ele voltar.' },
          { titulo: 'Avise o suporte', alvo: '#saude-essenciais', texto: 'Se for um serviço essencial, diga qual é e a que horas viu.' },
        ] },
      ],
    },

    'meus-dados': {
      titulo: 'Meus dados', escopo: 'geral-mesa',
      resumo: 'O que o Sigabio guarda sobre você e como pedir correção.',
      partes: [
        { titulo: 'Seu cadastro', alvo: '#lgpd-md-root', texto: 'Seus dados, os documentos que você já aceitou e os pedidos que fez.' },
        { titulo: 'Seus direitos', texto: 'A lei garante que você veja, corrija e peça explicação sobre os seus dados.' },
      ],
      palavras: ['lgpd', 'encarregado'],
      guias: [
        { slug: 'dados-pedir', titulo: 'Pedir uma correção', icone: 'edit', versao: 1, soMostrar: true, passos: [
          { titulo: 'Confira o que há', alvo: '#lgpd-md-root', texto: 'Veja se nome, CPF e telefone estão certos.' },
          { titulo: 'Escreva o pedido', texto: 'No fim da página, em **Nova solicitação**, escolha o tipo e explique o que precisa mudar.' },
          { titulo: 'Acompanhe', texto: 'A resposta chega em até 15 dias. Ela aparece nesta mesma página.' },
        ] },
      ],
    },
  } })
})()
