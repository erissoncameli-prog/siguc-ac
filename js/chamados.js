// Chamados de TI — rótulos, grupos, prazos e frases (puros, sem tela nem banco). Prefixo chm. Migrations 466, 469 e 474.
// Usado pela mesa e pela página que o QR Code abre sem conta (js/chamado-qr.js).
// De quem é a vez, quem vê, a prioridade, o prazo e o que cada um pode vêm prontos do banco (_ch_vez, _ch_papel, _ch_prazos,
// chamado_detalhe.pode): aqui só se escreve.

const CHM_VEZ = {
  aprovar: { rotulo: 'Para você aprovar', curto: 'Aprovar', urgente: true },
  chegou: { rotulo: 'Chegaram agora', curto: 'Chegaram', dica: 'Ninguém assumiu ainda', urgente: true },
  sua: { rotulo: 'Sua vez', curto: 'Sua vez' },
  colega: { rotulo: 'Com colegas da TI', curto: 'Colegas' },
  parado: { rotulo: 'Parados', curto: 'Parados', dica: 'O prazo não está contando' },
  confirmar: { rotulo: 'Esperando quem pediu confirmar', curto: 'Confirmar' },
  ti: { rotulo: 'Com a TI', curto: 'Com a TI' },
  aprovacao: { rotulo: 'Esperando a chefia', curto: 'Chefia' },
  setor: { rotulo: 'Pedidos do seu setor', curto: 'Do setor' },
  encerrada: { rotulo: 'Encerrados', curto: 'Encerrados', dica: 'Dos últimos seis meses' },
}
const CHM_SITUACAO = {
  aprovacao: { rotulo: 'Esperando a chefia', nivel: 'alerta' }, recebido: { rotulo: 'Recebido', nivel: 'info' }, analise: { rotulo: 'Em análise', nivel: 'info' },
  atendimento: { rotulo: 'Em atendimento', nivel: 'info' }, resolvido: { rotulo: 'Resolvido', nivel: 'feito' }, encerrado: { rotulo: 'Encerrado', nivel: 'neutro' }, cancelado: { rotulo: 'Cancelado', nivel: 'neutro' },
}
const CHM_PARADO = {
  pessoa: { rotulo: 'Esperando quem pediu', escolha: 'A resposta de quem pediu', campo: 'O que você precisa saber', sua: 'A TI espera a sua resposta' },
  peca: { rotulo: 'Esperando peça ou compra', escolha: 'Uma peça ou uma compra', campo: 'O que está faltando' },
  assistencia: { rotulo: 'Na assistência técnica', escolha: 'A assistência técnica', campo: 'Para onde foi e o que vão fazer' },
}
const CHM_PRIORIDADE = {
  critica: { rotulo: 'Crítica', nivel: 'erro', ordem: 0 }, alta: { rotulo: 'Alta', nivel: 'alerta', ordem: 1 }, normal: { rotulo: 'Normal', nivel: 'neutro', ordem: 2 }, baixa: { rotulo: 'Baixa', nivel: 'neutro', ordem: 3 },
}
const CHM_IMPEDE = ['Não', 'Em parte', 'Sim'], CHM_AFETA = ['Só eu', 'Meu setor', 'O prédio todo']
const CHM_NOTA = ['', 'Péssimo', 'Ruim', 'Regular', 'Bom', 'Ótimo']
const CHM_ICONE = { computador: 'monitor', impressora: 'printer', rede: 'wifi', acesso: 'key', programa: 'app', novo: 'plus', outro: 'help' }
const CHM_PRAZO = { venceu: { rotulo: 'Prazo vencido', urgente: true }, hoje: { rotulo: 'Vence hoje' }, depois: { rotulo: 'Vence depois' }, sem: { rotulo: 'Sem prazo contando' } }
const CHM_FALA = { pergunta: 'Perguntou', parou: 'Avisou que parou', solucao: 'O que foi feito', confirmacao: 'Confirmou', reabertura: 'Reabriu', cancelamento: 'Cancelou', aprovacao: 'Aprovou o pedido', recusa: 'Não aprovou o pedido' }

// Ações que abrem um formulário com texto. O banco confere de novo quem pode e o que é obrigatório.
const CHM_ACAO = {
  resolver: { titulo: 'O que foi feito', campo: 'Escreva em palavras simples: quem pediu vai ler e confirmar', ok: 'Avisar que está resolvido', certo: 'Resolvido. Quem pediu foi avisado para confirmar.', arquivos: true },
  retomar: { titulo: 'Retomar o chamado', campo: 'O que mudou', opcional: true, ok: 'Retomar', certo: 'Retomado. O prazo voltou a contar.' },
  reabrir: { titulo: 'O que ainda falta?', campo: 'Conte o que continua acontecendo', ok: 'Reabrir', certo: 'Reaberto. A TI foi avisada.', arquivos: true },
  cancelar: { titulo: 'Cancelar o chamado', campo: 'Por que está cancelando', ok: 'Cancelar o chamado', certo: 'Chamado cancelado.', perigo: true },
  aprovar: { titulo: 'Aprovar o pedido', campo: 'Recado para a TI', opcional: true, ok: 'Aprovar', certo: 'Aprovado. Agora está com a TI.' },
  recusar: { titulo: 'Não aprovar o pedido', campo: 'Por que não', ok: 'Não aprovar', certo: 'Quem pediu foi avisado.', perigo: true },
}

const chmEncerrado = d => d.vez === 'encerrada'
const chmMaiuscula = s => s ? s[0].toUpperCase() + s.slice(1) : s
const chmNome = (p, eu) => !p ? 'conta apagada' : p.id === eu ? 'você' : p.nome
const chmPrimeiro = (p, eu) => !p ? 'a TI' : p.id === eu ? 'você' : p.nome.split(' ')[0]
function chmE(l) { return l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] || '' }

// ── Datas, na hora do computador ──
const _chmDois = n => String(n).padStart(2, '0')
const chmDia = d => `${d.getFullYear()}-${_chmDois(d.getMonth() + 1)}-${_chmDois(d.getDate())}`
const _chmHora = d => d.getMinutes() ? `${d.getHours()}h${_chmDois(d.getMinutes())}` : `${d.getHours()}h`
// "hoje às 14h30", "amanhã às 9h", "30/12 às 9h"
function chmQuando(iso, agora = new Date()) {
  const d = new Date(iso), n = Math.round((Date.parse(chmDia(d)) - Date.parse(chmDia(agora))) / 864e5)
  const dia = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : `${_chmDois(d.getDate())}/${_chmDois(d.getMonth() + 1)}${d.getFullYear() === agora.getFullYear() ? '' : '/' + d.getFullYear()}`
  return `${dia} às ${_chmHora(d)}`
}
// "2 h", "1 h 30 min", "3 dias úteis": o prazo da prioridade, como está na regra
function chmPrazoRegra(min, dias) { return dias ? `${dias} ${dias === 1 ? 'dia útil' : 'dias úteis'}` : chmMinutos(min) }
function chmMinutos(m) { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min` }
// O relógio que vale agora: responder, enquanto ninguém assumiu; depois, resolver. Parado, resolvido ou encerrado não têm.
function chmRelogio(d) {
  if (d.situacao === 'recebido') return d.prazo_resposta && { tipo: 'responder', ate: d.prazo_resposta }
  return ['analise', 'atendimento'].includes(d.situacao) && !d.parado && d.prazo_solucao ? { tipo: 'resolver', ate: d.prazo_solucao } : null
}
function chmFaixa(d, agora = new Date()) {
  const r = chmRelogio(d)
  return !r ? 'sem' : new Date(r.ate) < agora ? 'venceu' : chmDia(new Date(r.ate)) === chmDia(agora) ? 'hoje' : 'depois'
}
function chmPrazoTexto(d, agora = new Date()) {
  const r = chmRelogio(d)
  if (r) return new Date(r.ate) < agora ? `${r.tipo} venceu ${chmQuando(r.ate, agora)}` : `${r.tipo} até ${chmQuando(r.ate, agora)}`
  if (d.parado) return `parado desde ${chmQuando(d.parado_em, agora)}`
  if (d.situacao === 'resolvido') return `resolvido ${chmQuando(d.resolvido_em, agora)}`
  if (chmEncerrado(d)) return `${d.situacao} ${chmQuando(d.encerrado_em, agora)}`
  return `pedido ${chmQuando(d.criado_em, agora)}`
}
function chmSit(d) { return d.parado ? { rotulo: d.vez === 'sua' && d.parado === 'pessoa' ? CHM_PARADO.pessoa.sua : CHM_PARADO[d.parado].rotulo, nivel: 'alerta' } : d.situacao === 'resolvido' && d.vez === 'sua' ? { rotulo: 'Confirme se resolveu', nivel: 'alerta' } : CHM_SITUACAO[d.situacao] }

// ── Lista ──
const _chmUltimo = '9999'
function chmDef(categorias = [], agora = () => new Date()) {
  const cat = Object.fromEntries(categorias.map(c => [c.codigo, { rotulo: c.nome }]))
  return {
    campos: {
      vez: { titulo: 'De quem é a vez', opcoes: CHM_VEZ, valor: d => d.vez },
      prazo: { titulo: 'Prazo', opcoes: CHM_PRAZO, valor: d => chmEncerrado(d) ? '' : chmFaixa(d, agora()) },
      prioridade: { titulo: 'Prioridade', opcoes: CHM_PRIORIDADE, valor: d => d.prioridade },
      categoria: { titulo: 'Assunto', opcoes: cat, valor: d => d.categoria },
      setor: { titulo: 'Setor', todos: 'Todos os setores', valor: d => d.setor, nome: d => d.setor, sem: 'Sem setor' },
      atendente: { titulo: 'Quem atende', todos: 'Qualquer pessoa', valor: d => d.atendente && d.atendente.id, nome: d => d.atendente.nome, sem: 'Ninguém assumiu' },
    },
    marcas: { espera: { rotulo: 'Escreveram e esperam resposta', vale: d => !!d.espera_resposta } },
    texto: d => [d.codigo, d.titulo, (cat[d.categoria] || {}).rotulo, d.solicitante && d.solicitante.nome, d.atendente && d.atendente.nome, d.setor, ...d.equipamentos.flatMap(e => [e.descricao, e.tombamento, e.codigo])].filter(Boolean).join(' '),
    antiga: chmEncerrado,
    // abertos: o prazo que vence antes; empate, a prioridade. Encerrados: o mais novo primeiro
    ordenar: l => [...l].sort((a, b) => chmEncerrado(a) && chmEncerrado(b) ? String(b.encerrado_em).localeCompare(String(a.encerrado_em))
      : ((chmRelogio(a) || {}).ate || _chmUltimo).localeCompare((chmRelogio(b) || {}).ate || _chmUltimo) || CHM_PRIORIDADE[a.prioridade].ordem - CHM_PRIORIDADE[b.prioridade].ordem || String(a.criado_em).localeCompare(String(b.criado_em))),
  }
}
// O que espera pela pessoa: a frase do alto da tela
function chmResumo(lista, agora = new Date()) {
  const n = v => lista.filter(d => d.vez === v).length
  return { sua: n('sua'), chegou: n('chegou'), aprovar: n('aprovar'), venceu: lista.filter(d => ['chegou', 'sua'].includes(d.vez) && chmFaixa(d, agora) === 'venceu').length }
}
const _chmQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
function chmFrase(lista, ti, agora = new Date()) {
  const r = chmResumo(lista, agora), l = [r.aprovar && `${_chmQtd(r.aprovar, 'pedido', 'pedidos')} para você aprovar`, r.chegou && `${_chmQtd(r.chegou, 'chamado', 'chamados')} sem ninguém atendendo`, r.sua && `${_chmQtd(r.sua, 'chamado', 'chamados')} na sua vez`].filter(Boolean)
  return l.length ? `${chmMaiuscula(chmE(l))}${r.venceu ? `. ${_chmQtd(r.venceu, 'passou', 'passaram')} do prazo` : ''}.` : ti ? 'Nada esperando por você agora.' : lista.some(d => d.vez === 'ti') ? 'A TI está cuidando dos seus pedidos.' : ''
}

// ── Ficha ──
// As fases, com a hora em que cada uma começou. estado: feito | agora | falta
function chmFases(d) {
  if (d.situacao === 'cancelado') return []
  const f = [...(d.categoria === 'novo' && d.inicio_em !== d.criado_em ? [['aprovacao', 'Chefia', d.criado_em]] : []), ['recebido', 'Recebido', d.inicio_em], ['analise', 'Em análise', d.respondido_em], ['atendimento', 'Em atendimento', d.comecou_em], ['resolvido', 'Resolvido', d.resolvido_em], ['encerrado', 'Encerrado', d.encerrado_em]]
  const i = f.findIndex(x => x[0] === d.situacao)
  return f.map(([id, rotulo, em], k) => ({ id, rotulo, em: k <= i ? em : null, estado: k < i || d.situacao === 'encerrado' ? 'feito' : k === i ? 'agora' : 'falta' }))
}
function chmPorque(d) { return `${['Não impede o trabalho', 'Impede o trabalho em parte', 'Impede o trabalho'][d.impede]} e afeta ${['uma pessoa', 'o setor', 'o prédio todo'][d.afeta]}` }

// ── A vida do equipamento (474): garantia, conserto, dados e entrega ──
const CHM_CONDICAO = { novo: 'Novo', bom: 'Bom', regular: 'Regular', ruim: 'Ruim', inservivel: 'Sem uso possível' }
const CHM_DADOS = { apagado: 'Apaguei os dados', disco: 'Retirei ou destruí o disco', sem_dados: 'Não há dados gravados nele' }
const CHM_DADOS_FEITO = { apagado: 'Os dados foram apagados', disco: 'O disco foi retirado ou destruído', sem_dados: 'Não há dados gravados' }
const CHM_ENTREGA = { gestor: { rotulo: 'Separado, falta o termo do Patrimônio', nivel: 'alerta' }, termo: { rotulo: 'Falta aceitar o termo', nivel: 'alerta' }, recusado: { rotulo: 'Termo recusado', nivel: 'erro' }, entregue: { rotulo: 'Entregue', nivel: 'feito' } }
const chmDMA = iso => String(iso || '').slice(0, 10).split('-').reverse().join('/')
// Dia puro (AAAA-MM-DD): a conta é entre dias, nunca com hora
function chmGarantia(ate, agora = new Date()) {
  if (!ate) return null
  const dias = Math.round((Date.parse(ate) - Date.parse(chmDia(agora))) / 864e5)
  return dias < 0 ? { id: 'vencida', texto: `Garantia vencida em ${chmDMA(ate)}`, nivel: 'neutro' } : dias <= 60 ? { id: 'acabando', texto: `A garantia acaba em ${chmDMA(ate)}`, nivel: 'alerta' } : { id: 'vale', texto: `Na garantia até ${chmDMA(ate)}`, nivel: 'info' }
}
const chmConserto = (s, agora = new Date()) => `Em ${s.oficina} desde ${chmDMA(s.saiu_em)}. A volta ${s.previsto_para < chmDia(agora) ? 'era' : 'é'} para ${chmDMA(s.previsto_para)}.`
// Os que saíram para o conserto por este chamado, os que faltam apagar e os que a TI separou para quem pediu
const chmNoConserto = d => d.equipamentos.filter(e => e.conserto && e.conserto.chamado_id === d.id)
const chmPorApagar = d => d.para === 'dados' ? d.equipamentos.filter(e => e.dados && e.dados.falta) : []
const chmSeparados = d => d.equipamentos.filter(e => e.entrega)
const _chmAberto = d => ['recebido', 'analise', 'atendimento'].includes(d.situacao)
// Pedido de equipamento novo, depois da chefia: escolher, mandar o termo, aceitar, resolver
function _chmPassoNovo(d, eu, quem, p) {
  const l = chmSeparados(d), falta = l.find(e => e.entrega.fase !== 'entregue'), nome = falta && chmEquipNome(falta), fase = falta && falta.entrega.fase
  if (d.solicitante && d.solicitante.id === eu && !p.entregar) return fase === 'termo' ? { texto: `Seu equipamento está separado: ${nome}. Aceite o termo em Meus bens, com a sua senha.`, acao: 'meus-bens', rotulo: 'Ir para Meus bens' }
    : fase === 'gestor' ? { texto: `Seu equipamento está separado: ${nome}. Falta o gestor do patrimônio mandar o termo.` } : null
  if (!p.entregar) return null
  const parar = { acao: 'parar', rotulo: 'Falta comprar' }
  if (!l.length) return d.parado === 'peca' ? { texto: `Esperando a compra: “${d.parado_texto}”`, acao: 'entregar', rotulo: 'Chegou, escolher o equipamento', outra: { acao: 'retomar', rotulo: 'Retomar' } }
    : d.parado ? null : { texto: `Escolha o equipamento que vai para ${quem}. Se não há nenhum livre, avise que falta comprar.`, acao: 'entregar', rotulo: 'Escolher o equipamento', outra: parar }
  if (d.parado) return null
  if (fase === 'gestor') return { texto: `${nome} está separado para ${quem}. ${d.gere_bens ? 'Falta mandar o termo.' : 'Falta o gestor do patrimônio mandar o termo. Ele já foi avisado.'}`, ...(d.gere_bens ? { acao: 'termo', rotulo: 'Mandar o termo' } : {}) }
  if (fase === 'termo') return { texto: `Falta ${quem} aceitar o termo de ${nome}, em Meus bens.` }
  if (fase === 'recusado') return { texto: `${quem} recusou o termo de ${nome}: “${falta.entrega.motivo || 'sem motivo escrito'}”`, acao: 'entregar', rotulo: 'Escolher outro' }
  return { texto: `${quem} já recebeu ${chmE(l.map(chmEquipNome))}. Falta marcar como resolvido.`, acao: 'resolver', rotulo: 'Está resolvido', outra: { acao: 'entregar', rotulo: 'Entregar mais um' } }
}

// Próximo passo: uma frase e um botão principal. `outra` = o segundo caminho.
function chmPasso(d, eu, agora = new Date()) {
  const p = d.pode, quem = d.solicitante ? d.solicitante.nome.split(' ')[0] : 'quem pediu', da = chmPrimeiro(d.atendente, eu), ate = (chmRelogio(d) || {}).ate, venceu = ate && new Date(ate) < agora
  const prazo = !ate ? '' : venceu ? ` O prazo venceu ${chmQuando(ate, agora)}.` : ` O prazo é ${chmQuando(ate, agora)}.`
  if (chmEncerrado(d)) return null
  if (d.situacao === 'aprovacao') return p.aprovar ? { texto: `${quem} pediu um equipamento. A TI só recebe o pedido depois da sua decisão.`, acao: 'aprovar', rotulo: 'Aprovar', outra: { acao: 'recusar', rotulo: 'Não aprovar' } }
    : { texto: d.aprovam && d.aprovam.length ? `Falta a chefia aprovar: ${chmE(d.aprovam)}. Depois, vai para a TI.` : 'Falta a aprovação. O setor não tem chefia registrada, por isso quem decide é o Super Admin.' }
  if (p.confirmar) return { texto: `${chmMaiuscula(da)} avisou que resolveu. Está tudo certo?`, acao: 'confirmar', rotulo: 'Sim, está resolvido', outra: { acao: 'reabrir', rotulo: 'Ainda não resolveu' } }
  if (d.parado === 'pessoa' && d.solicitante && d.solicitante.id === eu) return { texto: `${chmMaiuscula(da)} perguntou: “${d.parado_texto}”`, acao: 'responder', rotulo: 'Responder' }
  if (chmPorApagar(d).length && _chmAberto(d)) return { texto: 'O Patrimônio vai dar baixa neste equipamento. Apague os dados, ou retire o disco, e confirme aqui.', acao: 'dados', rotulo: 'Confirmar que foi feito', ...(p.assumir ? { outra: { acao: 'assumir', rotulo: 'Assumir' } } : {}) }
  const fora = d.parado === 'assistencia' && p.retomar ? chmNoConserto(d) : []
  if (fora.length) return { texto: `${chmConserto(fora[0].conserto, agora)}${fora.length > 1 ? ` São ${fora.length} equipamentos.` : ''} O prazo não está contando.`, acao: 'voltou', rotulo: 'Registrar a volta', outra: { acao: 'retomar', rotulo: 'Retomar sem esperar' } }
  const novo = d.categoria === 'novo' && ['analise', 'atendimento'].includes(d.situacao) && _chmPassoNovo(d, eu, quem, p)
  if (novo) return novo
  if (d.parado) return p.retomar ? { texto: `${CHM_PARADO[d.parado].rotulo}: “${d.parado_texto}” O prazo não está contando.${d.parado === 'pessoa' ? ' Quando a resposta chegar, volta sozinho.' : ''}`, acao: 'retomar', rotulo: 'Retomar' }
    : { texto: `${CHM_PARADO[d.parado].rotulo}: “${d.parado_texto}”` }
  if (p.assumir) return { texto: `Ninguém assumiu ainda.${prazo}`, acao: 'assumir', rotulo: 'Assumir', outra: { acao: 'passar', rotulo: 'Passar para um colega' } }
  if (d.vez === 'sua' && p.comecar) return { texto: `Veja o que é e marque quando começar.${prazo}`, acao: 'comecar', rotulo: 'Começar o atendimento' }
  if (d.vez === 'sua' && p.resolver) return { texto: `Resolveu? Conte o que foi feito, e ${quem} confirma.${prazo}`, acao: 'resolver', rotulo: 'Está resolvido', outra: { acao: 'parar', rotulo: 'Avisar que parou' } }
  if (d.situacao === 'resolvido') return { texto: `Falta ${quem} confirmar. Sem resposta, encerra sozinho depois de 5 dias úteis.` }
  if (d.situacao === 'recebido') return { texto: `A TI recebeu.${ate && !venceu ? ` Alguém responde até ${chmQuando(ate, agora)}.` : ''}` }
  return { texto: `${chmMaiuscula(da)} está ${d.situacao === 'analise' ? 'vendo o que é' : 'resolvendo'}.${ate && !venceu ? ` A previsão é ${chmQuando(ate, agora)}.` : p.resolver ? prazo : ''}` }
}
// Os outros botões da ficha, sem repetir os do próximo passo
function chmOutras(d, eu, agora = new Date()) {
  const s = chmPasso(d, eu, agora) || {}, ja = [s.acao, s.outra && s.outra.acao], p = d.pode, l = []
  const por = (acao, icone, rotulo, quando) => { if (quando && !ja.includes(acao)) l.push({ acao, icone, rotulo }) }
  por('comecar', 'check', 'Começar o atendimento', p.comecar)
  por('resolver', 'check', 'Está resolvido', p.resolver)
  por('parar', 'clock', 'Avisar que parou', p.parar)
  por('voltou', 'wrench', 'Registrar a volta do conserto', p.resolver && chmNoConserto(d).length > 0)
  por('entregar', 'monitor', chmSeparados(d).length ? 'Escolher mais um equipamento' : 'Escolher o equipamento', p.entregar)
  por('passar', 'swap', 'Passar para um colega', p.passar)
  por('ajustar', 'edit', 'Mudar assunto ou prioridade', p.ajustar)
  por('reabrir', 'refresh-cw', 'Reabrir', p.reabrir)
  por('link', 'link', 'Copiar o link', true)
  por('link-fora', 'link', 'Copiar o link de quem pediu', !!d.acompanhar && !chmEncerrado(d))
  por('cancelar', 'x', 'Cancelar o chamado', p.cancelar)
  return l
}

// ── Equipamento, como aparece em qualquer lugar ──
const CHM_TIPO = { computador: 'Computador', notebook: 'Notebook', monitor: 'Monitor', impressora: 'Impressora ou scanner', rede: 'Roteador ou switch', energia: 'Nobreak ou estabilizador', celular: 'Celular ou tablet', servidor: 'Servidor', outro: 'Outro' }
const chmEquipNome = e => [e.descricao, e.modelo && !String(e.descricao).toLowerCase().includes(e.modelo.toLowerCase()) ? e.modelo : ''].filter(Boolean).join(' ')
const chmEquipNum = e => e.tombamento ? `plaqueta ${e.tombamento}` : e.codigo || 'sem plaqueta'
// O que o QR lido quer dizer: o adesivo da TI leva ?e=, o do Patrimônio ?bem=. Outro texto vale como número digitado.
function chmLerCodigo(texto) {
  const t = String(texto || '').trim(), m = /[?&](?:e|bem)=([^&#]+)/.exec(t)
  return (m ? decodeURIComponent(m[1]) : /^https?:/i.test(t) ? '' : t).slice(0, 80)
}
function chmExpediente(x) {
  const h = t => { const [a, b] = t.split(':'); return `${+a}h${b === '00' ? '' : b}` }
  return `segunda a sexta, das ${h(x.manha_ini)} às ${h(x.manha_fim)}${x.tarde_ini ? ` e das ${h(x.tarde_ini)} às ${h(x.tarde_fim)}` : ''}`
}
const chmPrioridadeDe = (impede, afeta) => impede + afeta >= 4 ? 'critica' : impede + afeta >= 2 ? 'alta' : impede + afeta === 1 ? 'normal' : 'baixa'   // só a prévia do formulário; quem grava é _ch_prioridade

const CHM_ARQUIVOS = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
const CHM_MB = 15
const chmExt = nome => (String(nome).match(/\.([a-z0-9]{1,5})$/i) || ['', ''])[1].toLowerCase()

if (typeof module !== 'undefined') module.exports = { chmGarantia, chmConserto, chmNoConserto, chmPorApagar, chmDMA, CHM_VEZ, CHM_SITUACAO, CHM_TIPO, CHM_ARQUIVOS, chmLerCodigo, chmDef, chmFaixa, chmPrazoTexto, chmPrazoRegra, chmQuando, chmFases, chmPasso, chmOutras, chmFrase, chmResumo, chmSit, chmExt, chmEquipNome, chmEquipNum, chmExpediente, chmPrioridadeDe, chmPorque }
