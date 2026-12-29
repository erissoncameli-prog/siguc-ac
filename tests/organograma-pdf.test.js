// PDF do organograma: baixa de verdade e confere o texto, o tamanho da folha, o desenho e as fotos. Pessoas inventadas.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const V = require('./fixtures/organograma.js')

async function ler(caminho) {
  const { PDFParse } = require('pdf-parse')   // só aqui: o pdf.js dele não pode derrubar a coleta dos testes
  const p = new PDFParse({ data: fs.readFileSync(caminho) }), t = await p.getText(), i = await p.getInfo({ parsePageInfo: true })
  await p.destroy()
  return { paginas: t.pages.map(x => x.text.replace(/\s+/g, ' ')), texto: t.text.replace(/\s+/g, ' '), folha: i.pages.map(x => [Math.round(x.width), Math.round(x.height)]) }
}
// Anota o que o gerador desenha: letra, caixas e posição de cada texto
const espiar = page => page.evaluate(async () => {
  await arqLibs('pdf'); await _agpdfCarregarLibs()
  const novo = window._agpdfNovoDocumento
  window.__D = { letra: [], caixas: [], textos: [], fotos: 0 }
  window._agpdfNovoDocumento = () => {
    const pdf = novo(), tam = pdf.setFontSize, cx = pdf.roundedRect, tx = pdf.text, im = pdf.addImage, pg = () => pdf.internal.getCurrentPageInfo().pageNumber
    pdf.setFontSize = n => { window.__D.letra.push(n); return tam.call(pdf, n) }
    pdf.roundedRect = (...a) => { window.__D.caixas.push([pg(), ...a.slice(0, 4)]); return cx.apply(pdf, a) }
    pdf.text = (t, x, y, o) => { window.__D.textos.push([pg(), String(t).slice(0, 30), x, y]); return tx.call(pdf, t, x, y, o) }
    pdf.addImage = (...a) => { window.__D.fotos++; return im.apply(pdf, a) }
    return pdf
  }
})
async function baixar(page, qual, { fotos } = {}) {
  await page.click('#org-atalhos [data-org="pdf"]')
  await page.check(`[name="orp"][value="${qual}"]`)
  if (fotos === false) await page.uncheck('#orp-fotos')
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('.imt-janela [data-ok]').click()])
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  return { nome: d.suggestedFilename(), ...await ler(await d.path()), d: await page.evaluate(() => window.__D) }
}

test('A3: uma folha com todos os setores, letra legível, nada coberto nem fora da folha, e nenhum rascunho', async ({ page }) => {
  await V.abrir(page, { busca: '?ver=tudo' }); await page.locator('.org-no').first().waitFor()
  await espiar(page)
  const r = await baixar(page, 'tudo')
  expect(r.nome).toBe('sigabio-organograma-a3.pdf')
  expect(r.folha).toEqual([[1191, 842]])   // A3 deitado, em pontos
  const siglas = V.dados().setores.map(s => s.sigla)
  expect(siglas.filter(s => !r.texto.includes(s))).toEqual([])
  expect(r.texto).toContain('75 setores e 16 pessoas'); expect(r.texto).toContain('Uso interno: tem nomes e fotos de servidores.')
  expect(r.texto).not.toContain('Conduz as políticas')
  expect(Math.min(...r.d.letra)).toBeGreaterThanOrEqual(6)
  const nos = r.d.caixas.filter(c => c[4] < 25)
  expect(nos).toHaveLength(85)
  expect(nos.filter(([, x, y, w, h]) => x < 11.9 || x + w > 408.1 || y + h > 286)).toEqual([])
  const cobre = []; for (let i = 0; i < nos.length; i++) for (let j = i + 1; j < nos.length; j++) { const [, ax, ay, aw, ah] = nos[i], [, bx, by, bw, bh] = nos[j]; if (ax < bx + bw - .05 && bx < ax + aw - .05 && ay < by + bh - .05 && by < ay + ah - .05) cobre.push([i, j]) }
  expect(cobre).toEqual([])
})

test('folha do setor: função com a fonte, equipe e setores ligados; rascunho fica de fora até para o Super Admin', async ({ page }) => {
  await V.abrir(page, { busca: '?setor=DEUC' }); await page.locator('.org-foco').waitFor()
  await espiar(page)
  const r = await baixar(page, 'setor')
  expect(r.nome).toBe('sigabio-organograma-deuc.pdf')
  expect(r.folha[0]).toEqual([595, 842])
  for (const t of ['Departamento de Unidades de Conservação', 'Carla Nunes', 'política pública ambiental de conservação', 'Fonte: Relatório de Gestão da SEMA, 2024', 'Equipe (5)', 'Davi Rocha', 'Setores ligados (9)', 'NUPEC', 'Paulo Sá']) expect(r.texto).toContain(t)
  expect(r.d.caixas.concat(r.d.textos.map(([p, , x, y]) => [p, x, y, 0, 0])).filter(([, x, y, w, h]) => x < 0 || x + w > 210 || y + h > 297)).toEqual([])
  await page.locator('.org-trilha button', { hasText: 'DIMA' }).click()
  await expect(page.locator('.org-func')).toContainText('Conduz as políticas')   // na tela, quem aprova lê
  expect((await baixar(page, 'setor')).texto).not.toContain('Conduz as políticas')
})

test('caderno: sumário com a página certa e folha só para quem tem o que mostrar', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico', busca: '?setor=DIMA' }); await page.locator('.org-foco').waitFor()
  await page.click('#org-atalhos [data-org="pdf"]')
  await expect(page.locator('.org-op', { hasText: 'Caderno' })).toContainText('cada um dos 9 setores')
  await page.locator('.imt-janela .modal-close').click()
  const r = await baixar(page, 'caderno')
  expect(r.paginas).toHaveLength(10)
  expect(r.paginas[0]).toContain('DIMA e setores ligados')
  const m = /NUPEC Núcleo de Gestão do Parque Estadual[^0-9]*(\d+)/.exec(r.paginas[0])
  expect(r.paginas[m[1] - 1]).toContain('Paulo Sá')
  expect(r.paginas[0]).not.toContain('DIGAIS')   // sem ninguém e sem setor abaixo: só na folha do DEUC
  expect(r.texto).toContain('DIGAIS')
})

test('equipe grande continua na folha seguinte, com o nome do setor', async ({ page }) => {
  const d = V.dados({ adm: true }), id = d.setores.find(s => s.sigla === 'DEUC').id
  for (let i = 0; i < 40; i++) d.pessoas.push({ id: 'g' + i, nome: `Pessoa Número ${i} da Silva`, cargo: 'Analista', foto: null, setores: [id] })
  await V.abrir(page, { d, busca: '?setor=DEUC' }); await page.locator('.org-foco').waitFor()
  await espiar(page)
  const r = await baixar(page, 'setor')
  expect(r.paginas.length).toBeGreaterThan(2)
  expect(r.paginas[1]).toContain('DEUC (continuação)')
  for (let i = 0; i < 40; i++) expect(r.texto).toContain(`Pessoa Número ${i} da`)
  expect(r.d.textos.filter(([, , , y]) => y > 291)).toEqual([])
})

test('fotos: entram uma vez por pessoa, saem se a pessoa desmarcar, e a que falha vira iniciais com aviso', async ({ page }) => {
  await V.abrir(page, { busca: '?setor=DEUC' }); await page.locator('.org-foco').waitFor()
  await espiar(page)
  await baixar(page, 'setor')
  expect(await page.evaluate(() => window.__D.fotos)).toBe(1)   // só Fábio Teles tem foto nesta folha
  await expect(page.getByText('Arquivo baixado.')).toBeVisible()
  await page.evaluate(() => { window.__D.fotos = 0 })
  expect((await baixar(page, 'setor', { fotos: false })).texto).toContain('Uso interno: tem nomes de servidores.')
  expect(await page.evaluate(() => window.__D.fotos)).toBe(0)
  await page.route('**/foto-falsa/**', r => r.fulfill({ status: 404, body: '' }))
  expect((await baixar(page, 'setor')).texto).toContain('FT')
  await expect(page.getByText('Arquivo baixado. 1 foto não abriu e saiu com as iniciais.')).toBeVisible()
})
