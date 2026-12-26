// Passos comuns do app de campo da Água: a coleta tem quatro etapas, e ao salvar o app pergunta o que faltou.
const etapa = (page, nome) => page.locator(`#et-passos [data-ir="${nome}"]`).click()

// Preenche um campo indo antes para a etapa dele.
const ETAPA_DE = { 'f-ponto': 'local', 'f-data': 'local', 'f-hora': 'local', 'f-codigo-amostra': 'amostra', 'f-obs': 'conferir' }
async function preencherCampo(page, id, valor) {
  await etapa(page, ETAPA_DE[id] || 'medir')
  if (id === 'f-ponto') await page.selectOption('#f-ponto', valor)
  else await page.fill('#' + id, valor)
}

// `motivos` = textos dos botões; sem eles, salva sem dizer. Quem não falta nada não é perguntado.
async function salvar(page, motivos = null) {
  await etapa(page, 'conferir')
  await page.locator('#btn-salvar').click()
  const folha = page.locator('.ag-folha', { hasText: 'Antes de salvar' })
  const saiu = page.locator('#tela-form').waitFor({ state: 'hidden' }).then(() => false)
  if (!await Promise.race([folha.waitFor().then(() => true), saiu]).catch(() => false)) return
  if (!motivos) await folha.getByRole('button', { name: 'Salvar sem dizer o motivo' }).click()
  else for (const m of motivos) await folha.getByRole('button', { name: m }).click()
}

const responder = (page, botao) => page.locator('.ag-folha').getByRole('button', { name: botao, exact: true }).click()

module.exports = { etapa, preencherCampo, salvar, responder }
