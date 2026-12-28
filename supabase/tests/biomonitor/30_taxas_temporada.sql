-- Taxas da temporada, filtro por praia e lote cancelado (migrations 442 e 443).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado, numa temporada só do teste.
DO $$
DECLARE
  v_chefe uuid; v_mon uuid; v_uid uuid; v_grupo uuid; t uuid := gen_random_uuid(); pa uuid; pb uuid; fe uuid; n uuid; v_lote uuid; u uuid;
  r jsonb; k jsonb; e jsonb; i int; s record; v_outro uuid;
BEGIN
  SELECT id INTO v_chefe FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY id LIMIT 1;
  SELECT id, usuario_id, grupo_id INTO v_mon, v_uid, v_grupo FROM monitores_biodiversidade WHERE usuario_id IS NOT NULL AND grupo_id IS NOT NULL AND status = 'ativo' LIMIT 1;
  SELECT id INTO pa FROM praias_monitoramento WHERE NOT experimental ORDER BY id LIMIT 1;
  SELECT id INTO pb FROM praias_monitoramento WHERE experimental ORDER BY id LIMIT 1;
  IF v_chefe IS NULL OR v_mon IS NULL OR pa IS NULL OR pb IS NULL THEN RAISE EXCEPTION 'falhou 0: falta base para o teste'; END IF;
  INSERT INTO temporadas_biomonitor (id, programa_id, nome, ano_base, data_inicio, data_fim)
    SELECT t, programa_id, 'Teste 443', 1990, '1990-07-01', '1991-02-01' FROM temporadas_biomonitor WHERE programa_id IS NOT NULL LIMIT 1;

  -- 10 ninhos de 20 ovos, achados em pa e levados para pb:
  --   1 e 2 abertos: 12 vivos, 2 mortos, 4 não nascidos (faltam 2 ovos); 3 aberto: 0 vivos, 25 contados (5 a mais)
  --   4 perdido por predação; 5 a 10 sem desfecho
  FOR i IN 1..10 LOOP
    INSERT INTO ninhos_quelonios (uuid_cliente, numero_ninho, especie, praia_id, praia_atual_id, grupo_id, temporada_id, monitor_id, data_encontro, qtd_ovos, status)
      VALUES (gen_random_uuid(), 'T443-' || i, 'tracaja', pa, pb, v_grupo, t, v_mon, '1990-08-01', 20, 'transferido') RETURNING id INTO n;
    IF i <= 2 THEN INSERT INTO eclosoes_ninho (uuid_cliente, ninho_id, monitor_id, data_nascimento, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos) VALUES (gen_random_uuid(), n, v_mon, '1990-10-05', 12, 2, 4);
      INSERT INTO solturas_filhotes (uuid_cliente, ninho_id, via_bercario, data_soltura, qtd_soltada, monitor_id) VALUES (gen_random_uuid(), n, false, '1990-10-06', 12, v_mon);
    ELSIF i = 3 THEN INSERT INTO eclosoes_ninho (uuid_cliente, ninho_id, monitor_id, data_nascimento, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos) VALUES (gen_random_uuid(), n, v_mon, '1990-10-05', 0, 5, 20);
    ELSIF i = 4 THEN INSERT INTO descartes_ovos (uuid_cliente, ninho_id, qtd, motivo, etapa, monitor_id) VALUES (gen_random_uuid(), n, 20, 'predacao', 'visita', v_mon);
      UPDATE ninhos_quelonios SET status = 'perdido' WHERE id = n;
    END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);

  -- 1. em andamento: sem taxa da temporada, conferidos certos
  r := bio_taxas_temporada(t);
  IF r->>'motivo' <> 'em_andamento' OR r->'temporada' <> 'null'::jsonb THEN RAISE EXCEPTION 'falhou 1: %', r; END IF;
  IF r->'conferidos' @> '{"ninhos":3,"com_filhote":2,"desfecho":4,"sem_desfecho":6,"incubados":65,"vivos":24}' IS NOT TRUE OR (r#>>'{conferidos,taxa_pct}')::numeric <> 36.9 THEN RAISE EXCEPTION 'falhou 2: %', r; END IF;
  IF (r->>'a_conferir')::int <> 3 THEN RAISE EXCEPTION 'falhou 3: %', r; END IF;

  -- 2. fechamento: 72 soltos no total, 2 ninhos predados. Encerrados: 6 ninhos, 120 ovos
  INSERT INTO bio_fechamentos_temporada (temporada_id, praia_id, grupo_id, data_soltura, soltos_informado, ninhos_predados_informado, metodo, lancado_por)
    VALUES (t, pb, v_grupo, '1990-10-20', 72, 2, 'teste', v_chefe) RETURNING id INTO fe;
  UPDATE ninhos_quelonios SET status = 'encerrado', fechamento_id = fe WHERE temporada_id = t AND status = 'transferido';
  r := bio_taxas_temporada(t); k := r->'temporada';
  -- 24 + 48 = 72 de 200; predados 20 + 20; gorados 28 + (120-20-48); mortos 9; diferença 4 − 5 = −1
  IF k @> '{"estimada":true,"ovos_postos":200,"filhotes":72,"filhotes_estimados":48,"perdidos":40,"goraram":80,"mortos":9,"diferenca":-1,"predados":2}' IS NOT TRUE OR (k->>'taxa_pct')::numeric <> 36 THEN RAISE EXCEPTION 'falhou 4: %', k; END IF;
  -- média 12 por ninho com filhote: 48 ÷ 12 = 4; piso 48 ÷ 20 = 3; teto 6 − 1 = 5
  IF k @> '{"com_filhote":6,"com_filhote_estimados":4,"com_filhote_min":5,"com_filhote_max":7}' IS NOT TRUE OR (k->>'nidificacao_pct')::numeric <> 60 THEN RAISE EXCEPTION 'falhou 5: %', k; END IF;

  -- 3. filtro por praia: origem e berçário dão os mesmos ninhos, e os relatórios concordam entre si
  FOREACH u IN ARRAY ARRAY[pa, pb] LOOP
    k := bio_relatorio_completo(t, p_praia_id => u)->'kpis'; e := bio_analise_detalhada(t, p_praia_id => u)->'eclosao';
    IF (k->>'taxa_eclosao_pct')::numeric <> 36.9 OR (e->>'taxa_emergencia_pct')::numeric <> 36.9 OR (k->>'total_ninhos')::int <> 10 OR (k->>'taxa_sucesso_nidificacao_pct')::numeric <> 50 THEN RAISE EXCEPTION 'falhou 6: % %', k, e; END IF;
  END LOOP;

  -- 4. recorte que corta os encerrados não inventa taxa
  UPDATE ninhos_quelonios SET especie = 'tartaruga' WHERE temporada_id = t AND numero_ninho = 'T443-10';
  r := bio_taxas_temporada(t, p_especie => 'tracaja');
  IF r->>'motivo' <> 'recorte' OR r->'temporada' <> 'null'::jsonb THEN RAISE EXCEPTION 'falhou 7: %', r; END IF;

  -- 5. quem vê: o monitor só o próprio grupo; sem vínculo, nada; anon sem EXECUTE
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  IF (bio_taxas_temporada(t, p_meu_grupo => true)->>'ninhos')::int <> 10 THEN RAISE EXCEPTION 'falhou 8'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  IF (bio_taxas_temporada(t)->>'ninhos')::int <> 0 THEN RAISE EXCEPTION 'falhou 9'; END IF;
  IF has_function_privilege('anon', 'bio_taxas_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,especie_quelonio,boolean)', 'EXECUTE')
     OR has_table_privilege('anon', 'vw_ninho_eclosao', 'SELECT') THEN RAISE EXCEPTION 'falhou 10'; END IF;

  -- 6. lote cancelado: o reenvio do celular é aceito e não muda nada; a soltura dele chega anulada
  PERFORM set_config('request.jwt.claims', '', true);
  SELECT id INTO n FROM ninhos_quelonios WHERE temporada_id = t AND numero_ninho = 'T443-1';
  INSERT INTO lotes_bercario (uuid_cliente, ninho_id, bercario_nome, data_entrada, qtd_entrada, status, monitor_id) VALUES (gen_random_uuid(), n, 'Teste', '1990-10-06', 12, 'ativo', v_mon) RETURNING id INTO v_lote;
  UPDATE lotes_bercario SET status = 'cancelado', ninho_id = NULL, grupo_id = NULL WHERE id = v_lote;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  UPDATE lotes_bercario SET status = 'soltado', ninho_id = n, monitor_id = v_mon WHERE id = v_lote RETURNING status, ninho_id, grupo_id INTO s;
  IF s.status <> 'cancelado' OR s.ninho_id IS NOT NULL OR s.grupo_id IS NOT NULL THEN RAISE EXCEPTION 'falhou 11: %', s; END IF;
  INSERT INTO solturas_filhotes (uuid_cliente, ninho_id, lote_bercario_id, via_bercario, data_soltura, qtd_soltada, monitor_id) VALUES (gen_random_uuid(), n, v_lote, true, '1990-10-20', 12, v_mon) RETURNING qtd_soltada, ninho_id, grupo_id INTO s;
  IF s.qtd_soltada <> 0 OR s.ninho_id IS NOT NULL OR s.grupo_id IS NOT NULL THEN RAISE EXCEPTION 'falhou 12: %', s; END IF;

  RAISE EXCEPTION 'TUDO CERTO (12 conferências, nada gravado)';
END $$;
