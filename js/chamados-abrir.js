// Chamados de TI — abrir um chamado. Depois de js/chamados-tela.js. A pessoa responde duas perguntas e a prioridade sai delas.
// pre: { equipamento } = aberto da ficha de um equipamento; { numero } = de Meus bens, que manda o número do Patrimônio.
function chmAbrir(pre = {}) {
  const id = crypto.randomUUID()   // nasce aqui: enviar de novo depois de uma queda da internet não abre outro
  const cats = CHM.d.categorias.filter(c => c.ativo), escolha = (nome, l) => `<div class="chm-seg" role="radiogroup" aria-labelledby="${nome}-r">${l.map((r, i) => `<label><input type="radio" name="${nome}" value="${i}"><span>${r}</span></label>`).join('')}</div>`
  const j = imtJanela('Abrir chamado', `<div class="chm-form">
    ${chmTI() ? `${imtRot('chm-a-para', 'Quem pediu')}<select id="chm-a-para" class="form-control"><option value="">Eu mesmo</option></select>` : ''}
    <p class="imt-rot" id="chm-a-cat-r">Sobre o que é?</p>
    <div class="chm-cats" role="radiogroup" aria-labelledby="chm-a-cat-r">${cats.map(c => `<label><input type="radio" name="chm-a-cat" value="${esc(c.codigo)}">${bico(CHM_ICONE[c.codigo] || 'help')}<b>${esc(c.nome)}</b><span>${esc(c.dica || '')}</span></label>`).join('')}</div>
    ${imtRot('chm-a-titulo', 'O que está acontecendo?')}<input id="chm-a-titulo" class="form-control" maxlength="120" autocomplete="off" placeholder="Ex.: o computador não liga">
    ${imtRot('chm-a-desc', 'Mais detalhes', true)}<textarea id="chm-a-desc" class="form-control" rows="3" maxlength="4000" placeholder="Quando começou, o que aparece na tela, o que você já tentou"></textarea>
    ${chmArquivosHTML('chm-a-arq', 'Foto da tela ou arquivo')}
    <div id="chm-a-equip"><p class="imt-rot" id="chm-a-eq-r">Qual equipamento? <span class="imt-opc">(opcional)</span></p><div id="chm-a-lista" role="group" aria-labelledby="chm-a-eq-r"><p class="imt-nota">Carregando os seus equipamentos…</p></div>
      ${imtRot('chm-a-plaq', 'Ou diga o número da plaqueta', true)}<div class="chm-plaq"><input id="chm-a-plaq" class="form-control chm-curto" maxlength="40" autocomplete="off">${chmQrHTML('chm-a-ler')}</div><p class="imt-nota" id="chm-a-achado" role="status"></p></div>
    <p class="imt-rot" id="chm-a-impede-r">Isso impede você de trabalhar?</p>${escolha('chm-a-impede', CHM_IMPEDE)}
    <p class="imt-rot" id="chm-a-afeta-r">Quem é afetado?</p>${escolha('chm-a-afeta', CHM_AFETA)}
    <p class="mesa-nota" id="chm-a-prev" role="status" hidden></p>
    <div class="cad-grade"><div>${imtRot('chm-a-local', 'Onde você está', true)}<input id="chm-a-local" class="form-control" maxlength="120" placeholder="Sala, andar ou unidade"></div><div>${imtRot('chm-a-contato', 'Telefone ou ramal', true)}<input id="chm-a-contato" class="form-control" maxlength="60" autocomplete="tel"></div></div></div>`, 'Abrir chamado', 620)
  const el = x => j.el.querySelector('#chm-a-' + x), marcado = n => (j.el.querySelector(`[name="chm-a-${n}"]:checked`) || {}).value, para = el('para'), arq = el('arq')
  let contatoDaConta = '', vezApoio = 0, vezNumero = 0, tNumero

  const carregar = async () => {
    const minha = ++vezApoio, { data, error } = await chmRpc('chamado_apoio', { p_pessoa: (para && para.value) || null })
    if (minha !== vezApoio || !j.el.isConnected) return
    const l = error ? [] : data.equipamentos, meus = l.filter(e => e.meu), setor = l.filter(e => !e.meu), fixo = pre.equipamento && !l.some(e => e.id === pre.equipamento.id) ? [pre.equipamento] : []
    const op = e => `<label class="imt-check chm-equip"><input type="checkbox" value="${esc(e.id)}"${pre.equipamento && pre.equipamento.id === e.id ? ' checked' : ''}><span>${esc(chmEquipNome(e))}<span class="imt-meta">${esc(chmMaiuscula(chmEquipNum(e)))}</span></span></label>`
    el('lista').innerHTML = error ? `<p class="imt-nota">A lista não carregou. Digite o número da plaqueta, se tiver.</p>` : `${[...fixo, ...meus].map(op).join('')}${setor.length ? `<details class="chm-mais"${meus.length || fixo.length ? '' : ' open'}><summary>${bico('chevron-right')}${meus.length ? 'Outros do setor' : 'Do seu setor'} (${setor.length})</summary>${setor.map(op).join('')}</details>` : ''}${l.length || fixo.length ? '' : '<p class="imt-nota">Nenhum equipamento cadastrado com você ou com o seu setor.</p>'}`
    if (data && data.pessoas && para && para.options.length === 1) para.insertAdjacentHTML('beforeend', data.pessoas.filter(p => p.id !== CHM.eu).map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join(''))
    // o telefone da conta vem escrito; trocar de pessoa troca o telefone, a menos que já tenham digitado outro
    if (data && el('contato').value === contatoDaConta) el('contato').value = contatoDaConta = data.contato || ''
  }
  const previa = () => {
    const i = marcado('impede'), a = marcado('afeta'), novo = (cats.find(c => c.codigo === marcado('cat')) || {}).pede_aprovacao, p = el('prev')
    p.hidden = !(i && a)
    if (!p.hidden) { const k = chmPrioridadeDe(+i, +a); p.textContent = `Prioridade ${CHM_PRIORIDADE[k].rotulo.toLowerCase()}: a TI deve ${chmRegra(k)}, no expediente dela.${novo ? ' O prazo começa quando a chefia do setor aprovar.' : ''}` }
  }
  j.el.addEventListener('change', ev => {
    if (ev.target === arq) chmArquivosNomes(arq)
    else if (ev.target === para) carregar()
    else if (/^chm-a-(cat|impede|afeta)$/.test(ev.target.name)) {
      el('equip').hidden = marcado('cat') === 'acesso'
      previa()
    }
  })
  const procurar = () => {
    clearTimeout(tNumero); el('achado').textContent = ''
    const minha = ++vezNumero, numero = el('plaq').value.trim()
    if (numero.length < 2) return
    tNumero = setTimeout(async () => {
      const { data, error } = await chmRpc('chamado_equipamento_achar', { p_numero: numero })
      if (minha === vezNumero) el('achado').textContent = error ? '' : data ? `É: ${chmEquipNome(data)}.` : 'Este número ainda não está no cadastro. Pode enviar assim: a TI cadastra.'
    }, 400)
  }
  el('plaq').addEventListener('input', procurar)
  chmQrLigar(j.el, '#chm-a-ler', el('plaq'), () => {})
  if (pre.numero) { el('plaq').value = pre.numero; procurar() }
  carregar()

  j.ok.addEventListener('click', async () => {
    const falta = !marcado('cat') ? ['cat', 'Escolha sobre o que é o chamado.'] : el('titulo').value.trim().length < 3 ? ['titulo', 'Diga o que está acontecendo.'] : !marcado('impede') ? ['impede', 'Responda se isso impede você de trabalhar.'] : !marcado('afeta') ? ['afeta', 'Responda quem é afetado.'] : null
    if (falta) { toast(falta[1], 'warning'); const c = falta[0] === 'titulo' ? el('titulo') : j.el.querySelector(`[name="chm-a-${falta[0]}"]`); c.focus(); (c.closest('[role=radiogroup]') || c).scrollIntoView({ block: 'center' }); return }
    const semEquip = marcado('cat') === 'acesso'
    const p = { id, categoria: marcado('cat'), titulo: el('titulo').value, descricao: el('desc').value, impede: +marcado('impede'), afeta: +marcado('afeta'), local: el('local').value, contato: el('contato').value,
      plaqueta: semEquip ? '' : el('plaq').value, equipamentos: semEquip ? [] : [...el('lista').querySelectorAll('input:checked')].map(c => c.value), ...(para && para.value ? { para: para.value } : {}) }
    const novo = cats.find(c => c.codigo === p.categoria).pede_aprovacao
    if (await chmGravarCom(j.ok, id, arq, () => chmRpc('chamado_abrir', { p }), novo ? 'Pedido enviado. A chefia do setor decide primeiro.' : 'Chamado aberto. Acompanhe por aqui e pelo sino.', true)) {
      j.fechar()
      await CHM.abas.ir('chamados')
      CHM.tela.filtrar({})
      chmReler(id)
    }
  })
}
