// SIGUC-AC · Lê a página HTML que o SICAR (Dataprev) devolve no lugar dos dados.
//
// O mesmo HTML traz SEMPRE os dois textos, "Acesso negado" e "Manutenção
// Temporária"; o que decide qual aparece é o <body> (data-event + data-url).
// Por isso NUNCA procurar só a palavra "manutenção": um bloqueio de verdade
// sairia como manutenção.
const EVENTO_MANUTENCAO = '20000021';

// null = não é uma página da Dataprev (dado normal ou erro do geoserver).
function lerPaginaSicar(texto) {
  const t = String(texto || '');
  if (!/^\s*<!doctype html|^\s*<html/i.test(t)) return null;
  const body = t.match(/<body\b[^>]*>/i)?.[0] || '';
  const evento = body.match(/data-event="([^"]*)"/i)?.[1] || '';
  const url = body.match(/data-url="([^"]*)"/i)?.[1] || '';

  if (evento === EVENTO_MANUTENCAO && url.includes('/manutencao')) {
    const m = t.match(/restabelecimento\s+(?:&agrave;|à)s\s+(\d{1,2}h(?:\d{2})?)\s+do\s+dia\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
    const previsao = m ? `${m[1]} de ${m[2]}` : null;
    return {
      tipo: 'manutencao', previsao,
      error: 'SICAR em manutenção pela Dataprev'
        + (previsao ? `, com previsão de volta às ${previsao}.` : ', sem previsão de volta informada.'),
    };
  }
  if (/<title>\s*Acesso Negado/i.test(t)) {
    return { tipo: 'recusado', previsao: null, error: 'O SICAR recusou a consulta (página "Acesso Negado" da Dataprev).' };
  }
  return null;
}

module.exports = { lerPaginaSicar };
