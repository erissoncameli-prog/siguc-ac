// Diagnóstico Socioeconômico, mesa: conferência das fichas que chegaram do campo. Prefixo soc.
// Nome, lugar, fotos e colunas de identificação só chegam a quem o banco deixa ver: a tela desenha o que veio.
// As respostas são lidas pela estrutura da VERSÃO aplicada na ficha, nunca pela atual.

const SOC_FICHA = {
  enviada: { rotulo: 'Para validar', dica: 'As mais antigas primeiro', urgente: true }, devolvida: { rotulo: 'Devolvidas', dica: 'Com quem entrevistou' }, validada: { rotulo: 'Validadas', dica: 'Entram nos números' }, descartada: { rotulo: 'Descartadas' }, treino: { rotulo: 'Treino', dica: 'Não contam' },
}
const SOC_FICHA_COR = { enviada: 'alerta', devolvida: 'info', validada: 'feito', descartada: 'neutro', treino: 'neutro' }
const SOC_TEMA = { moradia: 'Moradia', entorno: 'Entorno', producao: 'Produção', agua: 'Água', saneamento: 'Saneamento', outro: 'Outro' }
const SOC_MAX_FICHAS = 2000   // corte da função do banco

const socFichaSit = f => f.treino ? 'treino' : f.status
const socFichaUma = s => SOC_FICHA[s] ? SOC_FICHA[s].rotulo.replace(/adas$/, 'ada').replace(/idas$/, 'ida') : s   // na linha e na ficha, no singular
const socSemCom = f => !!f.comunidade_nova && !f.comunidade_nome && !f.comunidade_id
// O que pede atenção antes de validar, em palavras
function socFichaConf(f) {
  const l = []
  if (!f.aceitou_participar) l.push('não aceitou participar')
  if (f.n_pendentes) l.push(`${f.n_pendentes} em branco`)
  const outros = f.n_alertas - f.n_pendentes - (f.comunidade_nova ? 1 : 0) - (f.usou_carencia ? 1 : 0)
  if (outros > 0) l.push(imtQtd(outros, 'alerta', 'alertas'))
  if (socSemCom(f)) l.push('comunidade para ligar')
  if (f.usou_carencia) l.push('enviada depois do prazo')
  return l
}
const socFichaDef = {
  campos: {
    situacao: { titulo: 'Situação', valor: socFichaSit, opcoes: SOC_FICHA },
    quest: { titulo: 'Questionário', valor: f => f.inst, nome: f => socQ(f.inst).titulo || 'Questionário' },
    campanha: { titulo: 'Campanha', todos: 'Todas', valor: f => f.campanha_id || 'nao', nome: f => f.campanha_nome || 'Sem campanha (treino)' },
    municipio: { titulo: 'Município', todos: 'Todos', valor: f => f.cd_mun || 'nao', nome: f => f.municipio_nome || 'Não informado' },
    quem: { titulo: 'Entrevistador', todos: 'Todos', valor: f => f.entrevistador_id || 'nao', nome: f => f.entrevistador_nome || 'Não identificado' },
  },
  marcas: { pend: { rotulo: 'Com pergunta em branco', vale: f => f.n_pendentes > 0 }, com: { rotulo: 'Comunidade para ligar', vale: socSemCom }, recusa: { rotulo: 'Não aceitou participar', vale: f => !f.aceitou_participar } },
  texto: f => [f.codigo, f.entrevistador_nome, f.comunidade_nome, f.comunidade_nova, f.municipio_nome, f.uc_nome, f.campanha_nome].join(' '), antiga: f => f.treino,
  ordenar: l => [...l].sort((a, b) => (a.status === 'enviada' && b.status === 'enviada' ? 1 : -1) * (Date.parse(a.enviado_em) - Date.parse(b.enviado_em))),
}

function socFichasMontar() {
  SOC.T.fichas = cadTela({
    id: 'socf', el: document.getElementById('soc-fichas'), chave: 'siguc_socio_fichas_tela', eu: SOC.eu, um: 'ficha', varios: 'fichas', fem: true, buscar: 'Buscar código, comunidade ou pessoa…', fichaLarga: true,
    def: socFichaDef, lista: () => SOC.fichas || [], agrupar: { situacao: 'Situação', campanha: 'Campanha', quem: 'Entrevistador' }, antigas: (n, a) => a ? 'Esconder as de treino' : `Ver as de treino (${n})`,
    vazia: 'Nenhuma ficha chegou ainda. Elas vêm do app de campo.',
    linha: f => ({ nome: f.codigo, titulo: f.comunidade_nome || f.comunidade_nova || f.municipio_nome || 'Lugar não informado', meta: esc([f.codigo, formatData(f.dt_entrevista)].join(' · ')), sit: socFichaUma(socFichaSit(f)), nivel: SOC_FICHA_COR[socFichaSit(f)], extra: f.status === 'enviada' && !f.treino ? esc(socFichaConf(f).join(', ') || 'nada a conferir') : esc(f.entrevistador_nome || '') }),
    // a ficha inteira só é lida ao abrir
    completar: async f => { const { data, error } = await socRpc('socio_ficha_detalhe', { p_ficha: f.id }); return { data: data && { id: f.id, linha: f, ...data }, error } },
    cabeca: d => d.ficha.codigo, titulo: d => d.comunidade_nome || d.ficha.comunidade_nova || d.municipio_nome || 'Lugar não informado', sub: d => esc([d.municipio_nome, d.uc_nome].filter(Boolean).join(' · ')),
    sit: d => [d.ficha.treino ? 'Treino: não passa por validação' : d.ficha.status === 'enviada' ? 'Esperando validação' : socFichaUma(d.ficha.status), SOC_FICHA_COR[socFichaSit(d.ficha)]],
    passo: socFichaPasso, corpo: socFichaCorpo, acao: socFichaAcao,
  })
}
// Lidas só quando a aba é aberta. A função devolve por questionário; `range` porque a API corta em 1.000 sem avisar.
async function socFichasCarregar(item) {
  const T = SOC.T.fichas, pode = SOC.cat.filter(c => c.pode_ler_fichas || c.pode_gerir || c.pode_aplicar)
  const pedir = (c, treino) => imtTudo(() => db.rpc('socio_fichas_lista', { p_instrumento: c.id, p_campanha: null, p_status: null, p_treino: treino }))
  const r = await Promise.all(pode.flatMap(c => [false, ...(c.pode_gerir || c.pode_aplicar ? [true] : [])].map(async t => { const x = await pedir(c, t); return { c, error: x.error, data: (x.data || []).map(f => ({ ...f, inst: c.id })) } })))
  const falhou = r.find(x => x.error)
  if (falhou) { T.erro(`As fichas não carregaram. Atualize a página. ${esc(socErro(falhou.error).message)}`); return }
  SOC.fichas = r.flatMap(x => x.data)
  const cheia = r.find(x => x.data.length >= SOC_MAX_FICHAS), aviso = document.getElementById('soc-corte')
  if (aviso) aviso.remove()
  if (cheia) document.getElementById('soc-fichas').insertAdjacentHTML('afterbegin', `<p class="alert alert-warning" id="soc-corte">${esc(cheia.c.codigo)} tem mais fichas do que cabem aqui: aparecem as ${SOC_MAX_FICHAS} mais recentes.</p>`)
  T.desenhar(item)
}
// Uma leitura só, mesmo pedida duas vezes (a troca de aba e o botão que leva até ela)
const socFichasGarantir = () => SOC.fichas ? null : SOC.lendo || (SOC.lendo = socFichasCarregar().finally(() => { SOC.lendo = null }))
// Vai para a aba já recortada (questionário, campanha, situação)
async function socVerFichas(filtro) {
  if (!(await SOC.abas.ir('fichas'))) return
  await socFichasGarantir()
  if (SOC.fichas) SOC.T.fichas.filtrar(filtro)
}

// ── Ficha ───────────────────────────────────────────────────────────
function socFichaPasso(d) {
  const f = d.ficha, l = socFichaConf(d.linha)
  if (f.treino || !d.pode_gerir) return f.status === 'devolvida' && f.motivo_devolucao ? { texto: `Devolvida: ${f.motivo_devolucao}` } : null
  if (f.status === 'enviada') return { texto: l.length ? `Antes de validar: ${l.join(', ')}. Validada, a ficha entra nos números.` : 'Nada a conferir pelo sistema. Validada, a ficha entra nos números.', acao: 'validar', rotulo: 'Validar a ficha' }
  return f.status === 'devolvida' ? { texto: `Com quem entrevistou, para corrigir no app. Motivo: ${f.motivo_devolucao || 'não informado'}` } : null
}
function socFichaCorpo(d) {
  const f = d.ficha, est = (d.questionario || {}).estrutura || {}, i = d.identificacao, g = d.pode_gerir && !f.treino
  const alertas = (f.alertas || []).filter(a => a.tipo !== 'comunidade_nova').map(a => `<li>${esc(SocioRegras.descreverAlerta(a, est))}</li>`).join('')
  const outras = !g ? '' : (['enviada', 'validada'].includes(f.status) ? cadBtn('devolver', 'Devolver ao entrevistador') : '') + (['enviada', 'devolvida'].includes(f.status) ? cadBtn('descartar', 'Descartar') : '')
  const entrevista = imtDl([['Feita em', esc(formatData(f.dt_entrevista))], ['Enviada em', esc(imtDataHora(f.enviado_em) + (f.usou_carencia ? ', depois do prazo' : ''))], ['Entrevistador', esc(d.entrevistador_nome || 'Não identificado')], ['Questionário', esc(`${socQ(f.instrumento_id).codigo || ''}, versão ${d.questionario.versao}`)], ['Campanha', esc(d.campanha_nome || 'Treino')],
    ['Município', esc(d.municipio_nome || 'Não informado')], ['UC', esc(d.uc_nome || '')], ['Comunidade', esc(d.comunidade_nome || (f.comunidade_nova ? `${f.comunidade_nova} (nome escrito em campo)` : ''))], ['Validada', f.status === 'validada' && f.validado_em ? esc(`${imtDataHora(f.validado_em)}, ${d.validado_por_nome || ''}`) : '']])
  const quem = f.identificacao_apagada_em ? `<p class="imt-nota imt-nota-1">Nome, lugar e fotos foram apagados em ${esc(formatData(f.identificacao_apagada_em.slice(0, 10)))}: o prazo de guarda venceu. As respostas continuam.</p>`
    : i ? imtDl([['Nome', esc(i.entrevistado_nome || 'Não informado')], ['Lugar', i.lat == null ? 'Não registrado' : `<a class="imt-link" href="https://www.google.com/maps?q=${encodeURIComponent(i.lat + ',' + i.lon)}" target="_blank" rel="noopener noreferrer">Ver no mapa</a>${i.gps_precisao_m != null ? ` <span class="imt-meta">erro de ${Math.round(i.gps_precisao_m)} m</span>` : ''}`], ['Referência', esc(i.obs_localizacao || '')]])
    : '<p class="imt-nota imt-nota-1">Nome, lugar e fotos só aparecem para o gestor e para quem entrevistou.</p>'
  const hist = (d.historico || []).map(h => `<li class="imt-ev"><span class="imt-ev-quando">${esc(imtDataHora(h.em))} · ${esc(h.por_nome || 'sistema')}</span><p class="imt-ev-txt">${esc(h.status_para === 'enviada' ? 'Chegou do campo' : socFichaUma(h.status_para))}${h.motivo ? `: ${esc(h.motivo)}` : ''}</p></li>`).join('')
  return `<div class="imt-resto">${socRespostas(d)}</div>
    <div class="imt-lado">${socSemCom({ ...f, comunidade_nome: d.comunidade_nome }) ? imtSec('Comunidade', `<p class="imt-nota imt-nota-1">O entrevistador escreveu <b>${esc(f.comunidade_nova)}</b>, que não estava na lista.</p>${g && f.status !== 'descartada' ? `<div class="imt-docs">${cadBtn('comunidade', 'Ligar à comunidade certa')}</div>` : ''}`) : ''}
      ${alertas ? imtSec('Para conferir', `<ul class="soc-pend">${alertas}</ul>`) : ''}${imtSec('Entrevista', entrevista)}${imtSec('Quem respondeu', quem)}
      ${d.fotos && d.fotos.length ? imtSec('Fotos', imtFotos(d.fotos.map(x => [(SOC_TEMA[x.tema] || x.tema) + (x.legenda ? `: ${x.legenda}` : ''), x.arquivo_url]))) : d.fotos && !f.fotos_autorizadas && f.aceitou_participar ? imtSec('Fotos', '<p class="imt-nota imt-nota-1">A pessoa não autorizou fotos.</p>') : ''}
      ${hist ? imtSec('Andamento', `<ol class="imt-evs">${hist}</ol>`) : ''}${outras ? imtSec('Outras ações', `<div class="imt-docs imt-nota-1">${outras}</div>`) : ''}</div>`
}

// ── Respostas ───────────────────────────────────────────────────────
const socRotOp = (p, v) => { const o = (p.opcoes || []).find(x => x.v === v); return o ? o.r : v }
const socVazio = v => v === undefined || v === null || v === ''
function socValor(p, v, outro) {
  if (v === SocioRegras.NR) return '<em>Não respondeu</em>'
  const um = x => typeof x === 'boolean' ? (x ? 'Sim' : 'Não') : esc(p.opcoes ? socRotOp(p, x) : x) + (x === 'outro' && outro ? `: ${esc(outro)}` : '')
  return Array.isArray(v) ? v.map(um).join('<br>') : um(v)
}
function socRespostas(d) {
  const f = d.ficha, est = (d.questionario || {}).estrutura || {}, resp = f.respostas || {}
  if (!f.aceitou_participar) return imtSec('Respostas', '<p class="imt-nota imt-nota-1">A pessoa não aceitou participar. A ficha registra só a visita.</p>')
  let vale
  try { vale = new Set(SocioRegras.aplicaveis(est, resp)) } catch (_) { vale = new Set(Object.keys(resp)) }
  return (est.blocos || []).map(b => {
    const ps = b.perguntas || [], fora = ps.filter(p => p.tipo !== 'tabela' && !vale.has(p.chave)).length
    const linhas = ps.map(p => {
      const rot = `<dt>${esc(SocioRegras.numero(p))}. ${esc(p.texto)}</dt>`
      if (p.tipo === 'tabela') return `<div class="soc-r soc-r-larga">${rot}<dd>${socTabela(d, est)}</dd></div>`
      if (!vale.has(p.chave)) return ''
      return `<div class="soc-r">${rot}<dd>${socVazio(resp[p.chave]) ? '<span class="imt-erro">Em branco</span>' : socValor(p, resp[p.chave], resp[p.chave + '_outro'])}${p.derivada ? '<span class="imt-meta soc-calc">calculada pelo app</span>' : ''}</dd></div>`
    }).join('')
    return imtSec(b.titulo || b.id, `<dl class="soc-resp">${linhas}</dl>${fora ? `<p class="imt-nota">${fora === 1 ? 'Uma pergunta não se aplicava' : `${fora} perguntas não se aplicavam`} a esta entrevista.</p>` : ''}`)
  }).join('')
}
function socTabela(d, est) {
  const l = est.lista, ident = Object.fromEntries((((d.identificacao || {}).linhas) || []).map(x => [x.ordem, x]))
  if (!l) return ''
  const cols = (l.colunas || []).filter(c => !c.identificacao || d.ve_identificacao), linhas = [...(d.ficha.linhas || [])].sort((a, b) => a.ordem - b.ordem)
  if (!linhas.length) return 'Lista vazia'
  return `<div class="table-wrap cad-tabela"><table><thead><tr><th>Nº</th>${cols.map(c => `<th>${esc(c.rotulo || c.chave)}</th>`).join('')}</tr></thead><tbody>${linhas.map(m => { const r = { ...m, ...ident[m.ordem] }; return `<tr><td>${esc(m.ordem)}${m.e_entrevistado ? ' (entrevistado)' : ''}</td>${cols.map(c => `<td>${socVazio(r[c.chave]) ? '—' : socValor(c, r[c.chave])}</td>`).join('')}</tr>` }).join('')}</tbody></table></div>`
}

// ── Ações ───────────────────────────────────────────────────────────
async function socFichaAcao(acao, d, botao) {
  const T = SOC.T.fichas, f = d.ficha, mudar = (status, motivo) => socRpc('socio_mudar_status', { p_ficha_id: f.id, p_status: status, p_motivo: motivo || null })
  const seguir = () => socCarregar(imtSeguinte(T, f.id))
  if (acao === 'validar') {
    const n = d.linha.n_pendentes
    if (n && !(await sigucConfirmar({ titulo: 'Validar com pergunta em branco?', texto: `${n === 1 ? 'Uma pergunta ficou' : `${n} perguntas ficaram`} sem resposta. Se faltou perguntar, devolva a quem entrevistou.`, ok: 'Validar assim mesmo' }))) return
    if (await imtGravar(botao, () => mudar('validada'), 'Ficha validada.')) seguir()
  } else if (acao === 'devolver' || acao === 'descartar') {
    const dev = acao === 'devolver'
    cadAbrir({ T, titulo: dev ? 'Devolver ao entrevistador' : 'Descartar a ficha', dentro: true, pref: 'sf', rotulo: dev ? 'Devolver' : 'Descartar', perigo: !dev, certo: dev ? 'Ficha devolvida. Quem entrevistou recebe o motivo.' : 'Ficha descartada.',
      antes: dev ? '' : '<p>Sai dos números e não volta. Use para entrevista repetida ou feita por engano.</p>', campos: [{ k: 'motivo', r: dev ? 'O que precisa corrigir' : 'Motivo', t: 'area', obr: true, confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }],
      gravar: x => mudar(dev ? 'devolvida' : 'descartada', x.motivo), fim: seguir })
  } else if (acao === 'comunidade') socFichaCom(d)
}
// Liga a uma comunidade do cadastro ou cadastra a que o entrevistador escreveu, num passo só
function socFichaCom(d) {
  const f = d.ficha, l = SOC.coms.filter(m => m.ativo && (!f.cd_mun || m.cd_mun === f.cd_mun)), igual = l.find(m => imtNorm(m.nome) === imtNorm(f.comunidade_nova))
  const nova = !igual && f.cd_mun ? [['nova', `Cadastrar “${f.comunidade_nova}”`]] : []
  if (!l.length && !nova.length) { toast('A ficha não diz o município, e não há comunidade cadastrada. Cadastre a comunidade primeiro.', 'warning'); return }
  cadAbrir({ T: SOC.T.fichas, titulo: 'Ligar à comunidade', dentro: true, pref: 'sf', rotulo: 'Ligar', certo: 'Ficha ligada à comunidade.', antes: `<p>Escrito em campo: <b>${esc(f.comunidade_nova)}</b></p>`,
    campos: [{ k: 'com', r: 'Comunidade', t: 'escolha', obr: true, novo: igual ? igual.id : null, ops: [...nova, ...l.map(m => [m.id, m.nome])], dica: `Do município ${d.municipio_nome || 'informado'}. Confira se não é a mesma com outra escrita.` }],
    gravar: async x => {
      let id = x.com
      if (id === 'nova') { const r = await socRpc('socio_salvar_comunidade', { p_nome: f.comunidade_nova, p_cd_mun: f.cd_mun, p_uc_id: f.uc_id || null }); if (r.error) return r; id = r.data }
      return socRpc('socio_vincular_comunidade', { p_ficha: f.id, p_comunidade: id })
    }, fim: () => socCarregar(f.id) })
}
