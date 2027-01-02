#!/usr/bin/env bash
# ── SIGUC-AC · Guardrails estáticos ──────────────────────────────
# Inspeção rápida de código em busca de erros e falhas de segurança
# comuns neste projeto. Roda na CI (workflow qa.yml) e localmente:
#   bash scripts/guardrails.sh
#
# Falha (exit 1) apenas em violações CRÍTICAS (ex.: vazamento de chave
# de serviço no frontend). O resto é reportado como AVISO.

set -uo pipefail
cd "$(dirname "$0")/.."

vermelho() { printf '\033[31m%s\033[0m\n' "$1"; }
amarelo()  { printf '\033[33m%s\033[0m\n' "$1"; }
verde()    { printf '\033[32m%s\033[0m\n' "$1"; }

FALHAS=0
AVISOS=0

echo "── Guardrails SIGUC-AC ───────────────────────────────"

# 1. CRÍTICO: chave de SERVICE ROLE no frontend (a chave anon é pública/ok).
# Detecta o formato novo (sb_secret_) e JWTs cujo payload contenha service_role.
LEAK=0
if grep -rnoE "sb_secret_[A-Za-z0-9]+" js/ pages/ index.html 2>/dev/null; then LEAK=1; fi
while IFS= read -r jwt; do
  [ -z "$jwt" ] && continue
  payload="${jwt#*.}"; payload="${payload%%.*}"
  pad=$(( (4 - ${#payload} % 4) % 4 ))
  b64="${payload}$(printf '%*s' "$pad" '' | tr ' ' '=')"
  dec=$(printf '%s' "$b64" | tr '_-' '/+' | base64 -d 2>/dev/null)
  if printf '%s' "$dec" | grep -q "service_role"; then
    vermelho "  JWT com role=service_role embutido no frontend!"; LEAK=1
  fi
done < <(grep -rhoE "eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+" js/ pages/ index.html 2>/dev/null | sort -u)
if [ "$LEAK" -ne 0 ]; then
  vermelho "✗ CRÍTICO: chave de serviço (service_role) exposta no frontend."
  FALHAS=$((FALHAS+1))
else
  verde "✓ Nenhuma chave de serviço no frontend (anon é ok)."
fi

# 3. AVISO: políticas RLS permissivas demais em migrations
if grep -rnE "WITH CHECK \(true\)|USING \(true\)" supabase/migrations/ 2>/dev/null; then
  amarelo "⚠ AVISO: política RLS sempre-verdadeira (revisar se é intencional)."
  AVISOS=$((AVISOS+1))
fi

# 4. AVISO: funções SECURITY DEFINER sem search_path fixo na mesma migration
for f in supabase/migrations/*.sql; do
  if grep -qiE "SECURITY DEFINER" "$f" && ! grep -qiE "search_path" "$f"; then
    amarelo "⚠ AVISO: $f tem SECURITY DEFINER sem 'SET search_path'."
    AVISOS=$((AVISOS+1))
  fi
done

# 5. AVISO: CREATE TABLE sem ENABLE ROW LEVEL SECURITY no mesmo arquivo
for f in supabase/migrations/*.sql; do
  if grep -qiE "CREATE TABLE" "$f" && ! grep -qiE "ENABLE ROW LEVEL SECURITY" "$f"; then
    amarelo "⚠ AVISO: $f cria tabela(s) e não habilita RLS no mesmo arquivo."
    AVISOS=$((AVISOS+1))
  fi
done

# 6. AVISO: console.log deixado no JS de produção
N=$(grep -rnoE "console\.log" js/ pages/ 2>/dev/null | wc -l | tr -d ' ')
if [ "$N" -gt 0 ]; then
  amarelo "⚠ AVISO: $N ocorrência(s) de console.log em js/ ou pages/."
  AVISOS=$((AVISOS+1))
fi

# 7. CRÍTICO: action de workflow presa a tag/branch móvel
# O dono da action pode repontar `v4` ou `main` a qualquer momento, e o
# workflow passa a rodar código que ninguém revisou — foi assim nos
# comprometimentos do trivy-action e do kics-github-action. Todo `uses:`
# aponta para SHA de 40 caracteres, com a versão em comentário ao lado
# (é o comentário que torna o pin legível e atualizável).
# Guarda esta regra aqui, e não só no Semgrep, porque o guardrails roda
# em segundos e falha no PR que introduzir a regressão.
# Extrai a referência depois do @ e cobra 40 hexadecimais exatos — testar
# "parece um SHA?" por regex de negação erra fácil (a 1ª versão desta
# guarda não pegava `@v4`, achado rodando o contrafactual).
MOVEIS=$(grep -rnE "^[[:space:]]*(-[[:space:]]*)?uses:" .github/workflows/ 2>/dev/null \
  | sed -E 's/[[:space:]]*#.*$//' \
  | awk -F'@' 'NF>1 { ref=$NF; if (ref !~ /^[0-9a-f]{40}$/) print $0 }' || true)
if [ -n "$MOVEIS" ]; then
  echo "$MOVEIS"
  vermelho "✗ CRÍTICO: action de workflow em tag/branch móvel — pinar no SHA de 40 caracteres."
  FALHAS=$((FALHAS+1))
else
  verde "✓ Todas as actions de workflow pinadas em SHA."
fi

# 8. CRÍTICO: arquivo guardado no aparelho mudou e o contador do app não subiu (o aparelho ficaria no antigo)
if node scripts/versoes-apps.js ${GUARDA_BASE:-}; then
  verde "✓ Contadores dos apps (pwa/sw.js) acompanham os arquivos."
else
  vermelho "✗ CRÍTICO: suba o contador do app em pwa/sw.js (VERSOES)."
  FALHAS=$((FALHAS+1))
fi

# 9. CRÍTICO: PDF, Word ou Excel no repositório público. Trazem nome, assinatura e documento de pessoas, e já houve senha
# em Word na raiz (apagado em 27/12/2026). Só entram os PDFs desenhados por script e marcados como fictícios.
PDFS=$(git ls-files | grep -iE '\.(pdf|docx?|xlsx?)$' | grep -v '^tests/fixtures/laudos/laudo-ficticio-' || true)
if [ -n "$PDFS" ]; then
  echo "$PDFS"
  vermelho "✗ CRÍTICO: PDF, Word ou Excel no repositório público. Teste usa documento fictício (scripts/laudo_ficticio.py)."
  FALHAS=$((FALHAS+1))
else
  verde "✓ Nenhum PDF, Word ou Excel real no repositório."
fi

# 10. CRÍTICO: módulo ou tabela nova sem decisão no roteiro de Primeiros cadastros (docs/roteiro/decisoes.json)
if node scripts/roteiro-decisoes.js; then
  verde "✓ Todo módulo e toda tabela nova tem decisão em Primeiros cadastros."
else
  vermelho "✗ CRÍTICO: falta decidir o que muda em Primeiros cadastros (agente primeiros-cadastros)."
  FALHAS=$((FALHAS+1))
fi

echo "──────────────────────────────────────────────────────"
echo "Falhas críticas: $FALHAS | Avisos: $AVISOS"

[ "$FALHAS" -eq 0 ] || { vermelho "Guardrails: REPROVADO"; exit 1; }
verde "Guardrails: OK"
