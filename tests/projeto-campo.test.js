// ── Mapa das UCs · projeto em campo sem sinal (WebGIS, etapa 7d, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/projeto-campo.test.js --config scripts/visual/pw.config.js
//
// O que o banco decide (acesso, idempotência por uuid_cliente, texto) é testado no banco
// (supabase/tests/mapa/30_diario_campo.sql). Aqui se trava o APP (pages/projeto-campo.html):
//   - levar o projeto com internet e abrir sem internet (mapa com os itens, posição, diário);
//   - "você está dentro de" calculado pela posição do GPS;
//   - anotar SEM internet guarda no aparelho e nada vai ao servidor; com sinal, a fila envia UMA
//     vez (reenvio não duplica) com o ponto só quando marcado;
//   - erro de conteúdo do banco deixa a anotação "não enviada" com o motivo; queda de rede, pendente.
// Página real; cliente Supabase stubado e o teste de conexão (HEAD em <SUPABASE_URL>/rest/v1/)
// respondido por page.route, que liga e desliga a "internet".

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');
const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
test.use({ geolocation: { latitude: -9.97, longitude: -67.81 }, permissions: ['geolocation'] });

const q = (x, y, r) => ({ type: 'Polygon', coordinates: [[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]]] })
const DETALHE = {
  projeto: { id: 'p-1', titulo: 'Ramal novo no Antimary', status: 'em_analise', uc_nome: 'FE do Antimary', unidade_sigla: 'DEUC' },
  permissoes: { editar: true, gerir: true },
  itens: [
    { id: 'i-1', tipo: 'area', nome: 'Área do ramal', cor: '#DC2626', geometria: q(-67.81, -9.97, 0.01) },
    { id: 'i-2', tipo: 'ponto', nome: 'Acampamento', cor: '#2563EB', geometria: { type: 'Point', coordinates: [-67.7, -9.9] } },
  ],
  diario: [{ id: 'd-1', item_id: null, texto: 'Visita marcada para segunda.', autor_nome: 'Bruno', criado_em: '2026-12-18T14:00:00Z', origem: 'mesa' }],
}

async function abrir(page, ctx) {
  const rede = { on: true }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort())
  await page.route('**/server.arcgisonline.com/**', r => r.abort())
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }))
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }))
  await page.route('http://fake.test/**', r => rede.on ? r.fulfill({ status: 200, body: '' }) : r.abort())
  await page.addInitScript(([det]) => {
    const guardado = JSON.parse(localStorage.getItem('__srv') || 'null')
    window.__srv = Object.assign({ chamadas: [], gravadas: {}, falhaRede: 0, erroBanco: null, sessao: false }, guardado || {})
    const S = window.__srv
    const salvar = () => localStorage.setItem('__srv', JSON.stringify(S))
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://fake.test', supabaseKey: 'fake-key' })
    const sessao = () => S.sessao ? { user: { id: 'u-1' }, expires_at: Math.floor(Date.now() / 1000) + 3600 } : null
    window.supabase = { createClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: sessao() } }),
        refreshSession: async () => ({ error: null }),
        signInWithPassword: async ({ password }) => { if (password !== 'senha-certa') return { data: null, error: { status: 400 } }; S.sessao = true; salvar(); return { data: { session: sessao() }, error: null } },
        signOut: async () => { S.sessao = false; salvar(); return {} },
      },
      from: () => { const o = { select: () => o, eq: () => o, maybeSingle: async () => ({ data: { id: 'u-1', nome_completo: 'Ana Campo', ativo: true, deve_trocar_senha: false }, error: null }) }; return o },
      rpc: async (nome, args) => {
        S.chamadas.push({ nome, args: JSON.parse(JSON.stringify(args || {})) }); salvar()
        if (nome === 'projetos_listar') return { data: [{ id: 'p-1', titulo: det.projeto.titulo, status: 'em_analise', uc_nome: det.projeto.uc_nome, n_itens: 2 }], error: null }
        if (nome === 'projeto_detalhe') return { data: det, error: null }
        if (nome === 'projeto_diario_campo') {
          if (S.falhaRede > 0) { S.falhaRede--; salvar(); throw new TypeError('Failed to fetch') }
          if (S.erroBanco) return { data: null, error: { message: S.erroBanco } }
          S.gravadas[args.p_uuid] = args; salvar()
          return { data: 'srv-' + args.p_uuid.slice(0, 8), error: null }
        }
        return { data: null, error: null }
      },
    }) }
  }, [DETALHE])
  const erros = []
  page.on('pageerror', e => erros.push(String(e)))
  await page.goto(`${BASE}/pages/projeto-campo.html`)
  return { rede, erros }
}

async function digitarPin(page, pin) { for (const d of pin) await page.click(`#pin-keypad [data-v="${d}"]`) }
async function entrarPelaPrimeiraVez(page) {
  await expect(page.locator('#tela-login')).toBeVisible()
  await page.fill('#login-email', 'ana@teste')
  await page.fill('#login-senha', 'senha-certa')
  await page.click('#btn-login')
  await expect(page.locator('#tela-pin')).toBeVisible()
  await digitarPin(page, '1234'); await digitarPin(page, '1234')
  await expect(page.locator('#tela-home')).toBeVisible()
}
const rpcs = (page, nome) => page.evaluate(n => __srv.chamadas.filter(c => c.nome === n), nome)

test('levar com internet, abrir e anotar sem internet; com sinal a fila envia uma vez, com o ponto', async ({ page, context }) => {
  const { rede, erros } = await abrir(page, context)
  await entrarPelaPrimeiraVez(page)
  // levar o projeto
  await page.click('#home-levar [data-acao="levar"]')
  await expect(page.locator('#home-aparelho .pc-cart')).toHaveCount(1)
  // fica sem internet
  rede.on = false; await context.setOffline(true)
  await page.click('#home-aparelho [data-acao="abrir"]')
  await expect(page.locator('#tela-projeto')).toBeVisible()
  await expect(page.locator('#pc-titulo')).toHaveText('Ramal novo no Antimary')
  await page.waitForFunction(() => App.mapa && App.camadas.itens.getLayers().length === 2)
  // a posição do GPS cai dentro da área do ramal
  await expect(page.locator('#pc-onde')).toContainText('dentro de Área do ramal')
  await expect(page.locator('#pc-diario')).toContainText('Visita marcada para segunda.')
  // anotar sem internet
  await page.click('#btn-anotar')
  await expect(page.locator('#an-item')).toHaveValue('i-1')   // sugere o item onde a pessoa está
  await expect(page.locator('#an-gps')).toBeChecked()
  await page.fill('#an-texto', 'Ramal com 300 m abertos e máquinas paradas.')
  await page.click('.pc-anotar button[type="submit"]')
  await expect(page.locator('#pc-diario .pc-nota-local')).toContainText('Ramal com 300 m')
  await expect(page.locator('#badge-fila')).toHaveText('1')
  expect(await rpcs(page, 'projeto_diario_campo')).toHaveLength(0)
  // "reduzir movimento" (emulado no teste) não pode deixar o mapa preso no meio da animação de zoom
  expect(await page.evaluate(() => App.eu._path.getBoundingClientRect().width)).toBeLessThan(30)
  if (process.env.FOTO) await page.screenshot({ path: path.join(process.env.FOTO, 'campo.png'), fullPage: true })
  // volta a internet: a fila envia
  rede.on = true; await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.waitForFunction(() => __srv.chamadas.some(c => c.nome === 'projeto_diario_campo'))
  await page.waitForFunction(async () => (await pcNotasPendentes()).length === 0)
  const c = await rpcs(page, 'projeto_diario_campo')
  expect(c).toHaveLength(1)
  expect(c[0].args).toMatchObject({ p_projeto: 'p-1', p_item: 'i-1', p_texto: 'Ramal com 300 m abertos e máquinas paradas.' })
  expect(c[0].args.p_lat).toBeCloseTo(-9.97, 4); expect(c[0].args.p_lng).toBeCloseTo(-67.81, 4)
  expect(c[0].args.p_uuid).toMatch(/^[0-9a-f-]{36}$/)
  // enviar de novo não manda o que já foi
  await page.evaluate(() => pcSyncRodar({ tambemErros: true }))
  expect(await rpcs(page, 'projeto_diario_campo')).toHaveLength(1)
  expect(erros).toEqual([])
});

test('reabrir sem internet: PIN e o projeto abre do aparelho; sem o ponto quando desmarcado', async ({ page, context }) => {
  const { rede } = await abrir(page, context)
  await entrarPelaPrimeiraVez(page)
  await page.click('#home-levar [data-acao="levar"]')
  await expect(page.locator('#home-aparelho .pc-cart')).toHaveCount(1)
  // fecha e abre de novo, sem internet (o servidor não responde; a página em si vem do servidor
  // local do teste — no celular, do service worker)
  rede.on = false
  const antes = (await rpcs(page, 'projeto_detalhe')).length
  await page.reload()
  await expect(page.locator('#tela-pin')).toBeVisible()
  await digitarPin(page, '1234')
  await expect(page.locator('#tela-home')).toBeVisible()
  await expect(page.locator('#home-levar')).toContainText('Sem internet agora')
  await page.click('#home-aparelho [data-acao="abrir"]')
  await page.waitForFunction(() => App.mapa && App.camadas.itens.getLayers().length === 2)
  expect((await rpcs(page, 'projeto_detalhe')).length, 'o projeto veio do aparelho').toBe(antes)
  await page.click('#btn-anotar')
  await page.fill('#an-texto', 'Sem o ponto.')
  await page.uncheck('#an-gps')
  await page.click('.pc-anotar button[type="submit"]')
  const n = await page.evaluate(async () => (await pcNotasPendentes())[0])
  expect(n.lat).toBeNull(); expect(n.lng).toBeNull()
  // tirar do aparelho com anotação pendente: recusa
  await page.click('#btn-projeto-voltar')
  await page.click('#home-aparelho [data-acao="tirar"]')
  await expect(page.locator('#toast-s')).toContainText('ainda não enviadas')
  await expect(page.locator('#home-aparelho .pc-cart')).toHaveCount(1)
});

test('erro de conteúdo fica "não enviada" com o motivo; queda de rede fica pendente', async ({ page, context }) => {
  const { rede } = await abrir(page, context)
  await entrarPelaPrimeiraVez(page)
  await page.click('#home-levar [data-acao="levar"]')
  await expect(page.locator('#home-aparelho .pc-cart')).toHaveCount(1)
  rede.on = false; await context.setOffline(true)
  await page.click('#home-aparelho [data-acao="abrir"]')
  for (const t of ['Primeira anotação', 'Segunda anotação']) {
    await page.click('#btn-anotar'); await page.fill('#an-texto', t); await page.click('.pc-anotar button[type="submit"]')
  }
  await expect(page.locator('#badge-fila')).toHaveText('2')
  // volta a rede, mas o envio cai no meio: nada some, segue pendente
  await page.evaluate(() => { __srv.falhaRede = 5 })
  rede.on = true; await context.setOffline(false)
  await page.evaluate(() => pcSyncRodar())
  expect((await page.evaluate(async () => (await pcNotasPendentes()).map(n => n.estado)))).toEqual(['pendente', 'pendente'])
  // o banco recusa (perdeu o acesso): "não enviada", com o motivo
  await page.evaluate(() => { __srv.falhaRede = 0; __srv.erroBanco = 'projeto: sem acesso a este projeto' })
  await page.evaluate(() => pcSyncRodar())
  await page.click('#btn-projeto-voltar')
  await page.click('.pill-btn[data-tela="tela-fila"]')
  await expect(page.locator('#fila-lista .selo-erro')).toHaveCount(2)
  await expect(page.locator('#fila-lista')).toContainText('sem acesso a este projeto')
});
