// Patrimônio — rótulos, grupos, frases e contas (puros, sem tela nem banco). Prefixo pat. Migrations 463 e 466.
// Quem vê e quem pode o quê vêm prontos do banco (_pat_papel, pat_bem.pode): aqui só se escreve.

const PAT_VEZ = {
  pedido:   { rotulo: 'Avisos de quem está com o bem', curto: 'Avisos', urgente: true },
  atrasado: { rotulo: 'Empréstimo atrasado', curto: 'Atrasados', urgente: true },
  aceite:   { rotulo: 'Esperando a pessoa aceitar', curto: 'Esperando aceite' },
  sem:      { rotulo: 'Sem responsável', curto: 'Sem responsável' },
  plano:    { rotulo: 'Comprado e sem ficha', curto: 'Sem ficha' },
  avulso:   { rotulo: 'Nos outros módulos, sem ficha', curto: 'Dos módulos', dica: 'Frota, Biomonitor, Brigadas e Água' },
  uso:      { rotulo: 'Com responsável', curto: 'Com responsável' },
  guardado: { rotulo: 'Guardados', curto: 'Guardados' },
  fora:     { rotulo: 'Não são patrimônio', curto: 'Fora' },
  anulado:  { rotulo: 'Cadastros anulados', curto: 'Anulados' },
}
const PAT_SITUACAO = {
  sem_destino: { rotulo: 'Sem responsável', nivel: 'alerta' }, guardado: { rotulo: 'Guardado', nivel: 'neutro' }, em_uso: { rotulo: 'Em uso', nivel: 'feito' },
  emprestado: { rotulo: 'Emprestado', nivel: 'info' }, anulado: { rotulo: 'Anulado', nivel: 'neutro' },
}
const PAT_CONDICAO = { novo: 'Novo', bom: 'Bom', regular: 'Regular', ruim: 'Ruim', inservivel: 'Sem uso possível' }
const PAT_ORIGEM = { projeto: 'Compra de projeto', sema: 'Compra da própria SEMA', doacao: 'Doação', cessao: 'Cessão de outro órgão', outra: 'Outra origem' }
const PAT_DONO = { a_confirmar: 'A confirmar no contrato', sema: 'Da SEMA desde a compra', executora: 'De quem executa o projeto, até a doação' }
const PAT_FOTO = { frente: 'De frente', placa: 'Placa ou série', detalhe: 'Detalhe' }
const PAT_TERMO = { aguardando: 'esperando aceite', aceito: 'aceito', recusado: 'recusado', cancelado: 'cancelado', encerrado: 'encerrado, tudo devolvido' }

// O módulo em que o bem é usado no dia a dia: como se escreve e os endereços do cadastro lá (abrir um, completar o que chegou)
const PAT_MODULO = {
  frota:      { nome: 'Frota', em: 'na Frota', de: 'da Frota', para: 'para a Frota', abrir: id => `frota-administrar.html#veiculos?item=${id}`, completar: id => `frota-administrar.html#veiculos?bem=${id}` },
  biomonitor: { nome: 'Biomonitor', em: 'no Biomonitor', de: 'do Biomonitor', para: 'para o Biomonitor', abrir: id => `biomonitor-equipamentos.html?item=${id}`, completar: id => `biomonitor-equipamentos.html?ver=equipamentos&bem=${id}` },
  brigadas:   { nome: 'Brigadas', em: 'nas Brigadas', de: 'das Brigadas', para: 'para as Brigadas', abrir: id => `admin-brigadas.html?ver=equipamentos&item=${id}`, completar: id => `admin-brigadas.html?ver=equipamentos&bem=${id}` },
  agua:       { nome: 'Qualidade da Água', em: 'na Qualidade da Água', de: 'da Qualidade da Água', para: 'para a Qualidade da Água', abrir: id => `agua-pontos.html?ver=sondas&item=${id}`, completar: id => `agua-pontos.html?ver=sondas&bem=${id}` },
}
const patQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const patDia = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : ''
const patQuando = s => new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', dateStyle: 'short', timeStyle: 'short' })   // documento: hora do Acre e ano com 4 números
const patBRL = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// "1.234,56", "1234.56" ou "1234,5" → número. NaN = não dá para ler.
function patNumero(t) {
  const s = String(t ?? '').replace(/[R$\s]/g, '')
  if (!s) return NaN
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
}
const patProjeto = v => v ? v.nome + (v.item ? `, item ${v.item}` : '') : ''
// O total de um projeto só conta o que ELE pagou; bem de outra origem usado nele é dito à parte.
function patSoma(rel) {
  const seus = rel.projeto ? rel.bens.filter(b => b.compra && b.compra.projeto === rel.projeto.codigo) : rel.bens, soma = k => seus.reduce((s, b) => s + Number(b[k] || 0), 0), outros = rel.bens.length - seus.length
  return { n: seus.length, outros, valor: soma('valor'), hoje: soma('valor_hoje'), texto: patQtd(seus.length, 'bem', 'bens') + (rel.projeto ? (seus.length === 1 ? ' comprado' : ' comprados') + ' pelo projeto' : ''), tambem: outros ? `O projeto também usa ${patQtd(outros, 'bem', 'bens')} de outra origem, fora desta soma.` : '' }
}
const patNome = d => [d.descricao, d.marca, d.modelo].filter(Boolean).join(' ')

// ── Grupo de cada linha: o que fazer primeiro. Cada bem cai em um só. ──
const patDoPlano = d => d.tipo === 'plano'
const patAvulso = d => d.tipo === 'avulso'   // cadastro de outro módulo que ainda não aponta para um bem
const patFora = d => !!(d.uso && d.uso.com)   // retirado no aplicativo ou em viagem: vale sobre "guardado"
function patVez(d, hoje) {
  if (patDoPlano(d)) return 'plano'
  if (patAvulso(d)) return d.fora ? 'fora' : 'avulso'
  if (d.situacao === 'anulado') return 'anulado'
  if (d.pedido) return 'pedido'
  if (d.situacao === 'emprestado' && d.devolver_ate < hoje) return 'atrasado'
  if (d.termo) return 'aceite'
  if (patFora(d) && !d.responsavel) return 'sem'   // está com alguém, e ninguém responde por ele
  return { sem_destino: 'sem', guardado: 'guardado' }[d.situacao] || 'uso'
}
// Quanto falta de um item do plano. Sem quantidade (ASL), falta até alguém dizer que acabou.
const patFalta = p => p.fechado || !p.comprado ? 0 : p.quantidade == null ? 1 : Math.max(0, p.quantidade - p.com_ficha)
const patIdPlano = p => `plano:${p.projeto}:${p.item}`
// As compras que ainda não têm todas as fichas entram na mesma lista dos bens
const patLinhasPlano = plano => plano.filter(p => patFalta(p) > 0).map(p => ({ ...p, id: patIdPlano(p), tipo: 'plano', descricao: p.nome, compra: { projeto: p.projeto, nome: p.projeto_nome, item: p.item }, usos: [] }))
const patLinhasAvulsas = l => (l || []).map(a => ({ ...a, id: `modulo:${a.modulo}:${a.registro}`, tipo: 'avulso', descricao: a.nome, usos: [], uso: { modulo: a.modulo } }))
const patQuanto = p => p.quantidade == null ? (p.com_ficha ? `${patQtd(p.com_ficha, 'ficha', 'fichas')}` : 'nenhuma ficha') : patQtd(patFalta(p), 'unidade', 'unidades')

// Pago acima do previsto e item vizinho sem pagamento: a mesma nota deve cobrir os dois
function patDica(p, plano) {
  if (p.quantidade == null) return ''
  const irmaos = plano.filter(x => x !== p && x.projeto === p.projeto && x.grupo === p.grupo && x.item !== p.item && x.comprado), lista = l => l.map(x => `${x.item} ${x.nome}`).join('; ')
  const passou = x => Number(x.pago) > Number(x.previsto) * 1.05
  if (passou(p)) { const l = irmaos.filter(x => !Number(x.pago)); return l.length ? `O pago passa do previsto. A mesma nota pode ter pago também: ${lista(l)}.` : 'O pago passa do previsto. Confira a nota.' }
  if (!Number(p.pago)) { const l = irmaos.filter(passou); return l.length ? `Não há pagamento neste item. A compra pode estar na nota de: ${lista(l)}.` : 'Não há pagamento registrado neste item.' }
  return ''
}

function patSit(d, hoje) {
  if (patDoPlano(d)) return { rotulo: d.quantidade == null ? 'Conferir nas notas' : patQuanto(d) + ' sem ficha', nivel: 'alerta' }
  if (patAvulso(d)) return d.fora ? { rotulo: 'Não é patrimônio', nivel: 'neutro' } : { rotulo: d.quantidade > 1 ? `${d.quantidade} unidades sem ficha` : 'Sem ficha', nivel: 'alerta' }
  if (d.termo && !d.responsavel) return { rotulo: 'Esperando aceite', nivel: 'info' }
  if (d.situacao === 'emprestado' && d.devolver_ate < hoje) return { rotulo: 'Devolução atrasada', nivel: 'erro' }
  if (patFora(d)) return { rotulo: d.uso.modulo === 'frota' ? 'Em viagem' : 'Com um monitor', nivel: 'info' }
  return PAT_SITUACAO[d.situacao]
}

function patDef(hoje) {
  const vez = d => patVez(d, hoje()), projs = d => [d.compra, ...(d.usos || [])].filter(Boolean)
  const PV = Object.fromEntries(Object.entries(PAT_VEZ).map(([k, v]) => [k, v]))
  return {
    campos: {
      vez: { titulo: 'Por onde começar', valor: vez, opcoes: PV },
      projeto: { titulo: 'Projeto', todos: 'Todos', valor: d => projs(d).map(v => v.projeto), nome: (d, v) => (projs(d).find(x => x.projeto === v) || {}).nome },
      compra: { titulo: 'Quem pagou', soAgrupar: true, valor: d => d.compra && d.compra.projeto, nome: d => d.compra && d.compra.nome, sem: 'Sem projeto' },
      categoria: { titulo: 'Categoria', todos: 'Todas', valor: d => d.categoria, nome: d => d.categoria_nome },
      setor: { titulo: 'Setor', todos: 'Todos', valor: d => d.setor, nome: d => d.setor, sem: 'Sem setor' },
      pessoa: { titulo: 'Com quem', todos: 'Todos', valor: d => d.responsavel && d.responsavel.id, nome: d => d.responsavel && d.responsavel.nome, sem: 'Com ninguém' },
      modulo: { titulo: 'Usado em', todos: 'Todos', valor: d => d.uso && d.uso.modulo, nome: d => PAT_MODULO[d.uso.modulo].nome, sem: 'Nenhum módulo' },
      local: { titulo: 'Lugar', todos: 'Todos', valor: d => d.local_id, nome: d => d.local, sem: 'Sem lugar' },
    },
    marcas: {
      nota: { rotulo: 'Falta a nota fiscal', vale: d => !!d.nota_pendente && d.situacao !== 'anulado' },
      serie: { rotulo: 'Falta o número de série', vale: d => !!d.pede_serie && !d.serie && d.situacao !== 'anulado' },
    },
    texto: d => [d.codigo, d.detalhe, d.uso && d.uso.detalhe, d.uso && d.uso.com, d.descricao, d.marca, d.modelo, d.serie, d.tombamento, d.categoria_nome, d.local, d.setor, d.responsavel && d.responsavel.nome, d.termo && d.termo.pessoa, ...projs(d).flatMap(v => [v.nome, v.item])].filter(Boolean).join(' '),
    antiga: d => d.situacao === 'anulado' || !!d.fora,
    ordenar: l => patDoPlano(l[0] || {}) || patAvulso(l[0] || {}) ? l : [...l].sort((a, b) => (a.devolver_ate || '9').localeCompare(b.devolver_ate || '9') || String(a.codigo || '').localeCompare(String(b.codigo || ''))),
  }
}

// Próximo passo: uma frase e um botão. Quem só consulta lê a frase, sem botão.
function patPasso(d, gere) {
  if (patDoPlano(d)) {
    const q = d.quantidade == null ? `${patQtd(d.com_ficha, 'bem já tem ficha', 'bens já têm ficha')}. Confira nas notas o que ainda falta.` : d.com_ficha ? `${d.com_ficha} de ${d.quantidade} já têm ficha.` : `Nenhuma das ${d.quantidade} unidades tem ficha.`
    return { texto: d.quantidade == null && !d.com_ficha ? 'Nenhum bem desta demanda tem ficha.' : d.quantidade === 1 && !d.com_ficha ? 'Esta compra ainda não tem ficha.' : q, ...(gere ? { acao: 'cadastrar', rotulo: 'Cadastrar pela nota fiscal' } : {}) }
  }
  if (patAvulso(d)) {
    if (d.fora) return { texto: `Fora do patrimônio: "${d.fora}"`, acao: 'voltar-avulso', rotulo: 'Voltar para a lista' }
    return { texto: `Está no cadastro ${PAT_MODULO[d.modulo].de} e ainda não tem ficha no Patrimônio.`, acao: 'cadastrar', rotulo: `Cadastrar no Patrimônio` }
  }
  const p = d.pode || {}, com = d.responsavel && d.responsavel.nome
  if (d.situacao === 'anulado') return { texto: 'Este cadastro foi anulado. O número não volta a ser usado.' }
  if (d.pedido) return { texto: `${com} ${d.pedido.tipo === 'devolver' ? 'quer devolver' : 'avisou um problema'}: "${d.pedido.texto}"`, ...(!gere ? {} : d.pedido.tipo === 'devolver' && p.receber ? { acao: 'receber', rotulo: 'Receber de volta', outra: ['responder', 'Só responder'] } : { acao: 'responder', rotulo: 'Responder' }) }
  if (d.termo) return { texto: `O termo ${d.termo.codigo} espera ${d.termo.pessoa} aceitar desde ${patDia(d.termo.desde)}.`, ...(gere ? { acao: 'termo', rotulo: 'Ver o termo' } : {}) }
  const agora = patFora(d) ? `${d.uso.com} ${d.uso.modulo === 'frota' ? 'está em viagem com ele' : 'retirou pelo aplicativo do Biomonitor'}${d.uso.ate ? `, até ${patDia(d.uso.ate)}` : ''}.` : ''
  if (p.entregar) return { texto: agora ? `${agora} Ninguém responde pelo bem.` : d.recusa && d.recusa.motivo ? `${d.recusa.pessoa} recusou: "${d.recusa.motivo}"` : d.situacao === 'guardado' ? `Guardado em ${d.local}.` : 'Ninguém responde por este bem.', acao: 'entregar', rotulo: 'Entregar a alguém', ...(p.guardar && !agora ? { outra: ['guardar', 'Deixar guardado'] } : {}) }
  if (d.nota_pendente && p.editar) return { texto: `Está com ${com}. Falta a nota fiscal desta compra.`, acao: 'nota', rotulo: 'Anexar a nota fiscal' }
  if (com) return { texto: d.situacao === 'emprestado' ? `Emprestado a ${com} até ${patDia(d.devolver_ate)}.` : agora ? `${com} responde pelo bem. ${agora}` : `Está com ${com}.`, ...(p.receber && d.situacao === 'emprestado' ? { acao: 'receber', rotulo: 'Receber de volta' } : {}) }
  return null
}

// De que item do plano é uma linha da nota: palavra em comum e, no empate, a mesma quantidade. Na dúvida, nada: a pessoa escolhe.
const _patPalavras = t => [...new Set(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{5,}/g) || [])]
function patSugerir(linha, plano) {
  const nota = _patPalavras(linha.descricao), notas = plano.filter(p => patFalta(p) > 0).map(p => {
    const comum = _patPalavras(p.nome).filter(w => nota.includes(w)).length
    return { p, n: comum && comum * 2 + (p.quantidade === Number(linha.quantidade) ? 1 : 0) }
  }).filter(x => x.n).sort((a, b) => b.n - a.n)
  return notas.length && (notas.length === 1 || notas[0].n > notas[1].n) ? notas[0].p : null
}

// Que cadastro de outro módulo é uma linha da nota: mesma quantidade e palavra em comum. Na dúvida, nada.
function patAvulsoDaLinha(linha, avulsos) {
  const nota = _patPalavras(linha.descricao), l = avulsos.filter(a => !a.fora && a.quantidade === Number(linha.quantidade) && _patPalavras([a.o_que, a.nome].join(' ')).some(w => nota.includes(w)))
  return l.length === 1 ? l[0] : null
}
// Com quem o bem está agora, quando não é com quem responde por ele: a retirada no aplicativo ou a viagem
const patHoje = u => u && u.com ? `${u.com}${u.ate ? `, até ${patDia(u.ate)}` : ''}` : ''

// Cada unidade com o próprio número: "SEMA-000012" → posição do bem na lista, ou o código vindo do QR
const patCodigo = t => { const m = /SEMA-?0*(\d+)/i.exec(String(t || '')); return m ? 'SEMA-' + m[1].padStart(6, '0') : '' }

if (typeof module !== 'undefined') module.exports = { PAT_VEZ, PAT_SITUACAO, PAT_MODULO, patLinhasAvulsas, patAvulsoDaLinha, patHoje, patNumero, patVez, patFalta, patLinhasPlano, patDica, patSit, patDef, patPasso, patSoma, patSugerir, patCodigo, patQuanto, patBRL, patDia }
