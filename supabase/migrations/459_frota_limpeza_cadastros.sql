-- 459 — Frota: limpeza dos CADASTROS de teste (veículos, motoristas e, se pedido, contratos e fontes), a pedido do dono em 29/12/2026.
-- Completa a 409, que tirou viagens, abastecimentos e manutenção e deixou os cadastros.
--
-- Esta migration só cria a cópia e as duas funções; quem apaga é a chamada, com a conferência (p_esperado):
--   prévia, sem apagar:  SELECT _frota_limpar_cadastros('{veiculos,motoristas}', '…');
--   limpeza:             SELECT _frota_limpar_cadastros('{veiculos,motoristas}', '…', '{"veiculos": N, "motoristas": N}');
--   voltar atrás:        SELECT _frota_cadastros_desfazer();   (antes de _frota_limpeza_desfazer(), que precisa dos veículos de volta)
-- Conta de usuário não é tocada. As fotos ficam no Storage privado enquanto a cópia existir.

CREATE TABLE IF NOT EXISTS frota_cadastro_copia (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tabela text NOT NULL, registro jsonb NOT NULL, em timestamptz NOT NULL DEFAULT now());
ALTER TABLE frota_cadastro_copia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_cadastro_copia FROM PUBLIC, anon, authenticated;

-- p_grupos: veiculos | motoristas | contratos | fontes. p_ate: só sai o que foi CRIADO até aqui.
-- Cadastro usado em viagem, abastecimento ou manutenção faz a chave estrangeira recusar, e nada é apagado.
CREATE OR REPLACE FUNCTION _frota_limpar_cadastros(p_grupos text[], p_ate timestamptz, p_esperado jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE v_g record; v_alvo record; v_ids jsonb := '{}'; v_lista uuid[]; v_total jsonb := '{}'; v_n int; v_m int;
BEGIN
  IF NOT p_grupos <@ ARRAY['veiculos', 'motoristas', 'contratos', 'fontes'] OR cardinality(p_grupos) = 0 THEN
    RAISE EXCEPTION 'limpeza: grupo desconhecido em %', p_grupos;
  END IF;
  LOCK TABLE frota_veiculos, frota_motoristas, frota_contratos_combustivel, frota_fontes_recurso IN SHARE ROW EXCLUSIVE MODE;

  FOR v_g IN SELECT * FROM (VALUES ('veiculos', 'frota_veiculos'), ('motoristas', 'frota_motoristas'),
      ('contratos', 'frota_contratos_combustivel'), ('fontes', 'frota_fontes_recurso')) g(grupo, tabela) WHERE grupo = ANY (p_grupos) LOOP
    EXECUTE format('SELECT COALESCE(array_agg(id), ''{}'') FROM %I WHERE criado_em <= $1', v_g.tabela) INTO v_lista USING p_ate;
    v_ids := v_ids || jsonb_build_object(v_g.grupo, v_lista);
    v_total := v_total || jsonb_build_object(v_g.grupo, cardinality(v_lista));
  END LOOP;
  IF p_esperado IS NULL THEN RETURN v_total || '{"previa": true}'; END IF;
  IF p_esperado IS DISTINCT FROM v_total THEN
    RAISE EXCEPTION 'limpeza: a lista mudou desde a aprovação. Aprovado: %. Agora: %. Nada foi apagado.', p_esperado, v_total;
  END IF;

  -- Copia e apaga, dos dependentes para os principais (o que sairia em cascata também vai para a cópia)
  FOR v_alvo IN SELECT * FROM (VALUES
      ('veiculos', 'frota_veiculo_motoristas', 'veiculo_id'), ('motoristas', 'frota_veiculo_motoristas', 'motorista_id'),
      ('veiculos', 'frota_veiculo_documentos', 'veiculo_id'), ('veiculos', 'frota_multas', 'veiculo_id'),
      ('veiculos', 'frota_planos_manutencao', 'veiculo_id'), ('veiculos', 'frota_veiculos', 'id'), ('motoristas', 'frota_motoristas', 'id'),
      ('contratos', 'frota_contratos_combustivel', 'id'), ('fontes', 'frota_fontes_recurso', 'id')
    ) a(grupo, tabela, coluna) WHERE grupo = ANY (p_grupos)
  LOOP
    v_lista := ARRAY(SELECT jsonb_array_elements_text(v_ids->v_alvo.grupo)::uuid);
    EXECUTE format('INSERT INTO frota_cadastro_copia (tabela, registro) SELECT %L, to_jsonb(t) FROM %I t WHERE t.%I = ANY ($1)',
      v_alvo.tabela, v_alvo.tabela, v_alvo.coluna) USING v_lista;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    EXECUTE format('DELETE FROM %I WHERE %I = ANY ($1)', v_alvo.tabela, v_alvo.coluna) USING v_lista;
    GET DIAGNOSTICS v_m = ROW_COUNT;
    IF v_n <> v_m THEN RAISE EXCEPTION 'limpeza: % copiou % e apagou %. Nada foi apagado.', v_alvo.tabela, v_n, v_m; END IF;
    v_total := v_total || jsonb_build_object(v_alvo.tabela, COALESCE((v_total->>v_alvo.tabela)::int, 0) + v_m);
  END LOOP;
  RETURN v_total;
END $f$;

-- Volta os cadastros como eram. Os gatilhos ficam desligados durante a volta, para o saldo do contrato e as datas não mudarem.
CREATE OR REPLACE FUNCTION _frota_cadastros_desfazer() RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE v_t text; v_cols text; v_n int; v_total jsonb := '{}';
  v_tabs text[] := ARRAY['frota_fontes_recurso', 'frota_contratos_combustivel', 'frota_motoristas', 'frota_veiculos',
    'frota_planos_manutencao', 'frota_multas', 'frota_veiculo_documentos', 'frota_veiculo_motoristas'];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM frota_cadastro_copia) THEN RAISE EXCEPTION 'limpeza: não há cópia guardada para voltar'; END IF;
  FOREACH v_t IN ARRAY v_tabs LOOP EXECUTE format('ALTER TABLE %I DISABLE TRIGGER USER', v_t); END LOOP;
  FOREACH v_t IN ARRAY v_tabs LOOP
    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO v_cols
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t AND is_generated = 'NEVER';
    EXECUTE format('INSERT INTO %1$I (%2$s) SELECT %2$s FROM jsonb_populate_recordset(NULL::%1$I, (SELECT COALESCE(jsonb_agg(registro ORDER BY id), ''[]'') FROM frota_cadastro_copia WHERE tabela = %1$L))', v_t, v_cols);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total || jsonb_build_object(v_t, v_n);
  END LOOP;
  FOREACH v_t IN ARRAY v_tabs LOOP EXECUTE format('ALTER TABLE %I ENABLE TRIGGER USER', v_t); END LOOP;
  DELETE FROM frota_cadastro_copia;
  RETURN v_total;
END $f$;

-- Só o banco executa: nem o app, nem a mesa, nem o serviço.
REVOKE ALL ON FUNCTION _frota_limpar_cadastros(text[], timestamptz, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION _frota_cadastros_desfazer() FROM PUBLIC, anon, authenticated, service_role;
