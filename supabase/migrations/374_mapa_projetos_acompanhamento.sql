-- 374 — Mapa das UCs, etapa 4 do WebGIS: acompanhamento dos projetos (docs/mapa-ucs/plano-webgis.md).
-- Decisão do dono: avisos só no sino (sem e-mail).
--
-- 1. "O que mudou desde…" (projeto_mudancas): alertas e focos novos nas áreas do projeto (ou até um raio em km),
--    área desmatada somada, anotações e alterações de outras pessoas. Última visita por pessoa em projeto_visitas.
-- 2. Avisos a quem segue (sino = notificacoes com projeto_id e meta.subtipo 'projeto_*'): cada seguidor escolhe
--    alertas, focos, diário e alterações. Um aviso não lido por assunto: o próximo soma no mesmo (sem enxurrada).
--    Rotina diária depois da coleta de alertas e focos (projeto_avisos_rotina, pg_cron 10:05 UTC), com dedupe.
-- 3. Tarefas ligadas: tarefa encaminhada a uma pessoa a partir do projeto (notificação com projeto_id,
--    meta.subtipo 'tarefa_projeto', com prazo). A situação do projeto fecha as tarefas e a notificação de origem.
-- 4. criar_projeto_de_notificacao (Painel do Gestor) existia só no arquivo da 010, nunca no banco: recriada aqui,
--    no modelo novo (setor, item com o local do alerta). A 010 também previa projetos_analise.notificacao_id:
--    NÃO entra — duas chaves entre as tabelas tornariam ambíguo o embed projeto:projetos_analise do Painel.
-- Sem comandos de remoção no texto (o apply_migration do MCP pede confirmação e expira): o que muda de assinatura vira
-- função nova.

-- ── 1. Colunas e tabelas ─────────────────────────────────────────────────────
ALTER TABLE public.projetos_analise ADD COLUMN IF NOT EXISTS raio_km numeric NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projetos_analise_raio_chk') THEN
    ALTER TABLE public.projetos_analise ADD CONSTRAINT projetos_analise_raio_chk CHECK (raio_km >= 0 AND raio_km <= 20);
  END IF;
END $$;
COMMENT ON COLUMN public.projetos_analise.raio_km IS
  'Etapa 4: alertas e focos até esta distância (km) das áreas do projeto contam como novidade. 0 = só dentro (ponto e linha: 200 m).';

ALTER TABLE public.projeto_seguidores
  ADD COLUMN IF NOT EXISTS avisar_alertas  boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avisar_focos    boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avisar_diario   boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avisar_mudancas boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.projeto_visitas (
  projeto_id uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  visto_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (projeto_id, usuario_id)
);
ALTER TABLE public.projeto_visitas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.projeto_visitas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.projeto_visitas TO authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'projeto_visitas' AND policyname = 'projeto_visitas_minhas') THEN
    CREATE POLICY projeto_visitas_minhas ON public.projeto_visitas FOR SELECT TO authenticated USING (usuario_id = auth.uid());
  END IF;
END $$;

-- dedupe da rotina: cada alerta/foco avisa uma vez por projeto
CREATE TABLE IF NOT EXISTS public.projeto_avisos_enviados (
  projeto_id uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  origem     text NOT NULL CHECK (origem IN ('alerta','foco')),
  ref        text NOT NULL,
  criado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (projeto_id, origem, ref)
);
ALTER TABLE public.projeto_avisos_enviados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.projeto_avisos_enviados FROM PUBLIC, anon, authenticated;

-- ── 2. projeto_pode por usuário (para avisar e para a rotina, que não têm auth.uid()) ──
CREATE OR REPLACE FUNCTION public.projeto_pode_u(p_uid uuid, p_projeto uuid, p_acao text DEFAULT 'ver')
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_perfil text;
  p record;
  v_papel text;
BEGIN
  IF p_uid IS NULL OR p_projeto IS NULL THEN RETURN false; END IF;
  SELECT u.perfil::text INTO v_perfil FROM usuarios u WHERE u.id = p_uid AND u.ativo;
  IF v_perfil IS NULL THEN RETURN false; END IF;
  SELECT pa.criado_por, pa.responsavel_id, pa.visibilidade, pa.unidade_org_id
    INTO p FROM projetos_analise pa WHERE pa.id = p_projeto;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_perfil = 'super_admin' THEN RETURN true; END IF;
  IF p.criado_por IS NOT DISTINCT FROM p_uid OR p.responsavel_id IS NOT DISTINCT FROM p_uid THEN RETURN true; END IF;
  IF p.visibilidade = 'privado' THEN RETURN false; END IF;
  IF v_perfil = 'gestor' THEN RETURN true; END IF;
  IF p_acao = 'gerir' THEN RETURN false; END IF;
  SELECT pp.papel INTO v_papel FROM projeto_pessoas pp
   WHERE pp.projeto_id = p_projeto AND pp.usuario_id = p_uid AND pp.ativo;
  IF p_acao = 'editar' THEN RETURN coalesce(v_papel = 'editor', false); END IF;
  IF v_papel IS NOT NULL THEN RETURN true; END IF;
  IF p.visibilidade = 'setor' THEN
    IF p.unidade_org_id IS NULL THEN RETURN coalesce(nivel_efetivo(p_uid, 'mapa') IN ('visualizar','editar'), false); END IF;
    RETURN projeto_mesmo_setor(p_uid, p.unidade_org_id);
  END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.projeto_pode_u(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.projeto_pode(p_projeto uuid, p_acao text DEFAULT 'ver')
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT projeto_pode_u(auth.uid(), p_projeto, p_acao);
$$;
REVOKE ALL ON FUNCTION public.projeto_pode(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_pode(uuid, text) TO authenticated, service_role;

-- ── 3. Avisar quem segue ───────────────────────────────────────────────────────
-- p_assunto: alertas | focos | diario | mudancas. Quem fez a mudança (p_autor) não é avisado.
-- Já existe aviso não lido do mesmo assunto? Soma nele (contagem + última mensagem) em vez de criar outro.
CREATE OR REPLACE FUNCTION public._projeto_avisar(p_projeto uuid, p_assunto text, p_mensagem text, p_autor uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_titulo text; v_n int := 0; s record; v_existe uuid; v_rotulo text;
BEGIN
  SELECT titulo INTO v_titulo FROM projetos_analise WHERE id = p_projeto;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_rotulo := CASE p_assunto WHEN 'alertas' THEN 'Alertas novos' WHEN 'focos' THEN 'Focos de calor novos'
                             WHEN 'diario' THEN 'Nova anotação' ELSE 'Projeto alterado' END;
  FOR s IN
    SELECT f.usuario_id FROM projeto_seguidores f
     WHERE f.projeto_id = p_projeto AND f.ativo
       AND f.usuario_id IS DISTINCT FROM p_autor
       AND CASE p_assunto WHEN 'alertas' THEN f.avisar_alertas WHEN 'focos' THEN f.avisar_focos
                          WHEN 'diario' THEN f.avisar_diario ELSE f.avisar_mudancas END
  LOOP
    IF NOT projeto_pode_u(s.usuario_id, p_projeto, 'ver') THEN CONTINUE; END IF;
    v_existe := NULL;
    SELECT n.id INTO v_existe FROM notificacoes n
     WHERE n.destinatario_id = s.usuario_id AND n.projeto_id = p_projeto
       AND n.meta->>'subtipo' = 'projeto_' || p_assunto AND n.status IN ('gerada','enviada')
     ORDER BY n.criado_em DESC LIMIT 1;
    IF v_existe IS NOT NULL THEN
      UPDATE notificacoes SET
        mensagem = left(p_mensagem, 600),
        meta = jsonb_set(meta, '{contagem}', to_jsonb(coalesce((meta->>'contagem')::int, 1) + 1)),
        titulo = left(v_rotulo || ' (' || (coalesce((meta->>'contagem')::int, 1) + 1) || ') — ' || v_titulo, 200)
      WHERE id = v_existe;
    ELSE
      INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, remetente_id, projeto_id, meta)
      VALUES ('sistema', 'gerada', left(v_rotulo || ' — ' || v_titulo, 200), left(p_mensagem, 600), s.usuario_id, p_autor,
              p_projeto, jsonb_build_object('modulo', 'mapa', 'subtipo', 'projeto_' || p_assunto, 'contagem', 1));
    END IF;
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION public._projeto_avisar(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;

-- o histórico passa a avisar quem segue (menos a vista, que é só de quem olha)
CREATE OR REPLACE FUNCTION public._projeto_evento(p_projeto uuid, p_item uuid, p_tipo text, p_resumo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO projeto_eventos (projeto_id, item_id, tipo, resumo, usuario_id)
  VALUES (p_projeto, p_item, p_tipo, left(p_resumo, 300), auth.uid());
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
  IF p_tipo NOT IN ('vista', 'criado') THEN
    PERFORM _projeto_avisar(p_projeto, 'mudancas', p_resumo, auth.uid());
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._projeto_evento(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.projeto_diario_anotar(p_projeto uuid, p_item uuid, p_texto text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_txt text := btrim(coalesce(p_texto, '')); v_nome text;
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  IF length(v_txt) < 3 OR length(v_txt) > 4000 THEN RAISE EXCEPTION 'projeto: a anotação precisa ter de 3 a 4.000 letras'; END IF;
  IF p_item IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projeto_itens WHERE id = p_item AND projeto_id = p_projeto) THEN
    RAISE EXCEPTION 'projeto: item de outro projeto';
  END IF;
  INSERT INTO projeto_diario (projeto_id, item_id, texto, autor_id) VALUES (p_projeto, p_item, v_txt, auth.uid())
  RETURNING id INTO v_id;
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
  SELECT nome_completo INTO v_nome FROM usuarios WHERE id = auth.uid();
  PERFORM _projeto_avisar(p_projeto, 'diario', coalesce(v_nome, 'Alguém') || ': ' || left(v_txt, 400), auth.uid());
  RETURN v_id;
END $$;

-- ── 4. Seguir: o que avisar; raio; visita ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.projeto_avisos_salvar(p_projeto uuid, p_avisos jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  IF p_avisos IS NULL OR jsonb_typeof(p_avisos) <> 'object' THEN RAISE EXCEPTION 'projeto: escolha dos avisos inválida'; END IF;
  INSERT INTO projeto_seguidores (projeto_id, usuario_id, ativo, desde, avisar_alertas, avisar_focos, avisar_diario, avisar_mudancas)
  VALUES (p_projeto, auth.uid(), true, now(),
          coalesce((p_avisos->>'alertas')::boolean, true), coalesce((p_avisos->>'focos')::boolean, true),
          coalesce((p_avisos->>'diario')::boolean, true), coalesce((p_avisos->>'mudancas')::boolean, true))
  ON CONFLICT (projeto_id, usuario_id) DO UPDATE SET
    ativo = true,
    desde = CASE WHEN projeto_seguidores.ativo THEN projeto_seguidores.desde ELSE now() END,
    avisar_alertas = EXCLUDED.avisar_alertas, avisar_focos = EXCLUDED.avisar_focos,
    avisar_diario = EXCLUDED.avisar_diario, avisar_mudancas = EXCLUDED.avisar_mudancas;
END $$;

CREATE OR REPLACE FUNCTION public.projeto_raio_salvar(p_projeto uuid, p_raio_km numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes numeric;
BEGIN
  IF NOT projeto_pode(p_projeto, 'editar') THEN RAISE EXCEPTION 'projeto: sem permissão para editar' USING ERRCODE = '42501'; END IF;
  IF p_raio_km IS NULL OR p_raio_km < 0 OR p_raio_km > 20 THEN RAISE EXCEPTION 'projeto: o raio vai de 0 a 20 km'; END IF;
  SELECT raio_km INTO v_antes FROM projetos_analise WHERE id = p_projeto;
  IF v_antes = p_raio_km THEN RETURN; END IF;
  UPDATE projetos_analise SET raio_km = p_raio_km WHERE id = p_projeto;
  INSERT INTO projeto_eventos (projeto_id, tipo, resumo, usuario_id)
  VALUES (p_projeto, 'raio', 'Alertas e focos acompanhados ' ||
          CASE WHEN p_raio_km = 0 THEN 'só dentro das áreas' ELSE 'até ' || trim(to_char(p_raio_km, 'FM990.9')) || ' km das áreas' END, auth.uid());
END $$;

CREATE OR REPLACE FUNCTION public.projeto_marcar_visto(p_projeto uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes timestamptz;
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  SELECT visto_em INTO v_antes FROM projeto_visitas WHERE projeto_id = p_projeto AND usuario_id = auth.uid();
  INSERT INTO projeto_visitas (projeto_id, usuario_id, visto_em) VALUES (p_projeto, auth.uid(), now())
  ON CONFLICT (projeto_id, usuario_id) DO UPDATE SET visto_em = now();
  -- os avisos deste projeto ficam lidos
  UPDATE notificacoes SET status = 'visualizada'
   WHERE destinatario_id = auth.uid() AND projeto_id = p_projeto
     AND meta->>'subtipo' LIKE 'projeto\_%' AND status IN ('gerada','enviada');
  RETURN v_antes;
END $$;

-- ── 5. O que mudou desde… ─────────────────────────────────────────────────────
-- p_desde NULL = última visita da pessoa (ou 30 dias). Alerta conta pela data em que o sistema o recebeu
-- (criado_em); foco pela hora da detecção. Distância: raio do projeto; ponto e linha sem raio = 200 m.
CREATE OR REPLACE FUNCTION public.projeto_mudancas(p_projeto uuid, p_desde timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_desde timestamptz; v_visto timestamptz; v_raio numeric; r jsonb;
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  SELECT visto_em INTO v_visto FROM projeto_visitas WHERE projeto_id = p_projeto AND usuario_id = auth.uid();
  v_desde := coalesce(p_desde, v_visto, now() - interval '30 days');
  IF v_desde < now() - interval '400 days' THEN v_desde := now() - interval '400 days'; END IF;
  SELECT raio_km INTO v_raio FROM projetos_analise WHERE id = p_projeto;

  WITH itens AS (
    SELECT i.id, i.nome, i.geom,
           CASE WHEN v_raio > 0 THEN v_raio * 1000 WHEN GeometryType(i.geom) IN ('POLYGON','MULTIPOLYGON') THEN 0 ELSE 200 END AS dist
      FROM projeto_itens i WHERE i.projeto_id = p_projeto AND i.ativo
  ), caixa AS (
    SELECT ST_Expand(ST_Extent(geom)::geometry, (max(dist) / 100000.0) + 0.01) AS b FROM itens
  ), al AS (
    SELECT DISTINCT ON (a.id) a.id, a.fonte::text AS fonte, a.tipo::text AS tipo, a.severidade::text AS severidade,
           a.data_referencia, a.criado_em, a.area_ha, a.uc_nome, it.nome AS item_nome,
           ST_Y(ST_PointOnSurface(coalesce(a.poligono, a.geom))) AS lat, ST_X(ST_PointOnSurface(coalesce(a.poligono, a.geom))) AS lng,
           ST_AsGeoJSON(ST_SimplifyPreserveTopology(coalesce(a.poligono, a.geom), 0.0002), 6)::jsonb AS geometria
      FROM alertas_ambientais a, caixa c, itens it
     WHERE a.criado_em > v_desde AND coalesce(a.ativo, true)
       AND coalesce(a.poligono, a.geom) && c.b
       AND ST_DWithin(it.geom::geography, coalesce(a.poligono, a.geom)::geography, it.dist)
     ORDER BY a.id, it.nome
  ), fo AS (
    SELECT DISTINCT ON (f.id) f.id, f.data_hora, f.satelite, f.fonte, f.lat, f.lon, it.nome AS item_nome
      FROM focos_calor f, caixa c, itens it
     WHERE f.data_hora > v_desde AND f.geom && c.b
       AND ST_DWithin(it.geom::geography, f.geom::geography, it.dist)
     ORDER BY f.id, it.nome
  )
  SELECT jsonb_build_object(
    'desde', v_desde, 'visto_em', v_visto, 'raio_km', v_raio,
    'n_alertas', (SELECT count(*) FROM al),
    'area_desmatada_ha', (SELECT round(coalesce(sum(area_ha), 0)::numeric, 2) FROM al WHERE tipo IN ('desmatamento','degradacao')),
    'alertas', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.criado_em DESC) FROM (SELECT * FROM al ORDER BY criado_em DESC LIMIT 100) x), '[]'::jsonb),
    'n_focos', (SELECT count(*) FROM fo),
    'focos', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.data_hora DESC) FROM (SELECT * FROM fo ORDER BY data_hora DESC LIMIT 300) x), '[]'::jsonb),
    'n_diario', (SELECT count(*) FROM projeto_diario d WHERE d.projeto_id = p_projeto AND d.criado_em > v_desde AND d.autor_id IS DISTINCT FROM auth.uid()),
    'eventos', coalesce((SELECT jsonb_agg(jsonb_build_object('resumo', e.resumo, 'usuario_nome', u.nome_completo, 'criado_em', e.criado_em) ORDER BY e.criado_em DESC)
                FROM projeto_eventos e LEFT JOIN usuarios u ON u.id = e.usuario_id
               WHERE e.projeto_id = p_projeto AND e.criado_em > v_desde AND e.usuario_id IS DISTINCT FROM auth.uid()), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END $$;

-- novidades de cada projeto desde a última visita (alterações e anotações de outras pessoas + avisos não lidos)
CREATE OR REPLACE FUNCTION public.projetos_novidades()
RETURNS TABLE(projeto_id uuid, n_novidades integer, n_avisos integer, visto_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id,
         ((SELECT count(*) FROM projeto_eventos e WHERE e.projeto_id = p.id AND e.usuario_id IS DISTINCT FROM auth.uid()
             AND e.criado_em > coalesce(v.visto_em, now() - interval '30 days') AND e.tipo <> 'vista')
        + (SELECT count(*) FROM projeto_diario d WHERE d.projeto_id = p.id AND d.autor_id IS DISTINCT FROM auth.uid()
             AND d.criado_em > coalesce(v.visto_em, now() - interval '30 days')))::int,
         (SELECT count(*) FROM notificacoes n WHERE n.destinatario_id = auth.uid() AND n.projeto_id = p.id
             AND n.status IN ('gerada','enviada'))::int,
         v.visto_em
    FROM projetos_analise p
    LEFT JOIN projeto_visitas v ON v.projeto_id = p.id AND v.usuario_id = auth.uid()
   WHERE projeto_pode(p.id, 'ver');
$$;

-- ── 6. Rotina: alertas e focos novos nas áreas → aviso a quem segue ──────────
-- Roda depois da coleta (alertas 09:00, focos 09:15 UTC). Olha os últimos 3 dias; o dedupe impede aviso repetido.
CREATE OR REPLACE FUNCTION public.projeto_avisos_rotina()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p record; v_n_al int; v_ha numeric; v_n_fo int; v_total int := 0; v_msg text;
BEGIN
  FOR p IN
    SELECT pa.id, pa.raio_km FROM projetos_analise pa
     WHERE pa.status IN ('rascunho','em_analise')
       AND EXISTS (SELECT 1 FROM projeto_itens i WHERE i.projeto_id = pa.id AND i.ativo)
       AND EXISTS (SELECT 1 FROM projeto_seguidores s WHERE s.projeto_id = pa.id AND s.ativo)
  LOOP
    WITH itens AS (
      SELECT i.geom, CASE WHEN p.raio_km > 0 THEN p.raio_km * 1000 WHEN GeometryType(i.geom) IN ('POLYGON','MULTIPOLYGON') THEN 0 ELSE 200 END AS dist
        FROM projeto_itens i WHERE i.projeto_id = p.id AND i.ativo
    ), caixa AS (SELECT ST_Expand(ST_Extent(geom)::geometry, (max(dist) / 100000.0) + 0.01) AS b FROM itens),
    novos AS (
      INSERT INTO projeto_avisos_enviados (projeto_id, origem, ref)
      SELECT DISTINCT p.id, 'alerta', a.id::text
        FROM alertas_ambientais a, caixa c, itens it
       WHERE a.criado_em > now() - interval '3 days' AND coalesce(a.ativo, true)
         AND coalesce(a.poligono, a.geom) && c.b
         AND ST_DWithin(it.geom::geography, coalesce(a.poligono, a.geom)::geography, it.dist)
      ON CONFLICT DO NOTHING
      RETURNING ref
    )
    SELECT count(*), round(coalesce(sum(a.area_ha) FILTER (WHERE a.tipo IN ('desmatamento','degradacao')), 0)::numeric, 1)
      INTO v_n_al, v_ha
      FROM novos n JOIN alertas_ambientais a ON a.id::text = n.ref;
    IF v_n_al > 0 THEN
      v_msg := v_n_al || CASE WHEN v_n_al = 1 THEN ' alerta novo' ELSE ' alertas novos' END ||
               CASE WHEN p.raio_km > 0 THEN ' até ' || trim(to_char(p.raio_km, 'FM990.9')) || ' km das áreas' ELSE ' nas áreas' END ||
               ' do projeto' || CASE WHEN v_ha > 0 THEN ' (' || trim(to_char(v_ha, 'FM999G999G990D0')) || ' ha de desmatamento/degradação)' ELSE '' END || '.';
      v_total := v_total + _projeto_avisar(p.id, 'alertas', v_msg, NULL);
    END IF;

    WITH itens AS (
      SELECT i.geom, CASE WHEN p.raio_km > 0 THEN p.raio_km * 1000 WHEN GeometryType(i.geom) IN ('POLYGON','MULTIPOLYGON') THEN 0 ELSE 200 END AS dist
        FROM projeto_itens i WHERE i.projeto_id = p.id AND i.ativo
    ), caixa AS (SELECT ST_Expand(ST_Extent(geom)::geometry, (max(dist) / 100000.0) + 0.01) AS b FROM itens),
    novos AS (
      INSERT INTO projeto_avisos_enviados (projeto_id, origem, ref)
      SELECT DISTINCT p.id, 'foco', f.id::text
        FROM focos_calor f, caixa c, itens it
       WHERE f.data_hora > now() - interval '3 days' AND f.geom && c.b
         AND ST_DWithin(it.geom::geography, f.geom::geography, it.dist)
      ON CONFLICT DO NOTHING
      RETURNING ref
    )
    SELECT count(*) INTO v_n_fo FROM novos;
    IF v_n_fo > 0 THEN
      v_msg := v_n_fo || CASE WHEN v_n_fo = 1 THEN ' foco de calor novo' ELSE ' focos de calor novos' END ||
               CASE WHEN p.raio_km > 0 THEN ' até ' || trim(to_char(p.raio_km, 'FM990.9')) || ' km das áreas' ELSE ' nas áreas' END || ' do projeto.';
      v_total := v_total + _projeto_avisar(p.id, 'focos', v_msg, NULL);
    END IF;
  END LOOP;
  RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION public.projeto_avisos_rotina() FROM PUBLIC, anon, authenticated;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'projeto-avisos-diario') THEN
    PERFORM cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'projeto-avisos-diario'), schedule := '5 10 * * *');
  ELSE
    PERFORM cron.schedule('projeto-avisos-diario', '5 10 * * *', 'SELECT public.projeto_avisos_rotina()');
  END IF;
END $$;

-- ── 7. Tarefas ligadas ao projeto ─────────────────────────────────────────────
-- Tarefa = notificação para uma pessoa, com prazo, presa ao projeto (e a um item, se escolhido).
-- Quem recebe e não vê o projeto entra como leitor (senão não teria como abrir o que precisa fazer).
CREATE OR REPLACE FUNCTION public.projeto_tarefa_criar(p_projeto uuid, p_destinatario uuid, p_titulo text,
  p_mensagem text DEFAULT NULL, p_sla_horas integer DEFAULT NULL, p_item uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_tit text := btrim(coalesce(p_titulo, '')); v_nome text; v_proj text;
BEGIN
  IF NOT projeto_pode(p_projeto, 'editar') THEN RAISE EXCEPTION 'projeto: sem permissão para encaminhar tarefa' USING ERRCODE = '42501'; END IF;
  IF length(v_tit) < 3 OR length(v_tit) > 200 THEN RAISE EXCEPTION 'projeto: o título da tarefa precisa ter de 3 a 200 letras'; END IF;
  IF p_sla_horas IS NOT NULL AND (p_sla_horas < 1 OR p_sla_horas > 24 * 90) THEN RAISE EXCEPTION 'projeto: prazo de 1 hora a 90 dias'; END IF;
  SELECT nome_completo INTO v_nome FROM usuarios WHERE id = p_destinatario AND ativo;
  IF v_nome IS NULL THEN RAISE EXCEPTION 'projeto: pessoa inativa ou inexistente'; END IF;
  IF p_item IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projeto_itens WHERE id = p_item AND projeto_id = p_projeto AND ativo) THEN
    RAISE EXCEPTION 'projeto: item de outro projeto';
  END IF;
  IF NOT projeto_pode_u(p_destinatario, p_projeto, 'ver') THEN
    INSERT INTO projeto_pessoas (projeto_id, usuario_id, papel, ativo, adicionado_por, adicionado_em)
    VALUES (p_projeto, p_destinatario, 'leitor', true, auth.uid(), now())
    ON CONFLICT (projeto_id, usuario_id) DO UPDATE SET ativo = true, removido_por = NULL, removido_em = NULL;
  END IF;
  SELECT titulo INTO v_proj FROM projetos_analise WHERE id = p_projeto;
  INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, remetente_id, projeto_id, sla_horas, sla_prazo, meta)
  VALUES ('sistema', 'gerada', left(v_tit, 200),
          left(coalesce(nullif(btrim(coalesce(p_mensagem, '')), ''), 'Tarefa do projeto ' || v_proj), 2000),
          p_destinatario, auth.uid(), p_projeto, p_sla_horas,
          CASE WHEN p_sla_horas IS NOT NULL THEN now() + make_interval(hours => p_sla_horas) END,
          jsonb_build_object('modulo', 'mapa', 'subtipo', 'tarefa_projeto', 'item_id', p_item))
  RETURNING id INTO v_id;
  INSERT INTO projeto_eventos (projeto_id, item_id, tipo, resumo, usuario_id)
  VALUES (p_projeto, p_item, 'tarefa', left('Tarefa encaminhada a ' || v_nome || ': ' || v_tit, 300), auth.uid());
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
  RETURN v_id;
END $$;

-- concluir: quem recebeu, quem edita o projeto ou a gestão
CREATE OR REPLACE FUNCTION public.projeto_tarefa_concluir(p_tarefa uuid, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n record;
BEGIN
  SELECT * INTO n FROM notificacoes WHERE id = p_tarefa AND projeto_id IS NOT NULL AND meta->>'subtipo' = 'tarefa_projeto' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'projeto: tarefa não encontrada'; END IF;
  IF NOT (n.destinatario_id = auth.uid() OR projeto_pode(n.projeto_id, 'editar')) THEN
    RAISE EXCEPTION 'projeto: só quem recebeu ou quem edita o projeto conclui a tarefa' USING ERRCODE = '42501';
  END IF;
  IF n.status = 'resolvida' THEN RETURN; END IF;
  UPDATE notificacoes SET status = 'resolvida', resolvido_em = now() WHERE id = p_tarefa;
  INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
  VALUES (p_tarefa, n.status, 'resolvida', auth.uid(), nullif(btrim(coalesce(p_observacao, '')), ''));
  INSERT INTO projeto_eventos (projeto_id, tipo, resumo, usuario_id)
  VALUES (n.projeto_id, 'tarefa', left('Tarefa concluída: ' || n.titulo || coalesce(' — ' || nullif(btrim(coalesce(p_observacao, '')), ''), ''), 300), auth.uid());
END $$;

-- ── 8. Situação do projeto fecha a notificação de origem e as tarefas ────────
CREATE OR REPLACE FUNCTION public.projeto_sincronizar_notificacoes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_novo status_notificacao; n record;
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  v_novo := CASE NEW.status WHEN 'em_analise' THEN 'em_analise'::status_notificacao
                            WHEN 'concluido' THEN 'resolvida'::status_notificacao
                            WHEN 'arquivado' THEN 'resolvida'::status_notificacao END;
  IF v_novo IS NULL THEN RETURN NEW; END IF;
  FOR n IN
    SELECT id, status FROM notificacoes
     WHERE projeto_id = NEW.id AND status <> 'resolvida'
       AND coalesce(meta->>'subtipo', '') NOT LIKE 'projeto\_%'
       AND (v_novo = 'resolvida' OR coalesce(meta->>'subtipo', '') <> 'tarefa_projeto')
     FOR UPDATE
  LOOP
    UPDATE notificacoes SET status = v_novo, resolvido_em = CASE WHEN v_novo = 'resolvida' THEN now() ELSE resolvido_em END WHERE id = n.id;
    INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
    VALUES (n.id, n.status, v_novo, auth.uid(), 'Projeto ' || CASE NEW.status WHEN 'em_analise' THEN 'em análise' WHEN 'concluido' THEN 'concluído' ELSE 'arquivado' END || ': ' || NEW.titulo);
  END LOOP;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.projeto_sincronizar_notificacoes() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_projeto_sincronizar_notificacoes AFTER UPDATE OF status ON public.projetos_analise
  FOR EACH ROW EXECUTE FUNCTION projeto_sincronizar_notificacoes();

-- ── 9. Painel do Gestor: criar projeto a partir de uma notificação ───────────
CREATE OR REPLACE FUNCTION public.criar_projeto_de_notificacao(
  p_notificacao_id uuid, p_titulo text, p_tipo tipo_projeto DEFAULT 'verificacao_campo', p_observacoes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_n notificacoes%ROWTYPE; v_id uuid; v_perfil text; v_g geometry; v_uc text;
BEGIN
  SELECT * INTO v_n FROM notificacoes WHERE id = p_notificacao_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'projeto: notificação não encontrada'; END IF;
  SELECT perfil::text INTO v_perfil FROM usuarios WHERE id = auth.uid() AND ativo;
  IF NOT (v_n.destinatario_id = auth.uid() OR v_perfil IN ('gestor','super_admin')) THEN
    RAISE EXCEPTION 'projeto: só quem recebeu a notificação ou a gestão cria o projeto' USING ERRCODE = '42501';
  END IF;
  IF v_n.projeto_id IS NOT NULL THEN RAISE EXCEPTION 'projeto: esta notificação já tem projeto'; END IF;
  SELECT nome INTO v_uc FROM unidades_conservacao WHERE id = v_n.uc_id;
  v_id := projeto_salvar(NULL, jsonb_build_object('titulo', p_titulo, 'tipo', p_tipo, 'status', 'em_analise',
            'uc_id', v_n.uc_id, 'uc_nome', v_uc, 'alerta_id', v_n.alerta_id, 'observacoes', p_observacoes, 'visibilidade', 'setor'));
  IF v_n.alerta_id IS NOT NULL THEN
    SELECT coalesce(poligono, geom) INTO v_g FROM alertas_ambientais WHERE id = v_n.alerta_id;
    IF v_g IS NOT NULL THEN
      INSERT INTO projeto_itens (projeto_id, tipo, nome, cor, geom, origem, criado_por, atualizado_por)
      VALUES (v_id, 'feicao', 'Área do alerta', '#DC2626', ST_SetSRID(v_g, 4326),
              jsonb_build_object('camada', 'Alertas ambientais', 'alerta_id', v_n.alerta_id), auth.uid(), auth.uid());
    END IF;
  END IF;
  UPDATE notificacoes SET projeto_id = v_id, status = 'em_analise' WHERE id = p_notificacao_id;
  INSERT INTO notificacoes_historico (notificacao_id, status_anterior, status_novo, usuario_id, observacao)
  VALUES (p_notificacao_id, v_n.status, 'em_analise', auth.uid(), 'Projeto de acompanhamento criado: ' || p_titulo);
  -- quem criou segue o projeto
  INSERT INTO projeto_seguidores (projeto_id, usuario_id, ativo, desde) VALUES (v_id, auth.uid(), true, now())
  ON CONFLICT (projeto_id, usuario_id) DO UPDATE SET ativo = true;
  RETURN v_id;
END $$;

-- ── 10. Detalhe com tarefas, raio, avisos escolhidos e última visita ─────────
CREATE OR REPLACE FUNCTION public.projeto_detalhe(p_projeto uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb;
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  SELECT jsonb_build_object(
    'projeto', jsonb_build_object('id', p.id, 'titulo', p.titulo, 'tipo', p.tipo, 'status', p.status,
        'uc_id', p.uc_id, 'uc_nome', p.uc_nome, 'alerta_id', p.alerta_id, 'observacoes', p.observacoes,
        'visibilidade', p.visibilidade, 'unidade_sigla', uo.sigla, 'unidade_nome', uo.nome,
        'criado_por', p.criado_por, 'dono_nome', u.nome_completo, 'criado_em', p.criado_em,
        'atualizado_em', p.atualizado_em, 'vista', p.vista, 'vista_em', p.vista_em, 'vista_por_nome', uv.nome_completo,
        'raio_km', p.raio_km),
    'permissoes', jsonb_build_object('editar', projeto_pode(p.id, 'editar'), 'gerir', projeto_pode(p.id, 'gerir')),
    'segue', EXISTS (SELECT 1 FROM projeto_seguidores s WHERE s.projeto_id = p.id AND s.usuario_id = auth.uid() AND s.ativo),
    'avisos', (SELECT jsonb_build_object('alertas', s.avisar_alertas, 'focos', s.avisar_focos, 'diario', s.avisar_diario, 'mudancas', s.avisar_mudancas)
                 FROM projeto_seguidores s WHERE s.projeto_id = p.id AND s.usuario_id = auth.uid() AND s.ativo),
    'visto_em', (SELECT v.visto_em FROM projeto_visitas v WHERE v.projeto_id = p.id AND v.usuario_id = auth.uid()),
    'n_seguidores', (SELECT count(*) FROM projeto_seguidores s WHERE s.projeto_id = p.id AND s.ativo),
    'pessoas', coalesce((SELECT jsonb_agg(jsonb_build_object('usuario_id', pp.usuario_id, 'nome', up.nome_completo,
                 'papel', pp.papel) ORDER BY up.nome_completo)
               FROM projeto_pessoas pp JOIN usuarios up ON up.id = pp.usuario_id
              WHERE pp.projeto_id = p.id AND pp.ativo), '[]'::jsonb),
    'itens', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome,
                 'descricao', i.descricao, 'cor', i.cor, 'origem', i.origem, 'medida_ha', i.medida_ha,
                 'medida_m', i.medida_m, 'geometria', ST_AsGeoJSON(i.geom, 7)::jsonb,
                 'criado_por_nome', ui.nome_completo, 'criado_em', i.criado_em, 'atualizado_em', i.atualizado_em)
                 ORDER BY i.criado_em)
               FROM projeto_itens i LEFT JOIN usuarios ui ON ui.id = i.criado_por
              WHERE i.projeto_id = p.id AND i.ativo), '[]'::jsonb),
    'tarefas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', n.id, 'titulo', n.titulo, 'mensagem', n.mensagem,
                 'status', n.status, 'destinatario_nome', ud.nome_completo, 'remetente_nome', ur.nome_completo,
                 'sla_prazo', n.sla_prazo, 'criado_em', n.criado_em, 'resolvido_em', n.resolvido_em,
                 'item_id', n.meta->>'item_id', 'origem', CASE WHEN n.meta->>'subtipo' = 'tarefa_projeto' THEN 'tarefa' ELSE 'notificacao' END,
                 'pode_concluir', n.meta->>'subtipo' = 'tarefa_projeto' AND n.status <> 'resolvida'
                                  AND (n.destinatario_id = auth.uid() OR projeto_pode(p.id, 'editar')))
                 ORDER BY (n.status = 'resolvida'), n.criado_em DESC)
               FROM notificacoes n LEFT JOIN usuarios ud ON ud.id = n.destinatario_id LEFT JOIN usuarios ur ON ur.id = n.remetente_id
              WHERE n.projeto_id = p.id AND coalesce(n.meta->>'subtipo', '') NOT LIKE 'projeto\_%'), '[]'::jsonb),
    'diario', coalesce((SELECT jsonb_agg(x ORDER BY (x->>'criado_em') DESC) FROM (
                 SELECT jsonb_build_object('id', d.id, 'item_id', d.item_id, 'texto', d.texto,
                        'autor_nome', ud.nome_completo, 'criado_em', d.criado_em) x
                   FROM projeto_diario d LEFT JOIN usuarios ud ON ud.id = d.autor_id
                  WHERE d.projeto_id = p.id ORDER BY d.criado_em DESC LIMIT 200) z), '[]'::jsonb),
    'eventos', coalesce((SELECT jsonb_agg(x ORDER BY (x->>'criado_em') DESC) FROM (
                 SELECT jsonb_build_object('tipo', e.tipo, 'resumo', e.resumo, 'item_id', e.item_id,
                        'usuario_nome', ue.nome_completo, 'criado_em', e.criado_em) x
                   FROM projeto_eventos e LEFT JOIN usuarios ue ON ue.id = e.usuario_id
                  WHERE e.projeto_id = p.id ORDER BY e.criado_em DESC LIMIT 100) z), '[]'::jsonb)
  ) INTO r
  FROM projetos_analise p
  LEFT JOIN usuarios u ON u.id = p.criado_por
  LEFT JOIN usuarios uv ON uv.id = p.vista_por
  LEFT JOIN unidades_organizacionais uo ON uo.id = p.unidade_org_id
  WHERE p.id = p_projeto;
  RETURN r;
END $$;

-- ── 11. Permissões das funções novas ─────────────────────────────────────────
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'projeto_avisos_salvar(uuid, jsonb)', 'projeto_raio_salvar(uuid, numeric)', 'projeto_marcar_visto(uuid)',
    'projeto_mudancas(uuid, timestamptz)', 'projetos_novidades()', 'projeto_tarefa_criar(uuid, uuid, text, text, integer, uuid)',
    'projeto_tarefa_concluir(uuid, text)', 'criar_projeto_de_notificacao(uuid, text, tipo_projeto, text)',
    'projeto_detalhe(uuid)', 'projeto_diario_anotar(uuid, uuid, text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;
