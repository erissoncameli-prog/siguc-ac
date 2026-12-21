-- ============================================================
-- 379_car_sicar_analise_aviso.sql
-- Fases 2 e 3 de docs/car/plano-alerta-car-novo.md:
--   • análise de cada CAR NOVO que cai numa UC estadual — o desenho já
--     existia com outro código? É o mesmo, retificado, parte de outro?
--     Qual a chance de ser redeclaração de um CAR cancelado?
--   • aviso diário ao gestor da UC (sino + e-mail resumido).
--
-- Limiares MEDIDOS antes de fixar (20/12/2026, 726 CARs inscritos nas 9 UCs
-- desde 2025 × todos os CARs mais antigos da foto, sem AST):
--   coincidência ≥ 95% com um cancelado: 77 CARs; 80–95%: 36; 50–80%: 63.
--   Os 125 pares ≥ 80% com cancelado estão TODOS no mesmo município.
--   Sobreposição com AST (assentamento) é esperada (lote dentro do PA) e
--   não conta. Com titular: só 10 pares tinham os dois no cadastro local.
--
-- A regra mora em car_sicar_comparar() (um lugar só). O script da foto
-- chama car_sicar_pos_processar() logo depois de car_sicar_processar(),
-- ainda com o staging cheio (compara também com CAR que toca o novo só
-- fora da UC).
--
-- LGPD: o documento do titular (car_dados_locais) é comparado AQUI DENTRO
-- e nunca sai — a análise guarda só "mesmo / outro / desconhecido".
-- Aviso e e-mail sem nome nem CPF (só código, área e classificação).
-- ============================================================

-- ── Gestores das UCs estaduais (decisão do dono, 20/12/2026) ──
-- Casado pela CONTA (usuarios.id), não pelo e-mail do arquivo público.
UPDATE public.unidades_conservacao u SET gestor_id = g.usuario
  FROM (VALUES
    ('UC-008', '031394c2-c9d3-4739-bafc-44748361caf0'::uuid),  -- Jomara Katrine Vitoriano de Souza
    ('UC-009', '08e48884-5ecb-481e-bc03-c9209530a795'::uuid),  -- Samyr Vieira de Farias
    ('UC-012', '3e612c29-8d87-4fd8-a93b-8d2be313ecf1'::uuid),  -- Ricardo Antônio de Andrade Plácido
    ('UC-016', '0592adc9-1e2c-457d-bbf5-e11083c348d0'::uuid),  -- Átila de Araújo Magalhães
    ('UC-017', '963cd9ae-d982-4f31-b63a-9eb99c1ae09f'::uuid),  -- Raco Tanomaru Junior
    ('UC-018', '1367f377-cdec-4c55-a952-65196b50243e'::uuid),  -- Claudia Lima Silva
    ('UC-019', '1367f377-cdec-4c55-a952-65196b50243e'::uuid),
    ('UC-020', '1367f377-cdec-4c55-a952-65196b50243e'::uuid),
    ('UC-021', '1367f377-cdec-4c55-a952-65196b50243e'::uuid)
  ) AS g(codigo, usuario)
 WHERE u.codigo = g.codigo AND u.gestor_id IS DISTINCT FROM g.usuario
   AND EXISTS (SELECT 1 FROM public.usuarios x WHERE x.id = g.usuario AND x.ativo);

-- ── Análise de cada CAR novo ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.car_sicar_analises (
  id                bigserial PRIMARY KEY,
  evento_id         bigint NOT NULL UNIQUE REFERENCES public.car_sicar_eventos(id),
  execucao_id       uuid NOT NULL REFERENCES public.car_sicar_execucoes(id),
  cod_imovel        text NOT NULL,
  uc_id             uuid REFERENCES public.unidades_conservacao(id),
  area_na_uc_ha     numeric,
  pct_imovel_na_uc  numeric,
  -- chance de ser redeclaração de um CAR cancelado
  classe            text NOT NULL CHECK (classe IN ('alta', 'media', 'baixa')),
  -- o desenho em relação ao CAR mais parecido (qualquer situação)
  relacao           text NOT NULL CHECK (relacao IN ('mesmo_desenho', 'desenho_retificado', 'parte_de_outro',
                                                     'sobreposicao', 'sem_relacao')),
  titular           text NOT NULL CHECK (titular IN ('mesmo', 'outro', 'desconhecido')),
  motivos           text[] NOT NULL,
  relacionados      jsonb NOT NULL DEFAULT '[]'::jsonb,   -- até 10 CARs, só dado público do SICAR
  criado_em         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS car_sicar_analises_uc_idx ON public.car_sicar_analises (uc_id, criado_em DESC);
COMMENT ON TABLE public.car_sicar_analises IS
  'Análise de cada CAR novo numa UC estadual: relação do desenho com CARs anteriores e chance de redeclaração após cancelamento. Migration 379.';

-- Fila do e-mail (um por destinatário por foto). Sem acesso pelo cliente.
CREATE TABLE IF NOT EXISTS public.car_sicar_avisos_email (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execucao_id      uuid NOT NULL REFERENCES public.car_sicar_execucoes(id),
  destinatario_id  uuid NOT NULL REFERENCES public.usuarios(id),
  notificacoes     uuid[] NOT NULL,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  enviado_em       timestamptz,
  tentativas       int NOT NULL DEFAULT 0,
  erro             text,
  UNIQUE (execucao_id, destinatario_id)
);
COMMENT ON TABLE public.car_sicar_avisos_email IS
  'Fila do e-mail diário de CAR novo (Edge Function car-aviso-diario). Migration 379.';

ALTER TABLE public.car_sicar_analises     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_sicar_avisos_email ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.car_sicar_analises, public.car_sicar_avisos_email FROM anon, authenticated;
GRANT SELECT ON public.car_sicar_analises TO authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'car_sicar_analises' AND policyname = 'car_sicar_analises_ver') THEN
    CREATE POLICY car_sicar_analises_ver ON public.car_sicar_analises FOR SELECT TO authenticated USING (pode_ver('monitoramento'));
  END IF;
END $$;

-- Documentos de um imóvel no cadastro local, só dígitos (copropriedade = vários).
CREATE OR REPLACE FUNCTION public._car_docs(p_cod text)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT d) FILTER (WHERE length(d) >= 11), '{}')
    FROM car_dados_locais l, regexp_split_to_table(regexp_replace(coalesce(l.cpf_cnpj, ''), '[^0-9,;]', '', 'g'), '[,;]') d
   WHERE l.cod_imovel = p_cod
$$;

-- ── A regra (um lugar só) ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.car_sicar_comparar(p_cod text, p_execucao uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_geom     geometry;
  v_tipo     text;
  v_mun      text;
  v_criacao  timestamptz;
  v_area     float8;
  v_docs     text[];
  v_rel      jsonb;
  b          jsonb;      -- mais parecido (qualquer situação)
  c          jsonb;      -- mais parecido entre os cancelados
  d          jsonb;      -- mais parecido entre os que seguem valendo
  v_classe   text := 'baixa';
  v_relacao  text := 'sem_relacao';
  v_titular  text := 'desconhecido';
  v_mot      text[] := '{}';
  v_dias     int;
  v_cob      numeric;
BEGIN
  SELECT x.geom, x.tipo, x.mun, x.cri INTO v_geom, v_tipo, v_mun, v_criacao FROM (
    SELECT i.geom, i.tipo_imovel tipo, i.municipio mun, i.dat_criacao cri, 1 ord FROM car_sicar_imoveis i WHERE i.cod_imovel = p_cod
    UNION ALL
    SELECT s.geom, s.props->>'tipo_imovel', s.props->>'municipio', nullif(s.props->>'dat_criacao', '')::timestamptz, 2
      FROM car_sicar_staging s WHERE s.execucao_id = p_execucao AND s.cod_imovel = p_cod
  ) x ORDER BY x.ord LIMIT 1;
  IF v_geom IS NULL THEN RETURN NULL; END IF;
  v_area := ST_Area(v_geom::geography);
  v_docs := _car_docs(p_cod);

  WITH univ AS (
    SELECT i.cod_imovel, i.situacao, i.tipo_imovel, i.municipio, i.dat_criacao, i.data_atualizacao,
           i.situacao_desde, i.situacao_desde_min, i.geom
      FROM car_sicar_imoveis i
    UNION ALL
    SELECT s.cod_imovel, s.props->>'status_imovel', s.props->>'tipo_imovel', s.props->>'municipio',
           nullif(s.props->>'dat_criacao', '')::timestamptz, nullif(s.props->>'data_atualizacao', '')::timestamptz,
           NULL::timestamptz, NULL::timestamptz, s.geom
      FROM car_sicar_staging s
     WHERE s.execucao_id = p_execucao
       AND NOT EXISTS (SELECT 1 FROM car_sicar_imoveis i WHERE i.cod_imovel = s.cod_imovel)
  ), cand AS (
    SELECT u.*, ST_Area(ST_Intersection(u.geom, v_geom)::geography) inter, ST_Area(u.geom::geography) ao
      FROM univ u
     WHERE u.cod_imovel <> p_cod
       AND ST_Intersects(u.geom, v_geom)
       AND coalesce(u.tipo_imovel, '') <> 'AST'           -- lote dentro de assentamento é esperado
       AND (u.dat_criacao IS NULL OR v_criacao IS NULL OR u.dat_criacao <= v_criacao)
  ), m AS (
    SELECT cand.*, inter / nullif(v_area + ao - inter, 0) iou, inter / nullif(v_area, 0) cob_novo,
           inter / nullif(ao, 0) cob_outro
      FROM cand
  ), sel AS (
    SELECT m.*, CASE WHEN iou >= 0.95 THEN 'mesmo_desenho'
                     WHEN iou >= 0.80 THEN 'desenho_retificado'
                     WHEN greatest(cob_novo, cob_outro) >= 0.50 THEN 'parte_de_outro'
                     ELSE 'sobreposicao' END rel
      FROM m WHERE iou >= 0.50 OR greatest(cob_novo, cob_outro) >= 0.10
     ORDER BY iou DESC, greatest(cob_novo, cob_outro) DESC
     LIMIT 10
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'cod', cod_imovel, 'situacao', situacao, 'tipo', tipo_imovel, 'municipio', municipio,
           'inscrito_em', dat_criacao, 'ultima_atualizacao_sicar', data_atualizacao,
           'situacao_desde', situacao_desde, 'situacao_desde_min', situacao_desde_min,
           'coincidencia', round(iou::numeric, 3), 'cobre_novo', round(cob_novo::numeric, 3),
           'cobre_outro', round(cob_outro::numeric, 3), 'relacao', rel,
           'titular', CASE WHEN cardinality(v_docs) = 0 OR cardinality(_car_docs(cod_imovel)) = 0 THEN 'desconhecido'
                           WHEN v_docs && _car_docs(cod_imovel) THEN 'mesmo' ELSE 'outro' END
         ) ORDER BY iou DESC, greatest(cob_novo, cob_outro) DESC), '[]'::jsonb)
    INTO v_rel FROM sel;

  b := v_rel->0;
  SELECT e INTO c FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' = 'CA' LIMIT 1;
  SELECT e INTO d FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' IN ('AT', 'PE', 'SU') LIMIT 1;
  IF b IS NOT NULL THEN v_relacao := b->>'relacao'; END IF;

  -- Chance de redeclaração: só existe com um CAR CANCELADO de desenho parecido.
  IF c IS NOT NULL THEN
    v_cob := greatest((c->>'cobre_novo')::numeric, (c->>'cobre_outro')::numeric);
    IF (c->>'coincidencia')::numeric >= 0.80 THEN
      v_classe := CASE WHEN c->>'tipo' IS NOT DISTINCT FROM v_tipo AND c->>'municipio' IS NOT DISTINCT FROM v_mun
                       THEN 'alta' ELSE 'media' END;
    ELSIF (c->>'coincidencia')::numeric >= 0.50 OR v_cob >= 0.50 THEN
      v_classe := 'media';
    END IF;

    v_mot := array_append(v_mot, CASE c->>'relacao'
      WHEN 'mesmo_desenho' THEN format('Mesmo desenho do CAR %s, cancelado (%s%% de coincidência).',
                                       c->>'cod', round(100 * (c->>'coincidencia')::numeric))
      WHEN 'desenho_retificado' THEN format('Desenho do CAR %s, cancelado, com ajustes (%s%% de coincidência).',
                                       c->>'cod', round(100 * (c->>'coincidencia')::numeric))
      WHEN 'parte_de_outro' THEN
        CASE WHEN (c->>'cobre_novo')::numeric >= (c->>'cobre_outro')::numeric
             THEN format('%s%% da área fica dentro do CAR %s, cancelado.', round(100 * (c->>'cobre_novo')::numeric), c->>'cod')
             ELSE format('Cobre %s%% do CAR %s, cancelado.', round(100 * (c->>'cobre_outro')::numeric), c->>'cod') END
      ELSE format('Sobrepõe em parte o CAR %s, cancelado.', c->>'cod') END);

    IF c->>'situacao_desde' IS NOT NULL THEN
      v_dias := CASE WHEN v_criacao IS NOT NULL
                     THEN floor(extract(epoch FROM v_criacao - (c->>'situacao_desde')::timestamptz) / 86400)::int END;
      v_mot := array_append(v_mot, format('Cancelamento visto pelo SIGUC entre %s e %s%s.',
                 to_char((c->>'situacao_desde_min')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'),
                 to_char((c->>'situacao_desde')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'),
                 CASE WHEN v_dias IS NOT NULL AND v_dias >= -1 THEN format('; a nova inscrição veio %s dia(s) depois', greatest(v_dias, 0)) ELSE '' END));
      IF v_classe = 'media' AND v_dias IS NOT NULL AND v_dias BETWEEN -1 AND 30 THEN
        v_classe := 'alta';
        v_mot := array_append(v_mot, 'Nova inscrição até 30 dias depois do cancelamento.');
      END IF;
    ELSE
      v_mot := array_append(v_mot, format('Data do cancelamento desconhecida (cancelado antes da 1ª foto do SIGUC; última atualização no SICAR: %s).',
                 coalesce(to_char((c->>'ultima_atualizacao_sicar')::timestamptz AT TIME ZONE 'America/Rio_Branco', 'DD/MM/YYYY'), '—')));
    END IF;
    IF c->>'tipo' IS DISTINCT FROM v_tipo THEN
      v_mot := array_append(v_mot, format('Tipo diferente do cancelado (%s × %s).', coalesce(v_tipo, '—'), coalesce(c->>'tipo', '—')));
    END IF;
    IF c->>'municipio' IS DISTINCT FROM v_mun THEN
      v_mot := array_append(v_mot, 'Município diferente do cancelado.');
    END IF;
    v_titular := c->>'titular';
  ELSE
    v_mot := array_append(v_mot, 'Nenhum CAR cancelado com desenho parecido.');
    IF b IS NOT NULL THEN v_titular := b->>'titular'; END IF;
  END IF;

  -- Duplicidade: desenho parecido com um CAR que continua valendo.
  IF d IS NOT NULL AND (d->>'coincidencia')::numeric >= 0.80 THEN
    v_mot := array_append(v_mot, format('Desenho %s%% igual ao do CAR %s, que continua %s — possível duplicidade.',
               round(100 * (d->>'coincidencia')::numeric), d->>'cod',
               CASE d->>'situacao' WHEN 'AT' THEN 'ativo' WHEN 'PE' THEN 'pendente' ELSE 'suspenso' END));
  ELSIF d IS NOT NULL THEN
    v_mot := array_append(v_mot, format('Sobrepõe %s CAR(s) que continuam valendo.',
               (SELECT count(*) FROM jsonb_array_elements(v_rel) e WHERE e->>'situacao' IN ('AT', 'PE', 'SU'))));
  END IF;

  v_mot := array_append(v_mot, CASE v_titular
    WHEN 'mesmo' THEN 'Mesmo titular do CAR anterior no cadastro local — reforça a redeclaração.'
    WHEN 'outro' THEN 'Outro titular no cadastro local: mesmo terreno declarado por outra pessoa (venda, herança ou ocupação — conferir).'
    ELSE 'Titular não comparado: um dos dois não está no cadastro local de titulares.' END);

  RETURN jsonb_build_object('classe', v_classe, 'relacao', v_relacao, 'titular', v_titular,
                            'motivos', to_jsonb(v_mot), 'relacionados', v_rel);
END $$;
COMMENT ON FUNCTION public.car_sicar_comparar(text, uuid) IS
  'Regra única da análise de CAR novo: relação do desenho com CARs anteriores (sem AST) e chance de redeclaração após cancelamento. Migration 379.';

-- ── Analisa os novos de uma execução ────────────────────────
CREATE OR REPLACE FUNCTION public.car_sicar_analisar(p_execucao uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; a jsonb; n int := 0;
BEGIN
  FOR r IN
    SELECT e.id, e.cod_imovel, e.uc_id, (e.detalhes->>'area_na_uc_ha')::numeric area, (e.detalhes->>'pct_imovel_na_uc')::numeric pct
      FROM car_sicar_eventos e
     WHERE e.execucao_id = p_execucao AND e.tipo = 'novo'
       AND NOT EXISTS (SELECT 1 FROM car_sicar_analises x WHERE x.evento_id = e.id)
  LOOP
    a := car_sicar_comparar(r.cod_imovel, p_execucao);
    CONTINUE WHEN a IS NULL;
    INSERT INTO car_sicar_analises (evento_id, execucao_id, cod_imovel, uc_id, area_na_uc_ha, pct_imovel_na_uc,
                                    classe, relacao, titular, motivos, relacionados)
    VALUES (r.id, p_execucao, r.cod_imovel, r.uc_id, r.area, r.pct, a->>'classe', a->>'relacao', a->>'titular',
            ARRAY(SELECT jsonb_array_elements_text(a->'motivos')), a->'relacionados')
    ON CONFLICT (evento_id) DO NOTHING;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- ── Aviso: uma notificação por UC por foto; um e-mail por pessoa ──
CREATE OR REPLACE FUNCTION public.car_sicar_avisar(p_execucao uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r       record;
  v_dest  uuid;
  v_id    uuid;
  v_n     int := 0;
  v_cars  jsonb;
  v_canc  jsonb;
  v_alta  int;
  v_media int;
  v_msg   text;
BEGIN
  FOR r IN
    SELECT u.id, u.nome, u.gestor_id
      FROM unidades_conservacao u
     WHERE EXISTS (SELECT 1 FROM car_sicar_analises a WHERE a.execucao_id = p_execucao AND a.uc_id = u.id)
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM notificacoes n WHERE n.tipo = 'car' AND n.uc_id = r.id
                                                         AND n.meta->>'execucao_id' = p_execucao::text);
    -- Sem gestor ligado: chefia do DEUC.
    v_dest := r.gestor_id;
    IF v_dest IS NULL THEN
      SELECT ca.responsavel_atual_id INTO v_dest FROM cargos_atuais ca
       WHERE ca.unidade_sigla = 'DEUC' AND ca.responsavel_atual_id IS NOT NULL ORDER BY ca.nivel NULLS LAST LIMIT 1;
    END IF;
    CONTINUE WHEN v_dest IS NULL;

    SELECT jsonb_agg(jsonb_build_object(
             'cod', a.cod_imovel, 'area_na_uc_ha', a.area_na_uc_ha, 'pct_imovel_na_uc', a.pct_imovel_na_uc,
             'area_ha', i.area_ha, 'municipio', i.municipio, 'tipo', i.tipo_imovel, 'situacao', i.situacao,
             'inscrito_em', i.dat_criacao, 'classe', a.classe, 'relacao', a.relacao, 'titular', a.titular,
             'motivo', a.motivos[1], 'anterior', a.relacionados->0->>'cod')
           ORDER BY CASE a.classe WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, a.area_na_uc_ha DESC),
           count(*) FILTER (WHERE a.classe = 'alta'), count(*) FILTER (WHERE a.classe = 'media')
      INTO v_cars, v_alta, v_media
      FROM car_sicar_analises a LEFT JOIN car_sicar_imoveis i ON i.cod_imovel = a.cod_imovel
     WHERE a.execucao_id = p_execucao AND a.uc_id = r.id;

    -- CARs da UC cancelados nesta foto (a "baixa" vista pelo SIGUC).
    SELECT coalesce(jsonb_agg(jsonb_build_object('cod', e.cod_imovel, 'entre', e.detalhes->>'entre', 'e', e.detalhes->>'e')), '[]'::jsonb)
      INTO v_canc
      FROM car_sicar_eventos e JOIN car_sicar_imovel_uc iu ON iu.cod_imovel = e.cod_imovel AND iu.uc_id = r.id AND iu.ativo
     WHERE e.execucao_id = p_execucao AND e.tipo = 'cancelado';

    v_msg := format('%s CAR(s) novo(s) inscrito(s) na %s', jsonb_array_length(v_cars), r.nome)
          || CASE WHEN v_alta + v_media > 0
                  THEN format(': %s com chance alta e %s com chance média de ser redeclaração de CAR cancelado.', v_alta, v_media)
                  ELSE '. Nenhum parece redeclaração de CAR cancelado.' END
          || CASE WHEN jsonb_array_length(v_canc) > 0 THEN format(' %s CAR(s) da UC cancelado(s) no mesmo período.', jsonb_array_length(v_canc)) ELSE '' END;

    INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, uc_id, sla_horas, meta)
    VALUES ('car', 'enviada',
            format('CAR novo na UC: %s', r.nome), v_msg, v_dest, r.id, 168,
            jsonb_build_object('subtipo', 'car_novo', 'execucao_id', p_execucao, 'cars', v_cars, 'cancelados', v_canc))
    RETURNING id INTO v_id;

    INSERT INTO car_sicar_avisos_email (execucao_id, destinatario_id, notificacoes)
    VALUES (p_execucao, v_dest, ARRAY[v_id])
    ON CONFLICT (execucao_id, destinatario_id)
      DO UPDATE SET notificacoes = car_sicar_avisos_email.notificacoes || EXCLUDED.notificacoes;
    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('notificacoes', v_n);
END $$;

-- ── Chamada pelo script, logo depois de car_sicar_processar ──
CREATE OR REPLACE FUNCTION public.car_sicar_pos_processar(p_execucao uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_exec car_sicar_execucoes%ROWTYPE; v_an int; v_av jsonb;
BEGIN
  SELECT * INTO v_exec FROM car_sicar_execucoes WHERE id = p_execucao;
  IF NOT FOUND OR v_exec.situacao <> 'processada' THEN
    RAISE EXCEPTION 'car_sicar: execução % não está processada', p_execucao;
  END IF;
  IF v_exec.linha_base THEN RETURN jsonb_build_object('linha_base', true); END IF;
  v_an := car_sicar_analisar(p_execucao);
  v_av := car_sicar_avisar(p_execucao);
  RETURN jsonb_build_object('analisados', v_an) || v_av;
END $$;

-- Só o dono executa (o script entra pela API de gerenciamento como postgres).
REVOKE ALL ON FUNCTION public._car_docs(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_sicar_comparar(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_sicar_analisar(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_sicar_avisar(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_sicar_pos_processar(uuid) FROM PUBLIC, anon, authenticated;

-- ── E-mail: a Edge Function car-aviso-diario só envia o que está na fila ──
-- Mesmo padrão dos crons que já existem (chave anônima no header — a
-- função não faz nada além de esvaziar a fila). A chave é copiada do job
-- hidro-relatorio-diario para não ficar escrita no repositório.
DO $$
DECLARE k text;
BEGIN
  SELECT (regexp_match(command, 'Bearer ([A-Za-z0-9_.-]+)'))[1] INTO k FROM cron.job WHERE jobname = 'hidro-relatorio-diario';
  IF k IS NULL THEN RAISE NOTICE 'sem chave para o cron car-aviso-email'; RETURN; END IF;
  PERFORM cron.unschedule('car-aviso-email') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'car-aviso-email');
  PERFORM cron.schedule('car-aviso-email', '25 * * * *', format($c$
    SELECT net.http_post(
      url := 'https://atqtybcsvepdabsvgaly.supabase.co/functions/v1/car-aviso-diario',
      headers := jsonb_build_object('Authorization', 'Bearer %s', 'Content-Type', 'application/json'),
      body := '{}'::jsonb, timeout_milliseconds := 60000)
     WHERE EXISTS (SELECT 1 FROM public.car_sicar_avisos_email WHERE enviado_em IS NULL AND tentativas < 5)
  $c$, k));
END $$;
