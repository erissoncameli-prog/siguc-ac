// ── SIGUC — Comparação de imagens (divisor arrastável) ─────────────
// Duas imagens lado a lado no Mapa das UCs: Sentinel-2 (foto, todas as cenas
// desde 2017 e a melhor da época seca de cada ano), mosaico anual do INPE (desde
// 2000), Esri Wayback (foto, cada versão desde 2014), Google (foto atual),
// MapBiomas (uso do solo por ano) e PRODES. Planet só aparece se a conta tiver
// mosaicos. Regra do usuário: o MAIOR detalhe de tempo que cada fonte tem —
// toda data publicada na lista, passo ‹ › entre elas, nunca um intervalo fixo.
// Ao abrir, cada fonte é conferida: a que não responde sai marcada "(fora do
// ar)" com o motivo, e a comparação começa pela primeira que funciona. Fonte
// única (prefixo `cmp`); a página só chama cmpMontar(mapa, opts). Ideia
// vista no jurema-webgis (Cardeal Map) — nenhum código dele.
// Plano: docs/mapa-ucs/plano-medicao-comparacao.md (Fase 2).
//
// Regras que seguram o módulo:
// - As camadas saem das fábricas de js/mapa-camadas.js (mapaPlanetLayer,
//   mapaSentinelLayer, mapaInpeMosaicoLayer…) — nunca uma URL nova aqui.
// - Duas panes próprias ACIMA do tilePane (base + imagens do painel) e
//   ABAIXO das camadas vetoriais: UC, CAR e alertas seguem por cima dos
//   dois lados, que é o que dá sentido a comparar dentro da UC.
// - Recorte com `clip: rect()` na pane, em coordenada de CAMADA: as panes
//   andam com o pan do mapa (transform do map pane), então o retângulo é
//   convertido por containerPointToLayerPoint a cada move/zoom. `clip`
//   (e não clip-path) porque a pane é uma caixa 0×0 — clip-path recorta
//   pela caixa do elemento; clip vale para qualquer elemento absoluto.
// - Decisão do usuário (24/10/2026): camada de imagem ligada no painel
//   NUNCA é mexida. O comparador só AVISA que ela ficou por baixo; o aviso
//   some sozinho quando o usuário a desliga.
// - Arrastar o divisor desliga o arrasto do mapa só durante o gesto.

const CMP_PANE = { esq: 'cmpEsquerda', dir: 'cmpDireita' }
const CMP_FONTES = {
  sentinel:  'Sentinel-2 — foto, 10 m (desde 2017)',
  inpe:      'INPE — mosaico anual (desde 2000)',
  wayback:   'Esri Wayback — foto (versões desde 2014)',
  google:    'Google — foto atual',
  mapbiomas: 'MapBiomas — uso do solo (anual, 1985→)',
  prodes:    'PRODES — desmatamento',
  planet:    'Planet / NICFI (mensal)',
}

// Por que uma fonte não abre agora ('' = está no ar). Definição única: a lista,
// o status de cada lado, os avisos e a escolha inicial leem daqui.
function _cmpForaDoAr(fonte) {
  if (fonte === 'sentinel') {
    const c = _cmp.cenas
    if (!c || c.disponivel || !c.motivo) return ''
    return c.motivo === 'rede' ? 'Sentinel-2 sem resposta agora. Tente de novo em instantes.' : `Sentinel-2 indisponível no momento (${c.motivo}).`
  }
  if (fonte === 'inpe') return _cmp.inpeAnos && !_cmp.inpeAnos.length ? 'O servidor do INPE não respondeu agora: o mosaico do ano e o PRODES podem não aparecer.' : ''
  if (fonte === 'mapbiomas') return _cmp.mbEstado && !_cmp.mbEstado.disponivel ? mapaMapbiomasMotivoTexto(_cmp.mbEstado.motivo || 'sem-resposta') : ''
  if (fonte === 'wayback') return _cmp.wb && !_cmpWbOk() ? 'A lista de versões da Esri não respondeu agora. Tente de novo em instantes.' : ''
  return ''
}
const CMP_S2_ANO_MIN = 2017
const CMP_S2_NUVEM_PASSO = 30   // os botões ‹ › pulam cena com mais nuvem que isto; a lista mostra todas
const CMP_PRODES_ANO_MIN = 2008

const _cmp = {
  mapa: null, opts: {}, ativo: false, pos: 0.5,
  lados: { esq: null, dir: null },   // { fonte, valor, layer, carregando, ok, erros }
  el: {},                             // divisor, painel, botão
  planet: null, prodesAnos: null,
  cenas: null,                        // { disponivel, motivo?, bbox, datas:[{data,nuvem,parte?}] } do centro do mapa
  inpeAnos: null,                     // anos do mosaico do INPE ([] = servidor não respondeu)
  mbEstado: null,                     // { disponivel, motivo? } dos arquivos do MapBiomas
  mb: null,                           // legenda/anos do MapBiomas (data/mapbiomas-col11-legenda.json)
  wb: null,                           // { versoes:[{num,data}] } do Wayback
  wbMud: null,                        // { lat, lng, z, mudancas:[{num,data,captura}], faltam } — pedido mais recente
  arrasto: null,
  pendentes: new Set(),               // fontes cuja lista ainda não chegou
}

function cmpAtivo() { return _cmp.ativo }

// ── Montagem ────────────────────────────────────────────────────────
function cmpMontar(mapa, opts = {}) {
  if (!mapa || typeof L === 'undefined' || _cmp.mapa === mapa) return
  _cmp.mapa = mapa
  _cmp.opts = opts
  _cmpEstilos()
  for (const k of ['esq', 'dir']) {
    if (!mapa.getPane(CMP_PANE[k])) mapa.createPane(CMP_PANE[k])
    mapa.getPane(CMP_PANE[k]).style.zIndex = 250   // tilePane = 200, overlayPane = 400
  }
  const Ctrl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const div = L.DomUtil.create('div', 'cmp-ctrl')
      div.innerHTML = `<button type="button" class="cmp-abrir" aria-pressed="false" title="Comparar imagens (lado a lado)" aria-label="Comparar imagens">${typeof bico === 'function' ? bico('swap') : '⇆'}</button>`
      L.DomEvent.disableClickPropagation(div)
      div.addEventListener('click', ev => {
        ev.stopPropagation()
        if (ev.target.closest('.cmp-abrir')) cmpAtivo() ? cmpSair() : cmpAbrir()
      })
      return div
    },
  })
  _cmp.el.ctrl = new Ctrl()
  mapa.addControl(_cmp.el.ctrl)
  _cmp.el.botao = _cmp.el.ctrl.getContainer().querySelector('.cmp-abrir')
  document.addEventListener('keydown', _cmpTecla, true)
}

// ── Listas de datas ─────────────────────────────────────────────────
// Cada consulta traz as datas E diz se a fonte responde. Só o Sentinel segura a
// abertura; as outras chegam depois, uma a uma, para que uma fonte lenta não
// atrase a tela. Se ele falhar, espera as demais para saber por qual começar.
async function _cmpCarregarListas() {
  const busca = (fonte, falta, f) => falta ? { fonte, p: f() } : null
  const pend = [
    busca('sentinel', !_cmpCenasValem(), _cmpBuscarCenas),
    busca('inpe', !(_cmp.inpeAnos && _cmp.inpeAnos.length), async () => { _cmp.inpeAnos = await mapaInpeMosaicoAnos() }),
    busca('prodes', !_cmp.prodesAnos, async () => {
      let anos = []
      try { anos = (await (_cmp.opts.prodesAnos ? _cmp.opts.prodesAnos() : [])) || [] } catch (_) {}
      if (!anos.length) {                    // sem o resumo do banco: série conhecida até o ano passado
        for (let a = new Date().getFullYear() - 1; a >= CMP_PRODES_ANO_MIN; a--) anos.push(a)
      }
      _cmp.prodesAnos = [...new Set(anos.map(Number))].sort((a, b) => b - a)
    }),
    busca('wayback', !_cmpWbOk(), async () => { _cmp.wb = await mapaWaybackVersoes() }),
    busca('mapbiomas', !(_cmpMbOk() && _cmp.mbEstado && _cmp.mbEstado.disponivel), async () => {
      [_cmp.mb, _cmp.mbEstado] = await Promise.all([mapaMapbiomasLegenda(), mapaMapbiomasEstado()])
    }),
    busca('planet', !_cmp.planet, async () => { _cmp.planet = await mapaPlanetMosaicos() }),
  ].filter(Boolean)
  _cmp.pendentes = new Set(pend.map(x => x.fonte))
  const todas = pend.map(x => x.p.catch(() => {}).then(() => { _cmp.pendentes.delete(x.fonte); _cmpFonteChegou(x.fonte) }))
  const s2 = pend.findIndex(x => x.fonte === 'sentinel')
  if (s2 >= 0) await todas[s2]
  if (_cmpForaDoAr('sentinel')) await Promise.all(todas)
}

function _cmpFontesHTML() {
  return Object.entries(CMP_FONTES).filter(([f]) => f !== 'planet' || _cmpPlanetOk())
    .map(([f, r]) => `<option value="${f}">${_cmpForaDoAr(f) ? `${r.split(/ \(|, /)[0]} (fora do ar)` : r}</option>`).join('')
}
// Uma lista chegou com a tela já aberta: refaz os seletores de fonte e o lado que a esperava.
function _cmpFonteChegou(fonte) {
  const p = _cmp.el.painel; if (!p || !_cmp.ativo) return
  for (const k of ['esq', 'dir']) {
    const sel = p.querySelector(`[data-cmp-fonte="${k}"]`), l = _cmp.lados[k]
    if (document.activeElement === sel) sel.addEventListener('blur', () => { sel.innerHTML = _cmpFontesHTML(); sel.value = _cmp.lados[k] ? _cmp.lados[k].fonte : sel.value }, { once: true })
    else { sel.innerHTML = _cmpFontesHTML(); sel.value = l.fonte }
    if (l.fonte !== fonte) continue
    if (!l.valor && _cmpOpcoes(fonte).length) _cmpTrocarFonte(k, fonte)
    else { _cmpSincSeletores(k); _cmpStatus(k); _cmpLegenda() }
  }
  _cmpAvisos()
}

// Cenas do Sentinel valem para onde o mapa estava: mudou de lugar, busca de novo.
function _cmpCenasValem() {
  const c = _cmp.cenas; if (!c || !c.bbox || c.motivo) return false
  const m = _cmp.mapa.getCenter(), [o, s, l, n] = c.bbox
  return m.lng >= o && m.lng <= l && m.lat >= s && m.lat <= n
}
async function _cmpBuscarCenas() {
  const b = _cmp.mapa.getBounds()
  const pedido = _cmp.cenasPedido = mapaSentinelCenas([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], { desde: `${CMP_S2_ANO_MIN}-01-01` })
  const c = await pedido
  if (_cmp.cenasPedido === pedido) _cmp.cenas = c
}
let _cmpCenasDeb = null
function _cmpMapaParou() {
  clearTimeout(_cmpCenasDeb)
  _cmpCenasDeb = setTimeout(async () => {
    const lados = () => ['esq', 'dir'].filter(k => _cmp.lados[k] && _cmp.lados[k].fonte === 'sentinel')
    if (!_cmp.ativo || !lados().length || _cmpCenasValem()) return
    await _cmpBuscarCenas()
    if (!_cmp.ativo) return
    for (const k of lados()) { _cmpSincSeletores(k); _cmpStatus(k) }
    _cmpAvisos()
  }, 700)
}

function _cmpMbOk() { return !!(_cmp.mb && _cmp.mb.ano_min && _cmp.mb.ano_max) }
function _cmpWbOk() { return !!(_cmp.wb && _cmp.wb.disponivel && _cmp.wb.versoes && _cmp.wb.versoes.length) }

// Wayback: versões em que a foto DO CENTRO do mapa mudou. Pedido ao escolher
// a fonte e no botão "Datas desta área" — nunca a cada movimento do mapa.
async function _cmpWbBuscarMudancas() {
  if (typeof mapaWaybackMudancas !== 'function' || !_cmp.mapa) return
  const c = _cmp.mapa.getCenter()
  const z = Math.max(12, Math.min(17, Math.round(_cmp.mapa.getZoom())))
  const pedido = { lat: c.lat, lng: c.lng, z, carregando: true, mudancas: [] }
  _cmp.wbMud = pedido
  for (const k of ['esq', 'dir']) if (_cmp.lados[k] && _cmp.lados[k].fonte === 'wayback') _cmpStatus(k)
  const r = await mapaWaybackMudancas(c.lat, c.lng, z)
  if (_cmp.wbMud !== pedido) return                         // outro pedido mais novo
  pedido.carregando = false
  pedido.disponivel = !!(r && r.disponivel)
  pedido.mudancas = (r && r.mudancas) || []
  const fila = pedido.mudancas.filter(m => m.captura === undefined)
  pedido.faltam = fila.length
  _cmpWbSincronizar(pedido, !fila.length)
  // A data em que cada foto foi tirada vem depois, 3 por vez: a Esri leva de 2 a
  // mais de 12 s por consulta. A lista já funciona enquanto isso.
  await Promise.all([0, 1, 2].map(async () => {
    for (let m = fila.shift(); m; m = fila.shift()) {
      m.captura = await mapaWaybackCaptura(m.num, c.lat, c.lng, z)
      if (_cmp.wbMud !== pedido) return
      pedido.faltam--
      _cmpWbSincronizar(pedido, !pedido.faltam)
    }
  }))
}

// Leva o que já chegou para a tela. `fim` = todas as datas chegaram: aí a versão
// escolhida passa para a que PUBLICOU a foto que ela mostra (mesma imagem), e o
// passo ‹ › anda entre fotos. Antes disso não se mexe em lista aberta pela pessoa.
function _cmpWbSincronizar(pedido, fim) {
  if (!_cmp.ativo || _cmp.wbMud !== pedido) return
  for (const k of ['esq', 'dir']) {
    const l = _cmp.lados[k]; if (!l || l.fonte !== 'wayback') continue
    const d = fim && _cmpWbDonoDaFoto(l.valor)
    if (d && String(d.num) !== l.valor) { l.valor = String(d.num); _cmpSincSeletores(k); _cmpAplicar(k); continue }
    const sel = _cmp.el.painel && _cmp.el.painel.querySelector(`[data-cmp-valor="${k}"]`)
    if (fim || document.activeElement !== sel) _cmpSincSeletores(k)
    _cmpStatus(k)
  }
  _cmpRotulos()
  _cmpAvisos()
}

// Fotos DIFERENTES no centro do mapa. A tilemap da Esri marca troca de tile
// mesmo quando a foto no ponto é a mesma (medido em Rio Branco: 3 versões com
// a foto de 19/06/2023) — agrupa pela data de captura e fica com a versão mais
// recente de cada foto.
function _cmpWbFotos() {
  const m = _cmp.wbMud && !_cmp.wbMud.carregando && _cmp.wbMud.mudancas
  if (!m || !m.length) return []
  const vistas = new Set(), fotos = []
  for (const x of m) {
    const chave = x.captura && x.captura.data ? `c:${x.captura.data}` : `n:${x.num}`
    if (vistas.has(chave)) continue
    vistas.add(chave); fotos.push(x)
  }
  return fotos
}

// Foto que aparece de fato numa versão escolhida: a última mudança local
// publicada até ela, levada à versão que representa aquela foto. Duas versões
// com o mesmo "dono" = mesma foto.
function _cmpWbDonoDaFoto(num) {
  const m = _cmp.wbMud && !_cmp.wbMud.carregando && _cmp.wbMud.mudancas
  if (!m || !m.length || !_cmpWbOk()) return null
  const vs = _cmp.wb.versoes
  const iv = vs.findIndex(v => v.num === Number(num)); if (iv < 0) return null
  // mudancas vem do mais recente para o mais antigo; a 1ª com data ≤ a da versão
  const dv = vs[iv].data
  const d = m.find(x => x.data <= dv); if (!d) return null
  const c = d.captura && d.captura.data
  return (c && _cmpWbFotos().find(f => f.captura && f.captura.data === c)) || d
}

function _cmpPlanetOk() { return !!(_cmp.planet && _cmp.planet.disponivel && _cmp.planet.mosaicos && _cmp.planet.mosaicos.length) }

// Opções do 2º seletor de cada fonte: [{ valor, rotulo, grupo? }]
function _cmpOpcoes(fonte) {
  if (fonte === 'planet') {
    return _cmpPlanetOk() ? _cmp.planet.mosaicos.map(m => ({ valor: m.name, rotulo: m.label })) : []
  }
  if (fonte === 'sentinel') {
    const op = []
    const hoje = new Date(), atual = hoje.getFullYear()
    // a época seca vai de 1º/mai a 31/out: antes de abrir não há o que mostrar; antes de fechar, é parcial
    for (let a = hoje >= new Date(atual, 5, 1) ? atual : atual - 1; a >= CMP_S2_ANO_MIN; a--) op.push({ valor: `ano:${a}`,
      rotulo: `Época seca ${a}${a > _cmpUltimaSeca() ? ' (parcial)' : ''}`, grupo: 'Melhor cena do ano (mai–out, menos nuvem)' })
    if (_cmp.cenas && _cmp.cenas.datas) _cmp.cenas.datas.forEach(d => op.push({ valor: `data:${d.data}`, nuvem: d.nuvem,
      rotulo: `${_cmpDataBR(d.data)} — nuvens ${Math.round(d.nuvem)}%${d.parte ? ', parte da área' : ''}`, grupo: `Cenas de ${d.data.slice(0, 4)} no centro do mapa` }))
    return op
  }
  if (fonte === 'inpe') return (_cmp.inpeAnos || []).map(a => ({ valor: String(a), rotulo: `Mosaico de ${a}` }))
  // "Acumulado até N" é o que mostra a MUDANÇA entre dois anos; o polígono
  // de um ano só tem em média ~7 ha e some na escala do município.
  if (fonte === 'prodes') return [
    ...(_cmp.prodesAnos || []).map(a => ({ valor: `ate:${a}`, rotulo: `Desmatado até ${a}`, grupo: 'Acumulado (tudo até o ano)' })),
    ...(_cmp.prodesAnos || []).map(a => ({ valor: `ano:${a}`, rotulo: `Só o ano ${a} (ago/${a - 1}–jul/${a})`, grupo: 'Só o desmatamento do ano' })),
  ]
  // Todos os anos publicados — a regra é o maior detalhe de tempo disponível.
  if (fonte === 'mapbiomas') {
    if (!_cmpMbOk()) return []
    const op = []
    for (let a = _cmp.mb.ano_max; a >= _cmp.mb.ano_min; a--) op.push({ valor: String(a), rotulo: String(a) })
    return op
  }
  // Todas as versões; as que trocaram a foto do centro do mapa vêm num grupo
  // próprio, em cima, com a data em que a imagem foi CAPTURADA (≠ publicada).
  if (fonte === 'wayback') {
    if (!_cmpWbOk()) return []
    const op = []
    _cmpWbFotos().forEach(m => op.push({ valor: `${m.num}`, chave: `m:${m.num}`, grupo: 'Foto nova nesta área (centro do mapa)',
      rotulo: `${m.captura && m.captura.data ? `Foto de ${_cmpDataBR(m.captura.data)}` : `Versão de ${_cmpDataBR(m.data)}`}${m.captura && m.captura.fonte ? ` — ${m.captura.fonte}` : ''}` }))
    _cmp.wb.versoes.forEach(v => op.push({ valor: `${v.num}`, chave: `v:${v.num}`, grupo: 'Todas as versões publicadas',
      rotulo: `Versão de ${_cmpDataBR(v.data)}` }))
    return op
  }
  if (fonte === 'google') return [{ valor: 'atual', rotulo: 'Foto atual (o Google não publica datas antigas)' }]
  return []
}

// Valores distintos, na ordem da lista, para os botões ‹ › (passo no tempo).
// No Wayback o passo anda só entre as fotos novas da área, quando já se sabe
// quais são — andar versão a versão repetiria a mesma foto.
// No Sentinel anda de ano em ano ou, com uma cena escolhida, de cena em cena,
// pulando as muito nubladas (a lista tem todas).
function _cmpSequencia(l) {
  let op = _cmpOpcoes(l.fonte)
  if (l.fonte === 'sentinel') {
    const cena = String(l.valor).startsWith('data:')
    op = op.filter(o => o.valor.startsWith('data:') === cena && (!cena || o.nuvem <= CMP_S2_NUVEM_PASSO || o.valor === l.valor))
  }
  if (l.fonte === 'wayback') {
    const mud = op.filter(o => o.chave && o.chave.startsWith('m:'))
    if (mud.length > 1) return mud.map(o => o.valor)
  }
  return [...new Set(op.map(o => o.valor))]
}

// Última época seca já encerrada (1º/nov em diante, a do próprio ano)
function _cmpUltimaSeca() { const h = new Date(); return h >= new Date(h.getFullYear(), 10, 1) ? h.getFullYear() : h.getFullYear() - 1 }

function _cmpDataBR(iso) { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}` }

function _cmpRotuloCurto(lado) {
  const l = _cmp.lados[lado]; if (!l) return ''
  // sem isto a etiqueta dava o nome da fonte à foto do mapa base que está por baixo
  if (_cmpForaDoAr(l.fonte)) return `${CMP_FONTES[l.fonte].split(' — ')[0]} · sem imagem`
  if (l.fonte === 'planet') {
    const m = _cmpPlanetOk() && _cmp.planet.mosaicos.find(x => x.name === l.valor)
    return `Planet · ${m ? m.label : l.valor}`
  }
  if (l.fonte === 'sentinel') {
    return l.valor.startsWith('ano:') ? `Sentinel-2 · seca ${l.valor.slice(4)}` : `Sentinel-2 · ${_cmpDataBR(l.valor.slice(5))}`
  }
  if (l.fonte === 'mapbiomas') return `MapBiomas · ${l.valor}`
  if (l.fonte === 'inpe') return `INPE · mosaico ${l.valor}`
  if (l.fonte === 'google') return 'Google · atual'
  if (l.fonte === 'wayback') {
    const d = _cmpWbDonoDaFoto(l.valor)
    if (d && d.captura && d.captura.data) return `Esri · foto ${_cmpDataBR(d.captura.data)}`
    const v = _cmpWbOk() && _cmp.wb.versoes.find(x => x.num === Number(l.valor))
    return `Esri · versão ${v ? _cmpDataBR(v.data) : l.valor}`
  }
  const [modo, ano] = _cmpProdesValor(l.valor)
  return modo === 'ate' ? `PRODES · até ${ano}` : `PRODES · só ${ano}`
}

// 'ate:2020' | 'ano:2020' | '2020' (formato antigo = só o ano)
function _cmpProdesValor(v) {
  const m = String(v).match(/^(ate|ano):(\d{4})$/)
  return m ? [m[1], Number(m[2])] : ['ano', Number(v)]
}

// Começa pela primeira fonte que responde, no MAIOR intervalo que ela tem
// (decisão do usuário): Sentinel-2 aberto (fonte principal), mosaico do INPE,
// MapBiomas e, por último, o PRODES acumulado.
function _cmpPadrao() {
  const par = (fonte, a, b) => ({ esq: { fonte, valor: String(a) }, dir: { fonte, valor: String(b) } })
  if (!_cmpForaDoAr('sentinel')) return par('sentinel', `ano:${CMP_S2_ANO_MIN}`, `ano:${_cmpUltimaSeca()}`)
  const an = _cmp.inpeAnos || []
  if (an.length) return par('inpe', an[an.length - 1], an[0])
  if (_cmpMbOk() && !_cmpForaDoAr('mapbiomas')) return par('mapbiomas', _cmp.mb.ano_min, _cmp.mb.ano_max)
  const ps = _cmp.prodesAnos   // mais recente primeiro
  return par('prodes', `ate:${ps[ps.length - 1]}`, `ate:${ps[0]}`)
}

// ── Abrir / sair ────────────────────────────────────────────────────
async function cmpAbrir() {
  if (_cmp.ativo || !_cmp.mapa) return
  _cmp.ativo = true
  // quem monta pode liberar o mapa antes (a moldura WebGIS fecha a gaveta, que cobria o lado esquerdo)
  try { _cmp.opts && typeof _cmp.opts.aoAbrir === 'function' && _cmp.opts.aoAbrir() } catch (e) {}
  _cmp.el.botao.classList.add('ativo')
  _cmp.el.botao.setAttribute('aria-pressed', 'true')
  await _cmpCarregarListas()
  if (!_cmp.ativo) return               // saiu enquanto carregava
  const p = _cmpPadrao()
  _cmp.lados.esq = { ...p.esq }
  _cmp.lados.dir = { ...p.dir }
  _cmp.pos = 0.5
  _cmpMontarDom()
  _cmpAplicar('esq'); _cmpAplicar('dir')
  _cmp.mapa.on('move zoom zoomend resize viewreset', _cmpRecortar)
  _cmp.mapa.on('layeradd layerremove', _cmpAvisos)
  _cmp.mapa.on('moveend', _cmpMapaParou)
  _cmpRecortar()
  _cmpAvisos()
}

function cmpSair() {
  if (!_cmp.ativo) return
  _cmp.ativo = false
  const m = _cmp.mapa
  m.off('move zoom zoomend resize viewreset', _cmpRecortar)
  m.off('layeradd layerremove', _cmpAvisos)
  m.off('moveend', _cmpMapaParou)
  _cmpFimArrasto()
  for (const k of ['esq', 'dir']) {
    const l = _cmp.lados[k]
    if (l && l.layer) m.removeLayer(l.layer)
    _cmp.lados[k] = null
    const pane = m.getPane(CMP_PANE[k]); if (pane) pane.style.clip = ''
  }
  for (const k of ['divisor', 'painel']) { if (_cmp.el[k]) _cmp.el[k].remove(); _cmp.el[k] = null }
  _cmp.el.botao.classList.remove('ativo')
  _cmp.el.botao.setAttribute('aria-pressed', 'false')
  _cmp.el.botao.focus({ preventScroll: true })
}

// CART.imprimir chama antes de montar a folha: o recorte por `clip` não
// acompanha a folha A4 nesta fase, então a comparação sai antes.
function cmpSairParaImprimir() {
  if (!_cmp.ativo) return false
  cmpSair()
  if (typeof toast === 'function') toast('A comparação de imagens foi encerrada para imprimir o mapa.', 'info')
  return true
}

// ── Camada de cada lado ─────────────────────────────────────────────
function _cmpCriarCamada(lado) {
  const l = _cmp.lados[lado]
  const pane = CMP_PANE[lado]
  if (l.fonte === 'planet') return mapaPlanetLayer(L, l.valor, 100, { pane })
  if (l.fonte === 'sentinel') {
    return l.valor.startsWith('ano:')
      ? mapaSentinelLayer(L, { ano: Number(l.valor.slice(4)), opacidade: 100, pane })
      : mapaSentinelLayer(L, { data: l.valor.slice(5), nuvem: 100, opacidade: 100, pane })
  }
  if (l.fonte === 'inpe') return mapaInpeMosaicoLayer(L, { ano: Number(l.valor), pane })
  if (l.fonte === 'mapbiomas') return mapaMapbiomasLayer(L, { ano: Number(l.valor), opacidade: 100, pane })
  if (l.fonte === 'wayback') return mapaWaybackLayer(L, l.valor, { pane })
  if (l.fonte === 'google') return mapaGoogleSateliteLayer(L, { pane })
  const [modo, ano] = _cmpProdesValor(l.valor)
  return modo === 'ate'
    ? mapaProdesLayer(L, { ate: ano, opacidade: 85, pane })
    : mapaProdesLayer(L, { ano, opacidade: 85, pane })
}

function _cmpAplicar(lado) {
  const l = _cmp.lados[lado]; if (!l) return
  if (l.layer) _cmp.mapa.removeLayer(l.layer)
  l.carregando = true; l.ok = 0; l.erros = 0
  if (!l.valor) { l.layer = null; l.carregando = false; _cmpStatus(lado); return }
  const lay = _cmpCriarCamada(lado)
  lay.on('loading', () => { l.carregando = true; _cmpStatus(lado) })
  lay.on('tileload', () => { l.ok++ })
  lay.on('tileerror', () => { l.erros++ })
  lay.on('load', () => { l.carregando = false; _cmpStatus(lado) })
  l.layer = lay.addTo(_cmp.mapa)
  _cmpStatus(lado)
  _cmpRotulos()
  _cmpLegenda()
  _cmpAvisos()
}

// ── DOM: divisor + painel ───────────────────────────────────────────
function _cmpMontarDom() {
  const cont = _cmp.mapa.getContainer()
  const d = document.createElement('div')
  d.className = 'cmp-divisor'
  d.setAttribute('role', 'slider')
  d.tabIndex = 0
  d.setAttribute('aria-label', 'Divisor da comparação de imagens')
  d.setAttribute('aria-orientation', 'horizontal')
  d.setAttribute('aria-valuemin', '2')
  d.setAttribute('aria-valuemax', '98')
  d.innerHTML = `<span class="cmp-linha" aria-hidden="true"></span>
    <span class="cmp-pega" aria-hidden="true">‹ ›</span>
    <span class="cmp-tag cmp-tag-esq" aria-hidden="true"></span>
    <span class="cmp-tag cmp-tag-dir" aria-hidden="true"></span>`
  L.DomEvent.disableClickPropagation(d)
  L.DomEvent.disableScrollPropagation(d)
  d.addEventListener('pointerdown', _cmpInicioArrasto)
  d.addEventListener('pointermove', _cmpMoverArrasto)
  d.addEventListener('pointerup', _cmpFimArrasto)
  d.addEventListener('pointercancel', _cmpFimArrasto)
  d.addEventListener('lostpointercapture', _cmpFimArrasto)
  d.addEventListener('keydown', ev => {
    const v = ev.key === 'ArrowLeft' ? _cmp.pos - 0.02 : ev.key === 'ArrowRight' ? _cmp.pos + 0.02
      : ev.key === 'Home' ? 0.02 : ev.key === 'End' ? 0.98 : null
    if (v === null) return
    ev.preventDefault(); ev.stopPropagation()
    _cmpMoverPara(v)
  })
  cont.appendChild(d)
  _cmp.el.divisor = d

  const p = document.createElement('section')
  p.className = 'cmp-painel'
  p.setAttribute('aria-label', 'Comparar imagens')
  p.innerHTML = `<div class="cmp-cab"><strong>Comparar imagens</strong>
      <button type="button" class="cmp-acao" data-cmp-acao="inverter" title="Trocar os lados">Inverter</button>
      <button type="button" class="cmp-acao cmp-acao-sair" data-cmp-acao="sair">Sair da comparação</button></div>
    <div class="cmp-lados">${['esq', 'dir'].map(k => `
      <div class="cmp-lado" data-lado="${k}">
        <div class="cmp-lado-tit">${k === 'esq' ? 'Esquerda' : 'Direita'}</div>
        <select class="cmp-sel" data-cmp-fonte="${k}" aria-label="Fonte da imagem — ${k === 'esq' ? 'esquerda' : 'direita'}">
          ${_cmpFontesHTML()}
        </select>
        <div class="cmp-data">
          <button type="button" class="cmp-passo" data-cmp-passo="${k}" data-dir="1" title="Data anterior" aria-label="Data anterior — ${k === 'esq' ? 'esquerda' : 'direita'}">‹</button>
          <select class="cmp-sel" data-cmp-valor="${k}" aria-label="Data da imagem — ${k === 'esq' ? 'esquerda' : 'direita'}"></select>
          <button type="button" class="cmp-passo" data-cmp-passo="${k}" data-dir="-1" title="Data seguinte" aria-label="Data seguinte — ${k === 'esq' ? 'esquerda' : 'direita'}">›</button>
        </div>
        <div class="cmp-status" data-cmp-status="${k}" role="status" aria-live="polite"></div>
      </div>`).join('')}</div>
    <div class="cmp-legenda" hidden></div>
    <div class="cmp-avisos" role="status" aria-live="polite"></div>`
  L.DomEvent.disableClickPropagation(p)
  L.DomEvent.disableScrollPropagation(p)
  p.addEventListener('click', ev => {
    ev.stopPropagation()
    const ps = ev.target.closest('[data-cmp-passo]')
    if (ps) { _cmpPasso(ps.dataset.cmpPasso, Number(ps.dataset.dir)); return }
    const b = ev.target.closest('[data-cmp-acao]'); if (!b) return
    if (b.dataset.cmpAcao === 'sair') cmpSair()
    else if (b.dataset.cmpAcao === 'inverter') _cmpInverter()
    else if (b.dataset.cmpAcao === 'wb-area') _cmpWbBuscarMudancas()
  })
  p.addEventListener('change', ev => {
    const f = ev.target.dataset.cmpFonte, v = ev.target.dataset.cmpValor
    if (f) _cmpTrocarFonte(f, ev.target.value)
    else if (v) { _cmp.lados[v].valor = ev.target.value; _cmpAplicar(v) }
  })
  cont.appendChild(p)
  _cmp.el.painel = p
  for (const k of ['esq', 'dir']) _cmpSincSeletores(k)
}

function _cmpSincSeletores(lado) {
  const p = _cmp.el.painel; if (!p) return
  const l = _cmp.lados[lado]
  p.querySelector(`[data-cmp-fonte="${lado}"]`).value = l.fonte
  const sel = p.querySelector(`[data-cmp-valor="${lado}"]`)
  const op = _cmpOpcoes(l.fonte)
  let h = '', grupo = null
  op.forEach(o => {
    if (o.grupo !== grupo) { if (grupo) h += '</optgroup>'; if (o.grupo) h += `<optgroup label="${_cmpEsc(o.grupo)}">`; grupo = o.grupo }
    h += `<option value="${_cmpEsc(o.valor)}">${_cmpEsc(o.rotulo)}</option>`
  })
  if (grupo) h += '</optgroup>'
  // a cena escolhida continua escolhida quando o mapa vai para onde o satélite não passou naquele dia
  if (l.valor && op.length && !op.some(o => o.valor === l.valor)) h = `<option value="${_cmpEsc(l.valor)}">${_cmpEsc(_cmpRotuloCurto(lado))} (sem cena no centro do mapa)</option>` + h
  sel.innerHTML = h || '<option value="">— sem imagem —</option>'
  if (l.valor) sel.value = l.valor
  _cmpSincPassos(lado)
}

// ‹ volta no tempo (data mais antiga), › avança. As listas vêm do mais
// recente para o mais antigo, por isso ‹ = índice +1.
function _cmpPasso(lado, dir) {
  const l = _cmp.lados[lado]; if (!l) return
  const seq = _cmpSequencia(l)
  const i = seq.indexOf(l.valor)
  const j = i < 0 ? 0 : i + dir
  if (j < 0 || j >= seq.length) return
  l.valor = seq[j]
  _cmpSincSeletores(lado)
  _cmpAplicar(lado)
}

function _cmpSincPassos(lado) {
  const p = _cmp.el.painel; if (!p) return
  const l = _cmp.lados[lado]
  const seq = _cmpSequencia(l), i = seq.indexOf(l.valor)
  for (const b of p.querySelectorAll(`[data-cmp-passo="${lado}"]`)) {
    const j = i + Number(b.dataset.dir)
    b.disabled = seq.length < 2 || i < 0 || j < 0 || j >= seq.length
  }
}

// Legenda do MapBiomas: só aparece com a fonte num dos lados; agrupada pelo
// 1º nível oficial (Floresta, Agropecuária…) para caber no painel; as cores
// são as do arquivo que o servidor usa para pintar.
function _cmpLegenda() {
  const p = _cmp.el.painel; if (!p) return
  const el = p.querySelector('.cmp-legenda')
  const usa = ['esq', 'dir'].some(k => _cmp.lados[k] && _cmp.lados[k].fonte === 'mapbiomas')
  if (!usa || !_cmpMbOk()) { el.hidden = true; el.innerHTML = ''; return }
  const grupos = []
  for (const c of _cmp.mb.classes) {
    let g = grupos.find(x => x.nome === c.grupo)
    if (!g) grupos.push(g = { nome: c.grupo || 'Outros', classes: [] })
    g.classes.push(c)
  }
  el.hidden = false
  el.innerHTML = `<details><summary>Legenda do MapBiomas (Coleção ${_cmpEsc(_cmp.mb.colecao)})</summary>
    <div class="cmp-leg-grupos">${grupos.map(g => `<div class="cmp-leg-g"><div class="cmp-leg-gt">${_cmpEsc(g.nome)}</div>${g.classes.map(c =>
      `<div class="cmp-leg-i"><span class="cmp-leg-c" style="background:${_cmpEsc(c.cor)}"></span>${_cmpEsc(c.nome)}</div>`).join('')}</div>`).join('')}</div>
    <p class="cmp-leg-nota">Mapa de uso e cobertura do solo (classificação de imagens Landsat, 30 m), não fotografia. Fonte: MapBiomas, CC BY 4.0.</p></details>`
}

function _cmpEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') }

function _cmpTrocarFonte(lado, fonte) {
  const l = _cmp.lados[lado]
  l.fonte = fonte
  const op = _cmpOpcoes(fonte)
  // Sentinel abre na última época seca FECHADA; a corrente fica na lista como parcial
  const s2Padrao = `ano:${_cmpUltimaSeca()}`
  l.valor = fonte === 'sentinel' && op.some(o => o.valor === s2Padrao) ? s2Padrao : (op.length ? op[0].valor : '')
  // a mesma fonte nos dois lados não repete a imagem: este vai para a outra ponta da série
  const outro = _cmp.lados[lado === 'esq' ? 'dir' : 'esq']
  if (l.valor && outro.fonte === fonte && outro.valor === l.valor) l.valor = _cmpSequencia(l).pop()
  _cmpSincSeletores(lado)
  _cmpAplicar(lado)
  if (fonte === 'wayback' && !_cmp.wbMud) _cmpWbBuscarMudancas()
  if (fonte === 'sentinel') _cmpMapaParou()
}

function _cmpInverter() {
  const a = _cmp.lados.esq, b = _cmp.lados.dir
  for (const l of [a, b]) if (l.layer) _cmp.mapa.removeLayer(l.layer)
  _cmp.lados.esq = { fonte: b.fonte, valor: b.valor }
  _cmp.lados.dir = { fonte: a.fonte, valor: a.valor }
  for (const k of ['esq', 'dir']) { _cmpSincSeletores(k); _cmpAplicar(k) }
}

// ── Status e avisos ─────────────────────────────────────────────────
function _cmpStatus(lado) {
  const p = _cmp.el.painel; if (!p) return
  const l = _cmp.lados[lado]
  const el = p.querySelector(`[data-cmp-status="${lado}"]`)
  let t = '', cls = ''
  if (!l.valor && _cmp.pendentes.has(l.fonte)) t = 'Buscando as datas desta fonte…'
  else if (!l.valor) { t = 'Sem imagem disponível para esta fonte.'; cls = 'erro' }
  else if (_cmpForaDoAr(l.fonte)) { t = 'Sem imagem: esta fonte está fora do ar (ver aviso abaixo).'; cls = 'erro' }
  else if (l.carregando) t = 'Carregando imagem…'
  else if (l.erros && !l.ok) { t = 'Imagem indisponível agora. Tente outra data ou outra fonte.'; cls = 'erro' }
  else if (l.erros) { t = 'Parte da área visível está sem imagem.'; cls = 'aviso' }
  else if (l.fonte === 'prodes') t = _cmpProdesValor(l.valor)[0] === 'ate'
    ? 'Polígonos de tudo o que foi desmatado até o ano, sobre o mapa base.'
    : 'Só o desmatamento detectado neste ano — polígonos pequenos: aproxime o zoom.'
  else if (l.fonte === 'sentinel') {
    const d = l.valor.startsWith('data:') && _cmp.cenas && (_cmp.cenas.datas || []).find(x => x.data === l.valor.slice(5))
    t = l.valor.startsWith('ano:') ? `Em cada área, a cena menos nublada entre maio e outubro de ${l.valor.slice(4)}. Pixel de 10 m.`
      : d ? `Cenas de ${_cmpDataBR(d.data)}, nuvens ${Math.round(d.nuvem)}%.${d.parte ? ' O satélite não cobriu a área toda nesse dia.' : ''}`
      : `Sem cena de ${_cmpDataBR(l.valor.slice(5))} no centro do mapa.`
  }
  else if (l.fonte === 'inpe') t = `Imagem que o INPE usa no PRODES de ${l.valor}, 30 m. Cor falsa: verde é vegetação; rosa e lilás, solo exposto, pasto ou cidade.`
  else if (l.fonte === 'mapbiomas') t = `Uso do solo em ${l.valor} (MapBiomas, 30 m) — classificação, não foto.`
  else if (l.fonte === 'google') t = 'Foto atual do Google, sem data publicada. Para datas antigas use o Esri Wayback.'
  let html = ''
  if (l.fonte === 'wayback' && l.valor) {
    const d = _cmpWbDonoDaFoto(l.valor), m = _cmp.wbMud
    const v = _cmpWbOk() && _cmp.wb.versoes.find(x => x.num === Number(l.valor))
    if (!cls && !l.carregando) {
      t = d && d.captura && d.captura.data
        ? `Foto capturada em ${_cmpDataBR(d.captura.data)}${d.captura.fonte ? ` (${d.captura.fonte})` : ''}, no centro do mapa. Versão publicada em ${v ? _cmpDataBR(v.data) : '—'}.`
        : `Versão publicada em ${v ? _cmpDataBR(v.data) : '—'} — a foto pode ser mais antiga que a versão.`
    }
    const estado = !m ? '' : m.carregando ? ' Buscando as fotos desta área…'
      : m.faltam ? ` Buscando quando cada foto foi tirada (${m.mudancas.length - m.faltam} de ${m.mudancas.length})…`
      : m.disponivel === false ? ' Não foi possível listar as fotos desta área; a lista mostra todas as versões.' : ''
    html = `${_cmpEsc(t)}${_cmpEsc(estado)} <button type="button" class="cmp-link" data-cmp-acao="wb-area">Datas desta área</button>`
  }
  if (html) el.innerHTML = html
  else el.textContent = t
  el.className = 'cmp-status' + (cls ? ' ' + cls : '')
}

function _cmpAvisos() {
  const p = _cmp.el.painel; if (!p || !_cmp.ativo) return
  const av = []
  const a = _cmp.lados.esq, b = _cmp.lados.dir
  if (a && b && a.fonte === b.fonte && a.valor === b.valor) av.push('Mesma imagem nos dois lados.')
  else if (a && b && a.fonte === 'wayback' && b.fonte === 'wayback') {
    const da = _cmpWbDonoDaFoto(a.valor), db = _cmpWbDonoDaFoto(b.valor)
    if (da && db && da.num === db.num) av.push('As duas versões do Wayback mostram a MESMA foto nesta área (a Esri não trocou a imagem entre elas). Use o grupo "Foto nova nesta área" para escolher datas diferentes de verdade.')
  }
  for (const f of new Set([a, b].filter(Boolean).map(l => l.fonte))) if (_cmpForaDoAr(f)) av.push(_cmpForaDoAr(f))
  if (a && b && a.fonte === 'inpe' && b.fonte === 'inpe' && a.valor !== b.valor)
    av.push('As cores do mosaico do INPE mudam de um ano para o outro. Compare as formas (aberturas na mata, estradas), não o tom.')
  if (a && b && a.fonte === 'prodes' && b.fonte === 'prodes' && _cmpProdesValor(a.valor)[0] === 'ano' && _cmpProdesValor(b.valor)[0] === 'ano')
    av.push('Cada lado mostra só o desmatamento daquele ano, em lugares diferentes. Para ver o que mudou, use "Desmatado até" nos dois lados.')
  let baixo = []
  try { baixo = (_cmp.opts.camadasPorBaixo && _cmp.opts.camadasPorBaixo()) || [] } catch (_) {}
  if (baixo.length) av.push(`Ligadas no painel e por baixo da comparação (aparecem só onde a imagem não cobre): ${baixo.join(', ')}. Ajuste em Imagens e desmatamento, no Catálogo, se quiser.`)
  p.querySelector('.cmp-avisos').innerHTML = av.map(t => `<p>${_cmpEsc(t)}</p>`).join('')
}

// ── Recorte e divisor ───────────────────────────────────────────────
function _cmpRecortar() {
  if (!_cmp.ativo || !_cmp.el.divisor) return
  const m = _cmp.mapa
  const t = m.getSize()
  const nw = m.containerPointToLayerPoint([0, 0])
  const se = m.containerPointToLayerPoint([t.x, t.y])
  const x = nw.x + t.x * _cmp.pos
  m.getPane(CMP_PANE.esq).style.clip = `rect(${nw.y}px, ${x}px, ${se.y}px, ${nw.x}px)`
  m.getPane(CMP_PANE.dir).style.clip = `rect(${nw.y}px, ${se.x}px, ${se.y}px, ${x}px)`
  const d = _cmp.el.divisor
  d.style.left = `${t.x * _cmp.pos}px`
  const pct = Math.round(_cmp.pos * 100)
  d.setAttribute('aria-valuenow', String(pct))
  d.setAttribute('aria-valuetext', `${pct}% à esquerda`)
  _cmpRotulos()
}

function _cmpRotulos() {
  const d = _cmp.el.divisor; if (!d) return
  d.querySelector('.cmp-tag-esq').textContent = _cmpRotuloCurto('esq')
  d.querySelector('.cmp-tag-dir').textContent = _cmpRotuloCurto('dir')
}

function _cmpMoverPara(v) {
  _cmp.pos = Math.min(0.98, Math.max(0.02, v))
  _cmpRecortar()
}

function _cmpMoverPonteiro(ev) {
  const r = _cmp.mapa.getContainer().getBoundingClientRect()
  if (r.width > 0) _cmpMoverPara((ev.clientX - r.left) / r.width)
}

function _cmpInicioArrasto(ev) {
  if (!ev.isPrimary || ev.button !== 0 || _cmp.arrasto) return
  ev.preventDefault(); ev.stopPropagation()
  const d = ev.currentTarget
  d.focus({ preventScroll: true })
  d.setPointerCapture(ev.pointerId)
  _cmp.arrasto = { id: ev.pointerId, alvo: d, arrastava: _cmp.mapa.dragging.enabled() }
  _cmp.mapa.dragging.disable()
  _cmpMoverPonteiro(ev)
}

function _cmpMoverArrasto(ev) {
  if (!_cmp.arrasto || _cmp.arrasto.id !== ev.pointerId) return
  ev.preventDefault(); ev.stopPropagation()
  _cmpMoverPonteiro(ev)
}

function _cmpFimArrasto(ev) {
  const a = _cmp.arrasto; if (!a) return
  if (ev && ev.pointerId !== undefined && ev.pointerId !== a.id) return
  _cmp.arrasto = null
  if (a.arrastava) _cmp.mapa.dragging.enable()
  try { if (a.alvo.hasPointerCapture(a.id)) a.alvo.releasePointerCapture(a.id) } catch (_) {}
}

// Esc encerra a comparação — em captura, antes de o imersivo tratar o Esc.
// A medição (js/mapa-medicao.js) também escuta em captura e foi registrada
// antes: com uma ferramenta de medição ligada, o Esc é dela.
function _cmpTecla(ev) {
  if (!_cmp.ativo || ev.key !== 'Escape') return
  if (typeof medFerramentaAtiva === 'function' && medFerramentaAtiva()) return
  const tag = (ev.target && ev.target.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || ev.target?.isContentEditable) return
  ev.preventDefault(); ev.stopPropagation()
  cmpSair()
}

// ── Estilo ──────────────────────────────────────────────────────────
function _cmpEstilos() {
  if (document.getElementById('cmp-estilos')) return
  const st = document.createElement('style')
  st.id = 'cmp-estilos'
  st.textContent = `
.cmp-abrir{width:34px;height:34px;padding:0;border:0;border-radius:8px;background:#fff;color:#1F4E2C;box-shadow:0 1px 5px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:17px;cursor:pointer;}
.cmp-abrir:hover{background:#f4f6f5;}
.cmp-abrir.ativo{background:#1F4E2C;color:#fff;}
.cmp-abrir:focus-visible,.cmp-acao:focus-visible,.cmp-sel:focus-visible{outline:2px solid #C9A84C;outline-offset:2px;}
.cmp-divisor{position:absolute;top:0;bottom:0;width:28px;margin-left:-14px;z-index:650;cursor:ew-resize;touch-action:none;}
.cmp-divisor:focus-visible{outline:none;}
.cmp-divisor:focus-visible .cmp-pega{outline:3px solid #C9A84C;outline-offset:2px;}
.cmp-linha{position:absolute;left:13px;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 0 1px rgba(10,26,15,.55);}
.cmp-pega{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:30px;height:30px;padding:0 6px;border-radius:15px;background:#fff;color:#0A1A0F;font:700 13px/30px 'DM Sans',sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.4);}
.cmp-tag{position:absolute;top:56px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:rgba(10,26,15,.86);color:#fff;font:600 11px/1 'DM Sans',sans-serif;padding:5px 8px;border-radius:5px;pointer-events:none;}
.cmp-tag-esq{right:20px;}
.cmp-tag-dir{left:20px;}
.cmp-tag:empty{display:none;}
.cmp-painel{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);z-index:1050;width:min(560px,calc(100% - 24px));background:rgba(255,255,255,.97);border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.3);padding:10px 12px;font:12px/1.4 'DM Sans',sans-serif;color:#1f2937;}
.cmp-cab{display:flex;align-items:center;gap:8px;margin-bottom:8px;}
.cmp-cab strong{flex:1;color:#1F4E2C;font-size:12.5px;}
.cmp-acao{min-height:28px;padding:3px 10px;border:1px solid #cbd5d0;border-radius:6px;background:#fff;color:#1F4E2C;font:inherit;font-size:11px;font-weight:600;cursor:pointer;}
.cmp-acao-sair{background:#1F4E2C;border-color:#1F4E2C;color:#fff;}
.cmp-lados{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.cmp-lado{display:flex;flex-direction:column;gap:5px;min-width:0;}
.cmp-lado-tit{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#4b5563;}
.cmp-sel{width:100%;min-height:28px;font:inherit;font-size:11.5px;padding:3px 6px;border:1px solid #cbd5d0;border-radius:6px;background:#fff;}
.cmp-status{font-size:10.5px;color:#4b5563;min-height:14px;}
.cmp-data{display:flex;gap:4px;align-items:center;margin-top:4px;}
.cmp-data .cmp-sel{flex:1;min-width:0;}
.cmp-passo{flex:0 0 auto;width:28px;height:28px;padding:0;border:1px solid #cbd5d0;border-radius:6px;background:#fff;color:#1F4E2C;font:700 15px/1 'DM Sans',sans-serif;cursor:pointer;}
.cmp-passo:hover:not(:disabled){background:#f4f6f5;}
.cmp-passo:disabled{opacity:.4;cursor:default;}
.cmp-link{border:0;background:none;padding:0;color:#1F4E2C;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;}
.cmp-legenda{margin-top:6px;font-size:11px;}
.cmp-legenda summary{cursor:pointer;font-weight:600;color:#1F4E2C;}
.cmp-leg-grupos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 10px;max-height:150px;overflow:auto;margin-top:6px;}
.cmp-leg-gt{font-weight:700;font-size:10.5px;color:#374151;margin-bottom:2px;}
.cmp-leg-i{display:flex;align-items:center;gap:5px;font-size:10.5px;line-height:1.35;}
.cmp-leg-c{flex:0 0 12px;height:12px;border-radius:2px;border:1px solid rgba(0,0,0,.25);}
.cmp-leg-nota{margin:6px 0 0;color:#6b7280;font-size:10px;}
.cmp-status.erro{color:#B91C1C;}
.cmp-status.aviso{color:#92400E;}
.cmp-avisos p{margin:6px 0 0;padding:5px 8px;border-radius:6px;background:#FEF3C7;color:#78350F;font-size:11px;}
.cmp-avisos:empty{display:none;}
@media (max-width:560px){.cmp-lados{grid-template-columns:1fr;}.cmp-painel{bottom:12px;}}
@media print{.cmp-ctrl,.cmp-divisor,.cmp-painel{display:none!important;}}
`
  document.head.appendChild(st)
}
