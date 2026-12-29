// Organograma: os setores vêm da migration 462 (portaria pública); pessoas, chefias e fotos são inventadas.
const fs = require('node:fs'), path = require('node:path')
const B = require('./banco-falso.js')
const C = require('./cadastros.js')
const sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/465_organograma.sql'), 'utf8')
const TEXTOS = Object.fromEntries([...sql.matchAll(/^ {2}\('([^']+)', '((?:[^']|'')+)', (?:NULL|'([^']+)')\)/gm)].map(m => [m[1], { texto: m[2].replace(/''/g, "'"), fonte: m[3] || null }]))
const NOMES = ['Ana Prado', "Beto D'Ávila", 'Carla Nunes', 'Davi Rocha', 'Elisa Moura', 'Fábio Teles', 'Gilda Barros', 'Hugo Lemos', 'Iara Farias', 'João Viana', 'Lia Queiroz', 'Maria Aparecida Vasconcelos de Albuquerque', 'Nei Reis', 'Olga Dias', 'Paulo Sá', 'Rita Uchôa']
// [sigla, titular, equipe, substituto]
const ONDE = [['SEMA', 0], ['DIMA', 1, [10]], ['DEUC', 2, [3, 11, 4, 5, 6]], ['DERHQA', 7, [8]], ['CBIO', 9, [12], 13], ['NUPEC', 14], ['DAF', null, [15]]]
function dados({ adm = false, chefia = [] } = {}) {
  const id = s => 'x-' + s, linhas = Object.fromEntries(ONDE.map(l => [l[0], l]))
  const pessoas = NOMES.map((nome, i) => ({ id: i === 3 ? B.EU : 'p' + i, nome, cargo: i % 3 ? 'Bióloga' : null, foto: i % 4 === 1 ? B.foto('p' + i).replace('fotos-teste', 'avatares') : null,
    setores: ONDE.filter(l => l[1] === i || (l[2] || []).includes(i)).map(l => id(l[0])) }))
  const quem = i => i == null ? null : pessoas[i].id
  const base = C.sema().setores.map(s => s.tipo === 'assessoria' && s.pai_id === id('SEMA') ? { ...s, pai_id: id('GABIN') } : s),   // a 463 pôs as assessorias no Gabinete
     pai = Object.fromEntries(base.map(s => [s.id, s.pai_id]))
  const sob = s => { for (let x = s.id; x; x = pai[x]) if (chefia.includes(x)) return true; return false }
  const setores = base.map(s => {
    const l = linhas[s.sigla] || [], t = TEXTOS[s.sigla], aprova = adm || sob(s)
    return { id: s.id, sigla: s.sigla, nome: s.nome, tipo: s.tipo, pai: s.pai_id, agrupa: ['GABIN', 'COORD/CIGMA', 'OUV', 'REGAR', 'SIMAMC', 'FEMAF', 'CEMAF'].includes(s.sigla), titular: quem(l[1]), substituto: quem(l[3]), ate: l[3] ? B.dia(5) : null, aprova,
      funcao: t && (t.fonte || aprova) ? t.texto : null, fonte: t ? t.fonte : null, rascunho: !!(aprova && t && !t.fonte), versao: aprova && t ? '2026-12-29T12:00:00.123456+00:00' : null }
  })
  return { pode_editar: adm, setores, pessoas, sem_setor: adm ? 4 : null }
}
const rpc = T => ({
  organograma_dados: () => T.org[0],
  organograma_funcao_salvar: a => { const s = T.org[0].setores.find(x => x.id === a.p_unidade); if (s.funcao !== a.p_texto) s.fonte = null; s.funcao = a.p_texto; s.rascunho = !a.p_aprovar; s.versao = 'v2'; return null },
})
// quem: tecnico (só vê), chefe (chefia do DEUC) ou super_admin
const abrir = (page, { quem = 'super_admin', d, ...op } = {}) => B.abrir(page, 'organograma', { perfil: quem === 'chefe' ? 'gestor' : quem, rpc, ...op, tab: { org: [d || dados({ adm: quem === 'super_admin', chefia: quem === 'chefe' ? ['x-DEUC'] : [] })] } })
module.exports = { ...B, dados, abrir, rpc, TEXTOS }
