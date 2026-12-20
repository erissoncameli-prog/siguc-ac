-- 373 — Mapa das UCs, etapa 3 do WebGIS (docs/mapa-ucs/plano-webgis.md, decisão D2)
--
-- "Projetos de Análise" viram projetos de acompanhamento. EVOLUI projetos_analise (o
-- Painel do Gestor, o Dashboard Executivo e o "abrir projeto" do alerta já dependem
-- dela) e acrescenta:
--   • projeto_itens      — áreas, linhas, pontos e feições guardadas (PostGIS), nada se
--                          apaga: tirar = ativo false + quem/quando/motivo;
--   • projeto_pessoas    — editores e leitores (tirar = ativo false);
--   • projeto_seguidores — quem acompanha (usado pelos avisos da etapa 4);
--   • projeto_diario     — anotações (só inclusão);
--   • projeto_eventos    — o que mudou e quem mudou (só inclusão; base do "o que mudou
--                          desde…" da etapa 4). Projeto e pessoas também vão para a
--                          trilha_auditoria (269).
-- Visibilidade (decisão do dono, 20/12/2026): projeto novo nasce visível para o SETOR de
-- quem cria (lotação/cargo, usuario_unidades). Quem está numa unidade ACIMA (chefia) vê
-- também. 'pessoas' = só quem foi escolhido; 'privado' = só quem criou.
--   ⚠ Em 20/12/2026 só 14 dos 71 usuários ativos têm lotação: projeto de quem não tem
--   unidade fica visível a quem tem o módulo Mapa (fail-open declarado), até a lotação
--   ser cadastrada.
-- Regra única de acesso: projeto_pode(projeto, 'ver'|'editar'|'gerir'). Escrita só pelas
-- RPCs projeto_* (SECURITY DEFINER); as tabelas novas não têm policy de escrita.
--
-- Achado junto: as migrations 010/011 (vínculo notificação ↔ projeto) nunca foram aplicadas
-- em produção — notificacoes.projeto_id não existia, e o Painel do Gestor pede
-- "projeto:projetos_analise(...)" na consulta da caixa de entrada, que falha inteira sem a
-- relação. Esta migration cria a coluna (só o vínculo; a sincronização de status da 010 fica
-- para a etapa 4).

-- ── 1. projetos_analise: visibilidade, setor e vista ────────────────────────
ALTER TABLE public.projetos_analise
  ADD COLUMN IF NOT EXISTS visibilidade text NOT NULL DEFAULT 'setor',
  ADD COLUMN IF NOT EXISTS unidade_org_id uuid REFERENCES public.unidades_organizacionais(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vista jsonb,
  ADD COLUMN IF NOT EXISTS vista_em timestamptz,
  ADD COLUMN IF NOT EXISTS vista_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projetos_analise_visibilidade_chk') THEN
    ALTER TABLE public.projetos_analise ADD CONSTRAINT projetos_analise_visibilidade_chk
      CHECK (visibilidade IN ('privado','pessoas','setor'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projetos_analise_vista_tam_chk') THEN
    ALTER TABLE public.projetos_analise ADD CONSTRAINT projetos_analise_vista_tam_chk
      CHECK (vista IS NULL OR (jsonb_typeof(vista) = 'object' AND octet_length(vista::text) <= 20000));
  END IF;
END $$;

COMMENT ON COLUMN public.projetos_analise.visibilidade IS
  'privado = só quem criou/responsável; pessoas = + pessoas escolhidas (projeto_pessoas); setor = + quem está na unidade do projeto ou acima dela. Etapa 3 do WebGIS.';
COMMENT ON COLUMN public.projetos_analise.unidade_org_id IS
  'Setor do projeto = unidade principal de quem criou (usuario_unidades). NULL = criador sem lotação: o projeto fica visível a quem tem o módulo Mapa.';
COMMENT ON COLUMN public.projetos_analise.geom IS
  'LEGADO (até a etapa 2): a área única do projeto. Desde a 373 as geometrias moram em projeto_itens (a antiga virou o 1º item).';

-- Vínculo notificação → projeto (o Painel do Gestor embute projetos_analise)
ALTER TABLE public.notificacoes
  ADD COLUMN IF NOT EXISTS projeto_id uuid REFERENCES public.projetos_analise(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS notificacoes_projeto_idx ON public.notificacoes(projeto_id) WHERE projeto_id IS NOT NULL;

-- ── 2. Tabelas novas ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.projeto_itens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id    uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  tipo          text NOT NULL CHECK (tipo IN ('area','linha','ponto','feicao')),
  nome          text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 160),
  descricao     text CHECK (descricao IS NULL OR length(descricao) <= 2000),
  cor           text NOT NULL DEFAULT '#2563EB' CHECK (cor ~ '^#[0-9A-Fa-f]{6}$'),
  geom          geometry(Geometry, 4326) NOT NULL,
  origem        jsonb CHECK (origem IS NULL OR (jsonb_typeof(origem) = 'object' AND octet_length(origem::text) <= 8000)),
  medida_ha     numeric,
  medida_m      numeric,
  ativo         boolean NOT NULL DEFAULT true,
  criado_por    uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  removido_por  uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  removido_em   timestamptz,
  removido_motivo text
);
CREATE INDEX IF NOT EXISTS projeto_itens_projeto_idx ON public.projeto_itens(projeto_id) WHERE ativo;
CREATE INDEX IF NOT EXISTS projeto_itens_geom_idx ON public.projeto_itens USING gist (geom);
COMMENT ON TABLE public.projeto_itens IS
  'Áreas, linhas, pontos e feições guardadas de um projeto do Mapa das UCs (etapa 3 do WebGIS). Escrita só por projeto_item_salvar/projeto_item_remover. Nada se apaga.';

CREATE TABLE IF NOT EXISTS public.projeto_pessoas (
  projeto_id     uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  usuario_id     uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  papel          text NOT NULL CHECK (papel IN ('editor','leitor')),
  ativo          boolean NOT NULL DEFAULT true,
  adicionado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  adicionado_em  timestamptz NOT NULL DEFAULT now(),
  removido_por   uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  removido_em    timestamptz,
  PRIMARY KEY (projeto_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS projeto_pessoas_usuario_idx ON public.projeto_pessoas(usuario_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS public.projeto_seguidores (
  projeto_id uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  ativo      boolean NOT NULL DEFAULT true,
  desde      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (projeto_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS public.projeto_diario (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id  uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  item_id     uuid REFERENCES public.projeto_itens(id) ON DELETE SET NULL,
  texto       text NOT NULL CHECK (length(btrim(texto)) BETWEEN 3 AND 4000),
  autor_id    uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projeto_diario_projeto_idx ON public.projeto_diario(projeto_id, criado_em DESC);

CREATE TABLE IF NOT EXISTS public.projeto_eventos (
  id          bigserial PRIMARY KEY,
  projeto_id  uuid NOT NULL REFERENCES public.projetos_analise(id) ON DELETE CASCADE,
  item_id     uuid REFERENCES public.projeto_itens(id) ON DELETE SET NULL,
  tipo        text NOT NULL,
  resumo      text NOT NULL,
  usuario_id  uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS projeto_eventos_projeto_idx ON public.projeto_eventos(projeto_id, criado_em DESC);

ALTER TABLE public.projeto_itens      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projeto_pessoas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projeto_seguidores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projeto_diario     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projeto_eventos    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.projeto_itens, public.projeto_pessoas, public.projeto_seguidores,
              public.projeto_diario, public.projeto_eventos FROM PUBLIC, anon;
REVOKE ALL ON public.projeto_itens, public.projeto_pessoas, public.projeto_seguidores,
              public.projeto_diario, public.projeto_eventos FROM authenticated;
GRANT SELECT ON public.projeto_itens, public.projeto_pessoas, public.projeto_seguidores,
              public.projeto_diario, public.projeto_eventos TO authenticated;
REVOKE ALL ON SEQUENCE public.projeto_eventos_id_seq FROM PUBLIC, anon, authenticated;

-- ── 3. Regra de acesso ───────────────────────────────────────────────────────
-- A pessoa está na unidade do projeto ou numa unidade ACIMA dela (chefia vê o setor de baixo)
CREATE OR REPLACE FUNCTION public.projeto_mesmo_setor(p_usuario uuid, p_unidade uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE acima AS (
    SELECT u.id, u.pai_id, 0 AS nivel FROM unidades_organizacionais u WHERE u.id = p_unidade
    UNION ALL
    SELECT u.id, u.pai_id, a.nivel + 1 FROM unidades_organizacionais u JOIN acima a ON u.id = a.pai_id WHERE a.nivel < 20
  )
  SELECT EXISTS (SELECT 1 FROM usuario_unidades(p_usuario) x JOIN acima a ON a.id = x.unidade_org_id);
$$;

-- 'ver' | 'editar' | 'gerir'. super_admin tudo; quem criou/responsável tudo; gestor (perfil global)
-- vê e gere o que não é privado; editor edita; leitor e setor só veem.
CREATE OR REPLACE FUNCTION public.projeto_pode(p_projeto uuid, p_acao text DEFAULT 'ver')
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_perfil text;
  p record;
  v_papel text;
BEGIN
  IF v_uid IS NULL OR p_projeto IS NULL THEN RETURN false; END IF;
  SELECT u.perfil::text INTO v_perfil FROM usuarios u WHERE u.id = v_uid AND u.ativo;
  IF v_perfil IS NULL THEN RETURN false; END IF;
  SELECT pa.criado_por, pa.responsavel_id, pa.visibilidade, pa.unidade_org_id
    INTO p FROM projetos_analise pa WHERE pa.id = p_projeto;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_perfil = 'super_admin' THEN RETURN true; END IF;
  IF p.criado_por IS NOT DISTINCT FROM v_uid OR p.responsavel_id IS NOT DISTINCT FROM v_uid THEN RETURN true; END IF;
  IF p.visibilidade = 'privado' THEN RETURN false; END IF;
  IF v_perfil = 'gestor' THEN RETURN true; END IF;
  IF p_acao = 'gerir' THEN RETURN false; END IF;
  SELECT pp.papel INTO v_papel FROM projeto_pessoas pp
   WHERE pp.projeto_id = p_projeto AND pp.usuario_id = v_uid AND pp.ativo;
  IF p_acao = 'editar' THEN RETURN coalesce(v_papel = 'editor', false); END IF;
  -- ver
  IF v_papel IS NOT NULL THEN RETURN true; END IF;
  IF p.visibilidade = 'setor' THEN
    IF p.unidade_org_id IS NULL THEN RETURN coalesce(nivel_efetivo(v_uid, 'mapa') IN ('visualizar','editar'), false); END IF;
    RETURN projeto_mesmo_setor(v_uid, p.unidade_org_id);
  END IF;
  RETURN false;
END $$;

REVOKE ALL ON FUNCTION public.projeto_mesmo_setor(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.projeto_pode(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_pode(uuid, text) TO authenticated, service_role;

-- ── 4. Policies ──────────────────────────────────────────────────────────────
-- projetos_analise: a leitura aberta a todo logado e o INSERT sem dono acabam
ALTER POLICY projetos_leitura   ON public.projetos_analise USING (projeto_pode(id, 'ver'));
ALTER POLICY projetos_atualizacao ON public.projetos_analise USING (projeto_pode(id, 'gerir')) WITH CHECK (projeto_pode(id, 'gerir'));
ALTER POLICY projetos_insercao  ON public.projetos_analise WITH CHECK (criado_por = auth.uid());

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projeto_itens' AND policyname='projeto_itens_ler') THEN
    CREATE POLICY projeto_itens_ler ON public.projeto_itens FOR SELECT TO authenticated USING (projeto_pode(projeto_id, 'ver'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projeto_pessoas' AND policyname='projeto_pessoas_ler') THEN
    CREATE POLICY projeto_pessoas_ler ON public.projeto_pessoas FOR SELECT TO authenticated USING (projeto_pode(projeto_id, 'ver'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projeto_seguidores' AND policyname='projeto_seguidores_ler') THEN
    CREATE POLICY projeto_seguidores_ler ON public.projeto_seguidores FOR SELECT TO authenticated USING (projeto_pode(projeto_id, 'ver'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projeto_diario' AND policyname='projeto_diario_ler') THEN
    CREATE POLICY projeto_diario_ler ON public.projeto_diario FOR SELECT TO authenticated USING (projeto_pode(projeto_id, 'ver'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='projeto_eventos' AND policyname='projeto_eventos_ler') THEN
    CREATE POLICY projeto_eventos_ler ON public.projeto_eventos FOR SELECT TO authenticated USING (projeto_pode(projeto_id, 'ver'));
  END IF;
END $$;

-- ── 5. Trilha de auditoria (projeto e pessoas; itens e diário têm registro próprio) ──
CREATE OR REPLACE TRIGGER trg_trilha_projetos_analise AFTER INSERT OR UPDATE ON public.projetos_analise
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
CREATE OR REPLACE TRIGGER trg_trilha_projeto_pessoas AFTER INSERT OR UPDATE ON public.projeto_pessoas
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('projeto_id,usuario_id');

-- Medidas do item calculadas no banco (área geodésica / comprimento)
CREATE OR REPLACE FUNCTION public.projeto_item_medidas()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.medida_ha := CASE WHEN GeometryType(NEW.geom) IN ('POLYGON','MULTIPOLYGON','GEOMETRYCOLLECTION')
                        THEN round((ST_Area(NEW.geom::geography) / 10000)::numeric, 4) END;
  NEW.medida_m  := CASE WHEN GeometryType(NEW.geom) IN ('LINESTRING','MULTILINESTRING')
                        THEN round(ST_Length(NEW.geom::geography)::numeric, 1)
                        WHEN GeometryType(NEW.geom) IN ('POLYGON','MULTIPOLYGON')
                        THEN round(ST_Perimeter(NEW.geom::geography)::numeric, 1) END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.projeto_item_medidas() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_projeto_item_medidas BEFORE INSERT OR UPDATE OF geom ON public.projeto_itens
  FOR EACH ROW EXECUTE FUNCTION projeto_item_medidas();

-- ── 6. RPCs ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._projeto_evento(p_projeto uuid, p_item uuid, p_tipo text, p_resumo text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO projeto_eventos (projeto_id, item_id, tipo, resumo, usuario_id)
  VALUES (p_projeto, p_item, p_tipo, left(p_resumo, 300), auth.uid());
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
$$;
REVOKE ALL ON FUNCTION public._projeto_evento(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Lista dos projetos que a pessoa vê, com a relação dela (meu | comigo | setor)
CREATE OR REPLACE FUNCTION public.projetos_listar()
RETURNS TABLE(id uuid, titulo text, tipo text, status text, uc_nome text, visibilidade text, relacao text,
              papel text, pode_editar boolean, pode_gerir boolean, segue boolean, dono_nome text,
              unidade_sigla text, n_itens integer, n_diario integer, alerta_id uuid,
              criado_em timestamptz, atualizado_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.titulo, p.tipo::text, p.status::text, p.uc_nome, p.visibilidade,
         CASE WHEN p.criado_por = auth.uid() OR p.responsavel_id = auth.uid() THEN 'meu'
              WHEN pp.papel IS NOT NULL THEN 'comigo' ELSE 'setor' END,
         CASE WHEN p.criado_por = auth.uid() OR p.responsavel_id = auth.uid() THEN 'dono' ELSE pp.papel END,
         projeto_pode(p.id, 'editar'), projeto_pode(p.id, 'gerir'),
         EXISTS (SELECT 1 FROM projeto_seguidores s WHERE s.projeto_id = p.id AND s.usuario_id = auth.uid() AND s.ativo),
         u.nome_completo, uo.sigla,
         (SELECT count(*)::int FROM projeto_itens i WHERE i.projeto_id = p.id AND i.ativo),
         (SELECT count(*)::int FROM projeto_diario d WHERE d.projeto_id = p.id),
         p.alerta_id, p.criado_em, p.atualizado_em
    FROM projetos_analise p
    LEFT JOIN projeto_pessoas pp ON pp.projeto_id = p.id AND pp.usuario_id = auth.uid() AND pp.ativo
    LEFT JOIN usuarios u ON u.id = p.criado_por
    LEFT JOIN unidades_organizacionais uo ON uo.id = p.unidade_org_id
   WHERE projeto_pode(p.id, 'ver')
   ORDER BY p.atualizado_em DESC;
$$;

-- Tudo de um projeto numa chamada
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
        'atualizado_em', p.atualizado_em, 'vista', p.vista, 'vista_em', p.vista_em, 'vista_por_nome', uv.nome_completo),
    'permissoes', jsonb_build_object('editar', projeto_pode(p.id, 'editar'), 'gerir', projeto_pode(p.id, 'gerir')),
    'segue', EXISTS (SELECT 1 FROM projeto_seguidores s WHERE s.projeto_id = p.id AND s.usuario_id = auth.uid() AND s.ativo),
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

-- Cria (p_projeto NULL) ou altera um projeto. Criar: quem vê o módulo Mapa. Alterar: gerir.
CREATE OR REPLACE FUNCTION public.projeto_salvar(p_projeto uuid, p_dados jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_titulo text := btrim(coalesce(p_dados->>'titulo', ''));
  v_vis text := coalesce(nullif(p_dados->>'visibilidade', ''), 'setor');
  v_tipo text := coalesce(nullif(p_dados->>'tipo', ''), 'verificacao_campo');
  v_status text := coalesce(nullif(p_dados->>'status', ''), 'rascunho');
  v_unid uuid;
  v_antes record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'projeto: entre no sistema' USING ERRCODE = '42501'; END IF;
  IF length(v_titulo) < 3 OR length(v_titulo) > 200 THEN RAISE EXCEPTION 'projeto: o título precisa ter de 3 a 200 letras'; END IF;
  IF v_vis NOT IN ('privado','pessoas','setor') THEN RAISE EXCEPTION 'projeto: visibilidade inválida'; END IF;
  IF p_projeto IS NULL THEN
    IF NOT coalesce(nivel_efetivo(v_uid, 'mapa') IN ('visualizar','editar'), false) THEN
      RAISE EXCEPTION 'projeto: sem acesso ao Mapa das UCs' USING ERRCODE = '42501';
    END IF;
    SELECT x.unidade_org_id INTO v_unid FROM usuario_unidades(v_uid) x ORDER BY x.principal DESC, x.origem LIMIT 1;
    INSERT INTO projetos_analise (titulo, tipo, status, uc_id, uc_nome, alerta_id, observacoes, visibilidade,
                                  unidade_org_id, responsavel_id, criado_por)
    VALUES (v_titulo, v_tipo::tipo_projeto, v_status::status_projeto,
            nullif(p_dados->>'uc_id', '')::uuid, nullif(btrim(coalesce(p_dados->>'uc_nome', '')), ''),
            nullif(p_dados->>'alerta_id', '')::uuid, nullif(btrim(coalesce(p_dados->>'observacoes', '')), ''),
            v_vis, v_unid, v_uid, v_uid)
    RETURNING id INTO v_id;
    PERFORM _projeto_evento(v_id, NULL, 'criado', 'Projeto criado: ' || v_titulo);
    RETURN v_id;
  END IF;
  IF NOT projeto_pode(p_projeto, 'gerir') THEN RAISE EXCEPTION 'projeto: só quem criou ou a gestão altera o projeto' USING ERRCODE = '42501'; END IF;
  SELECT titulo, status::text AS status, visibilidade INTO v_antes FROM projetos_analise WHERE id = p_projeto;
  UPDATE projetos_analise SET
    titulo = v_titulo, tipo = v_tipo::tipo_projeto, status = v_status::status_projeto,
    uc_id = nullif(p_dados->>'uc_id', '')::uuid,
    uc_nome = nullif(btrim(coalesce(p_dados->>'uc_nome', '')), ''),
    observacoes = nullif(btrim(coalesce(p_dados->>'observacoes', '')), ''),
    visibilidade = v_vis
  WHERE id = p_projeto;
  PERFORM _projeto_evento(p_projeto, NULL, 'editado',
    'Projeto alterado' || CASE WHEN v_antes.status <> v_status THEN ' · situação: ' || v_antes.status || ' → ' || v_status ELSE '' END
      || CASE WHEN v_antes.visibilidade <> v_vis THEN ' · visível para: ' || v_vis ELSE '' END);
  RETURN p_projeto;
END $$;

-- A vista do projeto (camadas, fundo, enquadramento) — formato de js/mapa-vista.js
CREATE OR REPLACE FUNCTION public.projeto_vista_salvar(p_projeto uuid, p_vista jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT projeto_pode(p_projeto, 'editar') THEN RAISE EXCEPTION 'projeto: sem permissão para editar' USING ERRCODE = '42501'; END IF;
  IF p_vista IS NULL OR jsonb_typeof(p_vista) <> 'object' OR octet_length(p_vista::text) > 20000 THEN
    RAISE EXCEPTION 'projeto: vista inválida';
  END IF;
  UPDATE projetos_analise SET vista = p_vista, vista_em = now(), vista_por = auth.uid() WHERE id = p_projeto;
  PERFORM _projeto_evento(p_projeto, NULL, 'vista', 'Vista do projeto guardada');
END $$;

-- Inclui ou altera um item. p_item: {id?, tipo, nome, descricao?, cor?, geometria (GeoJSON), origem?}
CREATE OR REPLACE FUNCTION public.projeto_item_salvar(p_projeto uuid, p_item jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid := nullif(p_item->>'id', '')::uuid;
  v_tipo text := coalesce(p_item->>'tipo', '');
  v_nome text := btrim(coalesce(p_item->>'nome', ''));
  v_cor text := coalesce(nullif(p_item->>'cor', ''), '#2563EB');
  v_geom geometry;
  v_gt text;
  v_atual record;
BEGIN
  IF NOT projeto_pode(p_projeto, 'editar') THEN RAISE EXCEPTION 'projeto: sem permissão para editar' USING ERRCODE = '42501'; END IF;
  IF v_tipo NOT IN ('area','linha','ponto','feicao') THEN RAISE EXCEPTION 'projeto: tipo de item inválido'; END IF;
  IF v_nome = '' THEN RAISE EXCEPTION 'projeto: dê um nome ao item'; END IF;
  IF p_item->'geometria' IS NULL OR jsonb_typeof(p_item->'geometria') <> 'object' THEN RAISE EXCEPTION 'projeto: item sem desenho'; END IF;
  BEGIN
    v_geom := ST_SetSRID(ST_GeomFromGeoJSON((p_item->'geometria')::text), 4326);
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'projeto: desenho inválido';
  END;
  IF v_geom IS NULL OR ST_IsEmpty(v_geom) THEN RAISE EXCEPTION 'projeto: desenho vazio'; END IF;
  IF ST_NPoints(v_geom) > 50000 THEN RAISE EXCEPTION 'projeto: desenho grande demais (mais de 50 mil vértices)'; END IF;
  IF NOT ST_Intersects(v_geom, ST_MakeEnvelope(-80, -20, -60, 0, 4326)) THEN RAISE EXCEPTION 'projeto: o desenho está fora da região do Acre'; END IF;
  v_gt := GeometryType(v_geom);
  IF v_tipo = 'area'  AND v_gt NOT IN ('POLYGON','MULTIPOLYGON') THEN RAISE EXCEPTION 'projeto: área precisa ser um polígono'; END IF;
  IF v_tipo = 'linha' AND v_gt NOT IN ('LINESTRING','MULTILINESTRING') THEN RAISE EXCEPTION 'projeto: linha precisa ser uma linha'; END IF;
  IF v_tipo = 'ponto' AND v_gt NOT IN ('POINT','MULTIPOINT') THEN RAISE EXCEPTION 'projeto: ponto precisa ser um ponto'; END IF;
  IF v_gt IN ('POLYGON','MULTIPOLYGON') AND NOT ST_IsValid(v_geom) THEN v_geom := ST_CollectionExtract(ST_MakeValid(v_geom), 3); END IF;
  IF v_id IS NULL THEN
    INSERT INTO projeto_itens (projeto_id, tipo, nome, descricao, cor, geom, origem, criado_por, atualizado_por)
    VALUES (p_projeto, v_tipo, left(v_nome, 160), nullif(btrim(coalesce(p_item->>'descricao', '')), ''), v_cor, v_geom,
            CASE WHEN jsonb_typeof(p_item->'origem') = 'object' THEN p_item->'origem' END, auth.uid(), auth.uid())
    RETURNING id INTO v_id;
    PERFORM _projeto_evento(p_projeto, v_id, 'item_incluido',
      CASE v_tipo WHEN 'area' THEN 'Área' WHEN 'linha' THEN 'Linha' WHEN 'ponto' THEN 'Ponto' ELSE 'Feição guardada' END || ': ' || v_nome);
    RETURN v_id;
  END IF;
  SELECT i.nome, ST_Equals(i.geom, v_geom) AS mesmo_desenho INTO v_atual
    FROM projeto_itens i WHERE i.id = v_id AND i.projeto_id = p_projeto AND i.ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'projeto: item não encontrado'; END IF;
  UPDATE projeto_itens SET tipo = v_tipo, nome = left(v_nome, 160),
         descricao = nullif(btrim(coalesce(p_item->>'descricao', '')), ''), cor = v_cor,
         geom = CASE WHEN v_atual.mesmo_desenho THEN geom ELSE v_geom END,
         atualizado_por = auth.uid(), atualizado_em = now()
   WHERE id = v_id;
  PERFORM _projeto_evento(p_projeto, v_id, 'item_alterado',
    CASE WHEN v_atual.mesmo_desenho THEN 'Item alterado: ' ELSE 'Desenho alterado: ' END || v_nome);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.projeto_item_remover(p_item uuid, p_motivo text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_proj uuid; v_nome text;
BEGIN
  SELECT projeto_id, nome INTO v_proj, v_nome FROM projeto_itens WHERE id = p_item AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'projeto: item não encontrado'; END IF;
  IF NOT projeto_pode(v_proj, 'editar') THEN RAISE EXCEPTION 'projeto: sem permissão para editar' USING ERRCODE = '42501'; END IF;
  UPDATE projeto_itens SET ativo = false, removido_por = auth.uid(), removido_em = now(),
         removido_motivo = nullif(btrim(coalesce(p_motivo, '')), '') WHERE id = p_item;
  PERFORM _projeto_evento(v_proj, p_item, 'item_removido', 'Item tirado: ' || v_nome);
END $$;

-- Pessoas do projeto: p_pessoas = [{usuario_id, papel}] — a lista inteira (quem sai fica ativo=false)
CREATE OR REPLACE FUNCTION public.projeto_pessoas_salvar(p_projeto uuid, p_pessoas jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_dono uuid; e jsonb; v_uid uuid; v_papel text; v_novos int := 0; v_tirados int;
BEGIN
  IF NOT projeto_pode(p_projeto, 'gerir') THEN RAISE EXCEPTION 'projeto: só quem criou ou a gestão escolhe as pessoas' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(coalesce(p_pessoas, '[]'::jsonb)) <> 'array' OR jsonb_array_length(coalesce(p_pessoas, '[]'::jsonb)) > 60 THEN
    RAISE EXCEPTION 'projeto: lista de pessoas inválida (até 60)';
  END IF;
  SELECT criado_por INTO v_dono FROM projetos_analise WHERE id = p_projeto;
  FOR e IN SELECT * FROM jsonb_array_elements(coalesce(p_pessoas, '[]'::jsonb)) LOOP
    v_uid := nullif(e->>'usuario_id', '')::uuid;
    v_papel := coalesce(e->>'papel', 'leitor');
    IF v_uid IS NULL OR v_uid = v_dono THEN CONTINUE; END IF;
    IF v_papel NOT IN ('editor','leitor') THEN RAISE EXCEPTION 'projeto: papel inválido'; END IF;
    IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = v_uid AND ativo) THEN RAISE EXCEPTION 'projeto: pessoa inativa ou inexistente'; END IF;
    INSERT INTO projeto_pessoas (projeto_id, usuario_id, papel, ativo, adicionado_por, adicionado_em)
    VALUES (p_projeto, v_uid, v_papel, true, auth.uid(), now())
    ON CONFLICT (projeto_id, usuario_id) DO UPDATE
      SET papel = EXCLUDED.papel, ativo = true,
          adicionado_por = CASE WHEN projeto_pessoas.ativo THEN projeto_pessoas.adicionado_por ELSE EXCLUDED.adicionado_por END,
          adicionado_em  = CASE WHEN projeto_pessoas.ativo THEN projeto_pessoas.adicionado_em  ELSE EXCLUDED.adicionado_em END,
          removido_por = NULL, removido_em = NULL
      WHERE projeto_pessoas.papel IS DISTINCT FROM EXCLUDED.papel OR NOT projeto_pessoas.ativo;
    IF FOUND THEN v_novos := v_novos + 1; END IF;
  END LOOP;
  UPDATE projeto_pessoas SET ativo = false, removido_por = auth.uid(), removido_em = now()
   WHERE projeto_id = p_projeto AND ativo
     AND usuario_id NOT IN (SELECT nullif(x->>'usuario_id', '')::uuid FROM jsonb_array_elements(coalesce(p_pessoas, '[]'::jsonb)) x
                             WHERE nullif(x->>'usuario_id', '') IS NOT NULL);
  GET DIAGNOSTICS v_tirados = ROW_COUNT;
  IF v_novos + v_tirados > 0 THEN
    PERFORM _projeto_evento(p_projeto, NULL, 'pessoas',
      'Pessoas do projeto: ' || v_novos || ' incluída(s) ou alterada(s), ' || v_tirados || ' tirada(s)');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.projeto_seguir(p_projeto uuid, p_segue boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  -- deixar de seguir = ativo false (nada se apaga)
  INSERT INTO projeto_seguidores (projeto_id, usuario_id, ativo, desde) VALUES (p_projeto, auth.uid(), coalesce(p_segue, false), now())
  ON CONFLICT (projeto_id, usuario_id) DO UPDATE
    SET ativo = EXCLUDED.ativo, desde = CASE WHEN EXCLUDED.ativo AND NOT projeto_seguidores.ativo THEN now() ELSE projeto_seguidores.desde END;
END $$;

CREATE OR REPLACE FUNCTION public.projeto_diario_anotar(p_projeto uuid, p_item uuid, p_texto text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_txt text := btrim(coalesce(p_texto, ''));
BEGIN
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  IF length(v_txt) < 3 OR length(v_txt) > 4000 THEN RAISE EXCEPTION 'projeto: a anotação precisa ter de 3 a 4.000 letras'; END IF;
  IF p_item IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projeto_itens WHERE id = p_item AND projeto_id = p_projeto) THEN
    RAISE EXCEPTION 'projeto: item de outro projeto';
  END IF;
  INSERT INTO projeto_diario (projeto_id, item_id, texto, autor_id) VALUES (p_projeto, p_item, v_txt, auth.uid())
  RETURNING id INTO v_id;
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
  RETURN v_id;
END $$;

-- Desenho de todos os projetos visíveis (camada "Projetos" do mapa)
CREATE OR REPLACE FUNCTION public.projetos_itens_mapa()
RETURNS TABLE(projeto_id uuid, item_id uuid, titulo text, status text, tipo_item text, nome text, cor text,
              medida_ha numeric, medida_m numeric, geojson text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, i.id, p.titulo, p.status::text, i.tipo, i.nome, i.cor, i.medida_ha, i.medida_m, ST_AsGeoJSON(i.geom, 6)
    FROM projetos_analise p JOIN projeto_itens i ON i.projeto_id = p.id AND i.ativo
   WHERE p.status <> 'arquivado' AND projeto_pode(p.id, 'ver')
   ORDER BY p.atualizado_em DESC, i.criado_em;
$$;

-- listar_projetos_mapa (372) passa a respeitar a visibilidade
CREATE OR REPLACE FUNCTION public.listar_projetos_mapa()
 RETURNS TABLE(id uuid, titulo text, tipo text, status text, uc_nome text, area_calculada_ha numeric, geom_geojson text, alerta_id uuid, criado_em timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT id, titulo, tipo, status, uc_nome, area_calculada_ha, ST_AsGeoJSON(geom)::TEXT AS geom_geojson, alerta_id, criado_em
    FROM projetos_analise
   WHERE geom IS NOT NULL AND status != 'arquivado' AND projeto_pode(id, 'ver')
   ORDER BY criado_em DESC;
$function$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'projetos_listar()', 'projeto_detalhe(uuid)', 'projeto_salvar(uuid, jsonb)', 'projeto_vista_salvar(uuid, jsonb)',
    'projeto_item_salvar(uuid, jsonb)', 'projeto_item_remover(uuid, text)', 'projeto_pessoas_salvar(uuid, jsonb)',
    'projeto_seguir(uuid, boolean)', 'projeto_diario_anotar(uuid, uuid, text)', 'projetos_itens_mapa()'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;

