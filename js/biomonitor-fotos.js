// ── Biomonitor · Fotos do app nos relatórios (prefixo bfo) ──────────────
// Fonte única: o banco (bio_fotos_temporada, migration 445) escolhe as fotos pelos filtros do relatório e junta as repetidas; aqui
// elas são desenhadas, tiradas a pedido da pessoa e preparadas para o papel e o PDF. O arquivo é privado: js/fotos-privadas.js
// pede a autorização na hora. Usado por Relatórios, Relatório Científico, ficha do ninho (PDF) e o painel do ninho no mapa.
// "Tirar" vale para os relatórios do Biomonitor NESTE computador: nada é apagado, nem do banco nem do arquivo.
const BFO_ETAPA = { encontro: 'Encontro do ninho', transferencia: 'Transferência', visita: 'Visita', nascimento: 'Nascimento', bercario: 'Berçário', soltura: 'Soltura' }
const BFO_CHAVE = 'siguc_bio_fotos_fora'
let _bfo = null, _bfoAssinando = Promise.resolve()
const _bfoCaminho = url => (fotoRef(url) || {}).path || ''
const _bfoFora = () => { try { return new Set(JSON.parse(localStorage.getItem(BFO_CHAVE)) || []) } catch (_) { return new Set() } }

// { fotos, totais } ou null (sem resposta). `filtros`: os mesmos parâmetros das outras leituras do relatório.
async function bioFotosBuscar(sb, filtros) {
  const { data, error } = await sb.rpc('bio_fotos_temporada', filtros)
  if (error) console.warn('[biomonitor fotos]', error.message)
  return data || null
}

function bioFotosLegenda(f) {
  return [f.ninho && `Ninho ${f.ninho}`, f.praia || f.lugar, f.etapa === 'nascimento' && f.filhotes > 0 && (f.filhotes === 1 ? '1 filhote vivo' : `${f.filhotes} filhotes vivos`),
    f.registros > 1 && `A mesma foto está em ${formatNum(f.registros)} registros`].filter(Boolean).join(' · ')
}

// As que aparecem: sem as tiradas e, passando de `max` por etapa, espalhadas da primeira à última data.
function bioFotosEscolher(r, { etapas = null, max = 6 } = {}) {
  const fora = _bfoFora()
  return Object.keys(BFO_ETAPA).filter(e => !etapas || etapas.includes(e)).flatMap(e => {
    const l = (r?.fotos || []).filter(f => f.etapa === e && !fora.has(_bfoCaminho(f.url)))
    return l.length <= max ? l : Array.from({ length: max }, (_, i) => l[max === 1 ? 0 : Math.round(i * (l.length - 1) / (max - 1))])
  })
}

function bioFotoFigura(f, tirar) {
  const nome = `${BFO_ETAPA[f.etapa]}, ${formatData(f.data)}`, leg = bioFotosLegenda(f)
  return `<figure class="bfo-fig"><a ${fotoAttr(f.url)} target="_blank" rel="noopener" aria-label="Abrir em tamanho grande: ${esc(nome)}"><img ${fotoAttr(f.url)} alt="${esc(`${nome}. ${leg}`)}" loading="lazy"></a>
    <figcaption><b>${esc(formatData(f.data))}</b>${leg ? ` · ${esc(leg)}` : ''}${tirar ? `<button type="button" class="bfo-tirar no-print" data-bfo-tirar="${esc(_bfoCaminho(f.url))}" aria-label="Tirar do relatório: ${esc(nome)}">Tirar</button>` : ''}</figcaption></figure>`
}

function _bfoCorpo(op) {
  const fora = _bfoFora(), lista = bioFotosEscolher(_bfo, op)
  const daVez = (_bfo?.fotos || []).filter(f => !op.etapas || op.etapas.includes(f.etapa)), tiradas = daVez.filter(f => fora.has(_bfoCaminho(f.url))).length
  const total = Object.entries(_bfo?.totais || {}).reduce((s, [e, n]) => s + (!op.etapas || op.etapas.includes(e) ? n : 0), 0) - tiradas
  const grupos = Object.keys(BFO_ETAPA).map(e => [e, lista.filter(f => f.etapa === e)]).filter(([, l]) => l.length)
  return grupos.map(([e, l]) => `<h4 class="bfo-tit">${BFO_ETAPA[e]}</h4><div class="bfo-grade">${l.map(f => bioFotoFigura(f, true)).join('')}</div>`).join('') +
    (lista.length < total ? `<p class="bfo-nota">${formatNum(lista.length)} de ${formatNum(total)} fotos.</p>` : '') +
    `<div class="bfo-acoes no-print">${daVez.length - tiradas > lista.length ? '<button type="button" class="btn btn-sm btn-secondary" data-bfo-mais>Ver todas as fotos</button>' : ''}${
      tiradas ? `<button type="button" class="btn btn-sm btn-secondary" data-bfo-voltar>Voltar com ${tiradas === 1 ? 'a foto tirada' : `as ${tiradas} fotos tiradas`}</button>` : ''}
      <span>Não quer que uma foto saia? Use Tirar. Vale para os relatórios do Biomonitor neste computador, e nada é apagado.</span></div>`
}

// Bloco de fotos. Sem foto nenhuma nestas etapas = texto vazio (a seção que o chama pode sumir).
function bioFotosHTML(r, { etapas = null, max = 6 } = {}) {
  _bfo = r
  if (!(r?.fotos || []).some(f => !etapas || etapas.includes(f.etapa))) return ''
  return `<div class="bfo" data-bfo="${esc(JSON.stringify({ etapas, max }))}">${_bfoCorpo({ etapas, max })}</div>`
}

function bioFotosAssinar(raiz) { return _bfoAssinando = Promise.all([_bfoAssinando, assinarFotos(raiz || document)]).catch(() => {}) }

document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-bfo-tirar], [data-bfo-mais], [data-bfo-voltar]')
  if (!b) return
  const bloco = b.closest('.bfo'), op = JSON.parse(bloco.dataset.bfo)
  if ('bfoMais' in b.dataset) { op.max = 999; bloco.dataset.bfo = JSON.stringify(op) } else {
    const fora = _bfoFora()
    if (b.dataset.bfoTirar) fora.add(b.dataset.bfoTirar)
    else for (const f of _bfo.fotos) if (!op.etapas || op.etapas.includes(f.etapa)) fora.delete(_bfoCaminho(f.url))
    try { localStorage.setItem(BFO_CHAVE, JSON.stringify([...fora])) } catch (_) { toast('Este navegador não deixa guardar a escolha: a foto continua no relatório.', 'warning') }
  }
  document.querySelectorAll('.bfo').forEach(x => { x.innerHTML = _bfoCorpo(JSON.parse(x.dataset.bfo)) })
  bioFotosAssinar()
  const foco = bloco.querySelector('[data-bfo-tirar], [data-bfo-voltar]')
  if (foco) foco.focus()
})

// Antes de imprimir: a foto que ainda não carregou sairia em branco no papel.
async function bioFotosProntas(limite = 15000) {
  const pronta = async () => {
    await _bfoAssinando
    const imgs = [...document.querySelectorAll('.bfo-fig img')].filter(i => i.offsetParent && i.src)
    await Promise.all(imgs.map(i => { i.loading = 'eager'; return i.decode().catch(() => {}) }))
  }
  const aviso = setTimeout(() => toast('Carregando as fotos para a folha…', 'info'), 700)
  await Promise.race([pronta(), new Promise(ok => setTimeout(ok, limite))])
  clearTimeout(aviso)
}
