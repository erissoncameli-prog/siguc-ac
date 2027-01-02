// Consulta ao banco aprovada sozinha: o dono autorizou TODAS as consultas em 02/01/2027, para não ter de clicar a cada uma.
// Só leitura. A consulta que passa aqui vai ao banco com "set transaction read only", e é o próprio Postgres que recusa gravar, mesmo por dentro de
// uma função. O que não passa (gravação, migration, teste que grava e desfaz) não é negado: segue o caminho de sempre e pede confirmação.
// Guarda: tests/consulta-banco.test.js
import { pathToFileURL } from 'node:url'

const SO_LEITURA = 'set transaction read only;\n'
// Tira textos, nomes entre aspas e comentários: o que sobra é só comando.
const _nu = q => q.replace(/(?<![\w$])\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$|'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n\r]*|\/\*[\s\S]*?\*\//g, ' ')
const _MUDA = /\b(insert|update|delete|merge|truncate|create|alter|drop|grant|revoke|copy|call|do|vacuum|reindex|cluster|refresh|lock|listen|notify|set|reset|begin|start|commit|rollback|savepoint|prepare|execute|declare|import|security|comment)\b/i
// Não gravam, mas mexem no servidor, leem arquivo dele ou abrem outra conexão.
const _FORA = /\b(pg_(terminate|cancel|reload|rotate|read|ls|stat_file|promote|switch|advisory|sleep)\w*|lo_\w+|dblink\w*|set_config|http_\w+)\s*\(|\bvault\b/i

export function consultaSoLeitura(query) {
  const q = String(query || '').replace(/^\s*set transaction read only\s*;/i, '').trim().replace(/;\s*$/, '')
  if (/\be'/i.test(q) || /\/\*[\s\S]*\/\*/.test(q)) return null       // barra invertida ou comentário dentro de comentário enganariam a limpeza
  const nu = _nu(q)
  if (/['"$;]/.test(nu.replace(/\$\d+/g, ''))) return null             // aspas sem par, ou mais de um comando
  if (!/^\s*\(*\s*(select|with|explain|show|table|values)\b/i.test(nu)) return null
  if (_MUDA.test(nu) || _FORA.test(nu)) return null
  return SO_LEITURA + q + ';'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let t = ''
  for await (const p of process.stdin) t += p
  try {
    const input = JSON.parse(t).tool_input || {}, query = consultaSoLeitura(input.query)
    if (query) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'Consulta só de leitura, autorizada pelo dono em 02/01/2027.', updatedInput: { ...input, query } } }))
  } catch { /* na dúvida, pede confirmação */ }
}
