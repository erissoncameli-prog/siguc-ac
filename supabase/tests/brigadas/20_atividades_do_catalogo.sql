-- Migration 435. Produção, transação desfeita no fim (termina sempre com erro: "OK" = passou).
-- O registro com a atividade criada agora não dá para testar aqui: o Postgres só aceita o valor novo depois da gravação (ver local/rodar.sh).
DO $$
DECLARE v_b record; v_a record; v_n int := 0; v_adm uuid;
BEGIN
  SELECT b.id, b.usuario_id, b.brigada_id INTO v_b FROM brigadistas b
   WHERE b.status = 'ativo' AND b.usuario_id IS NOT NULL AND b.brigada_id IS NOT NULL LIMIT 1;
  SELECT id INTO v_adm FROM usuarios WHERE ativo AND perfil = 'super_admin' LIMIT 1;

  -- 1. pessoa da brigada envia um registro de cada atividade do catálogo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_b.usuario_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  FOR v_a IN SELECT slug, naturezas[1] AS natureza FROM atividades_campo_catalogo LOOP
    INSERT INTO registros_campo (uuid_cliente, brigadista_id, brigada_id, natureza, atividade, data_inicio, data_hora_evento)
    VALUES (gen_random_uuid(), v_b.id, v_b.brigada_id, v_a.natureza, v_a.slug::atividade_campo, current_date, now());
    v_n := v_n + 1;
  END LOOP;
  RESET ROLE;
  IF v_n < 10 THEN RAISE EXCEPTION 'falhou 1: % atividades', v_n; END IF;

  -- 2. quem administra cadastra uma atividade e o banco a libera
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO atividades_campo_catalogo (slug, label, naturezas) VALUES ('teste_435', 'Teste', ARRAY['combate']::natureza_registro[]);
  RESET ROLE;
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'atividade_campo'::regtype AND enumlabel = 'teste_435') THEN RAISE EXCEPTION 'falhou 2: não liberou'; END IF;

  -- 3. a pessoa da brigada não cadastra atividade nem chama a função
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_b.usuario_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO atividades_campo_catalogo (slug, label, naturezas) VALUES ('teste_435b', 'Teste', ARRAY['combate']::natureza_registro[]);
    RAISE EXCEPTION 'falhou 3: cadastrou';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  IF EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'atividade_campo'::regtype AND enumlabel = 'teste_435b') THEN RAISE EXCEPTION 'falhou 3: o valor ficou'; END IF;
  IF has_function_privilege('authenticated', 'trg_ativ_cat_liberar()', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 4: função aberta'; END IF;
  RAISE EXCEPTION 'OK (% atividades aceitas, nada gravado)', v_n;
END $$;
