-- Ocorrências no Mapa das UCs (migration 392). Roda em PRODUÇÃO numa transação que termina com RAISE
-- (nada fica gravado). Esperado:
--   promovida ponto:t area:t uc:t criado_por:t idempotente:t sem_perfil_recusado:t insert_mapa:t uc_do_ponto:t tecnico_outra_uc_recusado:t
DO $$
DECLARE g uuid; tec uuid; rc registros_campo%ROWTYPE; o ocorrencias%ROWTYPE; a uuid; b uuid; m uuid; quem uuid;
  semperfil boolean := false; outra boolean := false; uc1 uuid; uc2 uuid; pt geometry; achou uuid;
BEGIN
  SELECT id INTO g FROM usuarios WHERE perfil = 'gestor' AND ativo LIMIT 1;
  SELECT * INTO rc FROM registros_campo WHERE localizacao IS NOT NULL AND ocorrencia_id IS NULL AND uc_id IS NOT NULL LIMIT 1;
  UPDATE registros_campo SET area_estimada_ha = COALESCE(area_estimada_ha, 1.5) WHERE id = rc.id;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  BEGIN PERFORM promover_registro_a_ocorrencia(rc.id, 'x', 'alta'); EXCEPTION WHEN OTHERS THEN semperfil := SQLERRM LIKE 'Apenas gestor%'; END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  a := promover_registro_a_ocorrencia(rc.id, ' Teste 392 ', 'alta');
  b := promover_registro_a_ocorrencia(rc.id, 'De novo', 'alta');
  SELECT * INTO o FROM ocorrencias WHERE id = a;

  -- gravação direta do mapa, com a RLS valendo
  SELECT id, ST_PointOnSurface(geom) INTO uc1, pt FROM unidades_conservacao WHERE ativo AND geom IS NOT NULL ORDER BY codigo LIMIT 1;
  SELECT id INTO uc2 FROM unidades_conservacao WHERE ativo AND id <> uc1 LIMIT 1;
  SELECT id INTO tec FROM usuarios WHERE perfil = 'tecnico' AND ativo LIMIT 1;
  UPDATE usuarios SET uc_id = uc2 WHERE id = tec;
  SET LOCAL ROLE authenticated;
  INSERT INTO ocorrencias (uc_id, titulo, tipo, data_ocorrencia, localizacao)
    VALUES (uc1, 'Teste mapa 392', 'invasao', current_date, 'SRID=4326;POINT(-68.5 -9.5)') RETURNING id, criado_por INTO m, quem;
  SELECT e.id INTO achou FROM encontrar_uc_por_ponto(ST_Y(pt)::numeric, ST_X(pt)::numeric) e;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', tec, 'role', 'authenticated')::text, true);
  BEGIN
    INSERT INTO ocorrencias (uc_id, titulo, tipo, data_ocorrencia) VALUES (uc1, 'x', 'outro', current_date);
  EXCEPTION WHEN insufficient_privilege THEN outra := true; END;
  RESET ROLE;
  RAISE EXCEPTION 'RESULTADO promovida ponto:% area:% uc:% criado_por:% idempotente:% sem_perfil_recusado:% insert_mapa:% uc_do_ponto:% tecnico_outra_uc_recusado:%',
    ST_Equals(o.localizacao, rc.localizacao), o.area_afetada_ha IS NOT NULL, o.uc_id = rc.uc_id, o.criado_por = g, a = b, semperfil,
    m IS NOT NULL AND quem = g, achou IS NOT NULL, outra;
END $$;
