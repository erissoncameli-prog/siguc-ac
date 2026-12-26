-- Limpeza dos registros de TESTE do módulo Frota (preparada em 26/12/2026).
--
-- ⚠️ AINDA NÃO APLICADA. Não é migration: só vira uma quando o dono do sistema aprovar a lista do que sai.
-- Aplicar este arquivo só cria as funções; quem apaga é a chamada de _frota_limpar_testes com a conferência (p_esperado).
--   1. prévia, sem apagar:  SELECT _frota_limpar_testes(p_ate => '…');
--   2. limpeza:             SELECT _frota_limpar_testes(p_ate => '…', p_esperado => '{"viagens": N, …}', …);
--   3. voltar atrás:        SELECT _frota_limpeza_desfazer();
-- Placa, leitura de painel e nome de pessoa vão só na chamada, nunca neste arquivo (repositório público).
-- As fotos ficam no Storage enquanto a cópia existir: sem o registro, ninguém chega até elas.

CREATE TABLE IF NOT EXISTS frota_limpeza_copia (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  acao text NOT NULL CHECK (acao IN ('apagado', 'alterado')),
  tabela text NOT NULL, registro jsonb NOT NULL, em timestamptz NOT NULL DEFAULT now());
ALTER TABLE frota_limpeza_copia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_limpeza_copia FROM PUBLIC, anon, authenticated;

-- p_ate: só sai o que foi CRIADO até aqui. p_esperado: os números que o dono viu; diferente disso, nada é apagado.
-- p_manutencao: inclui ordens de serviço e planos. p_leituras: {"<id do veículo>": número real do painel}; sem ela
-- o medidor volta a zero e o app aceita a próxima leitura como a primeira do veículo.
CREATE OR REPLACE FUNCTION _frota_limpar_testes(
  p_ate timestamptz, p_esperado jsonb DEFAULT NULL, p_manutencao boolean DEFAULT true,
  p_veiculos_teste uuid[] DEFAULT '{}', p_leituras jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE
  v_viag uuid[]; v_abast uuid[]; v_comun uuid[]; v_insp uuid[]; v_os uuid[] := '{}'; v_plan uuid[] := '{}'; v_notif uuid[];
  v_total jsonb; v_alvo record; v_n int; v_m int;
BEGIN
  LOCK TABLE frota_viagens, frota_abastecimentos, frota_comunicados_manutencao, frota_ordens_servico, frota_veiculos
    IN SHARE ROW EXCLUSIVE MODE;

  v_viag  := ARRAY(SELECT id FROM frota_viagens WHERE criado_em <= p_ate);
  v_abast := ARRAY(SELECT id FROM frota_abastecimentos WHERE criado_em <= p_ate);
  v_comun := ARRAY(SELECT id FROM frota_comunicados_manutencao WHERE criado_em <= p_ate);
  v_insp  := ARRAY(SELECT id FROM frota_inspecoes WHERE viagem_id = ANY (v_viag));
  IF p_manutencao THEN
    v_os   := ARRAY(SELECT id FROM frota_ordens_servico WHERE criado_em <= p_ate);
    v_plan := ARRAY(SELECT id FROM frota_planos_manutencao WHERE criado_em <= p_ate);
  END IF;
  -- Aviso de viagem, abastecimento e defeito; o de documento ou CNH vencendo não é teste e fica.
  v_notif := ARRAY(SELECT id FROM notificacoes n WHERE n.tipo = 'frota' AND (
      (n.criado_em <= p_ate AND (n.meta->>'subtipo' LIKE 'viagem\_%' OR n.meta->>'subtipo' IN ('defeito', 'lembrete_viagem', 'sla_atrasado')
                                 OR (p_manutencao AND n.meta->>'subtipo' = 'manutencao')))
      OR n.meta->>'viagem_id' = ANY (v_viag::text[]) OR n.meta->>'comunicado_id' = ANY (v_comun::text[])
      OR n.meta->>'ref_id' = ANY ((v_viag || v_abast || v_comun)::text[])));

  v_total := jsonb_build_object('viagens', cardinality(v_viag), 'abastecimentos', cardinality(v_abast), 'comunicados', cardinality(v_comun),
    'inspecoes', cardinality(v_insp), 'ordens_servico', cardinality(v_os), 'planos', cardinality(v_plan), 'veiculos', cardinality(p_veiculos_teste));
  IF p_esperado IS NULL THEN
    RETURN v_total || jsonb_build_object('previa', true, 'avisos', cardinality(v_notif));
  END IF;
  IF p_esperado IS DISTINCT FROM v_total THEN
    RAISE EXCEPTION 'limpeza: a lista mudou desde a aprovação. Aprovado: %. Agora: %. Nada foi apagado.', p_esperado, v_total;
  END IF;
  IF EXISTS (SELECT 1 FROM frota_limpeza_copia) THEN
    RAISE EXCEPTION 'limpeza: já existe uma cópia guardada de outra limpeza. Nada foi apagado.';
  END IF;
  IF EXISTS (SELECT 1 FROM frota_viagens WHERE id = ANY (v_viag) AND status = 'em_andamento') THEN
    RAISE EXCEPTION 'limpeza: há viagem em andamento na lista. Nada foi apagado.';
  END IF;

  -- Como estava o que será alterado, e não apagado
  INSERT INTO frota_limpeza_copia (acao, tabela, registro)
    SELECT 'alterado', 'frota_veiculos', to_jsonb(v) FROM frota_veiculos v WHERE NOT v.id = ANY (p_veiculos_teste)
    UNION ALL SELECT 'alterado', 'frota_contratos_combustivel', to_jsonb(c) FROM frota_contratos_combustivel c
    UNION ALL SELECT 'alterado', 'frota_abast_contador', to_jsonb(k) FROM frota_abast_contador k
    UNION ALL SELECT 'alterado', 'frota_os_contador', to_jsonb(k) FROM frota_os_contador k;

  -- Copia e apaga, dos dependentes para os principais. Registro novo que dependa de um de teste faz a chave estrangeira
  -- recusar, e tudo volta.
  FOR v_alvo IN SELECT * FROM (VALUES
      ('notificacoes_historico', 'notificacao_id', v_notif), ('notificacoes', 'id', v_notif),
      ('frota_inspecao_itens', 'inspecao_id', v_insp), ('frota_inspecoes', 'id', v_insp),
      ('frota_comunicados_manutencao', 'id', v_comun), ('frota_abastecimentos', 'id', v_abast),
      ('frota_viagem_passageiros', 'viagem_id', v_viag), ('frota_viagens', 'id', v_viag),
      ('frota_os_itens', 'os_id', v_os), ('frota_ordens_servico', 'id', v_os), ('frota_planos_manutencao', 'id', v_plan),
      ('frota_veiculo_motoristas', 'veiculo_id', p_veiculos_teste), ('frota_veiculo_documentos', 'veiculo_id', p_veiculos_teste),
      ('frota_multas', 'veiculo_id', p_veiculos_teste), ('frota_veiculos', 'id', p_veiculos_teste)
    ) a(tabela, coluna, ids)
  LOOP
    -- Necessidade específica do passageiro é dado de saúde: não vai para a cópia.
    EXECUTE format('INSERT INTO frota_limpeza_copia (acao, tabela, registro) SELECT ''apagado'', %L, to_jsonb(t) - ''necessidade_especifica'' FROM %I t WHERE t.%I = ANY ($1)',
      v_alvo.tabela, v_alvo.tabela, v_alvo.coluna) USING v_alvo.ids;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    EXECUTE format('DELETE FROM %I WHERE %I = ANY ($1)', v_alvo.tabela, v_alvo.coluna) USING v_alvo.ids;
    GET DIAGNOSTICS v_m = ROW_COUNT;
    IF v_n <> v_m THEN RAISE EXCEPTION 'limpeza: % copiou % e apagou %. Nada foi apagado.', v_alvo.tabela, v_n, v_m; END IF;
    v_total := v_total || jsonb_build_object(v_alvo.tabela, v_m);
  END LOOP;

  -- Medidor: leitura real informada ou a maior das que ficaram; sem nenhuma, zero.
  UPDATE frota_veiculos v SET
    hodometro_km    = CASE WHEN v.medidor = 'hodometro' THEN l.m ELSE v.hodometro_km END,
    horimetro_horas = CASE WHEN v.medidor = 'horimetro' THEN l.m ELSE v.horimetro_horas END,
    status = CASE WHEN v.status = 'em_viagem' AND NOT EXISTS (SELECT 1 FROM frota_viagens x WHERE x.veiculo_id = v.id AND x.status = 'em_andamento') THEN 'disponivel'
                  WHEN v.status = 'em_manutencao' AND p_manutencao AND NOT EXISTS (SELECT 1 FROM frota_ordens_servico o WHERE o.veiculo_id = v.id AND o.status IN ('aberta', 'em_andamento')) THEN 'disponivel'
                  ELSE v.status END
  FROM (SELECT ve.id, GREATEST(COALESCE((p_leituras->>ve.id::text)::numeric, 0),
          COALESCE((SELECT max(GREATEST(x.km_saida, x.horas_saida, x.km_chegada, x.horas_chegada)) FROM frota_viagens x WHERE x.veiculo_id = ve.id), 0),
          COALESCE((SELECT max(a.medida_no_abastecimento) FROM frota_abastecimentos a WHERE a.veiculo_id = ve.id AND a.status <> 'rejeitado'), 0)) AS m
        FROM frota_veiculos ve) l
  WHERE l.id = v.id;

  -- Numeração recomeça do que sobrou
  UPDATE frota_abast_contador k SET ultimo = COALESCE((SELECT max(split_part(codigo, '-', 3)::int) FROM frota_abastecimentos WHERE codigo LIKE 'ABAST-' || k.ano || '-%'), 0);
  UPDATE frota_os_contador k SET ultimo = COALESCE((SELECT max(split_part(codigo, '-', 3)::int) FROM frota_ordens_servico WHERE codigo LIKE 'OS-' || k.ano || '-%'), 0);
  RETURN v_total;
END $f$;

-- Volta tudo ao que era, até o primeiro abastecimento ou ordem de serviço de verdade: depois disso o código repetido
-- faz a volta ser recusada, sem mexer em nada, e a cópia segue lá para consulta. Os gatilhos das tabelas ficam desligados
-- durante a volta: senão ela geraria avisos, códigos e saldo de novo. Só não voltam a situação do veículo e o dado de saúde.
CREATE OR REPLACE FUNCTION _frota_limpeza_desfazer() RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE v_tabs text[]; v_t text; v_cols text; v_n int; v_total jsonb := '{}';
BEGIN
  -- Ordem contrária à da limpeza: primeiro os principais, depois quem depende deles
  v_tabs := ARRAY(SELECT tabela FROM frota_limpeza_copia WHERE acao = 'apagado' GROUP BY tabela ORDER BY min(id) DESC);
  IF cardinality(v_tabs) = 0 THEN RAISE EXCEPTION 'limpeza: não há cópia guardada para voltar'; END IF;
  FOREACH v_t IN ARRAY v_tabs LOOP EXECUTE format('ALTER TABLE %I DISABLE TRIGGER USER', v_t); END LOOP;
  FOREACH v_t IN ARRAY v_tabs LOOP
    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO v_cols
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = v_t AND is_generated = 'NEVER';
    EXECUTE format('INSERT INTO %1$I (%2$s) SELECT %2$s FROM jsonb_populate_recordset(NULL::%1$I, (SELECT jsonb_agg(registro ORDER BY id) FROM frota_limpeza_copia WHERE acao = ''apagado'' AND tabela = %1$L))', v_t, v_cols);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total || jsonb_build_object(v_t, v_n);
  END LOOP;
  FOREACH v_t IN ARRAY v_tabs LOOP EXECUTE format('ALTER TABLE %I ENABLE TRIGGER USER', v_t); END LOOP;
  UPDATE frota_veiculos v SET hodometro_km = GREATEST(v.hodometro_km, (c.registro->>'hodometro_km')::numeric), horimetro_horas = GREATEST(v.horimetro_horas, (c.registro->>'horimetro_horas')::numeric)
    FROM frota_limpeza_copia c WHERE c.acao = 'alterado' AND c.tabela = 'frota_veiculos' AND v.id = (c.registro->>'id')::uuid;
  UPDATE frota_contratos_combustivel k SET saldo_atual = k.saldo_atual - g.gasto
    FROM (SELECT (registro->>'contrato_id')::uuid AS id, sum(COALESCE((registro->>'valor_ajustado')::numeric, (registro->>'valor_total')::numeric)) AS gasto
          FROM frota_limpeza_copia WHERE acao = 'apagado' AND tabela = 'frota_abastecimentos' AND registro->>'status' = 'validado' GROUP BY 1) g
    WHERE g.id = k.id;
  UPDATE frota_abast_contador k SET ultimo = GREATEST(k.ultimo, (c.registro->>'ultimo')::int) FROM frota_limpeza_copia c WHERE c.tabela = 'frota_abast_contador' AND k.ano = (c.registro->>'ano')::int;
  UPDATE frota_os_contador k SET ultimo = GREATEST(k.ultimo, (c.registro->>'ultimo')::int) FROM frota_limpeza_copia c WHERE c.tabela = 'frota_os_contador' AND k.ano = (c.registro->>'ano')::int;
  DELETE FROM frota_limpeza_copia;
  RETURN v_total;
END $f$;

-- Só o banco executa: nem o app, nem a mesa, nem o serviço.
REVOKE ALL ON FUNCTION _frota_limpar_testes(timestamptz, jsonb, boolean, uuid[], jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION _frota_limpeza_desfazer() FROM PUBLIC, anon, authenticated, service_role;
