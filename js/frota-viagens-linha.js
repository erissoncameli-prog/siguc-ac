// Frota — linha do tempo da Agenda de Viagens: 30 dias a partir de hoje, uma faixa por veículo. Usa a mesma lista da tela
// (FVG.lista); clicar numa barra abre a viagem na aba Viagens.

const FVL = { modo: 'todos', veiculo: '', busca: '', situacao: '', dica: null }
const FVL_DIAS = 30
const FVL_MODOS = { todos: 'Todos os veículos', um: 'Um veículo', divididas: 'Viagens divididas' }
// Cor = situação (dado, igual nos dois temas). Texto branco por cima: todas passam de 4,5:1.
const FVL_COR = { solicitada: '#B45309', aprovada: '#2563A8', em_andamento: '#7C3AED', concluida: '#047857' }
const fvlCor = v => FVL_COR[fvStatus(v)] || '#5B6472'
const fvlFora = v => !FVL_COR[fvStatus(v)]     // recusada, cancelada, não realizada: barra listrada

function fvlJanela(agora = new Date()) {
  const ini = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  return { ini, fim: new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + FVL_DIAS) }
}
// Lugar da barra, em % da janela
function fvlLugar(de, ate, { ini, fim }) {
  const t = fim - ini, a = Math.max(new Date(de), ini), b = Math.min(new Date(ate), fim)
  return { esq: Math.max(0, (a - ini) / t * 100), larg: Math.max(1.2, (b - a) / t * 100) }
}

// Barras que se cruzam vão em andares diferentes: as partes de uma viagem dividida têm as mesmas datas e ficavam uma sobre a outra.
function fvlAndares(viagens) {
  const fins = []
  return [...viagens].sort((a, b) => new Date(a.data_saida_prevista) - new Date(b.data_saida_prevista)).map(v => {
    let i = fins.findIndex(f => f <= new Date(v.data_saida_prevista))
    if (i < 0) i = fins.length
    fins[i] = new Date(v.data_retorno_prevista)
    return { v, andar: i }
  })
}

function fvlDesenhar() {
  const raiz = document.getElementById('fvg-linha'), jan = fvlJanela()
  if (!document.getElementById('fvl-modos')) {
    raiz.innerHTML = `<div class="frota-tl-modos" id="fvl-modos"><div class="frm-chips" role="group" aria-label="O que mostrar">${Object.entries(FVL_MODOS).map(([k, r]) => `<button type="button" class="mesa-chip" data-fvl-modo="${k}">${r}</button>`).join('')}</div>
        <select class="form-control" id="fvl-veiculo" aria-label="Qual veículo" hidden></select>
        <input type="search" class="form-control" id="fvl-busca" placeholder="Buscar destino ou pessoa…" aria-label="Buscar na linha do tempo">
        <select class="form-control" id="fvl-situacao" aria-label="Situação"><option value="">Todas as situações</option>${Object.entries(FV_STATUS_LABEL).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></div>
      <div class="frota-tl-wrap" tabindex="0" role="region" aria-label="Linha do tempo de 30 dias"><div class="frota-tl-largo" id="fvl-corpo"></div></div>
      <p class="frota-tl-legenda">${Object.entries(FVL_COR).map(([k, c]) => `<span><i style="background:${c}"></i>${FV_STATUS_LABEL[k]}</span>`).join('')}<span><i class="fora"></i>Não aconteceu</span></p>`
    raiz.querySelector('.frm-chips').addEventListener('click', ev => { const b = ev.target.closest('[data-fvl-modo]'); if (b) { FVL.modo = b.dataset.fvlModo; fvlDesenhar() } })
    raiz.addEventListener('input', ev => { const k = ev.target.id.replace('fvl-', ''); if (k in FVL) { FVL[k] = ev.target.value; fvlDesenhar() } })
    const corpo = document.getElementById('fvl-corpo')
    corpo.addEventListener('click', async ev => { const b = ev.target.closest('[data-v]'); if (!b) return; fvlDica(); if (await FVG.abas.ir('lista') !== false) FVG.tela.abrir(b.dataset.v) })
    for (const [liga, desliga] of [['mouseover', 'mouseout'], ['focusin', 'focusout']]) {
      corpo.addEventListener(liga, ev => { const b = ev.target.closest('[data-v]'); if (b) fvlDica(b) })
      corpo.addEventListener(desliga, () => fvlDica())
    }
  }
  raiz.querySelectorAll('[data-fvl-modo]').forEach(b => { const on = b.dataset.fvlModo === FVL.modo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) })
  const sel = document.getElementById('fvl-veiculo')
  sel.hidden = FVL.modo !== 'um'
  if (!FVL.veiculo && FVG.veiculos.length) FVL.veiculo = FVG.veiculos[0].id
  sel.innerHTML = FVG.veiculos.map(x => `<option value="${esc(x.id)}"${x.id === FVL.veiculo ? ' selected' : ''}>${esc(x.placa)} · ${esc(x.modelo)}</option>`).join('')

  const q = imtNorm(FVL.busca).trim()
  const viagens = FVG.lista.filter(v => new Date(v.data_saida_prevista) < jan.fim && new Date(v.data_retorno_prevista) >= jan.ini
    && (!FVL.situacao || fvStatus(v) === FVL.situacao) && (!q || imtNorm(fvgDef.texto(v)).includes(q)))
  const dias = Array.from({ length: FVL_DIAS }, (_, i) => new Date(jan.ini.getFullYear(), jan.ini.getMonth(), jan.ini.getDate() + i))
  const cab = `<div class="frota-tl-head"><div class="frota-tl-head-label">${FVL.modo === 'divididas' ? 'Viagem' : 'Veículo'}</div><div class="frota-tl-head-days">${dias.map((d, i) =>
    `<div class="frota-tl-day${[0, 6].includes(d.getDay()) ? ' finde' : ''}${i ? '' : ' hoje'}">${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</div>`).join('')}</div></div>`

  let linhas = [], sobra = ''
  if (FVL.modo === 'divididas') {
    const g = new Map()
    for (const v of viagens) { const k = v.viagem_pai_id || v.id; g.set(k, [...(g.get(k) || []), v]) }
    linhas = [...g.values()].filter(l => l.length > 1).map(l => ({ titulo: frmViagem(l[0]), sub: `${l.length} veículos · ${l[0].solicitante_nome || ''}`, viagens: l }))
  } else {
    const dos = FVL.modo === 'um' ? FVG.veiculos.filter(x => x.id === FVL.veiculo) : FVG.veiculos
    const todas = dos.map(x => ({ titulo: x.modelo, sub: x.placa, viagens: viagens.filter(v => v.veiculo_id === x.id) }))
    linhas = FVL.modo === 'um' ? todas : todas.filter(l => l.viagens.length)
    const livres = FVL.modo === 'todos' && !q && !FVL.situacao ? todas.filter(l => !l.viagens.length) : []
    if (livres.length && linhas.length) sobra = `<p class="frota-tl-empty">Sem viagem nos próximos 30 dias: ${livres.map(l => esc(`${l.titulo} (${l.sub})`)).join(', ')}.</p>`
  }
  const barra = ({ v, andar }) => {
    const { esq, larg } = fvlLugar(v.data_saida_prevista, v.data_retorno_prevista, jan)
    return `<button type="button" class="frota-tl-bar${fvlFora(v) ? ' fora' : ''}" data-v="${esc(v.id)}" data-grupo="${esc(v.viagem_pai_id || v.id)}" style="top:${9 + andar * 42}px;left:${esq}%;width:${larg}%;background-color:${fvlCor(v)}" aria-label="${esc(`${frmViagem(v)}, ${fvLabel(v)}, ${frmPeriodo(v)}`)}">${esc(FVL.modo === 'divididas' ? v.veiculo_placa || 'Sem veículo' : v.cidade_destino || v.destino)}</button>`
  }
  const agora = (Date.now() - jan.ini) / (jan.fim - jan.ini) * 100
  document.getElementById('fvl-corpo').innerHTML = cab + (linhas.length ? linhas.map(l => {
    const b = fvlAndares(l.viagens)
    return `<div class="frota-tl-row" style="min-height:${12 + 42 * Math.max(1, ...b.map(x => x.andar + 1))}px"><div class="frota-tl-row-label"><strong>${esc(l.titulo)}</strong><span>${esc(l.sub)}</span></div>
      <div class="frota-tl-lane${b.length ? '' : ' vazia'}"><div class="frota-tl-now" style="left:${agora}%"></div>${b.map(barra).join('')}</div></div>`
  }).join('')
    : `<p class="frota-tl-empty">${FVL.modo === 'divididas' ? 'Nenhuma viagem dividida em mais de um veículo nos próximos 30 dias.' : q || FVL.situacao ? 'Nenhuma viagem com esses filtros.' : 'Nenhuma viagem com veículo nos próximos 30 dias.'}</p>`) + sobra
}

// Dica sobre a barra; as outras partes da mesma viagem ficam em destaque.
function fvlDica(b) {
  document.querySelectorAll('.frota-tl-bar').forEach(x => { const par = b && x.dataset.grupo === b.dataset.grupo; x.classList.toggle('dim', !!b && !par); x.classList.toggle('realce', !!par && x !== b) })
  if (!b) { if (FVL.dica) FVL.dica.classList.remove('show'); return }
  const v = FVG.lista.find(x => x.id === b.dataset.v)
  if (!v) return
  if (!FVL.dica) { FVL.dica = document.createElement('div'); FVL.dica.className = 'frota-tl-tip'; FVL.dica.setAttribute('aria-hidden', 'true'); document.body.appendChild(FVL.dica) }
  FVL.dica.innerHTML = `<strong>${esc(frmViagem(v))}</strong>${[fvLabel(v), frmPeriodo(v), v.veiculo_placa ? frmVeiculo(v) : '', v.motorista_nome, v.passageiros ? imtQtd(v.passageiros, 'pessoa', 'pessoas') : ''].filter(Boolean).map(t => `<br>${esc(t)}`).join('')}`
  const r = b.getBoundingClientRect()
  FVL.dica.style.left = Math.max(8, Math.min(innerWidth - 270, r.left)) + 'px'
  FVL.dica.style.top = r.bottom + 8 + 'px'
  requestAnimationFrame(() => FVL.dica.classList.add('show'))
}

if (typeof module !== 'undefined') module.exports = { fvlJanela, fvlLugar, fvlAndares }
