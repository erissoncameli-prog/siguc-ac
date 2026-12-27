// Peças comuns do filme: medidas, curvas de movimento e carga das imagens. Tudo é função do tempo t (segundos do filme).
export const F = window.FORMATO || { W: 1920, H: 1080 }, W = F.W, H = F.H, EM_PE = H > W
export const LIMA = '#c9e265', CHAO = '#050f0a', CLARO = '#f6f4ec'
export const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t
export const io = t => t * t * t * (t * (t * 6 - 15) + 10), sai = t => 1 - (1 - t) ** 4, entra = t => t ** 3, lin = t => t
export const mola = t => t >= 1 ? 1 : 1 - Math.exp(-6.5 * t) * Math.cos(9 * t)
export const p = (t, a, b, f = io) => f(lim((t - a) / (b - a)))
export const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
export const im = {}
export const carrega = l => Promise.all(Object.entries(l).map(([n, u]) => new Promise(ok => { const i = new Image(); i.onload = async () => { try { await i.decode() } catch (_) { /* segue */ } im[n] = i; ok() }; i.onerror = () => { console.error('sem imagem', u); ok() }; i.src = u })))
export const tela = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
export const ruido = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
