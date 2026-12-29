// Patrimônio — inventário: contas e frases (puras), o cartão, a aba do Controle de bens e o formulário de abrir. Prefixo pin. Migration 473.
// A conferência e o resultado ficam em js/patrimonio-conferir.js; o relatório, em js/patrimonio-inventario-arquivos.js. Quem pode o quê vem do banco (pat_inventario.pode).

const PIN_SIT = {
  aberto: { rotulo: 'Em conferência', nivel: 'info' }, assinatura: { rotulo: 'Esperando assinaturas', nivel: 'alerta' },
  concluido: { rotulo: 'Concluído', nivel: 'feito' }, cancelado: { rotulo: 'Cancelado', nivel: 'neutro' },
}
const pinTela = i => `patrimonio-inventario.html?inv=${encodeURIComponent(i.id)}`
// O que a leitura encontrou diferente do que o cadastro dizia
const pinDif = x => x.resultado !== 'achado' ? [] : [x.achado_local !== x.local_id && 'lugar', x.achado_condicao !== x.condicao && 'estado', x.com_outra && 'pessoa', x.sem_etiqueta && 'etiqueta'].filter(Boolean)
// Em que parte da lista o bem está enquanto se confere. "sabe": conserto, viagem, empréstimo, furto já avisado — não conta como falta.
const pinOnde = x => !x.esperado ? 'fora' : x.resultado && x.resultado !== 'ausente' ? 'feito' : x.ausente || x.resultado === 'ausente' ? 'sabe' : 'falta'
function pinConta(itens) {
  const n = { falta: 0, feito: 0, fora: 0, sabe: 0 }
  for (const x of itens) if (x.esperado || x.resultado) n[pinOnde(x)]++
  n.total = n.falta + n.feito + n.sabe
  return n
}
const pinEstado = c => (PAT_CONDICAO[c] || '').toLowerCase()
// Onde e como foi achado, comparado com o cadastro
function pinAchado(x) {
  const d = pinDif(x)
  return [`Em ${x.achado_nome || 'outro lugar'}${d.includes('lugar') ? ` (no cadastro: ${x.local || 'sem lugar'})` : ''}`, `estado ${pinEstado(x.achado_condicao)}${d.includes('estado') ? ` (era ${pinEstado(x.condicao)})` : ''}`, x.com_outra && `com ${x.com_outra}`, x.sem_etiqueta && 'sem etiqueta'].filter(Boolean).join(', ')
}
const pinQuem = x => x.por ? `${x.por}, ${imtDataHora(x.em)}` : ''

// Depois da conferência: cada bem aparece em todas as partes que pedem algo dele. `aberta(x)` = ainda falta regularizar.
const PIN_SUMIU = ['furto', 'extravio']
const PIN_PARTES = [
  { id: 'nao', titulo: 'Não encontrados', nivel: 'erro', vale: x => x.resultado === 'nao_achado', aberta: x => PIN_SUMIU.includes(x.oc_aberta) && x.situacao !== 'baixado', dica: 'Cada um virou uma ocorrência. Se aparecer, encerre; se não, peça a baixa.' },
  { id: 'apareceu', titulo: 'Achados que estavam dados como sumidos', nivel: 'alerta', vale: x => x.resultado === 'achado' && PIN_SUMIU.includes(x.oc_aberta), aberta: () => true, dica: 'Abra a ficha e encerre a ocorrência com "Foi encontrado".' },
  { id: 'baixa', titulo: 'Achados que já tinham baixa', nivel: 'alerta', vale: x => x.resultado === 'achado' && ['baixado', 'anulado'].includes(x.situacao), aberta: x => x.situacao === 'baixado', dica: 'Se o bem é mesmo este, a chefia o traz de volta pela ficha.' },
  { id: 'pessoa', titulo: 'Estão com outra pessoa', nivel: 'alerta', vale: x => x.resultado === 'achado' && !!x.com_outra, aberta: x => (x.agora_com || '') === (x.com_id || ''), dica: 'Receba de volta de quem responde e entregue a quem está usando.' },
  { id: 'etiqueta', titulo: 'Sem etiqueta', nivel: 'info', vale: x => x.resultado === 'achado' && x.sem_etiqueta, dica: 'Imprima e cole de novo.' },
  { id: 'acesso', titulo: 'Não deu para conferir', nivel: 'alerta', vale: x => x.resultado === 'sem_acesso' },
  { id: 'mudou', titulo: 'Mudaram de lugar ou de estado', nivel: 'info', vale: x => pinDif(x).some(d => d === 'lugar' || d === 'estado'), dica: 'A ficha se acerta sozinha quando o inventário é concluído.' },
  { id: 'fora', titulo: 'Fora da lista', nivel: 'info', vale: x => !x.esperado && !!x.resultado, dica: 'Achados onde não eram esperados, ou cadastrados depois da abertura.' },
  { id: 'sabe', titulo: 'Já se sabia onde estavam', nivel: 'neutro', vale: x => x.resultado === 'ausente' },
]
const pinPartes = d => PIN_PARTES.map(p => ({ ...p, itens: d.itens.filter(p.vale) })).filter(p => p.itens.length)
const pinIguais = d => d.itens.filter(x => x.esperado && x.resultado === 'achado' && !pinDif(x).length && !PIN_SUMIU.includes(x.oc_aberta) && !['baixado', 'anulado'].includes(x.situacao))
const pinAbertas = d => pinPartes(d).filter(p => p.aberta).reduce((s, p) => s + p.itens.filter(p.aberta).length, 0) + (d.achados_sem_ficha || []).filter(a => !a.bem && !a.fora).length
// Uma frase com o resultado, para a tela e o relatório
function pinResumo(d) {
  const n = k => d.itens.filter(PIN_PARTES.find(p => p.id === k).vale).length, achados = d.itens.filter(x => x.esperado && x.resultado === 'achado').length, sem = (d.achados_sem_ficha || []).length
  return [`${achados} de ${patQtd(d.total, 'bem encontrado', 'bens encontrados')}`, n('nao') && patQtd(n('nao'), 'não encontrado', 'não encontrados'), n('acesso') && `${n('acesso')} sem dar para conferir`, n('sabe') && `${n('sabe')} que já se sabia onde ${n('sabe') === 1 ? 'estava' : 'estavam'}`, n('fora') && `${n('fora')} fora da lista`, sem && `${sem} sem ficha`].filter(Boolean).join(', ') + '.'
}

// Leituras guardadas no aparelho por cima do que veio do servidor. fila: [{ codigo, dados, erro }]
function pinProjetar(d, fila, eu) {
  const m = new Map(d.itens.map(x => [x.codigo, x])), lugar = id => (d.locais.find(l => l.id === id) || {}).nome
  for (const f of fila) {
    const x = m.get(f.codigo) || { codigo: f.codigo, nome: '', esperado: false, resultado: null, desconhecido: true }
    if (f.erro) { m.set(f.codigo, { ...x, erro: f.erro }); continue }
    if (x.em && new Date(x.em) > new Date(f.dados.em)) continue   // outra pessoa conferiu depois
    const { resultado, local_id, condicao, com_outra, sem_etiqueta, observacao, modo, em } = f.dados
    const achou = resultado === 'achado'
    m.set(f.codigo, { ...x, resultado, achado_local: achou ? local_id : null, achado_nome: achou ? lugar(local_id) : null, achado_condicao: achou ? condicao : null, com_outra: achou ? com_outra : null, sem_etiqueta: achou && !!sem_etiqueta, observacao, modo, em: resultado ? em : null, por: resultado ? eu : null, enviando: true })
  }
  return [...m.values()].filter(x => x.esperado || x.resultado || x.erro)
}
// O que fazer com um QR lido. itens: o Map por código.
function pinLeitura(texto, itens, eu) {
  const codigo = patCodigo(texto)
  if (!codigo) return { tipo: 'outro', frase: 'Esta etiqueta não é de um bem do Patrimônio.' }
  const x = itens.get(codigo)
  if (x && x.resultado === 'achado') return { tipo: 'ja', codigo, x, frase: `Já conferido${x.por ? ` por ${x.por}` : ''}.` }
  if (x && x.com_id && x.com_id === eu) return { tipo: 'seu', codigo, x, frase: 'Este bem está no seu nome. Outra pessoa da comissão precisa conferir.' }
  return { tipo: 'ler', codigo, x }
}

if (typeof module !== 'undefined') module.exports = { pinDif, pinOnde, pinConta, pinPartes, pinIguais, pinAbertas, pinResumo, pinProjetar, pinLeitura, pinAchado, PIN_PARTES }

// ── Cartão ──────────────────────────────────────────────────────────
function pinBarra(i) {
  const feitos = i.achados + i.nao_achados + i.sem_acesso + i.ausentes
  return `<div class="pin-barra" role="img" aria-label="${feitos} de ${i.total} com resposta"><i style="width:${i.total ? Math.round(feitos / i.total * 100) : 0}%"></i></div>`
}
function pinCartao(i, meu) {
  const s = PIN_SIT[i.situacao], hoje = patHojeISO(), feitos = i.achados + i.nao_achados + i.sem_acesso + i.ausentes, atraso = i.situacao === 'aberto' && i.prazo < hoje, faltam = i.comissao.filter(c => !c.assinou_em)
  const frase = { aberto: `${feitos} de ${patQtd(i.total, 'bem', 'bens')} com resposta. ${atraso ? `O prazo era ${patDia(i.prazo)}.` : `Até ${patDia(i.prazo)}.`}`, assinatura: `Falta assinar: ${faltam.map(c => c.nome).join(', ')}.`, concluido: `Concluído em ${patDia(i.concluido_em)}. ${i.nao_achados ? patQtd(i.nao_achados, 'não encontrado', 'não encontrados') : 'Nenhum bem sumido'}${i.sem_ficha ? `, ${i.sem_ficha} sem ficha` : ''}.`, cancelado: 'Não vale. Os bens podem entrar em outro inventário.' }[i.situacao]
  const acao = i.assina ? 'Ler e assinar' : i.situacao === 'aberto' && i.membro ? 'Conferir' : 'Abrir'
  return `<article class="card pin-cartao"><div class="pin-cab"><h3>${esc(i.titulo)}</h3><span class="imt-${atraso ? 'erro' : s.nivel}">${atraso ? 'Prazo vencido' : s.rotulo}</span></div>
    <p class="imt-meta">${esc(i.codigo)}, ${esc(i.escopo_texto)}</p>${['aberto', 'assinatura'].includes(i.situacao) ? pinBarra(i) : ''}<p class="pin-frase">${esc(frase)}</p>
    <div class="imt-docs"><a class="btn btn-sm ${meu || acao !== 'Abrir' ? 'btn-primary' : 'btn-secondary'}" href="${pinTela(i)}">${acao}</a></div></article>`
}

// ── Aba do Controle de bens ─────────────────────────────────────────
function patInventarios() {
  const el = document.getElementById('pat-inventarios')
  if (!el || el.hidden) return
  const l = PAT.d.inventarios || [], nunca = PAT.d.bens.filter(b => patVivo(b) && !b.conferido_em).length, andando = l.filter(i => ['aberto', 'assinatura'].includes(i.situacao)), outros = l.filter(i => !andando.includes(i))
  el.innerHTML = `${patGere() ? `<div class="pat-topo"><button type="button" class="btn btn-primary" data-pat="inventario">${bico('plus')} Abrir inventário</button></div>` : ''}
    ${l.length ? '' : `<section class="card pin-vazio"><h3>Nenhum inventário ainda</h3><p>No inventário, uma comissão passa pelos lugares e lê a etiqueta de cada bem com a câmera do celular. O que não aparecer vira ocorrência.</p></section>`}
    <div class="pin-lista">${andando.map(i => pinCartao(i)).join('')}</div>
    ${outros.length ? `<h3 class="pin-tit">Encerrados</h3><div class="pin-lista">${outros.map(i => pinCartao(i)).join('')}</div>` : ''}
    ${PAT.d.bens.some(b => b.conferido_em) && nunca ? `<p class="mesa-nota pin-nota">${patQtd(nunca, 'bem nunca passou', 'bens nunca passaram')} por um inventário. Use o filtro Inventário na aba Bens para ver quais.</p>` : ''}`
}

// ── Abrir e mudar ───────────────────────────────────────────────────
const _pinPessoas = l => l.map(x => [x.id, x.nome + (x.setor ? ` (${x.setor})` : '')])
const PIN_EXTRA = ['terceira', 'quarta', 'quinta']
function _pinCamposComissao(pessoas, d) {
  const ops = _pinPessoas(pessoas), c = d ? d.comissao : [], outras = c.filter(x => !x.preside), sec = 'A comissão'
  const vago = n => ({ t: 'escolha', largo: true, vazio: 'Ninguém', ops, novo: (outras[n] || {}).id || '', sec })
  return [{ k: 'preside', r: 'Quem preside', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops, novo: (c.find(x => x.preside) || {}).id || '', sec, dica: 'É quem manda o resultado para as assinaturas.' }, { ...vago(0), k: 'segunda', r: 'Segunda pessoa', obr: true, vazio: 'Escolha…' },
    ...PIN_EXTRA.map((k, i) => ({ ...vago(i + 1), k, r: `${k[0].toUpperCase()}${k.slice(1)} pessoa` })), { k: 'ato', r: 'Portaria que designou a comissão', largo: true, novo: d ? d.ato || '' : '', sec, dica: 'Sai no relatório. Pode ficar em branco.' }]
}
const _pinComissao = v => [v.preside, v.segunda, ...PIN_EXTRA.map(k => v[k])].filter(Boolean)
const _pinRepetida = v => new Set(_pinComissao(v)).size < _pinComissao(v).length ? { error: { message: 'a mesma pessoa está duas vezes na comissão.' } } : null
async function pinPessoas(b) {
  const volta = b ? btnEspera(b) : () => {}, r = await patRpc('pat_pessoas')
  volta()
  if (r.error) { toast('Não carregou: ' + r.error.message, 'error'); return null }
  return r.data
}
async function pinAbrir(b) {
  const pessoas = await pinPessoas(b)
  if (!pessoas) return
  const id = crypto.randomUUID(), D = PAT.d, vivos = D.bens.filter(patVivo), quantos = f => vivos.filter(f).length, com = (n, r) => `${r} (${n})`, sec = 'O que conferir', em30 = imtDia(new Date(Date.now() + 30 * 864e5))
  const usos = (x, p) => [x.compra, ...(x.usos || [])].some(v => v && v.projeto === p)
  const alvo = (k, r, ops) => ({ k, r, t: 'marcas', obr: true, ops, se: ['escopo', v => v === k], sec })
  const campos = [
    { k: 'titulo', r: 'Nome do inventário', obr: true, largo: true, novo: `Inventário de ${new Date().getFullYear()}`, sec },
    { k: 'escopo', r: 'O que entra', t: 'escolha', obr: true, novo: 'tudo', ops: [['tudo', com(vivos.length, 'Todos os bens')], ['local', 'Alguns lugares'], ['setor', 'Alguns setores'], ['projeto', 'Bens de um projeto']], sec },
    { k: 'prazo', r: 'Conferir até', t: 'data', obr: true, novo: em30, confere: v => v < imtDia() ? 'O prazo não pode ser um dia que já passou.' : '', sec },
    alvo('local', 'Lugares', D.locais.filter(l => l.ativo).map(l => [l.id, l.nome, quantos(x => x.local_id === l.id)]).filter(x => x[2]).map(([i, n, q]) => [i, com(q, n)])),
    alvo('setor', 'Setores', (D.setores || []).map(s => [s.id, com(quantos(x => x.setor === s.sigla), s.sigla)])),
    alvo('projeto', 'Projetos', D.projetos.map(p => [p.codigo, p.nome, quantos(x => usos(x, p.codigo))]).filter(x => x[2]).map(([i, n, q]) => [i, com(q, n)])),
    ..._pinCamposComissao(pessoas), { k: 'avisar', r: 'Avisar quem está com os bens para deixá-los à mão', t: 'sim', novo: true, sec: 'A comissão' }]
  cadAbrir({ titulo: 'Abrir inventário', pref: 'pi', rotulo: 'Abrir', janela: 620, certo: 'Inventário aberto. A comissão foi avisada.', campos, fim: () => patReler(),
    antes: '<p>A lista de bens fica como está agora. Bem cadastrado depois entra como fora da lista.</p>',
    gravar: async v => {
      return _pinRepetida(v) || patRpc('pat_inventario_abrir', { p: { id, titulo: v.titulo, escopo: v.escopo, alvos: v[v.escopo] || [], prazo: v.prazo, ato: v.ato, comissao: _pinComissao(v), avisar: v.avisar } })
    } })
}
async function pinEditar(d, b, fim) {
  const pessoas = await pinPessoas(b)
  if (!pessoas) return
  // quem já está na comissão aparece mesmo que a conta tenha sido desativada
  for (const c of d.comissao) if (!pessoas.some(x => x.id === c.id)) pessoas.push({ id: c.id, nome: c.nome })
  cadAbrir({ titulo: 'Mudar o inventário', pref: 'pi', rotulo: 'Salvar', janela: 620, certo: 'Inventário atualizado.', fim,
    campos: [{ k: 'titulo', r: 'Nome do inventário', obr: true, largo: true, novo: d.titulo, sec: 'O inventário' }, { k: 'prazo', r: 'Conferir até', t: 'data', obr: true, novo: d.prazo, sec: 'O inventário' }, ..._pinCamposComissao(pessoas, d)],
    gravar: async v => _pinRepetida(v) || patRpc('pat_inventario_editar', { p_inv: d.id, p: { titulo: v.titulo, prazo: v.prazo, ato: v.ato, comissao: _pinComissao(v) } }) })
}
