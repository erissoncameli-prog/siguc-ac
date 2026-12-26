-- 426 — Qualidade da Água: mesa nova (entrega 5 da revisão)
--
-- 1. Senha uma vez por sessão de lançamento (decisão do dono, 26/12/2026): vale 8 horas, não 5 minutos.
-- 2. Justificativa só ao mudar um valor já gravado, ao tirar uma coleta de "completa" e ao excluir. Preencher o que estava vazio não pede.
-- 3. Quem salva diz de qual versão partiu: se outra pessoa salvou antes, nada é gravado por cima (VERSAO_ANTIGA).
-- 4. Histórico da coleta em leitura aberta a quem vê o módulo (a trilha inteira segue só do super_admin).
-- 5. Exclusão pode ser desfeita.
-- 6. Campanha com datas e pontos previstos.
-- Compatível com a tela antiga: ela chama agua_atualizar_coleta sem p_versao e sempre manda justificativa.

-- ── 1. Senha ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION agua_reauth_valida(p_minutos int DEFAULT 480)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.mfa_amr_claims c
    JOIN auth.sessions s ON s.id = c.session_id
    WHERE s.user_id = auth.uid()
      AND c.authentication_method = 'password'
      AND c.updated_at > now() - (p_minutos || ' minutes')::interval
  );
$$;
COMMENT ON FUNCTION agua_reauth_valida(int) IS
  'Houve senha digitada nos últimos p_minutos (padrão 480 = uma sessão de lançamento), em qualquer sessão do usuário, inclusive o cliente isolado de js/reautenticar.js.';

-- A janela passa a morar só no padrão acima. Parte do corpo que está em produção, não do arquivo.
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT oid::regprocedure AS nome, pg_get_functiondef(oid) AS def FROM pg_proc
            WHERE pronamespace = 'public'::regnamespace AND prosrc LIKE '%agua_reauth_valida(5)%' LOOP
    EXECUTE replace(f.def, 'agua_reauth_valida(5)', 'agua_reauth_valida()');
  END LOOP;
END $$;

-- ── 2 e 3. Gravação da mesa ────────────────────────────────────
-- Fonte única de "mudou valor já gravado" (a tela repete a conta só para avisar antes: aguaMudancas em js/agua-lancamento.js).
CREATE OR REPLACE FUNCTION _agua_muda_gravado(antes agua_coletas, depois agua_coletas)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT (antes.status = 'completo' AND depois.status IS DISTINCT FROM 'completo') OR EXISTS (
    SELECT 1 FROM jsonb_each(to_jsonb(antes)) a
     WHERE a.key = ANY (ARRAY['data_coleta','hora_coleta','laboratorio_id','laudo_url','equipamento_id','data_recebimento_laboratorio',
        'temp_ar','temp_amostra','ph','od','turbidez','condutividade_eletrica','dbo','nitrogenio_total','nitrogenio_amoniacal','nitratos',
        'fosforo_total','ortofosfato_dissolvido','solidos_dissolvidos_totais','solidos_suspensao_totais','coliformes_termotolerantes',
        'coliformes_totais','escherichia_coli','alcalinidade_total','carbono_organico_total','cloreto','condutividade_especifica','descarga_liquida'])
       AND a.value <> 'null'
       AND (a.value IS DISTINCT FROM to_jsonb(depois)->a.key OR antes.censurados->a.key IS DISTINCT FROM depois.censurados->a.key));
$$;
REVOKE ALL ON FUNCTION _agua_muda_gravado(agua_coletas, agua_coletas) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS agua_atualizar_coleta(uuid, jsonb, text);
CREATE OR REPLACE FUNCTION agua_atualizar_coleta(p_id uuid, p_campos jsonb, p_justificativa text DEFAULT NULL, p_versao timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_permitidas text[] := ARRAY[
    'observacoes','data_coleta','hora_coleta','status','quarentena_motivo',
    'laboratorio_id','laudo_url',
    'temp_ar','temp_amostra','ph','od','turbidez','condutividade_eletrica',
    'dbo','nitrogenio_total','nitrogenio_amoniacal','nitratos','fosforo_total',
    'ortofosfato_dissolvido','solidos_dissolvidos_totais','solidos_suspensao_totais',
    'coliformes_termotolerantes','coliformes_totais','escherichia_coli',
    'alcalinidade_total','carbono_organico_total','cloreto',
    'condutividade_especifica','descarga_liquida',
    'origem_dados','data_recebimento_laboratorio','equipamento_id','censurados'
  ];
  v_col     text;
  v_arquivo jsonb := p_campos->'laudo_arquivo';
  v_just    text := NULLIF(btrim(COALESCE(p_justificativa, '')), '');
  v_antes   agua_coletas;
  v         agua_coletas;
BEGIN
  IF pode_editar('agua') IS NOT TRUE THEN
    RAISE EXCEPTION 'Sem permissão para editar dados de Qualidade da Água.';
  END IF;
  IF NOT agua_reauth_valida() THEN
    RAISE EXCEPTION 'REAUTH_NECESSARIA';
  END IF;
  SELECT * INTO v_antes FROM agua_coletas WHERE id = p_id AND excluido_em IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coleta não encontrada.';
  END IF;
  IF p_versao IS NOT NULL AND v_antes.atualizado_em IS DISTINCT FROM p_versao THEN
    RAISE EXCEPTION 'VERSAO_ANTIGA';
  END IF;

  p_campos := p_campos - 'laudo_arquivo';
  FOR v_col IN SELECT jsonb_object_keys(p_campos) LOOP
    IF NOT (v_col = ANY(v_permitidas)) THEN
      RAISE EXCEPTION 'Campo não permitido: %', v_col;
    END IF;
  END LOOP;

  v := jsonb_populate_record(v_antes, p_campos);
  IF char_length(COALESCE(v_just, '')) < 20 AND _agua_muda_gravado(v_antes, v) THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_NECESSARIA';
  END IF;
  IF v.laudo_url IS DISTINCT FROM v_antes.laudo_url THEN
    PERFORM _agua_laudo_registrar(p_id, v.laudo_url, v_arquivo, v_just);
  END IF;

  PERFORM set_config('app.justificativa', COALESCE(v_just, ''), true);

  UPDATE agua_coletas SET
    observacoes = v.observacoes, data_coleta = v.data_coleta, hora_coleta = v.hora_coleta, status = v.status, quarentena_motivo = v.quarentena_motivo,
    laboratorio_id = v.laboratorio_id, laudo_url = v.laudo_url,
    temp_ar = v.temp_ar, temp_amostra = v.temp_amostra, ph = v.ph, od = v.od, turbidez = v.turbidez, condutividade_eletrica = v.condutividade_eletrica,
    dbo = v.dbo, nitrogenio_total = v.nitrogenio_total, nitrogenio_amoniacal = v.nitrogenio_amoniacal, nitratos = v.nitratos, fosforo_total = v.fosforo_total,
    ortofosfato_dissolvido = v.ortofosfato_dissolvido, solidos_dissolvidos_totais = v.solidos_dissolvidos_totais, solidos_suspensao_totais = v.solidos_suspensao_totais,
    coliformes_termotolerantes = v.coliformes_termotolerantes, coliformes_totais = v.coliformes_totais, escherichia_coli = v.escherichia_coli,
    alcalinidade_total = v.alcalinidade_total, carbono_organico_total = v.carbono_organico_total, cloreto = v.cloreto,
    condutividade_especifica = v.condutividade_especifica, descarga_liquida = v.descarga_liquida,
    origem_dados = v.origem_dados, data_recebimento_laboratorio = v.data_recebimento_laboratorio, equipamento_id = v.equipamento_id, censurados = v.censurados,
    alterada_mesa_em = now()
  WHERE id = p_id;
END;
$$;
COMMENT ON FUNCTION agua_atualizar_coleta(uuid, jsonb, text, timestamptz) IS
  'Único caminho de alteração de coleta pela mesa. p_versao = atualizado_em que a tela abriu. Justificativa (20 letras) só quando muda valor já gravado.';
REVOKE ALL ON FUNCTION agua_atualizar_coleta(uuid, jsonb, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_atualizar_coleta(uuid, jsonb, text, timestamptz) TO authenticated;

-- ── 5. Desfazer a exclusão ─────────────────────────────────────
CREATE OR REPLACE FUNCTION agua_restaurar_coleta(p_id uuid, p_justificativa text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pode_editar('agua') IS NOT TRUE THEN RAISE EXCEPTION 'Sem permissão para editar dados de Qualidade da Água.'; END IF;
  IF NOT agua_reauth_valida() THEN RAISE EXCEPTION 'REAUTH_NECESSARIA'; END IF;
  IF char_length(btrim(COALESCE(p_justificativa, ''))) < 20 THEN RAISE EXCEPTION 'JUSTIFICATIVA_NECESSARIA'; END IF;
  PERFORM set_config('app.justificativa', p_justificativa, true);
  UPDATE agua_coletas SET excluido_em = NULL, excluido_por = NULL, exclusao_justificativa = NULL, alterada_mesa_em = now()
   WHERE id = p_id AND excluido_em IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta coleta não está excluída.'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION agua_restaurar_coleta(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_restaurar_coleta(uuid, text) TO authenticated;

-- ── 4. Histórico ───────────────────────────────────────────────
-- Quem, quando, o que mudou e por quê. Sem e-mail, IP nem navegador; endereço de arquivo vira só "sim".
CREATE OR REPLACE FUNCTION agua_coleta_historico(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_campos text[] := ARRAY['ponto_id','campanha_id','data_coleta','hora_coleta','codigo_amostra','laboratorio_id','equipamento_id','laudo_url','foto_url',
    'data_recebimento_laboratorio','temp_ar','temp_amostra','ph','od','turbidez','condutividade_eletrica','dbo','nitrogenio_total','nitrogenio_amoniacal',
    'nitratos','fosforo_total','ortofosfato_dissolvido','solidos_dissolvidos_totais','solidos_suspensao_totais','coliformes_termotolerantes',
    'coliformes_totais','escherichia_coli','alcalinidade_total','carbono_organico_total','cloreto','condutividade_especifica','descarga_liquida',
    'observacoes','status','quarentena_motivo','excluido_em'];
BEGIN
  IF pode_ver('agua') IS NOT TRUE THEN RETURN NULL; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('quando', t.quando, 'quem', t.usuario_nome, 'operacao', t.operacao,
             'justificativa', t.justificativa, 'mudancas', m.lista) ORDER BY t.seq DESC), '[]')
      FROM trilha_auditoria t
      CROSS JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('campo', k, 'de', _agua_legivel(k, t.dados_antes->>k), 'para', _agua_legivel(k, t.dados_depois->>k),
                 'de_limite', t.dados_antes->'censurados'->k, 'para_limite', t.dados_depois->'censurados'->k) ORDER BY o) AS lista
          FROM unnest(v_campos) WITH ORDINALITY u(k, o)
         WHERE t.operacao = 'UPDATE' AND (t.dados_antes->k IS DISTINCT FROM t.dados_depois->k
            OR t.dados_antes->'censurados'->k IS DISTINCT FROM t.dados_depois->'censurados'->k)) m
     WHERE t.tabela = 'agua_coletas' AND t.registro_id = p_id::text AND (t.operacao <> 'UPDATE' OR m.lista IS NOT NULL));
END;
$$;
CREATE OR REPLACE FUNCTION _agua_legivel(p_campo text, p_valor text)
RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN p_valor IS NULL THEN NULL
    WHEN p_campo = 'ponto_id'       THEN (SELECT nome FROM agua_pontos_coleta WHERE id = p_valor::uuid)
    WHEN p_campo = 'campanha_id'    THEN (SELECT nome FROM agua_campanhas WHERE id = p_valor::uuid)
    WHEN p_campo = 'laboratorio_id' THEN (SELECT nome FROM agua_laboratorios WHERE id = p_valor::uuid)
    WHEN p_campo = 'equipamento_id' THEN (SELECT nome FROM agua_equipamentos WHERE id = p_valor::uuid)
    WHEN p_campo IN ('laudo_url', 'foto_url', 'excluido_em') THEN 'sim'
    ELSE p_valor END;
$$;
REVOKE ALL ON FUNCTION _agua_legivel(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION agua_coleta_historico(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_coleta_historico(uuid) TO authenticated;

-- ── 6. Campanha: datas e pontos previstos ──────────────────────
ALTER TABLE agua_campanhas ADD COLUMN IF NOT EXISTS pontos_previstos uuid[];
COMMENT ON COLUMN agua_campanhas.pontos_previstos IS 'Pontos que a campanha pretende coletar. NULL = todos os pontos ativos.';

-- As datas são só do planejamento: quem diz a campanha de uma coleta segue sendo a data dela.
CREATE OR REPLACE FUNCTION agua_campanha_salvar(p_ano int, p_ordem text, p_inicio date, p_fim date, p_pontos uuid[], p_observacoes text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; d date; k record; v_ordem ordem_campanha_agua := p_ordem::ordem_campanha_agua;
BEGIN
  IF pode_editar('agua') IS NOT TRUE THEN RAISE EXCEPTION 'agua: Sua conta não pode mudar campanhas.' USING ERRCODE = '42501'; END IF;
  IF p_ano IS NULL OR v_ordem IS NULL OR p_ano NOT BETWEEN 2016 AND extract(year FROM CURRENT_DATE)::int + 2 THEN
    RAISE EXCEPTION 'agua: Escolha a campanha.';
  END IF;
  IF p_fim < p_inicio THEN RAISE EXCEPTION 'agua: O fim vem antes do começo.'; END IF;
  FOREACH d IN ARRAY ARRAY[p_inicio, p_fim] LOOP
    CONTINUE WHEN d IS NULL;
    SELECT * INTO k FROM _agua_campanha_da_data(d);
    IF (k.ano, k.ordem) IS DISTINCT FROM (p_ano::smallint, v_ordem) THEN
      RAISE EXCEPTION 'agua: % é de outra campanha. Coleta nesse dia não entraria nesta.', to_char(d, 'DD/MM/YYYY');
    END IF;
  END LOOP;
  IF p_pontos IS NOT NULL AND (cardinality(p_pontos) = 0 OR EXISTS (SELECT 1 FROM unnest(p_pontos) x WHERE NOT EXISTS (SELECT 1 FROM agua_pontos_coleta WHERE id = x))) THEN
    RAISE EXCEPTION 'agua: Escolha ao menos um ponto da lista.';
  END IF;
  INSERT INTO agua_campanhas (ano, ordem, data_inicio, data_fim, pontos_previstos, observacoes)
    VALUES (p_ano, v_ordem, p_inicio, p_fim, p_pontos, NULLIF(btrim(p_observacoes), ''))
    ON CONFLICT (ano, ordem) DO UPDATE SET data_inicio = EXCLUDED.data_inicio, data_fim = EXCLUDED.data_fim,
      pontos_previstos = EXCLUDED.pontos_previstos, observacoes = EXCLUDED.observacoes, atualizado_em = now()
    RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION agua_campanha_salvar(int, text, date, date, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_campanha_salvar(int, text, date, date, uuid[], text) TO authenticated;

-- ── LGPD ───────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET observacoes = observacoes ||
  ' Migration 426: quem vê o módulo passa a ler o histórico de cada coleta, com o nome de quem alterou e o motivo; sem e-mail nem endereço de rede.'
 WHERE codigo = 'TRAT-018' AND strpos(observacoes, 'Migration 426') = 0;
