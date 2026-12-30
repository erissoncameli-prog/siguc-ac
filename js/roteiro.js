// Primeiros cadastros: o texto e a ordem dos passos. Prefixo rot. Só regras puras, sem banco (tests/roteiro.test.js).
// Quem decide o que falta, quem pode fazer e o que lembrar é o banco (roteiro_passos, migration 476): aqui nada é recalculado.
// Passo novo = linha em _rot_catalogo e _rot_conta (SQL), entrada em ROT_PASSOS e em ROT_FAZER (js/roteiro-tela.js).

const ROT_GRUPO = { super: 'Pessoas e setores', frota: 'Frota', patrimonio: 'Patrimônio', 'patrimonio-chefia': 'Patrimônio', ti: 'Chamados de TI' }
const rotQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

// nome(p): como aparece na lista; sem p.falta (passo feito ou que ainda espera outro), sem o número.
const ROT_PASSOS = {
  setor: { nome: p => p.falta ? `Setor de ${rotQtd(p.falta, 'pessoa', 'pessoas')}` : 'Setor de cada pessoa', pergunta: 'Em que setor trabalha cada pessoa?', porque: 'Sem o setor, a pessoa só vê o que é dela em Tarefas, e algumas telas não abrem.' },
  'chefia-transporte': { nome: () => 'Quem chefia o transporte', pergunta: 'Quem chefia o setor de transporte?', porque: 'É quem cadastra veículos e motoristas, aprova viagens e valida abastecimentos. Enquanto não houver ninguém, só o Super Admin faz isso.' },
  'chefia-ti': { nome: () => 'Quem chefia a TI', pergunta: 'Quem chefia a Tecnologia da Informação?', porque: 'É quem recebe e atende os chamados. Enquanto não houver ninguém, todos vão para o Super Admin.' },
  'gestor-patrimonio': { nome: () => 'Quem cuida do patrimônio', pergunta: 'Quem vai cuidar do patrimônio?', porque: 'Cadastra, entrega e recebe os bens. A autorização tem prazo, e o Sigabio avisa antes de acabar.' },
  chefias: { nome: p => p.falta ? `Chefia de ${rotQtd(p.falta, 'setor', 'setores')}` : 'Chefia dos outros setores', pergunta: 'Quem chefia os outros setores?', porque: 'Quem chefia recebe os avisos do setor e passa tarefas para a equipe.' },
  servidores: { nome: () => 'Servidores sem conta', pergunta: 'Quem trabalha na Secretaria e não usa o Sigabio?', porque: 'Aparecem no organograma com nome, função e setor. Não ganham acesso a nada. Dá para trazer todos de uma planilha.' },
  fonte: { nome: () => 'Fonte de recurso', pergunta: 'De onde sai o dinheiro do combustível?', porque: 'O contrato de combustível é ligado a uma fonte. Cadastre a primeira; as outras podem vir depois.' },
  contrato: { nome: () => 'Contrato de combustível', pergunta: 'Qual é o contrato de combustível?', porque: 'Sem contrato, o motorista registra o abastecimento, mas ninguém consegue validar.' },
  veiculo: { nome: () => 'Veículos', pergunta: 'Qual é o primeiro veículo?', porque: 'Com um veículo e um motorista já dá para aprovar viagem. Cadastre os outros em seguida.' },
  motorista: { nome: () => 'Motoristas', pergunta: 'Quem é o primeiro motorista?', porque: 'O acesso ao aplicativo pode ser criado junto. A senha provisória aparece uma vez só, para você entregar à pessoa.' },
  licenciamento: { nome: p => p.falta ? `Licenciamento de ${rotQtd(p.falta, 'veículo', 'veículos')}` : 'Licenciamento dos veículos', pergunta: 'Quando vence o licenciamento de cada veículo?', porque: 'Com a data, o Sigabio avisa antes de vencer.' },
  revisao: { nome: p => p.falta ? `Revisão de ${rotQtd(p.falta, 'veículo', 'veículos')}` : 'Revisão dos veículos', pergunta: 'De quanto em quanto tempo cada veículo vai à revisão?', porque: 'Com a revisão programada, o Sigabio avisa pela quilometragem ou pelo tempo. É na tela de Manutenção, uma revisão por veículo.' },
  compras: { nome: p => p.falta ? `${rotQtd(p.falta, 'compra', 'compras')} sem ficha` : 'Compras já pagas', pergunta: 'Onde estão os bens que os projetos já compraram?', porque: 'Estas compras já foram pagas e ainda não têm ficha. Comece por qualquer uma, com a nota fiscal na mão.' },
  donos: { nome: () => 'De quem são os bens dos projetos', pergunta: 'De quem são os bens de cada projeto?', porque: 'Está no contrato com o financiador. Vale para a baixa e para a prestação de contas.' },
  'vida-util': { nome: p => p.falta ? `Vida útil de ${rotQtd(p.falta, 'categoria', 'categorias')}` : 'Vida útil dos bens', pergunta: 'A contabilidade confirma a vida útil dos bens?', porque: 'Os números abaixo seguem a referência federal. Corrija o que for diferente e marque só o que a contabilidade confirmou.' },
  expediente: { nome: () => 'Horário de atendimento da TI', pergunta: 'A TI atende neste horário?', porque: 'O prazo de cada chamado só conta dentro dele, de segunda a sexta, fora dos feriados nacionais.' },
  computadores: { nome: () => 'Computadores e impressoras', pergunta: 'Quais equipamentos a TI atende?', porque: 'Com a lista, quem pede ajuda diz qual é o equipamento, e a TI vê o que já foi consertado. Dá para trazer de uma planilha.' },
}
const rotNome = p => (ROT_PASSOS[p.passo] || { nome: () => p.passo }).nome(p)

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

if (typeof module !== 'undefined') module.exports = { ROT_GRUPO, ROT_PASSOS, rotNome, rotGrupos, rotProximo, rotNota, rotFrase }
