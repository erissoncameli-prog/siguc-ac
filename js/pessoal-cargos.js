// Quadro de pessoal: os símbolos de cargo em comissão e as faixas de auxílio da lei, os formulários que os usam e a janela da tabela. Prefixo pcg.
// A tabela mora no banco (servidor_simbolos, migration 482). Lei nova = valor novo com data nova, pela tela; nenhum valor fica escrito aqui.

const pcgLista = esp => (PES.q.simbolos || []).filter(s => s.especie === esp)
const pcgDe = codigo => (PES.q.simbolos || []).find(s => s.codigo === String(codigo || '').toUpperCase())
const pcgOps = esp => pcgLista(esp).map(s => [s.codigo, [s.codigo, s.uso, s.valor != null ? pesReais(s.valor) : esp === 'efetivo' ? 'sem valor na lei' : '', esp === 'efetivo' && s.quem && s.quem !== 'Secretário' ? `concede: ${s.quem}` : ''].filter(Boolean).join(' · ')])
const pcgEfetivo = p => !!p.vinculo && ['efetivo', 'empregado', 'cedido'].includes(p.vinculo.tipo)   // continua com o vínculo dele ao ocupar cargo em comissão

// ── Formulário do ato: portaria da chefia, cargo em comissão de quem é efetivo, ou gratificação ──
const PCG_ATO = {
  chefia: { ato: 'Portaria', ph: 'Portaria nº 12/2027', certo: 'Portaria guardada.' },
  comissao: { novo: 'Registrar cargo em comissão', muda: 'Editar o cargo em comissão', ato: 'Ato de nomeação', ph: 'Decreto nº 12/2027', certo: 'Cargo guardado.' },
  gratificacao: { novo: 'Registrar gratificação', muda: 'Editar a gratificação', ato: 'Portaria', ph: 'Portaria nº 12/2027', certo: 'Gratificação guardada.' },
}
// As do Estatuto do Servidor (LC 39/1993, art. 66) que não têm faixa na lei. São sugestões: dá para escrever outra.
const PCG_OUTRAS = ['Adicional de insalubridade', 'Adicional de periculosidade', 'Adicional noturno', 'Gratificação por encargo de curso ou concurso', 'Sexta parte']
// c: o setor que a pessoa chefia hoje (só na chefia); g: o registro que já existe
function pcgCampos(p, esp, f, c) {
  const a = PCG_ATO[esp], doVinculo = p.vinculo && p.vinculo.tipo === 'comissionado' ? p.vinculo.dados.simbolo : '', daLei = f.simbolo && pcgDe(f.simbolo) && pcgDe(f.simbolo).especie === 'efetivo'
  const simbolo = { k: 'simbolo', r: 'Símbolo', t: 'escolha', vazio: 'Escolha…', ops: pcgOps('comissao'), novo: f.simbolo || (c && !c.ato ? doVinculo || c.simbolo : ''), depois: esp === 'comissao' }
  const recebe = { k: 'recebe', r: 'Como recebe', t: 'escolha', vazio: 'Não sei', ops: PES_RECEBE, novo: f.recebe, largo: true, dica: p.vinculo && p.vinculo.tipo === 'empregado' ? 'A escolha entre as duas está no Estatuto do Servidor, que não é o regime dele. Confirme com a DIGEP.' : 'O servidor escolhe uma das duas (Estatuto do Servidor, art. 44, § 5º).' }
  const ato = [{ k: 'portaria', r: a.ato, depois: true, novo: f.portaria, ph: a.ph }, { k: 'portaria_data', r: `Data ${esp === 'comissao' ? 'do ato' : 'da portaria'}`, t: 'data', novo: f.portaria_data }, { k: 'doe', r: 'Diário Oficial', novo: f.doe, ph: 'DOE nº 14.000' }]
  const fim = [{ k: 'desde', r: 'Desde', t: 'data', novo: f.desde }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2, novo: f.observacao }]
  if (esp === 'chefia') return [...ato, simbolo, ...(pcgEfetivo(p) ? [recebe] : []), fim[1]]
  if (esp === 'comissao') return [{ k: 'nome', r: 'Qual cargo', obr: true, largo: true, novo: f.nome, ph: 'Assessora técnica' }, simbolo, ...ato, recebe, ...fim]
  const outra = ['qual', v => v === 'outra']
  return [{ k: 'qual', r: 'Qual gratificação', t: 'escolha', obr: true, largo: true, ops: [...pcgOps('efetivo'), ['outra', 'Outra']], novo: daLei ? pcgDe(f.simbolo).codigo : f.id ? 'outra' : '', dica: 'Auxílio (ASE) e função de confiança (FCPE) são para servidor efetivo ou empregado público, uma faixa de cada por vez. Mudou de faixa: registre que a de hoje terminou.' },
    { k: 'nome', r: 'Nome da gratificação', obr: true, largo: true, novo: f.nome, ph: 'Adicional de insalubridade', sug: () => PCG_OUTRAS, se: outra }, { k: 'simbolo', r: 'Símbolo', novo: f.simbolo, se: outra }, pesCampoValor('valor', 'Valor por mês', f.valor, { se: outra }), ...ato, ...fim]
}
function pesAto(p, esp, g, c) {
  const f = (c ? c.ato : g) || {}, a = PCG_ATO[esp]
  cadAbrir({ T: PES.T.pessoas, titulo: c ? `Portaria da chefia: ${c.sigla}` : f.id ? a.muda : a.novo, dentro: true, pref: 'ato', certo: a.certo, fim: () => pesCarregar(p.id), campos: pcgCampos(p, esp, f, c),
    ligar: raiz => raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', `<div class="cad-largo"><label class="imt-rot" for="ato-arq">Arquivo ${esp === 'comissao' ? 'do ato' : 'da portaria'} <span class="imt-opc">(opcional)</span></label><input type="file" class="form-control pes-file" id="ato-arq" accept="application/pdf,image/jpeg,image/png"><p class="imt-nota">${f.arquivo ? 'Já há um arquivo. Escolher outro põe o novo no lugar; o antigo continua guardado.' : 'PDF, JPG ou PNG, até 10 MB.'}</p></div>`),
    gravar: async ({ qual, ...x }) => {
      const arq = await pesEnviarPortaria(p.id, document.getElementById('ato-arq').files[0])
      return pesRpc('pessoal_funcao', { p: { ...x, ...(qual && qual !== 'outra' ? { simbolo: qual } : {}), ...arq, servidor: p.id, especie: esp, ...(c ? { unidade_id: c.unidade_id } : {}), ...(g ? { id: g.id } : {}) } })
    } })
}

// ── A tabela: quem cuida do quadro completa e confere ──
function pcgTabela() {
  const l = PES.q.simbolos || [], falta = l.filter(s => !s.conferido && s.valor != null), sem = l.filter(s => !s.conferido && s.valor == null), grupos = [...new Set(l.map(s => s.grupo))]
  const desde = l.map(s => s.desde).sort().pop() || '', fonte = (l.find(s => s.conferido && s.fonte) || {}).fonte || ''
  // a mesma nota em todas as linhas do grupo sai uma vez, no título dele
  const igual = s => s.nota && l.filter(x => x.grupo === s.grupo).every(x => x.nota === s.nota)
  const linha = s => `<tr><th scope="row">${esc(s.codigo)}${s.uso ? `<small>${esc(s.uso)}</small>` : ''}</th><td><input class="form-control" data-pcg="${esc(s.codigo)}" value="${esc(pesDigitado(s.valor))}" inputmode="decimal" placeholder="Sem valor" aria-label="Valor do ${esc(s.codigo)}">${s.nota && !igual(s) ? `<small>${esc(s.nota)}</small>` : ''}</td><td>${s.conferido ? `<span class="imt-feito">Conferido</span><small>${esc(s.fonte || '')}</small>` : `<span class="imt-alerta">${s.valor == null ? 'Sem valor na lei' : 'A conferir'}</span><small>${esc(s.fonte || '')}</small>`}${s.desde !== desde ? `<small>desde ${esc(pesDia(s.desde))}</small>` : ''}</td></tr>`
  const j = imtJanela('Cargos e gratificações da lei', `<p class="imt-nota imt-nota-1">Os símbolos dos cargos em comissão e as faixas do auxílio dos efetivos. Aparecem na hora de registrar o cargo ou a gratificação de cada pessoa.</p>
    ${falta.length || sem.length ? `<p class="alert alert-warning">${[falta.length && `${imtQtd(falta.length, 'valor ainda não foi conferido', 'valores ainda não foram conferidos')} com a lei.`, sem.length && `${imtQtd(sem.length, 'símbolo está', 'símbolos estão')} sem valor na lei: veja a nota do grupo.`].filter(Boolean).join(' ')}</p>` : ''}
    <div class="table-wrap srv-tab pcg-tab"><table><thead><tr><th>Símbolo</th><th>Valor por mês</th><th>Situação</th></tr></thead>${grupos.map(g => `<tbody><tr><th colspan="3" scope="rowgroup" class="pcg-g">${esc(g)}${(s => [s.especie === 'efetivo' ? 'para efetivos' : '', igual(s) ? s.nota : ''].filter(Boolean).map(t => `<small>${esc(t)}</small>`).join(''))(l.find(s => s.grupo === g))}</th></tr>${l.filter(s => s.grupo === g).map(linha).join('')}</tbody>`).join('')}</table></div>
    <details class="pcg-mais"><summary>Falta algum símbolo? Acrescentar</summary><div class="cad-grade"><div>${imtRot('pcg-n-codigo', 'Símbolo')}<input class="form-control" id="pcg-n-codigo" placeholder="FG-1"></div><div>${imtRot('pcg-n-especie', 'É de')}<select class="form-control" id="pcg-n-especie"><option value="comissao">Cargo em comissão</option><option value="efetivo">Gratificação de efetivo</option></select></div><div>${imtRot('pcg-n-grupo', 'Nome')}<input class="form-control" id="pcg-n-grupo" placeholder="Função gratificada"></div><div>${imtRot('pcg-n-valor', 'Valor por mês')}<input class="form-control" id="pcg-n-valor" placeholder="1.650,00"></div></div></details>
    <div class="cad-grade"><div>${imtRot('pcg-desde', 'Valem desde')}<input class="form-control" type="date" id="pcg-desde" value="${esc(desde)}"><p class="imt-nota">Reajuste: use a data nova. O valor de antes fica guardado.</p></div><div>${imtRot('pcg-fonte', 'Lei ou decreto')}<input class="form-control" id="pcg-fonte" value="${esc(fonte)}" placeholder="Lei Complementar nº 0/2026"></div></div>
    <label class="imt-check imt-mt"><input type="checkbox" id="pcg-ok"> <span>Conferi todos os valores preenchidos com o texto da lei.</span></label>`, 'Gravar', 720)
  const q = s => j.el.querySelector(s), errado = (e, f) => { toast(f, 'warning'); e.focus() }
  j.ok.addEventListener('click', async () => {
    const linhas = [], ok = q('#pcg-ok').checked, dia = q('#pcg-desde').value
    for (const e of j.el.querySelectorAll('[data-pcg]')) {
      const s = pcgDe(e.dataset.pcg), v = pesValor(e.value)
      if (Number.isNaN(v)) return errado(e, `Confira o valor do ${s.codigo}.`)
      if (v === null && s.valor != null) return errado(e, `O valor do ${s.codigo} ficou em branco.`)
      if (v !== null && (ok || Number(v) !== Number(s.valor))) linhas.push({ codigo: s.codigo, valor: v })
    }
    const cod = q('#pcg-n-codigo').value.trim()
    if (cod) {
      const v = pesValor(q('#pcg-n-valor').value), nome = q('#pcg-n-grupo').value.trim()
      if (Number.isNaN(v)) return errado(q('#pcg-n-valor'), 'Confira o valor do novo símbolo.')
      if (!nome) return errado(q('#pcg-n-grupo'), 'Diga o nome do novo símbolo.')
      if (pcgDe(cod)) return errado(q('#pcg-n-codigo'), `O ${cod.toUpperCase()} já está na tabela.`)
      linhas.push({ codigo: cod, especie: q('#pcg-n-especie').value, grupo: nome, valor: v })
    }
    if (!linhas.length) { toast('Nada foi mudado.', 'info'); return }
    if (!dia) return errado(q('#pcg-desde'), 'Diga desde quando os valores valem.')
    if (ok && !q('#pcg-fonte').value.trim()) return errado(q('#pcg-fonte'), 'Diga em qual lei ou decreto você conferiu.')
    if (!(await imtGravar(j.ok, () => pesRpc('pessoal_simbolos', { p: { desde: dia, fonte: q('#pcg-fonte').value, conferido: ok, linhas } }), 'Tabela atualizada.'))) return
    j.fechar(); pesCarregar()
  })
}
