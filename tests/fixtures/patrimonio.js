// Patrimônio: abre a página real com os dados de patrimonio.json, feitos pelas funções do banco (supabase/tests/patrimonio/local/rodar.sh --exemplo).
const fs = require('node:fs')
const path = require('node:path')
const banco = require('./banco-falso.js')
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'patrimonio.json'), 'utf8'))
const BEM = n => DADOS.gestora.dados.bens.find(b => b.codigo === 'SEMA-' + String(n).padStart(6, '0'))   // os números estão no alto de 90_exemplo.sql
const PERFIL = { gestora: 'gestor', chefia: 'chefe_departamento', tecnico: 'tecnico', fundo: 'tecnico' }

// quem: gestora | chefia | tecnico | fundo. mudar(D): mexe na cópia dos dados antes de abrir. inv: 'aberto' | 'assinatura' | 'concluido' = em que ponto está o inventário.
async function abrir(page, tela, { quem = 'gestora', mudar = () => {}, inv, ...o } = {}) {
  const D = structuredClone(DADOS), visto = quem === 'tecnico' ? 'tecnico' : 'gestora'
  if (inv) { D.inv = D.inventario[`${inv}_${visto}`]; const r = D.inventario[`${inv}_${visto}_resumo`]; if (visto === 'tecnico') D.tecnico.meus.inventarios = r; else D.gestora.dados.inventarios = r; if (tela === 'patrimonio-inventario') o.busca ??= `?inv=${D.inv.id}` }
  mudar(D)
  await banco.abrir(page, tela, { perfil: PERFIL[quem], ...o, tab: { pat: { ...D, eu: D[quem] }, ...o.tab },
    rpc: T => { const D = T.pat, fim = () => null; return {
      pat_dados: () => D.eu.dados, pat_bem: a => D.eu.detalhes[a.p_bem] || null, pat_itens: () => D.itens, pat_pessoas: () => D.pessoas, pat_meus: () => D.eu.meus,
      pat_relacao: a => D.relacao[a.p_projeto || 'tudo'], pat_documento: a => D.documentos[a.p_id] || null, pat_nota_usada: a => a.p_chave === '1'.repeat(44) ? 'SEMA-000001 a SEMA-000003' : null,
      fa_dados: () => D.fa, asl_dados: () => D.asl,
      pat_entrada: a => ({ faixa: 'SEMA-000001 a SEMA-000003', bens: [D.eu.dados.bens[0].id] }), pat_local_salvar: a => a.p_id || 'lugar-novo',
      pat_inventario: () => D.inv || null, pat_inventario_abrir: a => a.p.id, pat_inventario_lugar: () => 'lugar-novo', pat_inventario_assinar: () => true,
      // grava como o banco: devolve só o que recusou (D.recusas = { codigo: frase })
      pat_inventario_conferir: a => a.p.flatMap(l => {
        const erro = (D.recusas || {})[l.codigo], bem = D.gestora.dados.bens.find(b => b.codigo === l.codigo); if (erro) return [{ codigo: l.codigo, erro }]
        let x = D.inv.itens.find(i => i.codigo === l.codigo); if (!x) D.inv.itens.push(x = { codigo: l.codigo, bem: bem && bem.id, nome: bem ? bem.descricao : 'Bem fora da lista', esperado: false })
        Object.assign(x, { resultado: l.resultado, achado_local: l.local_id, achado_nome: (D.inv.locais.find(z => z.id === l.local_id) || {}).nome, achado_condicao: l.condicao, com_outra: l.com_outra, sem_etiqueta: l.sem_etiqueta, observacao: l.observacao, modo: l.modo, em: l.em, por: l.resultado ? D.inv.eu_nome : null }); return [] }),
      pat_inventario_achado: a => { if (a.p.retirar) D.inv.achados_sem_ficha = D.inv.achados_sem_ficha.filter(x => x.id !== a.p.id); else D.inv.achados_sem_ficha.push({ ...a.p, local: (D.inv.locais.find(z => z.id === a.p.local_id) || {}).nome, por: D.inv.eu_nome }); return null },
      ...Object.fromEntries(['entrega_fora', 'dados_pedir', 'inventario_enviar', 'inventario_editar', 'inventario_reabrir', 'inventario_cancelar', 'inventario_achado_resolver', 'entrada_nota', 'bem_editar', 'bem_anular', 'bem_guardar', 'bem_foto', 'projeto_ligar', 'projeto_desligar', 'projeto_corrigir', 'item_fechar', 'categoria_salvar', 'projeto_salvar', 'termo_criar', 'termo_decidir', 'termo_cancelar', 'devolver', 'pedir', 'pedido_resolver', 'bem_destinar', 'ocorrencia_registrar', 'ocorrencia_completar', 'ocorrencia_encerrar', 'conserto_sair', 'conserto_voltar', 'baixa_pedir', 'baixa_decidir', 'baixa_cancelar', 'bem_reaver', 'modulo_fora', 'modulo_ligar', 'modulo_desligar'].map(n => ['pat_' + n, fim])),
    } } })
}
module.exports = { ...banco, DADOS, BEM, abrir }
