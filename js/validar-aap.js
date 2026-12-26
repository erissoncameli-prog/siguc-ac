// Conferência pública da credencial (?c=) e da autorização (?token=), aberta pelo QR (pages/validar-aap.html).
// O que vale é a situação no alto; só mostra o que já está escrito no documento.
async function validar() {
  const params = new URLSearchParams(location.search)
  const _credencial = params.has('c')
  const token  = params.get('c') || params.get('token')

  if (!token) return renderErro('Falta o código', 'Aponte a câmera para o QR da credencial ou da autorização.')

  if (_credencial) {
    const { data } = await db.rpc('buscar_credencial_por_token', { p_token: token })
    return data ? renderCredencial(data) : renderErro('Credencial não encontrada', 'O código lido não é de uma credencial emitida pela SEMA/AC.')
  }

  const { data, error } = await db.rpc('buscar_aap_por_token', { p_token: token })

  if (error || !data) return renderErro('Autorização não encontrada', 'O código lido não é de uma autorização emitida pela SEMA/AC.')

  renderAAP(data)
}

const fmtDataHora = v => v ? psqDataHora(v) : '—'
const item = (r, v, inteiro) => v ? `<div class="info-item${inteiro ? ' inteiro' : ''}"><div class="info-key">${r}</div><div class="info-val">${esc(v)}</div></div>` : ''
const topo = (ok, rotulo, titulo, sub) => `<h1 class="status-badge pt-sit ${ok ? 'bem' : 'mal'}">${rotulo}</h1><p class="pt-quem">${esc(titulo)}</p><p class="pt-sub">${sub}</p>`

// Credencial de uma pessoa (art. 12)
function renderCredencial(d) {
  const ok = d.situacao === 'valida', t = { valida: 'Credencial válida', suspensa: 'Credencial suspensa', cancelada: 'Credencial cancelada' }[d.situacao] || 'Credencial vencida'
  $('conteudo').innerHTML = `<div class="status-card">${topo(ok, t, d.nome, ok ? 'Confira com o documento de identidade.' : 'Não permite atividade de campo.')}
    <div class="info-grid">${item('Pesquisa', d.titulo, 1)}${item('Responsável', d.responsavel)}${item('Instituição', d.instituicao)}${item('Unidade de Conservação', d.uc)}${item('Válida até', psqData(d.validade))}${item('Coleta', d.coleta ? 'Conforme a licença SISBIO ' + (d.sisbio || '') : 'Não autorizada')}${item('Autorização', d.aap_numero)}${item('Credencial', d.numero)}</div></div>`
}
function renderAAP(d) {
  const [rotulo, sub] = {
    valida: ['Autorização válida', `Até ${psqData(d.aap_validade)}.`],
    suspensa: ['Autorização suspensa', 'Não permite atividade de campo até ser reativada.'],
    cancelada: ['Autorização cancelada', 'Não permite atividade de campo.'],
  }[d.status_validade] || ['Autorização vencida', `Venceu em ${psqData(d.aap_validade)}.`]
  $('conteudo').innerHTML = `<div class="status-card">${topo(d.status_validade === 'valida', rotulo, d.titulo, sub)}
      <div class="info-grid">${item('Pesquisador responsável', d.pesquisador_nome)}${item('Instituição', d.pesquisador_instituicao)}${item('Unidade de Conservação', d.uc_nome)}${item('Tipo de pesquisa', PSQ_TIPOS[d.tipo] || d.tipo)}${item('Autorização', d.aap_numero)}${item('Processo', d.numero_processo)}${item('Emitida em', psqData(d.aap_emitida_em))}${item('Válida até', psqData(d.aap_validade))}</div></div>
    ${d.aap_condicionantes ? `<div class="status-card"><h2 class="ac-h">Condições</h2><p class="ac-pre">${esc(d.aap_condicionantes)}</p></div>` : ''}
    <div class="status-card"><h2 class="ac-h">Assinaturas eletrônicas</h2>
      <div class="info-grid"><div class="info-item"><div class="info-key">Autorizado por</div><div class="info-val">${esc(d.autorizador_nome ?? 'Leonardo das Neves Carvalho')}</div><small class="pt-dica">Secretário de Estado do Meio Ambiente do Acre<br>${fmtDataHora(d.aap_assinado_em)}</small></div>
        <div class="info-item"><div class="info-key">Emitido por</div><div class="info-val">${esc(d.emitente_nome ?? '—')}</div><small class="pt-dica">Chefe do Departamento de Unidades de Conservação, DEUC/DIMA/SEMA-AC<br>${fmtDataHora(d.aap_emitida_em)}</small></div></div>
      <p class="pt-dica pt-folga">Assinatura eletrônica simples, nos termos da Lei Federal nº 14.063/2020.</p></div>
    <div class="status-card"><h2 class="ac-h">Código de verificação</h2><p class="ac-pre">${esc(d.aap_qr_token)}</p>
      <p class="pt-dica">É único deste documento. Confira sempre em siguc-ac.vercel.app.</p><div class="pt-acoes"><button type="button" class="btn btn-secondary" id="btn-copiar">Copiar o código</button></div></div>`
  $('btn-copiar').addEventListener('click', () => navigator.clipboard.writeText(d.aap_qr_token).then(() => ptAviso('Código copiado'), () => ptAviso('O navegador não deixou copiar', true)))
}
function renderErro(titulo, msg) {
  $('conteudo').innerHTML = `<h1>${esc(titulo)}</h1><p class="pt-sub">${esc(msg)}</p><p class="pt-txt">Na dúvida, não libere a entrada e fale com a SEMA.</p>`
}
ptIniciar(validar)
