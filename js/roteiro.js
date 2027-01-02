// Primeiros cadastros: o texto e a ordem dos passos. Prefixo rot. Só regras puras, sem banco (tests/roteiro.test.js).
// Quem decide o que falta, quem pode fazer e o que lembrar é o banco (roteiro_passos, migrations 476, 479, 480 e 486): aqui nada é recalculado.
// Passo novo = linha em _rot_catalogo e _rot_conta (SQL), entrada em ROT_PASSOS e em ROT_FAZER (js/roteiro-tela.js; DEUC, Brigadas, Biomonitor, Água, estações e Diagnóstico em js/roteiro-setores.js).

const ROT_GRUPO = { super: 'Pessoas e setores', frota: 'Frota', patrimonio: 'Patrimônio', 'patrimonio-chefia': 'Patrimônio', ti: 'Chamados de TI',
  brigadas: 'Brigadas', biomonitor: 'Biomonitor', bacias: 'Estações dos rios', agua: 'Qualidade da Água', unidades: 'Unidades de conservação', monitoramento: 'Pedidos ao IMAC', socio: 'Diagnóstico Socioeconômico', pesquisa: 'Pesquisas',
  pessoal: 'Quadro de pessoal', projetos: 'Projetos', contratos: 'Contratos', todos: 'Você' }
const rotQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

// nome(p): como aparece na lista; sem p.falta (passo feito ou que ainda espera outro), sem o número.
const ROT_PASSOS = {
  setor: { nome: p => p.falta ? `Setor de ${rotQtd(p.falta, 'pessoa', 'pessoas')}` : 'Setor de cada pessoa', pergunta: 'Em que setor trabalha cada pessoa?', porque: 'Sem o setor, a pessoa só vê o que é dela em Tarefas, e algumas telas não abrem.' },
  'chefia-transporte': { nome: () => 'Quem chefia o transporte', pergunta: 'Quem chefia o setor de transporte?', porque: 'É quem cadastra veículos e motoristas, aprova viagens e valida abastecimentos. Enquanto não houver ninguém, só o Super Admin faz isso.' },
  'chefia-ti': { nome: () => 'Quem chefia a TI', pergunta: 'Quem chefia a Tecnologia da Informação?', porque: 'É quem recebe e atende os chamados. Enquanto não houver ninguém, todos vão para o Super Admin.' },
  'gestor-patrimonio': { nome: () => 'Quem cuida do patrimônio', pergunta: 'Quem vai cuidar do patrimônio?', porque: 'Cadastra, entrega e recebe os bens. A autorização tem prazo, e o Sigabio avisa antes de acabar.' },
  'cuida-contratos': { nome: () => 'Quem cuida dos contratos', pergunta: 'Quem vai cuidar dos contratos?', porque: 'Cadastra, indica gestor e fiscal e recebe o aviso do que vence. Enquanto não houver ninguém, só o Super Admin faz isso.' },
  chefias: { nome: p => p.falta ? `Chefia de ${rotQtd(p.falta, 'setor', 'setores')}` : 'Chefia dos outros setores', pergunta: 'Quem chefia os outros setores?', porque: 'Quem chefia recebe os avisos do setor e passa tarefas para a equipe.' },
  servidores: { nome: () => 'Servidores sem conta', pergunta: 'Quem trabalha na Secretaria e não usa o Sigabio?', porque: 'Aparecem no organograma com nome, função e setor, e não ganham acesso a nada. O vínculo de cada um fica fechado. Dá para trazer todos de uma planilha.' },
  'responsavel-projeto': { nome: p => p.falta ? `Responsável por ${rotQtd(p.falta, 'projeto', 'projetos')}` : 'Responsável por cada projeto', pergunta: 'Quem responde por cada projeto?', porque: 'Recebe os avisos de prazo no sino e mantém a ficha em dia, com entregas, metas e documentos.' },
  'contratos-vigentes': { nome: () => 'Contratos que estão valendo', pergunta: 'Quais contratos estão valendo hoje?', porque: 'Com a vigência e o saldo, o Sigabio avisa antes de o contrato vencer ou de o saldo acabar.' },
  fonte: { nome: () => 'Fonte de recurso', pergunta: 'De onde sai o dinheiro do combustível?', porque: 'O contrato de combustível é ligado a uma fonte. Cadastre a primeira; as outras podem vir depois.' },
  contrato: { nome: () => 'Contrato de combustível', pergunta: 'Qual é o contrato de combustível?', porque: 'Sem contrato, o motorista registra o abastecimento, mas ninguém consegue validar. Ele fica na Frota, separado dos outros contratos da Secretaria.' },
  veiculo: { nome: () => 'Veículos', pergunta: 'Qual é o primeiro veículo?', porque: 'Com um veículo e um motorista já dá para aprovar viagem. Cadastre os outros em seguida.' },
  motorista: { nome: () => 'Motoristas', pergunta: 'Quem é o primeiro motorista?', porque: 'O acesso ao aplicativo pode ser criado junto. A senha provisória aparece uma vez só, para você entregar à pessoa.' },
  licenciamento: { nome: p => p.falta ? `Licenciamento de ${rotQtd(p.falta, 'veículo', 'veículos')}` : 'Licenciamento dos veículos', pergunta: 'Quando vence o licenciamento de cada veículo?', porque: 'Com a data, o Sigabio avisa antes de vencer.' },
  revisao: { nome: p => p.falta ? `Revisão de ${rotQtd(p.falta, 'veículo', 'veículos')}` : 'Revisão dos veículos', pergunta: 'De quanto em quanto tempo cada veículo vai à revisão?', porque: 'Com a revisão programada, o Sigabio avisa pela quilometragem ou pelo tempo. É na tela de Manutenção, uma revisão por veículo.' },
  compras: { nome: p => p.falta ? `${rotQtd(p.falta, 'compra', 'compras')} sem ficha` : 'Compras já pagas', pergunta: 'Onde estão os bens que os projetos já compraram?', porque: 'Estas compras já foram pagas e ainda não têm ficha. Comece por qualquer uma, com a nota fiscal na mão.' },
  donos: { nome: () => 'De quem são os bens dos projetos', pergunta: 'De quem são os bens de cada projeto?', porque: 'Está no contrato com o financiador. Vale para a baixa e para a prestação de contas.' },
  'vida-util': { nome: p => p.falta ? `Vida útil de ${rotQtd(p.falta, 'categoria', 'categorias')}` : 'Vida útil dos bens', pergunta: 'A contabilidade confirma a vida útil dos bens?', porque: 'Os números abaixo seguem a referência federal. Corrija o que for diferente e marque só o que a contabilidade confirmou.' },
  expediente: { nome: () => 'Horário de atendimento da TI', pergunta: 'A TI atende neste horário?', porque: 'O prazo de cada chamado só conta dentro dele, de segunda a sexta, fora dos feriados nacionais.' },
  computadores: { nome: () => 'Computadores e impressoras', pergunta: 'Quais equipamentos a TI atende?', porque: 'Com a lista, quem pede ajuda diz qual é o equipamento, e a TI vê o que já foi consertado. Dá para trazer de uma planilha.' },
  temporada: { nome: p => p.falta ? `Temporada de ${rotQtd(p.falta, 'brigada', 'brigadas')}` : 'Temporada das brigadas', pergunta: 'Quando é a próxima temporada de cada brigada?', porque: 'As datas abaixo são as da última temporada, um ano depois. Mude só o que for diferente.' },
  'contratos-brigada': { nome: p => p.falta ? `Contrato de ${rotQtd(p.falta, 'brigadista', 'brigadistas')}` : 'Contrato dos brigadistas', pergunta: 'Quem continua na brigada?', porque: 'O contrato destas pessoas já terminou, mas elas ainda contam como ativas. Os próximos passos perguntam só de quem continua.' },
  'chefe-brigada': { nome: p => p.falta ? `Chefe de ${rotQtd(p.falta, 'brigada', 'brigadas')}` : 'Chefe de cada brigada', pergunta: 'Quem chefia cada brigada?', porque: 'No aplicativo, quem chefia vê os registros de toda a brigada.' },
  'equipe-brigada': { nome: p => p.falta ? `Equipe de ${rotQtd(p.falta, 'brigadista', 'brigadistas')}` : 'Equipe de cada brigadista', pergunta: 'Qual é a equipe de cada brigadista?', porque: 'A equipe já vem preenchida nos registros do aplicativo, e os relatórios comparam uma com a outra.' },
  'contato-emergencia': { nome: p => p.falta ? `Contato de emergência de ${rotQtd(p.falta, 'brigadista', 'brigadistas')}` : 'Contato de emergência', pergunta: 'Quem avisar se acontecer algo em campo?', porque: 'O nome e o telefone de alguém da família. O tipo sanguíneo ajuda no socorro; se não souber, deixe em branco.' },
  'acesso-brigada': { nome: p => p.falta ? `Acesso de ${rotQtd(p.falta, 'brigadista', 'brigadistas')}` : 'Acesso ao aplicativo das Brigadas', pergunta: 'Criar o acesso ao aplicativo das Brigadas?', porque: 'Sem ele, a pessoa não registra nada em campo. A senha provisória aparece uma vez só, para você entregar.' },
  'contratos-monitor': { nome: p => p.falta ? `Contrato de ${rotQtd(p.falta, 'monitor', 'monitores')}` : 'Contrato dos monitores', pergunta: 'Quem continua como monitor?', porque: 'O contrato destas pessoas já terminou, mas elas ainda contam como ativas.' },
  'acesso-monitor': { nome: p => p.falta ? `Acesso de ${rotQtd(p.falta, 'monitor', 'monitores')}` : 'Acesso ao aplicativo do Biomonitor', pergunta: 'Qual é o e-mail de cada monitor?', porque: 'É com ele que a pessoa entra no aplicativo. A senha provisória aparece uma vez só, para você entregar.' },
  cotas: { nome: p => p.falta ? `Cota de cheia de ${rotQtd(p.falta, 'estação', 'estações')}` : 'Cotas de cheia', pergunta: 'Em que nível cada rio vira risco de cheia?', porque: 'O Sigabio avisa quando o rio passa da cota. Use o valor oficial, em centímetros. Uma das três já serve; sem o valor oficial, deixe em branco.' },
  'lugar-estacao': { nome: p => p.falta ? `Lugar de ${rotQtd(p.falta, 'estação', 'estações')}` : 'Lugar das estações', pergunta: 'Onde fica cada estação?', porque: 'É o que põe a estação no mapa. A latitude e a longitude estão no cadastro da ANA.' },
  'relatorio-rios': { nome: () => 'Quem recebe o relatório dos rios', pergunta: 'Quem recebe o relatório diário dos rios?', porque: 'Sai toda manhã por e-mail, com o nível e a chuva de cada rio. O aviso de cheia no sino não depende desta lista.' },
  'lugar-ponto': { nome: p => p.falta ? `Lugar de ${rotQtd(p.falta, 'ponto de coleta', 'pontos de coleta')}` : 'Lugar dos pontos de coleta', pergunta: 'Alguém já conferiu estes pontos em campo?', porque: 'A posição deles veio de planilha. Abra cada um, veja no mapa se está na margem certa e confirme. A tela pede a sua senha.' },
  'campanha-agua': { nome: () => 'Datas da próxima campanha', pergunta: 'Quando é a próxima campanha de coleta?', porque: 'Com as datas, a tela Campanha mostra quanto falta e o que está atrasado. Entram todos os pontos em uso.' },
  'situacao-uc': { nome: () => 'Situação das unidades estaduais', pergunta: 'Qual é a situação de cada unidade estadual?', porque: 'Todas estão como “Criada”, que é como vieram na carga. Mude as que já avançaram e deixe as outras. Ao salvar, o passo termina.' },
  'contato-uc': { nome: p => p.falta ? `Telefone de ${rotQtd(p.falta, 'unidade', 'unidades')}` : 'Telefone das unidades', pergunta: 'Como falar com cada unidade estadual?', porque: 'Só telefone e e-mail de trabalho: qualquer pessoa pode ver. Um dos dois já serve.' },
  'plano-manejo': { nome: p => p.falta ? `Ano de ${rotQtd(p.falta, 'plano de manejo', 'planos de manejo')}` : 'Ano dos planos de manejo', pergunta: 'De que ano é cada plano de manejo?', porque: 'O ano em que foi aprovado. Aparece em Unidades.' },
  'modelos-imac': { nome: p => p.falta ? `${rotQtd(p.falta, 'modelo', 'modelos')} de pedido ao IMAC` : 'Modelos de pedido ao IMAC', pergunta: 'O Jurídico já revisou os textos dos pedidos ao IMAC?', porque: 'Enquanto o texto é minuta, o pedido sai com uma faixa dizendo isso. Peça a revisão, corrija os trechos marcados e registre o parecer.' },
  'prazos-pesquisa': { nome: p => p.falta ? rotQtd(p.falta, 'prazo de pesquisa a conferir', 'prazos de pesquisa a conferir') : 'Prazos da norma de pesquisa', pergunta: 'Os prazos da pesquisa estão como na norma?', porque: 'São eles que o Sigabio cobra do pesquisador e da equipe. Compare com a IN SEMAPI nº 1/2021, no Diário Oficial nº 13.117.' },
  questionario: { nome: () => 'Questionário publicado', pergunta: 'Quais são as perguntas do levantamento?', porque: 'Escreva as perguntas e publique. Depois de publicado, o texto não muda: uma correção vira outra versão.' },
  'campanha-socio': { nome: () => 'Campanha com período e lugar', pergunta: 'Quando e onde o questionário vai ser aplicado?', porque: 'O aplicativo só aceita fichas dentro do período e do lugar da campanha.' },
  aplicadores: { nome: () => 'Quem vai aplicar', pergunta: 'Quem vai a campo aplicar o questionário?', porque: 'Só quem está na equipe da campanha recebe o questionário no aplicativo.' },
  perfil: { nome: () => 'Sua foto e seu telefone', pergunta: 'Quer pôr sua foto e seu telefone?', porque: 'Ajudam os colegas a achar você no organograma e nas tarefas. É opcional.' },
}
// O que vence de novo abre pela mesma pergunta, mesmo depois de feita: primeiros-cadastros.html?rever=<passo> (aviso do sino e telas dos módulos)
const ROT_REVER = {
  temporada: 'As datas abaixo são as da última temporada, um ano depois. Mude só o que for diferente.',
  'contratos-brigada': 'Aparece quem tem contrato que já terminou ou termina em 30 dias.',
  'contratos-monitor': 'Aparece quem tem contrato que já terminou ou termina em 30 dias.',
  'relatorio-rios': 'Sai toda manhã por e-mail, com o nível e a chuva de cada rio. Lista vazia: ninguém recebe.',
  'prazos-pesquisa': 'São os prazos que o Sigabio cobra. Mude só se a norma mudar.',
}
const rotNome = p => (ROT_PASSOS[p.passo] || { nome: () => p.passo }).nome(p)

// Datas das brigadas, em AAAA-MM-DD. O prazo de 30 dias é o mesmo de _rot_conta (migration 479).
const rotMais = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const rotAcaba = (fim, hoje) => !fim || fim <= rotMais(hoje, 30)
const _rotAnos = (d, n) => `${+d.slice(0, 4) + n}${d.slice(4, 10)}`.replace(/-02-29$/, '-02-28')
// As datas da última temporada, tantos anos depois quantos faltarem para ela não ter acabado
function rotTemporada(inicio, fim, hoje) {
  if (!fim) return { inicio: '', fim: '' }
  let n = 1
  while (rotAcaba(_rotAnos(fim, n), hoje)) n++
  return { inicio: inicio ? _rotAnos(inicio, n) : '', fim: _rotAnos(fim, n) }
}

// Os grupos da lista: o que trava primeiro, o que pode esperar e o que está com outra pessoa (só o Super Admin tem este).
function rotGrupos(passos) {
  const l = passos.filter(p => !p.feito)
  return [['Para começar', l.filter(p => p.meu && p.trava)], ['Pode esperar', l.filter(p => p.meu && !p.trava)], ['Com quem cuida do setor', l.filter(p => !p.meu)]].filter(([, x]) => x.length)
}
// O próximo: primeiro o que o banco manda lembrar; depois o que a pessoa adiou. Nunca o que espera outro passo nem o que é de outra pessoa.
const rotProximo = passos => (passos.find(p => p.lembrar && p.trava) || passos.find(p => p.lembrar) || passos.find(p => !p.feito && !p.espera && p.meu) || null)
// Ao lado do nome, na lista
const rotNota = (p, dia) => p.espera ? `depois de ${rotNome({ passo: p.espera }).toLowerCase()}` : !p.meu ? (p.gente.length === 1 ? `com ${p.gente[0].nome}` : `com ${p.gente.length} pessoas`) : p.adiado ? `para depois, até ${dia(p.adiado)}` : ''
// O que o aviso da Visão Geral diz
function rotFrase(r) {
  if (!r || !r.n || !r.proximo) return null
  return { titulo: r.n === 1 ? 'Falta 1 cadastro seu' : `Faltam ${r.n} cadastros seus`, texto: `${r.feitos ? `${r.feitos} de ${r.total} já ${r.feitos === 1 ? 'feito' : 'feitos'}. ` : ''}O próximo: ${rotNome(r.proximo).replace(/^./, c => c.toLowerCase())}.`, botao: r.feitos ? 'Continuar' : 'Começar' }
}

if (typeof module !== 'undefined') module.exports = { ROT_GRUPO, ROT_PASSOS, ROT_REVER, rotNome, rotGrupos, rotProximo, rotNota, rotFrase, rotAcaba, rotTemporada }
