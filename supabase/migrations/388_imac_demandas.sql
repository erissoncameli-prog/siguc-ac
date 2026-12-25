-- 388 — Demandas ao IMAC: registro único, fluxo, prazo e vínculo com o SICAR
--
-- Pedido do dono (25/12/2026): acompanhar no Painel do Gestor TODA demanda enviada ao IMAC
-- (não só o dossiê de cancelamento de CAR) e, quando o CAR pedido aparecer cancelado no
-- SICAR, ligar o fato ao pedido de origem — o IMAC pode nunca responder oficialmente.
-- Decisões: prazo padrão 30 dias; cancelamento visto no SICAR passa a demanda a
-- "atendido_sicar" sozinho; organização por ASSUNTO (CAR, alertas, ocorrências, embargos,
-- projetos de análise, outro); os demais departamentos entram depois (a demanda guarda o
-- setor de quem a criou só pelo criador; regra de acesso = grupo Gestão, monitoramento).
--
-- Desenho:
--   imac_demandas          — uma linha por demanda; situação, prazo, envio, resposta
--   imac_demanda_vinculos  — o que a demanda trata (CAR, alerta, ocorrência, embargo, projeto)
--   imac_demanda_eventos   — linha do tempo, só inclusão
--   imac_car_situacao      — situação no SICAR dos CARs ligados que ficam FORA das UCs da foto diária
-- Escrita só por RPC SECURITY DEFINER (pode_editar('monitoramento')); leitura pode_ver('monitoramento').
-- O dossiê do CAR na UC (car_solicitacoes_imac, migration 368) vira demanda por gatilho, e as
-- ações da demanda espelham o status antigo do dossiê (um lugar só para acompanhar).
-- Sem dado pessoal: a demanda guarda número do CAR, nunca titular.

-- ── Tabelas ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.imac_demandas_contador (
  ano    int PRIMARY KEY,
  ultimo int NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.imac_demandas (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo           text NOT NULL UNIQUE,
  assunto             text NOT NULL CHECK (assunto IN ('car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro')),
  tipo_documento      text NOT NULL CHECK (tipo_documento IN ('cancelamento_car', 'retificacao_car', 'oficio', 'memorando',
                        'parecer_tecnico', 'comunicacao_irregularidade', 'pedido_informacao', 'notificacao_declarante', 'outro')),
  titulo              text NOT NULL CHECK (length(trim(titulo)) >= 5),
  descricao           text,
  uc_id               uuid REFERENCES public.unidades_conservacao(id),
  responsavel_id      uuid REFERENCES public.usuarios(id),
  situacao            text NOT NULL DEFAULT 'rascunho'
                        CHECK (situacao IN ('rascunho', 'enviado', 'em_analise', 'respondido', 'conferir_sicar',
                                            'atendido_sicar', 'concluido', 'arquivado')),
  situacao_anterior   text,
  prazo_dias          int NOT NULL DEFAULT 30 CHECK (prazo_dias BETWEEN 1 AND 365),
  enviado_em          date,
  prazo_base          date,
  prazo_em            date,
  numero_oficio       text,
  numero_processo     text,
  documento_bucket    text,
  documento_path      text,
  documento_sha256    text,
  reiteracoes         int NOT NULL DEFAULT 0,
  resposta_resultado  text CHECK (resposta_resultado IN ('deferido', 'deferido_parcial', 'indeferido', 'pede_complemento', 'informativo')),
  resposta_em         date,
  resposta_numero     text,
  resposta_resumo     text,
  resposta_path       text,
  resposta_sha256     text,
  atendido_sicar_em   timestamptz,
  concluido_em        timestamptz,
  conclusao           text,
  arquivado_motivo    text,
  car_solicitacao_id  uuid UNIQUE REFERENCES public.car_solicitacoes_imac(id),
  criado_por          uuid REFERENCES public.usuarios(id),
  criado_em           timestamptz NOT NULL DEFAULT now(),
  atualizado_em       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS imac_demandas_situacao_idx ON public.imac_demandas (situacao);
CREATE INDEX IF NOT EXISTS imac_demandas_uc_idx ON public.imac_demandas (uc_id);

CREATE TABLE IF NOT EXISTS public.imac_demanda_vinculos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demanda_id      uuid NOT NULL REFERENCES public.imac_demandas(id),
  tipo            text NOT NULL CHECK (tipo IN ('car', 'alerta', 'ocorrencia', 'embargo', 'projeto')),
  ref             text NOT NULL,
  rotulo          text,
  sicar_no_envio  jsonb,
  sicar_visto     jsonb,
  ativo           boolean NOT NULL DEFAULT true,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (demanda_id, tipo, ref)
);
CREATE INDEX IF NOT EXISTS imac_vinculos_ref_idx ON public.imac_demanda_vinculos (tipo, ref) WHERE ativo;

CREATE TABLE IF NOT EXISTS public.imac_demanda_eventos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demanda_id        uuid NOT NULL REFERENCES public.imac_demandas(id),
  tipo              text NOT NULL CHECK (tipo IN ('criada', 'editada', 'enviada', 'em_analise', 'reiterada', 'respondida',
                                                  'sicar', 'concluida', 'arquivada', 'reaberta', 'nota')),
  descricao         text NOT NULL,
  dados             jsonb NOT NULL DEFAULT '{}'::jsonb,
  documento_bucket  text,
  documento_path    text,
  documento_sha256  text,
  por               uuid REFERENCES public.usuarios(id),
  em                timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS imac_eventos_demanda_idx ON public.imac_demanda_eventos (demanda_id, em);

CREATE TABLE IF NOT EXISTS public.imac_car_situacao (
  cod_imovel          text PRIMARY KEY,
  situacao            text,
  tipo_imovel         text,
  situacao_desde      timestamptz,
  situacao_desde_min  timestamptz,
  conferido_em        timestamptz NOT NULL DEFAULT now(),
  fonte               text
);

ALTER TABLE public.imac_demandas_contador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imac_demandas          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imac_demanda_vinculos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imac_demanda_eventos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imac_car_situacao      ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.imac_demandas_contador, public.imac_demandas, public.imac_demanda_vinculos,
              public.imac_demanda_eventos, public.imac_car_situacao FROM anon, authenticated;
GRANT SELECT ON public.imac_demandas, public.imac_demanda_vinculos, public.imac_demanda_eventos,
                public.imac_car_situacao TO authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['imac_demandas', 'imac_demanda_vinculos', 'imac_demanda_eventos', 'imac_car_situacao'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_ver') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (pode_ver(''monitoramento''))', t || '_ver', t);
    END IF;
  END LOOP;
END $$;

-- ── Bucket privado dos documentos (enviado, resposta, anexos; sem UPDATE/DELETE) ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('imac-documentos', 'imac-documentos', false, 26214400,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'])
ON CONFLICT (id) DO NOTHING;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'imac_documentos_ler') THEN
    CREATE POLICY imac_documentos_ler ON storage.objects
      FOR SELECT TO authenticated USING (bucket_id = 'imac-documentos' AND pode_ver('monitoramento'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'imac_documentos_enviar') THEN
    CREATE POLICY imac_documentos_enviar ON storage.objects
      FOR INSERT TO authenticated WITH CHECK (bucket_id = 'imac-documentos' AND pode_editar('monitoramento'));
  END IF;
END $$;

-- ── Auxiliares (internas) ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._imac_hoje()
RETURNS date LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date $$;
REVOKE EXECUTE ON FUNCTION public._imac_hoje() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._imac_hoje() TO authenticated;

CREATE OR REPLACE FUNCTION public._imac_protocolo()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_ano int := extract(year FROM _imac_hoje()); v_n int;
BEGIN
  INSERT INTO imac_demandas_contador (ano, ultimo) VALUES (v_ano, 1)
  ON CONFLICT (ano) DO UPDATE SET ultimo = imac_demandas_contador.ultimo + 1
  RETURNING ultimo INTO v_n;
  RETURN 'IMAC-' || v_ano || '-' || lpad(v_n::text, 4, '0');
END $$;

CREATE OR REPLACE FUNCTION public._imac_evento(p_demanda uuid, p_tipo text, p_desc text, p_dados jsonb DEFAULT '{}'::jsonb,
  p_bucket text DEFAULT NULL, p_path text DEFAULT NULL, p_sha text DEFAULT NULL, p_por uuid DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  INSERT INTO imac_demanda_eventos (demanda_id, tipo, descricao, dados, documento_bucket, documento_path, documento_sha256, por)
  VALUES (p_demanda, p_tipo, p_desc, coalesce(p_dados, '{}'::jsonb), p_bucket, p_path, p_sha, coalesce(p_por, auth.uid()));
$$;

-- Estado atual do CAR no SICAR: a foto diária (UCs estaduais) e, fora dela, o que foi conferido pelo código.
CREATE OR REPLACE FUNCTION public._imac_sicar_estado(p_cod text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT jsonb_build_object('situacao', i.situacao, 'tipo_imovel', i.tipo_imovel, 'geom_hash', i.geom_hash,
                               'situacao_desde', i.situacao_desde, 'situacao_desde_min', i.situacao_desde_min,
                               'fonte', 'foto_diaria', 'visto_em', i.ultimo_visto_em)
       FROM car_sicar_imoveis i WHERE i.cod_imovel = p_cod),
    (SELECT jsonb_build_object('situacao', s.situacao, 'tipo_imovel', s.tipo_imovel, 'geom_hash', NULL,
                               'situacao_desde', s.situacao_desde, 'situacao_desde_min', s.situacao_desde_min,
                               'fonte', 'consulta_por_codigo', 'visto_em', s.conferido_em)
       FROM imac_car_situacao s WHERE s.cod_imovel = p_cod));
$$;

CREATE OR REPLACE FUNCTION public._imac_data_br(p timestamptz)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT to_char(p AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY') $$;

-- Aviso no sino: responsável + gestor da UC (sem repetir a mesma referência).
CREATE OR REPLACE FUNCTION public._imac_avisar(p_demanda uuid, p_titulo text, p_msg text, p_subtipo text, p_ref text,
  p_incluir_autor boolean DEFAULT false)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE d imac_demandas%ROWTYPE; v_uid uuid; n int := 0;
BEGIN
  SELECT * INTO d FROM imac_demandas WHERE id = p_demanda;
  IF NOT FOUND THEN RETURN 0; END IF;
  FOR v_uid IN
    SELECT DISTINCT x FROM unnest(ARRAY[d.responsavel_id,
      (SELECT gestor_id FROM unidades_conservacao WHERE id = d.uc_id)]) x
     WHERE x IS NOT NULL AND (p_incluir_autor OR auth.uid() IS NULL OR x <> auth.uid())
  LOOP
    IF NOT EXISTS (SELECT 1 FROM notificacoes WHERE destinatario_id = v_uid AND meta->>'ref' = p_ref) THEN
      INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, uc_id, meta)
      VALUES ('sistema', p_titulo, p_msg, v_uid, auth.uid(), d.uc_id,
              jsonb_build_object('modulo', 'imac', 'subtipo', p_subtipo, 'demanda_id', d.id, 'ref', p_ref));
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;

-- Espelho no dossiê antigo (car_solicitacoes_imac): só transições que a regra da 368 aceitava.
CREATE OR REPLACE FUNCTION public._imac_espelho_car(p_demanda uuid, p_status text, p_obs text, p_ref text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_sol uuid; v_atual text; v_ok boolean;
BEGIN
  SELECT car_solicitacao_id INTO v_sol FROM imac_demandas WHERE id = p_demanda;
  IF v_sol IS NULL THEN RETURN; END IF;
  SELECT status INTO v_atual FROM car_solicitacoes_imac WHERE id = v_sol FOR UPDATE;
  IF v_atual IS NULL OR v_atual = p_status THEN RETURN; END IF;
  v_ok := (v_atual = 'emitido' AND p_status IN ('enviado_imac', 'arquivado'))
       OR (v_atual IN ('enviado_imac', 'declarante_notificado') AND p_status IN ('deferido', 'indeferido', 'retificado', 'arquivado'));
  IF NOT v_ok THEN RETURN; END IF;
  UPDATE car_solicitacoes_imac SET status = p_status, atualizado_em = now(),
    numero_oficio = CASE WHEN p_status = 'enviado_imac' THEN nullif(trim(coalesce(p_ref, '')), '') ELSE numero_oficio END
   WHERE id = v_sol;
  INSERT INTO car_solicitacoes_imac_historico (solicitacao_id, status_de, status_para, observacao, documento_ref, por)
  VALUES (v_sol, v_atual, p_status, nullif(trim(coalesce(p_obs, '')), ''), nullif(trim(coalesce(p_ref, '')), ''), auth.uid());
END $$;

-- Rótulo e conferência de um vínculo (o rótulo é montado aqui, nunca vem da tela).
CREATE OR REPLACE FUNCTION public._imac_vinculo_rotulo(p_tipo text, p_ref text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r text;
BEGIN
  IF p_tipo = 'car' THEN
    IF p_ref !~ '^AC-[0-9]{7}-[0-9A-F]{32}$' THEN RAISE EXCEPTION 'imac: número de CAR inválido: %', p_ref; END IF;
    RETURN p_ref;
  ELSIF p_tipo = 'embargo' AND p_ref !~ '^[0-9]{1,18}$' THEN
    RAISE EXCEPTION 'imac: referência inválida';
  ELSIF p_tipo <> 'embargo' AND p_ref !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'imac: referência inválida';
  ELSIF p_tipo = 'alerta' THEN
    SELECT upper(coalesce(a.fonte::text, 'alerta')) || ' · ' || coalesce(replace(a.tipo::text, '_', ' '), '') || ' · '
           || coalesce(to_char(coalesce(a.data_referencia, a.data_deteccao::date), 'DD/MM/YYYY'), 's/d')
           || coalesce(' · ' || replace(round(a.area_ha::numeric, 1)::text, '.', ',') || ' ha', '')
      INTO r FROM alertas_ambientais a WHERE a.id = p_ref::uuid;
  ELSIF p_tipo = 'ocorrencia' THEN
    SELECT coalesce(o.titulo, replace(o.tipo::text, '_', ' ')) || coalesce(' · ' || to_char(o.data_ocorrencia, 'DD/MM/YYYY'), '')
      INTO r FROM ocorrencias o WHERE o.id = p_ref::uuid;
  ELSIF p_tipo = 'embargo' THEN
    SELECT upper(e.fonte) || ' · ' || coalesce('Termo ' || e.num_termo, 'Auto ' || e.num_auto, 'embargo')
           || coalesce(' · ' || to_char(e.data_embargo, 'DD/MM/YYYY'), '')
      INTO r FROM embargos_ambientais e WHERE e.id = p_ref::bigint;
  ELSIF p_tipo = 'projeto' THEN
    SELECT p.titulo INTO r FROM projetos_analise p WHERE p.id = p_ref::uuid;
  END IF;
  IF r IS NULL THEN RAISE EXCEPTION 'imac: % não encontrado', p_tipo; END IF;
  RETURN r;
END $$;

-- Grava a lista de vínculos (os que saem ficam inativos, nada se apaga).
CREATE OR REPLACE FUNCTION public._imac_gravar_vinculos(p_demanda uuid, p_vinc jsonb, p_enviado boolean)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v jsonb; v_tipo text; v_ref text; v_lista text[] := '{}'; n int := 0;
BEGIN
  FOR v IN SELECT * FROM jsonb_array_elements(coalesce(p_vinc, '[]'::jsonb)) LOOP
    v_tipo := v->>'tipo';
    v_ref := trim(v->>'ref');
    IF v_tipo = 'car' THEN v_ref := upper(v_ref); END IF;
    IF v_ref IS NULL OR v_ref = '' THEN CONTINUE; END IF;
    v_lista := array_append(v_lista, v_tipo || '|' || v_ref);
    INSERT INTO imac_demanda_vinculos (demanda_id, tipo, ref, rotulo, sicar_no_envio)
    VALUES (p_demanda, v_tipo, v_ref, _imac_vinculo_rotulo(v_tipo, v_ref),
            CASE WHEN v_tipo = 'car' AND p_enviado THEN _imac_sicar_estado(v_ref) END)
    ON CONFLICT (demanda_id, tipo, ref) DO UPDATE SET ativo = true;
    n := n + 1;
  END LOOP;
  IF n > 60 THEN RAISE EXCEPTION 'imac: no máximo 60 itens ligados por demanda'; END IF;
  UPDATE imac_demanda_vinculos SET ativo = false
   WHERE demanda_id = p_demanda AND ativo AND NOT (tipo || '|' || ref = ANY (v_lista));
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public._imac_conferir_documento(p_demanda uuid, p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_path IS NULL THEN RETURN; END IF;
  IF p_path NOT LIKE p_demanda::text || '/%' THEN RAISE EXCEPTION 'imac: arquivo fora da pasta da demanda'; END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'imac-documentos' AND name = p_path) THEN
    RAISE EXCEPTION 'imac: o arquivo não chegou ao armazenamento — envie de novo';
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public._imac_protocolo(), public._imac_evento(uuid, text, text, jsonb, text, text, text, uuid),
  public._imac_sicar_estado(text), public._imac_avisar(uuid, text, text, text, text, boolean),
  public._imac_espelho_car(uuid, text, text, text), public._imac_vinculo_rotulo(text, text),
  public._imac_gravar_vinculos(uuid, jsonb, boolean), public._imac_conferir_documento(uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._imac_data_br(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._imac_data_br(timestamptz) TO authenticated;

-- ── Criar / editar ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.imac_demanda_salvar(p jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE d imac_demandas%ROWTYPE; v_id uuid := nullif(p->>'id', '')::uuid; v_mud text[] := '{}';
  v_resp uuid := coalesce(nullif(p->>'responsavel_id', '')::uuid, auth.uid());
  v_prazo int := coalesce(nullif(p->>'prazo_dias', '')::int, 30);
BEGIN
  IF NOT pode_editar('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão para registrar demandas ao IMAC'; END IF;
  IF length(trim(coalesce(p->>'titulo', ''))) < 5 THEN RAISE EXCEPTION 'imac: escreva o assunto da demanda (mínimo 5 letras)'; END IF;
  IF v_resp IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = v_resp AND ativo) THEN
    RAISE EXCEPTION 'imac: responsável inválido';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO imac_demandas (protocolo, assunto, tipo_documento, titulo, descricao, uc_id, responsavel_id, prazo_dias, criado_por)
    VALUES (_imac_protocolo(), p->>'assunto', p->>'tipo_documento', trim(p->>'titulo'), nullif(trim(coalesce(p->>'descricao', '')), ''),
            nullif(p->>'uc_id', '')::uuid, v_resp, v_prazo, auth.uid())
    RETURNING * INTO d;
    PERFORM _imac_gravar_vinculos(d.id, p->'vinculos', false);
    PERFORM _imac_evento(d.id, 'criada', 'Demanda registrada');
    RETURN d.id;
  END IF;

  SELECT * INTO d FROM imac_demandas WHERE id = v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;
  IF d.situacao IN ('concluido', 'arquivado') THEN RAISE EXCEPTION 'imac: demanda encerrada — reabra para editar'; END IF;
  IF d.situacao <> 'rascunho' AND (p->>'assunto' IS DISTINCT FROM d.assunto OR p->>'tipo_documento' IS DISTINCT FROM d.tipo_documento) THEN
    RAISE EXCEPTION 'imac: assunto e tipo de documento só mudam antes do envio';
  END IF;
  IF trim(p->>'titulo') IS DISTINCT FROM d.titulo THEN v_mud := array_append(v_mud, 'assunto'); END IF;
  IF nullif(trim(coalesce(p->>'descricao', '')), '') IS DISTINCT FROM d.descricao THEN v_mud := array_append(v_mud, 'descrição'); END IF;
  IF nullif(p->>'uc_id', '')::uuid IS DISTINCT FROM d.uc_id THEN v_mud := array_append(v_mud, 'UC'); END IF;
  IF v_resp IS DISTINCT FROM d.responsavel_id THEN v_mud := array_append(v_mud, 'responsável'); END IF;
  IF v_prazo IS DISTINCT FROM d.prazo_dias THEN v_mud := array_append(v_mud, 'prazo'); END IF;
  UPDATE imac_demandas SET assunto = p->>'assunto', tipo_documento = p->>'tipo_documento', titulo = trim(p->>'titulo'),
         descricao = nullif(trim(coalesce(p->>'descricao', '')), ''), uc_id = nullif(p->>'uc_id', '')::uuid,
         responsavel_id = v_resp, prazo_dias = v_prazo,
         prazo_em = CASE WHEN prazo_base IS NOT NULL THEN prazo_base + v_prazo ELSE prazo_em END,
         atualizado_em = now()
   WHERE id = d.id;
  IF p ? 'vinculos' THEN PERFORM _imac_gravar_vinculos(d.id, p->'vinculos', d.enviado_em IS NOT NULL); END IF;
  IF array_length(v_mud, 1) > 0 OR p ? 'vinculos' THEN
    PERFORM _imac_evento(d.id, 'editada', 'Dados alterados' || CASE WHEN array_length(v_mud, 1) > 0 THEN ': ' || array_to_string(v_mud, ', ') ELSE '' END);
  END IF;
  IF v_resp IS DISTINCT FROM d.responsavel_id THEN
    PERFORM _imac_avisar(d.id, 'Demanda ao IMAC ' || d.protocolo || ' agora é sua', d.titulo, 'imac_responsavel',
                         'imac_resp_' || d.id || '_' || v_resp);
  END IF;
  RETURN d.id;
END $$;

-- ── Ações do fluxo ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.imac_demanda_acao(p_id uuid, p_acao text, p jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE d imac_demandas%ROWTYPE; v_data date := coalesce(nullif(p->>'data', '')::date, _imac_hoje());
  v_txt text := nullif(trim(coalesce(p->>'texto', '')), ''); v_num text := nullif(trim(coalesce(p->>'numero', '')), '');
  v_path text := nullif(p->>'documento_path', ''); v_sha text := nullif(p->>'documento_sha256', '');
  v_prazo int; v_novo text; v_res text := nullif(p->>'resultado', '');
  ROT_RES CONSTANT jsonb := '{"deferido":"Deferido","deferido_parcial":"Deferido em parte","indeferido":"Indeferido","pede_complemento":"Pede complemento","informativo":"Resposta informativa"}';
BEGIN
  IF NOT pode_editar('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;
  SELECT * INTO d FROM imac_demandas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'imac: demanda inexistente'; END IF;
  IF v_data > _imac_hoje() THEN RAISE EXCEPTION 'imac: a data não pode ser no futuro'; END IF;
  IF v_data < date '2000-01-01' THEN RAISE EXCEPTION 'imac: data inválida'; END IF;
  PERFORM _imac_conferir_documento(d.id, v_path);
  v_prazo := coalesce(nullif(p->>'prazo_dias', '')::int, d.prazo_dias);
  IF v_prazo NOT BETWEEN 1 AND 365 THEN RAISE EXCEPTION 'imac: prazo entre 1 e 365 dias'; END IF;

  IF p_acao = 'enviar' THEN
    IF NOT (d.situacao = 'rascunho' OR (d.situacao = 'respondido' AND d.resposta_resultado = 'pede_complemento')) THEN
      RAISE EXCEPTION 'imac: esta demanda não está pronta para envio';
    END IF;
    IF length(coalesce(v_num, '')) < 3 THEN RAISE EXCEPTION 'imac: informe o nº do ofício ou do processo SEI do envio'; END IF;
    UPDATE imac_demandas SET situacao = 'enviado', situacao_anterior = d.situacao,
           enviado_em = coalesce(enviado_em, v_data), prazo_base = v_data, prazo_dias = v_prazo, prazo_em = v_data + v_prazo,
           numero_oficio = v_num,
           documento_bucket = CASE WHEN v_path IS NOT NULL THEN 'imac-documentos' ELSE documento_bucket END,
           documento_path = coalesce(v_path, documento_path), documento_sha256 = CASE WHEN v_path IS NOT NULL THEN v_sha ELSE documento_sha256 END,
           atualizado_em = now()
     WHERE id = d.id;
    UPDATE imac_demanda_vinculos SET sicar_no_envio = _imac_sicar_estado(ref)
     WHERE demanda_id = d.id AND ativo AND tipo = 'car' AND sicar_no_envio IS NULL;
    PERFORM _imac_evento(d.id, 'enviada',
      CASE WHEN d.situacao = 'respondido' THEN 'Complemento enviado ao IMAC — ' ELSE 'Enviado ao IMAC — ' END || v_num
      || ' · prazo até ' || to_char(v_data + v_prazo, 'DD/MM/YYYY'),
      jsonb_build_object('numero', v_num, 'data', v_data, 'prazo_dias', v_prazo), CASE WHEN v_path IS NOT NULL THEN 'imac-documentos' END, v_path, v_sha);
    PERFORM _imac_espelho_car(d.id, 'enviado_imac', NULL, v_num);

  ELSIF p_acao = 'em_analise' THEN
    IF d.situacao <> 'enviado' THEN RAISE EXCEPTION 'imac: só demanda enviada passa para "em análise"'; END IF;
    IF length(coalesce(v_num, '')) < 3 THEN RAISE EXCEPTION 'imac: informe o nº do processo no IMAC'; END IF;
    UPDATE imac_demandas SET situacao = 'em_analise', situacao_anterior = d.situacao, numero_processo = v_num, atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'em_analise', 'IMAC abriu o processo ' || v_num || coalesce(' — ' || v_txt, ''), jsonb_build_object('numero', v_num, 'data', v_data));

  ELSIF p_acao = 'reiterar' THEN
    IF d.situacao NOT IN ('enviado', 'em_analise') THEN RAISE EXCEPTION 'imac: só se cobra demanda que aguarda o IMAC'; END IF;
    IF length(coalesce(v_num, '')) < 3 THEN RAISE EXCEPTION 'imac: informe o nº do ofício de cobrança'; END IF;
    UPDATE imac_demandas SET reiteracoes = reiteracoes + 1, prazo_base = v_data, prazo_dias = v_prazo, prazo_em = v_data + v_prazo,
           atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'reiterada', (d.reiteracoes + 1) || 'ª cobrança enviada — ' || v_num || ' · novo prazo até '
      || to_char(v_data + v_prazo, 'DD/MM/YYYY'), jsonb_build_object('numero', v_num, 'data', v_data, 'prazo_dias', v_prazo),
      CASE WHEN v_path IS NOT NULL THEN 'imac-documentos' END, v_path, v_sha);

  ELSIF p_acao = 'responder' THEN
    IF d.situacao NOT IN ('enviado', 'em_analise', 'conferir_sicar', 'atendido_sicar') THEN
      RAISE EXCEPTION 'imac: esta demanda não aguarda resposta';
    END IF;
    IF NOT (ROT_RES ? coalesce(v_res, '')) THEN RAISE EXCEPTION 'imac: escolha o resultado da resposta'; END IF;
    IF length(coalesce(v_txt, '')) < 10 THEN RAISE EXCEPTION 'imac: resuma a resposta do IMAC (mínimo 10 letras)'; END IF;
    v_novo := CASE WHEN coalesce((p->>'concluir')::boolean, true) AND v_res <> 'pede_complemento' THEN 'concluido' ELSE 'respondido' END;
    UPDATE imac_demandas SET situacao = v_novo, situacao_anterior = d.situacao, resposta_resultado = v_res, resposta_em = v_data,
           resposta_numero = v_num, resposta_resumo = v_txt,
           resposta_path = coalesce(v_path, resposta_path), resposta_sha256 = CASE WHEN v_path IS NOT NULL THEN v_sha ELSE resposta_sha256 END,
           concluido_em = CASE WHEN v_novo = 'concluido' THEN now() END,
           conclusao = CASE WHEN v_novo = 'concluido' THEN 'Concluída com a resposta oficial do IMAC' END,
           atualizado_em = now()
     WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'respondida', 'Resposta do IMAC: ' || (ROT_RES->>v_res) || coalesce(' — ' || v_num, '') || '. ' || v_txt,
      jsonb_build_object('resultado', v_res, 'numero', v_num, 'data', v_data), CASE WHEN v_path IS NOT NULL THEN 'imac-documentos' END, v_path, v_sha);
    IF v_novo = 'concluido' THEN PERFORM _imac_evento(d.id, 'concluida', 'Concluída com a resposta oficial'); END IF;
    IF v_res IN ('deferido', 'deferido_parcial') THEN PERFORM _imac_espelho_car(d.id, 'deferido', v_txt, v_num);
    ELSIF v_res = 'indeferido' THEN PERFORM _imac_espelho_car(d.id, 'indeferido', v_txt, v_num); END IF;

  ELSIF p_acao = 'concluir' THEN
    IF d.situacao NOT IN ('respondido', 'atendido_sicar', 'conferir_sicar') THEN RAISE EXCEPTION 'imac: esta demanda não pode ser concluída agora'; END IF;
    IF d.situacao <> 'respondido' AND length(coalesce(v_txt, '')) < 10 THEN
      RAISE EXCEPTION 'imac: explique a conclusão sem resposta oficial (mínimo 10 letras)';
    END IF;
    UPDATE imac_demandas SET situacao = 'concluido', situacao_anterior = d.situacao, concluido_em = now(),
           conclusao = coalesce(v_txt, CASE WHEN d.situacao = 'respondido' THEN 'Concluída com a resposta oficial do IMAC' END),
           atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'concluida', CASE WHEN d.situacao = 'respondido' THEN 'Concluída' ELSE 'Concluída sem resposta oficial do IMAC' END
      || coalesce(' — ' || v_txt, ''));

  ELSIF p_acao = 'confirmar_sicar' THEN
    IF d.situacao <> 'conferir_sicar' THEN RAISE EXCEPTION 'imac: nada a confirmar'; END IF;
    UPDATE imac_demandas SET situacao = 'atendido_sicar', atendido_sicar_em = coalesce(atendido_sicar_em, now()), atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'sicar', 'Conferido: a mudança no SICAR atende a demanda' || coalesce(' — ' || v_txt, ''));

  ELSIF p_acao = 'descartar_sicar' THEN
    IF d.situacao <> 'conferir_sicar' THEN RAISE EXCEPTION 'imac: nada a descartar'; END IF;
    IF length(coalesce(v_txt, '')) < 10 THEN RAISE EXCEPTION 'imac: diga por que a mudança não atende (mínimo 10 letras)'; END IF;
    UPDATE imac_demandas SET situacao = coalesce(nullif(d.situacao_anterior, 'conferir_sicar'), 'enviado'), atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'sicar', 'Conferido: a mudança no SICAR NÃO atende a demanda — ' || v_txt);

  ELSIF p_acao = 'arquivar' THEN
    IF d.situacao IN ('concluido', 'arquivado') THEN RAISE EXCEPTION 'imac: demanda já encerrada'; END IF;
    IF length(coalesce(v_txt, '')) < 10 THEN RAISE EXCEPTION 'imac: diga o motivo do arquivamento (mínimo 10 letras)'; END IF;
    UPDATE imac_demandas SET situacao = 'arquivado', situacao_anterior = d.situacao, arquivado_motivo = v_txt, atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'arquivada', 'Arquivada — ' || v_txt);
    PERFORM _imac_espelho_car(d.id, 'arquivado', v_txt, NULL);

  ELSIF p_acao = 'reabrir' THEN
    IF d.situacao NOT IN ('concluido', 'arquivado') THEN RAISE EXCEPTION 'imac: só se reabre demanda encerrada'; END IF;
    IF length(coalesce(v_txt, '')) < 10 THEN RAISE EXCEPTION 'imac: diga o motivo da reabertura (mínimo 10 letras)'; END IF;
    UPDATE imac_demandas SET situacao = CASE WHEN enviado_em IS NULL THEN 'rascunho' ELSE 'enviado' END, situacao_anterior = d.situacao,
           concluido_em = NULL, atualizado_em = now() WHERE id = d.id;
    PERFORM _imac_evento(d.id, 'reaberta', 'Reaberta — ' || v_txt);

  ELSIF p_acao = 'nota' THEN
    IF v_txt IS NULL AND v_path IS NULL THEN RAISE EXCEPTION 'imac: escreva a anotação ou anexe um arquivo'; END IF;
    PERFORM _imac_evento(d.id, 'nota', coalesce(v_txt, 'Arquivo anexado'), '{}'::jsonb,
      CASE WHEN v_path IS NOT NULL THEN 'imac-documentos' END, v_path, v_sha);
  ELSE
    RAISE EXCEPTION 'imac: ação desconhecida';
  END IF;

  IF p_acao <> 'nota' AND d.responsavel_id IS DISTINCT FROM auth.uid() THEN
    PERFORM _imac_avisar(d.id, 'Demanda ao IMAC ' || d.protocolo || ': ' || replace(p_acao, '_', ' '), d.titulo, 'imac_acao',
                         'imac_acao_' || d.id || '_' || p_acao || '_' || extract(epoch FROM clock_timestamp())::bigint);
  END IF;
END $$;

-- ── Leitura ─────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.vw_imac_demandas WITH (security_invoker = true) AS
SELECT d.*, u.nome AS uc_nome, r.nome_completo AS responsavel_nome,
       CASE WHEN d.situacao IN ('enviado', 'em_analise') AND d.prazo_em IS NOT NULL THEN d.prazo_em - _imac_hoje() END AS dias_prazo,
       (SELECT count(*) FROM imac_demanda_vinculos v WHERE v.demanda_id = d.id AND v.ativo) AS n_vinculos,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('tipo', v.tipo, 'ref', v.ref, 'rotulo', v.rotulo) ORDER BY v.criado_em), '[]'::jsonb)
          FROM imac_demanda_vinculos v WHERE v.demanda_id = d.id AND v.ativo) AS vinculos,
       (SELECT max(e.em) FROM imac_demanda_eventos e WHERE e.demanda_id = d.id) AS ultimo_evento_em,
       s.protocolo AS dossie_protocolo
  FROM imac_demandas d
  LEFT JOIN unidades_conservacao u ON u.id = d.uc_id
  LEFT JOIN usuarios r ON r.id = d.responsavel_id
  LEFT JOIN car_solicitacoes_imac s ON s.id = d.car_solicitacao_id;
REVOKE ALL ON public.vw_imac_demandas FROM anon;
GRANT SELECT ON public.vw_imac_demandas TO authenticated;

CREATE OR REPLACE FUNCTION public.imac_demanda_detalhe(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb;
BEGIN
  IF NOT pode_ver('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;
  SELECT to_jsonb(v) INTO r FROM vw_imac_demandas v WHERE v.id = p_id;
  IF r IS NULL THEN RETURN NULL; END IF;
  RETURN r || jsonb_build_object(
    'vinculos_detalhe', coalesce((SELECT jsonb_agg(jsonb_build_object('tipo', x.tipo, 'ref', x.ref, 'rotulo', x.rotulo,
        'sicar_no_envio', x.sicar_no_envio, 'sicar_atual', CASE WHEN x.tipo = 'car' THEN _imac_sicar_estado(x.ref) END) ORDER BY x.criado_em)
      FROM imac_demanda_vinculos x WHERE x.demanda_id = p_id AND x.ativo), '[]'::jsonb),
    'eventos', coalesce((SELECT jsonb_agg(jsonb_build_object('tipo', e.tipo, 'descricao', e.descricao, 'dados', e.dados,
        'documento_bucket', e.documento_bucket, 'documento_path', e.documento_path, 'documento_sha256', e.documento_sha256,
        'por_nome', coalesce(u.nome_completo, 'Sistema'), 'em', e.em) ORDER BY e.em)
      FROM imac_demanda_eventos e LEFT JOIN usuarios u ON u.id = e.por WHERE e.demanda_id = p_id), '[]'::jsonb),
    'dossie_pdf', (SELECT s.pdf_path FROM car_solicitacoes_imac s WHERE s.id = (r->>'car_solicitacao_id')::uuid));
END $$;
REVOKE EXECUTE ON FUNCTION public.imac_demanda_detalhe(uuid), public.imac_demanda_salvar(jsonb),
  public.imac_demanda_acao(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.imac_demanda_detalhe(uuid), public.imac_demanda_salvar(jsonb),
  public.imac_demanda_acao(uuid, text, jsonb) TO authenticated;

-- ── Vínculo com o SICAR ─────────────────────────────────────────────
-- Compara o estado atual de cada CAR ligado a uma demanda que aguarda o IMAC com o último estado
-- já registrado (ou o do envio). Cancelado + pedido de cancelamento (todos os CARs) = atendido
-- sozinho; outras mudanças relevantes (cancelado em outro tipo de demanda, polígono ou tipo do
-- imóvel mudou) = "conferir". Cada mudança vira evento e aviso no sino, uma vez só.
CREATE OR REPLACE FUNCTION public.imac_sicar_conferir()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v record; v_cur jsonb; v_base jsonb; v_txt text; v_mud int := 0; v_at int := 0; v_cf int := 0; d record;
  v_relevante boolean;
BEGIN
  FOR v IN
    SELECT x.*, dm.situacao AS dsit FROM imac_demanda_vinculos x JOIN imac_demandas dm ON dm.id = x.demanda_id
     WHERE x.ativo AND x.tipo = 'car' AND dm.situacao IN ('enviado', 'em_analise', 'respondido', 'conferir_sicar', 'atendido_sicar')
  LOOP
    v_cur := _imac_sicar_estado(v.ref);
    IF v_cur IS NULL THEN CONTINUE; END IF;
    v_base := coalesce(v.sicar_visto, v.sicar_no_envio);
    IF v_base IS NULL THEN
      UPDATE imac_demanda_vinculos SET sicar_no_envio = v_cur WHERE id = v.id;
      CONTINUE;
    END IF;
    v_txt := NULL; v_relevante := false;
    IF v_cur->>'situacao' IS DISTINCT FROM v_base->>'situacao' THEN
      IF v_cur->>'situacao' = 'CA' THEN
        v_txt := 'SICAR: CAR ' || v.ref || ' cancelado'
          || CASE WHEN v_cur->>'situacao_desde' IS NOT NULL THEN
               ' entre ' || coalesce(_imac_data_br((v_cur->>'situacao_desde_min')::timestamptz), '?') || ' e ' || _imac_data_br((v_cur->>'situacao_desde')::timestamptz)
             ELSE '' END;
        v_relevante := true;
      ELSE
        v_txt := 'SICAR: CAR ' || v.ref || ' mudou de situação (' || coalesce(v_base->>'situacao', '?') || ' → ' || coalesce(v_cur->>'situacao', '?') || ')';
      END IF;
    END IF;
    IF v_cur->>'geom_hash' IS NOT NULL AND v_base->>'geom_hash' IS NOT NULL AND v_cur->>'geom_hash' <> v_base->>'geom_hash' THEN
      v_txt := coalesce(v_txt || '; ', 'SICAR: CAR ' || v.ref || ' ') || 'polígono alterado'; v_relevante := true;
    END IF;
    IF v_cur->>'tipo_imovel' IS DISTINCT FROM v_base->>'tipo_imovel' AND v_base->>'tipo_imovel' IS NOT NULL THEN
      v_txt := coalesce(v_txt || '; ', 'SICAR: CAR ' || v.ref || ' ') || 'tipo do imóvel mudou (' || (v_base->>'tipo_imovel') || ' → ' || coalesce(v_cur->>'tipo_imovel', '?') || ')';
      v_relevante := true;
    END IF;
    IF v_txt IS NULL THEN CONTINUE; END IF;
    UPDATE imac_demanda_vinculos SET sicar_visto = v_cur WHERE id = v.id;
    PERFORM _imac_evento(v.demanda_id, 'sicar', v_txt, jsonb_build_object('cod_imovel', v.ref, 'antes', v_base, 'agora', v_cur), NULL, NULL, NULL, NULL);
    v_mud := v_mud + 1;
    IF v_relevante THEN
      PERFORM _imac_avisar(v.demanda_id, 'Mudança no SICAR ligada a uma demanda ao IMAC', v_txt, 'imac_sicar',
                           'imac_sicar_' || v.id || '_' || md5(v_cur::text), true);
    END IF;
  END LOOP;

  -- Situação da demanda
  FOR d IN
    SELECT dm.id, dm.situacao, dm.tipo_documento,
           bool_and(coalesce(_imac_sicar_estado(x.ref)->>'situacao', '') = 'CA') AS todos_ca,
           bool_or(x.sicar_visto IS NOT NULL AND (
             (x.sicar_visto->>'situacao' = 'CA' AND coalesce(x.sicar_no_envio->>'situacao', '') <> 'CA')
             OR (x.sicar_visto->>'geom_hash' IS DISTINCT FROM x.sicar_no_envio->>'geom_hash' AND x.sicar_no_envio->>'geom_hash' IS NOT NULL)
             OR (x.sicar_visto->>'tipo_imovel' IS DISTINCT FROM x.sicar_no_envio->>'tipo_imovel' AND x.sicar_no_envio->>'tipo_imovel' IS NOT NULL))) AS mudou,
           bool_and(coalesce(x.sicar_no_envio->>'situacao', '') = 'CA') AS ja_ca
      FROM imac_demandas dm JOIN imac_demanda_vinculos x ON x.demanda_id = dm.id AND x.ativo AND x.tipo = 'car'
     WHERE dm.situacao IN ('enviado', 'em_analise', 'conferir_sicar')
     GROUP BY dm.id, dm.situacao, dm.tipo_documento
  LOOP
    IF d.tipo_documento = 'cancelamento_car' AND d.todos_ca AND NOT d.ja_ca THEN
      UPDATE imac_demandas SET situacao = 'atendido_sicar', situacao_anterior = d.situacao, atendido_sicar_em = now(), atualizado_em = now()
       WHERE id = d.id;
      PERFORM _imac_evento(d.id, 'sicar', 'Atendido sem resposta oficial: o SICAR mostra o cancelamento pedido', '{}'::jsonb, NULL, NULL, NULL, NULL);
      v_at := v_at + 1;
    ELSIF d.mudou AND d.situacao <> 'conferir_sicar' THEN
      UPDATE imac_demandas SET situacao = 'conferir_sicar', situacao_anterior = d.situacao, atualizado_em = now() WHERE id = d.id;
      PERFORM _imac_evento(d.id, 'sicar', 'Possível atendimento: confira se a mudança no SICAR resolve a demanda', '{}'::jsonb, NULL, NULL, NULL, NULL);
      v_cf := v_cf + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('mudancas', v_mud, 'atendidas', v_at, 'conferir', v_cf);
END $$;
REVOKE EXECUTE ON FUNCTION public.imac_sicar_conferir() FROM PUBLIC, anon, authenticated;

-- CARs ligados a demandas abertas que a foto diária NÃO cobre (UC fora das estaduais, ou sem UC).
CREATE OR REPLACE FUNCTION public.imac_car_codigos_fora()
RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT x.ref FROM imac_demanda_vinculos x JOIN imac_demandas dm ON dm.id = x.demanda_id
   WHERE x.ativo AND x.tipo = 'car' AND dm.situacao IN ('enviado', 'em_analise', 'respondido', 'conferir_sicar', 'atendido_sicar')
     AND NOT EXISTS (SELECT 1 FROM car_sicar_imoveis i WHERE i.cod_imovel = x.ref)
     AND (auth.uid() IS NULL OR pode_ver('monitoramento'));
$$;

-- Registra a situação consultada pelo código (robô diário ou botão "Conferir agora" da tela) e confere.
CREATE OR REPLACE FUNCTION public.imac_car_situacao_registrar(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r jsonb; v_cod text; v_sit text; v_ant imac_car_situacao%ROWTYPE; n int := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT pode_editar('monitoramento') THEN RAISE EXCEPTION 'imac: sem permissão'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p, '[]'::jsonb)) LOOP
    v_cod := upper(trim(r->>'cod_imovel'));
    v_sit := upper(nullif(trim(coalesce(r->>'situacao', '')), ''));
    IF v_cod !~ '^AC-[0-9]{7}-[0-9A-F]{32}$' OR v_sit IS NULL THEN CONTINUE; END IF;
    -- Só interessa CAR ligado a alguma demanda (e que a foto diária não cobre).
    IF NOT EXISTS (SELECT 1 FROM imac_demanda_vinculos WHERE tipo = 'car' AND ref = v_cod AND ativo) THEN CONTINUE; END IF;
    SELECT * INTO v_ant FROM imac_car_situacao WHERE cod_imovel = v_cod FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO imac_car_situacao (cod_imovel, situacao, tipo_imovel, conferido_em, fonte)
      VALUES (v_cod, v_sit, nullif(r->>'tipo_imovel', ''), now(), coalesce(r->>'fonte', 'sicar_wfs'));
    ELSE
      UPDATE imac_car_situacao SET situacao = v_sit, tipo_imovel = coalesce(nullif(r->>'tipo_imovel', ''), tipo_imovel),
             situacao_desde = CASE WHEN v_sit IS DISTINCT FROM v_ant.situacao THEN now() ELSE situacao_desde END,
             situacao_desde_min = CASE WHEN v_sit IS DISTINCT FROM v_ant.situacao THEN v_ant.conferido_em ELSE situacao_desde_min END,
             conferido_em = now(), fonte = coalesce(r->>'fonte', fonte)
       WHERE cod_imovel = v_cod;
    END IF;
    n := n + 1;
  END LOOP;
  RETURN jsonb_build_object('registrados', n) || imac_sicar_conferir();
END $$;
REVOKE EXECUTE ON FUNCTION public.imac_car_codigos_fora(), public.imac_car_situacao_registrar(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.imac_car_codigos_fora(), public.imac_car_situacao_registrar(jsonb) TO authenticated;

-- Cancelamentos observados nas UCs estaduais (foto diária) e nos CARs conferidos pelo código,
-- com o pedido de origem quando houver.
CREATE OR REPLACE VIEW public.vw_imac_cancelamentos_observados WITH (security_invoker = true) AS
WITH obs AS (
  SELECT i.cod_imovel, i.situacao_desde_min, i.situacao_desde, i.tipo_imovel, i.municipio, 'foto_diaria'::text AS fonte
    FROM car_sicar_imoveis i WHERE i.situacao = 'CA' AND i.situacao_desde IS NOT NULL
  UNION ALL
  SELECT s.cod_imovel, s.situacao_desde_min, s.situacao_desde, s.tipo_imovel, NULL, 'consulta_por_codigo'
    FROM imac_car_situacao s WHERE s.situacao = 'CA' AND s.situacao_desde IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM car_sicar_imoveis i WHERE i.cod_imovel = s.cod_imovel)
)
SELECT o.*, uc.uc_id, u.nome AS uc_nome, dm.id AS demanda_id, dm.protocolo, dm.situacao AS demanda_situacao,
       dm.tipo_documento, dm.enviado_em, dm.resposta_resultado, dm.resposta_em, dm.titulo AS demanda_titulo
  FROM obs o
  LEFT JOIN LATERAL (SELECT x.uc_id FROM car_sicar_imovel_uc x WHERE x.cod_imovel = o.cod_imovel AND x.ativo
                      ORDER BY x.area_na_uc_ha DESC NULLS LAST LIMIT 1) uc ON true
  LEFT JOIN unidades_conservacao u ON u.id = uc.uc_id
  LEFT JOIN LATERAL (SELECT d.* FROM imac_demanda_vinculos v JOIN imac_demandas d ON d.id = v.demanda_id
                      WHERE v.tipo = 'car' AND v.ref = o.cod_imovel AND v.ativo AND d.enviado_em IS NOT NULL
                      ORDER BY d.enviado_em DESC LIMIT 1) dm ON true;
REVOKE ALL ON public.vw_imac_cancelamentos_observados FROM anon;
GRANT SELECT ON public.vw_imac_cancelamentos_observados TO authenticated;

-- ── Prazos (rotina diária) ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.imac_prazos_rotina()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE d record; n5 int := 0; nv int := 0; v_hoje date := _imac_hoje();
BEGIN
  FOR d IN SELECT * FROM imac_demandas WHERE situacao IN ('enviado', 'em_analise') AND prazo_em IS NOT NULL LOOP
    IF d.prazo_em - v_hoje BETWEEN 0 AND 5 THEN
      n5 := n5 + _imac_avisar(d.id, 'Demanda ao IMAC ' || d.protocolo || ': prazo em ' || to_char(d.prazo_em, 'DD/MM/YYYY'),
        d.titulo || ' — vence em ' || (d.prazo_em - v_hoje) || ' dia(s).', 'imac_prazo', 'imac_prazo5_' || d.id || '_' || d.prazo_em, true);
    ELSIF d.prazo_em < v_hoje THEN
      nv := nv + _imac_avisar(d.id, 'Demanda ao IMAC ' || d.protocolo || ': prazo vencido',
        d.titulo || ' — sem resposta desde ' || to_char(d.prazo_em, 'DD/MM/YYYY') || '. Registre a resposta ou cobre o IMAC.',
        'imac_prazo', 'imac_vencido_' || d.id || '_' || d.prazo_em, true);
    END IF;
  END LOOP;
  RETURN jsonb_build_object('vence_em_breve', n5, 'vencidas', nv);
END $$;
REVOKE EXECUTE ON FUNCTION public.imac_prazos_rotina() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'imac-prazos-diario') THEN
    PERFORM cron.schedule('imac-prazos-diario', '17 11 * * *', 'SELECT public.imac_prazos_rotina()');
  END IF;
END $$;

-- ── Dossiê do CAR na UC vira demanda ────────────────────────────────
CREATE OR REPLACE FUNCTION public._imac_de_dossie(p_sol uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s car_solicitacoes_imac%ROWTYPE; v_id uuid; v_sit text;
BEGIN
  SELECT * INTO s FROM car_solicitacoes_imac WHERE id = p_sol;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM imac_demandas WHERE car_solicitacao_id = p_sol) THEN RETURN NULL; END IF;
  v_sit := CASE s.status WHEN 'emitido' THEN 'rascunho' WHEN 'enviado_imac' THEN 'enviado' WHEN 'declarante_notificado' THEN 'em_analise'
                         WHEN 'arquivado' THEN 'arquivado' ELSE 'concluido' END;
  INSERT INTO imac_demandas (protocolo, assunto, tipo_documento, titulo, uc_id, responsavel_id, situacao, numero_oficio, numero_processo,
                             documento_bucket, documento_path, documento_sha256, car_solicitacao_id, criado_por, criado_em,
                             enviado_em, prazo_base, prazo_em)
  VALUES (_imac_protocolo(), 'car', CASE WHEN s.tipo_pedido = 'cancelamento' THEN 'cancelamento_car' ELSE 'retificacao_car' END,
          CASE WHEN s.tipo_pedido = 'cancelamento' THEN 'Cancelamento do CAR ' ELSE 'Retificação do CAR ' END || s.cod_imovel,
          s.uc_id, s.emitido_por, v_sit, s.numero_oficio, s.numero_processo,
          CASE WHEN s.pdf_path IS NOT NULL THEN 'car-dossies' END, s.pdf_path, s.pdf_sha256, s.id, s.emitido_por, s.emitido_em,
          CASE WHEN v_sit <> 'rascunho' THEN (s.atualizado_em AT TIME ZONE 'America/Rio_Branco')::date END,
          CASE WHEN v_sit IN ('enviado', 'em_analise') THEN (s.atualizado_em AT TIME ZONE 'America/Rio_Branco')::date END,
          CASE WHEN v_sit IN ('enviado', 'em_analise') THEN (s.atualizado_em AT TIME ZONE 'America/Rio_Branco')::date + 30 END)
  RETURNING id INTO v_id;
  INSERT INTO imac_demanda_vinculos (demanda_id, tipo, ref, rotulo, sicar_no_envio)
  VALUES (v_id, 'car', s.cod_imovel, s.cod_imovel, CASE WHEN v_sit <> 'rascunho' THEN _imac_sicar_estado(s.cod_imovel) END)
  ON CONFLICT DO NOTHING;
  PERFORM _imac_evento(v_id, 'criada', 'Criada pelo pedido ' || s.protocolo || ' do CAR na UC (PDF do dossiê guardado com SHA-256)',
                       jsonb_build_object('dossie', s.protocolo), NULL, NULL, NULL, s.emitido_por);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public._imac_trg_dossie()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM _imac_de_dossie(NEW.id);
  ELSIF NEW.pdf_path IS DISTINCT FROM OLD.pdf_path AND NEW.pdf_path IS NOT NULL THEN
    UPDATE imac_demandas SET documento_bucket = 'car-dossies', documento_path = NEW.pdf_path, documento_sha256 = NEW.pdf_sha256,
           atualizado_em = now() WHERE car_solicitacao_id = NEW.id AND documento_path IS NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public._imac_de_dossie(uuid), public._imac_trg_dossie() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_imac_dossie_ins AFTER INSERT ON public.car_solicitacoes_imac
  FOR EACH ROW EXECUTE FUNCTION public._imac_trg_dossie();
CREATE OR REPLACE TRIGGER trg_imac_dossie_pdf AFTER UPDATE OF pdf_path ON public.car_solicitacoes_imac
  FOR EACH ROW EXECUTE FUNCTION public._imac_trg_dossie();

-- O status do dossiê passa a mudar só pela demanda (espelho acima).
CREATE OR REPLACE FUNCTION public.car_solicitacao_mudar_status(p_id uuid, p_status text, p_observacao text, p_documento_ref text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'O acompanhamento deste pedido passou para o Painel do Gestor › Demandas ao IMAC.';
END $$;

-- Os pedidos já emitidos entram como demanda.
SELECT public._imac_de_dossie(id) FROM public.car_solicitacoes_imac ORDER BY emitido_em;

-- ── Foto diária confere as demandas ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.car_sicar_pos_processar(p_execucao uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_exec car_sicar_execucoes%ROWTYPE; v_an int; v_av jsonb; v_re jsonb; v_im jsonb;
BEGIN
  SELECT * INTO v_exec FROM car_sicar_execucoes WHERE id = p_execucao;
  IF NOT FOUND OR v_exec.situacao <> 'processada' THEN
    RAISE EXCEPTION 'car_sicar: execução % não está processada', p_execucao;
  END IF;
  v_re := car_sicar_redeclaracao_atualizar(NULL);
  BEGIN
    v_im := imac_sicar_conferir();
  EXCEPTION WHEN OTHERS THEN
    v_im := jsonb_build_object('erro', SQLERRM);
  END;
  IF v_exec.linha_base THEN RETURN jsonb_build_object('linha_base', true, 'estoque', v_re, 'imac', v_im); END IF;
  v_an := car_sicar_analisar(p_execucao);
  v_av := car_sicar_avisar(p_execucao);
  RETURN jsonb_build_object('analisados', v_an, 'estoque', v_re, 'imac', v_im) || v_av;
END $$;

-- ── Sino: leva a demanda_id ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sino_resumo(p_limite integer DEFAULT 30)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  WITH minhas AS (
    SELECT n.*, (n.status IN ('gerada', 'enviada')) AS nao_lida
      FROM notificacoes n
     WHERE n.destinatario_id = auth.uid()
       AND n.criado_em >= now() - interval '30 days'
  )
  SELECT jsonb_build_object(
    'dias', 30,
    'nao_lidas', (SELECT count(*) FROM minhas WHERE nao_lida),
    'itens', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'tipo', m.tipo, 'status', m.status, 'nao_lida', m.nao_lida,
               'titulo', m.titulo, 'mensagem', left(m.mensagem, 280),
               'criado_em', m.criado_em, 'uc_id', m.uc_id, 'projeto_id', m.projeto_id,
               'alerta_id', m.alerta_id, 'ocorrencia_id', m.ocorrencia_id,
               'subtipo', m.meta->>'subtipo', 'para', m.meta->>'para',
               'viagem_id', m.meta->>'viagem_id', 'ninho_id', m.meta->>'ninho_id',
               'demanda_id', m.meta->>'demanda_id')
             ORDER BY m.nao_lida DESC, m.criado_em DESC)
        FROM (SELECT * FROM minhas
               ORDER BY nao_lida DESC, criado_em DESC
               LIMIT greatest(1, least(coalesce(p_limite, 30), 100))) m
    ), '[]'::jsonb)
  );
$function$;

-- Trilha de auditoria nas tabelas de demanda (o que muda e quem mudou).
CREATE OR REPLACE TRIGGER trg_trilha_imac_demandas AFTER INSERT OR UPDATE ON public.imac_demandas
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
