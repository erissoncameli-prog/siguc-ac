// Telas da plataforma para o filme, em 2320 x 1450 e em sequência (digitação, escolha, envio). Pessoas e pesquisas inventadas.
// Uso: servidor na raiz (python3 -m http.server 5500) e  node telas-filme.js pedido conta acompanha app
const base = require('fs').readFileSync(__dirname + '/capturar.js', 'utf8').split('const passos = {')[0].replace("__dirname + '/out'", "__dirname + '/filme/a'")
const M = new module.constructor(); M.paths = module.paths; M._compile(base.replace(/__dirname/g, JSON.stringify(__dirname)) + '\nmodule.exports={chromium,B,OUT,dia,UC,PESQ,CAMPO,DOCS,DET,ctx,portal,fecha,pub}', __dirname + '/base-telas.js')
const { chromium, B, OUT, dia, UC, PESQ, CAMPO, DET, ctx, portal, fecha } = M.exports
const T = { w: 1160, h: 725, dpr: 2 }, foto = (p, n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 92 })
const caixa = async (p, s, n) => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(v => +v.toFixed(1)) }, s); CX[n] = r }
const CX = {}, digita = async (p, sel, txt, n, passos) => { for (let i = 1; i <= passos; i++) { await p.evaluate(([s, v]) => { const e = document.querySelector(s); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, [sel, txt.slice(0, Math.round(txt.length * i / passos))]); await foto(p, n + i) } }
const passos = {
  async conta(br) {
    const p = await ctx(br, T); await portal(p, { logado: false }); await p.goto(B + '/pages/cadastro-pesquisador.html'); await p.waitForTimeout(1200); await fecha(p)
    await foto(p, 'conta0'); await digita(p, '#c-nome', 'Marina Exemplo', 'conta', 6); await p.evaluate(() => { document.querySelector('#c-inst').value = 'Universidade Exemplo'; document.activeElement.blur() }); await foto(p, 'conta7'); const c = await p.evaluate(() => [...document.querySelectorAll('main input,main select')].map(e => e.id + ':' + e.type)); console.log(c.join(' ')); await p.context().close()
  },
  async pedido(br) {
    const p = await ctx(br, T); await portal(p, { ucs: [UC, { id: 'uc2', nome: 'Floresta Estadual do Antimary' }] }); await p.goto(B + '/pages/pesquisa-publica.html'); await p.waitForTimeout(1400); await fecha(p)
    await foto(p, 'norma'); await p.check('#in-aceito'); await p.click('#btn-seguir'); await p.waitForTimeout(500); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'proj0')
    for (const [s, n] of [['#p-titulo', 'titulo'], ['#p-resumo', 'resumo'], ['#p-uc', 'uc'], ['#rascunho', 'rascunho'], ['#etapas', 'etapas']]) await caixa(p, s, n)
    await p.focus('#p-uc'); await p.selectOption('#p-uc', 'uc1'); await p.waitForTimeout(200); await foto(p, 'uc1')
    await digita(p, '#p-titulo', 'Aves de sub-bosque em floresta com bambu', 'titulo', 10)
    await digita(p, '#p-resumo', 'O estudo compara as aves do sub-bosque em trechos com e sem bambu, com redes de neblina e pontos de escuta, em duas estações do ano.', 'resumo', 8)
    await p.selectOption('#p-tipo', 'fauna'); await p.fill('#p-inicio', dia(95)); await p.fill('#p-fim', dia(275)); await p.check('#p-coleta').catch(() => {}); await p.waitForTimeout(900); await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0) }); await foto(p, 'proj1'); await caixa(p, '#rascunho', 'rascunho')
    await p.fill('#p-sisbio', '00000-1').catch(() => {}); await p.click('#btn-seguir'); await p.waitForTimeout(500); console.log('erro?', await p.textContent('#erro-parte')); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'equipe0')
    for (const [i, n, f] of [[1, 'João Exemplo', 1], [2, 'Ana Exemplo', 2]]) { await p.click('#btn-pessoa'); await p.fill('#m-nome', n); await p.fill('#m-cpf', i === 1 ? '11144477735' : '52998224725'); await p.selectOption('#m-funcao', { index: f }); for (const e of await p.$$('#form-pessoa input:not([id=m-nome]):not([id=m-cpf]):not([id=m-lattes])')) { const t = await e.getAttribute('type'); await e.fill(t === 'email' ? (i === 1 ? 'joao' : 'ana') + '@universidade.exemplo' : 'Universidade Exemplo').catch(() => {}) } await p.click('#form-pessoa [type=submit]'); await p.waitForTimeout(400); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'equipe' + i) }
    await caixa(p, '#lista-equipe', 'equipe'); await p.click('#btn-seguir'); await p.waitForTimeout(500); console.log('erro?', await p.textContent('#erro-parte')); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'docs0')
    const arqs = await p.$$('#docs-pedidos input[type=file]'); const nomes = ['oficio.pdf', 'formulario-assinado.pdf', 'projeto-de-pesquisa.pdf', 'licenca-sisbio.pdf']; for (let i = 0; i < arqs.length; i++) { await (await p.$$('#docs-pedidos input[type=file]'))[i].setInputFiles({ name: nomes[i] || 'anexo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 exemplo') }); await p.waitForTimeout(250); await p.evaluate(() => scrollTo(0, 0)); await foto(p, 'docs' + (i + 1)) } console.log('arquivos', arqs.length); await caixa(p, '#docs-pedidos', 'docs')
    await p.context().close()
  },
  async acompanha(br) {
    let p = await ctx(br, T); await portal(p, { lista: [{ ...PESQ, complementacao_solicitada: true, complementacao_motivo: 'Falta a licença SISBIO com o nome de quem vai coletar.', complementacao_prazo: dia(9) }, CAMPO] }); await p.goto(B + '/pages/portal-pesquisador.html'); await p.waitForTimeout(1500); await fecha(p); await foto(p, 'inicio'); await caixa(p, 'main h1', 'inicio'); await p.context().close()
    for (const [n, etapa] of [['st1', 'submetida'], ['st2', 'pareceres'], ['st3', 'decisao'], ['st4', 'termos'], ['st5', 'em_campo']]) { const P = { ...PESQ, etapa }; p = await ctx(br, T); await portal(p, { pesq: P, det: { ...DET, pesquisa: { ...P, complementacao_solicitada: false } } }); await p.goto(B + '/pages/pesquisa-status.html?token=tok'); await p.waitForTimeout(1300); await fecha(p); await foto(p, n); await p.context().close() }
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
    await p.locator('[data-tela="tela-fila"]').click(); await p.waitForTimeout(1000); await foto(p, 'app-fila'); await p.context().setOffline(false); await p.waitForTimeout(600); await p.locator('#tela-fila button:has-text("Enviar")').first().click().catch(e => console.log('enviar', e.message.slice(0, 80))); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('.toast-s').forEach(e => e.remove())); await foto(p, 'app-fila2'); await p.locator('[data-tela="tela-home"]').click()
    await p.locator('#btn-conferir').click(); await p.waitForTimeout(500); await p.fill('#cf-num', '2026/0012-01'); await p.locator('#cf-form [type=submit]').click(); await p.waitForTimeout(800); await foto(p, 'app-conferir'); await p.context().close()
  },
}
;(async () => { const br = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium', args: ['--lang=pt-BR'], env: { ...process.env, LANGUAGE: 'pt_BR', LANG: 'pt_BR.UTF-8' } } : {}); await Promise.all(process.argv.slice(2).map(async k => { try { await passos[k](br); console.log('ok', k) } catch (e) { console.log('FALHOU', k, e.message.slice(0, 500)) } })); console.log(JSON.stringify(CX)); require('fs').writeFileSync(OUT + '/caixas-' + process.argv.slice(2).join('') + '.json', JSON.stringify(CX)); await br.close() })()
