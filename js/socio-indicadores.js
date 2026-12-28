// Diagnóstico Socioeconômico, mesa: os números das fichas validadas e a planilha. Prefixo soc.
// Os números vêm PRONTOS de socio_indicadores: só validadas, sem treino, e nada por pergunta abaixo de 5 fichas no recorte.
// Quem corta é o banco; a tela nunca recalcula nem completa o que veio vazio. Texto livre não aparece aqui.
// socio_exportar devolve as fichas já filtradas para quem pede e registra a exportação na mesma chamada.

const socFmt = (n, casas = 1) => n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas })
const socPct = (n, base) => base ? Math.round((n / base) * 1000) / 10 : 0

// O valor é texto na página (lido por leitor de tela e copiável); a barra só ajuda a comparar.
const socBarras = (l, base) => `<ul class="soc-barras">${l.map(o => `<li><span>${esc(o.r)}</span><progress max="100" value="${socPct(o.n, base)}" aria-hidden="true"></progress><b>${socFmt(o.n, 0)} · ${socFmt(socPct(o.n, base))}%</b></li>`).join('')}</ul>`
const socEstat = e => !e ? '<p class="imt-nota imt-nota-1">Nenhum número informado.</p>' : imtDl([['Média', socFmt(e.media, 2)], ['Valor do meio', `${socFmt(e.mediana, 2)} <span class="imt-meta">metade está abaixo</span>`], ['Faixa comum', `${socFmt(e.q1, 2)} a ${socFmt(e.q3, 2)} <span class="imt-meta">a metade do centro</span>`]])

function socPergunta(p) {
  const num = p.rotulo || p.n, pe = `${imtQtd(p.n_respostas, 'respondeu', 'responderam')}${p.n_nr ? `, ${p.n_nr} ${p.n_nr === 1 ? 'preferiu' : 'preferiram'} não responder` : ''}${p.tipo === 'multipla' ? '. Dava para marcar mais de uma: a soma passa de 100%' : ''}.`
  const corpo = p.opcoes ? socBarras(p.opcoes, p.n_respostas) : p.estat !== undefined ? socEstat(p.estat) : '<p class="imt-nota imt-nota-1">Resposta escrita: não aparece aqui, porque pode identificar a pessoa. Leia nas fichas.</p>'
  return `<article class="card soc-num"><h4>${num == null ? '' : `${esc(num)}. `}${esc(p.texto)}</h4>${corpo}<p class="imt-nota">${pe}</p></article>`
}

let socVezNum = 0
async function socNumeros() {
  const cx = document.getElementById('soc-numeros'), pode = SOC.cat.filter(c => c.pode_ver && c.versao_publicada), pedido = imtLerEndereco().quest
  if (!pode.length) { cx.innerHTML = '<p class="imt-vazio">Nenhum questionário publicado para você ver os números ainda.</p>'; return }
  if (!SOC.num || !pode.some(c => c.id === SOC.num.quest)) SOC.num = { quest: (pode.find(c => c.id === pedido) || pode[0]).id }
  const f = SOC.num, c = socQ(f.quest), camps = socCamps(c.id), minha = ++socVezNum
  if (f.campanha && !camps.some(k => k.id === f.campanha)) f.campanha = ''
  imtEndereco({ quest: SOC.abas.atual === 'numeros' && pode.length > 1 ? f.quest : '' })
  const sel = (k, r, ops, todos) => `<div><label class="imt-rot" for="sn-${k}">${r}</label><select class="form-control" id="sn-${k}" data-sn="${k}">${todos ? `<option value="">${todos}</option>` : ''}${ops.map(([v, t]) => `<option value="${esc(v)}"${f[k] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`
  const foco = document.activeElement && document.activeElement.id
  cx.innerHTML = `<div class="card soc-filtros">${pode.length > 1 ? sel('quest', 'Questionário', pode.map(x => [x.id, `${x.codigo} · ${x.titulo}`])) : ''}${sel('campanha', 'Campanha', camps.map(k => [k.id, k.nome]), 'Todas')}${sel('cd_mun', 'Município', socMuns(), 'Todos')}${sel('uc', 'Unidade de Conservação', socUcs(), 'Todas')}</div><div id="sn-corpo" aria-live="polite">${skeletonBlocoHTML(6)}</div>`
  cx.querySelectorAll('[data-sn]').forEach(s => s.addEventListener('change', () => { SOC.num = s.dataset.sn === 'quest' ? { quest: s.value } : { ...f, [s.dataset.sn]: s.value }; socNumeros() }))
  if (/^sn-/.test(foco || '') && document.getElementById(foco)) document.getElementById(foco).focus()
  const { data: d, error } = await socRpc('socio_indicadores', { p_instrumento: c.id, p_campanha: f.campanha || null, p_cd_mun: f.cd_mun || null, p_uc: f.uc || null })
  if (minha !== socVezNum) return   // trocou o filtro enquanto esperava
  const corpo = document.getElementById('sn-corpo')
  if (error || !d) { corpo.innerHTML = `<p class="imt-vazio">Os números não carregaram. ${esc(error ? error.message : '')}</p>`; return }
  corpo.innerHTML = socNumerosHTML(c, d, f)
  const exp = document.getElementById('sn-exportar')
  if (exp) exp.addEventListener('click', () => socExportar(c, exp))
}
function socNumerosHTML(c, d, f) {
  const min = d.minimo || 5, kpi = (n, r) => `<div class="kpi-card neutro"><div class="kpi-label">${r}</div><div class="kpi-valor">${socFmt(n, 0)}</div></div>`
  const muns = !f.cd_mun && (d.por_municipio || []).length ? `<section class="soc-bloco"><h3>Fichas por município</h3><article class="card soc-num">${socBarras(d.por_municipio.map(m => ({ r: m.nome, n: m.n })), d.n_fichas)}<p class="imt-nota">Município com menos de ${min} fichas entra em “Outros municípios”.</p></article></section>` : ''
  let corpo
  if (d.suprimido) corpo = `<p class="card soc-num">${d.n_fichas ? `<b>Menos de ${min} fichas validadas aqui.</b> As respostas ficam escondidas para ninguém ser identificado. Escolha um recorte maior ou valide mais fichas.` : '<b>Nenhuma ficha validada aqui ainda.</b> Os números aparecem depois da conferência.'}</p>`
  else {
    const blocos = [...new Set((d.perguntas || []).map(p => p.bloco))]
    corpo = blocos.map(b => `<section class="soc-bloco"><h3>${esc(b)}</h3><div class="soc-grade">${d.perguntas.filter(p => p.bloco === b).map(socPergunta).join('')}</div></section>`).join('')
      + (d.lista ? `<section class="soc-bloco"><h3>${esc(d.lista.titulo)} (${imtQtd(d.lista.n_linhas, 'linha', 'linhas')})</h3><div class="soc-grade">${d.lista.colunas.map(k => `<article class="card soc-num"><h4>${esc(k.rotulo)}</h4>${k.opcoes ? socBarras(k.opcoes, d.lista.n_linhas) : socEstat(k.estat)}</article>`).join('')}</div></section>` : '')
  }
  const planilha = !(c.pode_ler_fichas || c.pode_gerir) ? '' : `<section class="soc-bloco"><h3>Levar para uma planilha</h3><div class="card soc-num"><p>Uma linha por ficha validada${f.campanha ? ', da campanha escolhida' : ''}. ${f.cd_mun || f.uc ? 'O município e a UC escolhidos acima <b>não</b> recortam a planilha: ela sai com todos. ' : ''}${c.pode_gerir ? '' : 'Sai sem nome, sem lugar e sem as respostas escritas. '}A exportação fica registrada com o seu nome.</p>
    ${c.pode_gerir ? '<label class="imt-check"><input type="checkbox" id="sn-ident"> <span>Incluir nome e lugar de quem respondeu</span></label>' : ''}<div class="imt-docs"><button type="button" class="btn btn-secondary" id="sn-exportar">${bico('download')} Baixar a planilha</button></div></div></section>`
  return `<div class="soc-kpis">${kpi(d.n_fichas, 'fichas validadas')}${kpi(d.n_recusas, 'não aceitaram participar')}${kpi(d.n_aguardando, 'esperando validação, fora dos números')}</div>${muns}${corpo}${planilha}<p class="imt-nota">Perguntas da versão ${esc(d.versao_referencia ?? '—')}. Só fichas validadas, sem as de treino.</p>`
}

// ── Planilha ────────────────────────────────────────────────────────
let _socExcel = null
function socCarregarExcel() {
  if (window.ExcelJS) return Promise.resolve()
  if (_socExcel) return _socExcel
  _socExcel = new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = '../js/vendor/exceljs-4.4.0.bare.min.js'
    s.onload = res
    s.onerror = () => { _socExcel = null; rej(new Error('Não foi possível carregar a biblioteca da planilha.')) }
    document.head.appendChild(s)
  })
  return _socExcel
}

// valor de uma resposta como texto de planilha (rótulo da opção, nunca o código)
function socCelula(p, v) {
  if (v === undefined || v === null) return ''
  if (v === '_nr') return 'Não respondeu'
  const rot = x => { const o = (p.opcoes || []).find(y => y.v === x); return o ? o.r : x }
  if (Array.isArray(v)) return v.map(rot).join('; ')
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  return p.opcoes ? rot(v) : v
}

// colunas da aba Fichas a partir da estrutura (pergunta de texto livre
// fica de fora quando o banco a omitiu — o leitor não recebe)
function socColunas(dados) {
  const omit = new Set(dados.colunas_omitidas || [])
  const fixas = [['codigo', 'Código'], ['campanha', 'Campanha'], ['versao', 'Versão'], ['dt_entrevista', 'Data da entrevista'],
    ['municipio', 'Município'], ['uc', 'UC'], ['comunidade', 'Comunidade']]
  if ((dados.fichas || []).some(f => f.entrevistador)) fixas.push(['entrevistador', 'Entrevistador'])
  fixas.push(['aceitou_participar', 'Aceitou participar'], ['validado_em', 'Validada em'])
  if (dados.identificada) fixas.push(['entrevistado_nome', 'Entrevistado'], ['lat', 'Latitude'], ['lon', 'Longitude'])
  const cols = fixas.map(([k, r]) => ({ cab: r, valor: f => k === 'aceitou_participar' ? (f[k] ? 'Sim' : 'Não') : (f[k] ?? '') }))
  ;((dados.estrutura || {}).blocos || []).forEach(b => (b.perguntas || []).forEach(p => {
    if (p.tipo === 'tabela' || omit.has(p.chave)) return
    const num = p.rotulo || p.n
    cols.push({ cab: `P${num} ${p.texto}`, valor: f => socCelula(p, (f.respostas || {})[p.chave]) })
    if (!dados.sem_texto && (p.opcoes || []).some(o => o.v === 'outro'))
      cols.push({ cab: `P${num} (outro, qual)`, valor: f => (f.respostas || {})[p.chave + '_outro'] || '' })
  }))
  return cols
}

async function socExportar(c, botao) {
  const f = SOC.num, ident = !!(document.getElementById('sn-ident') || {}).checked
  if (ident && !(await sigucConfirmar({ titulo: 'Exportar com nome e lugar?', texto: 'A planilha vai identificar quem respondeu. Guarde em lugar restrito e não mande por e-mail.', ok: 'Exportar assim', perigo: true }))) return
  const pronto = btnEspera(botao)
  try {
    const [r] = await Promise.all([socRpc('socio_exportar', { p_instrumento: c.id, p_campanha: f.campanha || null, p_identificada: ident }), socCarregarExcel()])
    if (r.error) throw r.error
    const dados = r.data
    if (!dados.n_fichas) { toast('Nenhuma ficha validada para exportar neste recorte.', 'warning'); return }
    const wb = new window.ExcelJS.Workbook()
    wb.creator = 'SIGUC-AC'
    const cabecalho = ws => {
      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2D6A4F' } }
      ws.views = [{ state: 'frozen', ySplit: 1 }]
    }
    const cols = socColunas(dados)
    const ws = wb.addWorksheet('Fichas')
    ws.addRow(cols.map(x => x.cab))
    dados.fichas.forEach(f => ws.addRow(cols.map(x => x.valor(f))))
    cols.forEach((_, i) => { ws.getColumn(i + 1).width = i < 10 ? 18 : 28 })
    cabecalho(ws)

    const lista = (dados.estrutura || {}).lista
    if (lista && (dados.linhas || []).length) {
      const omit = new Set(dados.colunas_omitidas || [])
      const lc = (lista.colunas || []).filter(col => !omit.has(col.chave) && (dados.identificada || !col.identificacao))
      const wl = wb.addWorksheet(String(lista.titulo || 'Lista').slice(0, 31).replace(/[\\/?*[\]:]/g, ' '))
      wl.addRow(['Código da ficha', 'Linha', ...(lista.marca_entrevistado ? ['É o entrevistado'] : []), ...lc.map(col => col.rotulo || col.chave)])
      dados.linhas.forEach(l => wl.addRow([l.codigo, l.ordem, ...(lista.marca_entrevistado ? [l.e_entrevistado ? 'Sim' : ''] : []),
        ...lc.map(col => socCelula(col, l[col.chave]))]))
      cabecalho(wl)
    }

    const camp = SOC.camps.find(k => k.id === f.campanha)
    const wsob = wb.addWorksheet('Sobre')
    ;[['Questionário', `${c.codigo} — ${c.titulo}`], ['Departamento', `${c.departamento_sigla} — ${c.departamento_nome}`],
      ['Campanha', camp ? camp.nome : 'Todas'], ['Fichas', dados.n_fichas], ['Gerado em', imtDataHora(dados.gerado_em)],
      ['Registro da exportação', dados.exportacao_id],
      ['Identificação', dados.identificada ? 'INCLUÍDA — guardar em local restrito' : 'Não incluída'],
      ['Texto livre', dados.sem_texto ? 'Não incluído (acesso de leitura)' : 'Incluído'],
      ['Só entram', 'Fichas validadas, fora do treino'],
      ['"Não respondeu"', 'a pessoa preferiu não responder; célula vazia = a pergunta não se aplicava ou ficou em branco'],
    ].forEach(r => wsob.addRow(r))
    wsob.getColumn(1).width = 24; wsob.getColumn(2).width = 80; wsob.getColumn(1).font = { bold: true }

    const buf = await wb.xlsx.writeBuffer()
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${c.codigo}_fichas${camp ? '_' + camp.nome.replace(/[^\w-]+/g, '_').slice(0, 40) : ''}${dados.identificada ? '_IDENTIFICADA' : ''}.xlsx`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    toast(`Planilha com ${dados.n_fichas} fichas gerada.`, 'success')
  } catch (e) { toast('A planilha não foi gerada. ' + (e.message || e), 'error') } finally { pronto() }
}
