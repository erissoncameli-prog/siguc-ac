-- Fotos e vídeos da tela de entrada (migration 431). Produção, transação desfeita no fim (o RAISE final é o "passou").
DO $$
DECLARE v_admin uuid; v_comum uuid; v_antes jsonb; v_r jsonb; v_t text;
  b constant text := 'https://atqtybcsvepdabsvgaly.supabase.co/storage/v1/object/public/tela-inicial/';
BEGIN
  SELECT id INTO v_admin FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  SELECT id INTO v_comum FROM usuarios WHERE ativo AND nivel_efetivo(id, 'configuracoes') <> 'editar' LIMIT 1;
  SELECT dados - 'tela_inicial' INTO v_antes FROM config_sistema WHERE id = 1;
  PERFORM set_config('role', 'authenticated', true);

  -- 1. quem não edita Configurações é recusado, na função e no envio do arquivo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_comum, 'role', 'authenticated')::text, true);
  BEGIN PERFORM tela_inicial_salvar('[]'); v_t := 'passou'; EXCEPTION WHEN insufficient_privilege THEN v_t := 'recusado'; END;
  IF v_t <> 'recusado' THEN RAISE EXCEPTION 'falhou 1a'; END IF;
  BEGIN INSERT INTO storage.objects (bucket_id, name) VALUES ('tela-inicial', 'teste.webp'); v_t := 'passou';
  EXCEPTION WHEN insufficient_privilege THEN v_t := 'recusado'; END;
  IF v_t <> 'recusado' THEN RAISE EXCEPTION 'falhou 1b'; END IF;

  -- 2. quem edita grava; só os campos conhecidos ficam, texto aparado, foco estranho sai
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  INSERT INTO storage.objects (bucket_id, name) VALUES ('tela-inicial', 'teste.webp');
  v_r := tela_inicial_salvar(jsonb_build_array(
    jsonb_build_object('tipo','foto','url', b||'teste.webp','legenda','  Mata  ','credito','Foto: Fulano','foco','torto','extra','x'),
    jsonb_build_object('tipo','video','url', b||'v.mp4','capa', b||'v.webp','foco','alto'),
    jsonb_build_object('tipo','foto','url','/data/tela-inicial/sagui-imperador.webp')));
  IF v_r->'itens'->0 <> jsonb_build_object('tipo','foto','url', b||'teste.webp','legenda','Mata','credito','Foto: Fulano') THEN RAISE EXCEPTION 'falhou 2a: %', v_r; END IF;
  IF v_r#>>'{itens,1,foco}' <> 'alto' OR jsonb_array_length(v_r->'itens') <> 3 THEN RAISE EXCEPTION 'falhou 2b'; END IF;
  -- as outras configurações não mudam
  IF (SELECT dados - 'tela_inicial' FROM config_sistema WHERE id = 1) <> v_antes THEN RAISE EXCEPTION 'falhou 2c'; END IF;

  -- 3. endereço de fora, tipo estranho, texto comprido e mais de 15 são recusados
  FOREACH v_t IN ARRAY ARRAY[
    '[{"tipo":"foto","url":"https://exemplo.com/a.webp"}]',
    '[{"tipo":"foto","url":"javascript:alert(1)"}]',
    '[{"tipo":"foto","url":"/data/tela-inicial/../../x.webp"}]',
    '[{"tipo":"video","url":"/data/tela-inicial/a.mp4","capa":"https://exemplo.com/a.webp"}]',
    '[{"tipo":"pagina","url":"/data/tela-inicial/a.webp"}]',
    '[{"url":"/data/tela-inicial/a.webp"}]',
    '{"a":1}',
    jsonb_build_array(jsonb_build_object('tipo','foto','url','/data/tela-inicial/a.webp','legenda',repeat('a',121)))::text,
    (SELECT jsonb_agg(jsonb_build_object('tipo','foto','url','/data/tela-inicial/a.webp')) FROM generate_series(1,16))::text]
  LOOP
    BEGIN PERFORM tela_inicial_salvar(v_t::jsonb); RAISE EXCEPTION 'falhou 3: %', left(v_t, 80);
    EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'tela: %' THEN RAISE; END IF; END;
  END LOOP;

  -- 4. lista vazia é aceita; sem login lê a lista, mas não chama a função
  v_r := tela_inicial_salvar('[]');
  IF jsonb_array_length(v_r->'itens') <> 0 THEN RAISE EXCEPTION 'falhou 4a'; END IF;
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('role', 'anon', true);
  IF (SELECT dados->'tela_inicial'->'itens' FROM config_sistema WHERE id = 1) IS NULL THEN RAISE EXCEPTION 'falhou 4b'; END IF;
  BEGIN PERFORM tela_inicial_salvar('[]'); v_t := 'passou'; EXCEPTION WHEN insufficient_privilege THEN v_t := 'recusado'; END;
  IF v_t <> 'recusado' THEN RAISE EXCEPTION 'falhou 4c'; END IF;

  RAISE EXCEPTION 'PASSOU: tela inicial, 4 blocos (transação desfeita)';
END $$;
