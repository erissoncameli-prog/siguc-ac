// O que as páginas abertas por QR Code, sem conta, têm em comum: Pulso da Equipe, lista de presença e ajuda da TI. Prefixo pr.
// Sem supabase-js e sem registro de uso: cada página pede ao banco só as funções públicas dela.

const prEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const prEl = document.getElementById('pr')

async function prApi(caminho, corpo) {
  const { supabaseUrl, supabaseKey } = await loadEnv()
  const r = await fetch(supabaseUrl + '/rest/v1/' + caminho, { method: corpo ? 'POST' : 'GET', headers: { apikey: supabaseKey, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) })
  const t = await r.text(), d = t ? JSON.parse(t) : null   // função que não devolve nada responde vazio
  if (!r.ok) throw Object.assign(new Error(d.message || 'erro'), { dica: d.hint, doBanco: !!d.code })
  return d
}

function prFim(titulo, texto, botao) {
  prEl.innerHTML = `<section class="pr-cartao pr-fim"><h1 tabindex="-1">${prEsc(titulo)}</h1><p>${prEsc(texto)}</p>${botao ? `<button type="button" class="btn btn-primary" data-de-novo>${prEsc(botao)}</button>` : ''}</section>`
  prEl.querySelector('h1').focus()
}

// Logos de Configurações › Logos. Sem elas a página funciona igual.
prApi('config_sistema?select=dados&id=eq.1').then(d => logosJustas(d[0]?.dados?.logos)).then(l => {
  const e = document.getElementById('pr-logos')
  if (l.length) { e.innerHTML = l.map(x => `<img src="${prEsc(x.src)}" alt="${prEsc(x.nome)}">`).join(''); e.hidden = false }
}).catch(() => {})
