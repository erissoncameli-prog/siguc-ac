// Validação de Campo — os animais do registro: ver, corrigir e confirmar a espécie. Prefixo vcb.
// Quem confirma a espécie: biólogo, gestor e super_admin. O técnico só corrige os dados.

const VCB = {
  classe: { mamifero: 'Mamífero', ave: 'Ave', reptil: 'Réptil', anfibio: 'Anfíbio', peixe: 'Peixe', invertebrado: 'Invertebrado', nao_sei: 'Não sei' },
  condicao: { integro: 'Íntegro', ferido: 'Ferido', debilitado: 'Debilitado', queimado: 'Queimado', obito: 'Óbito' },
  tipo_evento: { resgate: 'Resgate', avistamento: 'Avistamento', atropelamento: 'Atropelamento', apreensao: 'Apreensão', encontrado_morto: 'Encontrado morto' },
  causa_aparente: { incendio: 'Incêndio', atropelamento: 'Atropelamento', fio_eletrico: 'Fio elétrico', caca: 'Caça', outro: 'Outra', indeterminada: 'Indeterminada' },
  destinacao: { solto_no_local: 'Solto no local', encaminhado_cetas: 'Levado ao CETAS', obito: 'Óbito', em_tratamento: 'Em tratamento', outro: 'Outro' },
  faixa_etaria: { indeterminada: 'Indeterminada', filhote: 'Filhote', jovem: 'Jovem', adulto: 'Adulto' },
  sexo: { indeterminado: 'Indeterminado', macho: 'Macho', femea: 'Fêmea' },
}
const vcbCientifico = f => (f.especie && f.especie.nome_cientifico) || f.nome_cientifico || ''
const vcbNome = f => f.nome_popular || vcbCientifico(f) || 'Animal não identificado'
const vcbAmeacada = f => !!(f.ameacada || (f.especie && f.especie.ameacada))
const vcbConfirma = () => ['biologo', 'gestor', 'super_admin'].includes(VCA.perfil)

const vcbBuscar = id => db.from('registro_fauna').select('id,classe,quantidade,condicao,tipo_evento,causa_aparente,destinacao,faixa_etaria,sexo,nome_popular,nome_cientifico,identificacao_confirmada,ameacada,especie_id,observacoes,fotos_urls,especie:especie_id(nome_cientifico,ameacada)').eq('registro_campo_id', id)

function vcbHTML(fauna) {
  return fauna.map(f => `<div class="vcb"><div class="vcb-topo"><b>${esc(vcbNome(f))}${f.quantidade > 1 ? ` × ${f.quantidade}` : ''}</b><span class="imt-${f.identificacao_confirmada ? 'feito">Espécie confirmada' : 'alerta">Espécie a confirmar'}</span></div>
    <p class="imt-meta">${[f.nome_popular && vcbCientifico(f) ? `<i>${esc(vcbCientifico(f))}</i>` : '', ...[VCB.classe[f.classe], VCB.tipo_evento[f.tipo_evento], VCB.condicao[f.condicao], VCB.destinacao[f.destinacao], f.faixa_etaria !== 'indeterminada' && VCB.faixa_etaria[f.faixa_etaria], f.sexo !== 'indeterminado' && VCB.sexo[f.sexo]].filter(Boolean).map(esc)].filter(Boolean).join(' · ')}</p>
    ${vcbAmeacada(f) ? '<p class="imt-erro imt-nota-1">Ameaçada de extinção</p>' : ''}${f.observacoes ? `<p class="imt-desc">${esc(f.observacoes)}</p>` : ''}
    ${imtFotos((f.fotos_urls || []).map((u, i) => [`${vcbNome(f)}, foto ${i + 1}`, u]))}
    <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-imt-acao="animal" data-id="${esc(f.id)}">${!f.identificacao_confirmada && vcbConfirma() ? 'Conferir a espécie' : 'Corrigir os dados'}</button></div></div>`).join('')
}

function vcbAbrir(r, id) {
  const f = r.fauna.find(x => x.id === id)
  if (!f) return
  const falta = !f.identificacao_confirmada && vcbConfirma()
  const lista = (campo, rotulo, vazio) => `<div>${imtRot('vcb-' + campo, rotulo, vazio)}<select class="form-control" id="vcb-${campo}">${vazio ? '<option value="">Não informado</option>' : ''}${Object.entries(VCB[campo]).map(([k, t]) => `<option value="${k}"${f[campo] === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`
  const j = VCA.tela.formulario(falta ? 'Conferir a espécie' : 'Corrigir os dados do animal', `${imtRot('vcb-cientifico', 'Nome científico', true)}<div class="vcb-busca"><input class="form-control" id="vcb-cientifico" autocomplete="off" placeholder="Digite para buscar no catálogo" value="${esc(vcbCientifico(f))}"><div id="vcb-achados"></div></div>
    ${imtRot('vcb-popular', 'Nome popular', true)}<input class="form-control" id="vcb-popular" value="${esc(f.nome_popular || '')}">
    <div class="vcb-2col">${lista('classe', 'Classe')}<div>${imtRot('vcb-quantidade', 'Quantidade')}<input class="form-control" type="number" min="1" id="vcb-quantidade" value="${f.quantidade || 1}"></div>
      ${lista('tipo_evento', 'O que houve')}${lista('condicao', 'Condição')}${lista('causa_aparente', 'Causa aparente', true)}${lista('destinacao', 'Destino', true)}${lista('faixa_etaria', 'Idade')}${lista('sexo', 'Sexo')}</div>
    <label class="imt-check imt-mt"><input type="checkbox" id="vcb-ameacada"${vcbAmeacada(f) ? ' checked' : ''}> Ameaçada de extinção</label>
    ${imtRot('vcb-observacoes', 'Observação', true)}<textarea class="form-control" id="vcb-observacoes" rows="2">${esc(f.observacoes || '')}</textarea>
    ${falta ? '<label class="imt-check imt-mt"><input type="checkbox" id="vcb-confirma" checked> <b>Confirmo que a espécie é esta</b></label>' : ''}`, 'Salvar')
  const $ = s => j.el.querySelector('#vcb-' + s), v = s => $(s).value.trim() || null
  let especie = f.especie_id || null, pedido = 0

  $('cientifico').addEventListener('input', async () => {
    especie = null   // texto mudou: só volta a ter vínculo escolhendo no catálogo
    const q = $('cientifico').value.replace(/[,()"%]/g, ' ').trim(), meu = ++pedido
    await new Promise(ok => setTimeout(ok, 280))
    if (meu !== pedido) return
    const { data } = q.length < 2 ? {} : await db.from('especies_fauna').select('id,nome_cientifico,nomes_populares,classe,ameacada').ilike('nome_cientifico', `%${q}%`).eq('ativo', true).order('nome_cientifico').limit(8)
    if (meu !== pedido || !j.el.isConnected) return
    $('achados').innerHTML = (data || []).map((e, i) => `<button type="button" data-i="${i}"><i>${esc(e.nome_cientifico)}</i>${(e.nomes_populares || [])[0] ? ` <span class="imt-meta">${esc(e.nomes_populares[0])}</span>` : ''}</button>`).join('')
    $('achados').onclick = ev => {
      const b = ev.target.closest('[data-i]'), e = b && data[+b.dataset.i]
      if (!e) return
      especie = e.id
      $('cientifico').value = e.nome_cientifico
      if (!v('popular') && (e.nomes_populares || [])[0]) $('popular').value = e.nomes_populares[0]
      if (e.classe) $('classe').value = e.classe
      if (e.ameacada) $('ameacada').checked = true
      $('achados').innerHTML = ''
      $('cientifico').focus()
    }
  })
  j.ok.addEventListener('click', async () => {
    const n = parseInt($('quantidade').value, 10)
    if (!(n >= 1)) { toast('A quantidade é de pelo menos 1.', 'warning'); return }
    const confirma = falta && $('confirma').checked
    const dados = { classe: v('classe'), quantidade: n, nome_popular: v('popular'), nome_cientifico: v('cientifico'), especie_id: especie, condicao: v('condicao'), tipo_evento: v('tipo_evento'), causa_aparente: v('causa_aparente'), destinacao: v('destinacao'),
      faixa_etaria: v('faixa_etaria'), sexo: v('sexo'), ameacada: $('ameacada').checked, observacoes: v('observacoes'), ...(confirma ? { identificacao_confirmada: true, identificado_por: appState.usuario.id } : {}) }
    if (await imtGravar(j.ok, () => imtMudar('registro_fauna', f.id, dados), confirma ? 'Espécie confirmada.' : 'Dados do animal salvos.')) { j.fechar(); vcaCarregar(r.id) }
  })
}
