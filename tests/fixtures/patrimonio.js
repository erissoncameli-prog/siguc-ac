// Patrimônio: abre a página real com os dados de patrimonio.json, feitos pelas funções do banco (supabase/tests/patrimonio/local/rodar.sh --exemplo).
const fs = require('node:fs')
const path = require('node:path')
const banco = require('./banco-falso.js')
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'patrimonio.json'), 'utf8'))
const BEM = n => DADOS.gestora.dados.bens.find(b => b.codigo === 'SEMA-' + String(n).padStart(6, '0'))   // os números estão no alto de 90_exemplo.sql
const PERFIL = { gestora: 'gestor', chefia: 'chefe_departamento', tecnico: 'tecnico', fundo: 'tecnico' }

// quem: gestora | chefia | tecnico | fundo. mudar(D): mexe na cópia dos dados antes de abrir.
async function abrir(page, tela, { quem = 'gestora', mudar = () => {}, ...o } = {}) {
  const D = structuredClone(DADOS)
  mudar(D)
  await banco.abrir(page, tela, { perfil: PERFIL[quem], ...o, tab: { pat: { ...D, eu: D[quem] }, ...o.tab },
    rpc: T => { const D = T.pat, fim = () => null; return {
      pat_dados: () => D.eu.dados, pat_bem: a => D.eu.detalhes[a.p_bem] || null, pat_itens: () => D.itens, pat_pessoas: () => D.pessoas, pat_meus: () => D.eu.meus,
      pat_relacao: a => D.relacao[a.p_projeto || 'tudo'], pat_documento: a => D.documentos[a.p_id] || null, pat_nota_usada: a => a.p_chave === '1'.repeat(44) ? 'SEMA-000001 a SEMA-000003' : null,
      fa_dados: () => D.fa, asl_dados: () => D.asl,
      pat_entrada: a => ({ faixa: 'SEMA-000001 a SEMA-000003', bens: [D.eu.dados.bens[0].id] }), pat_local_salvar: a => a.p_id || 'lugar-novo',
      ...Object.fromEntries(['entrada_nota', 'bem_editar', 'bem_anular', 'bem_guardar', 'bem_foto', 'projeto_ligar', 'projeto_desligar', 'projeto_corrigir', 'item_fechar', 'categoria_salvar', 'projeto_salvar', 'termo_criar', 'termo_decidir', 'termo_cancelar', 'devolver', 'pedir', 'pedido_resolver', 'bem_destinar', 'ocorrencia_registrar', 'ocorrencia_completar', 'ocorrencia_encerrar', 'conserto_sair', 'conserto_voltar', 'baixa_pedir', 'baixa_decidir', 'baixa_cancelar', 'bem_reaver', 'modulo_fora', 'modulo_ligar', 'modulo_desligar'].map(n => ['pat_' + n, fim])),
    } } })
}
module.exports = { ...banco, DADOS, BEM, abrir }
