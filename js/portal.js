// ── Páginas do pesquisador: o que todas têm em comum ─────────────────────────
// Carregar depois de supabase-js e js/env-loader.js. Publica `db` (nulo até ptPronto), topo, rodapé, conta, avisos e campos.
// REGRA: nada usa `db` antes de `await ptPronto`. As telas já ficaram paradas em "Carregando…" por causa disso (26/12/2026).
// O topo sai de <header id="pt-topo" data-ativo="inicio|publicas|dados|pedido" data-conta="sim|nao|ver">:
//   sim = página que exige conta; nao = entrada e cadastro; ver = página pública, que mostra o menu da conta a quem está dentro.
//   data-logos = placa com as logos do Acre e da SEMA no alto; data-atalho="#id|Texto|Curto" = botão que pula para uma parte da página (curto = no celular).
let db
const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const PT_TITULACAO = { graduando: 'Graduando(a)', graduado: 'Graduado(a)', especialista: 'Especialista', mestrando: 'Mestrando(a)', mestre: 'Mestre', doutorando: 'Doutorando(a)', doutor: 'Doutor(a)', pos_doutor: 'Pós-doutor(a)' }
const PT_AREA = { ciencias_agrarias: 'Ciências Agrárias', ciencias_ambientais: 'Ciências Ambientais e Ecologia', ciencias_biologicas: 'Ciências Biológicas', ciencias_da_saude: 'Ciências da Saúde', ciencias_exatas: 'Ciências Exatas e da Terra',
  ciencias_humanas: 'Ciências Humanas', ciencias_sociais: 'Ciências Sociais Aplicadas', engenharias: 'Engenharias', linguistica: 'Linguística, Letras e Artes', multidisciplinar: 'Multidisciplinar', outro: 'Outra área' }
const ptOpcoes = (mapa, vazio = 'Escolha') => `<option value="">${vazio}</option>` + Object.entries(mapa).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')
const ptRascunhoChave = usuario => 'siguc_pedido_rascunho:' + usuario

const ptPronto = loadEnv().then(({ supabaseUrl, supabaseKey }) => (db = supabase.createClient(supabaseUrl, supabaseKey)))
ptPronto.catch(() => ptAviso('Sem conexão com o sistema. Recarregue a página em alguns minutos.', true))
// a página só monta depois do script inteiro lido
const ptIniciar = fn => ptPronto.then(fn).catch(e => { console.error('[portal]', e); ptAviso('Não foi possível carregar agora. Recarregue a página.', true) })

// Logos de Configurações › Logos, lidas uma vez. A margem vazia do arquivo é cortada, senão a do Acre sai com metade do tamanho da outra.
// A versão pequena fica no aparelho (siguc_logos): o arquivo original tem 640 KB. Logo trocada muda de endereço e é lida de novo.
async function ptLogoJusta(url) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; await i.decode()
  const k = Math.min(1, 560 / i.naturalWidth), c = document.createElement('canvas'), w = c.width = Math.round(i.naturalWidth * k), h = c.height = Math.round(i.naturalHeight * k), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(i, 0, 0, w, h)
  const p = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = (y * w + x) * 4; if (p[n + 3] > 12 && Math.min(p[n], p[n + 1], p[n + 2]) < 246) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } }
  if (x1 <= x0 || y1 <= y0) return url
  const r = document.createElement('canvas'); r.width = x1 - x0 + 1; r.height = y1 - y0 + 1; r.getContext('2d').drawImage(c, -x0, -y0)
  return r.toDataURL('image/png')
}
const ptLogos = ptPronto.then(() => db.from('config_sistema').select('dados').eq('id', 1).single()).then(async ({ data }) => {
  const l = data?.dados?.logos || {}
  let guardadas = {}; try { guardadas = JSON.parse(localStorage.getItem('siguc_logos')) || {} } catch (_) { /* navegação privada */ }
  const r = await Promise.all([[l.governo_url, 'Governo do Acre'], [l.secretaria_url, 'SEMA/AC']].filter(x => x[0]).map(async ([u, nome]) => ({ u, nome, src: /^data:image/.test(guardadas[u]) ? guardadas[u] : await ptLogoJusta(u).catch(() => u) })))
  const novas = Object.fromEntries(r.filter(x => x.src !== x.u).map(x => [x.u, x.src]))
  if (Object.keys(novas).some(u => !guardadas[u])) try { localStorage.setItem('siguc_logos', JSON.stringify(novas)) } catch (_) { /* idem */ }
  return r
}).catch(() => [])
const ptPorLogos = el => ptLogos.then(l => { if (el && l.length) { el.innerHTML = l.map(x => `<img src="${esc(x.src)}" alt="${x.nome}">`).join(''); el.hidden = false } })

function ptTopo(logado) {
  const h = $('pt-topo'); if (!h) return
  const a = h.dataset.ativo, item = (id, url, txt) => `<a href="${url}"${a === id ? ' aria-current="page"' : ''}>${txt}</a>`
  h.className = 'pt-topo'
  const [alvo, rot, curto] = (h.dataset.atalho || '').split('|')
  h.innerHTML = `<div>${'logos' in h.dataset ? '<span class="pt-placa" hidden></span>' : ''}<a class="pt-marca" href="${logado ? 'portal-pesquisador.html' : 'login-pesquisador.html'}">SIGUC</a>
    <nav class="pt-nav" aria-label="Páginas">${logado ? item('inicio', 'portal-pesquisador.html', 'Minhas pesquisas') : ''}${item('publicas', 'pesquisas-publicas.html', logado ? '<span class="pt-so-largo">Pesquisas&nbsp;</span><span>publicadas</span>' : 'Pesquisas publicadas')}${logado ? item('dados', 'perfil-pesquisador.html', 'Meus dados') : ''}</nav>
    <div class="pt-dir"><button type="button" class="pt-bt" id="pt-ajuda" hidden>Ajuda</button>${window.SigucTema ? SigucTema.seletorHTML() : ''}${rot ? `<a class="pt-atalho" href="${esc(alvo)}"><span>${esc(rot)}</span><span>${esc(curto || rot)}</span></a>` : ''}
      ${logado ? '<button type="button" class="pt-bt" id="pt-sair">Sair</button>' : a === 'entrar' ? '' : '<a class="btn btn-secondary" href="login-pesquisador.html">Entrar</a>'}</div></div>`
  ptPorLogos(h.querySelector('.pt-placa'))
}
function ptRodape() {
  const f = $('pt-rodape'); if (!f) return
  f.className = 'pt-rodape'
  f.innerHTML = '<div><span class="pt-logos" hidden></span><p>Secretaria de Estado do Meio Ambiente do Acre</p><a href="privacidade-pesquisador.html">Privacidade</a><a href="../index.html">Sou servidor</a></div>'
  ptPorLogos(f.querySelector('.pt-logos'))   // sem logo, o texto basta
}

// Conta aberta e ativa, ou volta para a entrada. Falha de rede NÃO derruba a sessão: lança, e a página avisa.
async function ptExigirConta(voltar = '') {
  const { data: { session }, error: semRede } = await db.auth.getSession()
  if (semRede?.name === 'AuthRetryableFetchError') throw semRede   // sessão vencida e sem rede para renovar: ela continua guardada
  if (!session) { location.replace('login-pesquisador.html' + voltar); return null }
  const { data, error } = await db.from('pesquisadores').select('*').eq('user_id', session.user.id).maybeSingle()
  if (error) throw error
  // Só esta sessão: a mesma conta pode ser de servidor ou de monitor e valer nas outras telas
  if (!data || !data.ativo) { await db.auth.signOut({ scope: 'local' }); location.replace('login-pesquisador.html?msg=sem_conta'); return null }
  return data
}
async function ptSair(b) {
  const { data: { session } } = await db.auth.getSession(), k = session && ptRascunhoChave(session.user.id)
  let tem = false; try { tem = !!(k && localStorage.getItem(k)) } catch (_) { /* navegação privada */ }
  if (tem && b.dataset.certeza !== '1') {   // o rascunho tem CPF da equipe: não fica no computador depois de sair
    b.dataset.certeza = '1'; b.textContent = 'Sair mesmo?'; ptAviso('Há um pedido em rascunho neste computador. Se você sair, ele será apagado.', true)
    setTimeout(() => { b.dataset.certeza = ''; b.textContent = 'Sair' }, 6000); return
  }
  if (tem) localStorage.removeItem(k)
  window.ptSaindo = true
  await db.auth.signOut({ scope: 'local' }); location.replace('login-pesquisador.html')
}

function ptAviso(msg, erro = false) {
  let el = $('toast-pub')
  if (!el) { el = document.createElement('div'); el.id = 'toast-pub'; el.setAttribute('role', 'status'); document.body.appendChild(el) }
  el.textContent = msg; el.className = 'toast-pub show' + (erro ? ' erro' : '')
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), erro ? 6000 : 3500)
}
// Trava o botão e diz o que está acontecendo; devolve quem desfaz. A largura não muda.
function ptEspera(b, txt) {
  const antes = b.textContent; b.style.minWidth = b.offsetWidth + 'px'; b.disabled = true; b.textContent = txt
  return () => { b.disabled = false; b.textContent = antes; b.style.minWidth = '' }
}
// Erros ao lado do campo: ptErros([['id', 'texto'] | falso…]) devolve true quando não há nenhum
function ptErros(lista) {
  document.querySelectorAll('.pt-err').forEach(x => x.remove())
  document.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby') })
  const erros = lista.filter(Boolean)
  for (const [id, txt] of erros) {
    const c = $(id); c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', 'e-' + id)
    c.insertAdjacentHTML('afterend', `<span class="pt-err" id="e-${id}" role="alert">${esc(txt)}</span>`)
  }
  if (erros.length) $(erros[0][0]).focus()
  return !erros.length
}
function ptCaixa(id, txt) { const e = $(id); e.textContent = txt || ''; e.hidden = !txt }

function validarCPF(cpf) {
  cpf = String(cpf).replace(/\D/g, '')
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +cpf[i] * (n + 1 - i); return (s * 10) % 11 % 10 }
  return dv(9) === +cpf[9] && dv(10) === +cpf[10]
}
const ptCPF = v => String(v || '').replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2')
document.addEventListener('input', ev => { if (ev.target.matches('[data-cpf]')) ev.target.value = ptCPF(ev.target.value) })
const ptEmailOk = e => /^\S+@\S+\.\S+$/.test(e)
const ptSenhaFalta = s => [s.length < 8 && 'pelo menos 8 caracteres', !/[A-Z]/.test(s) && 'uma letra maiúscula', !/[a-z]/.test(s) && 'uma letra minúscula', !/\d/.test(s) && 'um número'].filter(Boolean)

// Janela com documento longo: fecha no Esc quando `fechavel`. Devolve o elemento.
function ptJanela(cabeca, corpo, pe, fechavel) {
  const origem = document.activeElement, ov = document.createElement('div')
  ov.className = 'portal pt-janela'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Documento')
  ov.innerHTML = `<div><header>${cabeca}</header><div class="pt-doc" tabindex="0">${corpo}</div><footer>${pe}</footer></div>`
  ov.fechar = () => { document.removeEventListener('keydown', tecla, true); ov.remove(); origem?.focus?.() }
  const tecla = ev => {
    if (ev.key === 'Escape' && fechavel) ov.fechar()
    if (ev.key !== 'Tab') return
    const f = [...ov.querySelectorAll('a[href], button:not(:disabled), input, [tabindex="0"]')], i = f.indexOf(document.activeElement)
    if (ev.shiftKey ? i <= 0 : i === f.length - 1) { ev.preventDefault(); f[ev.shiftKey ? f.length - 1 : 0].focus() }
  }
  document.addEventListener('keydown', tecla, true)
  if (fechavel) ov.addEventListener('click', ev => { if (ev.target === ov || ev.target.closest('[data-fechar]')) ov.fechar() })
  document.body.appendChild(ov); ov.querySelector('.pt-doc').focus()
  return ov
}

document.addEventListener('click', ev => {
  if (ev.target.closest('#pt-ajuda')) return guiaAbrirCentral()
  const s = ev.target.closest('#pt-sair'); if (s) ptSair(s)
})
{
  const modo = $('pt-topo')?.dataset.conta
  ptTopo(modo === 'sim'); ptRodape()
  if (modo === 'ver') ptPronto.then(() => db.auth.getSession()).then(r => { if (r.data?.session) ptTopo(true) }).catch(() => {})
}
