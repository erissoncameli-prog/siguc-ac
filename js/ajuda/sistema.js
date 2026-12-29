// Ajuda — Sistema: usuários, acessos, estrutura, configurações, saúde e Meus dados. Regras de texto em docs/ajuda/plano.md (§4).
// Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { aba: naAba, ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const est = a => naAba('est', a)
  const cfg = a => ({ abrir: `[data-aba="${a}"]`, janela: '#pane-' + a })
  const N_US = nova('usr', '#us-nome_completo'), N_LO = nova('estp', '#lot-usuario_id'), N_CR = nova('estc', '#cred-usuario_id'), N_SU = nova('estd', '#sub-cargo_id')
  const SV_PL = { abrir: '[data-srv="planilha"]', janela: '#srv-arq', fechar: '.imt-janela .modal-close' }, SV_FO = { abrir: '[data-srv="fotos"]', janela: '#srv-fotos', fechar: '.imt-janela .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'usuarios': {
      titulo: 'Usuários', escopo: 'usuarios-mesa',
      resumo: 'Quem entra no Sigabio e com qual perfil.',
      partes: [
        { titulo: 'A lista', alvo: '#usr-grupos', texto: 'As contas ficam separadas pela situação: quem está com a entrada bloqueada, quem nunca entrou, quem usa e quem foi desativado.' },
        { titulo: 'A ficha', alvo: '#usr-ficha', dentro: ficha('usr'), texto: 'Mostra o perfil, a UC, a última entrada e a foto. Clique no retrato para trocar a foto ou **Ajustar posição**, quando o rosto ficar cortado.' },
        { titulo: 'Quem pode o quê', texto: 'Só o **Super Admin** vê o menu **Sistema** e mexe nas contas. Cada pessoa cuida da própria foto e da própria senha em **Meu perfil**.' },
        { titulo: 'Perfil não é setor', texto: 'O **perfil** diz o que a pessoa pode fazer. O **setor** onde ela trabalha fica em Estrutura Org., na aba **Pessoas**.' },
        { titulo: 'Equipe de campo', texto: 'Brigadistas e monitores são cadastrados em Administrar, dentro de Brigadas e do Biomonitor.' },
      ],
      palavras: ['perfil', 'lotacao', 'uc'],
      guias: [
        { slug: 'usuario-novo', titulo: 'Criar um usuário', icone: 'user', versao: 2, requer: '[data-cad-novo="usr"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="usr"]', acao: 'clique', texto: 'Busque antes pelo nome: a pessoa pode ter uma conta desativada.', faca: 'clique em **Novo usuário**.' },
          { titulo: 'Nome', alvo: '#us-nome_completo', dentro: N_US, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
          { titulo: 'E-mail', alvo: '#us-email', dentro: N_US, acao: 'escrever', texto: 'É com ele que a pessoa entra. Confira letra por letra.', faca: 'escreva o e-mail.' },
          { titulo: 'Perfil', alvo: '#us-perfil', dentro: N_US, texto: 'Na dúvida, escolha o menor. **Super Admin** pode tudo: dê a pouquíssimas pessoas.' },
          { titulo: 'Lotação', alvo: '#us-unidade_org_id', dentro: N_US, texto: 'O setor onde a pessoa trabalha. Algumas telas dependem disso.' },
          { titulo: 'Senha inicial', alvo: '#us-senha', dentro: N_US, texto: 'Ela vai trocar na primeira entrada. Entregue a senha só a ela.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_US, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'usuario-saiu', titulo: 'Senha esquecida ou pessoa que saiu', icone: 'key', versao: 2, soMostrar: true, passos: [
          { titulo: 'Ache a pessoa', alvo: '#usr-lista .imt-busca', texto: 'Busque pelo nome ou e-mail e clique nela.' },
          { titulo: 'Esqueceu a senha?', alvo: '#usr-ficha', dentro: ficha('usr'), texto: '**Redefinir senha** cria uma nova. Confirme antes quem está pedindo.' },
          { titulo: 'Saiu da SEMA?', texto: '**Desativar** tira o acesso e guarda tudo o que ela registrou. Se voltar, é só reativar.' },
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
        { titulo: 'As abas', alvo: '.imt-modos', texto: '**Setores** diz quem chefia cada um. **Pessoas** diz onde cada servidor trabalha. **Substituições** é para férias e viagens.' },
        { titulo: 'Para que serve', texto: 'É por aqui que o Sigabio sabe a quem mandar cada aviso e quem vê o quê em algumas telas.' },
        { titulo: 'Substituições', alvo: '#est-substituicoes', dentro: est('substituicoes'), texto: 'Quando quem chefia sai de férias ou viaja, registre aqui quem responde no lugar e até quando.' },
        { titulo: 'Servidores sem conta', alvo: '#est-servidores', dentro: est('servidores'), texto: 'Quem trabalha na SEMA e não entra no Sigabio. Serve só para o organograma: não dá acesso a nada.' },
        { titulo: 'Sem lotação', alvo: '#estp-grupos', dentro: est('pessoas'), texto: 'Quem ainda não tem setor aparece primeiro. Quem chefia já entra sozinho, e brigadista não precisa.' },
      ],
      palavras: ['lotacao', 'credenciamento', 'perfil'],
      guias: [
        { slug: 'setor-chefe', titulo: 'Registrar ou trocar quem chefia um setor', icone: 'user', versao: 2, soMostrar: true, requer: '[data-cad-novo="ests"]', passos: [
          { titulo: 'O que precisa existir', texto: 'O setor na aba **Setores** e a pessoa em **Usuários**. O cargo de chefia é criado junto com o setor.' },
          { titulo: 'Abra o setor', alvo: '#ests-grupos', dentro: est('setores'), texto: 'Os que estão **sem chefia** vêm primeiro. Clique no setor.' },
          { titulo: 'Está vago?', alvo: '#ests-ficha', dentro: ficha('ests'), texto: 'Clique em **Registrar quem chefia**. Escolha a pessoa, a data da nomeação e a portaria.' },
          { titulo: 'Mudou a pessoa?', texto: 'Na ficha, use **Trocar quem chefia**. O Sigabio encerra a anterior no dia de antes e guarda as duas no histórico.' },
        ] },
        { slug: 'setor-lotacao', titulo: 'Dizer onde um servidor trabalha', icone: 'pin', versao: 2, requer: '[data-cad-novo="estp"]', passos: [
          { titulo: 'Abra a lotação', alvo: '[data-cad-novo="estp"]', dentro: est('pessoas'), acao: 'clique', texto: 'Está na aba **Pessoas**.', faca: 'clique em **Nova lotação**.' },
          { titulo: 'Pessoa', alvo: '#lot-usuario_id', dentro: N_LO, acao: 'escrever', texto: 'Se não aparecer, crie antes em **Usuários**.', faca: 'escolha a pessoa.' },
          { titulo: 'Setor', alvo: '#lot-unidade_org_id', dentro: N_LO, acao: 'escrever', texto: 'O setor onde ela trabalha de fato.', faca: 'escolha o setor.' },
          { titulo: 'Principal', alvo: '#lot-principal', dentro: N_LO, texto: 'Marque se este é o setor principal. Cada pessoa só tem um.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_LO, texto: 'Clique em **Salvar**. Se ela mudou de setor, encerre também a lotação antiga na ficha dela.', nota: NAO_SALVA },
        ] },
        { slug: 'servidores-planilha', titulo: 'Cadastrar servidores por planilha', icone: 'upload', versao: 1, soMostrar: true, requer: '[data-srv="planilha"]', passos: [
          { titulo: 'Prepare a planilha', texto: 'Excel ou CSV, uma pessoa por linha, com os títulos **Nome** e **Setor**. **Função** e **Chefia** são opcionais. O resto não é lido.' },
          { titulo: 'Abra a janela', alvo: '[data-srv="planilha"]', dentro: est('servidores'), texto: 'Está na aba **Servidores sem conta**.' },
          { titulo: 'Escolha o arquivo', alvo: '.srv-arq', dentro: SV_PL, texto: 'Em **Baixar um modelo** há uma planilha pronta, com a lista das siglas.' },
          { titulo: 'Confira', texto: 'Aparece o que vai acontecer com cada pessoa. Se eu não reconhecer um setor, diga qual é.' },
          { titulo: 'Agora é com você', alvo: '.imt-janela [data-ok]', dentro: SV_PL, texto: 'Clique em **Gravar**. Enviar a mesma planilha de novo não duplica ninguém.', nota: NAO_SALVA },
        ] },
        { slug: 'servidores-fotos', titulo: 'Enviar várias fotos de uma vez', icone: 'camera', versao: 1, soMostrar: true, requer: '[data-srv="fotos"]', passos: [
          { titulo: 'Peça a autorização', texto: 'A foto é opcional. Só envie a de quem autorizou.' },
          { titulo: 'Dê nome aos arquivos', texto: 'Use o nome da pessoa, como **Maria Silva.jpg**. Assim cada foto vai sozinha para a pessoa certa.' },
          { titulo: 'Escolha as fotos', alvo: '.srv-arq', dentro: SV_FO, texto: 'Pode marcar todas juntas. As que eu não reconhecer ficam esperando você dizer de quem são. Se um rosto ficar cortado, use **Ajustar posição**.' },
          { titulo: 'Agora é com você', alvo: '.imt-janela [data-ok]', dentro: SV_FO, texto: 'Marque a autorização e clique em **Enviar**.', nota: 'O guia não envia por você.' },
        ] },
        { slug: 'setor-credenciar', titulo: 'Liberar uma tela para quem é de outro setor', icone: 'key', versao: 2, requer: '[data-cad-novo="estc"]', passos: [
          { titulo: 'Abra o credenciamento', alvo: '[data-cad-novo="estc"]', dentro: est('credenciamentos'), acao: 'clique', texto: 'Use só para exceção, com prazo para acabar.', faca: 'clique em **Conceder**.' },
          { titulo: 'Pessoa', alvo: '#cred-usuario_id', dentro: N_CR, acao: 'escrever', texto: 'Quem vai receber o acesso.', faca: 'escolha a pessoa.' },
          { titulo: 'Módulo', alvo: '#cred-modulo_id', dentro: N_CR, texto: 'Libere só o que ela precisa.' },
          { titulo: 'Nível', alvo: '#cred-nivel', dentro: N_CR, texto: 'Se for só para consultar, escolha **Visualizar**.' },
          { titulo: 'Prazo', alvo: '#cred-prazo', dentro: N_CR, texto: 'O acesso termina sozinho no fim do prazo.' },
          { titulo: 'Justificativa', alvo: '#cred-justificativa', dentro: N_CR, texto: 'Pelo menos 20 letras. Fica guardada para consulta futura.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_CR, texto: 'Confira e clique em **Conceder**.', nota: NAO_SALVA },
        ] },
        { slug: 'setor-substituir', titulo: 'Registrar quem responde nas férias da chefia', icone: 'swap', versao: 1, requer: '[data-cad-novo="estd"]', passos: [
          { titulo: 'Abra a substituição', alvo: '[data-cad-novo="estd"]', dentro: est('substituicoes'), acao: 'clique', texto: 'Está na aba **Substituições**.', faca: 'clique em **Nova substituição**.' },
          { titulo: 'Cargo', alvo: '#sub-cargo_id', dentro: N_SU, acao: 'escrever', texto: 'O cargo que vai ficar com outra pessoa por um tempo.', faca: 'escolha o cargo.' },
          { titulo: 'Quem responde', alvo: '#sub-delegado_id', dentro: N_SU, acao: 'escrever', texto: 'No período, esta pessoa recebe os avisos e pode o que a chefia pode.', faca: 'escolha a pessoa.' },
          { titulo: 'De quando a quando', alvo: '#sub-data_inicio', dentro: N_SU, texto: 'Informe o início e o fim. Depois do último dia, volta ao normal sozinho.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_SU, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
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
        { titulo: 'Satélites dos focos de calor', alvo: '#saude-satelites-card', texto: 'De onde vêm os focos do mapa, do Painel de Fogo e do Boletim do Tempo. **Parado** quer dizer mais de três dias sem dado novo: você também recebe um aviso no sino.' },
        { titulo: 'Erros dos aplicativos', alvo: '#saude-erros-card', texto: 'O que deu errado no App Frota, nos celulares. São guardados sem dizer quem é a pessoa.' },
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
