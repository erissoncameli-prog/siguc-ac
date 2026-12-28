// Aplicativo fechado no meio de um envio (Biomonitor e Brigadas).
// O registro ficava em 'enviando' para sempre: nunca mais era enviado e sumia do número da Fila. E devolver tudo para
// a fila sem perguntar desfaria a validação do que já tinha chegado. Aqui o servidor falso vive no Node: a página é
// recarregada de verdade no meio do envio e o IndexedDB é o do navegador.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const CHROMIUM = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM)) test.use({ launchOptions: { executablePath: CHROMIUM } })
const JS = path.join(__dirname, '..', 'js')
const codigo = f => fs.readFileSync(path.join(JS, f), 'utf8')

function servidor() {
  const s = { tabelas: {}, gravacoes: [], morre: null, semInternet: false }
  let seq = 0
  s.de = t => (s.tabelas[t] = s.tabelas[t] || [])
  s.atender = async op => {
    if (s.semInternet) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }
    const linhas = s.de(op.tabela)
    const passa = l => op.filtros.every(([c, v]) => l[c] === v)
    if (op.acao === 'select') {
      const r = linhas.filter(passa)
      return { data: op.um ? r[0] || null : r, error: null }
    }
    if (op.acao === 'delete') { s.tabelas[op.tabela] = linhas.filter(l => !passa(l)); return { data: null, error: null } }
    // o aplicativo morre antes de o pedido chegar, ou depois de gravado e antes da resposta
    const morre = s.morre && s.morre.tabela === op.tabela ? s.morre : null
    if (morre && morre.quando === 'antes') return 'PENDURADO'
    let ultimo
    for (const l of [].concat(op.linhas)) {
      s.gravacoes.push({ tabela: op.tabela, uuid: l.uuid_cliente })
      const velha = op.acao === 'upsert' && linhas.find(x => x.uuid_cliente === l.uuid_cliente)
      if (velha) ultimo = velha.status === 'cancelado' ? velha : Object.assign(velha, l)   // cancelado não volta (migration 442)
      else linhas.push(ultimo = { id: `srv-${++seq}`, ...l })
    }
    return morre ? 'PENDURADO' : { data: op.um ? ultimo : null, error: null }
  }
  s.rpc = async (nome, p) => {
    if (s.semInternet) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }
    s.gravacoes.push({ tabela: nome, uuid: p.p_uuid_cliente })
    return { data: `srv-${++seq}`, error: null }
  }
  return s
}

async function abrir(page, s, app) {
  if (!page._ligado) {
    page._ligado = true
    await page.exposeFunction('__atender', op => s.atender(op))
    await page.exposeFunction('__rpc', (n, p) => s.rpc(n, p))
    await page.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }))
  }
  await page.goto('https://teste.local/')
  await page.addScriptTag({ content: `
    var SUPABASE_URL = 'https://teste.local', SUPABASE_ANON_KEY = 'x'
    function __de(tabela) {
      const op = { tabela, acao: 'select', filtros: [], um: false }
      const b = {
        select() { return b }, order() { return b }, limit() { return b },
        eq(c, v) { op.filtros.push([c, v]); return b },
        single() { op.um = true; return b }, maybeSingle() { op.um = true; return b },
        upsert(l) { op.acao = 'upsert'; op.linhas = l; return b }, insert(l) { op.acao = 'insert'; op.linhas = l; return b },
        delete() { op.acao = 'delete'; return b },
        then(ok, err) {
          return window.__atender(JSON.parse(JSON.stringify(op)))
            .then(r => r === 'PENDURADO' ? new Promise(() => {}) : r).then(ok, err)
        },
      }
      return b
    }
    var db = { from: __de, rpc: (n, p) => window.__rpc(n, p),
      auth: { getSession: async () => ({ data: { session: { expires_at: 9999999999 } } }) } }
    window._bioDB_client = db
  ` })
  for (const f of app === 'bio' ? ['biomonitor-offline.js', 'biomonitor-sync.js'] : ['brigada-offline.js', 'brigada-sync.js']) {
    await page.addScriptTag({ content: codigo(f) })
  }
}

const reg = (uuid, x = {}) => ({ uuid_cliente: uuid, status_sync: 'pendente', criado_em: '2026-12-20T10:00:00.000Z', ...x })
const guardar = (page, store, item) => page.evaluate(async ([st, it]) => {
  const b = await bioOfflineInit()
  await new Promise((ok, erro) => { const tx = b.transaction(st, 'readwrite'); tx.objectStore(st).put(it); tx.oncomplete = ok; tx.onerror = erro })
}, [store, item])
const ler = (page, store, uuid) => page.evaluate(async ([st, id]) => {
  const b = await bioOfflineInit()
  return new Promise(ok => { const r = b.transaction(st).objectStore(st).get(id); r.onsuccess = () => ok(r.result) })
}, [store, uuid])
const fila = page => page.evaluate(() => bioOfflineContarPendentes())
const sincronizar = page => page.evaluate(() => bioSyncTudo({ monitorId: 'm1' }))
const interromper = async (page, s, tabela, quando) => {
  s.morre = { tabela, quando }
  await page.evaluate(() => { bioSyncTudo({ monitorId: 'm1' }) })
  await expect.poll(() => page.evaluate(async () => (await bioOfflineInterrompidos()).length)).toBe(1)
  if (quando === 'depois') await expect.poll(() => s.gravacoes.some(g => g.tabela === tabela)).toBe(true)
  s.morre = null
}

test.describe('Biomonitor', () => {
  test('visita interrompida antes de chegar: aparece na Fila e é enviada ao reabrir', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('n1', { status_sync: 'confirmado', server_id: 'srv-n1' }))
    await guardar(page, 'visitas', reg('v1', { ninho_uuid: 'n1', data_visita: '2026-12-20' }))
    await interromper(page, s, 'visitas_ninho', 'antes')

    await abrir(page, s, 'bio')
    expect(await fila(page)).toBe(1)
    await sincronizar(page)
    expect(s.de('visitas_ninho').map(v => v.uuid_cliente)).toEqual(['v1'])
    expect((await ler(page, 'visitas', 'v1')).status_sync).toBe('confirmado')
    expect(await fila(page)).toBe(0)
  })

  test('ninho que chegou e já foi validado não é gravado de novo por cima', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('n1', { numero_ninho: 'PR-001', especie: 'pitiU', status_validacao: 'pendente' }))
    await interromper(page, s, 'ninhos_quelonios', 'depois')
    Object.assign(s.de('ninhos_quelonios')[0], { status_validacao: 'validado', numero_ninho: 'PRCG-007' })
    const antes = s.gravacoes.length

    await abrir(page, s, 'bio')
    expect(await fila(page)).toBe(1)
    await sincronizar(page)
    expect(s.gravacoes.length).toBe(antes)
    expect(s.de('ninhos_quelonios')[0]).toMatchObject({ status_validacao: 'validado', numero_ninho: 'PRCG-007' })
    expect(await ler(page, 'ninhos', 'n1')).toMatchObject({ status_sync: 'confirmado', server_id: s.de('ninhos_quelonios')[0].id })
    expect(await fila(page)).toBe(0)
  })

  test('correção interrompida antes de chegar é reenviada, mesmo com o ninho já existindo lá', async ({ page }) => {
    const s = servidor()
    s.de('ninhos_quelonios').push({ id: 'srv-n1', uuid_cliente: 'n1', qtd_ovos: 10, status_validacao: 'em_correcao', sincronizado_em: '2026-12-01T10:00:00+00:00' })
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('n1', { server_id: 'srv-n1', qtd_ovos: 12, status_validacao: 'pendente', reenvio_correcao: true }))
    await interromper(page, s, 'ninhos_quelonios', 'antes')
    await abrir(page, s, 'bio')
    await sincronizar(page)
    expect(s.de('ninhos_quelonios')[0]).toMatchObject({ qtd_ovos: 12, status_validacao: 'pendente' })
  })

  test('as causas dos ovos descartados sobem quando a interrupção foi entre o ninho e elas', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('n1', { status_validacao: 'pendente', descartes_dirty: true }))
    await guardar(page, 'descartes', reg('d1', { ninho_uuid: 'n1', qtd: 3, motivo: 'predacao', etapa: 'registro' }))
    await interromper(page, s, 'ninhos_quelonios', 'depois')
    s.de('ninhos_quelonios')[0].status_validacao = 'validado'
    await abrir(page, s, 'bio')
    await sincronizar(page)
    expect(s.de('descartes_ovos')).toMatchObject([{ uuid_cliente: 'd1', qtd: 3 }])
  })

  test('presos por uma versão antiga: todos os tipos de registro voltam a ser enviados', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('nx', { status_sync: 'confirmado', server_id: 'srv-nx' }))
    await guardar(page, 'lotes', reg('lx', { status_sync: 'confirmado', server_id: 'srv-lx' }))
    await guardar(page, 'individuos', reg('ix', { lote_uuid: 'lx', status_sync: 'confirmado', server_id: 'srv-ix' }))
    const presos = {
      ninhos: ['ninhos_quelonios', {}], transferencias: ['transferencias_ninho', { ninho_uuid: 'nx' }],
      eclosoes: ['eclosoes_ninho', { ninho_uuid: 'nx' }], visitas: ['visitas_ninho', { ninho_uuid: 'nx' }],
      lotes: ['lotes_bercario', { ninho_uuid: 'nx', status: 'ativo' }], solturas: ['solturas_filhotes', { ninho_uuid: 'nx' }],
      ocorrencias: ['ocorrencias_bercario', { lote_uuid: 'lx' }], individuos: ['filhotes_bercario', { lote_uuid: 'lx' }],
      biometrias_ind: ['biometrias_individuais', { individuo_uuid: 'ix' }],
      cautelas: ['biomonitor_registrar_cautela', {}], ocorrencias_equipamento: ['biomonitor_reportar_ocorrencia_equipamento', {}],
    }
    for (const [store, [, x]] of Object.entries(presos)) await guardar(page, store, reg(`p-${store}`, { ...x, status_sync: 'enviando' }))
    expect(await fila(page)).toBe(11)
    await sincronizar(page)
    for (const [store, [destino]] of Object.entries(presos)) {
      expect(s.gravacoes.filter(g => g.tabela === destino && g.uuid === `p-${store}`), store).toHaveLength(1)
    }
    expect(await fila(page)).toBe(0)
  })

  test('presos por uma versão antiga que já estavam no servidor: nada é reenviado', async ({ page }) => {
    const s = servidor()
    s.de('transferencias_ninho').push({ id: 't', uuid_cliente: 't1', sincronizado_em: '2026-08-01T10:00:00+00:00' })
    s.de('ninhos_quelonios').push({ id: 'n', uuid_cliente: 'n1', status_validacao: 'em_correcao', motivo_rejeicao: 'corrigir' })
    await abrir(page, s, 'bio')
    await guardar(page, 'transferencias', reg('t1', { ninho_uuid: 'n1', status_sync: 'enviando' }))
    await guardar(page, 'ninhos', reg('n1', { status_sync: 'enviando', status_validacao: 'em_correcao' }))
    await sincronizar(page)
    expect(s.gravacoes).toEqual([])
    expect((await ler(page, 'transferencias', 't1')).status_sync).toBe('confirmado')
  })

  test('sem resposta do servidor o registro não é dado como enviado', async ({ page }) => {
    const s = servidor(); s.semInternet = true
    await abrir(page, s, 'bio')
    await guardar(page, 'visitas', reg('v1', { ninho_uuid: 'n1', status_sync: 'enviando' }))
    await sincronizar(page)
    expect((await ler(page, 'visitas', 'v1')).status_sync).toBe('enviando')
    expect(await fila(page)).toBe(1)
  })

  test('só reenvia o que o aparelho sabe e o servidor não (lote solto, filhote morto)', async ({ page }) => {
    await abrir(page, servidor(), 'bio')
    const chegou = (...a) => page.evaluate(x => bioSyncEnvioChegou(...x), a)
    expect(await chegou('lotes', { status: 'soltado' }, { status: 'ativo' })).toBe(false)
    expect(await chegou('lotes', { status: 'ativo' }, { status: 'soltado' })).toBe(true)
    expect(await chegou('individuos', { status: 'morto' }, { status: 'ativo' })).toBe(false)
    expect(await chegou('individuos', { status: 'ativo', doente: true }, { status: 'ativo', doente: false })).toBe(false)
    expect(await chegou('individuos', { status: 'ativo' }, { status: 'soltado' })).toBe(true)
    expect(await chegou('lotes', { status: 'ativo', envio_em: '2026-12-20T10:00:00.123Z' }, { sincronizado_em: '2026-12-20T10:00:00.123+00:00' })).toBe(true)
    expect(await chegou('lotes', { status: 'ativo', envio_em: '2026-12-20T10:00:00.123Z' }, { sincronizado_em: '2026-12-19T10:00:00+00:00' })).toBe(false)
  })

  test('lote cancelado no servidor: o reenvio não o traz de volta e o aparelho passa a mostrá-lo cancelado', async ({ page }) => {
    const s = servidor()
    s.de('lotes_bercario').push({ id: 'l', uuid_cliente: 'l1', status: 'cancelado', ninho_id: null })
    await abrir(page, s, 'bio')
    await guardar(page, 'ninhos', reg('nx', { status_sync: 'confirmado', server_id: 'srv-nx' }))
    await guardar(page, 'lotes', reg('l1', { ninho_uuid: 'nx', status: 'soltado' }))
    await sincronizar(page)
    expect(s.de('lotes_bercario')).toEqual([{ id: 'l', uuid_cliente: 'l1', status: 'cancelado', ninho_id: null }])
    expect(await ler(page, 'lotes', 'l1')).toMatchObject({ status: 'cancelado', status_sync: 'confirmado', server_id: 'l' })
    expect(await fila(page)).toBe(0)
  })

  test('a baixa de dados não passa por cima do lote e do filhote ainda não enviados', async ({ page }) => {
    const s = servidor()
    s.de('lotes_bercario').push({ id: 'l', uuid_cliente: 'l1', grupo_id: 'g', status: 'ativo', ninho: null }, { id: 'l2', uuid_cliente: 'l2', grupo_id: 'g', status: 'soltado', ninho: null })
    s.de('filhotes_bercario').push({ id: 'i', uuid_cliente: 'i1', 'lote.grupo_id': 'g', status: 'ativo', lote: { uuid_cliente: 'l1' } })
    await abrir(page, s, 'bio')
    await guardar(page, 'lotes', reg('l1', { status: 'soltado' }))
    await guardar(page, 'individuos', reg('i1', { lote_uuid: 'l1', status: 'morto', status_sync: 'erro' }))
    await page.evaluate(async () => { await bioSyncPullLotes('g'); await bioSyncPullIndividuos('g') })
    expect(await ler(page, 'lotes', 'l1')).toMatchObject({ status: 'soltado', status_sync: 'pendente' })
    expect(await ler(page, 'individuos', 'i1')).toMatchObject({ status: 'morto', status_sync: 'erro' })
    expect(await ler(page, 'lotes', 'l2')).toMatchObject({ status: 'soltado', status_sync: 'confirmado' })
  })
})

test.describe('Brigadas', () => {
  const contar = page => page.evaluate(() => bSyncContarPendentes())
  const lerReg = page => page.evaluate(async () => (await bOfflineListarTodos())[0])
  const salvar = (page, x) => page.evaluate(r => bOfflineSalvar(r), { uuid_cliente: 'r1', natureza: 'combate', _fauna: [{ classe: 'ave', quantidade: 1 }], ...x })
  const interromperB = async (page, s, tabela, quando) => {
    s.morre = { tabela, quando }
    await page.evaluate(() => { bSyncRodar() })
    await expect.poll(() => page.evaluate(async () => (await bOfflineListarTodos())[0].status)).toBe('enviando')
    if (quando === 'depois') await expect.poll(() => s.gravacoes.some(g => g.tabela === tabela)).toBe(true)
    else await page.waitForTimeout(150)
    s.morre = null
  }

  test('registro interrompido antes de chegar é enviado ao reabrir, com a fauna', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'brig'); await salvar(page); await interromperB(page, s, 'registros_campo', 'antes')
    await abrir(page, s, 'brig')
    expect(await contar(page)).toBe(1)
    expect(await page.evaluate(() => bSyncRodar())).toBe('ok')
    expect(s.de('registros_campo')).toHaveLength(1)
    expect(s.de('registro_fauna')).toHaveLength(1)
    expect((await lerReg(page)).status).toBe('confirmado')
    expect(await contar(page)).toBe(0)
  })

  test('registro que chegou sem a fauna e já foi validado: sobe só a fauna', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'brig'); await salvar(page); await interromperB(page, s, 'registro_fauna', 'antes')
    Object.assign(s.de('registros_campo')[0], { status_validacao: 'validado', codigo_ocorrencia: 'OC-1', area_estimada_ha: 7 })
    await abrir(page, s, 'brig')
    await page.evaluate(() => bSyncRodar())
    expect(s.gravacoes.filter(g => g.tabela === 'registros_campo')).toHaveLength(1)
    expect(s.de('registros_campo')[0]).toMatchObject({ status_validacao: 'validado', area_estimada_ha: 7 })
    expect(s.de('registro_fauna')).toHaveLength(1)
    expect(await lerReg(page)).toMatchObject({ status: 'confirmado', status_validacao: 'validado', codigo_ocorrencia: 'OC-1' })
  })

  test('registro que a gestão devolveu para corrigir não é reenviado sem a correção', async ({ page }) => {
    const s = servidor()
    await abrir(page, s, 'brig'); await salvar(page); await interromperB(page, s, 'registro_fauna', 'depois')
    Object.assign(s.de('registros_campo')[0], { status_validacao: 'requer_correcao', motivo_rejeicao: 'área' })
    await abrir(page, s, 'brig')
    await page.evaluate(() => bSyncRodar())
    expect(await lerReg(page)).toMatchObject({ status: 'confirmado', status_validacao: 'requer_correcao', motivo_rejeicao: 'área' })
    // agora a pessoa corrige, e a correção é interrompida
    await page.evaluate(() => bOfflineMarcar('r1', 'pendente', { area_ha: 9, status_validacao: 'aguardando', motivo_rejeicao: null, sincronizado_em: null }))
    await interromperB(page, s, 'registros_campo', 'antes')
    await abrir(page, s, 'brig')
    await page.evaluate(() => bSyncRodar())
    expect(s.de('registros_campo')[0]).toMatchObject({ area_estimada_ha: 9, status_validacao: 'aguardando' })
  })
})
