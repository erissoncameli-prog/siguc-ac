// Quadro de pessoal: regras e pedaços da ficha que a tela, o organograma e Meus dados usam. Prefixo pes. Banco: migration 481.
// Quem vê o quê é decidido no banco. Aqui nunca chega o CPF inteiro nem ficha fora do acesso da pessoa.

// ── Regras puras ────────────────────────────────────────────────────
// O que falta, do mais importante para o menos. A conta é do banco (_pes_falta); `conta` é a única que nasce aqui.
const PES_SIT = {
  portaria: { rotulo: 'Falta a portaria', dica: 'Da chefia ou da gratificação', urgente: true },
  saida:    { rotulo: 'Saiu, com a conta ativa', curto: 'Conta ativa', dica: 'Falta desativar a conta', urgente: true },
  setor:    { rotulo: 'Falta o setor', dica: 'Não aparece no organograma', urgente: true },
  prazo:    { rotulo: 'Prazo vencido', dica: 'Renove, corrija ou registre a saída', urgente: true },
  conta:    { rotulo: 'Parece que já tem conta', curto: 'Tem conta?', dica: 'Confira se é a mesma pessoa' },
  vinculo:  { rotulo: 'Falta o vínculo' },
  dados:    { rotulo: 'Falta completar o vínculo', curto: 'Incompleto' },
  ok:       { rotulo: 'Em dia' },
  saiu:     { rotulo: 'Saíram', curto: 'Saiu', um: 'Saiu da Secretaria' },
}
const PES_NIVEL = { saida: 'erro', setor: 'erro', portaria: 'erro', prazo: 'erro', conta: 'alerta', vinculo: 'alerta', dados: 'alerta', ok: 'feito', saiu: 'neutro' }
function pesSit(p) {
  const c = (p.falta || []).map(f => f.c).concat(p.parecida ? 'conta' : [])
  return Object.keys(PES_SIT).find(k => c.includes(k)) || (p.ativo ? 'ok' : 'saiu')
}
// "1.650,50", "R$ 1650,5" ou "1650.50" → "1650.50". Vazio → null; o que não é valor → NaN.
function pesValorAte(t, max) {
  const s = String(t ?? '').replace(/R\$|\s/g, '')
  if (!s) return null
  const n = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s
  return /^\d{1,10}(\.\d{1,2})?$/.test(n) && +n <= max ? (+n).toFixed(2) : NaN
}
const pesValor = t => pesValorAte(t, 1000000)
const pesDigitado = v => v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pesReais = v => v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
// A mesma conta do banco, para avisar antes de enviar
function pesCpfOk(t) {
  const d = String(t ?? '').replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  return [9, 10].every(k => { let s = 0; for (let i = 0; i < k; i++) s += +d[i] * (k + 1 - i); return (s * 10 % 11) % 10 === +d[k] })
}
const pesPode = () => { const n = (appState.permissoes || {}).pessoal; return n === 'visualizar' || n === 'editar' }   // sem a resposta, não pede
const pesRpc = async (fn, p) => { const { data, error } = await db.rpc(fn, p); return { data, error: error && { message: String(error.message || error).replace(/^(pessoal|servidores):\s*/, '') } } }

// ── Pedaços da ficha ────────────────────────────────────────────────
const pesDia = d => d ? formatData(String(d).slice(0, 10)) : ''
function pesCampoTexto(c, v) {
  const x = v.dados[c.k]
  if (x == null || x === '') return ''
  if (c.t === 'valor') return esc(pesReais(x))
  if (c.t === 'data') return esc(pesDia(x))
  if (c.t === 'escolha') return esc((c.ops.find(o => o[0] === x) || [0, x])[1])
  return esc(c.t === 'projeto' ? v.projeto || x : x)
}
function pesVinculoLinhas(v) {
  const p = v.posto
  return [['Vínculo', `<b>${esc(v.nome)}</b>`],
    ...(p ? [['Empresa', esc(p.empresa)], ['Contrato', esc(p.numero) + (p.fim ? `, até ${esc(pesDia(p.fim))}` : '')], ['Posto', esc([p.nome, p.jornada].filter(Boolean).join(', '))], ['Salário', esc(pesReais(p.salario)) + (p.salario != null && p.valor_desde ? ` <small>desde ${esc(pesDia(p.valor_desde))}</small>` : '')], ['Custo para a SEMA', esc(pesReais(p.custo))]] : []),
    ...v.campos.map(c => [c.r, pesCampoTexto(c, v)]),
    [v.rotulo_desde, esc(pesDia(v.desde))], [v.rotulo_prazo || 'Prazo', esc(pesDia(v.previsto_ate))], ['Observação', esc(v.observacao || '')]]
}
const PES_RECEBE = [['cargo', 'Pela remuneração do cargo em comissão'], ['efetivo', 'Pela remuneração do cargo efetivo, com a parte que a lei prevê']]
// O valor da faixa vem da tabela da lei; o salário de cargo em comissão não é mostrado (decisão do dono)
const pesValorAto = f => f.valor != null ? esc(pesReais(f.valor)) : f.tabela ? (f.tabela.valor != null ? `${esc(pesReais(f.tabela.valor))} <small>pela tabela da lei${f.tabela.conferido ? '' : ', a conferir'}</small>` : 'A tabela da lei ainda está sem este valor') : ''
const pesAtoLinhas = f => [['Símbolo', esc(f.simbolo || '')], ['Como recebe', esc((PES_RECEBE.find(o => o[0] === f.recebe) || [0, ''])[1])], ['Valor por mês', pesValorAto(f)], [f.especie === 'comissao' ? 'Ato de nomeação' : 'Portaria', esc([f.portaria, f.portaria_data && 'de ' + pesDia(f.portaria_data)].filter(Boolean).join(', '))], ['Diário Oficial', esc(f.doe || '')], ['Observação', esc(f.observacao || '')]]
const pesPeriodo = (a, b) => a || b ? `${a ? pesDia(a) : 'sem data'} a ${b ? pesDia(b) : 'hoje'}` : ''
// botoes: { vinculo(v), chefia(c), comissao(g), gratificacao(g) } → html; sem eles, só leitura (organograma e Meus dados)
function pesFechadoHTML(f, botoes = {}) {
  const b = (k, x) => botoes[k] ? `<div class="imt-docs">${botoes[k](x)}</div>` : '', ato = x => x && x.arquivo ? `<button type="button" class="btn btn-sm btn-secondary" data-pes-arquivo="${esc(x.id)}">${bico('file-text')} Abrir ${x.especie === 'comissao' ? 'o ato' : 'a portaria'}</button>` : ''
  const falta = `<span class="imt-erro">Falta informar</span>`
  const atos = (l, k, rotulo) => l.map(g => `<div class="pes-ato"><p><b>${esc(g.nome)}</b>${g.desde ? ` <small>desde ${esc(pesDia(g.desde))}</small>` : ''}</p>${imtDl(pesAtoLinhas(g))}${g.portaria ? '' : `<p>${rotulo}: ${falta}</p>`}${ato(g) || botoes[k] ? `<div class="imt-docs">${ato(g)}${botoes[k] ? botoes[k](g) : ''}</div>` : ''}</div>`).join('')
  return imtSec('Vínculo', f.vinculo ? imtDl(pesVinculoLinhas(f.vinculo)) + b('vinculo', f.vinculo) : f.ativo ? `<p class="imt-nota">Ainda não informado.</p>${b('vinculo', null)}` : '')
    + imtSec('Chefia', f.chefias.map(c => `<div class="pes-ato"><p><b>${esc(c.sigla)}</b> ${esc(c.setor)}${c.desde ? ` <small>desde ${esc(pesDia(c.desde))}</small>` : ''}</p>${imtDl((c.ato ? pesAtoLinhas(c.ato) : []).filter(l => l[0] !== 'Portaria' || l[1]))}${c.ato && c.ato.portaria ? '' : `<p>Portaria: ${falta}</p>`}${ato(c.ato) || b('chefia', c) ? `<div class="imt-docs">${ato(c.ato)}${botoes.chefia ? botoes.chefia(c) : ''}</div>` : ''}</div>`).join(''))
    + imtSec('Cargo em comissão', atos(f.comissoes, 'comissao', 'Ato de nomeação')) + imtSec('Gratificação', atos(f.gratificacoes, 'gratificacao', 'Portaria'))
    + imtSec('CPF', f.cpf ? `<p class="imt-nota"><span class="imt-cod">${esc(f.cpf)}</span> Aparece só em parte, para todos.</p>` : '')
    + imtSec('Vínculos anteriores', f.anteriores.length ? `<ul class="cad-itens pes-antes">${f.anteriores.map(v => `<li><span><b>${esc(v.nome)}${v.posto ? `, ${esc(v.posto.empresa)}` : ''}</b><span class="imt-meta">${esc([pesPeriodo(v.desde, v.ate), v.posto && v.posto.nome, v.motivo_fim].filter(Boolean).join(' · '))}</span></span></li>`).join('')}</ul>` : '')
}
// Abre a portaria. O endereço só sai do banco na hora, e fica registrado quem abriu.
async function pesAbrirArquivo(botao) {
  const volta = btnEspera(botao)
  try {
    const r = await pesRpc('pessoal_arquivo', { p_funcao: botao.dataset.pesArquivo })
    if (r.error) throw r.error
    const { data, error } = await db.storage.from('pessoal').createSignedUrl(r.data, 120)
    if (error) throw error
    window.open(data.signedUrl, '_blank', 'noopener')
  } catch (e) { toast('O arquivo não abriu: ' + (e.message || e), 'error') } finally { volta() }
}
if (typeof document !== 'undefined') document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-pes-arquivo]'); if (b) pesAbrirArquivo(b) })

// Meus dados: a própria ficha, só para ler. Quem não está no quadro não vê nada; falha de rede é dita, para não parecer que não há ficha.
async function pesMinhaMontar(onde) {
  const { data: f, error } = await pesRpc('pessoal_minha')
  if (error || !f) { onde.hidden = !error; if (error) onde.innerHTML = '<p class="imt-nota">A sua ficha no Quadro de pessoal não carregou. Atualize a página.</p>'; return }
  onde.hidden = false
  onde.innerHTML = `<h3>Meu vínculo com a Secretaria</h3><p class="imt-nota">Quem cuida do pessoal é que preenche. Algo está errado? Peça a correção no fim desta página.</p>${pesFechadoHTML({ ...f, ativo: f.ativo })}`
}

if (typeof module !== 'undefined') module.exports = { PES_SIT, pesSit, pesValor, pesCpfOk }
