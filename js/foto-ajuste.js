// Enquadrar a foto de perfil antes de guardar. Prefixo fja nas partes internas.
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
//   await fotoAjustar(f, { nome, gravar, avisar })  → pacote, ou null se a pessoa desistiu. gravar(pacote) → { error }: com erro a janela continua
//     aberta e diz o motivo. avisar(texto): só para a foto que nem abriu (cada app tem o seu aviso)
//   fotoGuardar(balde, base, pacote, gravar(url), antiga) → { error }     fotoGuardarMinha(pacote, antiga) → { error, url }: a foto da própria pessoa
//   fotoApagar(url) apaga as duas     fotoAjusteVoltar() fecha a janela aberta (botão voltar do aparelho)
//
// Serve à mesa e aos 4 apps de campo. Na mesa a janela usa as classes do sistema e a pilha de js/janelas.js; nos apps, o estilo próprio
// (.fja-app), com as cores que cada app declara no CSS dele (--fja-cor, --fja-z…).
const FJA = { lente: 256, zoom: 4, saida: 512, inteira: 1400, mb: 25, pouca: 180, espera: 60000, nome: /-(\d+)-(\d+)-(\d+)\.jpg$/ }

// Cada app tem o seu cliente do banco (js/config.js)
const _fjaBalde = b => sigucDb().storage.from(b)
// Sinal fraco: sem prazo, a janela ficaria presa em "guardando"
const _fjaPrazo = (p, ms) => Promise.race([p, new Promise((_, nao) => setTimeout(() => nao(new Error('a internet está fraca. Tente de novo.')), ms))])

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
  const p = _fjaPartes(url), baixa = async c => { const { data } = await _fjaPrazo(_fjaBalde(p.balde).download(c), 20000).catch(() => ({})); return data || null }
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
  const b = _fjaBalde(balde), nomes = [`${base}-${p.ponto}.jpg`, `${base}-inteira.jpg`]
  let error
  try {
    const sobe = (n, arq) => b.upload(n, arq, { contentType: 'image/jpeg', upsert: false })
    error = (await _fjaPrazo(Promise.all([sobe(nomes[0], p.foto), sobe(nomes[1], p.inteira)]), FJA.espera)).map(r => r.error).find(Boolean)
    if (!error) error = (await gravar(b.getPublicUrl(nomes[0]).data.publicUrl)).error
  } catch (e) { error = e }
  if (error) { b.remove(nomes).catch(() => {}); return { error } }
  const a = antiga && _fjaPartes(antiga)
  if (a && a.balde === balde) await fotoApagar(antiga)
  return { error: null }
}
// A própria pessoa, em qualquer tela ou app: sobe na pasta dela, e a função do banco leva o endereço para todos os cadastros (migration 289).
// Nunca gravar direto no balde ou na tabela de um módulo: a troca ficaria presa num app só.
async function fotoGuardarMinha(p, antiga) {
  const { data, error } = await sigucDb().auth.getUser()
  if (!data?.user?.id) return { error: error || new Error('sua sessão terminou. Entre de novo.') }
  let url = null
  const r = await fotoGuardar('avatares', `${data.user.id}/${Date.now()}`, p, u => { url = u; return sigucDb().rpc('perfil_atualizar_foto', { p_url: u }) }, antiga)
  return r.error ? r : { error: null, url }
}
// Falhar aqui não é erro para a pessoa: o endereço já saiu do banco e a foto não aparece mais.
async function fotoApagar(url) {
  const p = url && _fjaPartes(url)
  if (!p) return { error: null }
  const { error } = await _fjaBalde(p.balde).remove([p.caminho, p.inteira].filter(Boolean)).catch(e => ({ error: e }))
  if (error) console.warn('[foto] o arquivo antigo não foi apagado', error.message || error)
  return { error }
}

// ── A janela ────────────────────────────────────────────────────────
let _fjaAberta = null
function fotoAjusteVoltar() { if (_fjaAberta) _fjaAberta(null) }
function fotoAjustar(f, { nome = '', gravar, avisar } = {}) {
  if (f.erro) { (avisar || (t => toast(t, 'warning')))(f.erro); return Promise.resolve(null) }
  return new Promise(pronto => {
    const mesa = document.body.classList.contains('mesa'), k = mesa ? ['modal', 'modal-header', 'modal-title', 'modal-close', 'modal-body', 'modal-footer', 'btn btn-secondary', 'btn btn-primary'] : ['', 'fja-cab', 'fja-tit', 'fja-x', 'fja-corpo', 'fja-fim', 'fja-b', 'fja-b fja-b1']
    const ov = document.createElement('div'), ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, origem = document.activeElement
    ov.className = mesa ? 'modal-overlay mesa-ov aberto fja-ov' : 'fja-ov fja-app'
    ov.innerHTML = `<div class="${k[0]} fja" role="dialog" aria-modal="true" aria-labelledby="fja-tit">
      <div class="${k[1]}"><span class="${k[2]}" id="fja-tit">Ajustar foto${nome ? ' de ' + esc(nome) : ''}</span><button type="button" class="${k[3]}" data-fechar aria-label="Fechar">✕</button></div>
      <div class="${k[4]}">
        <div class="fja-quadro" tabindex="0" autofocus role="application" aria-label="Foto. Arraste para mover. No teclado, as setas movem e os sinais de mais e menos aproximam e afastam."><canvas></canvas><span class="fja-lente"></span></div>
        <div class="fja-ctl"><button type="button" class="${k[6]}" data-fja="menos" aria-label="Afastar">${ic('<path d="M5 12h14"/>')}</button>
          <input type="range" min="0" max="100" value="0" aria-label="Aproximar a foto">
          <button type="button" class="${k[6]}" data-fja="mais" aria-label="Aproximar">${ic('<path d="M5 12h14M12 5v14"/>')}</button>
          <button type="button" class="${k[6]}" data-fja="girar" aria-label="Girar a foto" title="Girar">${ic('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>')}</button></div>
        <div class="fja-pe"><p role="status"></p><canvas width="112" height="112" aria-hidden="true"></canvas><canvas width="72" height="72" aria-hidden="true"></canvas></div>
      </div>
      <div class="${k[5]}"><button type="button" class="${k[6]}" data-fja="cancelar">Cancelar</button><button type="button" class="${k[7]}" data-fja="usar">Usar esta foto</button></div></div>`
    const q = s => ov.querySelector(s), quadro = q('.fja-quadro'), tela = q('.fja-quadro canvas'), faixa = q('input'), frase = q('.fja-pe p'), previas = [...ov.querySelectorAll('.fja-pe canvas')]
    let gravando = false
    // Avisos dentro da janela: o de cada app pode ficar atrás dela
    const dizer = (t, classe = '') => { if (frase.textContent !== t) frase.textContent = t; frase.className = classe }
    const desenhar = () => {
      _fjaPrender(f)
      const r = Math.min(2, window.devicePixelRatio || 1), W = quadro.clientWidth, H = quadro.clientHeight, k = FJA.lente / _fjaLado(f), g = tela.getContext('2d')
      if (tela.width !== Math.round(W * r) || tela.height !== Math.round(H * r)) { tela.width = Math.round(W * r); tela.height = Math.round(H * r) }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
      g.drawImage(f.img, W / 2 - f.cx * k, H / 2 - f.cy * k, f.img.width * k, f.img.height * k)
      previas.forEach(c => _fjaRecorte(f, c))
      faixa.value = Math.round((f.z - 1) / (FJA.zoom - 1) * 100)
    }
    const mudou = () => {
      if (gravando) return
      desenhar()
      if (_fjaLado(f) < FJA.pouca) dizer('Aproximou demais para o tamanho desta foto: ela pode sair borrada.', 'fja-aviso')
      else dizer('Arraste a foto e deixe o rosto inteiro dentro do círculo.')
    }
    // Círculo encostado no alto continua no alto: aproximar pelo meio tirava a cabeça de quem está em pé
    const zoom = z => { if (gravando) return; const alto = f.cy - _fjaLado(f) / 2 < 1; f.z = z; if (alto) f.cy = 0; mudou() }, aproximar = d => zoom(f.z * d)
    const obs = new ResizeObserver(desenhar)
    const fechar = r => {
      if (gravando) return
      obs.disconnect(); ov.remove(); _fjaAberta = null
      if (!mesa && origem && origem.isConnected && origem.focus) origem.focus({ preventScroll: true })   // na mesa, quem devolve o foco é js/janelas.js
      pronto(r)
    }

    // um dedo ou o mouse move; dois dedos ou a roda aproximam
    const dedos = new Map(), dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    quadro.addEventListener('pointerdown', ev => { if (gravando || dedos.size > 1) return; quadro.setPointerCapture(ev.pointerId); dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }) })
    quadro.addEventListener('pointermove', ev => {
      const a = dedos.get(ev.pointerId)
      if (!a || gravando) return
      const antes = dedos.size === 2 ? dist() : 0, k = FJA.lente / _fjaLado(f) * dedos.size
      f.cx -= (ev.clientX - a.x) / k; f.cy -= (ev.clientY - a.y) / k
      dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      if (antes) aproximar(dist() / antes); else mudou()
    })
    for (const t of ['pointerup', 'pointercancel']) quadro.addEventListener(t, ev => dedos.delete(ev.pointerId))
    quadro.addEventListener('wheel', ev => { ev.preventDefault(); aproximar(Math.exp(-ev.deltaY * 0.0015)) }, { passive: false })
    quadro.addEventListener('keydown', ev => {
      const p = _fjaLado(f) * 0.03, m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[ev.key]
      if (m && !gravando) { f.cx += m[0]; f.cy += m[1]; mudou() } else if (ev.key === '+' || ev.key === '=') aproximar(1.08); else if (ev.key === '-') aproximar(1 / 1.08); else return
      ev.preventDefault()
    })
    faixa.addEventListener('input', () => zoom(1 + faixa.value / 100 * (FJA.zoom - 1)))
    const acoes = {
      mais: () => aproximar(1.15), menos: () => aproximar(1 / 1.15), cancelar: () => fechar(null),
      girar: () => {
        if (gravando) return
        const c = document.createElement('canvas'), g = c.getContext('2d')
        c.width = f.img.height; c.height = f.img.width; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(f.img, 0, 0)
        f.img = c; delete f.pronta; _fjaInicio(f); mudou()
      },
      usar: async b => {
        if (gravando) return
        const volta = btnEspera(b)
        gravando = true; if (gravar) dizer('Guardando a foto…')
        let p = null, error = null
        try { p = await fotoPacote(f); if (gravar) error = (await gravar(p)).error } catch (e) { error = e }
        gravando = false; volta()
        if (!error) return fechar(p)
        dizer('A foto não foi salva: ' + (error.message || error), 'fja-erro')
        b.focus({ preventScroll: true })   // o botão travado na espera perde o foco, e o Esc deixava de chegar aqui
      },
    }
    ov.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) (acoes[b.dataset.fja] || acoes.cancelar)(b) })
    // Nos apps não há a pilha de janelas da mesa: o Esc e o Tab são daqui
    if (!mesa) ov.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.stopPropagation(); fechar(null) }
      if (ev.key !== 'Tab') return
      const l = [...ov.querySelectorAll('button:not(:disabled), input, [tabindex]')].filter(e => e.offsetParent), i = l.indexOf(document.activeElement) + (ev.shiftKey ? -1 : 1)
      ev.preventDefault(); l[(i + l.length) % l.length].focus()
    })
    document.body.appendChild(ov); _fjaAberta = fechar
    obs.observe(quadro); mudou(); quadro.focus({ preventScroll: true })
  })
}
