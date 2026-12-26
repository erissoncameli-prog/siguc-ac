-- 410 — Água: envio do app por função, escrita direta fechada, laudo que não se troca nem se apaga
--
-- 1. O app envia por agua_coleta_enviar(): idempotente por uuid_cliente, resolve a campanha e nunca
--    grava por cima do que já chegou. A correção de quem coletou vale enquanto a mesa não mexeu.
-- 2. Coletas, pontos, laboratórios, equipamentos e gabaritos só mudam pelas funções (senha +
--    justificativa). Prazos de preservação passam a ser do super_admin, como os limites do CONAMA.
--    Substitui a 271, que nunca foi aplicada.
-- 3. Todo arquivo de laudo fica em agua_laudo_arquivos, com SHA-256. Anexar outro não apaga o anterior.
-- 4. Equipamentos, gabaritos, prazos e limites entram na trilha de auditoria.
--
-- COMPATIBILIDADE: aparelho com o app abaixo da versão 54 ainda faz upsert direto em agua_coletas,
-- agua_campanhas e na foto. Por isso a policy de UPDATE dessas três continua, com o gatilho
-- trg_*_a_direta decidindo o que muda. Retirar os trechos marcados [compat] quando não houver mais
-- aparelho com versão anterior.
--
-- Em produção entrou em duas chamadas (26/12/2026): primeiro funções, tabela e gatilhos, depois as
-- seções 5 e 6 (410_agua_fechar_banco e 410_agua_fechar_banco_policies).

-- ── 1. Marca de que a mesa já mexeu ────────────────────────────
ALTER TABLE agua_coletas ADD COLUMN IF NOT EXISTS alterada_mesa_em timestamptz;
COMMENT ON COLUMN agua_coletas.alterada_mesa_em IS
  'Última gravação da mesa (agua_atualizar_coleta). Preenchida = o app não altera mais esta coleta.';

-- A coleta ainda é de quem coletou? Regra única do envio e do gatilho de compatibilidade.
CREATE OR REPLACE FUNCTION _agua_aberta_ao_app(c agua_coletas)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT c.status = 'aguardando_lab' AND c.laudo_url IS NULL AND c.alterada_mesa_em IS NULL AND c.excluido_em IS NULL
$$;

-- ── 2. Envio do app ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION agua_coleta_enviar(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_eu       uuid := auth.uid();
  v_uuid     uuid := (p->>'uuid_cliente')::uuid;
  v_corrige  boolean := COALESCE((p->>'corrigida')::boolean, false);
  v_ano      smallint := (p->>'campanha_ano')::smallint;
  v_ordem    ordem_campanha_agua := (p->>'campanha_ordem')::ordem_campanha_agua;
  v_lat      double precision := (p->>'lat')::double precision;
  v_lng      double precision := (p->>'lng')::double precision;
  v_atual    agua_coletas;
  v          agua_coletas;
BEGIN
  IF v_eu IS NULL OR NOT COALESCE(pode_editar('agua'), false) THEN
    RAISE EXCEPTION 'agua: Sua conta não tem permissão para enviar coletas. Fale com a gestão do módulo.' USING ERRCODE = '42501';
  END IF;
  IF v_uuid IS NULL THEN RAISE EXCEPTION 'agua: A coleta veio sem a identificação do aparelho.'; END IF;

  -- Dois envios da mesma coleta ao mesmo tempo: o segundo espera e vê o primeiro.
  PERFORM pg_advisory_xact_lock(hashtext('agua_coleta:' || v_uuid));
  SELECT * INTO v_atual FROM agua_coletas WHERE uuid_cliente = v_uuid FOR UPDATE;
  IF v_atual.id IS NOT NULL AND NOT v_corrige THEN
    RETURN jsonb_build_object('id', v_atual.id, 'codigo', v_atual.codigo_amostra, 'situacao', 'ja_recebida');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM agua_pontos_coleta WHERE id = (p->>'ponto_id')::uuid) THEN
    RAISE EXCEPTION 'agua: O ponto escolhido não existe mais no sistema. Atualize a lista de pontos e corrija a coleta.';
  END IF;
  IF p->>'data_coleta' IS NULL OR v_ano IS NULL OR v_ordem IS NULL THEN
    RAISE EXCEPTION 'agua: Faltou a data da coleta. Toque em Corrigir e informe.';
  END IF;
  IF v_lat NOT BETWEEN -90 AND 90 OR v_lng NOT BETWEEN -180 AND 180 THEN v_lat := NULL; END IF;

  v := v_atual;
  INSERT INTO agua_campanhas (ano, ordem) VALUES (v_ano, v_ordem) ON CONFLICT (ano, ordem) DO NOTHING;
  SELECT id INTO v.campanha_id FROM agua_campanhas WHERE ano = v_ano AND ordem = v_ordem;
  IF v_atual.id IS NULL THEN   -- quem coletou não muda numa correção
    SELECT id INTO v.coletor_id FROM usuarios WHERE id IN ((p->>'coletor_id')::uuid, v_eu) ORDER BY id = v_eu LIMIT 1;
  END IF;
  SELECT id INTO v.equipamento_id FROM agua_equipamentos WHERE id = (p->>'equipamento_id')::uuid;
  v.ponto_id       := (p->>'ponto_id')::uuid;
  v.data_coleta    := (p->>'data_coleta')::date;
  v.hora_coleta    := (p->>'hora_coleta')::time;
  v.temp_ar        := (p->>'temp_ar')::numeric;
  v.temp_amostra   := (p->>'temp_amostra')::numeric;
  v.ph             := (p->>'ph')::numeric;
  v.od             := (p->>'od')::numeric;
  v.turbidez       := (p->>'turbidez')::numeric;
  v.condutividade_eletrica := (p->>'condutividade_eletrica')::numeric;
  v.observacoes    := NULLIF(btrim(p->>'observacoes'), '');
  v.localizacao    := CASE WHEN v_lat IS NOT NULL AND v_lng IS NOT NULL THEN ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326) END;
  v.foto_url       := NULLIF(p->>'foto_url', '');
  v.codigo_amostra := COALESCE(NULLIF(btrim(p->>'codigo_amostra'), ''), v_atual.codigo_amostra);

  IF v.foto_url IS NOT NULL AND strpos(v.foto_url, '/agua-fotos-campo/' || v_uuid || '/') = 0 THEN
    RAISE EXCEPTION 'agua: A foto enviada não é desta coleta.';
  END IF;
  IF EXISTS (SELECT 1 FROM agua_coletas WHERE codigo_amostra = v.codigo_amostra AND id IS DISTINCT FROM v_atual.id) THEN
    RAISE EXCEPTION 'agua: O código % já foi usado em outra coleta. Toque em Corrigir e confira o código do frasco.', v.codigo_amostra;
  END IF;

  IF v_atual.id IS NULL THEN
    INSERT INTO agua_coletas (uuid_cliente, ponto_id, campanha_id, data_coleta, hora_coleta, coletor_id, criado_por, equipamento_id,
        temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica, codigo_amostra, observacoes, localizacao, foto_url)
      VALUES (v_uuid, v.ponto_id, v.campanha_id, v.data_coleta, v.hora_coleta, v.coletor_id, v_eu, v.equipamento_id,
        v.temp_ar, v.temp_amostra, v.ph, v.od, v.turbidez, v.condutividade_eletrica, v.codigo_amostra, v.observacoes, v.localizacao, v.foto_url)
      RETURNING id, codigo_amostra INTO v.id, v.codigo_amostra;
    RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'gravada');
  END IF;

  -- Correção que já tinha entrado (a resposta se perdeu no caminho): nada a fazer.
  IF v IS NOT DISTINCT FROM v_atual THEN
    RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'corrigida');
  END IF;
  IF NOT _agua_aberta_ao_app(v_atual) OR (v_eu = v_atual.coletor_id OR v_eu = v_atual.criado_por) IS NOT TRUE THEN
    RAISE EXCEPTION 'agua: Esta coleta já está no sistema e não pode mais ser corrigida pelo app. Peça a correção a quem cuida dos laudos e descarte esta cópia.';
  END IF;
  UPDATE agua_coletas SET ponto_id = v.ponto_id, campanha_id = v.campanha_id, data_coleta = v.data_coleta, hora_coleta = v.hora_coleta,
      equipamento_id = v.equipamento_id, temp_ar = v.temp_ar, temp_amostra = v.temp_amostra, ph = v.ph, od = v.od, turbidez = v.turbidez,
      condutividade_eletrica = v.condutividade_eletrica, codigo_amostra = v.codigo_amostra, observacoes = v.observacoes,
      localizacao = v.localizacao, foto_url = v.foto_url
    WHERE id = v.id;
  RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'corrigida');
END;
$$;

-- ── 3. Arquivos de laudo ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS agua_laudo_arquivos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coleta_id     uuid NOT NULL REFERENCES agua_coletas(id) ON DELETE RESTRICT,
  caminho       text NOT NULL UNIQUE,                                   -- no bucket agua-laudos
  sha256        text CHECK (sha256 ~ '^[0-9a-f]{64}$'),                 -- calculado no navegador ao enviar
  md5_servidor  text,                                                   -- o que o armazenamento mediu do mesmo arquivo
  tamanho       bigint,
  nome_original text,
  enviado_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  enviado_em    timestamptz NOT NULL DEFAULT now(),
  motivo        text
);
CREATE INDEX IF NOT EXISTS idx_agua_laudo_arquivos_coleta ON agua_laudo_arquivos (coleta_id, enviado_em DESC);
COMMENT ON TABLE agua_laudo_arquivos IS
  'Todo arquivo de laudo já anexado a uma coleta. O atual é o de agua_coletas.laudo_url; os outros são versões anteriores. Só inclusão, por agua_atualizar_coleta.';
ALTER TABLE agua_laudo_arquivos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agua_laudo_arq_select ON agua_laudo_arquivos;
CREATE POLICY agua_laudo_arq_select ON agua_laudo_arquivos FOR SELECT TO authenticated USING (pode_ver('agua'));
GRANT SELECT ON agua_laudo_arquivos TO authenticated;
-- Laudos anexados antes desta migration: sem SHA-256 do navegador, com o MD5 do armazenamento.
INSERT INTO agua_laudo_arquivos (coleta_id, caminho, md5_servidor, tamanho, enviado_por, enviado_em)
  SELECT c.id, o.name, btrim(o.metadata->>'eTag', '"'), (o.metadata->>'size')::bigint, u.id, o.created_at
    FROM agua_coletas c JOIN storage.objects o ON o.bucket_id = 'agua-laudos' AND strpos(c.laudo_url, '/agua-laudos/' || o.name) > 0
    LEFT JOIN usuarios u ON u.id::text = o.owner_id
  ON CONFLICT (caminho) DO NOTHING;

-- Confere o arquivo no armazenamento e o registra. Voltar a um arquivo já registrado da mesma coleta é aceito.
CREATE OR REPLACE FUNCTION _agua_laudo_registrar(p_coleta uuid, p_url text, p_arquivo jsonb, p_motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_caminho text := split_part(split_part(p_url, '/agua-laudos/', 2), '?', 1);
  v_sha     text := lower(p_arquivo->>'sha256');
  v_meta    jsonb;
BEGIN
  IF p_url IS NULL THEN
    RAISE EXCEPTION 'O laudo anexado não pode ser retirado. Se ele é de outra amostra, anexe o certo: o anterior fica no histórico.';
  END IF;
  IF v_caminho NOT LIKE p_coleta || '/%' THEN RAISE EXCEPTION 'O arquivo do laudo não é desta coleta.'; END IF;
  SELECT metadata INTO v_meta FROM storage.objects WHERE bucket_id = 'agua-laudos' AND name = v_caminho;
  IF NOT FOUND THEN RAISE EXCEPTION 'O arquivo do laudo não chegou ao sistema. Envie de novo.'; END IF;
  INSERT INTO agua_laudo_arquivos (coleta_id, caminho, sha256, md5_servidor, tamanho, nome_original, enviado_por, motivo)
    VALUES (p_coleta, v_caminho, v_sha, btrim(v_meta->>'eTag', '"'), (v_meta->>'size')::bigint, left(p_arquivo->>'nome', 200), auth.uid(), p_motivo)
    ON CONFLICT (caminho) DO NOTHING;
END;
$$;

-- Corpo da 408, mais: registro do laudo (chave 'laudo_arquivo' = {sha256, nome}) e alterada_mesa_em.
CREATE OR REPLACE FUNCTION public.agua_atualizar_coleta(p_id uuid, p_campos jsonb, p_justificativa text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_col text;
  v_arquivo jsonb := p_campos->'laudo_arquivo';
  v_laudo text;
BEGIN
  IF NOT pode_editar('agua') THEN
    RAISE EXCEPTION 'Sem permissão para editar dados de Qualidade da Água.';
  END IF;
  IF NOT agua_reauth_valida(5) THEN
    RAISE EXCEPTION 'REAUTH_NECESSARIA';
  END IF;
  IF char_length(btrim(COALESCE(p_justificativa,''))) < 20 THEN
    RAISE EXCEPTION 'Justificativa precisa de pelo menos 20 caracteres.';
  END IF;
  SELECT laudo_url INTO v_laudo FROM agua_coletas WHERE id = p_id AND excluido_em IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coleta não encontrada.';
  END IF;

  p_campos := p_campos - 'laudo_arquivo';
  FOR v_col IN SELECT jsonb_object_keys(p_campos) LOOP
    IF NOT (v_col = ANY(v_permitidas)) THEN
      RAISE EXCEPTION 'Campo não permitido: %', v_col;
    END IF;
  END LOOP;

  IF p_campos ? 'laudo_url' AND p_campos->>'laudo_url' IS DISTINCT FROM v_laudo THEN
    PERFORM _agua_laudo_registrar(p_id, p_campos->>'laudo_url', v_arquivo, p_justificativa);
  END IF;

  PERFORM set_config('app.justificativa', p_justificativa, true);

  UPDATE agua_coletas t SET (
    observacoes, data_coleta, hora_coleta, status, quarentena_motivo,
    laboratorio_id, laudo_url,
    temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica,
    dbo, nitrogenio_total, nitrogenio_amoniacal, nitratos, fosforo_total,
    ortofosfato_dissolvido, solidos_dissolvidos_totais, solidos_suspensao_totais,
    coliformes_termotolerantes, coliformes_totais, escherichia_coli,
    alcalinidade_total, carbono_organico_total, cloreto,
    condutividade_especifica, descarga_liquida,
    origem_dados, data_recebimento_laboratorio, equipamento_id, censurados,
    alterada_mesa_em
  ) = (
    SELECT
      observacoes, data_coleta, hora_coleta, status, quarentena_motivo,
      laboratorio_id, laudo_url,
      temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica,
      dbo, nitrogenio_total, nitrogenio_amoniacal, nitratos, fosforo_total,
      ortofosfato_dissolvido, solidos_dissolvidos_totais, solidos_suspensao_totais,
      coliformes_termotolerantes, coliformes_totais, escherichia_coli,
      alcalinidade_total, carbono_organico_total, cloreto,
      condutividade_especifica, descarga_liquida,
      origem_dados, data_recebimento_laboratorio, equipamento_id, censurados,
      now()
    FROM jsonb_populate_record(t, p_campos)
  )
  WHERE t.id = p_id;
END;
$function$;

-- ── 4. [compat] O que a escrita direta do app antigo ainda pode ────
-- Reenvio do app antigo cai no DO UPDATE: aqui ele vira "nada mudou", sem erro, para não prender a
-- fila do aparelho. Só a coleta ainda aberta, de quem coletou, aceita os campos do formulário.
CREATE OR REPLACE FUNCTION agua_coletas_escrita_direta()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v agua_coletas := OLD;
BEGIN
  IF current_user <> 'authenticated' THEN RETURN NEW; END IF;   -- funções do banco e rotinas do servidor
  IF NOT _agua_aberta_ao_app(OLD) OR auth.uid() IS DISTINCT FROM OLD.coletor_id THEN RETURN OLD; END IF;
  v.ponto_id := NEW.ponto_id; v.campanha_id := NEW.campanha_id; v.data_coleta := NEW.data_coleta; v.hora_coleta := NEW.hora_coleta;
  v.equipamento_id := NEW.equipamento_id; v.temp_ar := NEW.temp_ar; v.temp_amostra := NEW.temp_amostra; v.ph := NEW.ph; v.od := NEW.od;
  v.turbidez := NEW.turbidez; v.condutividade_eletrica := NEW.condutividade_eletrica; v.observacoes := NEW.observacoes;
  v.localizacao := NEW.localizacao; v.foto_url := NEW.foto_url;
  -- Código com cara de gerado que ninguém reservou é o do gatilho de INSERT no reenvio: o do frasco fica.
  IF NEW.codigo_amostra !~ '^COL-\d{4}-\d+$' OR EXISTS (SELECT 1 FROM agua_codigos_reservados WHERE codigo = NEW.codigo_amostra) THEN
    v.codigo_amostra := NEW.codigo_amostra;
  END IF;
  RETURN v;
END;
$$;
CREATE OR REPLACE TRIGGER trg_agua_coletas_a_direta BEFORE UPDATE ON agua_coletas
  FOR EACH ROW EXECUTE FUNCTION agua_coletas_escrita_direta();

CREATE OR REPLACE FUNCTION agua_campanhas_escrita_direta()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RETURN CASE WHEN current_user = 'authenticated' THEN OLD ELSE NEW END;
END;
$$;
CREATE OR REPLACE TRIGGER trg_agua_campanhas_a_direta BEFORE UPDATE ON agua_campanhas
  FOR EACH ROW EXECUTE FUNCTION agua_campanhas_escrita_direta();

-- ── 5. Policies ────────────────────────────────────────────────
DROP POLICY IF EXISTS agua_coletas_write ON agua_coletas;
DROP POLICY IF EXISTS agua_coletas_insert ON agua_coletas;
DROP POLICY IF EXISTS agua_coletas_update_app ON agua_coletas;
CREATE POLICY agua_coletas_insert ON agua_coletas FOR INSERT TO authenticated WITH CHECK (          -- [compat]
  pode_editar('agua') AND uuid_cliente IS NOT NULL AND status = 'aguardando_lab' AND laudo_url IS NULL AND excluido_em IS NULL
  AND num_nonnulls(dbo, nitrogenio_total, nitrogenio_amoniacal, nitratos, fosforo_total, ortofosfato_dissolvido, solidos_dissolvidos_totais,
    solidos_suspensao_totais, coliformes_termotolerantes, coliformes_totais, escherichia_coli, alcalinidade_total, carbono_organico_total,
    cloreto, condutividade_especifica, descarga_liquida) = 0);
CREATE POLICY agua_coletas_update_app ON agua_coletas FOR UPDATE TO authenticated                    -- [compat]
  USING (pode_editar('agua') AND uuid_cliente IS NOT NULL) WITH CHECK (pode_editar('agua'));

DROP POLICY IF EXISTS agua_campanhas_write ON agua_campanhas;
DROP POLICY IF EXISTS agua_campanhas_insert ON agua_campanhas;
DROP POLICY IF EXISTS agua_campanhas_update_app ON agua_campanhas;
CREATE POLICY agua_campanhas_insert ON agua_campanhas FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));      -- [compat]
CREATE POLICY agua_campanhas_update_app ON agua_campanhas FOR UPDATE TO authenticated USING (pode_editar('agua'));       -- [compat]

DROP POLICY IF EXISTS agua_pontos_write ON agua_pontos_coleta;
DROP POLICY IF EXISTS agua_pontos_insert ON agua_pontos_coleta;
CREATE POLICY agua_pontos_insert ON agua_pontos_coleta FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));
DROP POLICY IF EXISTS agua_lab_write ON agua_laboratorios;
DROP POLICY IF EXISTS agua_lab_insert ON agua_laboratorios;
CREATE POLICY agua_lab_insert ON agua_laboratorios FOR INSERT TO authenticated WITH CHECK (pode_editar('agua'));
DROP POLICY IF EXISTS agua_laudo_tpl_update ON agua_laudo_templates;
DROP POLICY IF EXISTS agua_laudo_tpl_delete ON agua_laudo_templates;
DROP POLICY IF EXISTS agua_prazos_insert ON agua_prazos_analise;
DROP POLICY IF EXISTS agua_prazos_update ON agua_prazos_analise;
DROP POLICY IF EXISTS agua_prazos_delete ON agua_prazos_analise;
DROP POLICY IF EXISTS agua_prazos_admin ON agua_prazos_analise;
CREATE POLICY agua_prazos_admin ON agua_prazos_analise FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Arquivos: laudo e foto não se trocam nem se apagam.
DROP POLICY IF EXISTS agua_laudos_update ON storage.objects;
DROP POLICY IF EXISTS agua_laudos_delete ON storage.objects;
DROP POLICY IF EXISTS agua_fotos_campo_delete ON storage.objects;
DROP POLICY IF EXISTS agua_fotos_campo_update ON storage.objects;
CREATE POLICY agua_fotos_campo_update ON storage.objects FOR UPDATE TO authenticated USING (         -- [compat] só o nome antigo, "foto.ext"
  bucket_id = 'agua-fotos-campo' AND pode_editar('agua') AND name ~ '/foto\.[a-z0-9]+$'
  AND NOT EXISTS (SELECT 1 FROM agua_coletas c WHERE c.uuid_cliente::text = split_part(name, '/', 1) AND NOT _agua_aberta_ao_app(c)));

-- ── 6. Permissões ──────────────────────────────────────────────
REVOKE ALL ON agua_campanhas, agua_codigos_reservados, agua_coletas, agua_coletas_contador, agua_equipamentos, agua_laboratorios,
  agua_laudo_arquivos, agua_laudo_templates, agua_limites_conama, agua_pontos_coleta, agua_prazos_analise,
  vw_agua_baseline_ponto, vw_agua_coletas_detalhe, vw_agua_valores_longos FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON agua_campanhas, agua_coletas FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON agua_equipamentos, agua_laboratorios, agua_laudo_templates, agua_pontos_coleta FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON agua_limites_conama, agua_prazos_analise FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON agua_codigos_reservados, agua_laudo_arquivos,
  vw_agua_baseline_ponto, vw_agua_coletas_detalhe, vw_agua_valores_longos FROM authenticated;
REVOKE ALL ON agua_coletas_contador FROM authenticated;

REVOKE ALL ON FUNCTION agua_coleta_enviar(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_coleta_enviar(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION _agua_aberta_ao_app(agua_coletas) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION _agua_aberta_ao_app(agua_coletas) TO authenticated;   -- usada na policy da foto e no gatilho
REVOKE ALL ON FUNCTION _agua_laudo_registrar(uuid, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION agua_coletas_escrita_direta() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION agua_campanhas_escrita_direta() FROM PUBLIC, anon, authenticated;

-- ── 7. Trilha ──────────────────────────────────────────────────
CREATE OR REPLACE TRIGGER trg_trilha_agua_equipamentos AFTER INSERT OR UPDATE OR DELETE ON agua_equipamentos
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
CREATE OR REPLACE TRIGGER trg_trilha_agua_laudo_templates AFTER INSERT OR UPDATE OR DELETE ON agua_laudo_templates
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
CREATE OR REPLACE TRIGGER trg_trilha_agua_prazos_analise AFTER INSERT OR UPDATE OR DELETE ON agua_prazos_analise
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
CREATE OR REPLACE TRIGGER trg_trilha_agua_limites_conama AFTER INSERT OR UPDATE OR DELETE ON agua_limites_conama
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('classe,parametro');

-- ── 8. LGPD: a tabela nova entra no tratamento da Água ─────────
UPDATE lgpd_tratamentos SET tabelas = array_append(tabelas, 'agua_laudo_arquivos')
 WHERE codigo = 'TRAT-018' AND NOT ('agua_laudo_arquivos' = ANY(tabelas));
