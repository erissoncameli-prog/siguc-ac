// Campanha como a view devolve (migration 414), a partir da data da coleta — para as fixtures da Água.
const { aCampanhaDaData } = require('../../js/agua-campo.js');
const MES = { primeira: '03', segunda: '06', terceira: '09', quarta: '12' };
exports.camp = (id, dia) => {
  const c = aCampanhaDaData(dia);
  return { campanha_id: id, campanha_ano: c.ano, campanha_ordem: c.ordem, campanha_mes: `${c.ano}-${MES[c.ordem]}-01`, campanha_nome: c.nome, campanha_rotulo: c.rotulo };
};
