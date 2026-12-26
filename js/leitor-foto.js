// ── SIGUC — Leitor de fotos ───────────────────────────────────────────────────────────────
// Lê duas coisas na foto que a pessoa já tira: o QR do cupom fiscal e o número do painel (hodômetro ou horímetro).
// Tudo no aparelho: a foto não é enviada para ler, e não precisa de permissão nova de câmera. O motor e os modelos (5,5 MB)
// são baixados uma vez, com internet; depois lê sem sinal. A leitura do painel é SUGESTÃO: quem confirma é a pessoa,
// vendo o pedaço da foto.
//   leitorFotoBaixar()                         guarda o que falta (chamar com folga, sem ninguém esperando)
//   leitorFotoPronto('cupom' | 'painel')       já dá para ler?
//   leitorFotoCodigo(foto)                     → texto do QR (ou do código de barras da nota) ou null
//   leitorFotoPainel(foto, ultima, medidor)    → { valor, recorte } ou null
// Medido em 26/12/2026. Painel: 37 fotos reais, 33 certas, 4 sem sugestão, nenhuma errada. Cupom: 48 fotos simuladas, 46 lidas
// (a jsQR, 40).

const LFT_ARQUIVOS = {   // impressão digital de cada um: o app é assinado, então só entra o arquivo que ele conhece
  cupom: { zxing: ['zxing-3.1.9.wasm.gz', 'e375bd40717fa2e3143baefd38c473b65ccc7050aebd9c9db8aaf837a4a829f3'] },
  painel: {
    wasm: ['ort-1.18.0-simd.wasm.gz', '5b29173836fdd8b964d4630255a9867d2b50ff0f3df7ef819b7bda8f05e8deb0'],
    acha: ['acha.onnx.gz', '153b9471b58b607d5ab1787bda0048d411a0d06329e94fa6269c6e1f735d4bee'],
    le: ['le.onnx.gz', 'cc1d025faf1a166088fb2e739358514f11edb8610499857834e669180fb7472a'],
  },
}
const LFT_GAVETA = 'leitor-foto'   // sem o prefixo siguc-: o pwa/sw.js apaga as gavetas com ele a cada versão
const _LFT_JS = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : ''
const _lftUrl = caminho => new URL(caminho, _LFT_JS).href
const _lftOrigem = () => window.Capacitor ? 'https://siguc-ac.vercel.app/js/vendor/leitor/' : _lftUrl('vendor/leitor/')

function leitorFotoSuportado() {
  try {
    return typeof Worker === 'function' && typeof DecompressionStream === 'function' && !!window.caches && !!window.crypto?.subtle &&
      WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]))   // o processador faz SIMD?
  } catch (_) { return false }
}
const _lftGuardado = async nome => (await caches.open(LFT_GAVETA)).match('/' + nome)
async function leitorFotoPronto(qual) {
  if (!leitorFotoSuportado()) return false
  try { return (await Promise.all(Object.values(LFT_ARQUIVOS[qual]).map(([n]) => _lftGuardado(n)))).every(Boolean) } catch (_) { return false }
}

let _lftBaixando = null
function leitorFotoBaixar() {
  if (!leitorFotoSuportado()) return Promise.resolve(false)
  return _lftBaixando = _lftBaixando || (async () => {
    try {
      const gaveta = await caches.open(LFT_GAVETA), lista = Object.values(LFT_ARQUIVOS).flatMap(Object.values)
      for (const [nome, digital] of lista) {
        if (await gaveta.match('/' + nome)) continue
        const r = await fetch(_lftOrigem() + nome)
        if (!r.ok) return false
        const dados = await r.arrayBuffer(), d = new Uint8Array(await crypto.subtle.digest('SHA-256', dados))
        if (Array.from(d, b => b.toString(16).padStart(2, '0')).join('') !== digital) return false
        await gaveta.put('/' + nome, new Response(dados))
      }
      for (const k of await gaveta.keys()) if (!lista.some(([n]) => k.url.endsWith('/' + n))) await gaveta.delete(k)   // de versão antiga
      return true
    } catch (_) { return false } finally { _lftBaixando = null }
  })()
}
const _lftAbrir = async nome => new Response((await _lftGuardado(nome)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()

async function _lftImagem(foto) {
  const im = new Image(), url = typeof foto === 'string' ? foto : URL.createObjectURL(foto)
  try { im.src = url; await im.decode() } finally { if (url !== foto) URL.revokeObjectURL(url) }
  return im
}
function _lftTela(im, lado) {
  const e = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas')
  c.width = Math.round(im.naturalWidth * e); c.height = Math.round(im.naturalHeight * e)
  c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height)
  return c
}
const _lftPontos = c => c.getContext('2d').getImageData(0, 0, c.width, c.height)
// Quem chama nunca fica sem resposta: falhou, é como se não tivesse lido, e o motivo vai para Saúde do Sistema.
function _lftFalhou(err) { if (typeof aeRegistrar === 'function') aeRegistrar(err, 'leitor-foto.js'); return null }

// ── Cupom ──
// ZXing (MIT). O QR pode ser pequeno numa foto do cupom inteiro: tenta primeiro a imagem reduzida, que é rápida, e vai aumentando.
let _lftZxing = null
async function leitorFotoCodigo(foto) {
  if (!await leitorFotoPronto('cupom')) return null
  try {
    await (_lftZxing = _lftZxing || (async () => {
      await new Promise((ok, falha) => {
        const s = document.createElement('script')
        s.src = _lftUrl('vendor/zxing-3.1.9.reader.js'); s.onload = ok; s.onerror = () => falha(new Error('zxing não abriu'))
        document.head.appendChild(s)
      })
      await ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: await _lftAbrir(LFT_ARQUIVOS.cupom.zxing[0]) }, fireImmediately: true })
    })().catch(e => { _lftZxing = null; throw e }))
    const im = await _lftImagem(foto), maior = Math.max(im.naturalWidth, im.naturalHeight)
    for (const lado of [1600, 2400, 4000]) {
      const lidos = await ZXingWASM.readBarcodes(_lftPontos(_lftTela(im, lado)), { formats: ['QRCode', 'Code128'], tryHarder: true, maxNumberOfSymbols: 4 })
      const bom = lidos.find(x => x.text && /\d{20}/.test(x.text))
      if (bom) return bom.text
      if (lado >= maior) break
    }
    return null
  } catch (err) { return _lftFalhou(err) }
}

// ── Painel ──
// A conta pesada roda em js/leitor-foto-painel.js, à parte, para a tela não travar. Fecha depois de um minuto parado (ocupa memória).
const LFT_LADO_PAINEL = 1440
let _lftProc = null, _lftVez = 0, _lftDescanso = null
const _lftEspera = new Map()
function _lftPedir(msg, passar) {
  return new Promise((ok, falha) => { const id = ++_lftVez; _lftEspera.set(id, { ok, falha }); _lftProc.postMessage({ ...msg, id }, passar) })
}
function _lftFechar(motivo) {
  if (_lftProc) _lftProc.terminate()
  _lftProc = null
  _lftEspera.forEach(e => e.falha(new Error(motivo || 'leitor fechado'))); _lftEspera.clear()
}
function _lftLigar() {
  if (_lftProc) return _lftProc.pronto
  _lftProc = new Worker(_lftUrl('leitor-foto-painel.js'))
  _lftProc.onmessage = ({ data }) => { const e = _lftEspera.get(data.id); _lftEspera.delete(data.id); if (e) data.erro ? e.falha(new Error(data.erro)) : e.ok(data) }
  _lftProc.onerror = ev => _lftFechar(ev.message)
  return _lftProc.pronto = (async () => {
    const [wasm, acha, le] = await Promise.all(Object.values(LFT_ARQUIVOS.painel).map(([n]) => _lftAbrir(n)))
    await _lftPedir({ tipo: 'abrir', motor: _lftUrl('vendor/ort-1.18.0.wasm-core.min.js'), wasm, acha, le }, [wasm, acha, le])
  })()
}
async function leitorFotoTextos(foto) {
  clearTimeout(_lftDescanso)
  const tela = _lftTela(await _lftImagem(foto), LFT_LADO_PAINEL)
  await _lftLigar()
  const px = _lftPontos(tela).data.buffer
  const { textos } = await _lftPedir({ tipo: 'ler', px, l: tela.width, a: tela.height }, [px])
  _lftDescanso = setTimeout(_lftFechar, 60000)
  return { textos, tela }
}
async function leitorFotoPainel(foto, ultima, medidor) {
  if (!(Number(ultima) > 0) || !await leitorFotoPronto('painel')) return null
  try {
    const { textos, tela } = await leitorFotoTextos(foto), achado = lftEscolher(textos, ultima, medidor)
    return achado && { valor: achado.valor, recorte: _lftRecorte(tela, achado.caixa) }
  } catch (err) { _lftFechar(); return _lftFalhou(err) }
}
function _lftRecorte(tela, { cx, cy, l, a, ang }) {
  const c = document.createElement('canvas'), alt = 96, e = alt / (a * 1.5)
  c.width = Math.min(640, Math.round((l + a * 0.8) * e)); c.height = alt
  const x = c.getContext('2d')
  x.translate(c.width / 2, alt / 2); x.scale(e, e); x.rotate(-ang); x.drawImage(tela, -cx, -cy)
  return c.toDataURL('image/jpeg', 0.85)
}

// ── Qual dos números do painel é o hodômetro ──────────────────────────────────────────────
// Há velocidade, relógio, viagem parcial. A última leitura do veículo diz qual é: tem de ser igual ou um pouco maior.
// Sem última leitura, ou na dúvida entre dois, não sugere nada (sem ela, 6 das 37 fotos saíam erradas).
const LFT_FAIXA = { hodometro: 5000, horimetro: 300 }
const _LFT_PARECE = { O: 0, o: 0, Q: 0, D: 0, U: 0, I: 1, l: 1, i: 1, S: 5, s: 5, B: 8, Z: 2, z: 2, E: 3, G: 6, b: 6, q: 9, g: 9, A: 4 }

function lftNumeros(texto, medidor) {
  const saida = []
  for (const parte of texto.split(/\s+/)) {
    const t = parte.replace(/(km|mi|h|hs|hrs|miles?)\.?$/i, ''), algarismos = (t.match(/\d/g) || []).length
    if (algarismos < 3 || algarismos * 2 < t.length) continue
    for (const m of t.replace(/[A-Za-z]/g, c => _LFT_PARECE[c] ?? c).match(/\d[\d.,]*/g) || []) {
      const dec = m.match(/^([\d.,]*\d)[.,](\d)$/), dig = m.replace(/\D/g, ''), inteiro = dec ? dec[1].replace(/\D/g, '') : dig
      if (inteiro.length < 3 || dig.length > 8 || lftEscala(dig)) continue
      saida.push({ n: dec && medidor === 'horimetro' ? Number(inteiro + '.' + dec[2]) : Number(inteiro) })
      // Em segunda opção: o ponto pode ser sujeira, e o último algarismo pode ser o décimo (roda de outra cor).
      if (dec) saida.push({ n: Number(dig), duvida: true })
      else if (dig.length >= 5) saida.push({ n: medidor === 'horimetro' ? Number(dig) / 10 : Math.floor(Number(dig) / 10), duvida: true })
    }
  }
  return saida
}
// "100120", "180200220": marcas do velocímetro lidas juntas.
function lftEscala(d) {
  const segue = (resto, antes) => !resto || [2, 3].some(k => {
    const v = Number(resto.slice(0, k))
    return resto.length >= k && resto[0] !== '0' && v % 10 === 0 && (antes == null || v - antes === 10 || v - antes === 20) && segue(resto.slice(k), v)
  })
  return d.length >= 4 && segue(d, null)
}
function lftEscolher(textos, ultima, medidor) {
  const tipo = medidor === 'horimetro' ? 'horimetro' : 'hodometro', base = Number(ultima) || 0
  if (base <= 0) return null
  let bons = []
  textos.forEach(t => { if (t.certeza >= 0.5) lftNumeros(t.texto, tipo).forEach(x => { if (x.n >= base && x.n <= base + LFT_FAIXA[tipo]) bons.push({ ...x, caixa: t.caixa }) }) })
  if (bons.some(x => !x.duvida)) bons = bons.filter(x => !x.duvida)
  return new Set(bons.map(x => x.n)).size === 1 ? { valor: bons[0].n, caixa: bons[0].caixa } : null
}

if (typeof module !== 'undefined') module.exports = { lftEscolher, lftNumeros, lftEscala }
