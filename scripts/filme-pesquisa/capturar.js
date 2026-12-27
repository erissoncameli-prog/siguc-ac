const { chromium } = require('playwright'); const fs = require('fs'), path = require('path')
const REPO = path.join(__dirname, '../..'), B = 'http://localhost:5500', OUT = __dirname + '/out'
const pub = JSON.parse(fs.readFileSync(__dirname + '/publico.json'))
const dia = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA')
const semNome = () => { // troca o nome antigo na tela, só na gravação
  const tr = r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) if (/SIGUC/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/SIGUC(-AC)?/g, 'SEMA/AC') }
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(x => x.nodeType === 1 ? tr(x) : x.nodeType === 3 && /SIGUC/.test(x.nodeValue) && (x.nodeValue = x.nodeValue.replace(/SIGUC(-AC)?/g, 'SEMA/AC'))))).observe(document, { childList: true, subtree: true })
}
const UC = { id: 'uc1', nome: 'Parque Estadual Chandless' }
const PESQ = { id: 'p1', numero_processo: 'PESQ/SEMA-AC/2027/0004', titulo: 'Aves de sub-bosque em floresta com bambu', tipo: 'fauna', etapa: 'pareceres', historico: [], criado_em: dia(-12) + 'T12:00:00Z', token_publico: 'tok', pesquisador_nome: 'Marina Exemplo', uc_nome: UC.nome, unidades_conservacao: { nome: UC.nome }, data_inicio_prevista: dia(60), data_fim_prevista: dia(240), prazo_etapa: dia(18), documentos: [] }
const CAMPO = { ...PESQ, id: 'p2', titulo: 'Peixes dos igarapés do Antimary', etapa: 'em_campo', aap_numero: 'AAP/SEMA-AC/2026/0012', aap_validade: dia(160), aap_qr_token: 'q', uc_nome: 'Floresta Estadual do Antimary', unidades_conservacao: { nome: 'Floresta Estadual do Antimary' } }
const doc = (id, tipo, nome, s) => ({ id, tipo, tipo_nome: nome, nome: tipo + '.pdf', situacao: s, criado_em: dia(-12), caminho: 'x', sha256: 'a'.repeat(64), versao: 1, nivel: 'interno', tamanho: 340000 })
const DOCS = [doc('d1', 'oficio', 'Ofício', 'aceito'), doc('d2', 'formulario', 'Formulário de solicitação', 'aceito'), doc('d3', 'proposta', 'Projeto de pesquisa', 'aceito'), doc('d4', 'sisbio', 'Licença SISBIO', 'aceito')]
const DET = { pesquisa: { ...PESQ, complementacao_solicitada: false }, uc: UC, eh_pesquisador: true, relatorios: [], decisoes: [], exigidos: [], documentos: DOCS, historico: [{ para: 'submetida', texto: 'Pedido enviado.', em: dia(-12) + 'T13:10:00Z' }, { para: 'pareceres', texto: 'Documentos conferidos. O pedido foi para os dois pareceres técnicos.', em: dia(-6) + 'T14:20:00Z' }] }
async function ctx(br, { w = 1920, h = 1080, dpr = 1, tema = 'claro', movel = false, extra = {} } = {}) {
  const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: movel, hasTouch: movel, locale: 'pt-BR', timezoneId: 'America/Rio_Branco', permissions: ['geolocation'], geolocation: { latitude: -9.42, longitude: -68.13, accuracy: 5 }, ...extra })
  const p = await c.newPage()
  p.on('pageerror', e => console.log('erro pagina', e.message.slice(0, 160)))
  await p.route('**/*', r => { const u = new URL(r.request().url())
    if (u.origin === B) return r.continue()
    if (u.hostname === 'supabase.falso') return r.fulfill({ status: 200, body: '' })
    if (/fonts\.(googleapis|gstatic)/.test(u.hostname)) return r.continue()
    return r.abort() })
  await p.addInitScript(semNome); await p.addInitScript(t => { localStorage.setItem('siguc_tema', t); localStorage.setItem('siguc_ajuda_convite', '1') }, tema)
  return p
}
const portal = (p, cfg) => p.addInitScript(cfg => {
  window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' }); window.loadEnv = () => window._sigucEnvPromise
  const s = { user: { id: 'u1', email: 'marina@exemplo.invalid' }, access_token: 't' }
  const conta = { id: 'c1', user_id: 'u1', nome_completo: 'Marina Exemplo', email: 'marina@exemplo.invalid', ativo: true, instituicao: 'Universidade Exemplo', rg: '1', telefone: '1', titulacao: 'doutorado', area_formacao: 'biologia' }
  const resp = n => ({ 'rpc:pesquisa_banco_publico': cfg.pub, 'rpc:pesq_detalhe': cfg.det, 'rpc:pesq_campo': cfg.campo || null, 'rpc:buscar_pesquisa_por_token': cfg.pesq, 'from:pesquisadores': conta, 'from:pesquisas': cfg.lista || [], 'from:unidades_conservacao': cfg.ucs || [], 'rpc:validar_aap': cfg.val, 'from:config_sistema': null }[n] ?? cfg.rpc?.[n] ?? null)
  const q = n => { const x = new Proxy({}, { get: (t, k) => k === 'then' ? (ok, er) => Promise.resolve({ data: resp(n), error: null }).then(ok, er) : k === 'catch' ? undefined : () => x }); return x }
  window.supabase = { createClient: () => ({ from: t => q('from:' + t), rpc: f => q('rpc:' + f), auth: { getSession: async () => ({ data: { session: cfg.logado === false ? null : s } }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }, storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: '' } }) }) } }) }
}, cfg)
const foto = (p, n, o = {}) => p.screenshot({ path: `${OUT}/${n}.png`, ...o })
const fecha = p => p.evaluate(() => document.querySelectorAll('.guia-convite,.guia-fab,.pt-convite,.ajuda-convite').forEach(e => e.remove()))
const passos = {
  async publica(br) {
    const p = await ctx(br); await portal(p, { pub, logado: false }); await p.goto(B + '/pages/pesquisas-publicas.html'); await p.waitForTimeout(3500)
    const secs = ['acre', 'unidades', 'chandless', 'rio', 'mata', 'mamiferos', 'borboletas', 'pererecas', 'acervo']
    for (const s of secs) { await p.evaluate(id => { const e = document.getElementById('v-' + id); scrollTo(0, e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * .28) }, s); await p.waitForTimeout(1600); await foto(p, 'pub-' + s) }
    await p.evaluate(() => { const e = document.getElementById('pp-estudos'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 60) }); await p.waitForTimeout(1500); await foto(p, 'pub-lista')
    await p.fill('#pp-q', 'palmeiras'); await p.waitForTimeout(1200); await foto(p, 'pub-busca'); await p.context().close()
  },
  async portal(br) {
    for (const tema of ['claro', 'escuro']) {
      let p = await ctx(br, { tema }); await portal(p, { logado: false }); await p.goto(B + '/pages/login-pesquisador.html'); await p.waitForTimeout(1200); await foto(p, 'login-' + tema); await p.context().close()
      p = await ctx(br, { tema }); await portal(p, { lista: [{ ...PESQ, complementacao_solicitada: true, complementacao_motivo: 'Falta a licença SISBIO com o nome de quem vai coletar.', complementacao_prazo: dia(9) }, CAMPO] }); await p.goto(B + '/pages/portal-pesquisador.html'); await p.waitForTimeout(1500); await fecha(p); await foto(p, 'inicio-' + tema); await p.context().close()
      p = await ctx(br, { tema }); await portal(p, { pesq: PESQ, det: DET }); await p.goto(B + '/pages/pesquisa-status.html?token=tok'); await p.waitForTimeout(1500); await fecha(p); await foto(p, 'status-' + tema); await p.context().close()
      p = await ctx(br, { tema }); await portal(p, { ucs: [UC, { id: 'uc2', nome: 'Floresta Estadual do Antimary' }] }); await p.goto(B + '/pages/pesquisa-publica.html'); await p.waitForTimeout(1500); await fecha(p); await foto(p, 'pedido1-' + tema)
      await p.evaluate(() => { document.getElementById('in-aceito').checked = true; try { mostrar('projeto') } catch (e) { console.log(e.message) }
        const v = { titulo: 'Aves de sub-bosque em floresta com bambu', resumo: 'O estudo compara as aves do sub-bosque em trechos com e sem bambu, com redes de neblina e pontos de escuta, em duas estações do ano.', uc: 'uc1', tipo: 'fauna' }; for (const k in v) { const e = document.getElementById('p-' + k); e.value = v[k]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) } })
      await p.waitForTimeout(700); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'pedido2-' + tema)
      await p.evaluate(() => { document.getElementById('p-coleta').checked = true; try { condicionais(); mostrar('documentos') } catch (e) { console.log(e.message) } scrollTo(0, 0) }); await p.waitForTimeout(500); await foto(p, 'pedido3-' + tema); await p.context().close()
    }
  },
  async mesa(br) {
    const P = (id, etapa, t, e) => ({ id, numero: 'PESQ/SEMA-AC/2027/' + id, titulo: t, tipo: 'fauna', etapa, uc_id: 'uc1', uc: 'Parque Estadual Chandless', pesquisador: 'Pesquisador(a) Exemplo', instituicao: 'Universidade Exemplo', vez: null, rodada: 1, ...e })
    const PAINEL = [P('0011', 'submetida', 'Morcegos frugívoros e dispersão de sementes', { prazo: dia(9), vez: [{ nome: 'Você', tarefa: 'Conferir os documentos', eu: true }] }), P('0010', 'submetida', 'Dinâmica do carbono em floresta com bambu', { prazo: dia(14), com_pesquisador: true, uc: 'Floresta Estadual do Mogno' }), P('0009', 'pareceres', 'Aves de sub-bosque em floresta com bambu', { prazo: dia(18), vez: [{ nome: 'Gestão da UC', tarefa: 'Parecer da UC' }, { nome: 'Biodiversidade', tarefa: 'Parecer da biodiversidade' }] }), P('0008', 'decisao', 'Uso de palmeiras por comunidades do entorno', { prazo: dia(12), uc: 'Floresta Estadual do Antimary', vez: [{ nome: 'Diretoria', tarefa: 'Decidir' }] }), P('0007', 'termos', 'Qualidade da água em lagos de várzea', { prazo: dia(6), com_pesquisador: true, uc: 'APA Lago do Amapá' }), P('0006', 'em_campo', 'Peixes dos igarapés do Antimary', { uc: 'Floresta Estadual do Antimary' }), P('0005', 'relatorios', 'Borboletas de clareira', { prazo: dia(20), com_pesquisador: true })]
    const det = { pesquisa: { id: '0009', numero_processo: 'PESQ/SEMA-AC/2027/0009', titulo: 'Aves de sub-bosque em floresta com bambu', etapa: 'pareceres', rodada: 1, resumo: 'O estudo compara as aves do sub-bosque em trechos com e sem bambu, em duas estações do ano.', pesquisador_nome: 'Marina Exemplo', data_inicio_prevista: dia(60), data_fim_prevista: dia(240), coleta_biologica: true, prazo_etapa: dia(18) }, uc: UC, ve_pessoal: true, vez: [{ nome: 'Você', tarefa: 'Parecer da biodiversidade', eu: true }], posso: { parecer: true, parecer_biodiversidade: true }, pareceristas: { uc: 'Gestão da UC', biodiversidade: 'Biodiversidade' }, exigidos: DOCS.map(d => ({ tipo: d.tipo, nome: d.tipo_nome, situacao: 'aceito' })), documentos: DOCS, equipe: [{ nome: 'Bolsista Exemplo', funcao: 'mestrando', instituicao: 'Universidade Exemplo' }], pareceres: [], decisoes: [], relatorios: [], historico: DET.historico }
    for (const tema of ['claro', 'escuro']) {
      const p = await ctx(br, { tema }); await p.addInitScript({ path: REPO + '/tests/fixtures/supabase-falso.js' })
      await p.addInitScript(([painel, det]) => { const b = window.supabase.createClient; window.supabase.createClient = (...a) => new Proxy(b(...a), { get(o, k) { if (k === 'rpc') return (f, x) => f === 'pesq_painel' ? Promise.resolve({ data: painel, error: null }) : f === 'pesq_detalhe' ? Promise.resolve({ data: det, error: null }) : f === 'pesq_campo' ? Promise.resolve({ data: null, error: null }) : o.rpc(f, x); return o[k] } }) }, [PAINEL, det])
      await p.goto(B + '/pages/pesquisas.html'); await p.waitForTimeout(2500); await fecha(p); await foto(p, 'mesa-' + tema)
      await p.locator('[data-ps-abrir="0009"]').click().catch(e => console.log(e.message.slice(0, 100))); await p.waitForTimeout(1200); await fecha(p); await foto(p, 'mesaficha-' + tema); await p.context().close()
    }
  },
  async app(br) {
    const sha = t => require('crypto').createHash('sha256').update(t).digest('hex')
    const CRED = [{ id: 'c1', numero: 'AAP/SEMA-AC/2026/0012-01', nome: 'Marina Exemplo', funcao: 'responsavel', situacao: 'valida', token: 'tok1' }]
    const Q = { id: 'p1', numero: 'PESQ/SEMA-AC/2026/0012', titulo: 'Peixes dos igarapés do Antimary', uc: 'Floresta Estadual do Antimary', instituicao: 'Universidade Exemplo', responsavel: 'Marina Exemplo', aap_numero: 'AAP/SEMA-AC/2026/0012', validade: dia(160), suspensa: false, coleta: true, sisbio: '00000-1' }
    const IDA = { id: 'i1', inicio: dia(-1), fim: dia(3), local: 'Igarapé do Antimary', situacao: 'confirmada', participantes: ['c1'] }
    const pac = { em: new Date().toISOString(), minhas: [{ ...Q, campo: { credenciais: CRED, idas: [IDA] } }], confiro: [{ ...Q, credenciais: CRED.map(({ token, ...c }) => ({ ...c, resumo: sha(token) })), idas: [IDA] }] }
    const p = await ctx(br, { w: 412, h: 892, dpr: 2.5, movel: true })
    await p.addInitScript(([pacote]) => { window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' }); window.loadEnv = () => window._sigucEnvPromise
      const s = { user: { id: 'u1' }, access_token: 't', expires_at: 4102444800 }; let lg = false; const l = t => ({ select: () => l(t), eq: () => l(t), maybeSingle: async () => ({ data: t === 'pesquisadores' ? { nome_completo: 'Marina Exemplo', ativo: true } : null }) })
      window.supabase = { createClient: () => ({ from: l, auth: { getSession: async () => ({ data: { session: lg ? s : null } }), signInWithPassword: async () => { lg = true; return { data: { session: s }, error: null } }, signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }, rpc: async f => ({ data: f === 'pesq_app_pacote' ? pacote : 'ok', error: null }) }) } }, [pac])
    await p.goto(B + '/pages/pesquisa-campo.html'); await p.waitForTimeout(900); await foto(p, 'app-login')
    await p.fill('#login-email', 'marina@exemplo.invalid'); await p.fill('#login-senha', 'x'); await p.click('#btn-login'); await p.waitForTimeout(700)
    const pin = async () => { for (const n of '1234') { await p.locator(`.pin-key[data-v="${n}"]`).click(); await p.waitForTimeout(120) } await p.waitForTimeout(1300) }
    await pin(); await pin(); await p.waitForTimeout(1500)
    await p.evaluate(() => document.querySelectorAll('.guia-convite,.guia-fab,.guia-fab-balao,.guia-balao,.toast-s').forEach(e => e.remove())); await foto(p, 'app-inicio')
    await p.locator('[data-a="credencial"]').click(); await p.waitForTimeout(900); await fecha(p); await foto(p, 'app-credencial'); await p.locator('#btn-voltar').click()
    await p.locator('[data-a="entrada"]').click(); await p.waitForTimeout(900); await p.locator('[data-a="coleta"]').click(); await p.waitForTimeout(900)
    await p.fill('[name=nome_cientifico]', 'Astyanax sp.'); await p.locator('[name=ameacada]').check().catch(() => {}); await p.evaluate(() => document.querySelector('.toast-s')?.remove()); await foto(p, 'app-coleta')
    await p.evaluate(() => document.querySelector('.toast-s')?.remove()); await p.context().setOffline(true); await p.evaluate(() => document.querySelector('#f-coleta [type=submit]').click()); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('.toast-s')?.remove()); await foto(p, 'app-offline')
    await p.locator('[data-tela="tela-fila"]').click(); await p.waitForTimeout(1000); await foto(p, 'app-fila'); await p.context().setOffline(false); await p.locator('[data-tela="tela-home"]').click()
    await p.locator('#btn-conferir').click(); await p.waitForTimeout(500); await p.fill('#cf-num', '2026/0012-01'); await p.locator('#cf-form [type=submit]').click(); await p.waitForTimeout(800); await foto(p, 'app-conferir'); await p.context().close()
  },
}
;(async () => { const br = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}); for (const k of process.argv.slice(2)) { try { await passos[k](br); console.log('ok', k) } catch (e) { console.log('FALHOU', k, e.message.slice(0, 400)) } } await br.close() })()
