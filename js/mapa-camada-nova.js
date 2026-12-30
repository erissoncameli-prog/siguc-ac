// ── Mapa das UCs · janela "Nova camada" (prefixo ncm) ───────────────
// Lê o arquivo (GeoJSON, shapefile em .zip, KML ou KMZ), mostra o que veio e só então pede nome, UC e cor.
// A mesma janela muda o nome e a UC de uma camada que já existe. O desenho no mapa e a lista seguem em
// pages/mapa.html. Carregar ANTES do script da página.
//
// Dado pessoal: o banco tira do desenho as colunas com nome de documento ou de titular (migration 367) e as guarda
// à parte. O que ele não reconhece pelo nome (Morador, Telefone…, ou um CPF em outra coluna) é achado aqui e fica
// DESMARCADO: a coluna só vai se a pessoa marcar. Depois de enviada, qualquer um que abre o mapa a vê.

// a mesma regra de camadas_mapa_campo_pessoal(), no banco: mudou lá, muda aqui (o teste compara)
const NCM_GUARDADA = /^(cpf|cnpj|cpf_?cnpj|cpfcnpj|rg|documento|doc_titular|nome_ocupa\w*|ocupante\w*|propriet\w*|detentor\w*|titular\w*|nome_titul\w*|nome_propr\w*)$/i
const NCM_PESSOA = /morador|benefici|posseir|assentad|responsavel|conjuge|esposa|marido|telefone|celular|whats|e_?-?mail|nascimento|nome_?da_?mae|contato/i
const NCM_DOC = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/
const _ncm = { gj: null, arquivo: '', colunas: [], id: null, vez: 0 }

const _ncmEl = id => document.getElementById(id)
const _ncmNorm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const _ncmN = (v, casas) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas })

// ── Ler o arquivo ───────────────────────────────────────────────────────
// Erro com .ncm é frase para a pessoa; o resto vira "não foi possível ler"
const _ncmErro = t => Object.assign(new Error(t), { ncm: true })
// Aceita FeatureCollection, Feature, geometria solta e lista (o shapefile com várias camadas)
function ncmFeicoes(j) {
  if (!j || typeof j !== 'object') return []
  if (Array.isArray(j)) return j.flatMap(ncmFeicoes)
  if (Array.isArray(j.features)) return j.features.filter(f => f && f.type === 'Feature')
  if (j.type === 'Feature') return [j]
  return j.coordinates || j.geometries ? [{ type: 'Feature', properties: {}, geometry: j }] : []
}
async function _ncmZip(file, avisos) {
  if (typeof JSZip === 'undefined' || typeof shp === 'undefined') throw _ncmErro('O leitor de shapefile não carregou. Atualize a página.')
  const zip = await JSZip.loadAsync(file), nomes = Object.keys(zip.files).filter(n => !zip.files[n].dir)
  const bases = nomes.filter(n => /\.shp$/i.test(n)), par = (n, ext) => nomes.find(x => x.toLowerCase() === n.toLowerCase().replace(/shp$/, ext)), l = []
  if (!bases.length) throw _ncmErro('Não há nenhum .shp dentro do .zip.')
  for (const n of bases) {
    const curto = n.split('/').pop()
    if (!par(n, 'dbf')) { avisos.push(`${curto} ficou de fora: falta o .dbf dele no .zip.`); continue }
    if (!par(n, 'prj')) avisos.push(`${curto} veio sem o .prj. As coordenadas foram lidas como graus.`)
    const z = new JSZip()
    for (const ext of ['shp', 'dbf', 'prj', 'cpg']) { const o = par(n, ext); if (o) z.file(curto.replace(/shp$/i, ext), await zip.files[o].async('arraybuffer')) }
    l.push(...ncmFeicoes(await shp(await z.generateAsync({ type: 'arraybuffer' }))))
  }
  return l
}
// → { features, nome, avisos }
async function ncmLer(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase(), avisos = []
  let l, nome = file.name.replace(/\.[^.]+$/, '')
  if (ext === 'kml' || ext === 'kmz') {
    const r = await kmlLerArquivo(file), fora = kmlTextoIgnorados(r.ignorados)
    l = r.geojson.features; if (r.nomeDocumento) nome = r.nomeDocumento.replace(/\.km[lz]$/i, '')
    if (fora) avisos.push(`Ficou de fora: ${fora}.`)
  } else if (ext === 'zip') l = await _ncmZip(file, avisos)
  else if (ext === 'geojson' || ext === 'json') {
    let j; try { j = JSON.parse((await file.text()).replace(/^\uFEFF/, '')) } catch (e) { throw _ncmErro('O arquivo não é um GeoJSON válido.') }
    l = ncmFeicoes(j)
  } else throw _ncmErro('Tipo de arquivo não aceito. Use GeoJSON, KML, KMZ ou shapefile em .zip.')
  const com = l.filter(f => f.geometry && turf.coordAll(f).length)
  if (l.length > com.length) avisos.push(`${cpnPlural(l.length - com.length, 'item sem desenho ficou', 'itens sem desenho ficaram')} de fora.`)
  if (!com.length) throw _ncmErro('O arquivo não tem nenhum desenho.')
  const [o, s, e, n] = turf.bbox({ type: 'FeatureCollection', features: com })
  if (![o, s, e, n].every(Number.isFinite) || o < -180 || e > 180 || s < -90 || n > 90) throw _ncmErro('As coordenadas não estão em graus. No shapefile, inclua o .prj no .zip; em outro formato, exporte em WGS 84 ou SIRGAS 2000.')
  if (e < -74.1 || o > -66.5 || n < -11.3 || s > -7) avisos.push('O desenho cai fora do Acre. Confira se é o arquivo certo.')
  return { features: com, nome: nome.trim(), avisos }
}

// "141 áreas, 1.234 ha" · "410 linhas, 812 km" · "9 pontos"
function ncmResumo(l) {
  const n = { a: 0, l: 0, p: 0, x: 0 }; let ha = 0, km = 0
  l.forEach(f => {
    const t = f.geometry.type
    if (/Polygon/.test(t)) { n.a++; try { ha += turf.area(f) / 1e4 } catch (e) {} } else if (/Line/.test(t)) { n.l++; try { km += turf.length(f) } catch (e) {} } else if (/Point/.test(t)) n.p++; else n.x++
  })
  return [n.a && `${cpnPlural(n.a, 'área', 'áreas')}, ${_ncmN(ha, ha < 100 ? 1 : 0)} ha`, n.l && `${cpnPlural(n.l, 'linha', 'linhas')}, ${_ncmN(km, 1)} km`, n.p && cpnPlural(n.p, 'ponto', 'pontos'),
    n.x && cpnPlural(n.x, 'desenho misto', 'desenhos mistos')].filter(Boolean).join(' · ')
}
// Colunas do arquivo e o destino de cada uma: 'guardada' (o banco tira do desenho), 'pessoa' (nasce desmarcada) ou ''
function ncmColunas(l) {
  const c = new Map(), ordem = ['pessoa', 'guardada', '']
  l.forEach(f => Object.entries(f.properties || {}).forEach(([k, v]) => { if (!k.startsWith('_') && v != null && v !== '') c.set(k, c.get(k) || (typeof v === 'string' && NCM_DOC.test(v) ? 'doc' : '')) }))
  return [...c].map(([k, v]) => { const tipo = NCM_GUARDADA.test(k) ? 'guardada' : v === 'doc' || NCM_PESSOA.test(_ncmNorm(k)) ? 'pessoa' : ''; return { k, tipo, vai: tipo !== 'pessoa', doc: v === 'doc' } })
    .sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))      // o que pede atenção primeiro
}
// UC em que caem pelo menos 8 de cada 10 desenhos ('' = nenhuma)
function ncmUC(l) {
  const n = {}
  l.forEach(f => { let c; try { c = turf.centroid(f).geometry.coordinates } catch (e) { return } const u = _ucNomePorCoordenada(c[1], c[0]) || ''; n[u] = (n[u] || 0) + 1 })
  const [uc, q] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || ['', 0]
  return q >= l.length * .8 ? uc : ''
}
// Miniatura do desenho, para conferir a forma antes de enviar
function _ncmMiniatura(l, cor) {
  const W = 132, H = 96, M = 8, [o, s, e, n] = turf.bbox({ type: 'FeatureCollection', features: l }), k = Math.cos((s + n) / 2 * Math.PI / 180)
  const esc = Math.min((W - 2 * M) / Math.max((e - o) * k, 1e-9), (H - 2 * M) / Math.max(n - s, 1e-9)), dx = (W - (e - o) * k * esc) / 2, dy = (H - (n - s) * esc) / 2
  const salto = Math.max(1, Math.ceil(turf.coordAll({ type: 'FeatureCollection', features: l }).length / 6000))
  const xy = c => `${(dx + (c[0] - o) * k * esc).toFixed(1)} ${(dy + (n - c[1]) * esc).toFixed(1)}`
  const linha = (cs, z) => 'M' + cs.filter((c, i) => i % salto === 0 || i === cs.length - 1).map(xy).join('L') + z
  let areas = '', linhas = '', pontos = ''
  const g = x => {
    if (!x) return
    if (x.type === 'Polygon') areas += x.coordinates.map(r => linha(r, 'Z')).join(''); else if (x.type === 'MultiPolygon') areas += x.coordinates.flat().map(r => linha(r, 'Z')).join('')
    else if (x.type === 'LineString') linhas += linha(x.coordinates, ''); else if (x.type === 'MultiLineString') linhas += x.coordinates.map(r => linha(r, '')).join('')
    else if (x.type === 'Point' || x.type === 'MultiPoint') (x.type === 'Point' ? [x.coordinates] : x.coordinates).forEach(c => { pontos += `M${xy(c)}h0` })
    else (x.geometries || []).forEach(g)
  }
  l.forEach(f => g(f.geometry))
  return `<svg class="ncm-mini" viewBox="0 0 ${W} ${H}" role="img" aria-label="Forma do desenho" style="color:${cor}">
    ${areas ? `<path d="${areas}" fill="currentColor" fill-opacity=".35" fill-rule="evenodd" stroke="currentColor"/>` : ''}${linhas ? `<path d="${linhas}" fill="none" stroke="currentColor" stroke-width="1.5"/>` : ''}
    ${pontos ? `<path d="${pontos}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>` : ''}</svg>`
}

// ── A janela ────────────────────────────────────────────────────────────
function _ncmMontar() {
  let el = _ncmEl('modal-nova-camada'); if (el) return el
  el = document.createElement('div'); el.id = 'modal-nova-camada'; el.className = 'modal-overlay mesa-ov car-ov'; el.setAttribute('aria-labelledby', 'ncm-tit')
  el.innerHTML = `<div class="modal ncm" role="document">
    <div class="modal-header"><h2 class="modal-title" id="ncm-tit"></h2><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <form class="modal-body" id="ncm-form">
      <label class="ncm-solta" id="ncm-solta" for="nc-arquivo">${bico('upload')}<b>Escolher o arquivo</b><span>ou arraste para cá</span><small>GeoJSON, KML, KMZ ou shapefile (.zip com .shp, .dbf e .prj)</small></label>
      <input type="file" id="nc-arquivo" class="ncm-arq" accept=".geojson,.json,.zip,.kml,.kmz">
      <div id="ncm-lido" class="ncm-lido" hidden></div>
      <p id="nc-arquivo-status" class="ncm-status" role="status"></p>
      <div id="ncm-campos" hidden>
        <label class="ctm-rot" for="nc-nome">Nome da camada</label><input id="nc-nome" class="form-control" type="text" maxlength="120" autocomplete="off">
        <label class="ctm-rot" for="nc-uc">Unidade de conservação</label><select id="nc-uc" class="form-control"><option value="">Nenhuma, é uma camada geral</option></select><p id="ncm-uc-nota" class="cpn-peq"></p>
        <div id="ncm-cor"><span class="ctm-rot">Cor</span><div class="ap-cores ctm-paleta ncm-cores" id="ncm-cores" role="group" aria-label="Cor da camada"></div></div>
        <details class="ctm-ap" id="ncm-colunas"><summary></summary><div></div></details>
      </div></form>
    <div class="modal-footer ccs-pe"><span id="ncm-pe"></span><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button><button type="submit" form="ncm-form" class="btn car-ouro" id="btn-salvar-nova-camada">Salvar camada</button></div></div>`
  document.body.appendChild(el)
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-fechar]')) return fecharModalNovaCamada(true)
    const p = e.target.closest('[data-ap-propria-ncm]'); if (p) _ncmCor(p.dataset.apPropriaNcm)
  })
  _ncmEl('ncm-form').addEventListener('submit', e => { e.preventDefault(); salvarNovaCamada() })
  _ncmEl('nc-arquivo').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; ncmArquivo(f) })     // o mesmo arquivo pode ser escolhido de novo depois de corrigido
  _ncmEl('ncm-colunas').addEventListener('change', e => { const c = _ncm.colunas[e.target.dataset.ncmCol]; if (c) { c.vai = e.target.checked; _ncmColunasTitulo() } })
  el.addEventListener('input', e => { if (e.target.id === 'nc-cor') _ncmCor(e.target.value, true) })
  const solta = _ncmEl('ncm-solta')
  ;['dragenter', 'dragover'].forEach(t => el.addEventListener(t, e => { e.preventDefault(); if (!_ncm.id) solta.classList.add('sobre') }))
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) solta.classList.remove('sobre') })
  el.addEventListener('drop', e => { e.preventDefault(); solta.classList.remove('sobre'); if (!_ncm.id) ncmArquivo(e.dataTransfer.files[0]) })
  return el
}
const _ncmDizer = (t, erro) => { const p = _ncmEl('nc-arquivo-status'); p.textContent = t; p.classList.toggle('cpn-er', !!erro) }

function _ncmCor(cor, digitada) {
  _ncm.cor = cor
  if (!digitada) {
    _ncmEl('ncm-cores').innerHTML = AP_CORES.map(([c, n]) => { const s = c.toLowerCase() === cor.toLowerCase(); return `<button type="button" class="ap-cor${s ? ' sel' : ''}" style="background:${c}" data-ap-propria-ncm="${c}" title="${n}" aria-label="${n}" aria-pressed="${s}"></button>` }).join('')
      + `<label class="ap-cor-outra" title="Outra cor"><span>Outra</span><input type="color" id="nc-cor" value="${cor.toLowerCase()}"></label>`
  } else _ncmEl('ncm-cores').querySelectorAll('.ap-cor').forEach(b => { b.classList.remove('sel'); b.setAttribute('aria-pressed', 'false') })
  document.querySelector('#ncm-lido .ncm-mini')?.style.setProperty('color', cor)
}
function _ncmColunasTitulo() {
  const c = _ncm.colunas, fora = c.filter(x => !x.vai).length, g = c.filter(x => x.tipo === 'guardada').length
  _ncmEl('ncm-colunas').querySelector('summary').innerHTML = `${cpnPlural(c.length, 'coluna', 'colunas')} no arquivo<span class="cpn-peq">${[g && `${g} com acesso restrito`, fora && `${fora} de fora`].filter(Boolean).join(' · ')}</span>${bico('chevron-down')}`
}
function _ncmColunasHTML() {
  const d = _ncmEl('ncm-colunas'), c = _ncm.colunas
  d.hidden = !c.length; if (!c.length) return
  d.open = c.some(x => x.tipo === 'pessoa'); _ncmColunasTitulo()
  d.querySelector('div').innerHTML = `<p class="cpn-peq">O que estiver marcado aparece para todos que clicarem na camada.</p>` + c.map((x, i) => `<label class="ctm-chk"><input type="checkbox" data-ncm-col="${i}"${x.vai ? ' checked' : ''}><span>${escHtml(x.k)}${
    x.tipo === 'guardada' ? '<small>Dado de pessoa: fica guardado à parte, só para quem tem permissão.</small>' : x.tipo === 'pessoa' ? `<small class="cpn-al">${x.doc ? 'Tem número de CPF ou CNPJ' : 'Parece dado de pessoa'}. Marque só se puder ser público.</small>` : ''}</span></label>`).join('')
}

async function _ncmUCs(escolhida) {
  if (!_ncm.ucs) { const { data } = await db.from('unidades_conservacao').select('id,nome,sigla').order('nome'); if (data && data.length) _ncm.ucs = data }
  const sel = _ncmEl('nc-uc')
  if (sel.options.length === 1) (_ncm.ucs || []).forEach(u => sel.add(new Option(u.nome, u.id)))
  if (escolhida) sel.value = escolhida
}

async function ncmArquivo(file) {
  if (!file) return
  const vez = ++_ncm.vez
  _ncmDizer('Lendo o arquivo…'); _ncmEl('btn-salvar-nova-camada').disabled = true
  let r, erro
  try { r = await ncmLer(file) } catch (e) { if (!e.ncm) console.warn('[nova camada]', e); erro = e.ncm ? e.message : `Não foi possível ler o arquivo${/km[lz]$/i.test(file.name) && e.message ? `: ${e.message}` : ''}.` }
  if (vez !== _ncm.vez) return
  if (erro) { _ncm.gj = null; _ncmTela(false); _ncmDizer(erro, true); return }
  _ncm.gj = { type: 'FeatureCollection', features: r.features }; _ncm.arquivo = file.name; _ncm.colunas = ncmColunas(r.features)
  _ncmDizer('')
  if (!_ncmEl('nc-nome').value.trim() || _ncmEl('nc-nome').value === _ncm.nomeDoArquivo) _ncmEl('nc-nome').value = _ncm.nomeDoArquivo = r.nome
  _ncmEl('ncm-lido').innerHTML = `${_ncmMiniatura(r.features, _ncm.cor)}<div><b>${escHtml(file.name)}</b><p>${ncmResumo(r.features)}</p>${r.avisos.map(a => `<p class="cpn-al">${escHtml(a)}</p>`).join('')}
    <label class="wg-link" for="nc-arquivo">Trocar o arquivo</label></div>`
  _ncmColunasHTML(); _ncmTela(true)
  // A UC em que o desenho cai entra escolhida; a pessoa troca se for outra
  const uc = ncmUC(r.features); await _ncmUCs()
  if (vez !== _ncm.vez || !uc || _ncmEl('nc-uc').value) return
  const u = (_ncm.ucs || []).find(x => _ncmNorm(x.nome).endsWith(_ncmNorm(uc)) || _ncmNorm(uc).endsWith(_ncmNorm(x.nome)))
  if (u) { _ncmEl('nc-uc').value = u.id; _ncmEl('ncm-uc-nota').textContent = 'Escolhida pela posição do desenho.' }
}
function _ncmTela(lido) {
  const editar = !!_ncm.id
  _ncmEl('ncm-solta').hidden = editar || lido; _ncmEl('ncm-lido').hidden = editar || !lido; _ncmEl('ncm-campos').hidden = !editar && !lido
  _ncmEl('ncm-cor').hidden = editar; if (editar) _ncmEl('ncm-colunas').hidden = true
  _ncmEl('btn-salvar-nova-camada').disabled = !editar && !lido
}

function _ncmAbrir(c) {
  const el = _ncmMontar(), usadas = (typeof camadas !== 'undefined' ? camadas : []).map(x => String(x.cor || '').toLowerCase())
  Object.assign(_ncm, { gj: null, arquivo: '', colunas: [], id: c ? c.id : null, nomeDoArquivo: '', vez: _ncm.vez + 1 })
  _ncmEl('ncm-tit').textContent = c ? 'Nome e UC da camada' : 'Nova camada'; _ncmEl('btn-salvar-nova-camada').textContent = c ? 'Salvar' : 'Salvar camada'
  _ncmEl('ncm-pe').textContent = c ? '' : 'Todos que abrem o mapa veem a camada.'
  _ncmEl('nc-nome').value = c ? c.nome : ''; _ncmEl('nc-uc').value = ''; _ncmEl('ncm-uc-nota').textContent = ''; _ncmEl('ncm-lido').innerHTML = ''
  _ncmDizer(''); _ncmCor((AP_CORES.find(([x]) => x !== '#FFFFFF' && !usadas.includes(x.toLowerCase())) || AP_CORES[0])[0]); _ncmTela(false)
  _ncmUCs(c && c.uc_id)
  el.classList.add('aberto')
}
const abrirModalNovaCamada = () => _ncmAbrir(null)
function renomearCamada(id) { const c = _buscarCamadaOuExtra(id); if (c) _ncmAbrir(c) }
// `perguntar`: pedido da pessoa; com arquivo já lido, confirma antes de descartar
async function fecharModalNovaCamada(perguntar) {
  if (perguntar && _ncm.gj && !await sigucConfirmar({ titulo: 'Descartar a camada?', texto: 'O arquivo que você escolheu ainda não foi salvo.', ok: 'Descartar', perigo: true })) return
  _ncm.gj = null; _ncm.vez++
  _ncmEl('modal-nova-camada')?.classList.remove('aberto')
}

// ── Gravar ──────────────────────────────────────────────────────────────
const NCM_LINHA = '*, unidades_conservacao(id,nome,sigla)'
async function salvarNovaCamada() {
  const nome = _ncmEl('nc-nome').value.trim(), uc_id = _ncmEl('nc-uc').value || null, editar = _ncm.id
  if (!editar && !_ncm.gj) return
  if (!nome) { _ncmDizer('Dê um nome à camada.', true); _ncmEl('nc-nome').focus(); return }
  const fim = btnEspera(_ncmEl('btn-salvar-nova-camada')), fora = new Set(_ncm.colunas.filter(c => !c.vai).map(c => c.k))
  _ncmDizer('')
  let r
  if (editar) r = await db.from('camadas_mapa').update({ nome, uc_id }).eq('id', editar).select('id,nome,uc_id,unidades_conservacao(id,nome,sigla)')
  else {
    const geojson = fora.size ? { ..._ncm.gj, features: _ncm.gj.features.map(f => ({ ...f, properties: Object.fromEntries(Object.entries(f.properties || {}).filter(([k]) => !fora.has(k))) })) } : _ncm.gj
    r = await db.from('camadas_mapa').insert({ nome, cor: _ncm.cor, geojson, visivel: true, uc_id, uploaded_by: appState.usuario?.id || null }).select(NCM_LINHA)
  }
  fim()
  const linha = r.data && r.data[0]
  if (r.error || !linha) {      // sem permissão, a mudança volta sem erro e sem linha
    if (r.error) console.warn('[nova camada]', r.error)
    _ncmDizer(r.error && /too large|413|payload/i.test(r.error.message) ? 'O arquivo é grande demais para enviar. Simplifique o desenho e tente de novo.' : r.error ? 'A camada não foi salva: ' + r.error.message : 'A camada não foi salva: sua conta não pode mudar as camadas do mapa.', true)
    return
  }
  fecharModalNovaCamada()
  if (editar) { const c = _buscarCamadaOuExtra(editar); if (c) Object.assign(c, linha); renderCamadasHtml(); _zonasConstruirPainel(); toast('Camada atualizada.', 'success'); _atualizarLegendaMapa(); return }
  if (_ehCamadaZona(linha)) { _zonasExtras.push(linha); _zonasConstruirPainel(); if (_zonasAtivo) _renderizarZonas(); toast(`"${nome}" entrou nas Zonas de Manejo.`, 'success'); return }     // zoneamento de UC mora no painel das zonas
  const c = { ...linha, layer: null }
  camadas.push(c); _renderizarCamada(c)
  try { mapaL.fitBounds(c.layer.getBounds(), { padding: [20, 20] }) } catch (_) {}
  renderCamadasHtml(); _atualizarLegendaMapa()
  toast(`Camada "${nome}" salva.`, 'success')
}

async function removerCamada(id) {
  const c = _buscarCamadaOuExtra(id); if (!c) return
  if (!await sigucConfirmar({ titulo: 'Excluir a camada?', texto: `"${c.nome}" sai do mapa de todas as pessoas. Não dá para desfazer: para ter de volta, é preciso enviar o arquivo de novo.`, ok: 'Excluir', perigo: true })) return
  const { data, error } = await db.from('camadas_mapa').delete().eq('id', id).select('id')
  if (error || !data || !data.length) { toast(error ? 'A camada não foi excluída: ' + error.message : 'A camada não foi excluída: sua conta não pode mudar as camadas do mapa.', 'error'); return }
  if (c.layer) mapaL.removeLayer(c.layer)
  const zona = _zonasExtras.some(x => x.id === id)
  camadas = camadas.filter(x => x.id !== id); _zonasExtras = _zonasExtras.filter(x => x.id !== id)
  renderCamadasHtml(); _atualizarLegendaMapa()
  if (zona) { _zonasConstruirPainel(); if (_zonasAtivo) _renderizarZonas() }
  toast('Camada excluída.', 'success')
}
