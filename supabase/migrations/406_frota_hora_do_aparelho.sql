-- 406 — App Frota: a hora da viagem é a do aparelho, não a do envio.
--
-- Antes, saída e chegada gravavam now(): quem saía às 7h sem sinal e só reconectava às 18h ficava com
-- saída às 18h. Agora o app manda a hora em que a pessoa tocou no botão e o banco guarda as DUAS:
--   checkout_em / checkin_em                      = quando aconteceu (relógio do aparelho, com trava);
--   checkout_recebido_em / checkin_recebido_em    = quando o servidor recebeu.
--
-- Registro que chega atrasado também não pode ser recusado por causa do que veio depois: a leitura do
-- medidor é comparada com o que já existia NAQUELE momento (_frota_leitura_ate), não com a última do veículo.
--
-- NOMES NOVOS em vez de parâmetro a mais: frota_viagem_saida / _chegada / _avulsa recebem p_ocorrido_em; as
-- funções antigas (frota_checkout_viagem, frota_checkin_viagem, frota_abrir_viagem_direta) continuam com a
-- MESMA assinatura e só chamam as novas sem a hora. Assim o APK antigo segue funcionando, sem DROP e sem
-- overload ambíguo (lição da 178). Regra da viagem mora só nas funções novas.
--
-- A viagem avulsa passa a nascer com id = uuid do cliente: o app conclui e abastece uma viagem aberta sem
-- sinal antes de o servidor saber dela.

ALTER TABLE frota_viagens
  ADD COLUMN IF NOT EXISTS checkout_recebido_em timestamptz,
  ADD COLUMN IF NOT EXISTS checkin_recebido_em  timestamptz;
COMMENT ON COLUMN frota_viagens.checkout_em IS 'Quando a viagem saiu, pelo relógio do aparelho (migration 406). A hora em que o servidor recebeu está em checkout_recebido_em.';
COMMENT ON COLUMN frota_viagens.checkin_em  IS 'Quando a viagem chegou, pelo relógio do aparelho (migration 406). A hora em que o servidor recebeu está em checkin_recebido_em.';

-- ── Hora informada pelo aparelho, com trava ─────────────────────────────────────────────────────────────
-- Fora do razoável (no futuro, antes de p_minimo ou com mais de 30 dias) vale a hora do servidor: relógio
-- errado não pode impedir o registro.
CREATE OR REPLACE FUNCTION _frota_momento(p_ocorrido_em timestamptz, p_minimo timestamptz DEFAULT NULL)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN p_ocorrido_em IS NULL OR p_ocorrido_em > now()
      OR p_ocorrido_em < now() - interval '30 days'
      OR (p_minimo IS NOT NULL AND p_ocorrido_em < p_minimo) THEN now()
    ELSE p_ocorrido_em END
$$;

-- ── Menor leitura aceitável do medidor num momento ──────────────────────────────────────────────────────
-- Nada registrado depois daquele momento ⇒ vale a leitura atual do veículo (inclui acerto feito na mesa).
-- Houve registro depois ⇒ vale a maior leitura até ali. NULL = sem referência, nada a comparar.
CREATE OR REPLACE FUNCTION _frota_leitura_ate(p_veiculo_id uuid, p_momento timestamptz)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH l AS (
    SELECT checkout_em AS em, COALESCE(km_saida, horas_saida) AS m
      FROM frota_viagens WHERE veiculo_id = p_veiculo_id AND checkout_em IS NOT NULL
    UNION ALL
    SELECT checkin_em, COALESCE(km_chegada, horas_chegada)
      FROM frota_viagens WHERE veiculo_id = p_veiculo_id AND checkin_em IS NOT NULL
    UNION ALL
    SELECT data_hora, medida_no_abastecimento
      FROM frota_abastecimentos WHERE veiculo_id = p_veiculo_id AND status <> 'rejeitado')
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM l WHERE em > p_momento AND m IS NOT NULL)
      THEN (SELECT max(m) FROM l WHERE em <= p_momento)
    ELSE (SELECT CASE WHEN medidor = 'hodometro' THEN hodometro_km ELSE horimetro_horas END
            FROM frota_veiculos WHERE id = p_veiculo_id) END
$$;

-- ── Saída ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION frota_viagem_saida(
  p_viagem_id uuid, p_medida numeric, p_combustivel_pct smallint,
  p_ocorrido_em timestamptz DEFAULT NULL, p_lat numeric DEFAULT NULL, p_lng numeric DEFAULT NULL,
  p_uuid_cliente uuid DEFAULT NULL, p_inspecao jsonb DEFAULT NULL)
RETURNS frota_viagens LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_viagem  frota_viagens;
  v_medidor medidor_uso_frota;
  v_ultima  numeric;
  v_momento timestamptz;
  v_insp    uuid;
BEGIN
  IF NOT frota_pode_operar_viagem(p_viagem_id) THEN
    RAISE EXCEPTION 'Sem permissão para iniciar esta viagem';
  END IF;

  IF p_uuid_cliente IS NOT NULL THEN
    SELECT * INTO v_viagem FROM frota_viagens
      WHERE id = p_viagem_id AND checkout_uuid_cliente = p_uuid_cliente;
    IF FOUND THEN RETURN v_viagem; END IF;
  END IF;

  SELECT v.medidor, _frota_momento(p_ocorrido_em, fv.criado_em) INTO v_medidor, v_momento
    FROM frota_veiculos v JOIN frota_viagens fv ON fv.veiculo_id = v.id WHERE fv.id = p_viagem_id;
  SELECT _frota_leitura_ate(veiculo_id, v_momento) INTO v_ultima FROM frota_viagens WHERE id = p_viagem_id;

  IF p_medida < v_ultima THEN
    RAISE EXCEPTION 'Leitura informada (%) é menor que a última registrada para este veículo (%). Confira o % antes de continuar.',
      p_medida, v_ultima, CASE WHEN v_medidor = 'hodometro' THEN 'hodômetro' ELSE 'horímetro' END;
  END IF;

  BEGIN
    UPDATE frota_viagens
      SET status = 'em_andamento', checkout_em = v_momento, checkout_recebido_em = now(),
          km_saida    = CASE WHEN v_medidor = 'hodometro' THEN p_medida ELSE NULL END,
          horas_saida = CASE WHEN v_medidor = 'horimetro' THEN p_medida ELSE NULL END,
          combustivel_saida_pct = p_combustivel_pct,
          localizacao_saida = CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
            THEN ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326) ELSE NULL END,
          checkout_uuid_cliente = COALESCE(p_uuid_cliente, checkout_uuid_cliente),
          nao_realizada_em = NULL,
          motivo_nao_realizacao = NULL
      WHERE id = p_viagem_id AND status IN ('aprovada','nao_realizada')
      RETURNING * INTO v_viagem;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Esta viagem foi encerrada por atraso e o veículo/motorista já está escalado em outra viagem deste período. Registre o deslocamento como viagem avulsa.';
  END;

  IF v_viagem IS NULL THEN
    RAISE EXCEPTION 'Viagem não encontrada ou não está aprovada';
  END IF;

  -- Saída que chega atrasada não tira o veículo da oficina nem volta o medidor.
  UPDATE frota_veiculos
    SET status = CASE WHEN v_momento < now() - interval '15 minutes' AND status IN ('em_manutencao','cedido','baixado')
                      THEN status ELSE 'em_viagem' END,
        hodometro_km    = CASE WHEN v_medidor = 'hodometro' THEN GREATEST(p_medida, hodometro_km) ELSE hodometro_km END,
        horimetro_horas = CASE WHEN v_medidor = 'horimetro' THEN GREATEST(p_medida, horimetro_horas) ELSE horimetro_horas END
    WHERE id = v_viagem.veiculo_id;

  IF p_inspecao IS NOT NULL THEN
    v_insp := frota_registrar_inspecao(p_viagem_id, 'saida'::momento_inspecao_frota,
      p_inspecao->'itens', p_inspecao->>'observacoes');
    UPDATE frota_inspecoes SET data_hora = v_momento WHERE id = v_insp;
  END IF;

  IF v_viagem.solicitante_id IS NOT NULL THEN
    PERFORM frota_notificar(v_viagem.solicitante_id, 'Sua viagem começou',
      format('Destino: %s.', v_viagem.destino),
      jsonb_build_object('modulo','frota','subtipo','viagem_iniciada','viagem_id',v_viagem.id,'para','solicitante'));
  END IF;

  RETURN v_viagem;
END;
$$;

-- ── Chegada ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION frota_viagem_chegada(
  p_viagem_id uuid, p_medida numeric, p_combustivel_pct smallint,
  p_observacoes text DEFAULT NULL, p_avarias text DEFAULT NULL,
  p_ocorrido_em timestamptz DEFAULT NULL, p_lat numeric DEFAULT NULL, p_lng numeric DEFAULT NULL,
  p_uuid_cliente uuid DEFAULT NULL, p_inspecao jsonb DEFAULT NULL)
RETURNS frota_viagens LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_viagem            frota_viagens;
  v_medidor           medidor_uso_frota;
  v_motorista_usuario uuid;
  v_saida             numeric;
  v_momento           timestamptz;
  v_insp              uuid;
BEGIN
  IF NOT frota_pode_operar_viagem(p_viagem_id) THEN
    RAISE EXCEPTION 'Sem permissão para concluir esta viagem';
  END IF;

  IF p_uuid_cliente IS NOT NULL THEN
    SELECT * INTO v_viagem FROM frota_viagens
      WHERE id = p_viagem_id AND checkin_uuid_cliente = p_uuid_cliente;
    IF FOUND THEN RETURN v_viagem; END IF;
  END IF;

  SELECT v.medidor, CASE WHEN v.medidor = 'hodometro' THEN fv.km_saida ELSE fv.horas_saida END,
         _frota_momento(p_ocorrido_em, fv.checkout_em)
    INTO v_medidor, v_saida, v_momento
    FROM frota_veiculos v JOIN frota_viagens fv ON fv.veiculo_id = v.id WHERE fv.id = p_viagem_id;

  IF v_saida IS NOT NULL AND p_medida < v_saida THEN
    RAISE EXCEPTION 'Leitura na chegada (%) é menor que a leitura na saída desta viagem (%). Confira o % antes de continuar.',
      p_medida, v_saida, CASE WHEN v_medidor = 'hodometro' THEN 'hodômetro' ELSE 'horímetro' END;
  END IF;

  UPDATE frota_viagens
    SET status = 'concluida', checkin_em = v_momento, checkin_recebido_em = now(),
        km_chegada    = CASE WHEN v_medidor = 'hodometro' THEN p_medida ELSE NULL END,
        horas_chegada = CASE WHEN v_medidor = 'horimetro' THEN p_medida ELSE NULL END,
        combustivel_chegada_pct = p_combustivel_pct,
        observacoes_checkin = p_observacoes,
        avarias = NULLIF(p_avarias, ''),
        localizacao_chegada = CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
          THEN ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326) ELSE NULL END,
        checkin_uuid_cliente = COALESCE(p_uuid_cliente, checkin_uuid_cliente)
    WHERE id = p_viagem_id AND status = 'em_andamento'
    RETURNING * INTO v_viagem;

  IF v_viagem IS NULL THEN
    RAISE EXCEPTION 'Viagem não encontrada ou não está em andamento';
  END IF;

  -- Só libera o veículo que está em viagem por causa DESTA viagem: chegada atrasada não libera quem já saiu
  -- de novo, nem quem foi para a oficina no meio do caminho.
  UPDATE frota_veiculos ve
    SET status = (CASE
          WHEN v_viagem.avarias IS NOT NULL THEN 'em_manutencao'
          WHEN ve.status = 'em_viagem' AND NOT EXISTS (
            SELECT 1 FROM frota_viagens o WHERE o.veiculo_id = ve.id AND o.status = 'em_andamento') THEN 'disponivel'
          ELSE ve.status::text END)::status_veiculo_frota,
        hodometro_km    = CASE WHEN v_medidor = 'hodometro' THEN GREATEST(p_medida, hodometro_km) ELSE hodometro_km END,
        horimetro_horas = CASE WHEN v_medidor = 'horimetro' THEN GREATEST(p_medida, horimetro_horas) ELSE horimetro_horas END
    WHERE ve.id = v_viagem.veiculo_id;

  IF p_inspecao IS NOT NULL THEN
    v_insp := frota_registrar_inspecao(p_viagem_id, 'chegada'::momento_inspecao_frota,
      p_inspecao->'itens', p_inspecao->>'observacoes');
    UPDATE frota_inspecoes SET data_hora = v_momento WHERE id = v_insp;
  END IF;

  SELECT usuario_id INTO v_motorista_usuario FROM frota_motoristas WHERE id = v_viagem.motorista_id;
  PERFORM frota_checar_manutencao_veiculo(v_viagem.veiculo_id, v_motorista_usuario);

  IF v_viagem.solicitante_id IS NOT NULL THEN
    PERFORM frota_notificar(v_viagem.solicitante_id, 'Sua viagem foi concluída',
      format('Destino: %s.', v_viagem.destino),
      jsonb_build_object('modulo','frota','subtipo','viagem_concluida','viagem_id',v_viagem.id,'para','solicitante'));
  END IF;

  RETURN v_viagem;
END;
$$;

-- ── Viagem avulsa ───────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION frota_viagem_avulsa(
  p_veiculo_id uuid, p_destino text, p_finalidade text, p_medida numeric, p_combustivel_pct smallint,
  p_ocorrido_em timestamptz DEFAULT NULL, p_uuid_cliente uuid DEFAULT NULL,
  p_lat numeric DEFAULT NULL, p_lng numeric DEFAULT NULL)
RETURNS frota_viagens LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_motorista_id   uuid;
  v_motorista_nome text;
  v_medidor        medidor_uso_frota;
  v_status         status_veiculo_frota;
  v_dedicado       boolean;
  v_ultima         numeric;
  v_viagem         frota_viagens;
  v_saida          timestamptz := _frota_momento(p_ocorrido_em);
  v_atrasada       boolean;
  r                record;
BEGIN
  IF p_uuid_cliente IS NOT NULL THEN
    SELECT * INTO v_viagem FROM frota_viagens
      WHERE uuid_cliente = p_uuid_cliente AND solicitante_id = auth.uid();
    IF FOUND THEN RETURN v_viagem; END IF;
  END IF;

  SELECT id, nome INTO v_motorista_id, v_motorista_nome
    FROM frota_motoristas WHERE usuario_id = auth.uid() AND ativo AND status = 'ativo';
  IF v_motorista_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não está cadastrado como motorista ativo';
  END IF;
  IF NOT frota_motorista_apto(v_motorista_id) THEN
    RAISE EXCEPTION 'Motorista inapto: habilitação vencida';
  END IF;

  SELECT medidor, status, dedicado_setor INTO v_medidor, v_status, v_dedicado
    FROM frota_veiculos WHERE id = p_veiculo_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Veículo não encontrado';
  END IF;
  -- Viagem que já aconteceu e só chegou agora não depende de como o veículo está neste momento.
  v_atrasada := v_saida < now() - interval '15 minutes';
  IF v_status <> 'disponivel' AND NOT v_atrasada THEN
    RAISE EXCEPTION 'Veículo indisponível (status atual: %)', v_status;
  END IF;
  IF v_dedicado THEN
    RAISE EXCEPTION 'Veículo dedicado ao setor não pode ser aberto em viagem direta — requer liberação da gestão de frota';
  END IF;
  v_ultima := _frota_leitura_ate(p_veiculo_id, v_saida);
  IF p_medida < v_ultima THEN
    RAISE EXCEPTION 'Leitura informada (%) é menor que a última registrada para este veículo (%). Confira o % antes de continuar.',
      p_medida, v_ultima, CASE WHEN v_medidor = 'hodometro' THEN 'hodômetro' ELSE 'horímetro' END;
  END IF;

  BEGIN
    INSERT INTO frota_viagens (
      id, solicitante_id, destino, finalidade, data_saida_prevista, data_retorno_prevista,
      status, veiculo_id, motorista_id, aprovado_por, aprovado_em,
      km_saida, horas_saida, combustivel_saida_pct, checkout_em, checkout_recebido_em, aberta_direto, uuid_cliente,
      localizacao_saida
    ) VALUES (
      COALESCE(p_uuid_cliente, gen_random_uuid()),
      auth.uid(), p_destino, p_finalidade, v_saida, v_saida + interval '1 hour',
      'em_andamento', p_veiculo_id, v_motorista_id, auth.uid(), now(),
      CASE WHEN v_medidor = 'hodometro' THEN p_medida ELSE NULL END,
      CASE WHEN v_medidor = 'horimetro' THEN p_medida ELSE NULL END,
      p_combustivel_pct, v_saida, now(), true, p_uuid_cliente,
      CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326) ELSE NULL END
    ) RETURNING * INTO v_viagem;
  EXCEPTION
    WHEN unique_violation THEN
      SELECT * INTO v_viagem FROM frota_viagens
        WHERE uuid_cliente = p_uuid_cliente AND solicitante_id = auth.uid();
      IF FOUND THEN RETURN v_viagem; END IF;
      RAISE;
    WHEN exclusion_violation THEN
      RAISE EXCEPTION 'Você já tem uma viagem aprovada ou em andamento neste período';
  END;

  UPDATE frota_veiculos
    SET status = CASE WHEN v_atrasada AND status IN ('em_manutencao','cedido','baixado')
                      THEN status ELSE 'em_viagem' END,
        hodometro_km    = CASE WHEN v_medidor = 'hodometro' THEN GREATEST(p_medida, hodometro_km) ELSE hodometro_km END,
        horimetro_horas = CASE WHEN v_medidor = 'horimetro' THEN GREATEST(p_medida, horimetro_horas) ELSE horimetro_horas END
    WHERE id = p_veiculo_id;

  FOR r IN SELECT id FROM usuarios WHERE ativo AND nivel_efetivo(id, 'frota') = 'editar' LOOP
    PERFORM frota_notificar(
      r.id,
      'Viagem aberta sem agendamento',
      format('%s abriu uma viagem direta para %s.', v_motorista_nome, p_destino),
      jsonb_build_object('modulo','frota','subtipo','viagem_direta','viagem_id',v_viagem.id,'para','chefe')
    );
  END LOOP;

  RETURN v_viagem;
END;
$$;

-- ── Nomes antigos: mesma assinatura, só repassam (APK instalado antes desta entrega) ────────────────────
CREATE OR REPLACE FUNCTION frota_checkout_viagem(
  p_viagem_id uuid, p_medida numeric, p_combustivel_pct smallint, p_lat numeric DEFAULT NULL::numeric,
  p_lng numeric DEFAULT NULL::numeric, p_uuid_cliente uuid DEFAULT NULL::uuid, p_inspecao jsonb DEFAULT NULL::jsonb)
RETURNS frota_viagens LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT * FROM frota_viagem_saida(p_viagem_id, p_medida, p_combustivel_pct, NULL, p_lat, p_lng, p_uuid_cliente, p_inspecao)
$$;
CREATE OR REPLACE FUNCTION frota_checkin_viagem(
  p_viagem_id uuid, p_medida numeric, p_combustivel_pct smallint, p_observacoes text, p_avarias text,
  p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric, p_uuid_cliente uuid DEFAULT NULL::uuid,
  p_inspecao jsonb DEFAULT NULL::jsonb)
RETURNS frota_viagens LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT * FROM frota_viagem_chegada(p_viagem_id, p_medida, p_combustivel_pct, p_observacoes, p_avarias, NULL, p_lat, p_lng, p_uuid_cliente, p_inspecao)
$$;
CREATE OR REPLACE FUNCTION frota_abrir_viagem_direta(
  p_veiculo_id uuid, p_destino text, p_finalidade text, p_medida numeric, p_combustivel_pct smallint,
  p_uuid_cliente uuid DEFAULT NULL::uuid, p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
RETURNS frota_viagens LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT * FROM frota_viagem_avulsa(p_veiculo_id, p_destino, p_finalidade, p_medida, p_combustivel_pct, NULL, p_uuid_cliente, p_lat, p_lng)
$$;

-- ── Abastecimento que chega atrasado ────────────────────────────────────────────────────────────────────
-- Mesma assinatura da 192. Muda: a trava de veículo olha a viagem que estava aberta NA HORA do abastecimento;
-- a leitura é comparada com o que existia naquele momento; a janela de 120 min vale para os dois lados; o
-- medidor do veículo nunca volta.
CREATE OR REPLACE FUNCTION frota_registrar_abastecimento(
  p_veiculo_id uuid, p_medida numeric, p_litros numeric, p_preco_litro numeric, p_valor_total numeric,
  p_tanque_cheio boolean, p_viagem_id uuid DEFAULT NULL::uuid, p_posto_nome text DEFAULT NULL::text,
  p_foto_cupom_url text DEFAULT NULL::text, p_foto_hodometro_url text DEFAULT NULL::text,
  p_observacoes text DEFAULT NULL::text, p_uuid_cliente uuid DEFAULT NULL::uuid, p_lat numeric DEFAULT NULL::numeric,
  p_lng numeric DEFAULT NULL::numeric, p_data_hora timestamptz DEFAULT NULL::timestamptz)
RETURNS frota_abastecimentos LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_motorista_id  uuid;
  v_medidor       medidor_uso_frota;
  v_ultima        numeric;
  v_abast         frota_abastecimentos;
  v_veiculo_ativo uuid;
  v_data_hora     timestamptz := _frota_momento(p_data_hora);
  v_vizinho       timestamptz;
BEGIN
  IF p_uuid_cliente IS NOT NULL THEN
    SELECT * INTO v_abast FROM frota_abastecimentos
      WHERE uuid_cliente = p_uuid_cliente
        AND motorista_id IN (SELECT id FROM frota_motoristas WHERE usuario_id = auth.uid());
    IF FOUND THEN RETURN v_abast; END IF;
  END IF;

  SELECT id INTO v_motorista_id
    FROM frota_motoristas WHERE usuario_id = auth.uid() AND ativo AND status = 'ativo';
  IF v_motorista_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não está cadastrado como motorista ativo';
  END IF;

  SELECT veiculo_id INTO v_veiculo_ativo
    FROM frota_viagens
    WHERE motorista_id = v_motorista_id AND status IN ('em_andamento','concluida')
      AND checkout_em <= v_data_hora AND (checkin_em IS NULL OR checkin_em >= v_data_hora)
    ORDER BY checkout_em DESC
    LIMIT 1;
  IF v_veiculo_ativo IS NOT NULL AND v_veiculo_ativo <> p_veiculo_id THEN
    RAISE EXCEPTION 'Você está com uma viagem em andamento em outro veículo — o abastecimento tem que ser registrado nele';
  END IF;

  SELECT medidor INTO v_medidor FROM frota_veiculos WHERE id = p_veiculo_id;
  IF v_medidor IS NULL THEN
    RAISE EXCEPTION 'Veículo não encontrado';
  END IF;
  IF p_medida IS NULL OR p_medida < 0 THEN
    RAISE EXCEPTION 'Medida do % inválida', v_medidor;
  END IF;
  v_ultima := _frota_leitura_ate(p_veiculo_id, v_data_hora);
  IF p_medida < v_ultima THEN
    RAISE EXCEPTION 'Leitura informada (%) é menor que a última registrada para este veículo (%). Confira o % antes de continuar.',
      p_medida, v_ultima, CASE WHEN v_medidor = 'hodometro' THEN 'hodômetro' ELSE 'horímetro' END;
  END IF;

  IF p_litros <= 0 OR p_valor_total <= 0 THEN
    RAISE EXCEPTION 'Litros e valor total devem ser maiores que zero';
  END IF;

  SELECT data_hora INTO v_vizinho
    FROM frota_abastecimentos
    WHERE veiculo_id = p_veiculo_id AND status <> 'rejeitado'
      AND data_hora > v_data_hora - interval '120 minutes' AND data_hora < v_data_hora + interval '120 minutes'
    ORDER BY data_hora DESC LIMIT 1;
  IF v_vizinho IS NOT NULL THEN
    RAISE EXCEPTION 'Já existe abastecimento registrado para este veículo há menos de 120 minutos (%). Aguarde antes de registrar outro.',
      to_char(v_vizinho AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI');
  END IF;

  BEGIN
    INSERT INTO frota_abastecimentos (
      veiculo_id, motorista_id, viagem_id, data_hora,
      medida_no_abastecimento, litros, preco_litro, valor_total, tanque_cheio,
      posto_nome, foto_cupom_url, foto_hodometro_url, observacoes_motorista,
      status, uuid_cliente, localizacao
    ) VALUES (
      p_veiculo_id, v_motorista_id, p_viagem_id, v_data_hora,
      p_medida, p_litros, p_preco_litro, p_valor_total, COALESCE(p_tanque_cheio, true),
      p_posto_nome, p_foto_cupom_url, p_foto_hodometro_url, p_observacoes,
      'pendente', p_uuid_cliente,
      CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
        THEN ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326) ELSE NULL END
    ) RETURNING * INTO v_abast;
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_abast FROM frota_abastecimentos
      WHERE uuid_cliente = p_uuid_cliente AND motorista_id = v_motorista_id;
    IF FOUND THEN RETURN v_abast; END IF;
    RAISE;
  END;

  UPDATE frota_veiculos
    SET hodometro_km    = CASE WHEN v_medidor = 'hodometro' THEN GREATEST(p_medida, hodometro_km) ELSE hodometro_km END,
        horimetro_horas = CASE WHEN v_medidor = 'horimetro' THEN GREATEST(p_medida, horimetro_horas) ELSE horimetro_horas END
    WHERE id = p_veiculo_id;

  RETURN v_abast;
END;
$$;

-- ── View da viagem: as duas horas de recebimento, ao final ──────────────────────────────────────────────
-- Troca pontual sobre a definição ATUAL do banco (nunca sobre um arquivo antigo) e aborta se o ponto não for único.
DO $$
DECLARE
  v_def   text := pg_get_viewdef('vw_frota_viagens_detalhe'::regclass);
  v_ponto text := 'END) AS motivo_nao_realizacao';
BEGIN
  IF position('checkout_recebido_em' IN v_def) > 0 THEN RETURN; END IF;
  IF (length(v_def) - length(replace(v_def, v_ponto, ''))) / length(v_ponto) <> 1 THEN
    RAISE EXCEPTION '406: ponto de troca da view não é único';
  END IF;
  EXECUTE 'CREATE OR REPLACE VIEW vw_frota_viagens_detalhe WITH (security_invoker = true) AS '
    || replace(v_def, v_ponto, v_ponto || ', fv.checkout_recebido_em, fv.checkin_recebido_em');
END $$;

-- ── Permissões ──────────────────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION _frota_momento(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _frota_leitura_ate(uuid, timestamptz)    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION frota_viagem_saida(uuid, numeric, smallint, timestamptz, numeric, numeric, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION frota_viagem_chegada(uuid, numeric, smallint, text, text, timestamptz, numeric, numeric, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION frota_viagem_avulsa(uuid, text, text, numeric, smallint, timestamptz, uuid, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION frota_viagem_saida(uuid, numeric, smallint, timestamptz, numeric, numeric, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION frota_viagem_chegada(uuid, numeric, smallint, text, text, timestamptz, numeric, numeric, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION frota_viagem_avulsa(uuid, text, text, numeric, smallint, timestamptz, uuid, numeric, numeric) TO authenticated;
