// ── Configurações › Tela inicial: fotos e vídeos da página de entrada ───────
// Prefixo `tin`. Carregado só por pages/configuracoes.html, depois de js/tela-inicial.js e js/foto-otimizar.js.
//
// - Nada vai para o ar ao anexar: o arquivo fica no navegador, aparece na prévia, e só sobe em "Publicar".
// - Quem grava é tela_inicial_salvar() (migration 431), que muda só a chave tela_inicial e confere cada item.
// - Foto sai em WebP com até 2048 px; de vídeo guarda-se também a capa (um quadro), usada em aparelho lento.
// - Arquivo que sai da lista é apagado do armazenamento só depois de a lista nova estar gravada.
const TIN_ESPERA = 15000, TIN_MAX = 15, TIN_FOTO_MB = 25, TIN_VIDEO_MB = 40, TIN_BUCKET = 'tela-inicial'
const TIN_FOCO = { '': 'O centro', esquerda: 'O lado esquerdo', direita: 'O lado direito', alto: 'A parte de cima', baixo: 'A parte de baixo' }
const TIN_CAMPOS = ['tipo', 'url', 'capa', 'legenda', 'credito', 'foco']

// itens = o que está na tela; base = o que está publicado (para saber se há mudança e o que apagar)
let _tin = null

const _tinSo = it => Object.fromEntries(TIN_CAMPOS.map(c => [c, it[c]]).filter(x => x[1]))
const _tinCara = l => JSON.stringify(l.map(_tinSo))
const tinMudou = () => !!_tin && (_tin.itens.some(i => i.arquivo) || _tinCara(_tin.itens) !== _tinCara(_tin.base))
const _tinMb = b => (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB'
const _tinNome = it => it.legenda || (it.tipo === 'video' ? 'vídeo sem legenda' : 'foto sem legenda')
const _tinEl = id => document.getElementById(id)

function tinPainelHTML() {
  return `<div id="pane-tela-inicial" class="cfg-pane" role="tabpanel">
    <p class="cfg-nota">Fotos e vídeos que passam na página de entrada, vistos por qualquer pessoa antes do login. Eles seguem a ordem da lista: cada foto fica 6 segundos e o vídeo toca até o fim. Ele começa sem som, e quem quiser ouvir toca em “Ligar o som”. <a href="../index.html" target="_blank" rel="noopener">Ver a página de entrada</a></p>
    <div class="tin-previa" id="tin-previa" aria-label="Prévia da página de entrada">
      <div class="tin-esq">
        <div class="ti-palco" id="tin-palco"></div><div class="ti-veu"></div>
        <div class="tin-pe"><div class="ti-texto" id="tin-texto"></div><div class="ti-controles" id="tin-controles" role="group" aria-label="Fotos e vídeos da prévia"></div></div>
        <p class="tin-vazio" id="tin-vazio" hidden>Sem foto nem vídeo, a entrada fica com o fundo verde.</p>
      </div>
      <div class="tin-dir" aria-hidden="true"><i></i><b></b><b></b><u></u></div>
    </div>
    <label class="logo-drop tin-soltar" id="tin-soltar">
      <input type="file" id="tin-arquivos" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm">
      <span class="ld-ico">${bico('upload')}</span>
      <span class="ld-label">Anexar fotos ou vídeos</span>
      <span class="ld-hint">Clique ou arraste para cá. Fotos em JPG, PNG ou WebP, deitadas, com pelo menos 1280 pixels de largura. Vídeos em MP4 ou WebM, até ${TIN_VIDEO_MB} MB; os de até 15 segundos funcionam melhor.</span>
    </label>
    <p class="hint">Foto com pessoa que dá para reconhecer só entra com a autorização dela. Foto de outro autor pede o nome dele no crédito.</p>
    <ol class="tin-lista" id="tin-lista"></ol>
    <div class="tin-barra">
      <span class="tin-estado" id="tin-estado" role="status"></span>
      <button type="button" class="btn btn-secondary" id="tin-desfazer">Desfazer</button>
      <button type="button" class="btn btn-primary" id="tin-publicar">Publicar na tela inicial</button>
    </div>
  </div>`
}

// Chamada a cada renderCfg. O que ainda não foi publicado sobrevive ao "Desfazer alterações" das outras abas.
function tinMontar(cfg) {
  const itens = Array.isArray(cfg?.tela_inicial?.itens) ? cfg.tela_inicial.itens : []
  if (!tinMudou()) _tin = { itens: itens.map(i => ({ ...i })), base: itens, subidos: [], c: null, ocupado: false }
  const soltar = _tinEl('tin-soltar'), lista = _tinEl('tin-lista')
  _tinEl('tin-arquivos').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; tinAnexar(f) })
  soltar.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); soltar.classList.add('sobre') } })
  soltar.addEventListener('dragleave', () => soltar.classList.remove('sobre'))
  soltar.addEventListener('drop', e => { e.preventDefault(); soltar.classList.remove('sobre'); tinAnexar([...e.dataTransfer.files]) })
  _tinEl('tin-publicar').addEventListener('click', tinPublicar)
  _tinEl('tin-desfazer').addEventListener('click', tinDesfazer)
  lista.addEventListener('input', e => {
    const it = _tinDe(e.target); if (!it || !e.target.dataset.campo) return
    it[e.target.dataset.campo] = e.target.value.trim() ? e.target.value : ''
    _tin.c?.refrescar(); _tinEstado()
  })
  lista.addEventListener('focusin', e => { const i = _tin.itens.indexOf(_tinDe(e.target)); if (i >= 0 && _tin.c && _tin.c.atual !== i) _tin.c.ir(i) })
  lista.addEventListener('click', e => { const b = e.target.closest('[data-acao]'); if (b && !_tin.ocupado) tinAcao(b.dataset.acao, _tinDe(b)) })
  _tinArrastar(lista)
  _tinDesenhar()
}

const _tinDe = el => _tin.itens[[..._tinEl('tin-lista').children].indexOf(el.closest('.tin-item'))]

function _tinDesenhar(foco) {
  const n = _tin.itens.length
  _tinEl('tin-lista').innerHTML = _tin.itens.map((it, i) => {
    const nome = esc(_tinNome(it)), campo = (c, r, max, dica) => `<div class="field"><label for="tin-${c}-${i}">${r}</label><input class="form-control" id="tin-${c}-${i}" data-campo="${c}" maxlength="${max}" value="${esc(it[c] || '')}" placeholder="${dica}"></div>`
    const bt = (a, ic, r, off) => `<button type="button" class="btn btn-ghost btn-sm" data-acao="${a}" aria-label="${r}: ${nome}" title="${r}"${off ? ' disabled' : ''}>${bico(ic)}</button>`
    return `<li class="tin-item">
      <span class="tin-alca" title="Arraste para mudar a ordem" aria-hidden="true">${bico('grip')}</span>
      <div class="tin-mini"><img src="${esc(it.tipo === 'video' ? it.capa || '' : it.url)}" alt=""${it.tipo === 'video' && !it.capa ? ' hidden' : ''}>
        <span class="tin-num">${i + 1}</span>${it.tipo === 'video' ? `<span class="tin-tipo">Vídeo${it.segundos ? ` · ${it.segundos} s` : ''}</span>` : ''}</div>
      <div class="tin-campos">
        ${campo('legenda', 'Legenda', 120, 'O que aparece na imagem')}
        <div class="field"><label for="tin-foco-${i}">O que não pode ser cortado</label><select class="form-control" id="tin-foco-${i}" data-campo="foco">${Object.entries(TIN_FOCO).map(([v, r]) => `<option value="${v}"${(it.foco || '') === v ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
        ${campo('credito', 'Crédito', 160, 'Foto: nome do autor ou Acervo SEMA')}
        ${it.avisos?.length ? `<p class="tin-aviso">${it.avisos.map(esc).join(' ')}</p>` : ''}
      </div>
      <div class="tin-botoes">${bt('subir', 'chevron-up', 'Mover para antes', i === 0)}${bt('descer', 'chevron-down', 'Mover para depois', i === n - 1)}${bt('trocar', 'refresh-cw', 'Trocar o arquivo')}${bt('remover', 'trash', 'Remover')}</div>
    </li>`
  }).join('')
  _tin.c?.desmontar()
  // a prévia só roda com a aba à vista
  _tin.c = n && _tinEl('pane-tela-inicial').classList.contains('ativo') ? TelaInicial.montar({ palco: _tinEl('tin-palco'), texto: _tinEl('tin-texto'), controles: _tinEl('tin-controles') }, _tin.itens, { inicio: foco ?? 0 }) : null
  _tinEl('tin-vazio').hidden = n > 0
  _tinEstado()
}

// Troca de aba em Configurações: liga ou para a prévia
const tinAba = () => _tinDesenhar(_tin.c?.atual > 0 ? _tin.c.atual : 0)

function _tinEstado(texto) {
  const n = _tin.itens.length, mudou = tinMudou()
  _tinEl('tin-estado').textContent = texto || `${n} de ${TIN_MAX}` + (mudou ? '. Há mudanças que ainda não foram publicadas.' : _tin.base.length ? '. É o que está no ar.' : '.')
  _tinEl('tin-estado').classList.toggle('cfg-atencao', mudou && !texto)
  if (_tin.ocupado) return   // o botão está em espera
  _tinEl('tin-publicar').disabled = !mudou
  _tinEl('tin-desfazer').disabled = !mudou
}

async function tinAcao(acao, it) {
  const i = _tin.itens.indexOf(it); if (i < 0) return
  if (acao === 'subir' || acao === 'descer') {
    const j = i + (acao === 'subir' ? -1 : 1); if (j < 0 || j >= _tin.itens.length) return
    _tin.itens.splice(j, 0, _tin.itens.splice(i, 1)[0]); _tinDesenhar(j)
    const li = _tinEl('tin-lista').children[j]
    ;(li.querySelector(`[data-acao="${acao}"]:not(:disabled)`) || li.querySelector('[data-acao="subir"]:not(:disabled),[data-acao="descer"]:not(:disabled)'))?.focus()
    return
  }
  if (acao === 'remover') {
    if (!await sigucConfirmar({ titulo: it.tipo === 'video' ? 'Remover o vídeo' : 'Remover a foto', perigo: true, ok: 'Remover', texto: `“${_tinNome(it)}” sai da lista. A página de entrada só muda quando você publicar.` })) return
    _tin.itens.splice(_tin.itens.indexOf(it), 1); _tinDesenhar(Math.max(0, i - 1))
    return _tinEl('tin-arquivos').focus()
  }
  if (acao === 'trocar') {
    const e = document.createElement('input'); e.type = 'file'; e.accept = _tinEl('tin-arquivos').accept
    e.addEventListener('change', async () => {
      if (!e.files[0]) return
      try { const novo = await tinLer(e.files[0]); const k = _tin.itens.indexOf(it); if (k < 0) return; _tin.itens[k] = { ...novo, legenda: it.legenda, credito: it.credito, foco: it.foco }; _tinDesenhar(k); toast('Arquivo trocado. Confira se a legenda e o crédito ainda servem.', 'info') }
      catch (erro) { toast(erro.message, 'warning') }
    })
    e.click()
  }
}

function _tinArrastar(lista) {
  let de = -1
  lista.addEventListener('pointerdown', e => { const li = e.target.closest('.tin-item'); if (li) li.draggable = !!e.target.closest('.tin-alca') && !_tin.ocupado })
  lista.addEventListener('dragstart', e => { de = [...lista.children].indexOf(e.target.closest('.tin-item')); e.dataTransfer.effectAllowed = 'move'; e.target.classList.add('levando') })
  lista.addEventListener('dragover', e => { if (de < 0) return; e.preventDefault(); const li = e.target.closest('.tin-item'); for (const x of lista.children) x.classList.toggle('alvo', x === li) })
  lista.addEventListener('drop', e => {
    if (de < 0) return
    e.preventDefault()
    const para = [...lista.children].indexOf(e.target.closest('.tin-item'))
    if (para >= 0 && para !== de) { _tin.itens.splice(para, 0, _tin.itens.splice(de, 1)[0]); de = -1; _tinDesenhar(para) }
  })
  lista.addEventListener('dragend', () => { de = -1; for (const x of lista.children) { x.classList.remove('levando', 'alvo'); x.draggable = false } })
}

async function tinAnexar(arquivos) {
  if (!arquivos.length || _tin.ocupado) return
  const cabem = TIN_MAX - _tin.itens.length, recusados = []
  if (cabem <= 0) return toast(`A tela inicial já tem ${TIN_MAX} itens. Remova um para anexar outro.`, 'warning')
  let entraram = 0
  for (const [k, f] of arquivos.slice(0, cabem).entries()) {
    _tinEstado(`Preparando ${k + 1} de ${Math.min(arquivos.length, cabem)}…`)
    try { _tin.itens.push(await tinLer(f)); entraram++ } catch (e) { recusados.push(e.message) }
  }
  if (arquivos.length > cabem) recusados.push(`Só cabem ${TIN_MAX} itens: ${arquivos.length - cabem} ${arquivos.length - cabem === 1 ? 'arquivo ficou' : 'arquivos ficaram'} de fora.`)
  if (entraram) { const p = _tin.itens.length - entraram; _tinDesenhar(p); _tinEl('tin-lista').children[p].querySelector('input').focus() } else _tinEstado()
  if (recusados.length) sigucAviso({ titulo: 'Nem tudo pôde ser anexado', texto: recusados.join('\n\n') })
}

// Arquivo → item da lista, com o endereço provisório (blob:) para a prévia. Erro = frase pronta para a pessoa.
async function tinLer(f) {
  const nome = `“${f.name}”`, video = f.type.startsWith('video/')
  if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(f.type)) throw new Error(`${nome} não serve: use foto em JPG, PNG ou WebP, ou vídeo em MP4 ou WebM.`)
  if (f.size > (video ? TIN_VIDEO_MB : TIN_FOTO_MB) * 1048576) throw new Error(`${nome} tem ${_tinMb(f.size)}. O máximo é ${video ? TIN_VIDEO_MB : TIN_FOTO_MB} MB para ${video ? 'vídeo' : 'foto'}.`)
  const avisos = []
  if (!video) {
    let q; try { q = await createImageBitmap(f) } catch (_) { throw new Error(`${nome} não abriu. O arquivo pode estar com defeito.`) }
    const { width: w, height: h } = q; q.close()
    if (w < 1280) avisos.push(`A foto tem ${w} pixels de largura e pode aparecer borrada.`)
    if (h > w) avisos.push('A foto está em pé: em cima e embaixo ela será cortada.')
    const arquivo = await otimizarFoto(f, { maxLado: 2048, qualidade: .86 })
    return { tipo: 'foto', url: URL.createObjectURL(arquivo), arquivo, avisos }
  }
  // Só o erro do navegador, ou um arquivo sem imagem, recusa o vídeo. Esperar o 1º quadro não dá: o iPhone só o carrega depois de mandar tocar.
  const url = URL.createObjectURL(f), v = document.createElement('video')
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.className = 'tin-leitor'; document.body.append(v)
  const abrir = () => new Promise(ok => {
    v.onloadedmetadata = () => ok(v.videoWidth ? 'sim' : 'erro'); v.onerror = () => ok('erro')
    setTimeout(() => ok('demora'), TIN_ESPERA); v.src = url; v.play().catch(() => {})
  })
  let abriu = await abrir(); if (abriu === 'erro') abriu = await abrir()   // o navegador às vezes falha uma vez com arquivo bom
  if (abriu === 'erro') { v.remove(); URL.revokeObjectURL(url); throw new Error(`${nome} não toca neste navegador. Salve de novo em MP4 (H.264) e anexe outra vez.`) }
  const arquivoCapa = abriu === 'sim' ? await _tinCapa(v).catch(() => null) : null, segundos = Math.round(v.duration) || 0
  if (abriu === 'demora') avisos.push('Este aparelho não conseguiu conferir o vídeo. Veja na prévia se ele toca antes de publicar.')
  else if (!arquivoCapa) avisos.push('Este aparelho não criou a capa, a imagem que aparece enquanto o vídeo carrega. O vídeo entra assim mesmo; para ter a capa, anexe pelo computador.')
  if (f.size > 12 * 1048576) avisos.push(`O vídeo pesa ${_tinMb(f.size)} e demora a abrir em internet lenta.`)
  if (segundos > 30) avisos.push(`O vídeo dura ${segundos} segundos: as outras imagens esperam ele acabar.`)
  if (v.videoHeight > v.videoWidth) avisos.push('O vídeo está em pé: em cima e embaixo ele será cortado.')
  v.pause(); v.removeAttribute('src'); v.load(); v.remove()
  return { tipo: 'video', url, arquivo: f, ...(arquivoCapa && { capa: URL.createObjectURL(arquivoCapa), arquivoCapa }), segundos, avisos }
}

// Capa = o quadro de 3 segundos (antes disso o título de abertura ainda está entrando). O vídeo toca até lá, sem som: no iPhone, quem nunca tocou não
// tem quadro. Só se ele não tocar é que se pula direto para o ponto; com pouca bateria pode não vir nada (null = sem capa).
async function _tinCapa(v) {
  const espera = ms => new Promise(ok => setTimeout(ok, ms)), alvo = Number.isFinite(v.duration) ? Math.min(3, v.duration / 3) : 0, ate = performance.now() + 6000
  while (v.currentTime < alvo && !v.error && performance.now() < ate) { if (v.paused) await v.play().catch(() => {}); if (v.paused) break; await espera(60) }
  v.pause()
  if (v.currentTime < alvo) { v.currentTime = alvo; await Promise.race([new Promise(ok => v.addEventListener('seeked', ok, { once: true })), espera(4000)]) }
  const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k)
  for (let i = 0; i < 6; i++) {
    if (v.readyState >= 2) { g.drawImage(v, 0, 0, c.width, c.height); if (g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3]) return fotoCanvasParaBlob(c, { qualidade: .82 }) }
    await espera(250)
  }
  return null
}

async function _tinSubir(blob) {
  const ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/webm': 'webm' }[blob.type]
  const nome = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${ext}`
  const { error } = await db.storage.from(TIN_BUCKET).upload(nome, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (error) throw error
  const url = db.storage.from(TIN_BUCKET).getPublicUrl(nome).data.publicUrl
  _tin.subidos.push(url)
  return url
}

async function tinPublicar() {
  if (_tin.ocupado || !tinMudou()) return
  const semCredito = _tin.itens.filter(i => !i.credito).length
  if (semCredito && !await sigucConfirmar({ titulo: 'Publicar sem o crédito?', ok: 'Publicar assim mesmo', cancelar: 'Voltar e preencher',
    texto: `${semCredito === 1 ? 'Um item está' : semCredito + ' itens estão'} sem o nome do autor. Se a imagem é de outra pessoa, a licença costuma exigir o nome.` })) return
  if (!_tin.itens.length && !await sigucConfirmar({ titulo: 'Publicar sem nenhuma imagem?', ok: 'Publicar', texto: 'A página de entrada fica só com o fundo verde.' })) return
  _tin.ocupado = true
  const pronto = btnEspera(_tinEl('tin-publicar')); _tinEl('tin-desfazer').disabled = true; _tinEl('tin-lista').inert = true
  try {
    const novos = _tin.itens.filter(i => i.arquivo || i.arquivoCapa)
    for (const [k, it] of novos.entries()) {
      _tinEstado(`Enviando ${k + 1} de ${novos.length}…`)
      // cada arquivo enviado sai da fila na hora: se a internet cair, a nova tentativa continua daqui
      if (it.arquivoCapa) { it.capa = await _tinSubir(it.arquivoCapa); delete it.arquivoCapa }
      if (it.arquivo) { it.url = await _tinSubir(it.arquivo); delete it.arquivo }
    }
    _tinEstado('Publicando…')
    const { data, error } = await db.rpc('tela_inicial_salvar', { p_itens: _tin.itens.map(_tinSo) })
    if (error) throw error
    const usados = new Set(data.itens.flatMap(i => [i.url, i.capa])), marca = `/object/public/${TIN_BUCKET}/`
    const sobras = [..._tin.base.flatMap(i => [i.url, i.capa]), ..._tin.subidos].filter(u => u && !usados.has(u) && u.includes(marca)).map(u => u.split(marca)[1])
    if (sobras.length) db.storage.from(TIN_BUCKET).remove(sobras).then(({ error: e }) => { if (e) console.warn('[tela inicial] arquivo antigo não apagado', e.message) })
    invalidarConfigCache()
    _tin.subidos = []; _tin.base = data.itens; _tin.itens = data.itens.map(i => ({ ...i }))
    toast('Tela inicial publicada.', 'success')
  } catch (e) {
    console.error('[tela inicial]', e)
    const m = String(e?.message || '')
    toast(m.startsWith('tela: ') ? m.slice(6) : /exceeded|too large/i.test(m) ? 'O arquivo passou do tamanho que o sistema aceita.' : 'Não foi possível publicar. A página de entrada continua como estava: confira a internet e tente de novo.', 'error')
  } finally {
    _tin.ocupado = false; pronto(); _tinEl('tin-lista').inert = false; _tinDesenhar(_tin.c?.atual > 0 ? _tin.c.atual : 0)
  }
}

async function tinDesfazer() {
  if (!await sigucConfirmar({ titulo: 'Desfazer as mudanças', ok: 'Desfazer', cancelar: 'Continuar mudando', perigo: true, texto: 'A lista volta a ser a que está no ar. O que você anexou e não publicou sai.' })) return
  _tin.itens = _tin.base.map(i => ({ ...i })); _tinDesenhar()
}

window.addEventListener('beforeunload', e => { if (tinMudou()) e.preventDefault() })
