-- Devolução de equipamento respeita manutenção, baixa e outra cautela (migration 432).
-- Roda em PRODUÇÃO numa transação que termina com RAISE: nada fica gravado. Dado inventado.
DO $$
DECLARE v_chefe uuid; v_monitor uuid; v_termo uuid; v_c1 uuid; v_c2 uuid; e uuid[] := '{}'; v uuid; i int; s text;
BEGIN
  SELECT id INTO v_chefe FROM usuarios WHERE perfil = 'super_admin' AND ativo LIMIT 1;
  SELECT id INTO v_monitor FROM monitores_biodiversidade LIMIT 1;
  SELECT v2.id INTO v_termo FROM lgpd_documento_versoes v2 JOIN lgpd_documentos d ON d.id = v2.documento_id WHERE d.tipo = 'termo_equipamento' LIMIT 1;
  IF v_chefe IS NULL OR v_monitor IS NULL OR v_termo IS NULL THEN RAISE EXCEPTION 'falhou 0: falta usuário, monitor ou termo'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chefe, 'role', 'authenticated')::text, true);

  FOR i IN 1..5 LOOP
    INSERT INTO biomonitor_equipamentos (descricao, categoria, status) VALUES ('Teste ' || i, 'outro', 'em_cautela') RETURNING id INTO v;
    e := e || v;
  END LOOP;
  INSERT INTO biomonitor_cautelas (uuid_cliente, monitor_id, termo_versao_id, data_prevista_devolucao) VALUES (gen_random_uuid(), v_monitor, v_termo, CURRENT_DATE + 7) RETURNING id INTO v_c1;
  INSERT INTO biomonitor_cautelas (uuid_cliente, monitor_id, termo_versao_id, data_prevista_devolucao) VALUES (gen_random_uuid(), v_monitor, v_termo, CURRENT_DATE + 7) RETURNING id INTO v_c2;
  INSERT INTO biomonitor_cautela_itens (cautela_id, equipamento_id) SELECT v_c1, x FROM unnest(e[1:4]) x;
  INSERT INTO biomonitor_cautela_itens (cautela_id, equipamento_id) VALUES (v_c2, e[5]);
  UPDATE biomonitor_equipamentos SET status = 'manutencao' WHERE id = e[2];
  UPDATE biomonitor_equipamentos SET status = 'baixado' WHERE id = e[3];

  -- 1. volta uma parte, com um id que é de OUTRA cautela no meio
  PERFORM biomonitor_devolver_equipamentos(v_c1, ARRAY[e[1], e[2], e[3], e[5]], 'teste');
  SELECT string_agg(status::text, ',' ORDER BY array_position(e, id)) INTO s FROM biomonitor_equipamentos WHERE id = ANY(e);
  IF s <> 'disponivel,manutencao,baixado,em_cautela,em_cautela' THEN RAISE EXCEPTION 'falhou 1: %', s; END IF;
  SELECT status INTO s FROM biomonitor_cautelas WHERE id = v_c1;
  IF s <> 'parcial' THEN RAISE EXCEPTION 'falhou 2: %', s; END IF;
  IF (SELECT devolvido_em FROM biomonitor_cautela_itens WHERE cautela_id = v_c2) IS NOT NULL THEN RAISE EXCEPTION 'falhou 3: mexeu na outra cautela'; END IF;

  -- 2. o já devolvido sai com outro monitor; repetir a devolução antiga não o solta
  UPDATE biomonitor_equipamentos SET status = 'em_cautela' WHERE id = e[1];
  PERFORM biomonitor_devolver_equipamentos(v_c1, ARRAY[e[1], e[4]], NULL);
  SELECT string_agg(status::text, ',' ORDER BY array_position(e, id)) INTO s FROM biomonitor_equipamentos WHERE id = ANY(e[1:4]);
  IF s <> 'em_cautela,manutencao,baixado,disponivel' THEN RAISE EXCEPTION 'falhou 4: %', s; END IF;
  SELECT status INTO s FROM biomonitor_cautelas WHERE id = v_c1;
  IF s <> 'devolvida' THEN RAISE EXCEPTION 'falhou 5: %', s; END IF;

  -- 3. acesso como antes
  IF has_function_privilege('anon', 'biomonitor_devolver_equipamentos(uuid,uuid[],text)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 6'; END IF;
  RAISE EXCEPTION 'OK: devolução respeita a situação — desfeito de propósito';
END $$;
