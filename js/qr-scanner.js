// ── SIGUC-AC · Leitor de QR (câmera) — fonte única ────────────────
// Nasceu para ler a etiqueta de frasco da Qualidade da Água
// (js/agua-etiqueta.js) em pages/agua-laudos.html: em vez de procurar
// a coleta na tabela, o técnico aponta a câmera pro QR e o sistema
// abre direto. Escrito genérico (não sabe nada de "coleta" ou
// "laudo") pra ser reaproveitado por QUALQUER tela que precise ler um
// QR — nunca reimplementar câmera+detecção numa página nova.
//
// Quem lê: a API nativa do navegador (BarcodeDetector: Chrome no Android,
// Mac e Chromebook); onde ela não existe ou não lê QR (Windows, iPhone,
// Firefox), a jsQR guardada em js/vendor, baixada só na primeira leitura.
// Sem câmera no navegador, `qrScannerSuportado()` é falso e a página
// esconde o botão — a busca digitada nunca deixa de existir.
//
// API:
//   qrScannerSuportado() → boolean, síncrono
//   qrScannerAbrir({ titulo, dica }) → Promise<string|null>
//     resolve com o texto lido, ou null se o usuário cancelar/fechar
//     sem ler nada (erro de câmera incluso — nunca rejeita a Promise).
//   qrScannerSeguido(video, aoLer) → Promise<parar()>
//     para ler um atrás do outro (inventário): a câmera fica aberta no
//     <video> da própria página e aoLer(texto) é chamado a cada leitura.
//     O mesmo QR parado na frente conta uma vez só. Rejeita com a frase
//     pronta em e.message.

const _QR_JSQR = new URL('vendor/jsqr-1.4.0.js', document.currentScript.src).href

function qrScannerSuportado() {
  return !!navigator.mediaDevices?.getUserMedia
}

// Devolve lerQuadro(video) → texto lido ou null.
async function _qrScannerLeitor() {
  try {
    if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
      const d = new window.BarcodeDetector({ formats: ['qr_code'] })
      return async v => (await d.detect(v))[0]?.rawValue || null
    }
  } catch (_) { /* API presente mas quebrada: segue para a jsQR */ }
  if (!window.jsQR) {
    await new Promise((ok, falha) => {
      const el = document.createElement('script')
      el.src = _QR_JSQR; el.onload = ok
      el.onerror = () => { el.remove(); falha(Object.assign(new Error('jsQR'), { name: 'LeitorIndisponivel' })) }
      document.head.appendChild(el)
    })
  }
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })
  let ultima = 0
  return async v => {
    const lado = Math.min(v.videoWidth, v.videoHeight), agora = performance.now()
    if (!lado || agora - ultima < 120) return null   // a conta é na CPU: uns 8 quadros por segundo bastam
    ultima = agora
    const n = cv.width = cv.height = Math.min(lado, 720)   // o quadrado do meio, que é o que a pessoa vê
    cx.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, n, n)
    return window.jsQR(cx.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' })?.data || null
  }
}

let _qrScannerOverlay = null
let _qrScannerStream = null
let _qrScannerLoopId = null

function _qrScannerGarantirDOM() {
  if (_qrScannerOverlay) return _qrScannerOverlay

  const style = document.createElement('style')
  style.textContent = `
    .qrscan-overlay { display:none; position:fixed; inset:0; z-index:400; background:rgba(0,0,0,.7) !important; align-items:center; justify-content:center; }
    .qrscan-overlay.aberto { display:flex; }
    .qrscan-card { background:#fff; border-radius:14px; padding:16px; width:100%; max-width:360px; margin:16px; display:flex; flex-direction:column; gap:10px; }
    .qrscan-titulo { font-size:15px; font-weight:700; color:#111827; margin:0; }
    .qrscan-video-wrap { position:relative; border-radius:10px; overflow:hidden; background:#000; aspect-ratio:1/1; }
    .qrscan-video-wrap video { width:100%; height:100%; object-fit:cover; }
    .qrscan-mira { position:absolute; inset:14%; border:2px solid #fff; border-radius:10px; box-shadow:0 0 0 999px rgba(0,0,0,.25); pointer-events:none; }
    .qrscan-dica { font-size:12.5px; color:#6B7280; margin:0; }
    .qrscan-erro { font-size:12.5px; color:#B91C1C; margin:0; }
    .qrscan-fechar { align-self:flex-end; min-height:24px; padding:6px 14px; border-radius:8px; border:1px solid #D1D5DB; background:#F9FAFB; cursor:pointer; font-size:13px; }
    .qrscan-fechar:focus-visible { outline:2px solid #2563EB; outline-offset:2px; }
  `
  document.head.appendChild(style)

  const overlay = document.createElement('div')
  overlay.className = 'qrscan-overlay mesa-ov'   // na mesa, js/janelas.js cuida do Esc e do Tab: fecha o leitor, nunca o formulário de trás
  overlay.innerHTML = `
    <div class="qrscan-card">
      <p class="qrscan-titulo" id="qrscan-titulo">Escanear QR</p>
      <div class="qrscan-video-wrap"><video id="qrscan-video" autoplay playsinline muted></video><div class="qrscan-mira"></div></div>
      <p class="qrscan-dica" id="qrscan-dica">Aponte a câmera para o QR da etiqueta.</p>
      <p class="qrscan-erro" id="qrscan-erro" hidden></p>
      <button type="button" class="qrscan-fechar" id="qrscan-fechar" data-fechar>Cancelar</button>
    </div>`
  document.body.appendChild(overlay)
  _qrScannerOverlay = overlay
  return overlay
}

function _qrScannerParar() {
  if (_qrScannerLoopId) { cancelAnimationFrame(_qrScannerLoopId); _qrScannerLoopId = null }
  if (_qrScannerStream) { _qrScannerStream.getTracks().forEach(t => t.stop()); _qrScannerStream = null }
  if (_qrScannerOverlay) _qrScannerOverlay.classList.remove('aberto')
}

function qrScannerAbrir(opts = {}) {
  return new Promise(async resolve => {
    if (!qrScannerSuportado()) { resolve(null); return }

    const overlay = _qrScannerGarantirDOM()
    document.getElementById('qrscan-titulo').textContent = opts.titulo || 'Escanear QR'
    document.getElementById('qrscan-dica').textContent = opts.dica || 'Aponte a câmera para o QR da etiqueta.'
    const elErro = document.getElementById('qrscan-erro')
    elErro.hidden = true
    const video = document.getElementById('qrscan-video')
    overlay.classList.add('aberto')

    let fim = false
    const finalizar = valor => { if (fim) return; fim = true; _qrScannerParar(); resolve(valor) }
    document.getElementById('qrscan-fechar').onclick = () => finalizar(null)

    try {
      const leitor = _qrScannerLeitor()
      leitor.catch(() => {})   // o erro aparece no await abaixo
      const stream = await _qrScannerCamera()
      if (fim) { stream.getTracks().forEach(t => t.stop()); return }   // cancelou enquanto a câmera abria
      _qrScannerStream = stream
      video.srcObject = stream
      // Nunca aguardar a Promise de play(): em alguns navegadores/
      // stream sem track ela não resolve nem rejeita, travando aqui
      // pra sempre — dispara e segue pro loop de detecção.
      video.play().catch(() => {})

      const lerQuadro = await leitor
      const tick = async () => {
        if (fim) return
        try {
          const lido = await lerQuadro(video)
          if (lido) { finalizar(lido); return }
        } catch (e) { /* frame ilegível — tenta o próximo, câmera às vezes falha um quadro */ }
        if (!fim) _qrScannerLoopId = requestAnimationFrame(tick)
      }
      tick()
    } catch (e) {
      if (fim) return
      elErro.hidden = false
      elErro.textContent = _qrScannerFrase(e)
      setTimeout(() => finalizar(null), 2500)
    }
  })
}

const _qrScannerCamera = () => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
const _qrScannerFrase = e => e.name === 'NotAllowedError' ? 'Permissão de câmera negada — habilite nas configurações do navegador.'
  : e.name === 'NotFoundError' ? 'Nenhuma câmera encontrada neste aparelho.'
  : e.name === 'LeitorIndisponivel' ? 'O leitor não carregou. Confira a internet e tente de novo.'
  : 'Não foi possível acessar a câmera.'

async function qrScannerSeguido(video, aoLer) {
  let stream, fim = false, quadro = 0, ultimo = '', visto = 0
  try {
    if (!qrScannerSuportado()) throw Object.assign(new Error(), { name: 'NotFoundError' })
    const leitor = _qrScannerLeitor()
    leitor.catch(() => {})
    stream = await _qrScannerCamera()
    video.srcObject = stream
    video.play().catch(() => {})   // nunca aguardar: ver qrScannerAbrir
    const lerQuadro = await leitor
    const tick = async () => {
      if (fim) return
      try {
        const lido = await lerQuadro(video), agora = performance.now()
        if (lido && !fim) {
          const repetido = lido === ultimo && agora - visto < 2500
          ultimo = lido; visto = agora
          if (!repetido) aoLer(lido)
        }
      } catch (_) { /* quadro ilegível */ }
      if (!fim) quadro = requestAnimationFrame(tick)
    }
    tick()
  } catch (e) {
    if (stream) stream.getTracks().forEach(t => t.stop())
    throw new Error(_qrScannerFrase(e))
  }
  return () => { fim = true; cancelAnimationFrame(quadro); stream.getTracks().forEach(t => t.stop()); video.srcObject = null }
}
