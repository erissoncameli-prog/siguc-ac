// Ajuda — Quadro de pessoal. Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { aba, ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const GENTE = aba('pes', 'pessoas'), CONTRATOS = aba('pes', 'contratos'), RELATO = aba('pes', 'relatorio'), FICHA = ficha('pesl'), F_CON = ficha('pec')
  const N_PE = nova('pesl', '#pes-nome'), N_CO = nova('pec', '#pec-empresa')
  const PL = { abrir: '[data-srv="planilha"]', janela: '#srv-arq', fechar: '.imt-janela .modal-close' }, TA = { abrir: '[data-srv="tabela"]', janela: '#pcg-ok', fechar: '.imt-janela .modal-close' }, FO = { abrir: '[data-srv="fotos"]', janela: '#srv-fotos', fechar: '.imt-janela .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({
    palavras: {
      'vinculo': { nome: 'Vínculo', texto: 'Como a pessoa está ligada à Secretaria: efetivo, empregado público, comissionado, terceirizado, cedido, estagiário e outros. Cada um pede informações diferentes.' },
      'posto': { nome: 'Posto', texto: 'Cada vaga que o contrato da empresa prevê, como **Servente de limpeza, 44 h**. O salário e o custo são do posto e valem para todos que estão nele.' },
      'simbolo': { nome: 'Símbolo e faixa', texto: 'O código que a lei dá a cada cargo em comissão, como **CDAS-2**, e a cada faixa do auxílio dos efetivos, como **ASE-3**. O valor é o da tabela da lei.' },
      'custo-posto': { nome: 'Salário e custo', texto: 'O **salário** é o que a pessoa recebe da empresa. O **custo** é o que a SEMA paga pelo posto: salário, encargos, material, tributos e lucro.' },
    },
    telas: {
      'quadro-pessoal': {
        titulo: 'Quadro de pessoal', escopo: 'pessoal-mesa',
        resumo: 'Todos que trabalham na Secretaria, com ou sem conta, e o vínculo de cada um.',
        partes: [
          { titulo: 'A lista', alvo: '#pesl-grupos', dentro: GENTE, texto: 'Quem tem conta já aparece sozinho. Vem primeiro o que falta: chefia sem portaria, pessoa sem setor, prazo vencido e vínculo por informar.' },
          { titulo: 'A ficha', alvo: '#pesl-ficha', dentro: FICHA, texto: 'Em cima, o que **todos veem** no organograma. Embaixo, o que é **fechado**: vínculo, portaria, gratificação, contrato, salário e CPF.' },
          { titulo: 'Quem vê o que é fechado', texto: 'Super Admin, secretário, adjunto e quem cuida do pessoal veem todos. Cada diretor vê a própria diretoria, e o de Administração vê todos. Cada ficha aberta fica registrada.' },
          { titulo: 'A própria ficha', texto: 'Cada pessoa vê a dela em **Meus dados**, sem poder mudar.' },
          { titulo: 'Contratos', alvo: '#pes-contratos', dentro: CONTRATOS, texto: 'As empresas terceirizadas, os postos de cada contrato, o salário, o custo e quem está em cada um.' },
          { titulo: 'Relatórios', alvo: '#pes-relatorio', dentro: RELATO, texto: 'Quantas pessoas por vínculo, por setor e por contrato, e o que **vence** nos próximos 120 dias. Dá para baixar em PDF ou Excel.' },
          { titulo: 'Os avisos', texto: 'Quem cuida do pessoal recebe no **sino** o contrato que termina em 120, 60 e 30 dias, e o prazo de cedido, temporário e estagiário em 60 e 30 dias. Corrigiu a data, o aviso some.' },
          { titulo: 'O que não muda aqui', texto: 'Nome, função, setor e foto de quem tem conta mudam em Usuários. Quem chefia se registra em Estrutura Org.; aqui entra a portaria.' },
        ],
        palavras: ['vinculo', 'simbolo', 'posto', 'custo-posto', 'lotacao'],
        guias: [
          { slug: 'pessoal-nova', titulo: 'Cadastrar quem não tem conta', icone: 'user', versao: 1, modulo: 'pessoal', nivel: 'editar', requer: '[data-cad-novo="pesl"]', passos: [
            { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="pesl"]', dentro: GENTE, acao: 'clique', texto: 'Serve para copa, limpeza e quem mais não usa o Sigabio. Não precisa criar conta.', faca: 'clique em **Nova pessoa**.' },
            { titulo: 'Nome', alvo: '#pes-nome', dentro: N_PE, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
            { titulo: 'Setor', alvo: '#pes-unidade_id', dentro: N_PE, acao: 'escrever', texto: 'Onde ela trabalha de fato. É onde aparece no organograma.', faca: 'escolha o setor.' },
            { titulo: 'CPF', alvo: '#pes-cpf', dentro: N_PE, texto: 'Pode ficar em branco. Depois de salvo, aparece só em parte, até para você.' },
            { titulo: 'Vínculo', alvo: '#pes-tipo', dentro: N_PE, texto: 'Ao escolher, aparecem só os campos daquele vínculo. Para terceirizado, escolha o posto do contrato.' },
            { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_PE, texto: 'Clique em **Salvar**. O que faltar fica cobrado na lista até você informar.', nota: NAO_SALVA },
          ] },
          { slug: 'pessoal-portaria', titulo: 'Informar a portaria de uma chefia', icone: 'file-text', versao: 2, soMostrar: true, modulo: 'pessoal', nivel: 'editar', requer: '[data-cad-novo="pesl"]', passos: [
            { titulo: 'Olhe o primeiro grupo', alvo: '#pesl-grupos', dentro: GENTE, texto: 'Quem chefia e está **sem portaria** vem no alto da lista. Clique na pessoa.' },
            { titulo: 'Use o botão amarelo', alvo: '#pesl-ficha', dentro: FICHA, texto: 'Clique em **Informar a portaria**. Escreva o número, a data e o Diário Oficial, e anexe o arquivo se tiver.' },
            { titulo: 'Tem gratificação?', texto: 'Na mesma ficha, use **Registrar gratificação**. Ela pode existir sem chefia. Na faixa da lei, o nome e o valor já vêm da tabela.' },
            { titulo: 'É efetivo e foi nomeado?', texto: 'O vínculo continua **Efetivo**. Use **Registrar cargo em comissão**, com o símbolo e o ato de nomeação.' },
          ] },
          { slug: 'pessoal-tabela', titulo: 'Conferir os valores da lei', icone: 'list', versao: 1, soMostrar: true, modulo: 'pessoal', nivel: 'editar', requer: '[data-srv="tabela"]', passos: [
            { titulo: 'Tenha a lei em mãos', texto: 'Os valores que valem a partir de 06/01/2027 já estão na tabela, conferidos com a Lei Complementar nº 528/2027. Em um reajuste, use o texto publicado no Diário Oficial.' },
            { titulo: 'Abra a tabela', alvo: '[data-srv="tabela"]', dentro: GENTE, texto: 'Está na aba **Pessoas**.' },
            { titulo: 'Corrija e complete', alvo: '.pcg-tab', dentro: TA, texto: 'Um valor por símbolo. Se faltar algum símbolo, acrescente embaixo.' },
            { titulo: 'Diga a lei e a data', alvo: '#pcg-fonte', dentro: TA, texto: 'Em um reajuste futuro, use a data nova: o valor de antes fica guardado.' },
            { titulo: 'Agora é com você', alvo: '#pcg-ok', dentro: TA, texto: 'Marque que conferiu e clique em **Gravar**. O aviso **a conferir** some das fichas.', nota: NAO_SALVA },
          ] },
          { slug: 'pessoal-contrato', titulo: 'Cadastrar um contrato de terceirização', icone: 'file-text', versao: 1, modulo: 'pessoal', nivel: 'editar', requer: '[data-cad-novo="pec"], [data-modo="contratos"]', passos: [
            { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="pec"]', dentro: CONTRATOS, acao: 'clique', texto: 'Está na aba **Contratos**.', faca: 'clique em **Novo contrato**.' },
            { titulo: 'Empresa', alvo: '#pec-empresa', dentro: N_CO, acao: 'escrever', texto: 'O nome como está no contrato.', faca: 'escreva o nome da empresa.' },
            { titulo: 'Número e vigência', alvo: '#pec-numero', dentro: N_CO, texto: 'Com o fim da vigência, a lista avisa quando o contrato terminar e ainda houver gente nele.' },
            { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_CO, texto: 'Clique em **Salvar**. Na ficha do contrato, cadastre cada **posto**, com o salário e o custo.', nota: NAO_SALVA },
          ] },
          { slug: 'pessoal-relatorio', titulo: 'Tirar um relatório', icone: 'bar-chart', versao: 1, soMostrar: true, modulo: 'pessoal', requer: '[data-modo="relatorio"]', passos: [
            { titulo: 'Escolha o setor', alvo: '#prl-f-setor', dentro: RELATO, texto: 'Vem com tudo que há **abaixo** dele. Na tabela **Por setor**, o nome também abre o setor.' },
            { titulo: 'Clique num vínculo', alvo: '#prl-corpo .re-cliques', dentro: RELATO, texto: 'A página passa a contar só aquele vínculo. Clique de novo para voltar.' },
            { titulo: 'Veja o que vence', alvo: '.prl-vence, #prl-corpo', dentro: RELATO, texto: 'O nome abre a ficha ou o contrato, para corrigir a data ou registrar a saída.' },
            { titulo: 'Baixe', alvo: '[data-prl="baixar"]', dentro: RELATO, texto: 'O **PDF** sai sem o nome de ninguém, para enviar. A **planilha** leva a relação das pessoas, sem CPF nem salário. Fica registrado quem baixou.' },
          ] },
          { slug: 'pessoal-empresa', titulo: 'Mudar a equipe de empresa', icone: 'swap', versao: 2, soMostrar: true, modulo: 'pessoal', nivel: 'editar', requer: '[data-cad-novo="pec"], [data-modo="contratos"]', passos: [
            { titulo: 'Cadastre o novo contrato', alvo: '[data-cad-novo="pec"]', dentro: CONTRATOS, texto: 'Na aba **Contratos**, com os postos. Sem eles, não há para onde passar a equipe.' },
            { titulo: 'Abra o contrato antigo', alvo: '#pec-ficha', dentro: F_CON, texto: 'Use **Trocou a empresa: passar a equipe**. Diga o primeiro dia e para que posto vai cada um.' },
            { titulo: 'O que acontece', texto: 'Cada pessoa ganha o vínculo novo. O antigo fica guardado na ficha, com as datas.' },
          ] },
          { slug: 'servidores-planilha', titulo: 'Trazer contratos e pessoas de uma planilha', icone: 'upload', versao: 3, soMostrar: true, modulo: 'pessoal', nivel: 'editar', requer: '[data-srv="planilha"]', passos: [
            { titulo: 'Prepare a planilha', texto: 'Excel ou CSV, uma pessoa por linha, com os títulos **Nome** e **Setor**. Também leio CPF, função, chefia, vínculo, cargo, matrícula, datas, empresa, contrato e posto.' },
            { titulo: 'Contratos', texto: 'A tabela de contratos pode estar no mesmo arquivo, com **Empresa**, **Contrato**, **Posto**, **Salário**, **Custo do posto** e **Quantidade**. Ela é gravada antes, e cada pessoa já entra no posto dela.' },
            { titulo: 'Abra a janela', alvo: '[data-srv="planilha"]', dentro: GENTE, texto: 'Está na aba **Pessoas**.' },
            { titulo: 'Escolha o arquivo', alvo: '.srv-arq', dentro: PL, texto: 'Em **Baixar um modelo** há uma planilha pronta, com as siglas dos setores e os vínculos aceitos.' },
            { titulo: 'Confira', texto: 'Aparece o que vai acontecer com cada contrato e cada pessoa. Se eu não reconhecer um setor ou um posto, diga qual é. Onde estiver escrito **Confira**, olhe o valor na planilha.' },
            { titulo: 'Agora é com você', alvo: '.imt-janela [data-ok]', dentro: PL, texto: 'Clique em **Gravar**. Enviar a mesma planilha de novo não duplica ninguém.', nota: NAO_SALVA },
          ] },
          { slug: 'servidores-fotos', titulo: 'Enviar várias fotos de uma vez', icone: 'camera', versao: 2, soMostrar: true, modulo: 'pessoal', nivel: 'editar', requer: '[data-srv="fotos"]', passos: [
            { titulo: 'Peça a autorização', texto: 'A foto é opcional. Só envie a de quem autorizou.' },
            { titulo: 'Dê nome aos arquivos', texto: 'Use o nome da pessoa, como **Maria Silva.jpg**. Assim cada foto vai sozinha para a pessoa certa.' },
            { titulo: 'Abra a janela', alvo: '[data-srv="fotos"]', dentro: GENTE, texto: 'Está na aba **Pessoas**.' },
            { titulo: 'Escolha as fotos', alvo: '.srv-arq', dentro: FO, texto: 'Pode marcar todas juntas. As que eu não reconhecer ficam esperando você dizer de quem são. Se um rosto ficar cortado, use **Ajustar posição**.' },
            { titulo: 'Agora é com você', alvo: '.imt-janela [data-ok]', dentro: FO, texto: 'Marque a autorização e clique em **Enviar**.', nota: 'O guia não envia por você.' },
          ] },
        ],
      },
    },
  })
})()
