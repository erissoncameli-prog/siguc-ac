// Passos comuns nos testes das telas em colunas (js/lista-detalhe.js).
const { expect } = require('@playwright/test')
const { pedidos } = require('./banco-falso.js')
const linha = (page, id) => page.locator(`[data-imt-abrir="${id}"]`).first()
const abrirItem = async (page, id) => { await linha(page, id).click(); await expect(page.locator('.imt-det-topo').filter({ visible: true })).toBeVisible() }
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).filter({ visible: true }).first()
const ok = page => page.locator('.imt-form [data-ok]').filter({ visible: true })
const novo = page => page.locator('[data-cad-novo]').filter({ visible: true }).first()
const okJanela = page => page.locator('.imt-janela [data-ok]')
const toast = (page, t) => expect(page.locator('body > div[style*="z-index: 9999"]', { hasText: t }).first()).toBeVisible()
const args = async (page, fn) => (await pedidos(page, fn)).map(r => r.args)
const responder = (page, nome) => page.getByRole('button', { name: nome, exact: true }).last().click()
const grupos = page => page.locator('.imt-grupo-h').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => e.innerText.replace(/\s+/g, ' ').trim()))
const atual = page => page.locator('[data-imt-abrir][aria-current="true"]').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => e.dataset.imtAbrir))
module.exports = { linha, abrirItem, acao, ok, novo, okJanela, toast, args, responder, grupos, atual }
