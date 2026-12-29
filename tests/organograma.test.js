// Organograma (pages/organograma.html): os três jeitos de ver, a busca, a função do setor, a foto e a aparência. Pessoas inventadas.
const { test, expect } = require('@playwright/test')
const V = require('./fixtures/organograma.js')
const textosRuins = require('./fixtures/contraste.js')
const titulo = page => page.locator('#org-titulo')
const foto = (page, nome) => page.locator('.org-pc', { hasText: nome }).locator('.org-foto')
const args = (page, fn) => page.evaluate(fn => window.__RPC.filter(r => r.fn === fn).map(r => r.args), fn)

test('abre na Secretaria; entrar num setor muda o endereço, e o voltar do navegador volta', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico' })
  await expect(titulo(page)).toHaveText('Secretaria de Estado do Meio Ambiente')
  await expect(page.locator('#org-frase')).toHaveText('75 setores · 16 pessoas')   // o número de vagas é só do Super Admin
  await page.locator('.org-cd', { hasText: 'DIMA' }).click()
  await page.locator('.org-cd', { hasText: 'DEUC' }).click()
  await expect(titulo(page)).toHaveText('Departamento de Unidades de Conservação')
  await expect(titulo(page)).toBeFocused()
  await expect(page.locator('.org-trilha')).toHaveText(/SEMA.*DIMA.*DEUC/)
  await expect(page.locator('.org-equipe li')).toHaveCount(5)
  expect(new URL(page.url()).search).toBe('?setor=DEUC')
  await page.goBack()
  await expect(titulo(page)).toHaveText('Diretoria de Meio Ambiente')
  await page.goBack()
  await expect(titulo(page)).toHaveText('Secretaria de Estado do Meio Ambiente')
})

test('sigla com barra abre pelo endereço; setor que não existe cai na Secretaria', async ({ page }) => {
  await V.abrir(page, { busca: '?setor=GABIN%2FADJ' })
  await expect(titulo(page)).toHaveText('Gabinete do Secretário Adjunto')
  await V.abrir(page, { busca: '?setor=NADA' })
  await expect(titulo(page)).toHaveText('Secretaria de Estado do Meio Ambiente')
})

test('chefia: vaga, substituto com o titular embaixo, e caixa que só agrupa', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico', busca: '?setor=DAF' })
  await expect(page.locator('.org-ch')).toContainText('Chefia vaga')
  await page.fill('#org-q', 'cbio'); await page.keyboard.press('Enter')
  await expect(page.locator('.org-ch')).toContainText(/Olga Dias.*Substitui até 21\/12\/2026.*Titular: João Viana/)
  await expect(page.locator('.org-equipe')).toContainText('Nei Reis')
  await page.fill('#org-q', 'gabin'); await page.keyboard.press('Enter')
  await expect(page.locator('.org-ch')).toContainText('Sem chefia própria')
})

test('ver tudo: todos os setores uma vez, de longe só a sigla, e o clique entra no setor', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico', busca: '?ver=tudo' })
  await expect(page.locator('.org-no')).toHaveCount(85)
  expect(new Set(await page.locator('.org-no').evaluateAll(l => l.map(e => e.dataset.orgSetor))).size).toBe(85)
  // coube na largura: nada para rolar de lado
  expect(await page.locator('#org-rol').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(2)
  await expect(page.locator('.org-no .n').first()).toBeHidden()
  for (let i = 0; i < 2; i++) await page.click('[data-org-zoom="1"]')
  await expect(page.locator('.org-no.raiz .n')).toBeVisible()
  // arrastar anda e não abre setor
  const cx = await page.locator('#org-rol').boundingBox(), antes = await page.locator('#org-rol').evaluate(e => e.scrollLeft), url = page.url()
  await page.mouse.move(cx.x + 500, cx.y + 300); await page.mouse.down(); await page.mouse.move(cx.x + 380, cx.y + 260, { steps: 4 }); await page.mouse.up()
  expect(await page.locator('#org-rol').evaluate(e => e.scrollLeft)).toBeGreaterThan(antes + 60)
  expect(page.url()).toBe(url)
  await page.click('[data-org-zoom="0"]')
  await page.locator('.org-no', { hasText: 'SETLOG' }).click()
  await expect(titulo(page)).toHaveText('Setorial de Transporte e Logística')
  await page.goBack()
  await expect(page.locator('.org-no').first()).toBeVisible()
})

test('ver tudo: colunas do mesmo ramo com altura parecida e sem caixa por cima de caixa', async ({ page }) => {
  await V.abrir(page, { busca: '?ver=tudo' })
  const cobre = await page.locator('.org-no').evaluateAll(l => { const r = l.map(e => [e.textContent, e.getBoundingClientRect()]), x = []; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const [a, b] = [r[i][1], r[j][1]]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) x.push(r[i][0] + ' × ' + r[j][0]) } return x })
  expect(cobre).toEqual([])
  expect(await page.locator('.org-t2 > div').count()).toBe(3)
})

test('pessoas: filtro por setor conta quem está abaixo; a ficha leva ao setor', async ({ page }) => {
  await V.abrir(page, { busca: '?ver=pessoas' })
  await expect(page.locator('.org-pc')).toHaveCount(16)
  await expect(page.locator('#org-pessoas')).toContainText('4 pessoas com conta não aparecem')
  await page.selectOption('#org-onde', { label: 'DEUC' })
  await expect(page.locator('.org-pc')).toHaveCount(7)   // a chefe, cinco da equipe e o gestor do núcleo
  await page.locator('.org-pc', { hasText: 'Paulo Sá' }).click()
  await expect(page.locator('.org-ficha')).toContainText(/NUPEC.*Gestor\(a\)/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.org-ficha')).toHaveCount(0)
  await page.locator('.org-pc', { hasText: 'Paulo Sá' }).click()
  await page.locator('.org-ficha li button').click()
  await expect(titulo(page)).toHaveText('Núcleo de Gestão do Parque Estadual Chandless')
})

test('foto vem de bucket fechado, assinada uma vez; sem foto ficam as iniciais', async ({ page }) => {
  await V.abrir(page, { busca: '?ver=pessoas' })
  await expect(foto(page, "Beto D'Ávila")).toHaveAttribute('style', /foto-falsa/)
  await expect(foto(page, 'Ana Prado')).toHaveCount(0)
  await expect(page.locator('.org-pc', { hasText: 'Maria Aparecida' }).locator('.org-av')).toHaveText('MA')
  await expect(page.locator('[data-foto-privada]')).toHaveCount(0)
})

test('busca sem acento acha setor pelo assunto e pessoa; as setas andam e o Esc limpa', async ({ page }) => {
  await V.abrir(page, { quem: 'super_admin' })
  await page.fill('#org-q', 'agua')
  await expect(page.locator('#org-achados button').first()).toBeVisible()
  await expect(page.locator('#org-achados')).toContainText('NUMQA')
  await page.keyboard.press('ArrowDown'); await expect(page.locator('#org-achados button').first()).toBeFocused()
  await page.keyboard.press('Escape'); await expect(page.locator('#org-achados')).toBeHidden(); await expect(page.locator('#org-q')).toHaveValue('')
  await page.fill('#org-q', 'uchoa'); await page.locator('#org-achados button').click()
  await expect(page.locator('.org-ficha h2')).toHaveText('Rita Uchôa')
  await page.keyboard.press('Escape'); await page.fill('#org-q', 'zzz')
  await expect(page.locator('#org-achados')).toHaveText('Nenhum setor ou pessoa com esse nome.')
})

test('função: quem só vê não recebe rascunho nem botão; texto de documento sai com a fonte', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico', busca: '?setor=DIMA' })
  await expect(page.locator('.org-func')).toHaveText('A função deste setor ainda não foi publicada.')
  await expect(page.locator('[data-org="aprovar"], [data-org="funcao"], [data-org="proximo"], .org-cadastro')).toHaveCount(0)
  await page.locator('.org-cd', { hasText: 'DEUC' }).click()
  await expect(page.locator('.org-func')).toContainText('conservação e gestão de áreas protegidas')
  await expect(page.locator('.org-nota')).toHaveText('Fonte: Relatório de Gestão da SEMA, 2024')
})

test('função: a chefia vai de um rascunho ao outro, aprova e corrige; não guarda rascunho', async ({ page }) => {
  await V.abrir(page, { quem: 'chefe' })
  await expect(page.locator('.org-n')).toHaveText('9')   // os 9 setores do DEUC; o texto do próprio DEUC veio de documento
  await page.click('[data-org="proximo"]')
  await expect(page.locator('.org-nota')).toHaveText('Rascunho: só quem pode aprovar está vendo.')
  const nome = await titulo(page).textContent()
  await page.click('[data-org="aprovar"]')
  await expect(page.locator('.org-n')).toHaveText('8')
  await expect(titulo(page)).toHaveText(nome)
  await expect(page.locator('[data-org="aprovar"]')).toHaveCount(0)
  expect((await args(page, 'organograma_funcao_salvar'))[0]).toMatchObject({ p_aprovar: true, p_versao: '2026-12-29T12:00:00.123456+00:00' })
  await page.click('[data-org="proximo"]')
  await expect(titulo(page)).not.toHaveText(nome)
  await page.click('[data-org="funcao"]')
  await expect(page.locator('[data-rascunho]')).toHaveCount(0)
  await page.fill('#org-texto', 'curto'); await page.locator('.imt-janela [data-ok]').click()
  await expect(page.locator('.imt-janela')).toBeVisible()
  expect(await args(page, 'organograma_funcao_salvar')).toHaveLength(1)
  await page.fill('#org-texto', "Cuida das bases d'água <b>e</b> das equipes."); await page.locator('.imt-janela [data-ok]').click()
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  await expect(page.locator('.org-func')).toHaveText("Cuida das bases d'água <b>e</b> das equipes.")
})

test('função: o Super Admin guarda rascunho; recusa do banco mostra a frase e mantém o texto', async ({ page }) => {
  await V.abrir(page, { busca: '?setor=DEUC' })
  await page.click('[data-org="funcao"]')
  await page.fill('#org-texto', 'Cuida das unidades de conservação do Estado.')
  await page.evaluate(() => { window.__ERROS.organograma_funcao_salvar = 'organograma: Outra pessoa mudou este texto agora há pouco.' })
  await page.click('[data-rascunho]')
  await expect(page.getByText('Não foi salvo: Outra pessoa mudou este texto agora há pouco.')).toBeVisible()
  await expect(page.locator('#org-texto')).toHaveValue('Cuida das unidades de conservação do Estado.')
  await page.evaluate(() => { window.__ERROS = Object.assign(window.__ERROS, { organograma_funcao_salvar: '' }) })
  await page.click('[data-rascunho]')
  await expect(page.locator('.org-nota')).toHaveText('Rascunho: só quem pode aprovar está vendo.')
  expect((await args(page, 'organograma_funcao_salvar')).pop()).toMatchObject({ p_aprovar: false })
})

test('minha foto: o atalho some quando a foto chega', async ({ page }) => {
  await V.abrir(page, { quem: 'tecnico' })
  await page.locator('#org-atalhos [data-org="foto"]').click()
  await expect(page.locator('#perfil-overlay')).toBeVisible()
  await page.evaluate(url => { appState.usuario.foto_url = url; fecharPerfil() }, V.foto('eu').replace('fotos-teste', 'avatares'))
  await expect(page.locator('#org-atalhos [data-org="foto"]')).toHaveCount(0)
  await page.click('#org-atalhos [data-org-setor]')
  await expect(page.locator('.org-equipe li', { hasText: 'Davi Rocha' }).locator('.org-foto')).toHaveAttribute('style', /foto-falsa/)
})

test('banco fora do ar: diz o que houve e tenta de novo', async ({ page }) => {
  await V.abrir(page, { erros: { organograma_dados: 'sem resposta' } })
  await expect(page.locator('.alert')).toContainText('O organograma não carregou')
  await page.evaluate(() => { window.__ERROS.organograma_dados = '' })
  await page.click('[data-org="de-novo"]')
  await expect(titulo(page)).toBeVisible()
})

test('setor com o de cima desativado sobe para a Secretaria: ninguém some', async ({ page }) => {
  const d = V.dados({ adm: true }); d.setores = d.setores.filter(s => s.sigla !== 'DEUC')
  await V.abrir(page, { d, busca: '?ver=tudo' })
  await expect(page.locator('.org-no')).toHaveCount(84)
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(90000)
    for (const [busca, clique] of [['', null], ['?setor=DIMA', null], ['?setor=DEUC', '[data-org="funcao"]'], ['?setor=CBIO', '.org-rosto'], ['?setor=DIMA', '#org-atalhos [data-org="pdf"]'], ['?ver=pessoas', null], ['?ver=tudo', null], ['?ver=tudo', '[data-org-zoom="1"]']]) {
      const caso = `${busca} ${clique || ''}`
      await V.abrir(page, { tema, largura, altura: 844, busca })
      await page.locator('.org-foco, .org-pc, .org-no').first().waitFor()
      if (clique) await page.locator(clique).first().click()
      await page.waitForTimeout(260)
      expect.soft(await textosRuins(page, ':is(.fade-in, .modal-overlay) *'), caso).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
      if (largura >= 700 || /tudo/.test(busca)) continue
      expect.soft(await page.locator('.fade-in :is(button, a, select, input)').evaluateAll(l => l.filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 90))), `${caso}: baixo demais para o dedo`).toEqual([])
    }
  })
}
