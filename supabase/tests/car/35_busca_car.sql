-- Busca de imóvel do CAR sem acento (migration 463). Produção, só leitura; o RAISE do fim desfaz tudo.
DO $$
DECLARE v_adm uuid; v_sem uuid; a int; b int; n int; v_doc text; t timestamptz; ms int;
BEGIN
  SELECT id INTO v_adm FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  SELECT (string_to_array(cpf_cnpj, ','))[2] INTO v_doc FROM car_dados_locais WHERE cpf_cnpj ~ '^\d{11},\d{11}$' LIMIT 1;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  -- 1. acento, caixa e ordem não mudam o resultado
  SELECT count(*) INTO a FROM car_buscar_local('nome', 'joao da silva');
  SELECT count(*) INTO b FROM car_buscar_local('nome', 'SILVA  João da');
  IF a = 0 OR a <> b THEN RAISE EXCEPTION 'falhou 1: % x %', a, b; END IF;
  -- 2. o que se digita é texto: % e _ não são curinga
  SELECT count(*) INTO n FROM car_buscar_local('nome', '%%%'); IF n >= 500 THEN RAISE EXCEPTION 'falhou 2a: %', n; END IF;
  SELECT count(*) INTO n FROM car_buscar_local('nome', '___'); IF n >= 500 THEN RAISE EXCEPTION 'falhou 2b: %', n; END IF;
  -- 3. curto demais e vazio não trazem a planilha
  SELECT count(*) INTO n FROM car_buscar_local('nome', 'a');  IF n <> 0 THEN RAISE EXCEPTION 'falhou 3a'; END IF;
  SELECT count(*) INTO n FROM car_buscar_local('nome', NULL); IF n <> 0 THEN RAISE EXCEPTION 'falhou 3b'; END IF;
  -- 4. o segundo dono também é achado; pedaço de documento, não
  SELECT count(*) INTO n FROM car_buscar_local('cpf', v_doc); IF n = 0 THEN RAISE EXCEPTION 'falhou 4a'; END IF;
  SELECT count(*) INTO n FROM car_buscar_local('cpf', left(v_doc, 6)); IF n <> 0 THEN RAISE EXCEPTION 'falhou 4b'; END IF;
  -- 5. teto e tempo (o limite da API é 8 s)
  t := clock_timestamp(); SELECT count(*) INTO n FROM car_buscar_local('nome', 'maria');
  ms := extract(epoch FROM clock_timestamp() - t) * 1000;
  IF n <> 500 OR ms > 4000 THEN RAISE EXCEPTION 'falhou 5: % em % ms', n, ms; END IF;
  -- 6. sem conta não passa
  IF has_function_privilege('anon', 'public.car_buscar_local(text,text)', 'execute') THEN RAISE EXCEPTION 'falhou 6a'; END IF;
  PERFORM set_config('request.jwt.claims', '{}', true);
  BEGIN PERFORM * FROM car_buscar_local('nome', 'maria'); RAISE EXCEPTION 'falhou 6b';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF; END;
  RAISE EXCEPTION 'OK busca do CAR: joao da silva %, maria em % ms', a, ms;
END $$;
