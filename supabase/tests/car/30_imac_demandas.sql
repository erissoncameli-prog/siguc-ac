-- Demandas ao IMAC (migration 388): fluxo, espelho no dossiê, vínculo com o SICAR e prazos.
-- Roda em PRODUÇÃO numa transação que termina com RAISE — nada fica gravado.
-- A troca de usuário fica FORA de BEGIN…EXCEPTION (o erro desfaria o set_config).
DO $$
DECLARE v_adm uuid; v_cod text; v_cod2 text; v_d uuid; v_d2 uuid; v_sit text; v_n int; v_ok boolean; r jsonb;
BEGIN
  SELECT id INTO v_adm FROM usuarios WHERE perfil = 'super_admin' AND ativo ORDER BY criado_em LIMIT 1;
  SELECT cod_imovel INTO v_cod FROM car_sicar_imoveis WHERE situacao = 'AT' ORDER BY cod_imovel LIMIT 1;
  SELECT cod_imovel INTO v_cod2 FROM car_sicar_imoveis WHERE situacao = 'AT' ORDER BY cod_imovel OFFSET 1 LIMIT 1;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);

  -- 1. cria rascunho com vínculo de CAR; título curto é recusado
  BEGIN
    PERFORM imac_demanda_salvar('{"assunto":"car","tipo_documento":"cancelamento_car","titulo":"abc"}');
    RAISE EXCEPTION 'falhou 1: título curto aceito';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  v_d := imac_demanda_salvar(jsonb_build_object('assunto','car','tipo_documento','cancelamento_car',
           'titulo','Teste de cancelamento','vinculos', jsonb_build_array(jsonb_build_object('tipo','car','ref',lower(v_cod)))));
  SELECT situacao INTO v_sit FROM imac_demandas WHERE id = v_d;
  IF v_sit <> 'rascunho' THEN RAISE EXCEPTION 'falhou 1: %', v_sit; END IF;
  IF NOT EXISTS (SELECT 1 FROM imac_demanda_vinculos WHERE demanda_id = v_d AND ref = v_cod) THEN RAISE EXCEPTION 'falhou 1: código não normalizado'; END IF;

  -- 2. enviar exige número; com número, prazo = data + 30 e foto do SICAR no envio
  BEGIN
    PERFORM imac_demanda_acao(v_d, 'enviar', '{}');
    RAISE EXCEPTION 'falhou 2: envio sem número';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  PERFORM imac_demanda_acao(v_d, 'enviar', jsonb_build_object('numero','OF 1/2026','data', (now() AT TIME ZONE 'America/Rio_Branco')::date - 40));
  SELECT count(*) INTO v_n FROM imac_demandas WHERE id = v_d AND situacao = 'enviado' AND prazo_em = enviado_em + 30;
  IF v_n <> 1 THEN RAISE EXCEPTION 'falhou 2: prazo'; END IF;
  IF (SELECT sicar_no_envio->>'situacao' FROM imac_demanda_vinculos WHERE demanda_id = v_d) <> 'AT' THEN RAISE EXCEPTION 'falhou 2: foto do envio'; END IF;

  -- 3. data no futuro é recusada
  BEGIN
    PERFORM imac_demanda_acao(v_d, 'nota', jsonb_build_object('texto','x','data', current_date + 5));
    RAISE EXCEPTION 'falhou 3';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;

  -- 4. prazo vencido avisa o responsável (uma vez só)
  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claims', '', true);
  r := imac_prazos_rotina();
  r := imac_prazos_rotina();
  SELECT count(*) INTO v_n FROM notificacoes WHERE meta->>'demanda_id' = v_d::text AND meta->>'subtipo' = 'imac_prazo';
  IF v_n <> 1 THEN RAISE EXCEPTION 'falhou 4: % avisos de prazo', v_n; END IF;

  -- 5. CAR cancelado no SICAR ⇒ atendido sem resposta oficial, com evento e aviso
  UPDATE car_sicar_imoveis SET situacao = 'CA', situacao_desde = now(), situacao_desde_min = now() - interval '1 day' WHERE cod_imovel = v_cod;
  r := imac_sicar_conferir();
  SELECT situacao INTO v_sit FROM imac_demandas WHERE id = v_d;
  IF v_sit <> 'atendido_sicar' THEN RAISE EXCEPTION 'falhou 5: % %', v_sit, r; END IF;
  IF NOT EXISTS (SELECT 1 FROM imac_demanda_eventos WHERE demanda_id = v_d AND tipo = 'sicar' AND descricao LIKE '%cancelado entre%') THEN RAISE EXCEPTION 'falhou 5: evento'; END IF;
  IF NOT EXISTS (SELECT 1 FROM notificacoes WHERE meta->>'demanda_id' = v_d::text AND meta->>'subtipo' = 'imac_sicar') THEN RAISE EXCEPTION 'falhou 5: aviso'; END IF;
  -- rodar de novo não repete nada
  r := imac_sicar_conferir();
  IF (r->>'mudancas')::int <> 0 THEN RAISE EXCEPTION 'falhou 5: repetiu %', r; END IF;
  -- e o cancelamento observado aponta o pedido de origem
  IF NOT EXISTS (SELECT 1 FROM vw_imac_cancelamentos_observados WHERE cod_imovel = v_cod AND demanda_id = v_d) THEN RAISE EXCEPTION 'falhou 5: consulta'; END IF;

  -- 6. outro tipo de documento com CAR cancelado ⇒ "conferir", e descartar volta ao estado anterior
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  v_d2 := imac_demanda_salvar(jsonb_build_object('assunto','car','tipo_documento','oficio','titulo','Ofício sobre o imóvel',
            'vinculos', jsonb_build_array(jsonb_build_object('tipo','car','ref',v_cod2))));
  PERFORM imac_demanda_acao(v_d2, 'enviar', '{"numero":"OF 2/2026"}');
  PERFORM set_config('role', 'postgres', true);
  UPDATE car_sicar_imoveis SET situacao = 'CA', situacao_desde = now() WHERE cod_imovel = v_cod2;
  r := imac_sicar_conferir();
  SELECT situacao INTO v_sit FROM imac_demandas WHERE id = v_d2;
  IF v_sit <> 'conferir_sicar' THEN RAISE EXCEPTION 'falhou 6: %', v_sit; END IF;
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    PERFORM imac_demanda_acao(v_d2, 'descartar_sicar', '{"texto":"curto"}');
    RAISE EXCEPTION 'falhou 6: descarte sem motivo';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  PERFORM imac_demanda_acao(v_d2, 'descartar_sicar', '{"texto":"cancelamento por outro motivo, não atende"}');
  SELECT situacao INTO v_sit FROM imac_demandas WHERE id = v_d2;
  IF v_sit <> 'enviado' THEN RAISE EXCEPTION 'falhou 6: voltou para %', v_sit; END IF;

  -- 7. resposta "pede complemento" deixa reenviar; deferido conclui; arquivar exige motivo
  PERFORM imac_demanda_acao(v_d2, 'responder', '{"resultado":"pede_complemento","texto":"IMAC pediu a planta do imóvel"}');
  IF (SELECT situacao FROM imac_demandas WHERE id = v_d2) <> 'respondido' THEN RAISE EXCEPTION 'falhou 7a'; END IF;
  PERFORM imac_demanda_acao(v_d2, 'enviar', '{"numero":"OF 3/2026"}');
  PERFORM imac_demanda_acao(v_d2, 'responder', '{"resultado":"deferido","texto":"IMAC deferiu o pedido em parecer"}');
  IF (SELECT situacao FROM imac_demandas WHERE id = v_d2) <> 'concluido' THEN RAISE EXCEPTION 'falhou 7b'; END IF;
  BEGIN
    PERFORM imac_demanda_acao(v_d2, 'arquivar', '{"texto":"x"}');
    RAISE EXCEPTION 'falhou 7c';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;

  -- 8. o dossiê antigo não muda mais por fora; anon não executa as RPCs
  BEGIN
    PERFORM car_solicitacao_mudar_status(gen_random_uuid(), 'enviado_imac', NULL, 'x');
    RAISE EXCEPTION 'falhou 8';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'falhou%' THEN RAISE; END IF;
  END;
  PERFORM set_config('role', 'postgres', true);
  IF has_function_privilege('anon', 'imac_demanda_acao(uuid,text,jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'imac_demanda_salvar(jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'imac_sicar_conferir()', 'EXECUTE') THEN
    RAISE EXCEPTION 'falhou 8: permissão aberta';
  END IF;
  -- 9. as 4 solicitações antigas viraram demanda (rascunho, com o CAR ligado)
  SELECT count(*) INTO v_n FROM imac_demandas d JOIN imac_demanda_vinculos v ON v.demanda_id = d.id
   WHERE d.car_solicitacao_id IS NOT NULL AND d.situacao = 'rascunho';
  IF v_n < 4 THEN RAISE EXCEPTION 'falhou 9: %', v_n; END IF;

  RAISE EXCEPTION 'TESTE OK — transação desfeita';
END $$;
