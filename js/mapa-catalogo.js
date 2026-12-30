// ── SIGUC-AC · Mapa das UCs — catálogo único de camadas (WebGIS, etapa 0) ──
// Peça trazida do Mapa Interativo do DIMA (mesmo autor). Uma lista só do que o mapa
// sabe mostrar: cada camada declara se está ligada, como se liga, a opacidade, a
// legenda e quais camadas do Leaflet a desenham. Quem precisa saber "o que está no
// mapa" (legenda, e nas próximas etapas o painel de camadas ativas, a tabela de
// atributos, a busca e o projeto salvo) pergunta aqui, em vez de enumerar as
// variáveis de cada tema.
//
// As camadas são registradas em js/mapa-catalogo-camadas.js. O estado continua
// morando no tema (VEG_LAYERS, _ucLayer, _zee…): o catálogo só o lê e chama as
// funções do próprio tema, para o painel do tema e o catálogo nunca discordarem.
//
// Definição de uma camada (registrar):
//   id        texto único ('veg:prodes', 'uc', 'cam:<uuid>'…)
//   grupo     chave de MapaCatalogo.GRUPOS
//   nome      como a pessoa reconhece a camada
//   titulo    nome mais curto para a legenda (opcional; padrão: nome)
//   fonte     quem produz o dado (opcional)
//   tipo      'imagem' (tiles/WMS) | 'vetor' | 'pontos' | 'temporaria'
//   ligada()  true/false — é também a condição para a camada entrar na legenda
//   ligar(on) liga/desliga pelo próprio tema (pode ser async)
//   opacidade { ler() → 0..1, gravar(v 0..1) } (opcional)
//   legenda({ ocultas }) itens { simbolo, cor, label, opacidade, dash… } e, para a legenda da tela e a da folha:
//             curto (rótulo sem o nome da camada), titulo (por extenso), valor + unidade ('ha' | 'n'),
//             chave + ligado + alternar(on) quando a classe pode ser ligada e desligada pela legenda.
//             Sem `ocultas`, só o que está desenhado; com `ocultas: true`, também as classes desmarcadas.
//   camadas() camadas do Leaflet que a desenham (para enquadrar e ler feições)
//   consultar true = imagem de servidor numa camada 'temporaria' que também responde ao clique ("Neste ponto")
//   ordem     posição na lista (padrão: ordem de registro = ordem da legenda)
// Família = função que devolve várias definições na hora (camadas enviadas pelo usuário).

const MapaCatalogo = (() => {
  const GRUPOS = {
    territorio: 'Áreas territoriais',
    car: 'CAR — imóveis rurais',
    monitoramento: 'Alertas, focos e ocorrências',
    campo: 'Brigadas e campo',
    hidro: 'Recursos hídricos',
    projetos: 'Projetos',
    imagens: 'Imagens e cobertura vegetal',
    meio: 'Meio físico',
    zee: 'ZEE',
    enviadas: 'Camadas enviadas',
    referencia: 'Referência',
  }
  const TIPOS = new Set(['imagem', 'vetor', 'pontos', 'temporaria'])
  const _itens = []                 // { def } ou { familia, fn, ordem }
  let _seq = 0, _mapa = null, _timer = null

  const _ok = fn => { try { return fn() } catch (e) { console.warn('[catálogo]', e); return undefined } }

  function _validar(def) {
    if (!def || !def.id || !def.nome || typeof def.ligada !== 'function') throw new Error('camada sem id, nome ou ligada()')
    if (def.grupo && !GRUPOS[def.grupo]) throw new Error(`grupo desconhecido: ${def.grupo}`)
    if (def.tipo && !TIPOS.has(def.tipo)) throw new Error(`tipo desconhecido: ${def.tipo}`)
    return {
      grupo: 'referencia', tipo: 'vetor', fonte: null, opacidade: null,
      ligar: () => {}, legenda: () => [], camadas: () => [],
      ...def,
    }
  }

  function registrar(def) {
    const d = _validar(def)
    const i = _itens.findIndex(x => x.def && x.def.id === d.id)
    if (i >= 0) { d.ordem = d.ordem ?? _itens[i].def.ordem; _itens[i] = { def: d } }
    else { d.ordem = d.ordem ?? ++_seq; _itens.push({ def: d }) }
    avisar()
    return d
  }

  function registrarFamilia(nome, fn, ordem) {
    const i = _itens.findIndex(x => x.familia === nome)
    const item = { familia: nome, fn, ordem: ordem ?? (i >= 0 ? _itens[i].ordem : ++_seq) }
    if (i >= 0) _itens[i] = item; else _itens.push(item)
    avisar()
  }

  function remover(id) {
    const i = _itens.findIndex(x => (x.def && x.def.id === id) || x.familia === id)
    if (i >= 0) { _itens.splice(i, 1); avisar() }
  }

  // Todas as camadas na ordem, com as famílias expandidas.
  function lista({ ligadas, grupo } = {}) {
    const out = []
    ;[..._itens].sort((a, b) => (a.def ? a.def.ordem : a.ordem) - (b.def ? b.def.ordem : b.ordem)).forEach(x => {
      if (x.def) { out.push(x.def); return }
      const defs = _ok(x.fn) || []
      defs.forEach((d, k) => { const v = _ok(() => _validar(d)); if (v) { v.ordem = x.ordem + k / 1000; out.push(v) } })
    })
    return out.filter(d => (!grupo || d.grupo === grupo) && (ligadas == null || !!_ok(d.ligada) === ligadas))
  }

  function obter(id) { return lista().find(d => d.id === id) || null }
  function ligada(id) { const d = obter(id); return !!(d && _ok(d.ligada)) }

  async function ligar(id, on = true) {
    const d = obter(id); if (!d) return false
    try { await d.ligar(!!on) } catch (e) { console.warn('[catálogo] ligar', id, e); return false }
    avisar()
    return true
  }

  function opacidade(id, v) {
    const d = obter(id); if (!d || !d.opacidade) return null
    if (v == null) return _ok(d.opacidade.ler) ?? null
    const n = Math.max(0, Math.min(1, Number(v)))
    _ok(() => d.opacidade.gravar(n)); avisar()
    return n
  }

  // Legenda de tudo o que está ligado, na ordem do catálogo.
  function legenda() {
    const it = []
    lista({ ligadas: true }).forEach(d => { const l = _ok(d.legenda); if (Array.isArray(l)) l.filter(Boolean).forEach(x => it.push(x)) })
    return it
  }

  // A mesma legenda, separada por camada: [{ def, itens }] (js/mapa-legenda.js).
  function legendaGrupos(opts) {
    return lista({ ligadas: true }).map(def => ({ def, itens: (_ok(() => def.legenda(opts)) || []).filter(Boolean) })).filter(g => g.itens.length)
  }

  // Rótulo sem o prefixo da camada: "ASV — Vencida" vira "Vencida" quando a linha já está sob o título dela.
  function rotuloCurto(it, def) {
    if (it.curto) return it.curto
    const l = String(it.label || ''), p = def ? def.nome + ' — ' : ''
    return p && l.startsWith(p) ? l.slice(p.length) : l.replace(/^[^—]+ — /, '')
  }

  function camadasLeaflet(id) {
    const d = obter(id); if (!d) return []
    return (_ok(d.camadas) || []).filter(l => l && (!_mapa || _mapa.hasLayer(l)))
  }

  // Feições desenhadas (GeoJSON), lidas das próprias camadas do Leaflet.
  function feicoes(id) {
    const fs = []
    camadasLeaflet(id).forEach(l => {
      if (typeof l.toGeoJSON !== 'function') return
      const gj = _ok(() => l.toGeoJSON())
      if (!gj) return
      if (gj.type === 'FeatureCollection') fs.push(...gj.features)
      else if (gj.type === 'Feature') fs.push(gj)
    })
    return fs
  }

  function limites(id) {
    let b = null
    camadasLeaflet(id).forEach(l => {
      const lb = _ok(() => l.getBounds ? l.getBounds() : (l.getLatLng ? L.latLngBounds([l.getLatLng()]) : null))
      if (lb && lb.isValid && lb.isValid()) b = b ? b.extend(lb) : L.latLngBounds(lb.getSouthWest(), lb.getNorthEast())
    })
    return b
  }

  function enquadrar(id, opts) {
    const b = limites(id)
    if (!b || !_mapa) return false
    _mapa.fitBounds(b, { padding: [24, 24], maxZoom: 16, ...(opts || {}) })
    return true
  }

  // Avisa quem acompanha o catálogo (evento 'mapa:catalogo' no document), agrupando rajadas.
  function avisar() {
    clearTimeout(_timer)
    _timer = setTimeout(() => { try { document.dispatchEvent(new CustomEvent('mapa:catalogo')) } catch (e) {} }, 60)
  }

  function observar(mapa) {
    _mapa = mapa
    mapa.on('layeradd layerremove', avisar)
  }

  return { GRUPOS, registrar, registrarFamilia, remover, lista, obter, ligada, ligar, opacidade, legenda, legendaGrupos, rotuloCurto,
    camadasLeaflet, feicoes, limites, enquadrar, avisar, observar }
})()
