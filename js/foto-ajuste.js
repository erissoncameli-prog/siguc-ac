// Enquadrar a foto de perfil antes de guardar (telas de mesa). Prefixo fja nas partes internas.
//
// Todo retrato do sistema é um círculo com o MEIO da foto. Numa foto em pé, o meio é o peito: a cabeça ficava de fora.
// Aqui a pessoa escolhe o pedaço e a foto já sobe quadrada, por isso nenhuma tela que mostra retrato precisou mudar.
//
// Dois arquivos por foto, na mesma pasta fechada:
//   <base>-<x>-<y>-<lado>.jpg  a enquadrada: é o endereço gravado no banco
//   <base>-inteira.jpg         a foto toda, só para poder ajustar de novo
// x, y (centro) e lado vão em décimos de milésimo da foto inteira: é assim que "Ajustar posição" reabre onde estava.
// Foto antiga, sem esse nome, abre do jeito que está guardada.
//
//   const f = await fotoDeArquivo(arq) | fotoDeUrl(url) | fotoDePacote(p)     → { erro } quando não dá
//   await fotoAjustar(f, { nome, gravar })  → pacote, ou null se a pessoa desistiu. gravar(pacote) → { error }: com erro a janela continua aberta
//   fotoGuardar(balde, base, pacote, gravar(url), antiga) → { error }     fotoApagar(url) apaga as duas
//   fotoMenu(id): o menu de js/avatar-foto.js com "Ajustar posição". Os 4 apps de campo ainda usam o menu sem isso: aquele
//   arquivo está nos apps, e mudá-lo pede versão nova dos quatro. Quando eles ganharem o ajuste, o item vai para lá.
const FJA = { lente: 256, zoom: 4, saida: 512, inteira: 1400, mb: 25, pouca: 180, nome: /-(\d+)-(\d+)-(\d+)\.jpg$/ }

// ── Abrir a foto ────────────────────────────────────────────────────
function _fjaTela(img, w, h, max = Infinity) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)   // PNG transparente virava fundo preto no JPEG
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height)
  return c
}
const _fjaLer = arq => new Promise(ok => {
  const u = URL.createObjectURL(arq), i = new Image(), fim = c => { URL.revokeObjectURL(u); ok(c) }
  i.onload = () => { try { fim(i.naturalWidth ? _fjaTela(i, i.naturalWidth, i.naturalHeight, FJA.inteira) : null) } catch (e) { fim(null) } }
  i.onerror = () => fim(null)
  i.src = u
})
const _fjaJpg = c => new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85))
// Sem escolha ainda: em foto em pé o rosto costuma estar no alto; nas outras, no meio
const _fjaInicio = f => { f.z = 1; f.cx = f.img.width / 2; f.cy = f.img.height > f.img.width ? 0 : f.img.height / 2; return _fjaPrender(f) }
const _fjaMenor = f => Math.min(f.img.width, f.img.height)
const _fjaLado = f => _fjaMenor(f) / f.z
function _fjaPrender(f) {   // o círculo nunca passa da borda da foto
  f.z = Math.min(FJA.zoom, Math.max(1, f.z))
  const m = _fjaLado(f) / 2
  f.cx = Math.min(f.img.width - m, Math.max(m, f.cx)); f.cy = Math.min(f.img.height - m, Math.max(m, f.cy))
  return f
}
const _fjaAbrirEm = (f, ponto) => { if (ponto && ponto[2] > 0) { f.cx = ponto[0] / 1e4 * f.img.width; f.cy = ponto[1] / 1e4 * f.img.height; f.z = 1e4 / ponto[2]; _fjaPrender(f) } return f }
async function fotoDeArquivo(arq) {
  // o tipo vem vazio em alguns navegadores (foto do iPhone): só recusa o que com certeza não é imagem
  if (arq.type && !/^image\//.test(arq.type)) return { erro: 'Escolha um arquivo de imagem.' }
  if (arq.size > FJA.mb * 1024 * 1024) return { erro: `Escolha uma imagem de até ${FJA.mb} MB.` }
  const img = await _fjaLer(arq)
  return img ? _fjaInicio({ img }) : { erro: 'Não abriu. Salve como JPG ou PNG e tente de novo.' }
}
function _fjaPartes(url) {
  const r = fotoRef(url), m = r && r.path.match(FJA.nome)
  return r && { balde: r.bucket, caminho: r.path, inteira: m ? r.path.replace(FJA.nome, '-inteira.jpg') : '', ponto: m && m.slice(1).map(Number) }
}
async function fotoDeUrl(url) {
  const p = _fjaPartes(url), baixa = async c => { const { data } = await db.storage.from(p.balde).download(c).catch(() => ({})); return data || null }
  if (!p) return { erro: 'Esta foto não pode ser ajustada. Escolha o arquivo de novo.' }
  const toda = p.inteira ? await baixa(p.inteira) : null, arq = toda || await baixa(p.caminho), img = arq && await _fjaLer(arq)
  if (!img) return { erro: 'A foto não abriu agora. Confira a internet e tente de novo.' }
  return _fjaAbrirEm(_fjaInicio({ img, pronta: arq }), toda && p.ponto)
}
// Lote: guardar só o pacote e reabrir daqui. Uma foto aberta ocupa uns 6 MB de memória.
async function fotoDePacote(p) {
  const img = await _fjaLer(p.inteira)
  return img ? _fjaAbrirEm(_fjaInicio({ img, pronta: p.inteira }), p.ponto.split('-').map(Number)) : { erro: 'A foto não abriu. Escolha o arquivo de novo.' }
}

// ── Recortar e guardar ──────────────────────────────────────────────
function _fjaRecorte(f, c) {
  const l = _fjaLado(f), g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'; g.drawImage(f.img, f.cx - l / 2, f.cy - l / 2, l, l, 0, 0, c.width, c.height)
  return c
}
async function fotoPacote(f) {
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(FJA.saida, Math.max(1, Math.round(_fjaLado(f))))
  const [foto, inteira] = await Promise.all([_fjaJpg(_fjaRecorte(f, c)), f.pronta || _fjaJpg(f.img)])
  return { foto, inteira, ponto: [f.cx / f.img.width, f.cy / f.img.height, 1 / f.z].map(n => Math.round(n * 1e4)).join('-') }
}
// Sobe as duas, grava o endereço da enquadrada e só então apaga as antigas. Falhou no meio: tira o que subiu.
async function fotoGuardar(balde, base, p, gravar, antiga) {
  const b = db.storage.from(balde), nomes = [`${base}-${p.ponto}.jpg`, `${base}-inteira.jpg`]
  let error
  try {
    const sobe = (n, arq) => b.upload(n, arq, { contentType: 'image/jpeg', upsert: false })
    error = (await Promise.all([sobe(nomes[0], p.foto), sobe(nomes[1], p.inteira)])).map(r => r.error).find(Boolean)
    if (!error) error = (await gravar(b.getPublicUrl(nomes[0]).data.publicUrl)).error
  } catch (e) { error = e }
  if (error) { await b.remove(nomes).catch(() => {}); return { error } }
  const a = antiga && _fjaPartes(antiga)
  if (a && a.balde === balde) await fotoApagar(antiga)
  return { error: null }
}
// Falhar aqui não é erro para a pessoa: o endereço já saiu do banco e a foto não aparece mais.
async function fotoApagar(url) {
  const p = url && _fjaPartes(url)
  if (!p) return { error: null }
  const { error } = await db.storage.from(p.balde).remove([p.caminho, p.inteira].filter(Boolean)).catch(e => ({ error: e }))
  if (error) console.warn('[foto] o arquivo antigo não foi apagado', error.message || error)
  return { error }
}

// ── A janela ────────────────────────────────────────────────────────
function fotoAjustar(f, { nome = '', gravar } = {}) {
  if (f.erro) { toast(f.erro, 'warning'); return Promise.resolve(null) }
  return new Promise(pronto => {
    const ov = document.createElement('div'), ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
    ov.className = 'modal-overlay mesa-ov aberto fja-ov'
    ov.innerHTML = `<div class="modal fja" role="dialog" aria-modal="true" aria-labelledby="fja-tit">
      <div class="modal-header"><span class="modal-title" id="fja-tit">Ajustar foto${nome ? ' de ' + esc(nome) : ''}</span><button type="button" class="modal-close" data-fechar aria-label="Fechar">✕</button></div>
      <div class="modal-body">
        <div class="fja-quadro" tabindex="0" autofocus role="application" aria-label="Foto. Arraste para mover. No teclado, as setas movem e os sinais de mais e menos aproximam e afastam."><canvas></canvas><span class="fja-lente"></span></div>
        <div class="fja-ctl"><button type="button" class="btn btn-secondary" data-fja="menos" aria-label="Afastar">${ic('<path d="M5 12h14"/>')}</button>
          <input type="range" min="0" max="100" value="0" aria-label="Aproximar a foto">
          <button type="button" class="btn btn-secondary" data-fja="mais" aria-label="Aproximar">${ic('<path d="M5 12h14M12 5v14"/>')}</button>
          <button type="button" class="btn btn-secondary" data-fja="girar" aria-label="Girar a foto" title="Girar">${ic('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>')}</button></div>
        <div class="fja-pe"><p role="status"></p><canvas width="112" height="112" aria-hidden="true"></canvas><canvas width="72" height="72" aria-hidden="true"></canvas></div>
      </div>
      <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fja="cancelar">Cancelar</button><button type="button" class="btn btn-primary" data-fja="usar">Usar esta foto</button></div></div>`
    const q = s => ov.querySelector(s), quadro = q('.fja-quadro'), tela = q('.fja-quadro canvas'), faixa = q('input'), frase = q('.fja-pe p'), previas = [...ov.querySelectorAll('.fja-pe canvas')]
    let gravando = false
    const desenhar = () => {
      _fjaPrender(f)
      const r = Math.min(2, window.devicePixelRatio || 1), W = quadro.clientWidth, H = quadro.clientHeight, k = FJA.lente / _fjaLado(f), g = tela.getContext('2d')
      if (tela.width !== Math.round(W * r) || tela.height !== Math.round(H * r)) { tela.width = Math.round(W * r); tela.height = Math.round(H * r) }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
      g.drawImage(f.img, W / 2 - f.cx * k, H / 2 - f.cy * k, f.img.width * k, f.img.height * k)
      previas.forEach(c => _fjaRecorte(f, c))
      faixa.value = Math.round((f.z - 1) / (FJA.zoom - 1) * 100)
      const pouca = _fjaLado(f) < FJA.pouca, t = pouca ? 'Aproximou demais para o tamanho desta foto: ela pode sair borrada.' : 'Arraste a foto e deixe o rosto inteiro dentro do círculo.'
      if (frase.textContent !== t) { frase.textContent = t; frase.classList.toggle('fja-aviso', pouca) }
    }
    // Círculo encostado no alto continua no alto: aproximar pelo meio tirava a cabeça de quem está em pé
    const zoom = z => { const alto = f.cy - _fjaLado(f) / 2 < 1; f.z = z; if (alto) f.cy = 0; desenhar() }, aproximar = d => zoom(f.z * d)
    const obs = new ResizeObserver(desenhar)
    const fechar = r => { if (gravando) return; obs.disconnect(); ov.remove(); pronto(r) }

    // um dedo ou o mouse move; dois dedos ou a roda aproximam
    const dedos = new Map(), dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    quadro.addEventListener('pointerdown', ev => { if (dedos.size > 1) return; quadro.setPointerCapture(ev.pointerId); dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }) })
    quadro.addEventListener('pointermove', ev => {
      const a = dedos.get(ev.pointerId)
      if (!a) return
      const antes = dedos.size === 2 ? dist() : 0, k = FJA.lente / _fjaLado(f) * dedos.size
      f.cx -= (ev.clientX - a.x) / k; f.cy -= (ev.clientY - a.y) / k
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      if (antes) aproximar(dist() / antes); else desenhar()
    })
    for (const t of ['pointerup', 'pointercancel']) quadro.addEventListener(t, ev => dedos.delete(ev.pointerId))
    quadro.addEventListener('wheel', ev => { ev.preventDefault(); aproximar(Math.exp(-ev.deltaY * 0.0015)) }, { passive: false })
    quadro.addEventListener('keydown', ev => {
      const p = _fjaLado(f) * 0.03, m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[ev.key]
      if (m) { f.cx += m[0]; f.cy += m[1]; desenhar() } else if (ev.key === '+' || ev.key === '=') aproximar(1.08); else if (ev.key === '-') aproximar(1 / 1.08); else return
      ev.preventDefault()
    })
    faixa.addEventListener('input', () => zoom(1 + faixa.value / 100 * (FJA.zoom - 1)))
    const acoes = {
      mais: () => aproximar(1.15), menos: () => aproximar(1 / 1.15), cancelar: () => fechar(null),
      girar: () => {
        const c = document.createElement('canvas'), g = c.getContext('2d')
        c.width = f.img.height; c.height = f.img.width; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(f.img, 0, 0)
        f.img = c; delete f.pronta; _fjaInicio(f); desenhar()
      },
      usar: async b => {
        if (gravando) return
        const volta = btnEspera(b)
        gravando = true
        let p = null, error = null
        try { p = await fotoPacote(f); if (gravar) error = (await gravar(p)).error } catch (e) { error = e }
        gravando = false; volta()
        if (error) toast('A foto não foi salva: ' + (error.message || error), 'error'); else fechar(p)
      },
    }
    ov.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) (acoes[b.dataset.fja] || acoes.cancelar)(b) })
    document.body.appendChild(ov)
    obs.observe(quadro); desenhar(); quadro.focus({ preventScroll: true })
  })
}

// ── Menu do retrato ── o de js/avatar-foto.js, com "Ajustar posição" quando a tela registrou `ajustar`
function fotoMenu(id) {
  avatarFotoClicar(id)
  const menu = document.querySelector('#avatar-menu-overlay.aberto .avatar-menu-card')
  if (!menu) return
  let b = menu.querySelector('[data-fja-menu]')
  if (!b) {
    b = document.createElement('button')
    b.type = 'button'; b.className = 'avatar-menu-item'; b.dataset.fjaMenu = ''
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg> Ajustar posição'
    b.addEventListener('click', () => { _avatarMenuFechar(); window._avFotoAtivo.ajustar() })
    menu.children[0].after(b)
  }
  b.style.display = window._avFotoAtivo.ajustar ? '' : 'none'
}
