-- Fotos nos relatórios (migration 445).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado, numa temporada só do teste; os
-- "arquivos" são só linhas em storage.objects, desfeitas junto.
DO $$
DECLARE
  v_chefe uuid; v_mon uuid; v_uid uuid; v_grupo uuid; t uuid := gen_random_uuid(); pa uuid; n uuid[] := '{}'; x uuid; l uuid; i int; r jsonb; f jsonb;
  base text := 'https://exemplo.invalid/storage/v1/object/public/biomonitor-fotos/';
BEGIN
  SELECT id INTO v_chefe FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY id LIMIT 1;
  SELECT id, usuario_id, grupo_id INTO v_mon, v_uid, v_grupo FROM monitores_biodiversidade m WHERE usuario_id IS NOT NULL AND grupo_id IS NOT NULL AND status = 'ativo'
    AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = m.usuario_id) LIMIT 1;
  SELECT id INTO pa FROM praias_monitoramento ORDER BY id LIMIT 1;
  IF v_chefe IS NULL OR v_mon IS NULL OR pa IS NULL THEN RAISE EXCEPTION 'falhou 0: falta base para o teste'; END IF;
  INSERT INTO temporadas_biomonitor (id, programa_id, nome, ano_base, data_inicio, data_fim)
    SELECT t, programa_id, 'Teste 445', 1990, '1990-07-01', '1991-02-01' FROM temporadas_biomonitor WHERE programa_id IS NOT NULL LIMIT 1;

  -- 3 ninhos: cada um com foto própria do nascimento e a MESMA foto de soltura guardada em 3 arquivos
  FOR i IN 1..3 LOOP
    INSERT INTO storage.objects (bucket_id, name, metadata) VALUES
      ('biomonitor-fotos', 'teste445/ecl_' || i || '.jpg', jsonb_build_object('eTag', 'ecl' || i)), ('biomonitor-fotos', 'teste445/sol_' || i || '.jpg', '{"eTag":"igual"}');
    INSERT INTO ninhos_quelonios (uuid_cliente, numero_ninho, especie, praia_id, grupo_id, temporada_id, monitor_id, data_encontro, qtd_ovos, status, foto_urls)
      VALUES (gen_random_uuid(), 'T445-' || i, 'tracaja', pa, v_grupo, t, v_mon, '1990-08-01', 20, 'transferido', ARRAY[base || 'teste445/nao_existe_' || i || '.jpg']) RETURNING id INTO x;
    n := n || x;
    INSERT INTO eclosoes_ninho (uuid_cliente, ninho_id, monitor_id, data_nascimento, filhotes_vivos, filhotes_mortos, ovos_nao_nascidos, foto_urls)
      VALUES (gen_random_uuid(), x, v_mon, date '1990-10-04' + i, 10 + i, 0, 5, ARRAY[base || 'teste445/ecl_' || i || '.jpg?t=1']);
    INSERT INTO lotes_bercario (uuid_cliente, ninho_id, bercario_nome, data_entrada, qtd_entrada, status, monitor_id) VALUES (gen_random_uuid(), x, 'Teste', '1990-10-06', 10, 'ativo', v_mon) RETURNING id INTO l;
    INSERT INTO solturas_filhotes (uuid_cliente, ninho_id, lote_bercario_id, via_bercario, data_soltura, qtd_soltada, mortalidade, local_descricao, monitor_id, foto_urls)
      VALUES (gen_random_uuid(), x, l, true, '1990-12-17', 10, 0, 'Margem do rio', v_mon, ARRAY[base || 'teste445/sol_' || i || '.jpg']);
  END LOOP;

  -- quem não vê o módulo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  IF bio_fotos_temporada(t) IS NOT NULL THEN RAISE EXCEPTION 'falhou 1: monitor de campo leu as fotos da mesa'; END IF;
  IF has_function_privilege('anon', 'bio_fotos_temporada(uuid,uuid,uuid,uuid,tipo_localizacao_praia,uuid[],integer)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 2'; END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  r := bio_fotos_temporada(t); f := r->'fotos';
  IF r->'totais' <> '{"nascimento":3,"soltura":1}'::jsonb THEN RAISE EXCEPTION 'falhou 3 (repetida ou arquivo que não existe): %', r->'totais'; END IF;
  IF f#>>'{0,ninho}' <> 'T445-1' OR f#>>'{0,filhotes}' <> '11' OR f#>>'{0,data}' <> '1990-10-05' OR f#>'{0,ninhos}' IS NOT NULL THEN RAISE EXCEPTION 'falhou 4: %', f->0; END IF;
  IF f#>>'{3,etapa}' <> 'soltura' OR f#>>'{3,registros}' <> '3' OR f->3 ? 'ninho' OR f->3 ? 'filhotes' OR f#>>'{3,lugar}' <> 'Margem do rio' THEN RAISE EXCEPTION 'falhou 5: %', f->3; END IF;
  -- teto por etapa: espalhado, e o total continua dito
  r := bio_fotos_temporada(t, p_por_etapa := 2);
  IF jsonb_array_length(r->'fotos') <> 3 OR r#>>'{totais,nascimento}' <> '3' THEN RAISE EXCEPTION 'falhou 6: %', r; END IF;
  -- ficha: só os ninhos pedidos, e de quais é cada foto
  r := bio_fotos_temporada(p_ninho_ids := n[1:2]); f := r->'fotos';
  IF jsonb_array_length(f) <> 3 OR jsonb_array_length(f#>'{2,ninhos}') <> 2 OR f#>>'{0,ninhos,0}' <> n[1]::text THEN RAISE EXCEPTION 'falhou 7: %', f; END IF;
  -- filtro de outra temporada e lote cancelado
  IF bio_fotos_temporada(gen_random_uuid()) <> '{"fotos":[],"totais":{}}'::jsonb THEN RAISE EXCEPTION 'falhou 8'; END IF;
  UPDATE lotes_bercario SET status = 'cancelado' WHERE ninho_id = ANY (n);
  IF bio_fotos_temporada(t)->'totais' ? 'soltura' THEN RAISE EXCEPTION 'falhou 9: soltura de lote cancelado'; END IF;

  RAISE EXCEPTION 'TUDO CERTO (9 conferências, nada gravado)';
END $$;
