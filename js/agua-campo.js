// ── SIGUC Qualidade da Água — regras do app de campo e da mesa ──
// Só regra pura: número digitado, data local, prazo e leitura do erro de envio.
// Usado por pages/agua-app.html, js/agua-sync.js e js/agua-lancamento.js (e testável fora do navegador).

const A_SESSAO = 'siguc-agua-session'   // chave da sessão do Supabase neste app (localStorage)

// Dia de hoje no fuso do aparelho. toISOString() é UTC: no Acre, depois das 19h, já é amanhã.
function aDiaLocal(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Campanha de uma data. São quatro por ano, duas por período de certificação; janeiro ainda é a de dezembro.
// Quem decide é o banco (_agua_campanha_da_data, migration 416); aqui é a mesma regra para o app sem internet.
function aCampanhaDaData(dia) {
  const [a, m, d] = String(dia).split('-').map(Number), n = m * 100 + d
  const i = n < 200 || n > 1115 ? 3 : n <= 520 ? 0 : n < 800 ? 1 : 2
  const ano = m === 1 ? a - 1 : a
  return { ano, ordem: ['primeira', 'segunda', 'terceira', 'quarta'][i], nome: `${['mar', 'jun', 'set', 'dez'][i]}/${ano}`,
    rotulo: `${2 * (ano - 2026) + (i < 2 ? 19 : 20)}º período, ${i % 2 ? 2 : 1}ª campanha` }
}

// WebView antiga não tem crypto.randomUUID.
function aUuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

// Número digitado com vírgula ou ponto, seja qual for o idioma do aparelho.
// null = campo vazio; NaN = não é número (a tela pede para conferir).
function aLerNumero(txt) {
  let s = String(txt ?? '').replace(/\s/g, '')
  if (!s) return null
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.')
  if (v >= 0 && p >= 0) {                       // os dois: o último é o decimal
    s = v > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (v >= 0) s = s.replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN
}

// Como o número volta para o campo (vírgula, sem arredondar).
function aNumeroNoCampo(n) { return n == null ? '' : String(n).replace('.', ',') }

// Espera no máximo `ms`. Devolve null se o prazo acabar ou a promessa falhar.
function aComPrazo(promessa, ms) {
  let t
  return Promise.race([
    Promise.resolve(promessa).catch(e => { console.warn('[agua]', e?.message || e); return null }),
    new Promise(r => { t = setTimeout(() => r(null), ms) }),
  ]).finally(() => clearTimeout(t))
}

// fetch com prazo: sem ele, sinal fraco deixa a chamada pendurada e trava a fila inteira.
function aFetchComPrazo(url, opts = {}) {
  if (opts.signal || typeof AbortController !== 'function') return fetch(url, opts)
  const u = String(url?.url || url)
  const ms = u.includes('/storage/') ? 90000 : 30000
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(t))
}

// SHA-256 de um arquivo, em hexadecimal.
async function aSha256(blob) {
  const b = await crypto.subtle.digest('SHA-256', await new Response(blob).arrayBuffer())
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('')
}

// Envia foto ou laudo com a impressão digital no nome: repetir o envio cai no mesmo arquivo, e
// nenhum arquivo já enviado é trocado (o banco também não deixa, migration 410).
async function aSubirArquivo(db, bucket, pasta, blob, ext) {
  const sha256 = await aSha256(blob), area = db.storage.from(bucket)
  const caminho = `${pasta}/${sha256}.${ext}`
  const { error } = await area.upload(caminho, blob, { contentType: blob.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg') })
  const jaEsta = error && (String(error.statusCode ?? error.status) === '409' || /already exists|duplicate/i.test(`${error.error || ''} ${error.message || ''}`))
  if (error && !jaEsta) throw error
  return { sha256, url: area.getPublicUrl(caminho).data.publicUrl }
}

// Espera depois de PIN errado: quatro erros livres, depois 1, 2, 5 e 15 minutos. Nada é apagado.
function aPinEspera(erros) { return erros < 5 ? 0 : [1, 2, 5, 15][Math.min(erros - 5, 3)] * 60e3 }

// Queda de rede não é recusa: a coleta continua na fila e ninguém precisa fazer nada.
function aErroDeRede(e) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!e) return false
  const st = Number(e.status ?? e.statusCode)
  if (e.name === 'AbortError' || e.status === 0 || st >= 500) return true
  if (/^(PGRST00[0-3]|57014|53\d{3})$/.test(e.code || '')) return true
  return /fetch|network|load failed|abort|internet connection|connection was lost|timed? ?out|gateway/i.test(e.message || '')
}

function aErroDeSessao(e) {
  return /^PGRST30[1-3]$/.test(e?.code || '') || /jwt|not authenticated/i.test(e?.message || '')
}

// Motivo da recusa em português, para quem está em campo.
function aMotivoRecusa(e) {
  const c = String(e?.code || ''), txt = `${e?.message || ''} ${e?.details || ''}`
  if (/^agua: /.test(e?.message || '')) return e.message.slice(6)   // recusa escrita pelo banco para a pessoa
  if (c === '23505' && /codigo_amostra/.test(txt)) return 'Este código de amostra já foi usado em outra coleta. Toque em Corrigir e confira o código do frasco.'
  if (c === '42501' || /row-level security|permission denied/i.test(txt)) return 'Sua conta não tem permissão para enviar coletas. Fale com a gestão do módulo.'
  if (c === '23503') return 'O ponto ou o equipamento escolhido não existe mais no sistema. Atualize a lista de pontos e corrija a coleta.'
  if (/^(22|23)/.test(c)) return 'O sistema não aceitou um dos valores. Toque em Corrigir e confira os números e a data.'
  return 'O sistema não aceitou o envio. Tente de novo; se continuar, avise o suporte.'
}

if (typeof module !== 'undefined') module.exports = { aDiaLocal, aCampanhaDaData, aLerNumero, aNumeroNoCampo, aComPrazo, aErroDeRede, aErroDeSessao, aMotivoRecusa, aPinEspera }
