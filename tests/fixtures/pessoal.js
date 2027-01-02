// Quadro de pessoal sobre o banco falso. Dados INVENTADOS, tirados do banco local: bash supabase/tests/pessoal/local/rodar.sh --exemplo
const B = require('./banco-falso.js')
const DADOS = require('./pessoal.json')
const copia = x => JSON.parse(JSON.stringify(x))
// visao: admin (Super Admin) | digep (quem cuida) | diretora
// simbolos: troca linhas da tabela da lei (s => campos novos, ou nada)
const tab = (visao = 'admin', simbolos) => { const v = copia(DADOS[visao]); if (simbolos) v.quadro.simbolos.forEach(s => Object.assign(s, simbolos(s))); return ({ v: [v], perms: [{ chave: 'pessoal', nivel: visao === 'diretora' ? 'visualizar' : 'editar' }, { chave: 'organograma', nivel: 'visualizar' }] }) }
const rpc = T => {
  const v = T.v[0], pessoa = id => v.quadro.pessoas.find(p => p.id === id || p.usuario_id === id), ficha = id => { const p = pessoa(id); return p && v.fichas[p.id] }
  return {
    pessoal_quadro: () => v.quadro, pessoal_contratos: () => v.contratos, pessoal_ficha: a => ficha(a.p_id) || null, pessoal_minha: () => (T.minha || [])[0] || null,
    pessoal_relatorio: () => v.relatorio, pessoal_exportar: a => ({ pessoas: v.linhas.length, linhas: a.p_formato === 'xlsx' ? v.linhas : null }),
    pessoal_salvar: a => { const p = a.p, x = p.id && pessoa(p.id); if (x) { Object.assign(x, p); Object.assign(v.fichas[x.id], p, p.cpf ? { cpf: '***.456.789-**' } : {}); return x.id }
      const n = { conta_ativa: false, usuario_id: null, ativo: true, tipo: null, chefias: [], falta: [{ c: 'vinculo', t: 'Falta o vínculo' }], foto: null, setores: [p.unidade_id], parecida: null, texto: null, saiu_em: null, tem_cpf: !!p.cpf, ...p, id: 'nova1' }; delete n.cpf
      v.quadro.pessoas.push(n); v.fichas.nova1 = { ...n, cpf: p.cpf ? '***.456.789-**' : null, vinculo: null, anteriores: [], chefias: [], comissoes: [], gratificacoes: [], terminadas: [], acessos: [] }; return 'nova1' },
    pessoal_vinculo: a => { const x = pessoa(a.p.servidor); if (x) { x.tipo = a.p.tipo; x.falta = x.falta.filter(f => !['vinculo', 'dados', 'prazo'].includes(f.c)); v.fichas[x.id].falta = x.falta } return 'vin1' },
    pessoal_funcao: a => { const x = pessoa(a.p.servidor); x.falta = x.falta.filter(f => f.c !== 'portaria'); v.fichas[x.id].falta = x.falta; return 'fun1' }, pessoal_gratificacao_fim: () => null,
    pessoal_arquivo: () => 'x/00000000-0000-0000-0000-0000000000aa.pdf',
    pessoal_saiu: a => { const x = pessoa(a.p_id); x.ativo = false; x.falta = x.conta_ativa ? [{ c: 'saida', t: 'Saiu, mas a conta no Sigabio continua ativa' }] : []; Object.assign(v.fichas[x.id], { ativo: false, falta: x.falta, vinculo: null, saiu_em: a.p_dia, saiu_motivo: a.p_motivo }); return { foto: null, conta_ativa: x.conta_ativa } },
    pessoal_voltou: a => { const x = pessoa(a.p_id); x.ativo = true; v.fichas[x.id].ativo = true; return null }, pessoal_importar: () => ({ novos: 1, atualizados: 1, vinculos: 1 }),
    pessoal_cadastrador: a => { const q = v.quadro; if (a.p_cuida) q.cadastradores.push({ id: a.p_usuario, nome: (q.do_setor.find(x => x[0] === a.p_usuario) || [])[1], desde: '2026-12-16T12:00:00Z', vale: true }); else q.cadastradores = q.cadastradores.filter(c => c.id !== a.p_usuario); return null },
    pessoal_importar_contratos: a => { a.p.forEach((c, i) => { const n = { cnpj: null, objeto: null, processo: null, encerrado_em: null, ...c, id: 'imp' + i, postos: c.postos.map((p, k) => ({ jornada: null, ativo: true, valor_desde: c.inicio, valores: [], gente: [], ...p, id: `imp${i}-${k}` })) }; v.contratos = v.contratos.filter(x => x.numero !== c.numero).concat(n) }); return { contratos: a.p.length } },
    pessoal_simbolos: a => { a.p.linhas.forEach(l => { const s = v.quadro.simbolos.find(x => x.codigo === l.codigo); if (s) Object.assign(s, { valor: l.valor, conferido: a.p.conferido, fonte: a.p.fonte }); else v.quadro.simbolos.push({ quem: null, desde: a.p.desde, conferido: a.p.conferido, fonte: a.p.fonte, ...l, codigo: l.codigo.toUpperCase() }) }); return a.p.linhas.length },
    pessoal_contrato: a => a.p.id || 'con1', pessoal_posto: a => a.p.id || 'pos1', pessoal_posto_valor: () => null, pessoal_trocar_contrato: () => 1,
    servidor_foto: () => null, servidor_conta: () => null, admin_atualizar_foto_usuario: a => a.p_url,
  }
}
const abrir = (page, { visao = 'admin', busca = '', minha, simbolos, ...op } = {}) => B.abrir(page, 'quadro-pessoal', { rpc, fontes: { minhas_permissoes: 'perms' }, perfil: visao === 'admin' ? 'super_admin' : visao === 'diretora' ? 'gestor' : 'tecnico', busca, ...op, tab: { ...tab(visao, simbolos), ...op.tab } })
module.exports = { ...B, DADOS, abrir, abrir2: B.abrir, rpc, tab }
