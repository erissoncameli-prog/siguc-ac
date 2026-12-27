-- 433 · Alertas do DETER gravados mais de uma vez (27/12/2026)
--
-- O gid do INPE muda a cada publicação ("49810_curr" hoje, "49873_curr" amanhã). `monitorar-alertas` reconhecia o alerta por ele, e desde
-- 28/11/2026 cada alerta dos últimos 45 dias entrava de novo todo dia: 1.850 linhas para 285 alertas em dezembro; nas nove UCs estaduais,
-- 136 linhas para 29 alertas. A função passou a usar data da imagem + ponto como chave (fonte_id, que já é único).
--
-- Aqui: guarda as cópias em `alertas_deter_433_copias`, religa o que apontava para elas, apaga as cópias e troca a chave do que ficou.
-- Nenhuma cópia tinha desfecho, ocorrência ou autuação (conferido). Alerta fora do Acre não foi tocado.
-- Depois desta migration: recarregar o período pela função, { "deter": { "desde": …, "ate": … } }, e rodar `_deter_casar_antigos()`.

CREATE TABLE IF NOT EXISTS alertas_deter_433_copias (LIKE alertas_ambientais);
ALTER TABLE alertas_deter_433_copias ADD COLUMN IF NOT EXISTS ficou_id uuid;
ALTER TABLE alertas_deter_433_copias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON alertas_deter_433_copias FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE alertas_deter_433_copias IS 'Cópias de alertas do DETER tiradas de alertas_ambientais pela 433 (ficou_id = a linha que ficou). Sem acesso pelo cliente. Pode ser apagada depois de conferida.';

-- Tira as cópias de uma lista (id, ficou_id): guarda, religa e apaga.
CREATE OR REPLACE FUNCTION _deter_tirar_copias(p_ids uuid[], p_ficou uuid[]) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n integer;
BEGIN
  IF EXISTS (SELECT 1 FROM alertas_ambientais a WHERE a.id = ANY (p_ids) AND (a.fonte <> 'DETER' OR a.ocorrencia_id IS NOT NULL OR a.numero_auto IS NOT NULL
             OR a.observacao_desfecho IS NOT NULL OR a.status_desfecho IS DISTINCT FROM 'sem_vistoria')) THEN
    RAISE EXCEPTION 'alerta: há cópia com trabalho registrado; nada foi apagado';
  END IF;
  INSERT INTO alertas_deter_433_copias SELECT a.*, x.f FROM unnest(p_ids, p_ficou) AS x(i, f) JOIN alertas_ambientais a ON a.id = x.i;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE projetos_analise p SET alerta_id = x.f FROM unnest(p_ids, p_ficou) AS x(i, f) WHERE p.alerta_id = x.i;
  UPDATE notificacoes n SET alerta_id = x.f FROM unnest(p_ids, p_ficou) AS x(i, f) WHERE n.alerta_id = x.i;
  UPDATE registros_campo r SET alerta_id = x.f FROM unnest(p_ids, p_ficou) AS x(i, f) WHERE r.alerta_id = x.i;
  DELETE FROM alertas_ambientais a WHERE a.id = ANY (p_ids);
  RETURN v_n;
END $$;

-- 1) A mesma linha gravada de novo (mesma data e mesmo ponto): fica a mais antiga. 2) O que ficou passa para a chave nova.
CREATE OR REPLACE FUNCTION _deter_tirar_repetidos() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[]; v_ficou uuid[]; v_n integer := 0;
BEGIN
  SELECT array_agg(id), array_agg(ficou) INTO v_ids, v_ficou FROM (
    SELECT id, first_value(id) OVER w AS ficou FROM alertas_ambientais WHERE fonte = 'DETER' AND geom IS NOT NULL
    WINDOW w AS (PARTITION BY data_referencia, round(ST_X(geom)::numeric, 4), round(ST_Y(geom)::numeric, 4) ORDER BY (poligono IS NULL), criado_em, id)
  ) q WHERE id <> ficou;
  IF v_ids IS NOT NULL THEN v_n := _deter_tirar_copias(v_ids, v_ficou); END IF;
  UPDATE alertas_ambientais SET fonte_id = 'DETER_' || data_referencia || '_' || round(ST_X(geom)::numeric, 4) || '_' || round(ST_Y(geom)::numeric, 4)
   WHERE fonte = 'DETER' AND poligono IS NOT NULL AND (fonte_id LIKE '%\_curr' OR fonte_id LIKE '%\_hist');
  RETURN v_n;
END $$;

-- Os alertas de antes de 28/11/2026 têm só um ponto (um vértice do desenho). Depois da recarga, o que cai no desenho de um alerta do mesmo dia é cópia dele.
CREATE OR REPLACE FUNCTION _deter_casar_antigos() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[]; v_ficou uuid[];
BEGIN
  SELECT array_agg(id), array_agg(ficou) INTO v_ids, v_ficou FROM (
    SELECT DISTINCT ON (a.id) a.id, n.id AS ficou FROM alertas_ambientais a
      JOIN alertas_ambientais n ON n.fonte = 'DETER' AND n.poligono IS NOT NULL AND n.data_referencia = a.data_referencia AND ST_DWithin(n.poligono, a.geom, 0.00015)
     WHERE a.fonte = 'DETER' AND a.poligono IS NULL AND a.geom IS NOT NULL ORDER BY a.id, ST_Distance(n.poligono, a.geom), n.id) q;
  RETURN CASE WHEN v_ids IS NULL THEN 0 ELSE _deter_tirar_copias(v_ids, v_ficou) END;
END $$;

REVOKE ALL ON FUNCTION _deter_tirar_copias(uuid[], uuid[]), _deter_tirar_repetidos(), _deter_casar_antigos() FROM PUBLIC, anon, authenticated;
