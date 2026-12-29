// Minhas pesquisas (pages/portal-pesquisador.html): primeiro o que a pessoa tem de fazer, depois a lista.
// De quem é a vez vem de psqVezPesquisador (js/pesquisa-regras.js), a mesma regra do acompanhamento.
const FECHADA = ['encerrada', 'arquivada']
const BOTAO = { complemento: 'Responder', manifestar: 'Escrever a manifestação', termo: 'Enviar o termo', relatorios: 'Entregar', riscos: 'Enviar o termo de riscos', ver: 'Ver a pesquisa' }
let _pesquisas = []

// O que pede ação numa pesquisa. d = pesq_detalhe; c = pesq_campo. Sem eles (falha), vale o que está na própria linha.
function pendencias(p, d, c) {
  if (FECHADA.includes(p.etapa)) return []
  const l = [], v = psqVezPesquisador(d || { pesquisa: p }), n = psqDias(p.aap_validade)
  if (p.suspensa_em) l.push({ mal: 1, titulo: 'Autorização suspensa: não vá a campo', texto: p.suspensa_motivo, acao: 'ver' })
  else if (p.etapa === 'em_campo' && n !== null && n < 0) l.push({ mal: 1, titulo: 'Autorização vencida: não vá a campo', texto: `Venceu em ${psqData(p.aap_validade)}.`, acao: 'ver' })
  if (v && v.acao !== 'campo') l.push({ mal: p.inadimplente, titulo: v.titulo, texto: v.texto, prazo: v.prazo, acao: v.acao })
  else if (p.inadimplente) l.push({ mal: 1, titulo: 'Relatório vencido', texto: p.inadimplencia_motivo, acao: 'relatorios' })
  const ida = p.etapa === 'em_campo' && (c?.idas || []).find(i => i.situacao === 'falta_termo')
  if (ida) l.push({ titulo: 'Falta o Termo de Assunção de Riscos', texto: ida.resposta, acao: 'riscos' })
  if (p.etapa === 'em_campo' && !p.suspensa_em && n !== null && n >= 0 && n <= 30) l.push({ titulo: 'A autorização está perto do fim', texto: 'Quando terminar o campo, informe a data na página da pesquisa.', prazo: p.aap_validade, acao: 'ver' })
  return l.map(x => ({ ...x, p }))
}
const _link = p => 'pesquisa-status.html?token=' + encodeURIComponent(p.token_publico || '')

function pendenciaHTML(x) {
  const pz = psqPrazo(x.prazo)
  return `<article class="pt-cartao">${pz ? `<p class="pt-prazo ${x.mal ? 'vencido' : pz.cls === 'ok' ? '' : pz.cls}">Até ${psqData(x.prazo)}, ${pz.txt}</p>` : x.mal ? '<p class="pt-prazo vencido">Precisa de atenção</p>' : ''}
    <h2>${esc(x.titulo)}</h2><p class="pt-sub">${esc(x.p.titulo)}${x.p.uc_nome ? ' · ' + esc(x.p.uc_nome) : ''}</p>${x.texto ? `<p class="pt-txt ac-pre">${esc(x.texto)}</p>` : ''}
    <div class="pt-acoes"><a class="btn btn-primary" href="${_link(x.p)}">${BOTAO[x.acao] || BOTAO.ver}</a></div></article>`
}
function situacao(p, vez) {
  if (FECHADA.includes(p.etapa)) return ['', PSQ_RESULTADO[p.resultado] || psqEtapa(p.etapa)]
  if (p.suspensa_em) return ['mal', 'Suspensa']
  if (p.inadimplente) return ['mal', 'Relatório vencido']
  if (p.etapa === 'em_campo') return ['bem', 'Em campo']
  return [vez ? 'vez' : '', vez ? (PSQ_ETAPAS[p.etapa] || {}).portal || psqEtapa(p.etapa) : 'Com a SEMA: ' + psqEtapa(p.etapa).toLowerCase()]
}
function linhaHTML(p, vez) {
  const [cls, txt] = situacao(p, vez), quando = p.etapa === 'em_campo' && p.aap_validade ? 'autorização até ' + psqData(p.aap_validade) : p.data_inicio_prevista ? `${psqData(p.data_inicio_prevista)} a ${psqData(p.data_fim_prevista)}` : ''
  return `<li><div><a class="pt-nome" href="${_link(p)}">${esc(p.titulo)}</a><small>${[p.numero_processo, p.uc_nome, quando].filter(Boolean).map(esc).join(' · ')}</small></div>
    <span class="pt-sit ${cls}">${esc(txt)}</span>${p.aap_numero ? `<button type="button" class="btn btn-secondary" data-aap="${esc(p.id)}">Autorização</button>` : ''}</li>`
}

ptIniciar(async () => {
  const conta = await ptExigirConta(); if (!conta) return
  avisoPrivacidade()
  const { data, error } = await db.from('pesquisas').select(`id, numero_processo, titulo, tipo, etapa, criado_em, data_inicio_prevista, data_fim_prevista, aap_numero, aap_validade, aap_pdf_path, aap_qr_token, token_publico,
    inadimplente, inadimplencia_motivo, complementacao_solicitada, complementacao_motivo, complementacao_prazo, prazo_etapa, resultado, suspensa_em, suspensa_motivo, unidades_conservacao!uc_id ( nome )`).order('criado_em', { ascending: false })
  if (error) throw error
  _pesquisas = (data || []).map(p => ({ ...p, uc_nome: p.unidades_conservacao?.nome || null }))
  const ler = async (f, p) => { try { return (await db.rpc(f, { p_id: p.id })).data } catch (_) { return null } }
  const pend = (await Promise.all(_pesquisas.filter(p => !FECHADA.includes(p.etapa)).map(async p =>
    pendencias(p, ['termos', 'relatorios'].includes(p.etapa) && !p.complementacao_solicitada ? await ler('pesq_detalhe', p) : null, p.etapa === 'em_campo' ? await ler('pesq_campo', p) : null)))).flat()
  pend.sort((a, b) => (b.mal ? 1 : 0) - (a.mal ? 1 : 0) || String(a.prazo || '9').localeCompare(String(b.prazo || '9')))

  const nome = conta.nome_completo.trim().split(/\s+/)[0]
  $('bv-titulo').textContent = !_pesquisas.length ? `Olá, ${nome}` : pend.length ? (pend.length === 1 ? 'Falta 1 coisa sua' : `Faltam ${pend.length} coisas suas`) : 'Nada pendente com você'
  const sub = !_pesquisas.length ? 'Você ainda não pediu nenhuma pesquisa. Comece com 60 dias de antecedência da ida a campo.' : !pend.length && _pesquisas.some(p => !FECHADA.includes(p.etapa)) ? 'Quando for a sua vez, aparece aqui.' : ''
  $('bv-sub').textContent = sub; $('bv-sub').hidden = !sub
  if (_pesquisas.some(p => p.inadimplente && !FECHADA.includes(p.etapa))) $('btn-nova').hidden = true   // o banco recusa pedido novo com relatório vencido
  $('pendencias').innerHTML = pend.map(pendenciaHTML).join('')
  $('suas-pesquisas').hidden = !_pesquisas.length; $('so-equipe').hidden = !!_pesquisas.length
  $('lista-pesquisas').innerHTML = _pesquisas.map(p => linhaHTML(p, pend.some(x => x.p.id === p.id))).join('')
  $('loading').hidden = true; $('conteudo').hidden = false
  portalGuiasIniciar()
})

// Autorização: o PDF guardado; sem ele, a página de conferência do QR
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-aap]'); if (!b) return
  const p = _pesquisas.find(x => x.id === b.dataset.aap), w = window.open('', '_blank')   // aberta antes da espera, senão o navegador bloqueia
  let url = p.aap_qr_token ? 'validar-aap.html?token=' + encodeURIComponent(p.aap_qr_token) : _link(p)
  if (p.aap_pdf_path) { const { data } = await db.storage.from(PSQ_BUCKET).createSignedUrl(p.aap_pdf_path, 300); if (data?.signedUrl) url = data.signedUrl }
  if (w) w.location = url; else location.href = url
})

// Aviso de privacidade do portal (LGPD, migration 223): pede ciência uma vez por versão. Se não der para conferir, o portal abre.
async function avisoPrivacidade() {
  try {
    const { data, error } = await db.rpc('lgpd_aviso_pesquisa'), doc = Array.isArray(data) ? data[0] : data
    if (error || !doc || doc.ja_ciente) return
    const ov = ptJanela('<h2>Antes de continuar</h2><p class="pt-dica">Leia o aviso. Você confirma uma vez só, até haver versão nova.</p>', lgpdMarkdown(doc.conteudo_md),
      '<label class="pt-marca-op pt-solta"><input type="checkbox" id="lgpd-chk"><span>Li e estou ciente deste aviso.</span></label><p class="pt-err" id="lgpd-erro" role="alert" hidden></p><button type="button" class="btn btn-primary pt-largo" style="margin-top:12px" id="lgpd-ok" disabled>Continuar</button>')
    ov.querySelector('#lgpd-chk').addEventListener('change', ev => { ov.querySelector('#lgpd-ok').disabled = !ev.target.checked })
    ov.querySelector('#lgpd-ok').addEventListener('click', async ev => {
      const volta = ptEspera(ev.target, 'Registrando…'), r = await db.rpc('lgpd_registrar_aceite', { p_versao_id: doc.versao_id, p_user_agent: navigator.userAgent })
      if (!r.error) return ov.fechar()
      volta(); ptCaixa('lgpd-erro', 'Não foi possível registrar. Tente de novo.')
    })
  } catch (e) { console.warn('[portal] aviso de privacidade:', e?.message || e) }
}
