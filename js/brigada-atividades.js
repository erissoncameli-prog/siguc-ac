// Nome das atividades do registro de campo, para as telas que leem registros (Validação de Campo, Relatórios das Brigadas e Mapa das UCs).
// Quem manda é o cadastro (Administrar Brigadas, aba "Atividades do app"); a lista abaixo é só a reserva para quando a consulta não responde.
const BRIG_ATIVIDADE = {
  fogo: 'Combate a fogo', limpeza: 'Limpeza / aceiro', queima_controlada: 'Queima controlada', plantio: 'Plantio', educacao_ambiental: 'Educação ambiental',
  reconhecimento: 'Reconhecimento', primeiros_socorros: 'Primeiros socorros', fiscalizacao: 'Fiscalização', avaliacao_dano: 'Avaliação de dano', outro: 'Outro',
}
const brigAtividade = slug => BRIG_ATIVIDADE[slug] || slug || '—'
// Inclui as desativadas: registro antigo nunca sai com o código no lugar do nome.
async function brigAtividadesCarregar() {
  const { data } = await db.from('atividades_campo_catalogo').select('slug,label')
  ;(data || []).forEach(a => { BRIG_ATIVIDADE[a.slug] = a.label })
}
