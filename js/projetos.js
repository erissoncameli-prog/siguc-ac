// Todos os projetos — rótulos, contas e frases, sem tela (migration 481). Prefixo prj. Testável em Node.
// Não são os projetos do Mapa das UCs (js/mapa-projetos.js, prefixo pj).
// Quem vê o quê e quem muda é decidido no banco (_prj_papel): valor, prazo e entrega que a pessoa não pode ver nem chegam aqui.

const PRJ_SIT = { preparacao: 'Em preparação', execucao: 'Em execução', prestacao: 'Em prestação de contas', encerrado: 'Encerrado' }
const PRJ_MEDIDA = { entregas: 'Por entregas do plano', metas: 'Por metas de cada ano' }
const PRJ_DOC = { instrumento: 'Convênio, contrato ou termo', plano: 'Plano de trabalho', relatorio: 'Relatório', oficio: 'Ofício', outro: 'Outro' }
// A meta tem dois tempos: a Secretaria cumpre e depois o financiador certifica
const PRJ_ITEM = {
  entregas: { nao_iniciada: ['Não iniciada', 'neutro'], andamento: ['Em andamento', 'neutro'], concluida: ['Concluída', 'ok'], cancelada: ['Cancelada', 'neutro'] },
  metas: { nao_iniciada: ['Não iniciada', 'neutro'], andamento: ['Em andamento', 'neutro'], concluida: ['Cumprida, à espera do financiador', 'alerta'], certificada: ['Certificada', 'ok'], nao_atingida: ['Não atingida', 'erro'], cancelada: ['Cancelada', 'neutro'] },
}
const PRJ_ARQUIVOS = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', csv: 'text/csv', zip: 'application/zip', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
const PRJ_MB = 25
const PRJ_FALTA = { situacao: 'em que situação está', responsavel: 'quem responde', fim: 'quando termina' }

const prjDia = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : ''
const prjDias = (data, hoje) => Math.round((Date.parse(data + 'T00:00:00Z') - Date.parse(hoje + 'T00:00:00Z')) / 864e5)
const prjQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const prjLista = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`
function prjPrazo(data, hoje) {
  const n = prjDias(data, hoje)
  return n < -1 ? `venceu há ${-n} dias` : n === -1 ? 'venceu ontem' : n === 0 ? 'é hoje' : n === 1 ? 'é amanhã' : `em ${n} dias`
}
const prjMetas = d => d.medida === 'metas'
const prjItemSit = (d, i) => PRJ_ITEM[prjMetas(d) ? 'metas' : 'entregas'][i.situacao]
const prjNota = v => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'

// { pct (null = sem barra), texto }. A barra é sempre o que já foi CONCLUÍDO. O ASL só diz o que anda e o que parou: fica sem barra, senão pareceria pronto.
function prjAndamento(d) {
  const a = d.andamento
  if (!a) return { pct: null, texto: 'O andamento aparece para quem abre a tela deste projeto.' }
  if (!a.total) return { pct: null, texto: d.medida === 'tela' ? 'Nada cadastrado ainda.' : prjMetas(d) ? 'Nenhuma meta cadastrada.' : 'Nenhuma entrega cadastrada.' }
  if (d.medida === 'tela' && a.feitos == null) return { pct: null, texto: a.parados ? `${a.total - a.parados} de ${a.total} demandas andando, ${prjQtd(a.parados, 'parada', 'paradas')}` : `${prjQtd(a.total, 'demanda andando', 'demandas andando')}, nenhuma parada` }
  const pct = a.feitos / a.total * 100
  if (d.medida === 'tela') return { pct, texto: `${a.feitos} de ${prjQtd(a.total, 'item concluído', 'itens concluídos')}` }
  if (!prjMetas(d)) return { pct, texto: `${a.feitos} de ${prjQtd(a.total, 'entrega concluída', 'entregas concluídas')}` }
  return { pct, texto: `${a.feitos} de ${prjQtd(a.total, 'meta', 'metas')} de ${a.ano} certificadas${a.cumpridas ? `, ${a.cumpridas} à espera do financiador` : ''}` }
}

const PRJ_VEZ = {
  vencido: { rotulo: 'Prazo vencido', urgente: true }, perto: { rotulo: 'Prazo nos próximos 30 dias', curto: 'Prazo perto' }, falta: { rotulo: 'Falta completar o cadastro', curto: 'Falta completar' },
  andando: { rotulo: 'Sem nada pendente', curto: 'Em dia' }, resumo: { rotulo: 'Para consulta' }, encerrado: { rotulo: 'Encerrados' },
}
// Cada projeto fica num grupo só: o mais urgente
function prjVez(d, hoje) {
  if (d.situacao === 'encerrado') return 'encerrado'
  if (d.papel === 'resumo') return 'resumo'
  if (d.vencidos) return 'vencido'
  if (d.proximo && prjDias(d.proximo.data, hoje) <= 30) return 'perto'
  return (d.faltas || []).length ? 'falta' : 'andando'
}
const prjSitNome = d => d.situacao ? PRJ_SIT[d.situacao] : d.medida === 'tela' || d.papel === 'resumo' ? '' : 'Situação não informada'
// [texto, cor] no canto da linha
function prjSelo(d, hoje) {
  const v = prjVez(d, hoje)
  return v === 'vencido' ? [prjQtd(d.vencidos, 'prazo vencido', 'prazos vencidos'), 'erro'] : v === 'perto' ? [`Prazo ${prjPrazo(d.proximo.data, hoje)}`, 'alerta'] : v === 'falta' ? ['Falta completar', 'alerta'] : [prjSitNome(d), 'neutro']
}

function prjDef(hoje) {
  return {
    campos: {
      vez: { titulo: 'Por onde começar', valor: d => prjVez(d, hoje()), opcoes: PRJ_VEZ },
      situacao: { titulo: 'Situação', valor: d => d.situacao, nome: d => PRJ_SIT[d.situacao], sem: 'Não informada', ordem: (a, b) => Object.keys(PRJ_SIT).indexOf(a) - Object.keys(PRJ_SIT).indexOf(b) },
      setor: { titulo: 'Setor', todos: 'Todos', valor: d => d.setor, nome: d => d.setor, sem: 'Sem setor' },
      responsavel: { titulo: 'Quem responde', todos: 'Todos', valor: d => d.responsavel, nome: d => d.responsavel, sem: 'Ninguém ainda' },
    },
    texto: d => [d.nome, d.financiador, d.setor, d.responsavel].filter(Boolean).join(' '),
    antiga: d => d.situacao === 'encerrado',
    ordenar: l => [...l].sort((a, b) => ((a.proximo || {}).data || '9').localeCompare((b.proximo || {}).data || '9') || a.nome.localeCompare(b.nome, 'pt-BR')),
  }
}

// Uma frase e um botão principal. Só oferece o que a pessoa pode fazer.
function prjPasso(d, hoje) {
  const p = d.pode || {}, x = d.proximo, faltas = d.faltas || []
  if (d.papel === 'resumo') return null
  if (d.situacao === 'encerrado') return { texto: 'Projeto encerrado. O cadastro continua aqui para consulta.' }
  const abre = d.tela ? { acao: 'tela', rotulo: `Abrir ${d.nome}` } : {}
  if (x && prjDias(x.data, hoje) <= 30) {
    const quando = `${prjPrazo(x.data, hoje)}, ${prjDia(x.data)}`
    if (x.origem === 'fim') return { texto: `O fim do projeto ${quando}. Se foi prorrogado, mude a data. Se acabou, passe para prestação de contas.`, ...(p.editar ? { acao: 'editar', rotulo: 'Atualizar o projeto' } : {}) }
    const texto = `${x.titulo}: ${quando}.`
    return x.origem === 'tela' ? { texto, ...abre } : { texto, ...(p.editar ? x.origem === 'prazo' ? { acao: 'cumprir', rotulo: 'Marcar como cumprido' } : { acao: 'item', rotulo: x.origem === 'meta' ? 'Atualizar a meta' : 'Atualizar a entrega' } : {}) }
  }
  const dados = faltas.filter(f => f !== 'itens'), meus = dados.filter(f => p.gerir || f !== 'responsavel')
  if (dados.length) return { texto: `Falta dizer ${prjLista(dados.map(f => PRJ_FALTA[f]))}.${p.editar && !meus.length ? ' Quem gere os projetos é que indica.' : ''}`, ...(p.editar && meus.length ? { acao: 'editar', rotulo: 'Completar o cadastro' } : {}) }
  if (faltas.length) return { texto: prjMetas(d) ? 'Falta cadastrar as metas do ano.' : 'Falta cadastrar as entregas do plano.', ...(p.editar ? { acao: 'colar', rotulo: prjMetas(d) ? 'Cadastrar as metas' : 'Cadastrar as entregas' } : {}) }
  return { texto: x ? `Próximo prazo: ${x.titulo}, ${prjPrazo(x.data, hoje)}.` : 'Nenhum prazo marcado.', ...(d.tela ? abre : !x && p.editar ? { acao: 'prazo', rotulo: 'Marcar um prazo' } : {}) }
}

// A frase do alto da página
function prjFrase(d, hoje) {
  const l = d.projetos.filter(p => p.situacao !== 'encerrado'), n = v => l.filter(p => prjVez(p, hoje) === v).length, le = l.filter(p => p.papel !== 'resumo')
  const base = prjQtd(l.length, 'projeto', 'projetos')
  if (!le.length) return `${base}. Você vê o resumo de cada um.`
  const pede = [n('vencido') && `${n('vencido')} com prazo vencido`, n('perto') && `${n('perto')} com prazo nos próximos 30 dias`, n('falta') && `${n('falta')} com cadastro para completar`].filter(Boolean)
  return pede.length ? `${base}: ${prjLista(pede)}.` : `${base}. Nada vencido nem para os próximos 30 dias.`
}
const PRJ_FAIXAS = [['Vencidos', n => n < 0], ['Próximos 30 dias', n => n >= 0 && n <= 30], ['De 31 a 90 dias', n => n > 30 && n <= 90], ['Depois', n => n > 90]]
const prjFaixas = (prazos, hoje) => PRJ_FAIXAS.map(([nome, f]) => [nome, prazos.filter(p => f(prjDias(p.data, hoje)))]).filter(([, l]) => l.length)
// Os anos das metas, do mais novo para o mais velho
const prjAnos = d => [...new Set((d.itens || []).map(i => i.ano).filter(Boolean))].sort((a, b) => b - a)
const prjExt = nome => (String(nome).split('.').pop() || '').toLowerCase()

if (typeof module !== 'undefined') module.exports = { PRJ_SIT, PRJ_ITEM, PRJ_ARQUIVOS, prjDias, prjPrazo, prjAndamento, prjVez, prjSelo, prjPasso, prjFrase, prjFaixas, prjAnos, prjLista }
