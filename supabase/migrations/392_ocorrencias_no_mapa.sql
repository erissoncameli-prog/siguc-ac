-- 392 — Ocorrências no Mapa das UCs (menu da DEUC, etapa 2). No histórico do banco: "391_ocorrencias_no_mapa"
-- (outra sessão usou o 391 no mesmo dia: 391_biomonitor_avisos_debio).
-- 1) ocorrencias.criado_por: a coluna não existia, e promover_registro_a_ocorrencia gravava nela — o
--    botão "Promover a ocorrência" da Validação de Campo (Brigadas) falhava em TODA chamada.
--    A referência é a auth.users, e não a usuarios, de propósito: uma 2ª chave para usuarios (já há
--    responsavel_id) tornaria ambíguo o embed usuarios(...) do PostgREST.
-- 2) A ocorrência promovida leva o ponto e a área do registro de campo; antes nascia sem localização e
--    não aparecia no mapa. A melhor área disponível: validada > medida > estimada.
-- 3) Conta sem linha ativa em usuarios (perfil NULL) passava pelo NOT IN. Agora é recusada.
ALTER TABLE ocorrencias ADD COLUMN IF NOT EXISTS criado_por uuid DEFAULT auth.uid()
  REFERENCES auth.users(id) ON DELETE SET NULL;
COMMENT ON COLUMN ocorrencias.criado_por IS 'Quem registrou (auth.uid() no momento do registro).';

CREATE OR REPLACE FUNCTION public.promover_registro_a_ocorrencia(
  p_rc_id uuid, p_titulo text, p_severidade severidade_ocorrencia DEFAULT 'media'::severidade_ocorrencia)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_perfil text; v_rc registros_campo%ROWTYPE; v_oc_id uuid; v_uc uuid;
BEGIN
  SELECT u.perfil INTO v_perfil FROM usuarios u WHERE u.id = auth.uid() AND u.ativo;
  IF v_perfil IS NULL OR v_perfil NOT IN ('gestor','super_admin','tecnico') THEN
    RAISE EXCEPTION 'Apenas gestor, técnico ou super_admin podem promover registros';
  END IF;
  IF length(btrim(coalesce(p_titulo, ''))) = 0 THEN RAISE EXCEPTION 'Informe o título da ocorrência'; END IF;

  -- trava a linha: dois cliques seguidos não criam duas ocorrências
  SELECT * INTO v_rc FROM registros_campo WHERE id = p_rc_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Registro de campo não encontrado'; END IF;
  IF v_rc.ocorrencia_id IS NOT NULL THEN RETURN v_rc.ocorrencia_id; END IF;

  v_uc := v_rc.uc_id;
  IF v_uc IS NULL AND v_rc.localizacao IS NOT NULL THEN
    SELECT e.id INTO v_uc
      FROM encontrar_uc_por_ponto(ST_Y(v_rc.localizacao)::numeric, ST_X(v_rc.localizacao)::numeric) e;
  END IF;
  IF v_uc IS NULL THEN RAISE EXCEPTION 'O registro não tem Unidade de Conservação: registre a ocorrência pelo Mapa das UCs'; END IF;

  INSERT INTO ocorrencias (uc_id, tipo, titulo, severidade, descricao, data_ocorrencia, status, criado_por,
                           localizacao, area_afetada_ha)
  VALUES (
    v_uc,
    CASE v_rc.natureza::text WHEN 'combate' THEN 'incendio'::tipo_ocorrencia ELSE 'outro'::tipo_ocorrencia END,
    btrim(p_titulo), p_severidade, v_rc.descricao,
    (v_rc.data_hora_evento AT TIME ZONE 'America/Rio_Branco')::date,
    'aberta', auth.uid(), v_rc.localizacao,
    COALESCE(v_rc.area_validada_ha, v_rc.area_medida_ha, v_rc.area_estimada_ha)
  ) RETURNING id INTO v_oc_id;

  UPDATE registros_campo SET ocorrencia_id = v_oc_id WHERE id = p_rc_id;
  RETURN v_oc_id;
END; $function$;

REVOKE ALL ON FUNCTION public.promover_registro_a_ocorrencia(uuid, text, severidade_ocorrencia) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promover_registro_a_ocorrencia(uuid, text, severidade_ocorrencia) TO authenticated, service_role;
