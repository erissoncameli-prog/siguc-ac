// Janela "Nova camada" do Mapa das UCs (js/mapa-camada-nova.js). Página real, banco falso, arquivos inventados.
// O KML e o KMZ têm teste próprio: tests/mapa-camadas-kml.test.js.
//
// O QUE ESTE TESTE TRAVA:
//  - coluna com dado de pessoa que o banco não reconhece pelo nome não vai sem a pessoa marcar;
//  - arquivo que não é mapa, sem desenho ou com coordenada em metros é recusado com o motivo;
//  - a UC sai da posição do desenho, e a camada salva entra na UC dela sem recarregar a página;
//  - o que o banco recusa não some da tela, nem fecha a janela, e fechar com arquivo lido pergunta antes.
const fs = require('node:fs')
const { test, expect } = require('@playwright/test')
const { abrir, quad, EMOJI } = require('./fixtures/mapa-car.js')
const textosRuins = require('./fixtures/contraste.js')
const JSZIP = require.resolve('jszip/dist/jszip.min.js')
const UCS = [{ id: 'g', nome: 'Floresta Estadual do Rio Gregório', sigla: 'FERG' }, { id: 'c', nome: 'Parque Estadual Chandless', sigla: 'PEC' }]
const lotes = (props = () => ({}), x = -71.2, y = -7.95) => ({ type: 'FeatureCollection', features: [0, 1, 2].map(i => quad(x + i * .012, y, .01, .01, { Num_Lote: i + 1, ...props(i) })) })

async function pagina(page, o = {}) {
  await abrir(page, o)
  await page.addScriptTag({ path: JSZIP })
  await page.evaluate(({ UCS, o }) => {
    const base = db, G = window.__g = []
    db = new Proxy(base, { get: (t, k) => k !== 'from' ? base[k] : nome => {
      if (nome === 'unidades_conservacao') return { select: () => ({ order: async () => ({ data: UCS, error: null }) }) }
      if (nome !== 'camadas_mapa') return base.from(nome)
      const vai = (op, linha) => { G.push([op, linha]); return o.erro ? { data: null, error: { message: o.erro } } : o.recusa ? { data: [], error: null } : { data: [linha], error: null } }
      return {
        insert: l => ({ select: async () => vai('insert', { id: 'nova', ...l, unidades_conservacao: UCS.find(u => u.id === l.uc_id) || null }) }),
        update: l => ({ eq: (c, id) => ({ select: async () => vai('update', { id, ...l, unidades_conservacao: UCS.find(u => u.id === l.uc_id) || null }) }) }),
        delete: () => ({ eq: (c, id) => ({ select: async () => vai('delete', { id }) }) }),
      }
    } })
    toggleCamadaCAR({ checked: false })
    camadas = o.camadas || []; camadas.forEach(c => { if (c.visivel) _renderizarCamada(c) }); renderCamadasHtml(); wgAbrir('catalogo')
  }, { UCS, o: { erro: o.erro, recusa: o.recusa, camadas: o.camadas } })
}
const janela = page => page.locator('#modal-nova-camada')
const mandar = (page, gj, nome = 'lotes.geojson') => page.locator('#nc-arquivo').setInputFiles({ name: nome, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(gj) ? gj : Buffer.from(typeof gj === 'string' ? gj : JSON.stringify(gj)) })
const recusado = async (page, frase) => { await expect(page.locator('#nc-arquivo-status')).toHaveText(frase); await expect(page.locator('#btn-salvar-nova-camada')).toBeDisabled(); await expect(page.locator('#ncm-solta')).toBeVisible() }
const gravados = page => page.evaluate(() => __g)

test('do arquivo ao mapa: resumo, UC pela posição, cor escolhida, e a camada entra na UC dela', async ({ page }) => {
  await pagina(page)
  await page.locator('#btn-add-camada').click()
  await expect(janela(page)).toBeVisible()
  await expect(page.locator('#ncm-campos')).toBeHidden()                 // primeiro o arquivo, depois o resto
  await expect(page.locator('#btn-salvar-nova-camada')).toBeDisabled()
  await mandar(page, lotes())
  await expect(page.locator('#ncm-lido')).toContainText(/3 áreas, 36\d ha/)
  await expect(page.locator('#ncm-lido svg path')).toHaveCount(1)
  await expect(page.locator('#nc-nome')).toHaveValue('lotes')
  await expect(page.locator('#nc-uc')).toHaveValue('g')
  await expect(page.locator('#ncm-uc-nota')).toHaveText('Escolhida pela posição do desenho.')
  await page.locator('#nc-nome').fill('Lotes do setor norte')
  await page.getByRole('button', { name: 'Azul', exact: true }).click()
  expect(await janela(page).innerText()).not.toMatch(EMOJI)
  await page.locator('#btn-salvar-nova-camada').click()
  await expect(janela(page)).toBeHidden()
  const [[op, l]] = await gravados(page)
  expect(op).toBe('insert')
  expect(l).toMatchObject({ nome: 'Lotes do setor norte', cor: '#0072B2', uc_id: 'g', visivel: true, uploaded_by: 'u1' })
  expect(l.geojson.features).toHaveLength(3)
  const grupo = page.locator('.camada-grupo', { hasText: 'Floresta Estadual do Rio Gregório' })
  await expect(grupo).toContainText('Lotes do setor norte')              // sem recarregar a página
  expect(await page.evaluate(() => mapaL.hasLayer(camadas[0].layer))).toBe(true)
})

test('dado de pessoa: o que o banco não reconhece pelo nome nasce desmarcado e não é enviado', async ({ page }) => {
  await pagina(page)
  await page.locator('#btn-add-camada').click()
  await mandar(page, lotes(i => ({ CPF: '000.000.000-0' + i, Morador: 'Pessoa ' + i, Obs: i ? 'ok' : 'ver doc 111.222.333-44', Setor: 'Norte', Vazia: '' })))
  const det = page.locator('#ncm-colunas')
  await expect(det).toHaveJSProperty('open', true)
  await expect(det.locator('summary')).toContainText('1 com acesso restrito · 2 de fora')
  const col = n => det.getByRole('checkbox', { name: new RegExp('^' + n) })
  await expect(col('Morador')).not.toBeChecked(); await expect(col('Obs')).not.toBeChecked()
  await expect(col('CPF')).toBeChecked(); await expect(col('Setor')).toBeChecked()
  await expect(det).not.toContainText('Vazia')                           // coluna sem nenhum valor não é assunto
  await expect(det).not.toContainText('111.222')                         // o valor não é repetido na tela
  await page.locator('#btn-salvar-nova-camada').click()
  await expect(janela(page)).toBeHidden()
  const [[, l]] = await gravados(page)
  expect(Object.keys(l.geojson.features[0].properties)).toEqual(['Num_Lote', 'CPF', 'Setor', 'Vazia'])
})

test('a lista de colunas guardadas à parte é a mesma do banco', async ({ page }) => {
  const sql = fs.readFileSync('supabase/migrations/' + fs.readdirSync('supabase/migrations').find(f => f.startsWith('367')), 'utf8').match(/p_chave ~\* '([^']+)'/)[1]
  await pagina(page)
  expect(await page.evaluate(() => NCM_GUARDADA.source)).toBe(sql)
})

test('arquivo que não serve é recusado com o motivo', async ({ page }) => {
  await pagina(page)
  await page.locator('#btn-add-camada').click()
  await mandar(page, '{"a":'); await recusado(page, 'O arquivo não é um GeoJSON válido.')
  await mandar(page, { a: 1 }); await recusado(page, 'O arquivo não tem nenhum desenho.')
  await mandar(page, { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: null }] }); await recusado(page, 'O arquivo não tem nenhum desenho.')
  await mandar(page, lotes(undefined, 620000, 8900000)); await recusado(page, /As coordenadas não estão em graus/)
  await mandar(page, 'x', 'mapa.pdf'); await recusado(page, /Tipo de arquivo não aceito/)
  await mandar(page, lotes(undefined, -47.9, -15.8))
  await expect(page.locator('#ncm-lido')).toContainText('O desenho cai fora do Acre')       // avisa, sem impedir
  await expect(page.locator('#btn-salvar-nova-camada')).toBeEnabled()
  await expect(page.locator('#nc-uc')).toHaveValue('')
})

test('GeoJSON de um desenho só, sem a lista em volta, também aparece no mapa', async ({ page }) => {
  await pagina(page)
  await page.locator('#btn-add-camada').click()
  await mandar(page, quad(-71.2, -7.95, .01, .01).geometry, 'area.json')
  await expect(page.locator('#ncm-lido')).toContainText('1 área')
  await page.locator('#btn-salvar-nova-camada').click()
  await expect.poll(() => page.evaluate(() => camadas[0]?.layer?.getLayers().length)).toBe(1)
})

test('shapefile: junta as partes do .zip e diz o que ficou de fora', async ({ page }) => {
  await pagina(page)
  await page.evaluate(gj => { window.shp = async buf => { const z = await JSZip.loadAsync(buf); window.__zip = Object.keys(z.files); return gj } }, lotes())
  const JSZip = require('jszip'), z = new JSZip()
  for (const n of ['dados/Lotes.SHP', 'dados/lotes.dbf', 'solto.shp', 'leia.txt']) z.file(n, 'x')
  await page.locator('#btn-add-camada').click()
  await mandar(page, await z.generateAsync({ type: 'nodebuffer' }), 'pacote.zip')
  await expect(page.locator('#ncm-lido')).toContainText('3 áreas')
  await expect(page.locator('#ncm-lido')).toContainText('solto.shp ficou de fora: falta o .dbf')
  await expect(page.locator('#ncm-lido')).toContainText('Lotes.SHP veio sem o .prj')
  expect(await page.evaluate(() => __zip)).toEqual(['Lotes.shp', 'Lotes.dbf'])
  const v = new JSZip(); v.file('leia.txt', 'x')
  await mandar(page, await v.generateAsync({ type: 'nodebuffer' }), 'vazio.zip')
  await recusado(page, 'Não há nenhum .shp dentro do .zip.')
})

test('o banco recusou: a janela continua aberta com o que foi preenchido', async ({ page }) => {
  await pagina(page, { recusa: true })
  await page.locator('#btn-add-camada').click()
  await mandar(page, lotes())
  await page.locator('#nc-nome').fill('')
  await page.locator('#btn-salvar-nova-camada').click()
  await expect(page.locator('#nc-arquivo-status')).toHaveText('Dê um nome à camada.')
  await page.locator('#nc-nome').fill('Meus lotes')
  await page.locator('#btn-salvar-nova-camada').click()
  await expect(page.locator('#nc-arquivo-status')).toHaveText('A camada não foi salva: sua conta não pode mudar as camadas do mapa.')
  await expect(page.locator('#nc-nome')).toHaveValue('Meus lotes')
  expect(await page.evaluate(() => camadas.length)).toBe(0)
})

test('Esc com arquivo lido pergunta antes de descartar; sem arquivo, fecha', async ({ page }) => {
  await pagina(page)
  await page.locator('#btn-add-camada').click()
  await page.keyboard.press('Escape'); await expect(janela(page)).toBeHidden()
  await page.locator('#btn-add-camada').click()
  await mandar(page, lotes()); await expect(page.locator('#ncm-lido')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Descartar a camada?')).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).last().click()
  await expect(janela(page)).toBeVisible(); await expect(page.locator('#nc-nome')).toHaveValue('lotes')
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(janela(page)).toBeHidden()
  await page.locator('#btn-add-camada').click()
  await expect(page.locator('#ncm-solta')).toBeVisible(); await expect(page.locator('#ncm-lido')).toBeHidden()      // a próxima começa limpa
})

const uma = (extra = {}) => [{ id: 'c1', nome: 'Trilhas', cor: '#2563eb', visivel: true, uc_id: 'g', unidades_conservacao: UCS[0], geojson: lotes(), layer: null, ...extra }]

test('nome e UC de uma camada que já existe', async ({ page }) => {
  await pagina(page, { camadas: uma() })
  await page.getByRole('button', { name: 'Nome e UC de Trilhas' }).click()
  await expect(page.locator('#ncm-tit')).toHaveText('Nome e UC da camada')
  await expect(page.locator('#nc-uc')).toHaveValue('g')
  for (const s of ['#ncm-solta', '#ncm-cor', '#ncm-colunas']) await expect(page.locator(s)).toBeHidden()
  await page.locator('#nc-nome').fill('Trilhas do parque'); await page.locator('#nc-uc').selectOption('c')
  await page.locator('#btn-salvar-nova-camada').click()
  await expect(janela(page)).toBeHidden()
  expect(await gravados(page)).toEqual([['update', expect.objectContaining({ id: 'c1', nome: 'Trilhas do parque', uc_id: 'c' })]])
  expect(await page.evaluate(() => [camadas[0].unidades_conservacao.nome, camadas[0].geojson.features.length])).toEqual(['Parque Estadual Chandless', 3])
})

test('excluir pergunta antes, e o que o banco recusa continua no mapa', async ({ page }) => {
  await pagina(page, { camadas: uma(), recusa: true })
  await page.getByRole('button', { name: 'Excluir Trilhas' }).click()
  await expect(page.getByText('Excluir a camada?')).toBeVisible()
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  await expect(page.getByText('A camada não foi excluída')).toBeVisible()
  expect(await page.evaluate(() => [camadas.length, mapaL.hasLayer(camadas[0].layer)])).toEqual([1, true])
})

test('celular: a janela cabe em 390 px e os botões têm altura de toque', async ({ page }) => {
  await pagina(page, { celular: true })
  await page.locator('#btn-add-camada').click()
  await mandar(page, lotes(() => ({ Telefone: '1' }))); await expect(page.locator('#ncm-lido')).toBeVisible()
  const m = await janela(page).evaluate(el => ({ larga: el.scrollWidth > el.clientWidth || el.querySelector('.modal').getBoundingClientRect().right > 390, baixos: [...el.querySelectorAll('.modal-footer .btn, .ctm-chk')].map(e => e.getBoundingClientRect().height).filter(h => h < 44) }))
  expect(m).toEqual({ larga: false, baixos: [] })
})

for (const tema of ['claro', 'escuro']) test(`aparência (${tema}): contraste e letra na janela, na lista das camadas e no painel das imagens`, async ({ page }) => {
  await pagina(page, { camadas: uma() })
  await page.evaluate(t => { localStorage.setItem('siguc_tema', t); SigucTema.definir ? SigucTema.definir(t) : document.documentElement.setAttribute('data-tema', t) }, tema)
  expect(await textosRuins(page, '#bloco-camadas *')).toEqual([])
  await page.evaluate(() => wgAbrirTema('veg'))
  expect(await textosRuins(page, '.veg *:not(:disabled)')).toEqual([])
  expect(await page.locator('.veg').innerText()).not.toMatch(EMOJI)
  await page.evaluate(() => abrirModalNovaCamada())
  expect(await textosRuins(page, '#modal-nova-camada *:not(:disabled)')).toEqual([])
  await mandar(page, lotes(() => ({ Morador: 'x', CPF: 'y' }))); await expect(page.locator('#ncm-lido')).toBeVisible()
  expect(await textosRuins(page, '#modal-nova-camada *')).toEqual([])
  expect(await page.locator('#modal-nova-camada .modal').evaluate(e => getComputedStyle(e).backgroundColor)).toMatch(tema === 'claro' ? /25[0-5]/ : /rgb\((\d|[1-5]\d), /)
})
