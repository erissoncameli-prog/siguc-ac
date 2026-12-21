-- 379c_car_sicar_ropa.sql — ROPA TRAT-013 com a foto diária do SICAR e o aviso de CAR novo.
-- Aplicado em produção por execute_sql em 21/12/2026 (idempotente pelo NOT LIKE).
UPDATE lgpd_tratamentos SET
  tabelas = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(tabelas || ARRAY['car_sicar_analises']) x),
  observacoes = observacoes || ' Foto diária do SICAR e aviso de CAR novo (migrations 376–379): a foto guarda só dado público do WFS (sem nome nem CPF); a análise do CAR novo compara o documento do titular DENTRO do banco (car_dados_locais) e guarda só mesmo/outro/desconhecido; aviso no sino e e-mail ao gestor da UC sem nome nem CPF/CNPJ (só código, área, município e classificação).',
  atualizado_em = now()
WHERE codigo = 'TRAT-013' AND observacoes NOT LIKE '%Foto diária do SICAR%';
