// Servidores sem conta (Estrutura Organizacional › aba própria): regras da planilha e das fotos, gravação e aparência. Nomes inventados.
const { test, expect } = require('@playwright/test')
const V = require('./fixtures/cadastros.js')
const textosRuins = require('./fixtures/contraste.js')
const jpg = require('node:fs').readFileSync(require('node:path').join(__dirname, 'fixtures/agua-teste.jpg'))
const NEIDE = V.semConta('v1', 'Neide Alves', 's4', { funcao: 'Assistente', chefia: true, foto_url: V.foto('v1/a').replace('fotos-teste', 'servidores'), foto_por: 'Pessoa de Teste', foto_em: V.em(-3) })
const lista = () => JSON.parse(JSON.stringify([NEIDE, V.semConta('v2', 'Oto Melo', 's3', { funcao: 'Biólogo' }), V.semConta('v3', 'Beto Teste', 's3', { parecida: { id: 'p2', nome: 'Beto Teste' } }), V.semConta('v4', 'Zilda Rios', 's5'), V.semConta('v5', 'Caio Sul', 's3', { ativo: false })]))
const abrir = (page, op = {}) => V.estrutura(page, { busca: '?ver=servidores', ...op, tab: { serv: lista(), ...op.tab } })
const args = async (page, fn) => (await V.pedidos(page, fn)).map(r => r.args)
const acao = (page, a) => page.locator(`#srv-ficha [data-imt-acao="${a}"]`)
const item = (page, nome) => page.locator('#srv-grupos .imt-linha', { hasText: nome }).locator('.imt-abre')
const planilha = async (page, texto, nome = 'lista.csv') => { await page.locator('[data-srv="planilha"]').first().click(); await page.setInputFiles('#srv-arq', { name: nome, mimeType: 'text/csv', buffer: Buffer.isBuffer(texto) ? texto : Buffer.from(texto) }) }
const linhas = page => page.locator('.srv-tab tbody tr').evaluateAll(l => l.map(e => [...e.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())))
const imagens = async (page, ...nomes) => { await page.locator('[data-srv="fotos"]').first().click(); await page.setInputFiles('#srv-fotos', nomes.map(name => ({ name, mimeType: 'image/jpeg', buffer: /heic/.test(name) ? Buffer.from('x') : jpg }))) }

test('regras: nome em maiúsculas, títulos em qualquer ordem, setor por sigla, nome ou nome antigo, e CSV com aspas', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(() => ({
    nomes: ['MARIA DA SILVA E SOUZA', 'joão d\'ávila', 'Ana de Lourdes', 'TÉCNICO DE TI'].map(srvNome),
    titulos: [['Nº', 'Nome do Servidor', 'Matrícula', 'Cargo/Função', 'Lotação', 'Cargo de chefia'], ['Nome do setor', 'Nome'], ['Nome', 'CPF']].map(srvTitulos),
    setor: ['dep', 'DEP - Departamento d\'Água', 'Departamento d´Agua', 'DEBIO', 'Setor Antigo', 'Compras', ''].map(t => srvSetor(t, [{ id: 'a', sigla: 'DEP', nome: "Departamento d'Água", tipo: 'departamento', ativo: true, anteriores: ['DEBIO'] }, { id: 'b', sigla: 'OLD', nome: 'Setor Antigo', tipo: 'setor', ativo: false }])),
    csv: srvCsv('Nome;Setor\r\n"Silva; Ana";DEP\r\n"Diz ""oi""";"linha\r\nquebrada"\r\n;;\r\n'), virgula: srvCsv('Nome,Setor\nAna,DEP'),
    ler: srvLer([[['Relação de servidores']], [['Secretaria'], [], ['Nome', 'CPF', 'Setor'], ['ANA LIMA', '111', 'DEP'], ['', '', ''], ['Total: 1', '', '']]]).pessoas.map(p => p.nome),
  }))
  expect(r.nomes).toEqual(['Maria da Silva e Souza', "João D'Ávila", 'Ana de Lourdes', 'Técnico de TI'])
  expect(r.titulos).toEqual([{ nome: 1, funcao: 3, setor: 4, chefia: 5 }, { setor: 0, nome: 1 }, null])
  expect(r.setor).toEqual(['a', 'a', 'a', 'a', null, null, null])
  expect(r.csv).toEqual([['Nome', 'Setor'], ['Silva; Ana', 'DEP'], ['Diz "oi"', 'linha\r\nquebrada']])
  expect(r.virgula).toEqual([['Nome', 'Setor'], ['Ana', 'DEP']])
  expect(r.ler).toContain('Ana Lima')
})

test('regras: o arquivo da foto só vai sozinho quando há uma pessoa e dois nomes iguais', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(() => {
    const g = ['Maria da Silva Costa', 'Maria da Silva Rios', 'João Sá', 'Ana Paula Dias'].map(nome => ({ nome }))
    return ['Maria Silva Costa.jpg', 'maria_silva.jpg', 'Foto - JOAO SA (SEMA) 2.JPG', 'Ana.jpg', 'Paula Dias.png', 'IMG_2034.jpg', 'ana paula dias - perfil.jpeg'].map(a => (srvFotoDe(a, g) || {}).nome || null)
  })
  expect(r).toEqual(['Maria da Silva Costa', null, 'João Sá', null, null, null, 'Ana Paula Dias'])
})

test('lista: o que pede atenção vem antes; cadastrar, editar e tirar gravam só pela função do banco', async ({ page }) => {
  await abrir(page)
  expect(await page.locator('#srv-grupos .imt-grupo-t, #srv-grupos .imt-grupo [data-imt-grupo]').first().textContent()).toContain('Parece que já tem conta')
  await expect(page.locator('#est-n-servidores')).toHaveText('2')
  await page.locator('[data-cad-novo="srv"]').click()
  await page.fill('#srv-nome', 'LÚCIA  PRADO'); await page.fill('#srv-funcao', 'Economista')
  await page.locator('.imt-janela [data-ok]').click()
  await expect(page.getByText('Falta preencher: Setor onde trabalha').last()).toBeVisible()
  await page.selectOption('#srv-unidade_id', 's3'); await page.locator('.imt-janela [data-ok]').click()
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  expect((await args(page, 'servidor_salvar'))[0].p).toEqual({ nome: 'Lúcia Prado', funcao: 'Economista', unidade_id: 's3', chefia: false })
  await item(page, 'Oto Melo').click(); await acao(page, 'editar').click()
  await page.fill('#srv-ficha #srv-funcao', 'Geógrafo'); await page.locator('#srv-ficha [data-ok]').click()
  await expect(page.locator('#srv-ficha .imt-det-topo')).toContainText('Geógrafo · DEP')
  expect((await args(page, 'servidor_salvar'))[1].p).toEqual({ id: 'v2', funcao: 'Geógrafo' })
  await item(page, 'Neide Alves').click(); await acao(page, 'saiu').click()
  await page.getByRole('button', { name: 'Saiu', exact: true }).click()
  await expect(page.locator('#srv-ficha .imt-det-sit')).toHaveText('Saiu da Secretaria')
  expect(await args(page, 'storage.remove')).toEqual([['v1/a.jpg']])
})

test('conta: liga a que tem o mesmo nome, e dá para desligar', async ({ page }) => {
  await abrir(page, { busca: '?ver=servidores&item=v3' })
  await acao(page, 'ligar').click()
  await expect(page.locator('#srv-ficha .imt-det-sit')).toHaveText('Já tem conta')
  expect(await args(page, 'servidor_conta')).toEqual([{ p_id: 'v3', p_usuario: 'p2' }])
  await acao(page, 'desligar').click()
  await expect(page.locator('#srv-ficha .imt-det-sit')).toHaveText('Sem foto')
})

test('recusa do banco: a frase aparece e o que foi escrito fica', async ({ page }) => {
  await abrir(page, { busca: '?ver=servidores&item=v2', erros: { servidor_salvar: 'servidores: DEP já tem chefia: Outra Pessoa.' } })
  await acao(page, 'editar').click()
  await page.check('#srv-ficha #srv-chefia'); await page.locator('#srv-ficha [data-ok]').click()
  await expect(page.getByText('Não foi salvo: DEP já tem chefia: Outra Pessoa.')).toBeVisible()
  await expect(page.locator('#srv-ficha #srv-chefia')).toBeChecked()
})

test('foto de uma pessoa: pergunta a autorização, sobe na pasta dela e apaga a antiga', async ({ page }) => {
  await abrir(page, { busca: '?ver=servidores&item=v1' })
  const trocar = async () => { await page.locator('#srv-ficha .avatar-foto-wrap').click(); await page.getByRole('button', { name: /Trocar/ }).first().click(); await page.setInputFiles('#cad-foto-arq', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: jpg }) }, usar = () => page.getByRole('button', { name: 'Usar esta foto' }).click()
  await trocar(); await usar(); await page.locator('.jan-dialogo').getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('A foto não foi salva: falta a autorização da pessoa.')).toBeVisible()
  expect(await args(page, 'storage.upload')).toEqual([])
  await usar(); await page.getByRole('button', { name: 'Autorizou, enviar' }).click()   // a janela continua aberta, com o enquadramento
  await expect(page.getByText('Foto guardada. Já aparece no organograma.')).toBeVisible()
  const [up] = await args(page, 'storage.upload'), [f] = await args(page, 'servidor_foto')
  expect(up).toMatchObject({ balde: 'servidores' }); expect(up.caminho).toMatch(/^v1\/\d+-\d+-\d+-\d+\.jpg$/)
  expect(f).toMatchObject({ p_id: 'v1', p_autorizou: true }); expect(f.p_url).toContain('/public/servidores/v1/')
  expect(await args(page, 'storage.remove')).toEqual([['v1/a.jpg']])
})

test('planilha: mostra tudo antes, pergunta o setor que não reconheceu e grava só o que muda', async ({ page }) => {
  await abrir(page)
  await planilha(page, 'Nome;CPF;Cargo;Lotação;Chefia\nMARIA DA SILVA;000;TÉCNICA;DEP;\nmaria da silva;000;TÉCNICA;DEP;\nJoão Sá;000;Motorista;DIR - Diretoria de Teste;sim\nPedro Reis;000;Analista;Setor de Compras;\nRita Lima;000;;setor de  compras;\nOto Melo;000;Biólogo;DEP;\nNeide Alves;000;Contadora;NUC;x\nDora Teste;000;Diretora;SEC;\n')
  await expect(page.locator('.srv-resumo')).toHaveText('2 pessoas novas · 1 muda · 1 já está assim · 2 ficam fora · 2 pessoas sem setor')
  const l = await linhas(page)
  expect(l.slice(0, 2).map(x => x[0])).toEqual(['Pedro Reis', 'Rita Lima'])
  expect(l.find(x => x[0].startsWith('João'))[3]).toBe("Entra sem a chefia: já é Ana D'Ávila Teste")
  expect(l.find(x => x[0].startsWith('Neide'))).toEqual(['Neide Alves chefia', 'Contadora', 'NUC', 'Atualiza função'])
  expect(l.find(x => x[0] === 'Dora Teste')[3]).toBe('Já aparece, tem conta: fica fora')
  await expect(page.locator('.srv-faltam label')).toHaveText(/Setor de Compras 2 pessoas/i)
  await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 3 pessoas')
  await page.selectOption('[data-srv-de]', 's4')
  await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 5 pessoas')
  await page.selectOption('[data-srv-de]', ''); await page.selectOption('[data-srv-de]', 's4')
  await page.locator('.imt-janela [data-ok]').click()
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  const [{ p_linhas }] = await args(page, 'servidores_importar')
  expect(p_linhas).toEqual([{ nome: 'Maria da Silva', funcao: 'Técnica', unidade_id: 's3', chefia: false }, { nome: 'João Sá', funcao: 'Motorista', unidade_id: 's2', chefia: false }, { nome: 'Pedro Reis', funcao: 'Analista', unidade_id: 's4', chefia: false },
    { nome: 'Rita Lima', funcao: '', unidade_id: 's4', chefia: false }, { id: 'v1', nome: 'Neide Alves', funcao: 'Contadora', unidade_id: 's4', chefia: true }])
  expect(JSON.stringify(p_linhas)).not.toContain('000')   // CPF não sai da planilha
  await planilha(page, 'Nome;Setor\nMaria da Silva;DEP\nNeide Alves;NUC')   // sem as colunas opcionais, nada é apagado
  await expect(page.locator('.srv-resumo')).toHaveText('0 pessoas novas · 2 já estão assim')
  await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
})

test('planilha: Excel de verdade, CSV do Excel antigo, e arquivo que não serve', async ({ page }) => {
  await abrir(page)
  await page.locator('[data-srv="planilha"]').first().click()
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#srv-modelo')])
  expect(d.suggestedFilename()).toBe('sigabio-modelo-servidores.xlsx')
  await page.setInputFiles('#srv-arq', await d.path().then(p => ({ name: 'modelo.xlsx', mimeType: 'application/octet-stream', buffer: require('node:fs').readFileSync(p) })))
  await expect(page.locator('.srv-tab tbody tr')).toHaveCount(2)   // o próprio modelo é lido de volta
  await page.setInputFiles('#srv-arq', { name: 'antigo.csv', mimeType: 'text/csv', buffer: Buffer.from('Nome;Função;Setor\nJoão Conceição;Técnico;DEP', 'latin1') })
  await expect(page.locator('.srv-tab tbody tr').first()).toContainText('João Conceição')
  await page.setInputFiles('#srv-arq', { name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b\n1;2') })
  await expect(page.locator('.imt-janela .alert')).toHaveText('Não achei os títulos Nome e Setor. Confira a planilha ou use o modelo.')
  await page.setInputFiles('#srv-arq', { name: 'x.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') })
  await expect(page.locator('.imt-janela .alert')).toContainText('formato antigo do Excel')
  await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
})

test('várias fotos: reconhece pelo nome, não troca foto sozinha, exige a autorização e diz qual falhou', async ({ page }) => {
  await abrir(page)
  await imagens(page, 'Oto Melo.jpg', 'neide_alves.jpg', 'IMG_1.jpg', 'dora teste.jpg', 'ruim.heic')
  const f = i => page.locator(`[data-srv-foto="${i}"]`)
  await expect(f(0).locator('p')).toHaveText('Reconheci pelo nome do arquivo')
  await expect(f(1).locator('p')).toHaveText('Neide Alves já tem foto. Escolha o nome para trocar.')
  await expect(f(2).locator('p')).toHaveText('De quem é esta foto?')
  await expect(f(3).locator('select')).toHaveValue('c:p4')
  await expect(f(4).locator('p')).toContainText('Não abriu'); await expect(f(4).locator('select')).toBeDisabled()
  const ok = page.locator('.imt-janela [data-ok]')
  await expect(ok).toHaveText('Enviar 2 fotos'); await expect(ok).toBeDisabled()
  await page.check('#srv-f-ok'); await expect(ok).toBeEnabled()
  await f(2).locator('select').selectOption('s:v2'); await expect(f(2).locator('p')).toHaveText('Esta pessoa já está em outra foto'); await expect(ok).toBeDisabled()
  await f(2).locator('select').selectOption('s:v1'); await expect(f(2).locator('p')).toHaveText('Troca a foto que já existe')
  await page.evaluate(() => { window.__ERROS.admin_atualizar_foto_usuario = 'Sem permissão' })
  await ok.click()
  await expect(f(3).locator('p')).toHaveText('Não foi: Sem permissão')
  await expect(f(0).locator('p')).toHaveText('Enviada')
  await page.evaluate(() => { window.__ERROS.admin_atualizar_foto_usuario = '' })
  await expect(ok).toHaveText('Enviar 1 foto'); await ok.click()   // só a que faltou vai de novo
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  const up = await args(page, 'storage.upload')
  expect(up.map(u => u.balde + '/' + u.caminho.replace(/\d+(-\d+-\d+-\d+|-inteira)\.jpg/, 'N')).sort()).toEqual(['avatares/p4/N', 'avatares/p4/N', 'avatares/p4/N', 'avatares/p4/N', 'servidores/v1/N', 'servidores/v1/N', 'servidores/v2/N', 'servidores/v2/N'])
  expect((await args(page, 'servidor_foto')).every(a => a.p_autorizou === true)).toBe(true)
  await expect(page.locator('#est-setores, #srv-grupos').last()).toContainText('Oto Melo')
})

test('setor com chefia só no organograma não conta como vago, e avisa o que falta', async ({ page }) => {
  await abrir(page, { busca: '?item=s4' })
  await expect(page.locator('#est-frase')).toContainText('4 setores · 1 sem chefia')
  await expect(page.locator('#ests-ficha')).toContainText('Neide Alves aparece como chefia no organograma, mas não recebe avisos nem aprova nada.')
  await page.getByRole('button', { name: 'Abrir Neide Alves' }).click()
  await expect(page.locator('#srv-ficha .imt-det-tit')).toHaveText('Neide Alves')
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(90000)
    for (const [caso, busca, faz] of [['ficha', '&item=v1'], ['tem conta', '&item=v3'], ['novo', '', () => page.locator('[data-cad-novo="srv"]').first().click()], ['planilha', '', () => planilha(page, 'Nome;Setor;Função\nMaria da Silva;DEP;Técnica\nPedro Reis;Compras;\nOto Melo;DEP;Biólogo')], ['fotos', '', () => imagens(page, 'Oto Melo.jpg', 'a.heic')]]) {
      await abrir(page, { tema, largura, altura: 844, busca: '?ver=servidores' + busca })
      await page.locator('#srv-grupos .imt-linha, .imt-det-topo').first().waitFor({ state: 'attached' })
      if (faz) { await faz(); await page.locator('.imt-janela').waitFor() }
      if (caso === 'fotos') await page.locator('[data-srv-foto="1"]').waitFor()
      if (caso === 'planilha') await page.locator('.srv-tab').waitFor()
      await page.waitForTimeout(280)
      expect.soft(await textosRuins(page, ':is(.fade-in, .imt-gaveta, .imt-ov) *:not(.avatar-foto):not(:disabled, :disabled *)'), caso).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
      if (largura < 700) expect.soft(await page.locator('.imt-janela :is(button:not(.modal-close), select, .btn)').evaluateAll(l => l.filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 35.5).map(e => e.outerHTML.slice(0, 80))), `${caso}: baixo demais`).toEqual([])
    }
  })
}
