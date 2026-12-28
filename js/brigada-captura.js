// ── SIGUC Brigadas — Câmera, GPS e Marca d'água ───────────────

let _stream = null
let _capturaFotos = []   // array de Blobs (max 5)
let _gpsAtual = null
let _gpsWatchId = null

// Lado máximo da foto de campo. Documental (evidência lida em tela, não
// impressa) — 1600px basta e derruba o tamanho do arquivo. Ver decisão
// em "Regra do sistema — formato/tamanho de foto" no CLAUDE.md.
const B_FOTO_MAX = 1600

// Encode final da foto de campo (canvas com marca d'água já desenhada).
// Preferimos WebP via js/foto-otimizar.js (fonte única de reencode +
// EXIF); sem o módulo carregado, degrada para o JPEG+EXIF legado, e a
// captura funciona exatamente como antes.
async function _bEncodeFoto(canvas, gps) {
  if (typeof fotoCanvasParaBlob === 'function') {
    const b = await fotoCanvasParaBlob(canvas, { qualidade: 0.80, gps })
    if (b) return b
  }
  const blob = await new Promise(r => canvas.toBlob(b => r(b), 'image/jpeg', 0.85))
  return await bInjetarExifGps(blob, gps)
}

// Canvas ajustado ao lado máximo, desenhando `fonte` (vídeo ou imagem)
// já redimensionado. Devolve o contexto pronto para a marca d'água.
function _bCanvasAjustado(fonte, wFonte, hFonte) {
  let w = wFonte || 1280, h = hFonte || 720
  if (Math.max(w, h) > B_FOTO_MAX) {
    const r = B_FOTO_MAX / Math.max(w, h)
    w = Math.round(w * r); h = Math.round(h * r)
  }
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(fonte, 0, 0, w, h)
  return { canvas, ctx, w, h }
}

// ── Câmera ────────────────────────────────────────────────────
async function bCameraAbrir(videoEl) {
  bCameraFechar()
  try {
    _stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    })
    videoEl.srcObject = _stream
    await videoEl.play()
    return true
  } catch (err) {
    console.warn('[brigada-captura] câmera:', err)
    return false
  }
}

function bCameraFechar() {
  if (_stream) { _stream.getTracks().forEach(t => t.stop()); _stream = null }
}

async function bCameraCapturar(videoEl, brigadista, gps, contexto = {}) {
  if (_capturaFotos.length >= 5) return null

  const { canvas, ctx, w, h } = _bCanvasAjustado(videoEl, videoEl.videoWidth, videoEl.videoHeight)
  await bCameraAguaMarca(ctx, w, h, brigadista, gps, contexto)

  const blob = await _bEncodeFoto(canvas, gps)
  _capturaFotos.push(blob)
  return blob
}

// Processa um arquivo de imagem (câmera nativa do SO via <input capture>
// ou foto escolhida da galeria), redimensiona, aplica marca d'água e
// devolve o Blob final — mesmo pipeline da câmera web.
async function bCapturaProcessarArquivo(file, brigadista, gps, contexto = {}) {
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader()
    fr.onload  = () => res(fr.result)
    fr.onerror = rej
    fr.readAsDataURL(file)
  })
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl })

  const { canvas, ctx, w, h } = _bCanvasAjustado(img, img.naturalWidth, img.naturalHeight)
  await bCameraAguaMarca(ctx, w, h, brigadista, gps, contexto)
  return await _bEncodeFoto(canvas, gps)
}

// Captura sem adicionar ao array global — fauna usa sua própria lista
async function bCameraCapturarPuro(videoEl, brigadista, gps, contexto = {}) {
  const { canvas, ctx, w, h } = _bCanvasAjustado(videoEl, videoEl.videoWidth, videoEl.videoHeight)
  await bCameraAguaMarca(ctx, w, h, brigadista, gps, contexto)
  return await _bEncodeFoto(canvas, gps)
}

// ── Marca d'água ──────────────────────────────────────────────
// Cada bloco (texto, badge, logos) é isolado em seu próprio try/catch:
// uma falha num bloco não pode apagar o que os outros já desenharam no
// canvas. Sem isso, uma única exceção em qualquer etapa fazia o chamador
// descartar TODO o trabalho e usar a foto original sem nenhuma marca.
async function bCameraAguaMarca(ctx, w, h, brigadista, gps, contexto = {}) {
  // w/h devem ser números finitos e positivos — uma imagem com dimensões
  // inválidas (ex.: falha de decodificação) não pode gerar NaN/Infinity
  // nos cálculos abaixo, o que faria roundRect() lançar RangeError.
  const wSafe = Number.isFinite(w) && w > 0 ? w : 1280
  const hSafe = Number.isFinite(h) && h > 0 ? h : 720

  const linhaTipo = contexto.tipoOcorrencia || null
  const linhaLocal = contexto.local || null
  const linhaNome = brigadista?.nome || brigadista?.nome_completo || 'Brigadista'   // as Brigadas passam o cadastro, que tem nome_completo
  const partes = []
  if (contexto.brigada) partes.push(contexto.brigada)
  if (contexto.equipe)  partes.push(`Equipe ${contexto.equipe}`)
  const linhaGrupo = partes.length ? partes.join(' · ') : null
  const linhaGps = (gps && Number.isFinite(gps.lat) && Number.isFinite(gps.lng))
    ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}`
    : 'GPS indisponível'
  const linhaData = new Date().toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco' })

  const pad = 12
  let fs  = Math.max(14, Math.round(hSafe * 0.018))
  let topoTexto = hSafe, fimTexto = 0   // onde o bloco de texto ficou: as logos não podem cobri-lo

  // Bloco de texto (nome/tipo/local/gps/data) — se algo aqui falhar,
  // ainda tentamos desenhar o badge e os logos em seguida.
  try {
    ctx.font = `${fs}px DM Mono, monospace`
    const linhas  = [linhaTipo, linhaLocal, linhaNome, linhaGrupo, linhaGps, linhaData].filter(Boolean)
    let largMax = Math.max(0, ...linhas.map(l => ctx.measureText(l).width))
    const cabe = wSafe - pad * 4   // nome comprido em foto estreita: a letra diminui, em vez de sair cortado
    if (largMax > cabe) { fs = Math.max(10, Math.floor(fs * cabe / largMax)); ctx.font = `${fs}px DM Mono, monospace`; largMax = Math.max(0, ...linhas.map(l => ctx.measureText(l).width)) }
    const alturaCaixa = (fs + 4) * linhas.length + pad * 2

    const x = pad
    const y = hSafe - alturaCaixa - pad
    topoTexto = y; fimTexto = x + largMax + pad * 2

    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.beginPath()
    ctx.roundRect(x, y, largMax + pad * 2, alturaCaixa, 6)
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    linhas.forEach((l, i) => {
      // tipo de ocorrência em destaque; grupo/equipe em tom levemente diferente
      if (l === linhaTipo) {
        ctx.font = `bold ${fs}px DM Sans, sans-serif`
        ctx.fillStyle = '#F0CB6A'
      } else {
        ctx.font = `${fs}px DM Mono, monospace`
        ctx.fillStyle = (l === linhaLocal || l === linhaGrupo) ? '#C9E8D6' : '#ffffff'
      }
      ctx.fillText(l, x + pad, y + pad + fs + i * (fs + 4))
    })
  } catch (e) { console.warn('[marca-dagua] bloco de texto:', e) }

  // Badge SIGUC/SEMA-AC
  try {
    ctx.font = `bold ${fs * 0.9}px DM Sans, sans-serif`
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    const badge = 'Sigabio/SEMA-AC'
    const bw = ctx.measureText(badge).width + pad * 2
    ctx.beginPath()
    ctx.roundRect(wSafe - bw - pad, pad, bw, fs + pad * 1.5, 6)
    ctx.fill()
    ctx.fillStyle = '#7BE0AE'
    ctx.fillText(badge, wSafe - bw - pad + pad, pad + fs)
  } catch (e) { console.warn('[marca-dagua] badge:', e) }

  // Logos institucionais (contexto.logos = logosBrancas(), js/logo-justa.js) — canto inferior direito, discretas
  try {
    const w = wSafe, h = hSafe
    const entradas = [
      [contexto.logos?.sec, 0.60],
      [contexto.logos?.gov, 0.52],
    ].filter(([src]) => src)
    if (entradas.length) {
      const logoHBase = Math.max(36, Math.round(h * 0.065))
      const logoGap = Math.round(w * 0.012)
      const logoPad = pad

      // carrega imagens em paralelo
      const imgs = await Promise.all(entradas.map(([src]) => new Promise(res => {
        const img = new Image()
        img.onload = () => res(img)
        img.onerror = () => res(null)
        img.src = src
      })))

      // calcula dimensões individuais com escala por logo
      let totalW = 0
      const logoHMax = logoHBase
      const dims = imgs.map((img, i) => {
        if (!img) return null
        const escala = entradas[i][1]
        const lh = Math.round(logoHBase * escala)
        const lw = Math.round(lh * (img.naturalWidth / img.naturalHeight))
        totalW += lw + logoGap
        return { img, lw, lh }
      }).filter(Boolean)
      totalW -= logoGap

      const alturaLogos = logoHMax + logoPad * 1.2
      const bgX = w - logoPad * 3 - totalW
      // Foto estreita, em pé: se encostar no texto, sobe para cima dele
      const bgY = (bgX < fimTexto + logoPad ? topoTexto : h) - logoPad - alturaLogos
      ctx.fillStyle = 'rgba(0,0,0,0.30)'
      ctx.beginPath()
      ctx.roundRect(bgX, bgY, totalW + logoPad * 2, alturaLogos, 6)
      ctx.fill()

      // desenha logos da direita para esquerda, alinhadas na base
      let xRight = w - logoPad * 2
      for (const { img, lw, lh } of [...dims].reverse()) {
        xRight -= lw
        const yLogo = bgY + logoPad * 0.6 + (logoHMax - lh) / 2 // centraliza verticalmente
        ctx.globalAlpha = 0.85
        ctx.drawImage(img, xRight, yLogo, lw, lh)
        ctx.globalAlpha = 1
        xRight -= logoGap
      }
    }
  } catch (_) { /* logos opcionais — não bloqueiam a captura */ }
}

// ── Galeria de preview ────────────────────────────────────────
function bCapturaMostrarGaleria(containerEl) {
  containerEl.innerHTML = ''
  _capturaFotos.forEach((blob, i) => {
    const url  = URL.createObjectURL(blob)
    const wrap = document.createElement('div')
    wrap.className = 'foto-thumb'
    wrap.innerHTML = `
      <img src="${url}" alt="foto ${i+1}" loading="lazy">
      <button class="foto-del" data-i="${i}" aria-label="Remover foto ${i+1}">✕</button>
    `
    wrap.querySelector('.foto-del').addEventListener('click', () => {
      URL.revokeObjectURL(url)
      _capturaFotos.splice(i, 1)
      bCapturaMostrarGaleria(containerEl)
    })
    containerEl.appendChild(wrap)
  })
}

function bCapturaGetFotos() { return [..._capturaFotos] }
function bCapturaLimpar()   { _capturaFotos = [] }

function bCapturaAdicionar(blob) {
  if (_capturaFotos.length >= 5) return false
  _capturaFotos.push(blob)
  return true
}

// ── Câmera nativa (app Capacitor) ─────────────────────────────
// No app instalado usamos a câmera nativa do Android (tela cheia,
// flash, zoom, foco por toque) via @capacitor/camera. A marca d'água
// é aplicada depois no canvas — mesmo pipeline da câmera web.
function bCameraEhNativa() {
  return !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.Camera)
}

async function bCameraNativaCapturar(brigadista, gps, source = 'CAMERA', contexto = {}) {
  let foto
  try {
    foto = await window.Capacitor.Plugins.Camera.getPhoto({
      source,                 // 'CAMERA' (câmera) ou 'PHOTOS' (galeria)
      resultType: 'base64',
      quality: 85,
      width: B_FOTO_MAX,
      correctOrientation: true,
      saveToGallery: false,
    })
  } catch { return null }   // brigadista cancelou ou negou permissão
  if (!foto?.base64String) return null

  const img = new Image()
  await new Promise((res, rej) => {
    img.onload = res
    img.onerror = rej
    img.src = `data:image/${foto.format ?? 'jpeg'};base64,${foto.base64String}`
  })

  const { canvas, ctx, w, h } = _bCanvasAjustado(img, img.naturalWidth, img.naturalHeight)
  await bCameraAguaMarca(ctx, w, h, brigadista, gps, contexto)

  return await _bEncodeFoto(canvas, gps)
}

// ── GPS ───────────────────────────────────────────────────────
function bGpsIniciar(onAtualizar) {
  if (!('geolocation' in navigator)) return

  const opt = { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }

  _gpsWatchId = navigator.geolocation.watchPosition(
    pos => {
      _gpsAtual = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy,
        alt: pos.coords.altitude,
        ts:  pos.timestamp,
      }
      if (onAtualizar) onAtualizar(_gpsAtual)
    },
    err => console.warn('[brigada-captura] GPS:', err),
    opt
  )
}

function bGpsParar() {
  if (_gpsWatchId != null) { navigator.geolocation.clearWatch(_gpsWatchId); _gpsWatchId = null }
}

function bGpsAtual() { return _gpsAtual }

async function bGpsUmaLeitura() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) { reject(new Error('GPS não disponível')); return }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy,
        alt: pos.coords.altitude,
        ts:  pos.timestamp,
      }),
      reject,
      { enableHighAccuracy: true, timeout: 15000 }
    )
  })
}

// ── EXIF GPS — injeta coordenadas no JPEG ────────────────────
// Insere um segmento APP1/EXIF mínimo com as tags GPS logo após o
// marcador SOI do JPEG gerado pelo canvas. Permite que aplicativos
// de gestão de fotos, GIS e sistemas legais leiam as coordenadas
// diretamente do arquivo, sem depender de metadados externos.
//
// Hoje o encode principal passa por js/foto-otimizar.js
// (fotoCanvasParaBlob → fotoInjetarExif), que cobre JPEG E WebP.
// Esta função continua como caminho de DEGRADAÇÃO (só JPEG) para quando
// aquele módulo não estiver carregado — a captura funciona como antes.
async function bInjetarExifGps(blob, gps) {
  if (!gps || !isFinite(gps.lat) || !isFinite(gps.lng)) return blob

  const temAlt = gps.alt != null && isFinite(gps.alt)

  // Graus decimais → [graus, minutos, segundos×100] como racionais EXIF
  function toRat(deg) {
    const d = Math.abs(deg)
    const g = Math.floor(d)
    const m = Math.floor((d - g) * 60)
    const s = Math.round(((d - g) * 60 - m) * 60 * 100)
    return [[g, 1], [m, 1], [s, 100]]
  }

  const latRat = toRat(gps.lat)
  const lonRat = toRat(gps.lng)
  const latRef = gps.lat >= 0 ? 0x4E : 0x53   // 'N' | 'S'
  const lonRef = gps.lng >= 0 ? 0x45 : 0x57   // 'E' | 'W'
  const altCm  = temAlt ? Math.round(Math.abs(gps.alt) * 100) : 0
  const altRef = (temAlt && gps.alt < 0) ? 1 : 0

  // ── Layout do bloco TIFF (little-endian) ──────────────────────
  // 0–7   TIFF header
  // 8–25  IFD0  (1 entrada: ponteiro GPS 0x8825)
  // 26–X  GPS IFD
  // X…    dados dos racionais (Lat, Lon, Alt)
  const nGps     = temAlt ? 6 : 4
  const gpsStart = 26
  const gpsEnd   = gpsStart + 2 + nGps * 12 + 4
  const offLat   = gpsEnd
  const offLon   = offLat + 24        // 3 racionais × 8 bytes
  const offAlt   = offLon + 24        // 3 racionais × 8 bytes
  const totalTiff = temAlt ? offAlt + 8 : offAlt

  const buf = new ArrayBuffer(totalTiff)
  const dv  = new DataView(buf)
  const u8  = new Uint8Array(buf)
  let p = 0

  const w16 = v => { dv.setUint16(p, v, true); p += 2 }
  const w32 = v => { dv.setUint32(p, v, true); p += 4 }
  const rat  = (n, d) => { w32(n); w32(d) }

  // TIFF header
  u8[0] = 0x49; u8[1] = 0x49; p = 2
  w16(0x002A); w32(8)

  // IFD0 — 1 entrada (GPS sub-IFD)
  p = 8; w16(1)
  w16(0x8825); w16(4); w32(1); w32(gpsStart)
  w32(0)

  // GPS IFD
  p = gpsStart; w16(nGps)
  // LatRef   ASCII 2 inline
  w16(0x0001); w16(2); w32(2); dv.setUint8(p, latRef); p += 4
  // Latitude RATIONAL 3 → offset
  w16(0x0002); w16(5); w32(3); w32(offLat)
  // LonRef   ASCII 2 inline
  w16(0x0003); w16(2); w32(2); dv.setUint8(p, lonRef); p += 4
  // Longitude RATIONAL 3 → offset
  w16(0x0004); w16(5); w32(3); w32(offLon)
  if (temAlt) {
    // AltRef  BYTE 1 inline
    w16(0x0005); w16(1); w32(1); dv.setUint8(p, altRef); p += 4
    // Altitude RATIONAL 1 → offset
    w16(0x0006); w16(5); w32(1); w32(offAlt)
  }
  w32(0)  // next IFD

  // Dados racionais
  p = offLat;  latRat.forEach(([n, d]) => rat(n, d))
  p = offLon;  lonRat.forEach(([n, d]) => rat(n, d))
  if (temAlt) { p = offAlt; rat(altCm, 100) }

  // Montar APP1: FF E1 + length (BE) + "Exif\0\0" + TIFF
  const tiff = u8
  const exifHdr = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00])  // "Exif\0\0"
  const payloadLen = exifHdr.length + tiff.length
  const app1 = new Uint8Array(4 + payloadLen)
  app1[0] = 0xFF; app1[1] = 0xE1
  app1[2] = ((payloadLen + 2) >> 8) & 0xFF
  app1[3] =  (payloadLen + 2)       & 0xFF
  app1.set(exifHdr, 4)
  app1.set(tiff, 4 + exifHdr.length)

  // Inserir após o SOI (FF D8) do JPEG original
  const orig = new Uint8Array(await blob.arrayBuffer())
  const out  = new Uint8Array(orig.length + app1.length)
  out.set(orig.subarray(0, 2))                // FF D8
  out.set(app1, 2)                            // APP1 com GPS
  out.set(orig.subarray(2), 2 + app1.length)  // resto do JPEG

  return new Blob([out], { type: 'image/jpeg' })
}

// ── Formatar coords para exibição ─────────────────────────────
function bGpsFormatarDMS(lat, lng) {
  const fmt = (deg, pos, neg) => {
    const d = Math.abs(deg)
    const g = Math.floor(d)
    const m = Math.floor((d - g) * 60)
    const s = ((d - g - m / 60) * 3600).toFixed(1)
    return `${g}°${m}'${s}" ${deg >= 0 ? pos : neg}`
  }
  return `${fmt(lat, 'N', 'S')}  ${fmt(lng, 'E', 'O')}`
}
