-- Fotos da temporada postas pela mesa (migrations 446 e 446b).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado, numa temporada só do teste; os
-- "arquivos" são só linhas em storage.objects, desfeitas junto.
DO $$
DECLARE
  v_chefe uuid; v_uid uuid; v_prog uuid; t uuid := gen_random_uuid(); a text[]; r jsonb; f jsonb; v_id uuid; v_erro text; i int; pa uuid;
BEGIN
  SELECT id INTO v_chefe FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY id LIMIT 1;
  SELECT usuario_id INTO v_uid FROM monitores_biodiversidade m WHERE usuario_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = m.usuario_id) LIMIT 1;
  SELECT id INTO pa FROM praias_monitoramento ORDER BY id LIMIT 1;
  SELECT programa_id INTO v_prog FROM temporadas_biomonitor WHERE programa_id IS NOT NULL LIMIT 1;
  INSERT INTO temporadas_biomonitor (id, programa_id, nome, ano_base, data_inicio, data_fim) VALUES (t, v_prog, 'Teste 446', 1990, '1990-07-01', '1991-02-01');
  FOR i IN 1..3 LOOP a := a || ('temporada/' || gen_random_uuid() || '.jpg'); END LOOP;
  INSERT INTO storage.objects (bucket_id, name, metadata) SELECT 'biomonitor-fotos', x, '{}' FROM unnest(a[1:2]) x;   -- a 3ª não chegou

  IF has_table_privilege('authenticated', 'bio_fotos_mesa', 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('anon', 'bio_fotos_mesa', 'SELECT,INSERT,UPDATE,DELETE')
    OR has_function_privilege('anon', 'bio_fotos_mesa_salvar(uuid,jsonb,uuid[])', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 1: acesso direto aberto'; END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  v_erro := NULL;
  BEGIN PERFORM bio_fotos_mesa_salvar(t, '[]'); EXCEPTION WHEN insufficient_privilege THEN v_erro := 'ok'; END;
  IF v_erro IS NULL THEN RAISE EXCEPTION 'falhou 2: monitor de campo gravou'; END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);
  PERFORM bio_fotos_mesa_salvar(t, jsonb_build_array(
    jsonb_build_object('caminho', a[1], 'etapa', 'soltura', 'data', '1990-12-17', 'lugar', ' Margem do rio ', 'legenda', 'Filhotes na água'),
    jsonb_build_object('caminho', a[2], 'etapa', 'soltura', 'data', '', 'legenda', '  ')));   -- sem data: fica por último
  r := bio_fotos_temporada(t); f := r->'fotos';
  IF r->'totais' <> '{"soltura":2}'::jsonb OR f#>>'{0,legenda}' <> 'Filhotes na água' OR f#>>'{0,lugar}' <> 'Margem do rio' OR f->1 ? 'legenda' OR f->1 ? 'data'
    OR f#>>'{0,url}' <> '/storage/v1/object/public/biomonitor-fotos/' || a[1] THEN RAISE EXCEPTION 'falhou 3: %', r; END IF;
  -- as da mesa ficam fora do teto, da ficha e dos recortes por lugar
  IF jsonb_array_length(bio_fotos_temporada(t, p_por_etapa := 1)->'fotos') <> 2 OR jsonb_array_length(bio_fotos_temporada(t, v_prog)->'fotos') <> 2 THEN RAISE EXCEPTION 'falhou 4'; END IF;
  IF jsonb_array_length(bio_fotos_temporada(t, p_praia_id := pa)->'fotos') <> 0 OR jsonb_array_length(bio_fotos_temporada(t, p_ninho_ids := ARRAY[gen_random_uuid()])->'fotos') <> 0
    OR jsonb_array_length(bio_fotos_temporada(t, gen_random_uuid())->'fotos') <> 0 THEN RAISE EXCEPTION 'falhou 5'; END IF;

  -- recusas: arquivo que não chegou, data fora da temporada, etapa estranha, caminho de fora. Nada fica pela metade.
  FOR i IN 1..4 LOOP
    v_erro := NULL;
    BEGIN
      PERFORM bio_fotos_mesa_salvar(t, jsonb_build_array(CASE i
        WHEN 1 THEN jsonb_build_object('caminho', a[3], 'etapa', 'soltura', 'data', '1990-12-17')
        WHEN 2 THEN jsonb_build_object('id', f#>>'{0,mesa}', 'etapa', 'soltura', 'data', '1992-12-17')
        WHEN 3 THEN jsonb_build_object('id', f#>>'{0,mesa}', 'etapa', 'festa', 'data', '1990-12-17')
        ELSE jsonb_build_object('id', gen_random_uuid(), 'etapa', 'soltura', 'data', '1990-12-17') END));
    EXCEPTION WHEN raise_exception THEN v_erro := SQLERRM; END;
    IF v_erro IS NULL OR v_erro !~ (ARRAY['não chegou', 'entre 01/07/1990 e 01/02/1991', 'etapa', 'já foi excluída'])[i] THEN RAISE EXCEPTION 'falhou 6.%: %', i, v_erro; END IF;
  END LOOP;

  -- corrigir uma e excluir a outra
  r := bio_fotos_mesa_salvar(t, jsonb_build_array(jsonb_build_object('id', f#>>'{0,mesa}', 'etapa', 'bercario', 'data', '1990-12-16', 'lugar', '', 'legenda', 'Outra')), ARRAY[(f#>>'{1,mesa}')::uuid]);
  IF r <> jsonb_build_object('excluidos', jsonb_build_array(a[2])) THEN RAISE EXCEPTION 'falhou 7: %', r; END IF;
  r := bio_fotos_temporada(t);
  IF r->'totais' <> '{"bercario":1}'::jsonb OR r#>>'{fotos,0,legenda}' <> 'Outra' OR r#>'{fotos,0}' ? 'lugar' THEN RAISE EXCEPTION 'falhou 8: %', r; END IF;
  IF (SELECT count(*) FROM bio_fotos_mesa WHERE temporada_id = t AND excluida_por = v_chefe) <> 1 THEN RAISE EXCEPTION 'falhou 9'; END IF;
  IF (SELECT count(*) FROM trilha_auditoria WHERE tabela = 'bio_fotos_mesa') < 4 THEN RAISE EXCEPTION 'falhou 10: trilha'; END IF;

  RAISE EXCEPTION 'TUDO CERTO (10 conferências, nada gravado)';
END $$;
