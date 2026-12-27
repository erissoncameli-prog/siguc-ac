// Demandas ao IMAC — tela no Painel do Gestor (migration 388). Regras em js/imac-demandas.js.
// Colunas, filtros, gaveta e formulário dentro do detalhe são da peça comum (js/lista-detalhe.js);
// aqui fica só o que é das demandas: a linha, o detalhe e as ações.

const IMD = { lista: [], ucs: [], usuarios: [], pode: false, eu: null, veTudo: false, chefia: false, acompanha: false, acompAte: null, tela: null }

function _imdMsg(e) {
  const m = String((e && (e.message || e.error_description)) || e || 'erro')
  return m.replace(/^imac:\s*/, '')
}

async function imdMontar(el, acoes) {
  IMD.eu = appState.usuario && appState.usuario.id
  IMD.tela = imtCriar({
    id: 'imt', ficha: 'imd-ficha', el, acoes, chave: 'siguc_imac_tela', eu: () => IMD.eu, def: imdDef(), lista: () => IMD.lista,
    agrupar: { passo: 'O que fazer', uc: 'UC', assunto: 'Assunto' },
    textos: {
      lista: 'Lista de demandas', buscar: 'Buscar protocolo, CAR, ofício…', buscarRotulo: 'Buscar demanda', detalhe: 'Detalhe da demanda',
      semFiltro: 'Nenhuma demanda com esses filtros.', vazia: () => `Nenhuma demanda registrada ainda.${IMD.pode ? ' Comece em <strong>Nova demanda</strong>.' : ''}`,
      escolha: 'Escolha uma demanda na lista.', detalheVazio: 'O detalhe aparece aqui quando houver demanda.', naoAchou: 'Demanda não encontrada.',
      antigas: (n, aberto) => aberto ? 'Esconder as concluídas antigas' : `Ver as concluídas há mais de 30 dias (${n})`,
    },
    topoAcoes: estreita => !IMD.pode ? '' : estreita
      ? `<button type="button" class="imt-cab-b" data-imd="nova" aria-label="Nova demanda">${bico('plus')}</button>`
      : `<button type="button" class="btn btn-primary" data-imd="nova">${bico('plus')} Nova demanda</button>`,
    pe: () => `<section class="imt-fac imt-pe-texto imd-escopo"><p>${esc(imdEscopoTexto())}</p>
      ${IMD.chefia ? `<button type="button" class="btn btn-sm btn-secondary" data-imd="acompanhantes" data-k="acomp">${bico('users')} Quem acompanha</button>` : ''}</section>`,
    linha: d => {
      const s = imdSituacaoCurta(d)
      return { nome: d.protocolo, titulo: d.titulo, sit: s.texto, nivel: s.nivel,
        meta: `${esc(d.uc_nome || 'Sem UC')} · ${esc((IMD_ASSUNTOS[d.assunto] || IMD_ASSUNTOS.outro).rotulo)} · <span class="imt-prot">${esc(d.protocolo)}</span>`,
        extra: [d.reiteracoes ? `${d.reiteracoes}ª cobrança` : '', imdSemSei(d) ? '<span class="imt-alerta">Sem registro no SEI</span>' : (d.sei_processo && !d.reiteracoes ? 'Registrada no SEI' : '')].filter(Boolean).join(' · ') }
    },
    buscar: id => db.rpc('imac_demanda_detalhe', { p_id: id }), msg: _imdMsg,
    cabeca: d => d.protocolo, topo: imdTopoHTML, corpo: imdCorpoHTML,
    passo: d => { const p = imdProximoPasso(d); return p && { texto: p.texto, acao: IMD.pode && p.acao, rotulo: p.rotulo } },
    acao: (a, d) => a === 'editar' ? imdAbrirForm(d) : a === 'sei' ? imdAbrirSei(d) : imdAbrirAcao(d, a),
    clique: ev => {
      const t = ev.target.closest('[data-imd],[data-imd-doc]')
      if (!t) return
      if (t.dataset.imdDoc !== undefined) imdAbrirDocumento(t.dataset.imdBucket, t.dataset.imdDoc, t)
      else if (t.dataset.imd === 'nova') imdAbrirForm(null)
      else if (t.dataset.imd === 'acompanhantes') imdAbrirAcompanhantes()
    },
    aoAbrir: id => _imdEndereco('&demanda=' + encodeURIComponent(id)), aoFechar: () => _imdEndereco(''),
  })
  const [pode, visao, ucs, us] = await Promise.all([
    db.rpc('pode_editar', { p_modulo_chave: 'monitoramento' }).then(r => !!r.data, () => false),
    db.rpc('imac_minha_visao').then(r => r.data || {}, () => ({})),
    db.from('unidades_conservacao').select('id,nome,gestor_id').order('nome').then(r => r.data || [], () => []),
    db.from('usuarios').select('id,nome_completo').eq('ativo', true).order('nome_completo').then(r => r.data || [], () => []),
  ])
  // chefia = secretário, diretor, chefe do DEUC ou super_admin; acompanha = técnico do DEUC liberado pela chefia (migration 390)
  IMD.chefia = !!visao.chefia; IMD.acompanha = !!visao.acompanha; IMD.acompAte = visao.valido_ate || null
  const veTudo = IMD.chefia || IMD.acompanha
  IMD.pode = pode; IMD.veTudo = veTudo; IMD.usuarios = us
  // Quem não é chefia (secretário, diretor, chefe do DEUC) só registra demanda nas UCs que gere (migration 389).
  IMD.ucsMinhas = ucs.filter(u => u.gestor_id && u.gestor_id === IMD.eu)
  IMD.ucs = veTudo ? ucs : IMD.ucsMinhas
  await imdRecarregar()
}
function _imdEndereco(fim) { try { history.replaceState(null, '', location.pathname + '?visao=imac' + fim) } catch (_) { /* sem histórico */ } }

async function imdRecarregar() {
  const { data, error } = await db.from('vw_imac_demandas').select('*').order('criado_em', { ascending: false }).limit(1000)
  if (error) { IMD.tela.erro(`Não foi possível carregar as demandas: ${esc(error.message)}`); return }
  IMD.lista = data || []
  IMD.tela.desenhar()
}

// Diz de quem é a visão: a regra está no banco (imac_ve_tudo / imac_acesso), aqui só a frase.
function imdEscopoTexto() {
  if (IMD.chefia) return 'Você vê as demandas de todas as UCs (secretário, diretor e chefe do DEUC veem tudo).'
  if (IMD.acompanha) return 'Você acompanha as demandas de todas as UCs, liberado pela chefia'
    + (IMD.acompAte ? ` até ${imdDataBR(IMD.acompAte)}` : '') + '.'
  const n = (IMD.ucsMinhas || []).map(u => u.nome)
  if (!n.length) return 'Você vê só as demandas que criou ou de que é responsável.'
  return `Você vê as demandas ${n.length === 1 ? 'da UC que gere' : 'das UCs que gere'} (${n.join(', ')}), além das que criou ou de que é responsável.`
}

// ── Detalhe ─────────────────────────────────────────────────────────
function imdTopoHTML(d) {
  const s = imdSituacaoCurta(d), prazo = imdPrazo(d) ? ` · prazo ${imdDataBR(d.prazo_em)}` : ''
  return `<header class="imt-det-topo">
      <h4 class="imt-det-tit">${esc(d.titulo)}</h4>
      <p class="imt-meta">${esc(d.uc_nome || 'Sem UC')} · ${esc((IMD_ASSUNTOS[d.assunto] || IMD_ASSUNTOS.outro).rotulo)}</p>
      <p class="imt-det-sit imt-${s.nivel}">${esc(s.texto)}${esc(prazo)}</p>
    </header>`
}

function imdCorpoHTML(d) {
  const outras = IMD.pode ? imdOutrasAcoes(d) : []
  const linha = (rot, val) => val ? `<div class="imt-dl-l"><dt>${esc(rot)}</dt><dd>${val}</dd></div>` : ''
  const doc = (bucket, path, rot) => path ? `<button type="button" class="btn btn-xs btn-secondary" data-imd-doc="${esc(path)}" data-imd-bucket="${esc(bucket || 'imac-documentos')}">${bico('file-text')} ${esc(rot)}</button>` : ''
  const vinc = (d.vinculos_detalhe || []).map(v => {
    const sic = v.tipo === 'car' ? imdSicarFrase(v) : null
    return `<li class="imd-vinc"><span class="imd-vinc-tipo">${esc({ car: 'CAR', alerta: 'Alerta', ocorrencia: 'Ocorrência', embargo: 'Embargo', projeto: 'Projeto' }[v.tipo] || v.tipo)}</span>
      <span class="imd-vinc-rot ${v.tipo === 'car' ? 'imt-cod' : ''}">${esc(v.rotulo || v.ref)}</span>
      ${sic ? `<span class="imd-sicar ${sic.nivel}">${esc(sic.texto)}</span>` : ''}</li>`
  }).join('')
  const evs = (d.eventos || []).slice().reverse().map(e => `<li class="imt-ev imt-ev-${esc(e.tipo)}">
      <div class="imt-ev-quando">${esc(new Date(e.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))} · ${esc(e.por_nome || 'Sistema')}</div>
      <div class="imt-ev-txt">${esc(e.descricao)}</div>
      ${e.documento_path ? doc(e.documento_bucket, e.documento_path, 'Abrir anexo') : ''}</li>`).join('')
  return `<section class="imt-sec"><h4>Dados</h4><dl class="imt-dl">
        ${linha('Documento', esc((IMD_TIPOS[d.tipo_documento] || {}).rotulo || d.tipo_documento))}
        ${linha('Responsável', esc(d.responsavel_nome || '—'))}
        ${linha('Enviada em', d.enviado_em ? esc(imdDataBR(d.enviado_em)) : '')}
        ${linha('Ofício', esc(d.numero_oficio || ''))}
        ${linha('Processo no IMAC', esc(d.numero_processo || ''))}
        ${linha('Prazo', d.prazo_em ? esc(imdDataBR(d.prazo_em)) + ` (${d.prazo_dias} dias)` : '')}
        ${linha('Cobranças', d.reiteracoes ? String(d.reiteracoes) : '')}
        ${linha('Resposta', d.resposta_resultado ? esc(IMD_RESULTADOS[d.resposta_resultado] + ' em ' + imdDataBR(d.resposta_em) + (d.resposta_numero ? ' · ' + d.resposta_numero : '')) : '')}
        ${linha('Resumo da resposta', esc(d.resposta_resumo || ''))}
        ${linha('Conclusão', esc(d.conclusao || ''))}
        ${linha('Arquivada por', esc(d.arquivado_motivo || ''))}
        ${linha('Dossiê do CAR na UC', esc(d.dossie_protocolo || ''))}
      </dl>
      ${d.descricao ? `<p class="imt-desc">${esc(d.descricao)}</p>` : ''}
      <div class="imt-docs">${doc(d.documento_bucket, d.documento_path, d.dossie_protocolo ? 'PDF do dossiê' : 'Documento enviado')}${doc('imac-documentos', d.resposta_path, 'Resposta do IMAC')}</div>
      </section>
      ${imdSeiSecaoHTML(d)}
      <section class="imt-sec"><h4>O que esta demanda trata</h4>${vinc ? `<ul class="imd-vincs">${vinc}</ul>` : '<p class="imt-nota">Nada ligado.</p>'}
        ${(d.vinculos_detalhe || []).some(v => v.tipo === 'car') ? '<p class="imt-nota">A situação no SICAR vem da foto diária das UCs estaduais; CAR fora delas é conferido pelo código no mesmo horário. O cancelamento visto no SICAR fica registrado aqui mesmo que o IMAC não responda.</p>' : ''}
      </section>
      ${outras.length ? `<section class="imt-sec"><h4>Outras ações</h4><div class="imd-outras">${outras.map(x => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${x}">${esc(IMD_ACAO_ROTULO[x] || x)}</button>`).join('')}</div></section>` : ''}
      <section class="imt-sec"><h4>Linha do tempo</h4><ol class="imt-evs">${evs}</ol></section>`
}

async function imdAbrirDocumento(bucket, path, btn) {
  const restaurar = btnEspera(btn)
  try {
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 300)
    if (error) throw error
    window.open(data.signedUrl, '_blank', 'noopener')
  } catch (e) { toast('Não foi possível abrir o arquivo: ' + _imdMsg(e), 'error') } finally { restaurar() }
}

async function _imdEnviarArquivo(demandaId, input) {
  const file = input && input.files && input.files[0]
  if (!file) return {}
  if (file.size > 25 * 1024 * 1024) throw new Error('arquivo maior que 25 MB')
  const buf = await file.arrayBuffer()
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('')
  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf'
  const path = `${demandaId}/${crypto.randomUUID()}.${ext}`
  const { error } = await db.storage.from('imac-documentos').upload(path, file, { contentType: file.type || 'application/pdf', upsert: false })
  if (error) throw error
  return { documento_path: path, documento_sha256: hash }
}

// ── Ações ───────────────────────────────────────────────────────────
function imdAbrirAcao(d, acao) {
  if (!d) return
  const hoje = imdHoje()
  const campo = {
    numero: (rot, obrig) => `<label class="imt-rot" for="imd-a-num">${esc(rot)}${obrig ? '' : ' <span class="imt-opc">(opcional)</span>'}</label><input class="form-control" id="imd-a-num" maxlength="120" placeholder="Ex.: Ofício nº 123/2026/SEMA">`,
    data: rot => `<label class="imt-rot" for="imd-a-data">${esc(rot)}</label><input class="form-control" type="date" id="imd-a-data" value="${hoje}" max="${hoje}">`,
    prazo: () => `<label class="imt-rot" for="imd-a-prazo">Prazo para o IMAC responder (dias)</label><input class="form-control" type="number" id="imd-a-prazo" min="1" max="365" value="${d.prazo_dias || 30}">`,
    texto: (rot, obrig) => `<label class="imt-rot" for="imd-a-txt">${esc(rot)}${obrig ? '' : ' <span class="imt-opc">(opcional)</span>'}</label><textarea class="form-control" id="imd-a-txt" rows="4" maxlength="3000"></textarea>`,
    arquivo: rot => `<label class="imt-rot" for="imd-a-arq">${esc(rot)} <span class="imt-opc">(opcional, PDF/imagem/Word até 25 MB)</span></label><input class="form-control" type="file" id="imd-a-arq" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx">`,
  }
  let corpo = '', titulo = IMD_ACAO_ROTULO[acao] || acao, ok = 'Salvar'
  if (acao === 'enviar') {
    corpo = campo.numero('Nº do ofício do envio', true) + campo.data('Data do envio') + campo.prazo() + campo.arquivo('Cópia do documento enviado')
    ok = 'Registrar envio'
  } else if (acao === 'em_analise') {
    corpo = campo.numero('Nº do processo aberto no IMAC', true) + campo.texto('Observação', false)
  } else if (acao === 'reiterar') {
    corpo = `<p class="imt-nota">A cobrança fica na mesma demanda e o prazo recomeça a contar da data abaixo.</p>` + campo.numero('Nº do ofício de cobrança', true) + campo.data('Data da cobrança') + campo.prazo() + campo.arquivo('Cópia da cobrança')
    ok = 'Registrar cobrança'
  } else if (acao === 'responder') {
    corpo = `<label class="imt-rot" for="imd-a-res">Resultado</label><select class="form-control" id="imd-a-res"><option value="">Escolha…</option>${Object.entries(IMD_RESULTADOS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>`
      + campo.data('Data da resposta') + campo.numero('Nº do ofício ou parecer de resposta', false) + campo.texto('Resumo da resposta', true) + campo.arquivo('Resposta do IMAC')
      + `<label class="imt-check imt-mt"><input type="checkbox" id="imd-a-concluir" checked> Concluir a demanda com esta resposta</label>`
    ok = 'Registrar resposta'
  } else if (acao === 'concluir') {
    corpo = campo.texto(d.situacao === 'respondido' ? 'Observação' : 'Por que concluir sem resposta oficial do IMAC?', d.situacao !== 'respondido')
    ok = 'Concluir'
  } else if (acao === 'confirmar_sicar') {
    corpo = `<p>A mudança vista no SICAR atende o que foi pedido? Confirmar marca a demanda como atendida — você ainda pode registrar a resposta oficial depois.</p>` + campo.texto('Observação', false)
    ok = 'Sim, atende'
  } else if (acao === 'descartar_sicar') {
    corpo = `<p>A demanda volta a aguardar o IMAC.</p>` + campo.texto('Por que a mudança no SICAR não atende?', true)
    ok = 'Não atende'
  } else if (acao === 'arquivar') {
    corpo = campo.texto('Motivo do arquivamento', true); ok = 'Arquivar'
  } else if (acao === 'reabrir') {
    corpo = campo.texto('Motivo da reabertura', true); ok = 'Reabrir'
  } else if (acao === 'nota') {
    corpo = campo.texto('Anotação', false) + campo.arquivo('Arquivo'); ok = 'Salvar'
  }
  const j = IMD.tela.formulario(titulo, corpo, ok, acao === 'arquivar')
  j.ok.addEventListener('click', async () => {
    const v = id => { const e = j.el.querySelector('#' + id); return e ? e.value : '' }
    const p = { numero: v('imd-a-num'), data: v('imd-a-data'), prazo_dias: v('imd-a-prazo'), texto: v('imd-a-txt'), resultado: v('imd-a-res') }
    const cc = j.el.querySelector('#imd-a-concluir'); if (cc) p.concluir = cc.checked
    const restaurar = btnEspera(j.ok)
    try {
      Object.assign(p, await _imdEnviarArquivo(d.id, j.el.querySelector('#imd-a-arq')))
      const { error } = await db.rpc('imac_demanda_acao', { p_id: d.id, p_acao: acao, p })
      if (error) throw error
      toast('Demanda atualizada.', 'success')
      j.fechar()
      await imdRecarregar()
      await IMD.tela.abrir(d.id)
    } catch (e) { toast(_imdMsg(e), 'error') } finally { restaurar() }
  })
}

// ── Nova demanda / editar ───────────────────────────────────────────
function imdAbrirForm(d) {
  const novo = !d
  const ass = (d && d.assunto) || IMD.tela.filtro.assunto || 'car'
  const bloqueado = d && d.situacao !== 'rascunho'
  const vincAtuais = (d && (d.vinculos_detalhe || d.vinculos)) || []
  const corpo = `
    <div class="imd-passo"><span class="imd-passo-n">1</span> Assunto</div>
    <div class="imd-chips" role="radiogroup" aria-label="Assunto" id="imd-n-ass">${Object.entries(IMD_ASSUNTOS).map(([k, a]) =>
      `<button type="button" class="mesa-chip${k === ass ? ' on' : ''}" role="radio" aria-checked="${k === ass}" data-v="${k}"${bloqueado ? ' disabled' : ''}>${bico(a.icone)} ${esc(a.rotulo)}</button>`).join('')}</div>
    <div class="imd-passo"><span class="imd-passo-n">2</span> Documento e o que ele trata</div>
    <label class="imt-rot" for="imd-n-tipo">Tipo de documento</label><select class="form-control" id="imd-n-tipo"${bloqueado ? ' disabled' : ''}></select>
    <label class="imt-rot" for="imd-n-tit">Assunto da demanda (aparece na lista)</label><input class="form-control" id="imd-n-tit" maxlength="200" value="${esc((d && d.titulo) || '')}" placeholder="Ex.: Cancelamento de CAR sobreposto à ESEC">
    <div class="imt-2col">
      <div><label class="imt-rot" for="imd-n-uc">UC</label><select class="form-control" id="imd-n-uc"><option value="">Sem UC</option>${(d && d.uc_id && !IMD.ucs.some(u => u.id === d.uc_id) ? [{ id: d.uc_id, nome: d.uc_nome || 'UC atual' }, ...IMD.ucs] : IMD.ucs).map(u => `<option value="${esc(u.id)}"${d && d.uc_id === u.id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>
      <div><label class="imt-rot" for="imd-n-resp">Responsável</label><select class="form-control" id="imd-n-resp">${IMD.usuarios.map(u => `<option value="${esc(u.id)}"${((d && d.responsavel_id) || IMD.eu) === u.id ? ' selected' : ''}>${esc(u.nome_completo)}</option>`).join('')}</select></div>
    </div>
    <div id="imd-n-vinc"></div>
    <label class="imt-rot" for="imd-n-desc">Descrição <span class="imt-opc">(opcional)</span></label><textarea class="form-control" id="imd-n-desc" rows="3" maxlength="3000">${esc((d && d.descricao) || '')}</textarea>
    <div class="imd-passo"><span class="imd-passo-n">3</span> Registro no SEI <span class="imt-opc">(opcional — pode preencher depois)</span></div>
    ${_imdSeiCampos('imd-n', d)}
    ${novo ? `<div class="imd-passo"><span class="imd-passo-n">4</span> Envio</div>
    <label class="imt-check"><input type="checkbox" id="imd-n-jaenv"> Já foi enviado ao IMAC</label>
    <div id="imd-n-env" hidden>
      <div class="imt-2col">
        <div><label class="imt-rot" for="imd-n-num">Nº do ofício</label><input class="form-control" id="imd-n-num" maxlength="120" placeholder="Ex.: Ofício nº 123/2026/SEMA"></div>
        <div><label class="imt-rot" for="imd-n-data">Data do envio</label><input class="form-control" type="date" id="imd-n-data" value="${imdHoje()}" max="${imdHoje()}"></div>
      </div>
    </div>` : ''}
    <label class="imt-rot" for="imd-n-prazo">Prazo para o IMAC responder (dias)</label><input class="form-control imt-curto" type="number" id="imd-n-prazo" min="1" max="365" value="${(d && d.prazo_dias) || 30}">`
  const j = imtJanela(novo ? 'Nova demanda ao IMAC' : 'Editar ' + d.protocolo, corpo, novo ? 'Salvar demanda' : 'Salvar alterações', 680)
  const st = { assunto: ass, sel: new Map(vincAtuais.filter(v => v.tipo !== 'car').map(v => [v.tipo + '|' + v.ref, v])) }
  const carIni = vincAtuais.filter(v => v.tipo === 'car').map(v => v.ref).join('\n')

  const tipos = () => {
    const s = j.el.querySelector('#imd-n-tipo')
    const ops = Object.entries(IMD_TIPOS).filter(([, t]) => t.assuntos.includes(st.assunto))
    const atual = (d && d.tipo_documento) || s.value
    s.innerHTML = ops.map(([k, t]) => `<option value="${k}"${k === atual ? ' selected' : ''}>${esc(t.rotulo)}</option>`).join('')
  }
  const vinculos = async () => {
    const box = j.el.querySelector('#imd-n-vinc')
    const uc = j.el.querySelector('#imd-n-uc').value
    if (st.assunto === 'car') {
      box.innerHTML = `<label class="imt-rot" for="imd-n-car">Números do CAR <span class="imt-opc">(um por linha)</span></label>
        <textarea class="form-control imt-cod" id="imd-n-car" rows="3" placeholder="AC-1200500-…">${esc(box.dataset.car ?? carIni)}</textarea><p class="imt-nota" id="imd-n-car-av"></p>`
      const ta = box.querySelector('#imd-n-car')
      const av = () => { box.dataset.car = ta.value; const r = imdLerCodigosCar(ta.value); box.querySelector('#imd-n-car-av').textContent = (r.validos.length ? `${r.validos.length} CAR reconhecido(s).` : '') + (r.invalidos.length ? ` Não reconhecido: ${r.invalidos.slice(0, 3).join(', ')}${r.invalidos.length > 3 ? '…' : ''}` : '') }
      ta.addEventListener('input', av); av()
      return
    }
    if (st.assunto === 'outro') { box.innerHTML = ''; return }
    const tipo = { alertas: 'alerta', ocorrencias: 'ocorrencia', embargos: 'embargo', projetos: 'projeto' }[st.assunto]
    box.innerHTML = `<div class="imt-rot">Itens ligados</div><div class="imd-pick">${skeletonBlocoHTML(2)}</div>`
    let rows = []
    try {
      if (tipo === 'alerta') {
        let q = db.from('alertas_ambientais').select('id,fonte,tipo,data_referencia,area_ha,uc_nome').order('data_referencia', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: `${String(r.fonte || '').toUpperCase()} · ${String(r.tipo || '').replace(/_/g, ' ')} · ${imdDataBR(r.data_referencia)}${r.area_ha ? ' · ' + formatNum(r.area_ha, 1) + ' ha' : ''}${!uc && r.uc_nome ? ' · ' + r.uc_nome : ''}` }))
      } else if (tipo === 'ocorrencia') {
        let q = db.from('ocorrencias').select('id,titulo,tipo,data_ocorrencia').order('data_ocorrencia', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: `${r.titulo || String(r.tipo).replace(/_/g, ' ')} · ${imdDataBR(r.data_ocorrencia)}` }))
      } else if (tipo === 'projeto') {
        let q = db.from('projetos_analise').select('id,titulo,status').order('criado_em', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: r.titulo }))
      }
    } catch (_) { rows = [] }
    const pick = box.querySelector('.imd-pick')
    const sel = [...st.sel.values()].filter(v => v.tipo === tipo)
    const todos = [...sel.map(v => ({ ref: v.ref, rotulo: v.rotulo })), ...rows.filter(r => !st.sel.has(tipo + '|' + r.ref))]
    pick.innerHTML = (tipo === 'embargo'
      ? `<div class="imt-2col"><input class="form-control" id="imd-n-emb" placeholder="Nº do termo ou do auto de infração"><button type="button" class="btn btn-sm btn-secondary" id="imd-n-emb-b">${bico('search')} Procurar</button></div><div id="imd-n-emb-r"></div>`
      : '') + (todos.length ? todos.map(r => `<label class="imt-check imd-pick-l"><input type="checkbox" data-ref="${esc(r.ref)}" data-rot="${esc(r.rotulo)}"${st.sel.has(tipo + '|' + r.ref) ? ' checked' : ''}> ${esc(r.rotulo)}</label>`).join('')
      : (tipo === 'embargo' ? '' : `<p class="imd-vazio">Nenhum item ${uc ? 'nesta UC' : 'encontrado'}.</p>`))
    pick.addEventListener('change', ev => {
      const c = ev.target.closest('input[data-ref]'); if (!c) return
      const k = tipo + '|' + c.dataset.ref
      if (c.checked) st.sel.set(k, { tipo, ref: c.dataset.ref, rotulo: c.dataset.rot }); else st.sel.delete(k)
    })
    const bEmb = pick.querySelector('#imd-n-emb-b')
    if (bEmb) bEmb.addEventListener('click', async () => {
      const termo = pick.querySelector('#imd-n-emb').value.trim().replace(/[%,()]/g, '')
      if (termo.length < 3) return
      const { data } = await db.from('embargos_ambientais').select('id,fonte,num_termo,num_auto,data_embargo').or(`num_termo.ilike.%${termo}%,num_auto.ilike.%${termo}%`).limit(20)
      pick.querySelector('#imd-n-emb-r').innerHTML = (data || []).map(r => {
        const rot = `${String(r.fonte).toUpperCase()} · ${r.num_termo ? 'Termo ' + r.num_termo : 'Auto ' + (r.num_auto || '—')} · ${imdDataBR(r.data_embargo)}`
        return `<label class="imt-check imd-pick-l"><input type="checkbox" data-ref="${r.id}" data-rot="${esc(rot)}"${st.sel.has('embargo|' + r.id) ? ' checked' : ''}> ${esc(rot)}</label>`
      }).join('') || '<p class="imd-vazio">Nada encontrado.</p>'
    })
  }
  tipos(); vinculos()
  j.el.querySelector('#imd-n-ass').addEventListener('click', ev => {
    const b = ev.target.closest('[data-v]'); if (!b || b.disabled) return
    st.assunto = b.dataset.v
    j.el.querySelectorAll('#imd-n-ass [data-v]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on) })
    tipos(); vinculos()
  })
  j.el.querySelector('#imd-n-uc').addEventListener('change', () => { if (st.assunto !== 'car' && st.assunto !== 'outro') vinculos() })
  const je = j.el.querySelector('#imd-n-jaenv')
  if (je) je.addEventListener('change', () => { j.el.querySelector('#imd-n-env').hidden = !je.checked })

  j.ok.addEventListener('click', async () => {
    const v = id => j.el.querySelector('#' + id)?.value ?? ''
    let vinc = []
    if (st.assunto === 'car') {
      const r = imdLerCodigosCar(v('imd-n-car') || j.el.querySelector('#imd-n-vinc').dataset.car || '')
      if (r.invalidos.length) { toast('Confira os números do CAR: ' + r.invalidos.slice(0, 3).join(', '), 'warning'); return }
      vinc = r.validos.map(ref => ({ tipo: 'car', ref }))
    } else {
      vinc = [...st.sel.values()].map(x => ({ tipo: x.tipo, ref: x.ref }))
    }
    const p = { id: d ? d.id : null, assunto: st.assunto, tipo_documento: v('imd-n-tipo'), titulo: v('imd-n-tit'), uc_id: v('imd-n-uc'),
      responsavel_id: v('imd-n-resp'), descricao: v('imd-n-desc'), prazo_dias: v('imd-n-prazo'), vinculos: vinc }
    if (bloqueado) { p.assunto = d.assunto; p.tipo_documento = d.tipo_documento }
    const enviar = je && je.checked
    if (enviar && v('imd-n-num').trim().length < 3) { toast('Informe o nº do ofício do envio.', 'warning'); return }
    if (!imdSeiProcessoOk(v('imd-n-seiproc'))) { toast('Nº do processo SEI fora do formato (ex.: 0000.000000/2026-00).', 'warning'); return }
    if (!imdSeiDocumentoOk(v('imd-n-seidoc'))) { toast('Nº do documento SEI: só algarismos.', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    try {
      const { data: id, error } = await db.rpc('imac_demanda_salvar', { p })
      if (error) throw error
      const sp = imdSeiNormProcesso(v('imd-n-seiproc')), sd = imdSeiNormDocumento(v('imd-n-seidoc'))
      if (sp !== ((d && d.sei_processo) || '') || sd !== ((d && d.sei_documento) || '')) {
        const r = await db.rpc('imac_demanda_sei', { p_id: id, p_processo: sp, p_documento: sd })
        if (r.error) toast('Demanda salva, mas o registro no SEI não foi gravado: ' + _imdMsg(r.error), 'warning')
      }
      if (enviar) {
        const r = await db.rpc('imac_demanda_acao', { p_id: id, p_acao: 'enviar', p: { numero: v('imd-n-num'), data: v('imd-n-data'), prazo_dias: v('imd-n-prazo') } })
        if (r.error) toast('Demanda salva, mas o envio não foi registrado: ' + _imdMsg(r.error), 'warning')
      }
      toast(novo ? 'Demanda registrada.' : 'Demanda atualizada.', 'success')
      j.fechar()
      await imdRecarregar()
      IMD.tela.abrir(id)
    } catch (e) { toast(_imdMsg(e), 'error') } finally { restaurar() }
  })
}

// ── Quem acompanha todas as demandas (migration 390) ────────────────
// A chefia libera técnicos do DEUC para ver e agir em todas as demandas. A regra (só lotados no DEUC,
// motivo, prazo, revogar) está no banco; aqui só a lista e as janelas.
async function imdAbrirAcompanhantes() {
  const j = imtJanela('Quem acompanha todas as demandas', `<div id="imd-acomp">${skeletonBlocoHTML(5)}</div>`, 'Pronto', 680)
  j.ok.addEventListener('click', j.fechar)
  j.el.querySelector('.modal-footer [data-fechar]').remove()
  const caixa = j.el.querySelector('#imd-acomp')
  const desenhar = async () => {
    const { data, error } = await db.rpc('imac_acompanhantes_lista')
    if (error) { caixa.innerHTML = `<p class="imt-falha">${esc(_imdMsg(error))}</p>`; return }
    const lista = (data || [])
    const linha = p => {
      const a = p.acompanhamento
      let sit
      if (p.chefia) sit = `<span class="imd-acomp-sit">${bico('eye')} Vê tudo pelo cargo</span>`
      else if (!p.no_deuc) sit = `<span class="imd-acomp-sit alerta">Saiu do DEUC — o acesso não vale mais</span>`
      else if (a && a.vencido) sit = `<span class="imd-acomp-sit alerta">Prazo vencido em ${esc(imdDataBR(a.valido_ate))}</span>`
      else if (a) sit = `<span class="imd-acomp-sit ok">${bico('check')} Acompanha tudo${a.valido_ate ? ' até ' + esc(imdDataBR(a.valido_ate)) : ''}</span>`
      else if ((p.ucs || []).length) sit = `<span class="imd-acomp-sit">Vê as demandas ${p.ucs.length === 1 ? 'da UC que gere' : 'das UCs que gere'}</span>`
      else sit = `<span class="imd-acomp-sit">Vê só o que criou ou de que é responsável</span>`
      const det = a ? `<span class="imd-acomp-det">${esc(a.motivo)} — liberado por ${esc(a.concedido_por || '—')} em ${esc(imdDataBR(String(a.concedido_em).slice(0, 10)))}</span>` : ''
      const ucs = (p.ucs || []).length ? `<span class="imd-acomp-det">Gestor(a): ${esc(p.ucs.join(', '))}</span>` : ''
      let acoes = ''
      if (!p.chefia && a) acoes = `<button type="button" class="btn btn-xs btn-secondary" data-ac="editar" data-u="${esc(p.usuario_id)}">Alterar</button>
          <button type="button" class="btn btn-xs btn-danger" data-ac="revogar" data-u="${esc(p.usuario_id)}">Revogar</button>`
      else if (!p.chefia && p.no_deuc) acoes = `<button type="button" class="btn btn-xs btn-primary" data-ac="liberar" data-u="${esc(p.usuario_id)}">Liberar</button>`
      return `<li class="imd-acomp-li"><div class="imd-acomp-info"><strong>${esc(p.nome)}</strong>${sit}${ucs}${det}</div><div class="imd-acomp-acoes">${acoes}</div></li>`
    }
    caixa.innerHTML = `<p class="imt-sub">Quem é liberado aqui vê e age em todas as demandas ao IMAC, como a chefia, mas não libera outras pessoas.
        Só aparecem servidores lotados no DEUC; quem sair do departamento perde o acesso sozinho.</p>
      ${lista.length ? `<ul class="imd-acomp-lista">${lista.map(linha).join('')}</ul>`
        : '<p class="imd-vazio">Nenhum servidor lotado no DEUC. Cadastre a lotação na Estrutura Organizacional.</p>'}`
    caixa.querySelectorAll('[data-ac]').forEach(b => b.addEventListener('click', () => {
      const p = lista.find(x => x.usuario_id === b.dataset.u)
      if (b.dataset.ac === 'revogar') _imdAcompRevogar(p, desenhar)
      else _imdAcompLiberar(p, desenhar)
    }))
  }
  await desenhar()
}

function _imdAcompLiberar(p, depois) {
  const a = p.acompanhamento
  const j = imtJanela(a ? 'Alterar acompanhamento' : 'Liberar acompanhamento', `
    <p class="imt-sub"><strong>${esc(p.nome)}</strong> passará a ver e agir em todas as demandas ao IMAC.</p>
    <label class="imt-rot" for="imd-ac-motivo">Motivo</label>
    <textarea class="form-control" id="imd-ac-motivo" rows="3" placeholder="Ex.: técnico do DEUC que prepara e acompanha os ofícios ao IMAC">${esc(a ? a.motivo : '')}</textarea>
    <label class="imt-rot" for="imd-ac-ate">Até quando <span class="imt-opc">(opcional)</span></label>
    <input class="form-control" type="date" id="imd-ac-ate" min="${imdHoje()}" value="${esc(a && a.valido_ate ? a.valido_ate : '')}">
    <p class="imt-nota">Sem data, vale enquanto a pessoa estiver lotada no DEUC.</p>`, a ? 'Salvar' : 'Liberar', 520)
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#imd-ac-motivo').value.trim()
    const ate = j.el.querySelector('#imd-ac-ate').value || null
    if (motivo.length < 10) { toast('Escreva o motivo (pelo menos 10 letras).', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_acompanhante_salvar', { p_usuario: p.usuario_id, p_motivo: motivo, p_valido_ate: ate })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast(a ? 'Acompanhamento alterado.' : `${p.nome} passou a acompanhar todas as demandas.`, 'success')
    j.fechar(); depois()
  })
}

function _imdAcompRevogar(p, depois) {
  const j = imtJanela('Revogar acompanhamento', `
    <p class="imt-sub"><strong>${esc(p.nome)}</strong> volta a ver só as demandas das UCs que gere e as que criou ou de que é responsável.</p>
    <label class="imt-rot" for="imd-ac-rmotivo">Motivo</label>
    <textarea class="form-control" id="imd-ac-rmotivo" rows="3" placeholder="Ex.: mudou de função dentro do departamento"></textarea>`, 'Revogar', 520)
  j.ok.classList.replace('btn-primary', 'btn-danger')
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#imd-ac-rmotivo').value.trim()
    if (motivo.length < 10) { toast('Escreva o motivo (pelo menos 10 letras).', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_acompanhante_revogar', { p_id: p.acompanhamento.id, p_motivo: motivo })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast('Acompanhamento revogado.', 'success')
    j.fechar(); depois()
  })
}


// ── Registro no SEI (migration 393) ─────────────────────────────────
// Campos do processo e do documento no SEI. A conferência do formato também está no banco (imac_demanda_sei).
function _imdSeiCampos(pref, d) {
  return `<div class="imt-2col">
      <div><label class="imt-rot" for="${pref}-seiproc">Nº do processo no SEI</label>
        <input class="form-control imt-cod" id="${pref}-seiproc" maxlength="40" inputmode="numeric" autocomplete="off" value="${esc((d && d.sei_processo) || '')}" placeholder="0000.000000/2026-00"></div>
      <div><label class="imt-rot" for="${pref}-seidoc">Nº do documento no SEI</label>
        <input class="form-control imt-cod" id="${pref}-seidoc" maxlength="15" inputmode="numeric" autocomplete="off" value="${esc((d && d.sei_documento) || '')}" placeholder="Ex.: 10094128"></div>
    </div>
    <p class="imt-nota">O número do documento é o que aparece ao lado dele na árvore do processo no SEI.</p>`
}

function imdSeiSecaoHTML(d) {
  const tem = d.sei_processo || d.sei_documento
  const copiar = (val, rot) => `<button type="button" class="btn btn-xs btn-secondary" data-imt-copiar="${esc(val)}" aria-label="Copiar ${esc(rot)}">${bico('clipboard')} Copiar</button>`
  const botao = IMD.pode && !['arquivado'].includes(d.situacao)
    ? `<button type="button" class="btn btn-xs btn-secondary" data-imt-acao="sei">${tem ? 'Corrigir' : 'Registrar nº do SEI'}</button>` : ''
  if (!tem) {
    return `<section class="imt-sec"><h4>Registro no SEI</h4>
      <p class="imd-sei-falta">${imdSemSei(d) ? 'Ainda sem o nº do processo no SEI.' : 'Sem registro no SEI.'}</p>${botao}</section>`
  }
  return `<section class="imt-sec"><h4>Registro no SEI</h4><dl class="imt-dl">
      ${d.sei_processo ? `<div class="imt-dl-l"><dt>Processo</dt><dd><span class="imt-cod">${esc(d.sei_processo)}</span> ${copiar(d.sei_processo, 'nº do processo')}</dd></div>` : ''}
      ${d.sei_documento ? `<div class="imt-dl-l"><dt>Documento</dt><dd><span class="imt-cod">${esc(d.sei_documento)}</span> ${copiar(d.sei_documento, 'nº do documento')}</dd></div>` : ''}
      ${d.sei_registrado_em ? `<div class="imt-dl-l"><dt>Registrado em</dt><dd>${esc(new Date(d.sei_registrado_em).toLocaleDateString('pt-BR'))}</dd></div>` : ''}
    </dl>${botao}</section>`
}

function imdAbrirSei(d) {
  if (!d) return
  const j = IMD.tela.formulario('Registro no SEI', `${_imdSeiCampos('imd-s', d)}
    <p class="imt-nota">Para apagar o registro, deixe os dois campos em branco. Cada mudança fica na linha do tempo.</p>`, 'Salvar')
  j.ok.addEventListener('click', async () => {
    const proc = j.el.querySelector('#imd-s-seiproc').value, doc = j.el.querySelector('#imd-s-seidoc').value
    if (!imdSeiProcessoOk(proc)) { toast('Nº do processo SEI fora do formato (ex.: 0000.000000/2026-00).', 'warning'); return }
    if (!imdSeiDocumentoOk(doc)) { toast('Nº do documento SEI: só algarismos.', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_demanda_sei', { p_id: d.id, p_processo: imdSeiNormProcesso(proc), p_documento: imdSeiNormDocumento(doc) })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast('Registro no SEI salvo.', 'success')
    j.fechar()
    await imdRecarregar()
    IMD.tela.abrir(d.id)
  })
}
