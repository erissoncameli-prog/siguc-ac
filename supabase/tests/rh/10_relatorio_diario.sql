-- Relatório diário dos rios conta o dia do Acre, da meia-noite à meia-noite (migration 436).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado.
DO $$
DECLARE v uuid; r record; f text := '';
BEGIN
  INSERT INTO rh_estacoes (nome, rio, cota_atencao_cm) VALUES ('Estação de teste', 'Rio de Teste 436', 150) RETURNING id INTO v;
  INSERT INTO rh_medicoes (estacao_id, data_hora, nivel_cm, chuva_mm) VALUES
    (v, '2001-03-09 23:59-05', 900, 90),   -- véspera
    (v, '2001-03-10 00:00-05', 100, 1),    -- primeiro minuto do dia
    (v, '2001-03-10 23:30-05', 160, 2),    -- noite do mesmo dia: em Londres já é dia 11
    (v, '2001-03-11 00:00-05', 800, 80);   -- dia seguinte
  SELECT * INTO r FROM rh_relatorio_diario('2001-03-10') WHERE rio = 'Rio de Teste 436';
  IF r.nivel_max_cm IS DISTINCT FROM 160 THEN f := f || format('nível máximo %s, esperado 160; ', r.nivel_max_cm); END IF;
  IF r.variacao_cm IS DISTINCT FROM 60 THEN f := f || format('variação %s, esperada 60; ', r.variacao_cm); END IF;
  IF r.chuva_total_mm IS DISTINCT FROM 3 THEN f := f || format('chuva %s, esperada 3; ', r.chuva_total_mm); END IF;
  IF r.pior_situacao IS DISTINCT FROM 'atencao' THEN f := f || format('situação %s, esperada atencao; ', r.pior_situacao); END IF;
  IF (SELECT pg_get_function_arguments('rh_relatorio_diario'::regproc)) NOT LIKE '%America/Rio_Branco%' THEN f := f || 'dia padrão não é o do Acre; '; END IF;
  IF has_function_privilege('anon', 'rh_relatorio_diario(date)', 'EXECUTE') OR NOT has_function_privilege('authenticated', 'rh_relatorio_diario(date)', 'EXECUTE') THEN f := f || 'permissão mudou; '; END IF;
  RAISE EXCEPTION '%', CASE WHEN f = '' THEN 'PASSOU (nada gravado)' ELSE 'FALHOU: ' || f END;
END $$;
