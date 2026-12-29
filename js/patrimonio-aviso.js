// Patrimônio — registrar uma ocorrência (defeito, acidente, bem que sumiu, furto) de qualquer tela: Controle de bens, Meus bens e as dos módulos. Prefixo pav.
// Precisa de js/lista-detalhe.js, js/cadastro.js, js/foto-otimizar.js e js/patrimonio.js. Quem pode registrar é o banco que diz (_pat_avisa, migration 470).

const patRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^patrimonio:\s*/, '') } } : r)
const patUrl = caminho => caminho ? db.storage.from('patrimonio').getPublicUrl(caminho).data.publicUrl : ''   // vale como endereço; o acesso é assinado na hora

// ── Arquivos ──
// Foto sai menor e sem o lugar gravado nela. Devolve o caminho dentro do bucket.
async function patSubir(pasta, arquivo, foto) {
  const corpo = foto ? await otimizarFoto(arquivo) : arquivo, tipo = corpo.type || arquivo.type || '', ext = foto ? fotoExtDoTipo(corpo) : /xml/.test(tipo) || /\.xml$/i.test(arquivo.name) ? 'xml' : 'pdf'
  if (foto && !/^image\/(jpeg|png|webp)$/.test(tipo)) throw new Error('Esta foto não abre aqui. Use JPG ou PNG.')
  if (!foto && !/\.(pdf|xml)$/i.test(arquivo.name)) throw new Error('O documento precisa ser PDF.')
  if (corpo.size > 15 * 1048576) throw new Error('O arquivo passa de 15 MB.')
  const caminho = `${pasta}/${crypto.randomUUID()}.${ext === 'jpeg' ? 'jpg' : ext}`, { error } = await db.storage.from('patrimonio').upload(caminho, corpo, { contentType: foto ? tipo : ext === 'xml' ? 'application/xml' : 'application/pdf', upsert: false })
  if (error) throw new Error('O arquivo não foi enviado. ' + (error.message || ''))
  return caminho
}
async function patAbrirArquivo(caminho, b) {
  const volta = btnEspera(b), aba = window.open('', '_blank')   // antes do await: depois dele o navegador bloqueia a aba nova
  const { data, error } = await db.storage.from('patrimonio').createSignedUrl(caminho, 300)
  volta()
  if (error || !data) { if (aba) aba.close(); toast('Não foi possível abrir o arquivo.', 'error'); return }
  if (aba) { aba.opener = null; aba.location.replace(data.signedUrl) } else location.assign(data.signedUrl)
}

// Escolher arquivos dentro de um formulário. rotulo: foto | boletim | laudo | comprovante. As fotos aceitam a câmera do celular.
const pavArq = (rotulo, texto, { obr, dica } = {}) => { const foto = rotulo === 'foto'
  return `<div class="cad-largo pav-arq" data-pav="${rotulo}"><span class="imt-rot">${esc(texto)}${obr ? '' : ' <span class="imt-opc">(opcional)</span>'}</span><label class="btn btn-secondary">${bico(foto ? 'camera' : 'upload')} <span>${foto ? 'Escolher fotos' : 'Escolher PDF ou foto'}</span><input type="file" class="imt-so-leitor" accept="${foto ? 'image/*' : '.pdf,application/pdf,image/*'}" multiple aria-label="${esc(texto)}"></label><p class="imt-nota" aria-live="polite">${esc(dica || '')}</p></div>` }
function pavLigar(raiz) {
  raiz.querySelectorAll('[data-pav] input').forEach(i => i.addEventListener('change', () => { i.closest('[data-pav]').querySelector('p').textContent = i.files.length ? [...i.files].map(f => f.name).join(', ') : '' }))
}
// Envia o que foi escolhido e devolve a lista para o banco. Tentar de novo não manda o mesmo arquivo outra vez.
const _pavEnviados = new WeakMap()
async function pavEnviar(raiz, bemId) {
  const l = []
  for (const caixa of raiz.querySelectorAll('[data-pav]:not([hidden])')) for (const f of caixa.querySelector('input').files) {
    if (!_pavEnviados.has(f)) _pavEnviados.set(f, await patSubir(bemId, f, !/\.pdf$/i.test(f.name) && f.type !== 'application/pdf'))
    l.push({ caminho: _pavEnviados.get(f), nome: f.name, rotulo: caixa.dataset.pav })
  }
  return l
}
const pavArquivosHTML = (l, attr = 'data-pat="abrir"') => (l || []).length ? `<div class="imt-docs">${l.map(a => `<button type="button" class="btn btn-sm btn-secondary" ${attr} data-v="${esc(a.caminho)}" aria-label="Abrir ${esc(a.nome)}">${bico(a.rotulo === 'foto' ? 'image' : 'file-text')} ${{ foto: 'Foto', boletim: 'Boletim', laudo: 'Laudo', comprovante: 'Documento' }[a.rotulo] || 'Arquivo'}</button>`).join('')}</div>` : ''
const patEstados = (menos = []) => Object.entries(PAT_CONDICAO).filter(([k]) => !menos.includes(k))
const pavPassado = v => v && v > patHojeISO() ? 'O dia não pode ser depois de hoje.' : ''

// ── Registrar ──
// o: { T (a tela em colunas; sem ela, abre em janela), id, nome, fim(id) }
function pavRegistrar(o) {
  const id = crypto.randomUUID(), quebrou = v => v === 'defeito' || v === 'acidente'
  const campos = [
    { k: 'tipo', r: 'O que aconteceu', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: Object.entries(PAT_OCORRENCIA).map(([k, x]) => [k, x.nome]) },
    { k: 'ocorrido_em', r: 'Quando', t: 'data', obr: true, novo: patHojeISO, confere: pavPassado }, { k: 'lugar', r: 'Onde', ph: 'Estacionamento da sede' },
    { k: 'condicao', r: 'Como ele está agora', t: 'escolha', obr: true, ops: patEstados(['novo']), se: ['tipo', quebrou] },
    { k: 'relato', r: 'Conte o que houve', t: 'area', linhas: 4, obr: true, confere: v => v.length < 10 ? 'Conte um pouco mais do que houve.' : '' },
    { k: 'boletim', r: 'Número do boletim de ocorrência', se: ['tipo', v => v === 'furto'], dica: 'Ainda não registrou na polícia? Envie assim mesmo e acrescente depois.' }]
  const j = cadAbrir({ T: o.T, dentro: !!o.T, titulo: `Registrar ocorrência: ${o.nome}`, pref: 'po', rotulo: 'Registrar', janela: 560, certo: 'Ocorrência registrada. O gestor do patrimônio foi avisado.', campos, fim: o.fim,
    ligar(raiz) {
      raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', pavArq('foto', 'Fotos') + pavArq('boletim', 'O boletim'))
      const tipo = raiz.querySelector('[data-cad="tipo"]'), bo = raiz.querySelector('[data-pav="boletim"]'), pintar = () => { bo.hidden = tipo.value !== 'furto' }
      tipo.addEventListener('change', pintar); pintar(); pavLigar(raiz)
    },
    gravar: async v => patRpc('pat_ocorrencia_registrar', { p: { ...v, id, bem: o.id, arquivos: await pavEnviar(j.el, o.id) } }) })
}
// oc: { id, tipo, codigo, boletim_ok }
function pavCompletar(o, oc) {
  const falta = oc.tipo === 'furto' && !oc.boletim_ok
  const campos = [...(oc.tipo === 'furto' ? [{ k: 'boletim', r: 'Número do boletim de ocorrência', largo: true, novo: oc.boletim || '' }] : []), { k: 'texto', r: 'O que mais aconteceu', t: 'area', linhas: 3 }]
  const j = cadAbrir({ T: o.T, dentro: !!o.T, titulo: falta ? 'Pôr o boletim de ocorrência' : `Acrescentar à ${oc.codigo}`, pref: 'pk', rotulo: 'Guardar', janela: 520, certo: 'Ocorrência completada.', campos, fim: () => o.fim(o.id),
    ligar(raiz) { raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', (oc.tipo === 'furto' ? pavArq('boletim', 'O boletim', { dica: 'Sem o número e o arquivo, a baixa não anda.' }) : '') + pavArq('foto', 'Fotos')); pavLigar(raiz) },
    gravar: async v => patRpc('pat_ocorrencia_completar', { p_ocorrencia: oc.id, p: { ...v, boletim: v.boletim === oc.boletim ? null : v.boletim, arquivos: await pavEnviar(j.el, o.id) } }) })
}
