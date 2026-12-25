-- ASV no Mapa das UCs (migration 395). Produção, transação desfeita no fim (RAISE).
DO $$
DECLARE v_uid uuid; r jsonb; a jsonb; v_uc record; v_t timestamptz; v_id bigint;
BEGIN
  SELECT id INTO v_uid FROM usuarios WHERE ativo AND nivel_efetivo(id,'mapa') <> 'sem_acesso' LIMIT 1;
  SELECT nome, st_asgeojson(geom)::jsonb g, st_pointonsurface(geom) p INTO v_uc FROM unidades_conservacao WHERE nome = 'ARIE Japiim-Pentecoste';
  INSERT INTO sinaflor_asv (fonte_id, num_asv, status, situacao, data_validade, lat, lon, cpf_cnpj, nome_detentor, nome_imovel, municipio)
    VALUES ('teste-395', 'teste-395', 'vigente', 'Autorização Emitida', current_date - 5, st_y(v_uc.p), st_x(v_uc.p), '00000000000', 'FULANO SEGREDO', 'SITIO SEGREDO', 'CRUZEIRO DO SUL')
    RETURNING id INTO v_id;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := clock_timestamp(); r := mapa_asv();
  IF clock_timestamp() - v_t > interval '3 seconds' THEN RAISE EXCEPTION 'falhou 1: lenta %', clock_timestamp() - v_t; END IF;
  SELECT x INTO a FROM jsonb_array_elements(r->'asv') x WHERE x->>'numero' = 'teste-395';
  -- prazo encerrado = vencida; UC pelo ponto; nada de dado pessoal
  IF a->>'situacao' <> 'vencida' THEN RAISE EXCEPTION 'falhou 2: %', a; END IF;
  IF a->'ucs' <> jsonb_build_array(v_uc.nome) THEN RAISE EXCEPTION 'falhou 3: %', a; END IF;
  IF r::text ~* 'segredo|cpf|detentor|00000000000' THEN RAISE EXCEPTION 'falhou 4: dado pessoal'; END IF;
  -- a análise de área acha a ASV pelo ponto
  r := mapa_analisar_area(v_uc.g);
  SELECT x INTO a FROM jsonb_array_elements(r->'asv') x WHERE x->>'numero' = 'teste-395';
  IF a IS NULL OR a->>'situacao' <> 'Vencida' THEN RAISE EXCEPTION 'falhou 5: %', r->'asv'; END IF;

  -- API e anônimo
  PERFORM set_config('role', 'postgres', true);
  SELECT x INTO a FROM jsonb_array_elements(fn_apix_asv(st_x(v_uc.p)-.01, st_y(v_uc.p)-.01, st_x(v_uc.p)+.01, st_y(v_uc.p)+.01, null::text[])) x WHERE x->>'numero' = 'teste-395';
  IF a->>'situacao' <> 'Autorização Vencida' THEN RAISE EXCEPTION 'falhou 6: %', a; END IF;
  IF has_function_privilege('anon', 'mapa_asv()', 'execute') THEN RAISE EXCEPTION 'falhou 7'; END IF;
  RAISE EXCEPTION 'PASSOU (nada gravado)';
END $$;
