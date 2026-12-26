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

// ── Campanha: o que falta, o que está perto (tela Campanha, com ou sem internet) ──
// "Dezembro de 2026" para o topo da tela.
function aCampanhaMes(c) {
  const [m, ano] = c.nome.split('/')
  return `${{ mar: 'Março', jun: 'Junho', set: 'Setembro', dez: 'Dezembro' }[m]} de ${ano}`
}

// Extrai { lat, lng } do ponto (GeoJSON ou 'POINT(lng lat)' do PostgREST).
function agLatLngDeGeom(geom) {
  if (Array.isArray(geom?.coordinates)) return { lat: Number(geom.coordinates[1]), lng: Number(geom.coordinates[0]) }
  const m = String(geom || '').match(/POINT\s*\(([^ ]+) ([^ )]+)\)/i)
  return m ? { lat: parseFloat(m[2]), lng: parseFloat(m[1]) } : null
}

// Metros entre dois pontos (haversine): só para "a 40 m" e para a divergência.
function agDistanciaMetros(a, b) {
  if (!a || !b) return null
  const rad = d => d * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

function aDistanciaTexto(m) {
  if (m == null) return ''
  if (m < 1000) return `${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m`
  return `${m < 10000 ? (m / 1000).toFixed(1).replace('.', ',') : Math.round(m / 1000)} km`
}

// 'AAAA-MM-DD' → "hoje", "ontem" ou "12/12" (com o ano, se for outro).
function aDiaTexto(dia, agora = new Date()) {
  const ontem = new Date(agora); ontem.setDate(ontem.getDate() - 1)
  if (dia === aDiaLocal(agora)) return 'hoje'
  if (dia === aDiaLocal(ontem)) return 'ontem'
  const [a, m, d] = String(dia).split('-')
  return `${d}/${m}${Number(a) === agora.getFullYear() ? '' : '/' + a}`
}

// Momento (ISO ou milissegundos) → "hoje, 07:40".
function aQuandoTexto(t, agora = new Date()) {
  const d = new Date(t)
  return Number.isNaN(+d) ? '' : `${aDiaTexto(aDiaLocal(d), agora)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Situação de cada ponto na campanha de `dia`. `sistema` = coletas que o servidor já tem (de qualquer pessoa);
// `aparelho` = as deste celular, enviadas ou não: o que a pessoa faz vale na hora.
// Vem antes quem falta, do mais perto para o mais longe; sem posição, em ordem alfabética.
function aPainelCampanha({ pontos, sistema = [], aparelho = [], pos = null, dia }) {
  const camp = aCampanhaDaData(dia), feita = new Map()
  const anotar = (id, c) => { const a = feita.get(id); if (!a || `${c.data}${c.hora || ''}` > `${a.data}${a.hora || ''}`) feita.set(id, c) }
  for (const c of sistema) if (c.ano === camp.ano && c.ordem === camp.ordem) anotar(c.ponto_id, { data: c.data, hora: c.hora })
  for (const r of aparelho) {
    const k = r.data_coleta && aCampanhaDaData(r.data_coleta)
    if (k && k.ano === camp.ano && k.ordem === camp.ordem) anotar(r.ponto_id, { data: r.data_coleta, hora: r.hora_coleta?.slice(0, 5), aqui: r.status !== 'confirmado' })
  }
  const lista = (pontos || []).map(p => ({ id: p.id, nome: p.nome, rio: p.rio, dist: agDistanciaMetros(pos, agLatLngDeGeom(p.geom)), coleta: feita.get(p.id) || null }))
  lista.sort((a, b) => !!a.coleta - !!b.coleta ||
    (a.coleta ? `${b.coleta.data}${b.coleta.hora || ''}`.localeCompare(`${a.coleta.data}${a.coleta.hora || ''}`)
      : (a.dist ?? Infinity) - (b.dist ?? Infinity) || 0) || a.nome.localeCompare(b.nome, 'pt-BR'))
  const feitos = lista.filter(p => p.coleta).length
  return { camp, lista, total: lista.length, feitos, perto: pos && lista[0] && !lista[0].coleta ? lista[0] : null }
}

// O aparelho está pronto para um dia sem sinal? Devolve o que falta, na ordem em que importa.
function aPreparo({ pontos, faixas, etiquetas, sondas }) {
  const falta = []
  if (!pontos) falta.push('a lista de pontos')
  if (!faixas) falta.push('as faixas usuais de cada ponto')
  if (!sondas) falta.push('a lista de sondas')
  if (etiquetas < 1) falta.push('etiquetas reservadas')
  return { pronto: !falta.length, falta }
}

const aPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const aJuntar = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || ''

// ── Coleta em etapas ──
const A_ETAPAS = [['local', 'Local'], ['medir', 'Medir'], ['amostra', 'Amostra e foto'], ['conferir', 'Conferir']]

// Em que etapa se resolve o que o sistema recusou (texto do banco, migration 410).
function aEtapaDaRecusa(motivo) {
  const m = String(motivo || '').toLowerCase()
  if (/código/.test(m)) return 'amostra'
  if (/data|ponto/.test(m)) return 'local'
  return /foto/.test(m) ? 'amostra' : 'conferir'
}

// Por que faltou, em um toque. O código vai ao banco (agua_coletas.faltas_motivos, migration 420); o texto é este.
// O do GPS o próprio aparelho sabe dizer: ninguém precisa responder.
const A_FALTAS = {
  gps: { sem: 'Sem localização', opcoes: { sem_sinal: 'o GPS não achou sinal', desligado: 'localização desligada no aparelho', outro_dia: 'coleta lançada em outro dia' } },
  foto: { sem: 'Sem foto', opcoes: { chuva: 'Chuva', camera: 'Câmera com problema', esquecida: 'Saí do ponto sem tirar', outro: 'Outro motivo' } },
  medicao: { sem: 'Faltou medir', opcoes: { sonda_defeito: 'Sonda com problema', sem_sonda: 'Fui sem a sonda', nao_mede: 'A sonda não mede isso', rio: 'O rio não deixou medir', outro: 'Outro motivo' } },
}
function aMotivoGps(erro) { return erro?.code === 1 ? 'desligado' : 'sem_sinal' }

// { foto: 'chuva' } → "Sem foto: chuva". Código que esta versão não conhece aparece como veio.
function aFaltasTexto(faltas) {
  return Object.keys(A_FALTAS).filter(k => faltas?.[k])
    .map(k => { const t = A_FALTAS[k].opcoes[faltas[k]] || faltas[k]; return `${A_FALTAS[k].sem}: ${t[0].toLowerCase()}${t.slice(1)}` }).join('. ')
}

if (typeof module !== 'undefined') module.exports = { aDiaLocal, aCampanhaDaData, aLerNumero, aNumeroNoCampo, aComPrazo, aErroDeRede, aErroDeSessao, aMotivoRecusa, aPinEspera,
  aCampanhaMes, agLatLngDeGeom, agDistanciaMetros, aDistanciaTexto, aDiaTexto, aQuandoTexto, aPainelCampanha, aPreparo, aEtapaDaRecusa, aMotivoGps, aFaltasTexto }
