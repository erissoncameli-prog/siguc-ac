// ── Logos do Governo do Acre e da SEMA: fonte única das telas ─────────────────
// O cadastro é um só: Configurações › Logos (config_sistema.dados.logos, lido sem login). Quem usa este arquivo: a tela de entrada
// (js/tela-inicial.js), as páginas do pesquisador (js/portal.js) e os sete apps de campo (logosNoApp, no fim). Relatórios leem o
// mesmo cadastro por js/config-sistema.js.
// A logo do Acre tem muita margem vazia no arquivo: sem o corte ela sai com metade do tamanho da outra. A versão pequena fica no
// aparelho, porque o original pesa 640 KB. Logo trocada em Configurações muda de endereço e é lida de novo.

// Desenho sem a margem vazia, com o lado maior de até `lado` pontos
async function _logoCortada(url, lado) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; await i.decode()
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
  const k = Math.min(1, 560 / i.naturalWidth), m = tela(i.naturalWidth * k, i.naturalHeight * k), g = m.getContext('2d', { willReadFrequently: true })
  g.drawImage(i, 0, 0, m.width, m.height)
  const p = g.getImageData(0, 0, m.width, m.height).data
  const caixa = tem => {
    let x0 = m.width, y0 = m.height, x1 = -1, y1 = -1
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (tem((y * m.width + x) * 4)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null
  }
  // margem = transparente ou branca; logo toda branca só tem a transparência para dizer onde começa
  const [x, y, w, h] = (caixa(n => p[n + 3] > 12 && Math.min(p[n], p[n + 1], p[n + 2]) < 246) || caixa(n => p[n + 3] > 12) || [0, 0, m.width, m.height]).map(v => v / k)
  const vetor = /\.svg(\?|$)/i.test(url), s = Math.min(vetor ? Infinity : 1, lado / Math.max(w, h)), c = tela(w * s, h * s)
  c.getContext('2d', { willReadFrequently: true }).drawImage(i, -x * s, -y * s, i.naturalWidth * s, i.naturalHeight * s)
  let vazio = 0; for (let n = 3; n < p.length; n += 4) if (p[n] < 20) vazio++
  c.transparente = vazio > p.length / 4 * .1
  return c
}
async function logoJusta(url) { return (await _logoCortada(url, 560)).toDataURL('image/png') }

// Desenho todo branco, para as faixas escuras dos apps: o fundo claro some e cada ponto fica tão forte quanto a tinta dele.
async function logoBranca(url) {
  const c = await _logoCortada(url, 480), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), p = d.data
  const tinta = n => (1 - (p[n] * .299 + p[n + 1] * .587 + p[n + 2] * .114) / 255) * p[n + 3] / 255
  let soma = 0, cheio = 0; for (let n = 0; n < p.length; n += 4) { soma += tinta(n); cheio += p[n + 3] / 255 }
  const jaClara = c.transparente && soma < cheio * .1   // logo já branca, de fundo transparente: vale como veio
  for (let n = 0; n < p.length; n += 4) { p[n + 3] = jaClara ? p[n + 3] : Math.round(255 * Math.min(1, tinta(n) * 1.25)); p[n] = p[n + 1] = p[n + 2] = 255 }
  g.putImageData(d, 0, 0); return c.toDataURL('image/png')
}

// Versão para fundo escuro, sem placa branca: bloco de uma cor só com pouco contraste (as letras verdes e cinza) vira claro; brasão e barra
// amarela ficam como são. Devolve null se a logo não tem fundo transparente ou não pode ser lida: aí a página usa a placa.
async function logoNoEscuro(src) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode()
  const c = document.createElement('canvas'), w = c.width = i.naturalWidth, h = c.height = i.naturalHeight, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0)
  const d = g.getImageData(0, 0, w, h), p = d.data, luz = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  let vazio = 0; for (let n = 3; n < p.length; n += 4) if (p[n] < 20) vazio++
  if (vazio < w * h * .15) return null
  const cheia = x => { for (let y = 0; y < h; y++) if (p[(y * w + x) * 4 + 3] > 20) return true; return false }
  for (let x = 0; x < w; x++) {
    if (!cheia(x)) continue
    const x0 = x, cor = [[], [], []]; while (x < w && cheia(x)) x++
    for (let y = 0; y < h; y++) for (let k = x0; k < x; k++) { const n = (y * w + k) * 4; if (p[n + 3] > 240) for (let j = 0; j < 3; j++) cor[j].push(p[n + j]) }
    if (!cor[0].length) continue
    const m = cor.map(l => [...l].sort((a, b) => a - b)[l.length >> 1]), igual = cor[0].filter((_, k) => m.every((v, j) => Math.abs(cor[j][k] - v) < 28)).length / cor[0].length
    if (igual < .8 || .2126 * luz(m[0]) + .7152 * luz(m[1]) + .0722 * luz(m[2]) > .42) continue
    for (let y = 0; y < h; y++) for (let k = x0; k < x; k++) { const n = (y * w + k) * 4; p[n] = 246; p[n + 1] = 244; p[n + 2] = 236 }
  }
  g.putImageData(d, 0, 0); return c.toDataURL('image/png')
}

// { governo_url, secretaria_url } → [{ u, nome, src }] na ordem do timbre: Acre à esquerda, SEMA à direita
async function logosJustas(l) {
  let guardadas = {}; try { guardadas = JSON.parse(localStorage.getItem('siguc_logos')) || {} } catch (_) { /* navegação privada */ }
  const r = await Promise.all([[l?.governo_url, 'Governo do Acre'], [l?.secretaria_url, 'SEMA/AC']].filter(x => x[0]).map(async ([u, nome]) => ({ u, nome, src: /^data:image/.test(guardadas[u]) ? guardadas[u] : await logoJusta(u).catch(() => u) })))
  const novas = Object.fromEntries(r.filter(x => x.src !== x.u).map(x => [x.u, x.src]))
  if (Object.keys(novas).some(u => !guardadas[u])) try { localStorage.setItem('siguc_logos', JSON.stringify(novas)) } catch (_) { /* idem */ }
  return r
}

// ── Apps de campo ─────────────────────────────────────────────────────────────
// Brigadas, Biomonitor, Frota, Água, Diagnóstico, Projetos e Pesquisa. A página põe <div class="logos-faixa" data-logos-app></div>
// nas telas de login, senha e PIN (posição e tamanho em css/logos-app.css) e chama logosNoApp() uma vez. As logos guardadas no
// aparelho aparecem na hora, sem internet e sem login; a conferência do cadastro é por trás. Tirada de Configurações, some daqui.
const LOGOS_APP = [['gov', 'governo_url', 'Governo do Acre'], ['sec', 'secretaria_url', 'Secretaria de Estado do Meio Ambiente']]
let _logosApp = null
function _logosGuardadas() {
  if (!_logosApp) { try { _logosApp = JSON.parse(localStorage.getItem('siguc_logos_app')) } catch (_) { /* navegação privada */ } _logosApp = _logosApp || {} }
  return _logosApp
}
// { gov, sec } em branco, para desenhar em fundo escuro (também a marca d'água das fotos). Falta = null.
function logosBrancas() { const g = _logosGuardadas(); return { gov: g.gov?.src || null, sec: g.sec?.src || null } }

// Tela montada depois da abertura chama de novo.
function logosPintar() {
  const l = logosBrancas()
  document.querySelectorAll('[data-logos-app]').forEach(cx => {
    if (!cx.querySelector('img')) cx.innerHTML = LOGOS_APP.map(([k, , nome]) => `<img data-logo="${k}" alt="${nome}" hidden>`).join('')
    cx.querySelectorAll('img').forEach(i => { const src = l[i.dataset.logo]; i.hidden = !src; if (!src) i.removeAttribute('src'); else if (i.getAttribute('src') !== src) i.src = src })
    cx.classList.toggle('sem-logos', !l.gov && !l.sec)
  })
}

// Confere o cadastro. Sem resposta do servidor, ou se a logo nova não baixar, fica a que está no aparelho.
async function logosAtualizar() {
  try {
    await _dbReady
    const { data, error } = await db.from('config_sistema').select('logos:dados->logos').eq('id', 1).maybeSingle()
    if (error || !data) return logosBrancas()
    const antes = _logosGuardadas(), novas = {}
    for (const [k, campo] of LOGOS_APP) {
      const u = data.logos?.[campo]; if (!u) continue
      if (antes[k]?.u === u) { novas[k] = antes[k]; continue }
      try { novas[k] = { u, src: await logoBranca(u) } } catch (e) { console.warn('[logos]', e); if (antes[k]) novas[k] = antes[k] }
    }
    if (JSON.stringify(novas) !== JSON.stringify(antes)) {
      _logosApp = novas
      try { localStorage.setItem('siguc_logos_app', JSON.stringify(novas)) } catch (_) { /* sem espaço: vale só nesta abertura */ }
      logosPintar()
    }
  } catch (e) { console.warn('[logos]', e) }
  return logosBrancas()
}

function logosNoApp() {
  logosPintar(); logosAtualizar()
  let em = Date.now()
  const conferir = () => { em = Date.now(); logosAtualizar() }
  window.addEventListener('online', conferir)
  // O app fica dias aberto em segundo plano: confere ao voltar, no máximo a cada 10 minutos.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - em > 10 * 60e3) conferir() })
}
