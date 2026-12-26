// ── Frota — cupom fiscal: o que o QR conta (usado no app e na mesa) ───────────────────────
// A chave de 44 caracteres diz quem vendeu, o mês, a série e o número da nota. Ela é única: chave repetida é o mesmo cupom.
// O QR da NFC-e traz a chave no endereço da consulta (?p=chave|2|1|… ou |3|1; as antigas, ?chNFe=chave). A NF-e em papel
// A4 traz a mesma chave no código de barras. Litros e preço não vêm no QR; o total só vem na nota emitida sem internet.
// Regra da chave: Manual de Orientação do Contribuinte (NF-e/NFC-e). O CNPJ pode ter letras desde 2026: letra vale código − 48.

function fcuChaveOk(c) {
  if (!/^\d{6}[0-9A-Z]{12}\d{26}$/.test(c || '')) return false
  let soma = 0, peso = 2
  for (let i = 42; i >= 0; i--) { soma += (c.charCodeAt(i) - 48) * peso; peso = peso === 9 ? 2 : peso + 1 }
  const r = soma % 11
  return Number(c[43]) === (r < 2 ? 0 : 11 - r)
}

// → { chave, qr, numero, serie, cnpj, ano, mes, total } ou null
function fcuLer(texto) {
  const t = String(texto || '').trim()
  const chave = (t.toUpperCase().match(/[0-9A-Z]{44,}/g) || []).map(x => x.slice(0, 44)).find(fcuChaveOk)
  if (!chave) return null
  const p = (t.match(/[?&]p=([^&]+)/i) || [])[1], partes = p ? decodeURIComponent(p).split('|') : []
  // Emitida sem internet: chave|versão|ambiente|dia|total|…
  const total = partes.length >= 7 && /^\d{1,2}$/.test(partes[3]) && /^\d+\.\d{2}$/.test(partes[4]) ? Number(partes[4]) : null
  return { chave, qr: /^https?:\/\//i.test(t) && t.length <= 600 ? t : null, total, ...fcuDaChave(chave) }
}
function fcuDaChave(c) {
  return { ano: 2000 + Number(c.slice(2, 4)), mes: Number(c.slice(4, 6)), cnpj: c.slice(6, 20), serie: Number(c.slice(22, 25)), numero: Number(c.slice(25, 34)) }
}
const fcuCnpj = c => /^[0-9A-Z]{14}$/.test(c || '') ? c.replace(/^(..)(...)(...)(....)(..)$/, '$1.$2.$3/$4-$5') : ''
const FCU_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
// O cupom é de outro mês? (na virada do mês, quem abastece no dia 1º pode ter nota do dia anterior)
function fcuOutroMes(cupom, quando) {
  const d = new Date(quando), v = new Date(d.getTime() - 86400000)
  return ![d, v].some(x => x.getFullYear() === cupom.ano && x.getMonth() + 1 === cupom.mes)
}
// O endereço vem de um papel: só vira link se for de um governo.
function fcuLinkSefaz(qr) {
  try { const u = new URL(qr); return /^https?:$/.test(u.protocol) && /\.gov\.br$/i.test(u.hostname) ? u.href : null } catch (_) { return null }
}

// ── Postos usados há pouco ──
// Primeiro os da própria pessoa, depois os da frota. Mesmo posto = mesmo CNPJ, ou o mesmo nome sem ligar para acento e maiúscula.
const fcuNome = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/^(auto )?posto /, '').trim()
function fcuPostos(meus, daFrota, max = 4) {
  const lista = [], nomes = new Set(), cnpjs = new Set()
  ;(meus || []).map(a => ({ nome: a.posto_nome, cnpj: a.posto_cnpj })).concat(daFrota || []).forEach(p => {
    const n = fcuNome(p.nome)
    if (!n || nomes.has(n) || (p.cnpj && cnpjs.has(p.cnpj))) return
    nomes.add(n); if (p.cnpj) cnpjs.add(p.cnpj)
    lista.push({ nome: String(p.nome).trim(), cnpj: p.cnpj || null })
  })
  return max ? lista.slice(0, max) : lista
}

const fcuPostoDoCnpj = (cnpj, meus, daFrota) => fcuPostos([], (meus || []).map(a => ({ nome: a.posto_nome, cnpj: a.posto_cnpj })).concat(daFrota || []).filter(p => p.cnpj === cnpj), 1)[0] || null

if (typeof module !== 'undefined') module.exports = { fcuPostoDoCnpj, fcuChaveOk, fcuLer, fcuDaChave, fcuCnpj, fcuOutroMes, fcuLinkSefaz, fcuPostos, fcuNome }
