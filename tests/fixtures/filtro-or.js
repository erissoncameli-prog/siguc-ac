// Avalia, no navegador do teste, o texto de um .or(...) do PostgREST (in, eq, not.is.null, and(), or(), meta->>campo).
// Assim o teste confere o filtro que a tela manda de verdade. Operador desconhecido lança erro.
window.filtroOr = texto => {
  const partes = t => { const r = []; let n = 0, a = ''; for (const c of t) { if (c === '(') n++; if (c === ')') n--; if (c === ',' && !n) { r.push(a); a = '' } else a += c } return [...r, a] }
  const cond = t => {
    let m
    if ((m = t.match(/^and\((.*)\)$/))) { const l = partes(m[1]).map(cond); return x => l.every(f => f(x)) }
    if ((m = t.match(/^or\((.*)\)$/))) { const l = partes(m[1]).map(cond); return x => l.some(f => f(x)) }
    const ler = c => x => (c.startsWith('meta->>') ? x.meta?.[c.slice(7)] : x[c]) ?? null
    if ((m = t.match(/^([^.]+)\.in\.\((.*)\)$/))) { const l = m[2].split(','), v = ler(m[1]); return x => l.includes(v(x)) }
    if ((m = t.match(/^([^.]+)\.eq\.(.*)$/))) { const v = ler(m[1]); return x => v(x) === m[2] }
    if ((m = t.match(/^([^.]+)\.not\.is\.null$/))) { const v = ler(m[1]); return x => v(x) !== null }
    if ((m = t.match(/^([^.]+)\.is\.null$/))) { const v = ler(m[1]); return x => v(x) === null }
    throw new Error('filtro não reconhecido: ' + t)
  }
  return cond(`or(${texto})`)
}
