// Aplica no Supabase Auth os modelos de e-mail de supabase/templates/ (assunto = <title> do arquivo).
//   node scripts/auth-emails.mjs --conferir   só confere os arquivos, sem rede
//   node scripts/auth-emails.mjs              confere, grava e lê de volta
// Roda no GitHub (.github/workflows/auth-emails.yml) com o SUPABASE_ACCESS_TOKEN do deploy.
// O registro do GitHub é público: nunca imprimir a configuração do Auth, só o que este arquivo gravou.
import { readFileSync } from 'node:fs'

const REF = process.env.SUPABASE_REF || 'atqtybcsvepdabsvgaly'
const MODELOS = [{ tipo: 'recovery', arquivo: 'nova-senha.html', exige: ['ConfirmationURL', 'Email'] }]
const VARIAVEIS = ['ConfirmationURL', 'Token', 'TokenHash', 'SiteURL', 'Email', 'NewEmail', 'RedirectTo']

const parar = msg => { console.error('✗ ' + msg); process.exit(1) }
const igual = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim() === String(b ?? '').replace(/\s+/g, ' ').trim()

function ler({ arquivo, exige }) {
  const html = readFileSync(new URL('../supabase/templates/' + arquivo, import.meta.url), 'utf8')
  const assunto = html.match(/<title>([^<]+)<\/title>/)?.[1].trim()
  if (!assunto) parar(`${arquivo}: falta o <title>, que é o assunto do e-mail.`)
  const usadas = [...html.matchAll(/\{\{([^}]*)\}\}/g)].map(m => m[1].trim())
  const errada = usadas.find(v => !VARIAVEIS.includes(v.replace(/^\./, '')) || !v.startsWith('.'))
  if (errada !== undefined) parar(`${arquivo}: "{{ ${errada} }}" não é variável do Supabase.`)
  if ((html.match(/\{\{/g) || []).length !== usadas.length) parar(`${arquivo}: chaves "{{" sem fechar.`)
  const falta = exige.find(v => !usadas.includes('.' + v))
  if (falta) parar(`${arquivo}: falta {{ .${falta} }}.`)
  if (/<script|<style|\ssrc=/i.test(html)) parar(`${arquivo}: sem script, <style> nem arquivo externo (o leitor de e-mail bloqueia).`)
  return { assunto, html }
}

const campos = {}
for (const m of MODELOS) {
  const { assunto, html } = ler(m)
  campos[`mailer_subjects_${m.tipo}`] = assunto
  campos[`mailer_templates_${m.tipo}_content`] = html
  console.log(`✓ ${m.arquivo}: "${assunto}", ${html.length} caracteres`)
}
if (process.argv.includes('--conferir')) process.exit(0)

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) parar('Falta SUPABASE_ACCESS_TOKEN.')
async function api(metodo, corpo) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/config/auth`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(30000),
  })
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) parar(`${metodo}: resposta ${r.status}. ${String(dados.message || '').slice(0, 300)}`)
  return dados
}

const antes = await api('GET')
const mudou = Object.keys(campos).filter(c => !igual(antes[c], campos[c]))
if (!mudou.length) { console.log('Nada a mudar: o Supabase já está com estes modelos.'); process.exit(0) }
await api('PATCH', campos)
const depois = await api('GET')
const erradas = Object.keys(campos).filter(c => !igual(depois[c], campos[c]))
if (erradas.length) parar('Gravou, mas voltou diferente: ' + erradas.join(', '))
// O PATCH só pode mexer nos campos enviados: qualquer outro que mude aparece pelo NOME, sem o valor
const outros = Object.keys(antes).filter(c => !(c in campos) && JSON.stringify(antes[c]) !== JSON.stringify(depois[c]))
if (outros.length) console.log('::warning::Outros campos mudaram junto, conferir no painel: ' + outros.join(', '))
console.log('Gravado e conferido: ' + mudou.join(', '))
