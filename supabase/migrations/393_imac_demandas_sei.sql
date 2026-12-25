-- 393 — Demandas ao IMAC: registro no SEI (25/12/2026)
-- Número do arquivo: 393. No banco de produção está registrada como "391_imac_demandas_sei" (três sessões escolheram 391 ao mesmo tempo).
--
-- Pedido do dono: as demandas também são registradas no SEI e precisam de campo próprio para acompanhar
-- (antes havia um campo só, "nº do ofício ou SEI", misturando os dois).
--
--   sei_processo  = nº do processo no SEI (ex.: 0000.000000/2026-00; o formato varia por instalação, por isso a
--                   conferência só exige algarismos, ponto, barra e hífen, terminando em /AAAA-DV)
--   sei_documento = nº do documento no SEI (só algarismos, o "número SEI" que aparece ao lado do documento)
--
-- Escrita só por imac_demanda_sei(), com a mesma permissão das outras ações (pode_editar('monitoramento') e
-- imac_acesso). Cada mudança vira evento na linha do tempo. Campos opcionais: nada impede o trabalho.
-- Preparado para a integração com o webservice do SEI (gerarProcedimento/incluirDocumento), que depende do cadastro
-- do SIGUC como sistema pelo administrador do SEI do Estado — quando vier, grava nas mesmas colunas.

ALTER TABLE imac_demandas
  ADD COLUMN IF NOT EXISTS sei_processo        text,
  ADD COLUMN IF NOT EXISTS sei_documento       text,
  ADD COLUMN IF NOT EXISTS sei_registrado_em   timestamptz,
  ADD COLUMN IF NOT EXISTS sei_registrado_por  uuid REFERENCES usuarios(id);

COMMENT ON COLUMN imac_demandas.sei_processo IS 'Nº do processo no SEI (migration 391). Só por imac_demanda_sei().';
COMMENT ON COLUMN imac_demandas.sei_documento IS 'Nº do documento no SEI, só algarismos (migration 391).';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'imac_demandas_sei_processo_formato') THEN
    ALTER TABLE imac_demandas ADD CONSTRAINT imac_demandas_sei_processo_formato
      CHECK (sei_processo IS NULL OR sei_processo ~ '^[0-9][0-9./-]{6,28}/[0-9]{4}-[0-9]{2}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'imac_demandas_sei_documento_formato') THEN
    ALTER TABLE imac_demandas ADD CONSTRAINT imac_demandas_sei_documento_formato
      CHECK (sei_documento IS NULL OR sei_documento ~ '^[0-9]{5,12}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS imac_demandas_sei_processo_idx ON imac_demandas (sei_processo) WHERE sei_processo IS NOT NULL;

-- Registrar / corrigir / limpar o SEI de uma demanda.
CREATE OR REPLACE FUNCTION imac_demanda_sei(p_id uuid, p_processo text, p_documento text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d imac_demandas%ROWTYPE;
  v_proc text := nullif(regexp_replace(coalesce(p_processo, ''), '\s', '', 'g'), '');
  v_doc  text := nullif(regexp_replace(coalesce(p_documento, ''), '[\s.]', '', 'g'), '');
  v_desc text;
BEGIN
  IF NOT pode_editar('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;
  SELECT * INTO d FROM imac_demandas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR NOT imac_acesso(d.uc_id, d.responsavel_id, d.criado_por) THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;
  IF v_proc IS NOT NULL AND v_proc !~ '^[0-9][0-9./-]{6,28}/[0-9]{4}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'imac: nº do processo SEI fora do formato (ex.: 0000.000000/2026-00)';
  END IF;
  IF v_doc IS NOT NULL AND v_doc !~ '^[0-9]{5,12}$' THEN
    RAISE EXCEPTION 'imac: nº do documento SEI deve ter só algarismos (5 a 12)';
  END IF;
  IF v_proc IS NOT DISTINCT FROM d.sei_processo AND v_doc IS NOT DISTINCT FROM d.sei_documento THEN RETURN; END IF;

  UPDATE imac_demandas
     SET sei_processo = v_proc, sei_documento = v_doc,
         sei_registrado_em = CASE WHEN v_proc IS NULL AND v_doc IS NULL THEN NULL ELSE now() END,
         sei_registrado_por = CASE WHEN v_proc IS NULL AND v_doc IS NULL THEN NULL ELSE auth.uid() END,
         atualizado_em = now()
   WHERE id = d.id;

  v_desc := CASE
    WHEN v_proc IS NULL AND v_doc IS NULL THEN 'Registro no SEI apagado'
    WHEN d.sei_processo IS NULL AND d.sei_documento IS NULL THEN 'Registrada no SEI'
    ELSE 'Registro no SEI corrigido' END
    || coalesce(' — processo ' || v_proc, '') || coalesce(', documento ' || v_doc, '');
  PERFORM _imac_evento(d.id, 'editada', v_desc,
    jsonb_build_object('sei_processo', v_proc, 'sei_documento', v_doc,
                       'antes', jsonb_build_object('sei_processo', d.sei_processo, 'sei_documento', d.sei_documento)));
END $$;
REVOKE ALL ON FUNCTION imac_demanda_sei(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION imac_demanda_sei(uuid, text, text) TO authenticated;

-- A view ganha as colunas novas AO FINAL (CREATE OR REPLACE VIEW não aceita outra ordem).
CREATE OR REPLACE VIEW vw_imac_demandas WITH (security_invoker = true) AS
 SELECT d.id, d.protocolo, d.assunto, d.tipo_documento, d.titulo, d.descricao, d.uc_id, d.responsavel_id, d.situacao,
    d.situacao_anterior, d.prazo_dias, d.enviado_em, d.prazo_base, d.prazo_em, d.numero_oficio, d.numero_processo,
    d.documento_bucket, d.documento_path, d.documento_sha256, d.reiteracoes, d.resposta_resultado, d.resposta_em,
    d.resposta_numero, d.resposta_resumo, d.resposta_path, d.resposta_sha256, d.atendido_sicar_em, d.concluido_em,
    d.conclusao, d.arquivado_motivo, d.car_solicitacao_id, d.criado_por, d.criado_em, d.atualizado_em,
    u.nome AS uc_nome,
    r.nome_completo AS responsavel_nome,
    CASE WHEN d.situacao = ANY (ARRAY['enviado', 'em_analise']) AND d.prazo_em IS NOT NULL
         THEN d.prazo_em - _imac_hoje() ELSE NULL::integer END AS dias_prazo,
    (SELECT count(*) FROM imac_demanda_vinculos v WHERE v.demanda_id = d.id AND v.ativo) AS n_vinculos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('tipo', v.tipo, 'ref', v.ref, 'rotulo', v.rotulo) ORDER BY v.criado_em), '[]'::jsonb)
       FROM imac_demanda_vinculos v WHERE v.demanda_id = d.id AND v.ativo) AS vinculos,
    (SELECT max(e.em) FROM imac_demanda_eventos e WHERE e.demanda_id = d.id) AS ultimo_evento_em,
    s.protocolo AS dossie_protocolo,
    d.sei_processo,
    d.sei_documento,
    d.sei_registrado_em
   FROM imac_demandas d
     LEFT JOIN unidades_conservacao u ON u.id = d.uc_id
     LEFT JOIN usuarios r ON r.id = d.responsavel_id
     LEFT JOIN car_solicitacoes_imac s ON s.id = d.car_solicitacao_id;
