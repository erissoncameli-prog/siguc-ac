// Pulso da Equipe — rótulos e leitura do resultado (puros, sem tela nem banco). Prefixo pul. Migrations 447 e 449.
// As contas (comprometimento, sintonia, recomendaria, setores que podem aparecer) são do banco: aqui só se escreve o que ele devolve.
// Mudou um rótulo da escala? Mudar também em js/pulso-responder.js, que é o que a pessoa lê ao responder.

const PUL_ESCALA = ['Discordo totalmente', 'Discordo', 'Nem concordo nem discordo', 'Concordo', 'Concordo totalmente']
const PUL_TIPOS = { escala: 'Concordância (5 opções)', nps: 'Nota de 0 a 10', escolha: 'Escolher uma opção', texto: 'Resposta escrita' }
const PUL_MINIMO = 5   // o mesmo do banco (_pulso_liberado)

const pulNum = (v, casas = 1) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const pulSinal = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v)
const pulPct = (n, de) => de ? Math.round(n / de * 100) : 0
const pulQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const pulParticipacao = d => d.esperados ? `${pulPct(d.n, d.esperados)}% de ${d.esperados} esperadas` : 'sem número esperado'
const pulLink = d => `${location.origin}/pages/pulso-responder.html?c=${encodeURIComponent(d.token)}`

const pulSituacao = d => d.aberto ? 'aberto' : d.liberado ? 'pronto' : 'pouco'
const PUL_SITUACAO = {
  aberto: { rotulo: 'Recebendo respostas', curto: 'Abertos' },
  pronto: { rotulo: 'Com resultado', curto: 'Com resultado' },
  pouco: { rotulo: 'Encerrados sem resultado', curto: 'Sem resultado', dica: 'Menos de 5 respostas' },
}
const pulDef = {
  campos: {
    situacao: { titulo: 'Situação', valor: pulSituacao, opcoes: PUL_SITUACAO },
    papel: { titulo: 'De quem', valor: d => d.papel, opcoes: { criador: { rotulo: 'Criei' }, coeditor: { rotulo: 'Fui convidado' }, setor: { rotulo: 'Do meu setor' }, admin: { rotulo: 'De outras pessoas' } } },
    setor: { titulo: 'Setor', todos: 'Todos', valor: d => d.do_setor ? d.do_setor.sigla : '', nome: d => d.do_setor ? d.do_setor.sigla : '', sem: 'Sem setor' },
  },
  texto: d => `${d.titulo} ${d.autor || ''} ${d.do_setor ? d.do_setor.sigla : ''}`,
}

// Quem mexe no questionário: quem criou e quem foi convidado mudam tudo; o Super Admin só encerra e convida; o colega do setor só olha.
const pulMuda = d => d.papel === 'criador' || d.papel === 'coeditor'
const pulCuida = d => d.papel !== 'setor'
const pulDispersao = v => v == null ? '' : v < .8 ? 'respostas parecidas' : v <= 1.2 ? 'alguma diferença' : 'opiniões divididas'

// O que o resultado diz, igual na tela e nos arquivos. Nulo quando não há pergunta de concordância.
// 50 = "nem concordo nem discordo" na média; 60 de sintonia = o limite de "respostas parecidas".
function pulLeitura(d) {
  const g = d.geral
  if (!g || g.comprometimento == null) return null
  const alto = g.comprometimento >= 70, juntos = g.sintonia >= 60
  const titulo = `Comprometimento ${alto ? 'alto' : g.comprometimento >= 50 ? 'médio' : 'baixo'}, ${juntos ? 'e a equipe pensa parecido' : 'com visões diferentes'}`
  const texto = alto ? (juntos ? 'Preserve o que funciona e reconheça em público.' : 'As pessoas se dedicam, mas enxergam o trabalho de jeitos diferentes. Combinem as prioridades e o porquê de cada entrega.')
    : juntos ? 'As pessoas enxergam os mesmos problemas. Comecem pelo ponto mais baixo.' : 'Cada parte da equipe vive o trabalho de um jeito. Converse em grupos pequenos antes de decidir as mudanças.'
  const l = d.perguntas.filter(q => q.tipo === 'escala' && (g.por_pergunta[q.chave] || {}).n > 0).map(q => ({ tema: q.tema, invertida: q.invertida, media: g.por_pergunta[q.chave].media, ajustada: g.por_pergunta[q.chave].media_ajustada, dispersao: g.por_pergunta[q.chave].dispersao }))
  const baixa = l.length > 1 ? l.reduce((a, x) => x.ajustada < a.ajustada ? x : a) : null
  const dividida = l.length > 1 ? l.reduce((a, x) => x.dispersao > a.dispersao ? x : a) : null
  const pontos = baixa ? [`Ponto mais baixo: ${baixa.tema} (média ${pulNum(baixa.media)}${baixa.invertida ? ', e ali concordar é ruim' : ''}).`, dividida.dispersao > 1.2 ? `Opiniões mais divididas: ${dividida.tema}.` : ''].filter(Boolean).join(' ') : ''
  return { titulo, texto, pontos }
}

// Nota de 0 a 10 em três partes
const pulPartesNota = conta => { const s = (a, b) => conta.slice(a, b).reduce((x, y) => x + y, 0); return [['0 a 6', s(0, 7), 1], ['7 e 8', s(7, 9), 3], ['9 e 10', s(9, 11), 5]] }

const pulSetor = (d, chave) => {
  if (chave === '_demais') return { curto: 'Demais setores', nome: 'Setores com menos de 5 respostas, somados' }
  const s = (d.setores || []).find(x => x.chave === chave) || { chave, nome: chave }
  return { curto: chave[0] === '_' ? s.nome : chave, nome: s.nome }
}

// Pergunta de escolha sobre a própria pessoa pode apontar quem respondeu, mesmo sem nome.
const PUL_RISCO = /\b(idade|anos de|faixa et[áa]ria|sexo|g[êe]nero|ra[çc]a|etnia|cor\b|religi|estado civil|filhos|cargo|fun[çc][ãa]o|sal[áa]rio|escolaridade|tempo de (casa|servi[çc]o)|matr[íi]cula|defici[êe]ncia)/i
const pulRisco = q => q.tipo === 'escolha' && PUL_RISCO.test(`${q.texto} ${(q.opcoes || []).join(' ')}`)

if (typeof module !== 'undefined') module.exports = { PUL_ESCALA, PUL_TIPOS, pulSituacao, pulDef, pulLeitura, pulDispersao, pulPartesNota, pulSetor, pulRisco, pulNum, pulSinal }
