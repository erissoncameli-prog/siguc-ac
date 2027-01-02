// Antes de enviar para a main (o que publica o site), confere se todo módulo e toda tabela nova tem decisão no roteiro de Primeiros cadastros.
// Decisão do dono em 02/01/2027: a trava recusa o envio, não só avisa. Envio para ramo de trabalho passa sempre. Se a conferência em si falhar, deixa passar:
// o GitHub confere de novo (scripts/guardrails.sh, item 10). Guarda: tests/roteiro-decisoes.test.js
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// O comando envia para a main? `ramo` = o ramo aberto agora
export function vaiParaMain(comando, ramo) {
  // Texto citado não é envio: tira o corpo dos heredocs e as frases entre aspas (mensagem de commit, teste). O ramo entre aspas fica.
  const c = String(comando || '').replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\s|$)/g, ' $3\n').replace(/\\\r?\n/g, ' ')
    .replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, q => /\s/.test(q) ? 'X' : q)
  if (/\bgh\s+pr\s+merge\b/.test(c) || /\bgh\s+api\b[^|;&\n]*(\/pulls\/\d+\/merge\b|\/merges\b)/.test(c)) return true
  for (const [, resto] of c.matchAll(/\bgit\b(?:\s+-{1,2}\S+(?:[ =](?!push\b)[^\s-]\S*)?)*\s+push\b([^|;&\n]*)/g)) {
    const p = resto.replace(/\d?>\S*/g, ' ').replace(/['"]/g, '').trim().split(/\s+/).filter(Boolean)
    if (p.some(x => ['--dry-run', '-n'].includes(x))) continue
    if (p.some(x => ['--all', '--mirror'].includes(x))) return true
    const refs = p.filter(x => !x.startsWith('-')).slice(1)
    if (!refs.length) { if (ramo === 'main') return true; continue }
    for (const r of refs) {
      const destino = r.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, '')
      if (destino === 'main' || (!r.includes(':') && destino === 'HEAD' && ramo === 'main')) return true
    }
  }
  return false
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let t = ''
  for await (const p of process.stdin) t += p
  try {
    const comando = JSON.parse(t).tool_input?.command, raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd(), conferencia = join(raiz, 'scripts/roteiro-decisoes.js')
    if (/\bpush\b|\bmerges?\b/.test(comando || '') && existsSync(conferencia)) {
      let ramo = ''
      try { ramo = execFileSync('git', ['branch', '--show-current'], { cwd: raiz, encoding: 'utf8' }).trim() } catch { /* sem git: vale só o que está no comando */ }
      if (vaiParaMain(comando, ramo)) {
        const r = spawnSync(process.execPath, [conferencia], { cwd: raiz, encoding: 'utf8', timeout: 15000 })
        if (r.status === 1 && /^(Sem decisão|Decisão com erro)/m.test(r.stdout)) {
          console.error(`Envio para a main recusado: falta decidir o que muda em Primeiros cadastros.\n${r.stdout.trim()}`)
          process.exit(2)
        }
      }
    }
  } catch { /* a conferência não pode travar o trabalho por defeito dela */ }
}
