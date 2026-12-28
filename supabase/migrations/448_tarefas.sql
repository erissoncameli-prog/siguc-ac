-- 448 — Painel de Tarefas, parte principal (28/12/2026). Veio do DIMA (mesmo autor). Regras e decisões em docs/tarefas/plano.md.
--
-- QUEM FAZ O QUÊ (decisões do dono, 28/12/2026):
--   · Passa tarefa: colegas do mesmo setor entre si; para outro setor, só a chefia. Para si mesmo, qualquer um.
--   · Vê a tarefa: quem está nela e a chefia do setor. A restrita, só quem está nela. O Super Admin não vê por ser Super Admin.
--   · Quem faz entrega; quem criou aprova ou devolve. Se quem criou saiu, ou não respondeu em 10 dias úteis, o Super Admin decide
--     (e só então a tarefa aparece para ele).
--   · Setor = departamento, diretoria ou secretaria. Divisão, núcleo e UC contam no departamento acima.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante não executa nenhuma.
-- Nada se apaga: pessoa, subtarefa e anexo saem com ativo = false; tarefa se cancela.

-- ── Tabelas ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tarefa_tipos (
  codigo text PRIMARY KEY CHECK (codigo ~ '^[a-z][a-z0-9_]{1,30}$'),
  nome   text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 40),
  ordem  integer NOT NULL DEFAULT 100,
  ativo  boolean NOT NULL DEFAULT true
);
INSERT INTO tarefa_tipos (codigo, nome, ordem) VALUES ('geral', 'Geral', 10), ('campo', 'Ida a campo', 20), ('documento', 'Documento ou parecer', 30),
  ('relatorio', 'Relatório', 40), ('dados', 'Dados e mapa', 50), ('compra', 'Compra ou contrato', 60) ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS tarefas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero        integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  titulo        text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 3 AND 160),
  descricao     text CHECK (length(descricao) <= 4000),
  tipo          text NOT NULL REFERENCES tarefa_tipos(codigo),
  prioridade    text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('normal', 'urgente')),
  situacao      text NOT NULL DEFAULT 'a_fazer' CHECK (situacao IN ('a_fazer', 'andamento', 'revisao', 'bloqueada', 'concluida', 'cancelada')),
  prazo         date,
  setor_id      uuid REFERENCES unidades_organizacionais(id),   -- o setor de quem faz (1º responsável), ou o de quem criou
  uc_id         uuid REFERENCES unidades_conservacao(id),
  assunto_tipo  text CHECK (assunto_tipo IN ('imac', 'ocorrencia', 'pesquisa', 'projeto')),
  assunto_id    uuid,
  restrita      boolean NOT NULL DEFAULT false,
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  entregue_em   timestamptz,   -- último envio para revisão
  encerrado_em  timestamptz,
  atualizado_em timestamptz NOT NULL DEFAULT now(),   -- último movimento, comentário incluído
  versao        integer NOT NULL DEFAULT 1,           -- sobe quando os dados ou a situação mudam; comentário não conta
  CHECK ((assunto_tipo IS NULL) = (assunto_id IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_tarefas_situacao ON tarefas (situacao);
CREATE INDEX IF NOT EXISTS idx_tarefas_criado_por ON tarefas (criado_por);
CREATE INDEX IF NOT EXISTS idx_tarefas_setor ON tarefas (setor_id);

CREATE TABLE IF NOT EXISTS tarefa_pessoas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id    uuid NOT NULL REFERENCES tarefas(id),
  usuario_id   uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  papel        text NOT NULL CHECK (papel IN ('responsavel', 'observador')),
  ativo        boolean NOT NULL DEFAULT true,
  ordem        integer NOT NULL DEFAULT 1,
  incluido_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  incluido_em  timestamptz NOT NULL DEFAULT now(),
  removido_em  timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tarefa_pessoa_ativa ON tarefa_pessoas (tarefa_id, usuario_id) WHERE ativo;
CREATE INDEX IF NOT EXISTS idx_tarefa_pessoas_usuario ON tarefa_pessoas (usuario_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS tarefa_itens (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id      uuid NOT NULL REFERENCES tarefas(id),
  texto          text NOT NULL CHECK (length(btrim(texto)) BETWEEN 3 AND 200),
  responsavel_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  prazo          date,
  feito_em       timestamptz,
  feito_por      uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_tarefa_itens_tarefa ON tarefa_itens (tarefa_id) WHERE ativo;
CREATE INDEX IF NOT EXISTS idx_tarefa_itens_resp ON tarefa_itens (responsavel_id) WHERE ativo AND feito_em IS NULL;

CREATE TABLE IF NOT EXISTS tarefa_comentarios (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id uuid NOT NULL REFERENCES tarefas(id),
  autor_id  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  tipo      text NOT NULL DEFAULT 'comentario' CHECK (tipo IN ('comentario', 'entrega', 'aprovacao', 'devolucao', 'bloqueio', 'retomada', 'conclusao', 'reabertura', 'cancelamento', 'prazo')),
  texto     text NOT NULL CHECK (length(texto) BETWEEN 1 AND 4000),
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_tarefa_comentarios_tarefa ON tarefa_comentarios (tarefa_id, criado_em);

CREATE TABLE IF NOT EXISTS tarefa_anexos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id     uuid NOT NULL REFERENCES tarefas(id),
  comentario_id uuid REFERENCES tarefa_comentarios(id),   -- vazio = anexado à tarefa
  caminho       text NOT NULL UNIQUE,                     -- <tarefa>/<arquivo> no bucket tarefas-anexos
  nome          text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  enviado_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT clock_timestamp(),
  ativo         boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_tarefa_anexos_tarefa ON tarefa_anexos (tarefa_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS tarefa_eventos (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id uuid NOT NULL REFERENCES tarefas(id),
  autor_id  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto     text NOT NULL,          -- a frase que a pessoa lê: "mudou o prazo de 10/01/2027 para 20/01/2027"
  motivo    text,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMENT ON TABLE tarefa_eventos IS 'Histórico da tarefa. Só inclusão: nenhuma função altera nem apaga.';
CREATE INDEX IF NOT EXISTS idx_tarefa_eventos_tarefa ON tarefa_eventos (tarefa_id, criado_em);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['tarefa_tipos', 'tarefas', 'tarefa_pessoas', 'tarefa_itens', 'tarefa_comentarios', 'tarefa_anexos', 'tarefa_eventos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ── Módulo e permissões ─────────────────────────────────────
-- Começa FECHADO: só o Super Admin e quem ele credenciar (Estrutura Organizacional › Credenciamentos). Abre para a equipe quando o e-mail
-- das tarefas estiver ligado (etapa 4). O sem_acesso é explícito porque o grupo Principal já dá "visualizar" a quase todos os perfis.
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('tarefas', 'Tarefas', 'Principal', 'tarefas', '../pages/tarefas.html', 45, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p = 'super_admin' THEN 'editar' ELSE 'sem_acesso' END)::nivel_acesso
  FROM modulos m, unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'tarefas'
ON CONFLICT (perfil, modulo_id) DO NOTHING;

-- ── Peças internas (sem EXECUTE para ninguém) ───────────────
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date $$;

-- Segunda a sexta, menos os feriados nacionais.
CREATE OR REPLACE FUNCTION _tarefa_dia_util(p_dia date) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE y int := extract(year FROM p_dia); a int := y % 19; b int := y / 100; c int := y % 100; d int; e int; f int; g int; h int; i int; k int; l int; m int;
BEGIN
  IF extract(isodow FROM p_dia) > 5 OR to_char(p_dia, 'MM-DD') IN ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25') THEN RETURN false; END IF;
  -- Páscoa; a Sexta-feira Santa é dois dias antes
  d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4;
  l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  RETURN p_dia <> make_date(y, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1) - 2;
END $$;

-- Dias úteis inteiros desde o envio para revisão.
CREATE OR REPLACE FUNCTION _tarefa_espera(t tarefas) RETURNS integer LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN t.situacao = 'revisao' THEN (SELECT count(*)::int FROM generate_series((t.entregue_em AT TIME ZONE 'America/Rio_Branco')::date + 1, _tarefa_hoje(), interval '1 day') g WHERE _tarefa_dia_util(g::date)) END
$$;

-- Conta que pode estar numa tarefa: ativa e com acesso ao painel.
CREATE OR REPLACE FUNCTION _tarefa_conta(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.ativo AND nivel_efetivo(u.id, 'tarefas') IN ('visualizar', 'editar') FROM usuarios u WHERE u.id = p), false)
$$;

-- O departamento, a diretoria ou a secretaria a que uma unidade pertence.
CREATE OR REPLACE FUNCTION _tarefa_setor(p_unidade uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (
    SELECT id, pai_id, tipo::text AS tipo, 0 AS n FROM unidades_organizacionais WHERE id = p_unidade
    UNION ALL SELECT u.id, u.pai_id, u.tipo::text, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.id = s.pai_id WHERE s.n < 20)
  SELECT id FROM s WHERE tipo IN ('secretaria', 'diretoria', 'departamento') ORDER BY n LIMIT 1
$$;
CREATE OR REPLACE FUNCTION _tarefa_setores(p uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(s ORDER BY pri DESC, s), '{}') FROM (
    SELECT s, max(pri::int) AS pri FROM (SELECT _tarefa_setor(x.unidade_org_id) AS s, x.principal AS pri FROM usuario_unidades(p) x) y WHERE s IS NOT NULL GROUP BY s) z
$$;

-- Setores que a pessoa chefia hoje: titular do cargo ou substituto com portaria valendo.
CREATE OR REPLACE FUNCTION _tarefa_chefias(p uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT u.id), '{}') FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id AND u.tipo::text IN ('secretaria', 'diretoria', 'departamento')
   WHERE c.ativo AND (
     EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND o.usuario_id = p AND o.data_inicio <= _tarefa_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _tarefa_hoje()))
     OR EXISTS (SELECT 1 FROM delegacoes_temporarias d WHERE d.cargo_id = c.id AND d.delegado_id = p AND d.ativa AND d.data_inicio <= _tarefa_hoje() AND (d.data_fim IS NULL OR d.data_fim >= _tarefa_hoje())))
$$;
-- Tudo o que está sob a chefia da pessoa: os setores dela e os que ficam abaixo.
CREATE OR REPLACE FUNCTION _tarefa_alcance(p uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (
    SELECT x AS id, 0 AS n FROM unnest(_tarefa_chefias(p)) x
    UNION SELECT u.id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.n < 20)
  SELECT coalesce(array_agg(DISTINCT id), '{}') FROM s
$$;

CREATE OR REPLACE FUNCTION _tarefa_passa(p_de uuid, p_para uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_de = p_para OR cardinality(_tarefa_chefias(p_de)) > 0 OR _tarefa_setores(p_de) && _tarefa_setores(p_para)
$$;

CREATE OR REPLACE FUNCTION _tarefa_responsaveis(p_tarefa uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(usuario_id ORDER BY ordem, incluido_em, id), '{}') FROM tarefa_pessoas WHERE tarefa_id = p_tarefa AND ativo AND papel = 'responsavel'
$$;

-- Quem aprova: quem criou. O Super Admin, só se quem criou saiu ou deixou a entrega 10 dias úteis sem resposta.
CREATE OR REPLACE FUNCTION _tarefa_aprova(t tarefas, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(t.criado_por = p, false) OR (EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin')
    AND t.situacao <> 'cancelada' AND (NOT EXISTS (SELECT 1 FROM usuarios WHERE id = t.criado_por AND ativo) OR coalesce(_tarefa_espera(t) >= 10, false)))
$$;

-- O que a pessoa é nesta tarefa. Nulo = não vê. É a única conta disso no sistema.
-- p_alcance: a lista já calcula uma vez o que está sob a chefia da pessoa; quem confere uma tarefa só não precisa mandar.
-- O setor da tarefa é o do 1º responsável; com mais de um, o chefe de cada um também vê.
CREATE OR REPLACE FUNCTION _tarefa_papel(t tarefas, p uuid, p_alcance uuid[] DEFAULT NULL) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN t.criado_por = p THEN 'criador'
    WHEN p = ANY (_tarefa_responsaveis(t.id)) THEN 'responsavel'
    WHEN NOT t.restrita AND (SELECT cardinality(a) > 0 AND (t.setor_id = ANY (a) OR EXISTS (SELECT 1 FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.papel = 'responsavel' AND x.ordem > 1 AND _tarefa_setores(x.usuario_id) && a))
                               FROM (SELECT coalesce(p_alcance, _tarefa_alcance(p)) AS a) z) THEN 'chefia'
    WHEN EXISTS (SELECT 1 FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo AND i.responsavel_id = p) THEN 'item'
    WHEN EXISTS (SELECT 1 FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.usuario_id = p) THEN 'observador'
    WHEN _tarefa_aprova(t, p) THEN 'admin' END
$$;

-- De quem é a vez, para a pessoa: sua | conferir | outro | acompanha | encerrada
CREATE OR REPLACE FUNCTION _tarefa_vez(t tarefas, p uuid, p_papel text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN t.situacao IN ('concluida', 'cancelada') THEN 'encerrada'
    WHEN t.situacao = 'revisao' AND _tarefa_aprova(t, p) THEN 'conferir'
    WHEN t.situacao = 'bloqueada' AND _tarefa_aprova(t, p) THEN 'sua'
    WHEN t.situacao IN ('a_fazer', 'andamento') AND p = ANY (_tarefa_responsaveis(t.id)) THEN 'sua'
    WHEN t.situacao IN ('a_fazer', 'andamento', 'bloqueada') AND EXISTS (SELECT 1 FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo AND i.feito_em IS NULL AND i.responsavel_id = p) THEN 'sua'
    WHEN p_papel IN ('criador', 'responsavel', 'item') THEN 'outro'
    ELSE 'acompanha' END
$$;

-- Quem está chamando. Sem conta ativa com o módulo, para aqui.
CREATE OR REPLACE FUNCTION _tarefa_eu(p_nivel text DEFAULT 'ver') RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT _tarefa_conta(auth.uid()) OR (p_nivel = 'editar' AND NOT coalesce(pode_editar('tarefas'), false)) THEN
    RAISE EXCEPTION 'tarefa: Seu acesso não inclui o Painel de Tarefas.' USING ERRCODE = '42501';
  END IF;
  RETURN auth.uid();
END $$;

-- Lê a tarefa (com trava, para gravar) e confere se a pessoa a vê. p_aberta: recusa a encerrada.
CREATE OR REPLACE FUNCTION _tarefa_exigir(p_tarefa uuid, p_aberta boolean DEFAULT false) RETURNS tarefas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas; v uuid := _tarefa_eu();
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa FOR UPDATE;
  IF NOT FOUND OR _tarefa_papel(t, v) IS NULL THEN RAISE EXCEPTION 'tarefa: Tarefa não encontrada ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF p_aberta AND t.situacao IN ('concluida', 'cancelada') THEN RAISE EXCEPTION 'tarefa: Esta tarefa já foi encerrada.'; END IF;
  RETURN t;
END $$;

CREATE OR REPLACE FUNCTION _tarefa_edita(t tarefas, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(_tarefa_papel(t, p) IN ('criador', 'responsavel', 'chefia', 'admin'), false)
$$;
CREATE OR REPLACE FUNCTION _tarefa_gere(t tarefas, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(_tarefa_papel(t, p) IN ('criador', 'admin') OR (NOT t.restrita AND coalesce(t.setor_id = ANY (_tarefa_alcance(p)), false)), false)
$$;

CREATE OR REPLACE FUNCTION _tarefa_evento(p_tarefa uuid, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO tarefa_eventos (tarefa_id, autor_id, texto, motivo) VALUES (p_tarefa, auth.uid(), p_texto, nullif(btrim(p_motivo), ''));
  UPDATE tarefas SET atualizado_em = clock_timestamp() WHERE id = p_tarefa
$$;

-- Sino. Nunca avisa quem fez a ação, conta desativada ou quem não abre o painel.
CREATE OR REPLACE FUNCTION _tarefa_avisar(p_quem uuid[], p_subtipo text, p_titulo text, p_texto text, p_tarefa uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), x, auth.uid(), jsonb_build_object('modulo', 'tarefas', 'subtipo', p_subtipo, 'tarefa_id', p_tarefa)
    FROM (SELECT DISTINCT q AS x FROM unnest(p_quem) q WHERE q IS NOT NULL AND q IS DISTINCT FROM auth.uid()) y WHERE _tarefa_conta(x)
$$;

CREATE OR REPLACE FUNCTION _tarefa_nome(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce((SELECT nome_completo FROM usuarios WHERE id = p), 'Conta apagada') $$;
CREATE OR REPLACE FUNCTION _tarefa_codigo(t tarefas) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'T-' || lpad(t.numero::text, greatest(4, length(t.numero::text)), '0') $$;

-- Confere as pessoas de uma lista e devolve sem repetição, na ordem. p_antes: quem já estava não é conferido de novo.
CREATE OR REPLACE FUNCTION _tarefa_conferir_pessoas(p_lista jsonb, p_antes uuid[], p_passa boolean) RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid[]; x uuid;
BEGIN
  IF p_lista IS NULL OR jsonb_typeof(p_lista) <> 'array' THEN RETURN '{}'; END IF;
  SELECT coalesce(array_agg(u ORDER BY n), '{}') INTO v FROM (SELECT e::uuid AS u, min(o) AS n FROM jsonb_array_elements_text(p_lista) WITH ORDINALITY z(e, o) GROUP BY e::uuid) q;
  IF cardinality(v) > 20 THEN RAISE EXCEPTION 'tarefa: São no máximo 20 pessoas.'; END IF;
  FOREACH x IN ARRAY v LOOP
    CONTINUE WHEN x = ANY (p_antes);
    IF NOT _tarefa_conta(x) THEN RAISE EXCEPTION 'tarefa: % não tem acesso ao Painel de Tarefas.', _tarefa_nome(x); END IF;
    IF p_passa AND NOT _tarefa_passa(auth.uid(), x) THEN RAISE EXCEPTION 'tarefa: % é de outro setor. Só a chefia passa tarefa para outro setor.', _tarefa_nome(x) USING ERRCODE = '42501'; END IF;
  END LOOP;
  RETURN v;
END $$;

-- Deixa as pessoas da tarefa iguais à lista e devolve quem entrou.
CREATE OR REPLACE FUNCTION _tarefa_por_pessoas(p_tarefa uuid, p_papel text, p_lista uuid[]) RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_novas uuid[];
BEGIN
  UPDATE tarefa_pessoas SET ativo = false, removido_em = now() WHERE tarefa_id = p_tarefa AND ativo AND ((papel = p_papel AND NOT usuario_id = ANY (p_lista)) OR (papel <> p_papel AND usuario_id = ANY (p_lista)));
  UPDATE tarefa_pessoas SET ordem = array_position(p_lista, usuario_id) WHERE tarefa_id = p_tarefa AND ativo AND papel = p_papel;
  WITH n AS (INSERT INTO tarefa_pessoas (tarefa_id, usuario_id, papel, ordem, incluido_por)
    SELECT p_tarefa, x, p_papel, o, auth.uid() FROM unnest(p_lista) WITH ORDINALITY z(x, o) WHERE NOT EXISTS (SELECT 1 FROM tarefa_pessoas q WHERE q.tarefa_id = p_tarefa AND q.usuario_id = x AND q.ativo) RETURNING usuario_id)
  SELECT coalesce(array_agg(usuario_id), '{}') INTO v_novas FROM n;
  RETURN v_novas;
END $$;

-- Limpa e confere o que veio da tela. Só as chaves que vieram.
CREATE OR REPLACE FUNCTION _tarefa_limpar(p jsonb, p_antes tarefas) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb := '{}'; t text; d date;
BEGIN
  IF p ? 'titulo' THEN
    t := btrim(regexp_replace(coalesce(p->>'titulo', ''), '\s+', ' ', 'g'));
    IF length(t) NOT BETWEEN 3 AND 160 THEN RAISE EXCEPTION 'tarefa: Diga o que é para fazer, em 3 a 160 letras.'; END IF;
    v := v || jsonb_build_object('titulo', t);
  END IF;
  IF p ? 'descricao' THEN
    t := nullif(btrim(coalesce(p->>'descricao', '')), '');
    IF length(t) > 4000 THEN RAISE EXCEPTION 'tarefa: Os detalhes passam de 4.000 letras.'; END IF;
    v := v || jsonb_build_object('descricao', t);
  END IF;
  IF p ? 'tipo' THEN
    IF NOT EXISTS (SELECT 1 FROM tarefa_tipos WHERE codigo = p->>'tipo' AND (ativo OR codigo = p_antes.tipo)) THEN RAISE EXCEPTION 'tarefa: Escolha o tipo da tarefa.'; END IF;
    v := v || jsonb_build_object('tipo', p->>'tipo');
  END IF;
  IF p ? 'prioridade' THEN
    IF coalesce(p->>'prioridade', '') NOT IN ('normal', 'urgente') THEN RAISE EXCEPTION 'tarefa: Escolha a prioridade.'; END IF;
    v := v || jsonb_build_object('prioridade', p->>'prioridade');
  END IF;
  IF p ? 'prazo' THEN
    d := nullif(p->>'prazo', '')::date;
    IF d IS DISTINCT FROM p_antes.prazo AND d < _tarefa_hoje() THEN RAISE EXCEPTION 'tarefa: O prazo já passou. Escolha de hoje em diante.'; END IF;
    IF d > _tarefa_hoje() + 1100 THEN RAISE EXCEPTION 'tarefa: O prazo está longe demais. Confira o ano.'; END IF;
    v := v || jsonb_build_object('prazo', d);
  END IF;
  IF p ? 'uc_id' THEN
    IF nullif(p->>'uc_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM unidades_conservacao WHERE id = (p->>'uc_id')::uuid) THEN RAISE EXCEPTION 'tarefa: Unidade de conservação não encontrada.'; END IF;
    v := v || jsonb_build_object('uc_id', nullif(p->>'uc_id', ''));
  END IF;
  IF p ? 'assunto_tipo' THEN
    IF nullif(p->>'assunto_tipo', '') IS NULL THEN v := v || '{"assunto_tipo": null, "assunto_id": null}';
    ELSE
      IF nullif(p->>'assunto_id', '') IS NULL OR NOT (CASE p->>'assunto_tipo'
           WHEN 'imac' THEN EXISTS (SELECT 1 FROM imac_demandas WHERE id = (p->>'assunto_id')::uuid)
           WHEN 'ocorrencia' THEN EXISTS (SELECT 1 FROM ocorrencias WHERE id = (p->>'assunto_id')::uuid)
           WHEN 'pesquisa' THEN EXISTS (SELECT 1 FROM pesquisas WHERE id = (p->>'assunto_id')::uuid)
           WHEN 'projeto' THEN EXISTS (SELECT 1 FROM projetos_analise WHERE id = (p->>'assunto_id')::uuid) ELSE false END) THEN
        RAISE EXCEPTION 'tarefa: Escolha o assunto na lista.';
      END IF;
      v := v || jsonb_build_object('assunto_tipo', p->>'assunto_tipo', 'assunto_id', p->>'assunto_id');
    END IF;
  END IF;
  IF p ? 'restrita' THEN v := v || jsonb_build_object('restrita', coalesce((p->>'restrita')::boolean, false)); END IF;
  RETURN v;
END $$;

-- A linha da lista e do quadro
CREATE OR REPLACE FUNCTION _tarefa_linha(t tarefas, p uuid, p_papel text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', t.id, 'codigo', _tarefa_codigo(t), 'titulo', t.titulo, 'situacao', t.situacao, 'prioridade', t.prioridade, 'prazo', t.prazo, 'restrita', t.restrita,
    'tipo', t.tipo, 'tipo_nome', (SELECT nome FROM tarefa_tipos WHERE codigo = t.tipo), 'papel', p_papel, 'vez', _tarefa_vez(t, p, p_papel),
    'setor', (SELECT sigla FROM unidades_organizacionais WHERE id = t.setor_id), 'uc_id', t.uc_id, 'uc', (SELECT nome FROM unidades_conservacao WHERE id = t.uc_id),
    'criador', CASE WHEN t.criado_por IS NOT NULL THEN jsonb_build_object('id', t.criado_por, 'nome', _tarefa_nome(t.criado_por)) END,
    'responsaveis', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r, 'nome', _tarefa_nome(r)) ORDER BY o), '[]') FROM unnest(_tarefa_responsaveis(t.id)) WITH ORDINALITY z(r, o)),
    'itens', (SELECT count(*) FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo), 'feitos', (SELECT count(*) FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo AND i.feito_em IS NOT NULL),
    'comentarios', (SELECT count(*) FROM tarefa_comentarios c WHERE c.tarefa_id = t.id), 'espera', _tarefa_espera(t),
    'criado_em', t.criado_em, 'entregue_em', t.entregue_em, 'encerrado_em', t.encerrado_em, 'atualizado_em', t.atualizado_em)
$$;

-- ── Leitura da tela ─────────────────────────────────────────
-- Tudo o que a pessoa vê: as abertas e as encerradas no último ano.
CREATE OR REPLACE FUNCTION tarefas_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu(); v_alcance uuid[] := _tarefa_alcance(v);
BEGIN
  RETURN (SELECT coalesce(jsonb_agg(_tarefa_linha(x.t, v, x.papel) ORDER BY (x.t).numero DESC), '[]') FROM (
    SELECT t, _tarefa_papel(t, v, v_alcance) AS papel FROM tarefas t WHERE t.encerrado_em IS NULL OR t.encerrado_em > now() - interval '1 year') x WHERE x.papel IS NOT NULL);
END $$;

CREATE OR REPLACE FUNCTION tarefa_detalhe(p_tarefa uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas; v uuid := _tarefa_eu(); v_papel text; v_resp boolean; v_aberta boolean; v_so_eu boolean;
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa;
  v_papel := CASE WHEN FOUND THEN _tarefa_papel(t, v) END;
  IF v_papel IS NULL THEN RETURN NULL; END IF;
  v_resp := v = ANY (_tarefa_responsaveis(t.id)); v_aberta := t.situacao NOT IN ('concluida', 'cancelada');
  v_so_eu := t.criado_por = v AND _tarefa_responsaveis(t.id) = ARRAY[v];
  RETURN _tarefa_linha(t, v, v_papel) || jsonb_build_object(
    'descricao', t.descricao, 'assunto_tipo', t.assunto_tipo, 'assunto_id', t.assunto_id, 'versao', t.versao,
    'pode', jsonb_build_object('editar', v_aberta AND t.situacao <> 'revisao' AND _tarefa_edita(t, v), 'gerir', v_aberta AND _tarefa_gere(t, v), 'aprovar', _tarefa_aprova(t, v),
      'fazer', v_aberta AND v_resp, 'restringir', v_aberta AND v_papel = 'criador', 'so_eu', v_so_eu),
    'observadores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.usuario_id, 'nome', _tarefa_nome(x.usuario_id)) ORDER BY x.ordem), '[]') FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.papel = 'observador'),
    'subtarefas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'texto', i.texto, 'prazo', i.prazo, 'feito_em', i.feito_em, 'feito_por', CASE WHEN i.feito_em IS NOT NULL THEN _tarefa_nome(i.feito_por) END,
        'responsavel', CASE WHEN i.responsavel_id IS NOT NULL THEN jsonb_build_object('id', i.responsavel_id, 'nome', _tarefa_nome(i.responsavel_id)) END,
        'pode', v_aberta AND t.situacao <> 'revisao' AND (coalesce(i.responsavel_id = v, false) OR _tarefa_edita(t, v))) ORDER BY i.criado_em), '[]') FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo),
    'conversa', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'tipo', c.tipo, 'texto', c.texto, 'autor', _tarefa_nome(c.autor_id), 'eu', coalesce(c.autor_id = v, false), 'criado_em', c.criado_em) ORDER BY c.criado_em), '[]') FROM tarefa_comentarios c WHERE c.tarefa_id = t.id),
    'anexos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'comentario_id', a.comentario_id, 'caminho', a.caminho, 'nome', a.nome, 'autor', _tarefa_nome(a.enviado_por), 'criado_em', a.criado_em,
        'pode', v_aberta AND (coalesce(a.enviado_por = v, false) OR _tarefa_gere(t, v))) ORDER BY a.criado_em), '[]') FROM tarefa_anexos a WHERE a.tarefa_id = t.id AND a.ativo),
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('texto', e.texto, 'motivo', e.motivo, 'autor', CASE WHEN e.autor_id IS NULL THEN 'Sistema' ELSE _tarefa_nome(e.autor_id) END, 'criado_em', e.criado_em) ORDER BY e.criado_em DESC), '[]') FROM tarefa_eventos e WHERE e.tarefa_id = t.id));
END $$;

-- Quem pode entrar na tarefa, com o setor e se eu posso passar tarefa para a pessoa.
CREATE OR REPLACE FUNCTION tarefa_apoio() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu();
BEGIN
  RETURN jsonb_build_object('cria', coalesce(pode_editar('tarefas'), false), 'tipos_edita', is_super_admin(), 'chefia', cardinality(_tarefa_chefias(v)) > 0, 'tem_setor', cardinality(_tarefa_setores(v)) > 0,
    'tipos', (SELECT jsonb_agg(jsonb_build_object('codigo', codigo, 'nome', nome, 'ativo', ativo) ORDER BY ordem, nome) FROM tarefa_tipos),
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo, 'setor', (SELECT string_agg(o.sigla, ', ' ORDER BY o.sigla) FROM unidades_organizacionais o WHERE o.id = ANY (_tarefa_setores(u.id))), 'passa', _tarefa_passa(v, u.id)) ORDER BY u.nome_completo), '[]')
                  FROM usuarios u WHERE u.ativo AND _tarefa_conta(u.id)));
END $$;

-- Assuntos para ligar à tarefa. SECURITY INVOKER de propósito: cada um só acha o que as regras de cada módulo já mostram a ele.
CREATE OR REPLACE FUNCTION tarefa_assuntos(p_tipo text, p_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'uc_id', uc_id) ORDER BY quando DESC), '[]') FROM (SELECT * FROM (
      SELECT id, protocolo || ' · ' || titulo AS nome, uc_id, criado_em AS quando FROM imac_demandas WHERE p_tipo = 'imac'
      UNION ALL SELECT id, titulo, uc_id, criado_em FROM ocorrencias WHERE p_tipo = 'ocorrencia'
      UNION ALL SELECT id, coalesce(numero_processo || ' · ', '') || titulo, uc_id, criado_em FROM pesquisas WHERE p_tipo = 'pesquisa'
      UNION ALL SELECT id, titulo, uc_id, criado_em FROM projetos_analise WHERE p_tipo = 'projeto') a
    WHERE p_id IS NULL OR id = p_id ORDER BY quando DESC LIMIT 200) b
$$;

-- ── Criar e mudar ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION tarefa_criar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu('editar'); t tarefas; d jsonb; v_resp uuid[]; v_obs uuid[]; v_item text;
BEGIN
  d := _tarefa_limpar('{"titulo": "", "tipo": "", "prioridade": "normal"}'::jsonb || coalesce(p, '{}'), NULL);
  v_resp := _tarefa_conferir_pessoas(p->'responsaveis', '{}', true);
  IF cardinality(v_resp) = 0 THEN RAISE EXCEPTION 'tarefa: Escolha quem vai fazer.'; END IF;
  v_obs := _tarefa_conferir_pessoas(p->'observadores', '{}', false);
  INSERT INTO tarefas (titulo, descricao, tipo, prioridade, prazo, uc_id, assunto_tipo, assunto_id, restrita, criado_por, setor_id)
  VALUES (d->>'titulo', d->>'descricao', d->>'tipo', d->>'prioridade', (d->>'prazo')::date, (d->>'uc_id')::uuid, d->>'assunto_tipo', (d->>'assunto_id')::uuid, coalesce((d->>'restrita')::boolean, false), v,
          coalesce((_tarefa_setores(v_resp[1]))[1], (_tarefa_setores(v))[1])) RETURNING * INTO t;
  PERFORM _tarefa_por_pessoas(t.id, 'responsavel', v_resp);
  PERFORM _tarefa_por_pessoas(t.id, 'observador', ARRAY(SELECT x FROM unnest(v_obs) x WHERE x <> v AND NOT x = ANY (v_resp)));
  IF jsonb_typeof(p->'subtarefas') = 'array' THEN
    IF jsonb_array_length(p->'subtarefas') > 30 THEN RAISE EXCEPTION 'tarefa: São no máximo 30 subtarefas.'; END IF;
    FOR v_item IN SELECT btrim(x) FROM jsonb_array_elements_text(p->'subtarefas') x WHERE btrim(x) <> '' LOOP
      IF length(v_item) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'tarefa: Cada subtarefa deve ter de 3 a 200 letras.'; END IF;
      INSERT INTO tarefa_itens (tarefa_id, texto) VALUES (t.id, v_item);
    END LOOP;
  END IF;
  PERFORM _tarefa_evento(t.id, 'criou a tarefa');
  PERFORM _tarefa_avisar(v_resp, 'tarefa_nova', 'Nova tarefa para você: ' || t.titulo, _tarefa_nome(v) || ' passou esta tarefa' || coalesce(', com prazo até ' || to_char(t.prazo, 'DD/MM/YYYY'), '') || '.', t.id);
  PERFORM _tarefa_avisar(ARRAY(SELECT x FROM unnest(v_obs) x WHERE NOT x = ANY (v_resp)), 'tarefa_observador', 'Você acompanha a tarefa: ' || t.titulo, _tarefa_nome(v) || ' incluiu você só para acompanhar. Não precisa fazer nada.', t.id);
  RETURN t.id;
END $$;

-- Só grava o que veio e mudou. Prazo muda com motivo. p_versao: recusa se alguém mudou a tarefa enquanto a pessoa editava.
CREATE OR REPLACE FUNCTION tarefa_editar(p_tarefa uuid, p jsonb, p_motivo text, p_versao integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa, true); n tarefas; v uuid := auth.uid(); d jsonb; v_antes uuid[] := _tarefa_responsaveis(p_tarefa); v_obs_antes uuid[]; v_resp uuid[]; v_obs uuid[]; v_novos uuid[]; v_muda text[] := '{}';
        v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
BEGIN
  IF NOT _tarefa_edita(t, v) THEN RAISE EXCEPTION 'tarefa: Quem muda a tarefa é quem criou, quem faz ou a chefia do setor.' USING ERRCODE = '42501'; END IF;
  IF t.situacao = 'revisao' THEN RAISE EXCEPTION 'tarefa: A tarefa está em revisão. Para mudar, quem criou devolve antes.'; END IF;
  IF p_versao IS NOT NULL AND t.versao <> p_versao THEN RAISE EXCEPTION 'tarefa: Alguém mudou esta tarefa enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  d := _tarefa_limpar(coalesce(p, '{}'), t);
  IF (d ? 'restrita') AND (d->>'restrita')::boolean IS DISTINCT FROM t.restrita AND t.criado_por IS DISTINCT FROM v THEN RAISE EXCEPTION 'tarefa: Só quem criou decide se a tarefa é restrita.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO n FROM jsonb_populate_record(t, d);
  IF n.prazo IS DISTINCT FROM t.prazo AND length(coalesce(v_motivo, '')) < 5 THEN RAISE EXCEPTION 'tarefa: Diga por que o prazo mudou.'; END IF;

  IF p ? 'responsaveis' THEN
    v_resp := _tarefa_conferir_pessoas(p->'responsaveis', v_antes, true);
    IF cardinality(v_resp) = 0 THEN RAISE EXCEPTION 'tarefa: A tarefa precisa de alguém para fazer.'; END IF;
  ELSE v_resp := v_antes; END IF;
  SELECT coalesce(array_agg(usuario_id ORDER BY ordem), '{}') INTO v_obs_antes FROM tarefa_pessoas WHERE tarefa_id = t.id AND ativo AND papel = 'observador';
  v_obs := CASE WHEN p ? 'observadores' THEN _tarefa_conferir_pessoas(p->'observadores', v_obs_antes, false) ELSE v_obs_antes END;
  v_obs := ARRAY(SELECT x FROM unnest(v_obs) x WHERE x IS DISTINCT FROM t.criado_por AND NOT x = ANY (v_resp));
  IF v_resp IS DISTINCT FROM v_antes AND NOT (v_resp @> v_antes AND v_antes @> v_resp) THEN v_muda := v_muda || ('quem faz: ' || (SELECT string_agg(_tarefa_nome(x), ', ' ORDER BY o) FROM unnest(v_resp) WITH ORDINALITY z(x, o))); END IF;
  IF NOT (v_obs @> v_obs_antes AND v_obs_antes @> v_obs) THEN v_muda := v_muda || ('quem acompanha: ' || coalesce((SELECT string_agg(_tarefa_nome(x), ', ' ORDER BY o) FROM unnest(v_obs) WITH ORDINALITY z(x, o)), 'ninguém')); END IF;
  IF v_resp[1] IS DISTINCT FROM v_antes[1] THEN n.setor_id := coalesce((_tarefa_setores(v_resp[1]))[1], (_tarefa_setores(t.criado_por))[1]); END IF;
  IF v_resp IS DISTINCT FROM v_antes THEN v_novos := _tarefa_por_pessoas(t.id, 'responsavel', v_resp); END IF;
  IF v_obs IS DISTINCT FROM v_obs_antes THEN PERFORM _tarefa_por_pessoas(t.id, 'observador', v_obs); END IF;

  IF n.titulo <> t.titulo THEN v_muda := v_muda || ('título, que era "' || t.titulo || '"'); END IF;
  IF n.descricao IS DISTINCT FROM t.descricao THEN v_muda := v_muda || 'detalhes'::text; END IF;
  IF n.tipo <> t.tipo THEN v_muda := v_muda || ('tipo: ' || (SELECT nome FROM tarefa_tipos WHERE codigo = n.tipo)); END IF;
  IF n.prioridade <> t.prioridade THEN v_muda := v_muda || ('prioridade: ' || n.prioridade); END IF;
  IF n.uc_id IS DISTINCT FROM t.uc_id THEN v_muda := v_muda || ('unidade: ' || coalesce((SELECT nome FROM unidades_conservacao WHERE id = n.uc_id), 'nenhuma')); END IF;
  IF n.assunto_id IS DISTINCT FROM t.assunto_id THEN v_muda := v_muda || (CASE WHEN n.assunto_id IS NULL THEN 'assunto: nenhum' ELSE 'assunto ligado' END)::text; END IF;
  IF n.restrita <> t.restrita THEN v_muda := v_muda || (CASE WHEN n.restrita THEN 'agora só quem está nela vê' ELSE 'a chefia do setor voltou a ver' END)::text; END IF;
  UPDATE tarefas SET titulo = n.titulo, descricao = n.descricao, tipo = n.tipo, prioridade = n.prioridade, prazo = n.prazo, uc_id = n.uc_id, assunto_tipo = n.assunto_tipo, assunto_id = n.assunto_id, restrita = n.restrita, setor_id = n.setor_id, versao = t.versao + 1 WHERE id = t.id;
  IF n.prazo IS DISTINCT FROM t.prazo THEN
    PERFORM _tarefa_evento(t.id, 'mudou o prazo de ' || coalesce(to_char(t.prazo, 'DD/MM/YYYY'), 'sem prazo') || ' para ' || coalesce(to_char(n.prazo, 'DD/MM/YYYY'), 'sem prazo'), v_motivo);
    PERFORM _tarefa_avisar(t.criado_por || v_resp, 'tarefa_prazo', 'Prazo mudou: ' || n.titulo, coalesce('Agora é ' || to_char(n.prazo, 'DD/MM/YYYY'), 'Ficou sem prazo') || '. ' || v_motivo, t.id);
  END IF;
  IF cardinality(v_muda) > 0 THEN PERFORM _tarefa_evento(t.id, 'mudou ' || array_to_string(v_muda, '; '), CASE WHEN n.prazo IS NOT DISTINCT FROM t.prazo THEN v_motivo END); END IF;
  PERFORM _tarefa_avisar(v_novos, 'tarefa_nova', 'Nova tarefa para você: ' || n.titulo, _tarefa_nome(v) || ' passou esta tarefa' || coalesce(', com prazo até ' || to_char(n.prazo, 'DD/MM/YYYY'), '') || '.', t.id);
END $$;

-- comecar | bloquear | retomar | entregar | aprovar | devolver | concluir | reabrir | cancelar. Devolve o comentário criado, para ligar os anexos.
CREATE OR REPLACE FUNCTION tarefa_situacao(p_tarefa uuid, p_acao text, p_texto text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa); v uuid := auth.uid(); v_resp uuid[] := _tarefa_responsaveis(p_tarefa); v_texto text := nullif(btrim(coalesce(p_texto, '')), ''); v_faz boolean := v = ANY (v_resp); v_aprova boolean := _tarefa_aprova(t, v);
        v_pend int; v_para text; v_tipo text; v_frase text; v_pede text; v_id uuid; v_nome text := _tarefa_nome(v); v_aberta boolean := t.situacao NOT IN ('concluida', 'cancelada');
BEGIN
  SELECT count(*) INTO v_pend FROM tarefa_itens WHERE tarefa_id = t.id AND ativo AND feito_em IS NULL;
  IF p_acao = 'comecar' AND t.situacao = 'a_fazer' THEN
    IF NOT v_faz THEN RAISE EXCEPTION 'tarefa: Quem começa é quem vai fazer.' USING ERRCODE = '42501'; END IF;
    v_para := 'andamento'; v_frase := 'começou a tarefa';
  ELSIF p_acao = 'bloquear' AND t.situacao IN ('a_fazer', 'andamento') THEN
    IF NOT v_faz THEN RAISE EXCEPTION 'tarefa: Só quem faz a tarefa diz que ela parou.' USING ERRCODE = '42501'; END IF;
    v_para := 'bloqueada'; v_tipo := 'bloqueio'; v_frase := 'avisou que a tarefa parou'; v_pede := 'Diga o que está faltando.';
  ELSIF p_acao = 'retomar' AND t.situacao = 'bloqueada' THEN
    IF NOT (v_faz OR _tarefa_edita(t, v)) THEN RAISE EXCEPTION 'tarefa: Você não pode retomar esta tarefa.' USING ERRCODE = '42501'; END IF;
    v_para := 'andamento'; v_tipo := 'retomada'; v_frase := 'retomou a tarefa';
  ELSIF p_acao = 'entregar' AND t.situacao IN ('a_fazer', 'andamento', 'bloqueada') THEN
    IF NOT v_faz THEN RAISE EXCEPTION 'tarefa: Quem entrega é quem fez.' USING ERRCODE = '42501'; END IF;
    v_para := 'revisao'; v_tipo := 'entrega'; v_frase := 'enviou para revisão'; v_pede := 'Conte o que foi feito.';
  ELSIF p_acao = 'aprovar' AND t.situacao = 'revisao' THEN
    IF NOT v_aprova THEN RAISE EXCEPTION 'tarefa: Quem aprova é quem criou a tarefa.' USING ERRCODE = '42501'; END IF;
    v_para := 'concluida'; v_tipo := 'aprovacao'; v_frase := 'aprovou a entrega';
  ELSIF p_acao = 'devolver' AND t.situacao = 'revisao' THEN
    IF NOT v_aprova THEN RAISE EXCEPTION 'tarefa: Quem devolve é quem criou a tarefa.' USING ERRCODE = '42501'; END IF;
    v_para := 'andamento'; v_tipo := 'devolucao'; v_frase := 'devolveu para ajuste'; v_pede := 'Diga o que falta ajustar.';
  ELSIF p_acao = 'concluir' AND t.situacao IN ('a_fazer', 'andamento', 'bloqueada') THEN
    IF NOT v_aprova THEN RAISE EXCEPTION 'tarefa: Só quem criou conclui direto. Envie para revisão.' USING ERRCODE = '42501'; END IF;
    v_para := 'concluida'; v_tipo := 'conclusao'; v_frase := 'concluiu a tarefa'; v_pede := 'Conte o que foi feito.';
  ELSIF p_acao = 'reabrir' AND NOT v_aberta THEN
    IF NOT v_aprova THEN RAISE EXCEPTION 'tarefa: Quem reabre é quem criou a tarefa.' USING ERRCODE = '42501'; END IF;
    v_para := 'andamento'; v_tipo := 'reabertura'; v_frase := 'reabriu a tarefa'; v_pede := 'Diga por que está reabrindo.';
  ELSIF p_acao = 'cancelar' AND v_aberta THEN
    IF NOT _tarefa_gere(t, v) THEN RAISE EXCEPTION 'tarefa: Quem cancela é quem criou ou a chefia do setor.' USING ERRCODE = '42501'; END IF;
    v_para := 'cancelada'; v_tipo := 'cancelamento'; v_frase := 'cancelou a tarefa'; v_pede := 'Diga por que está cancelando.';
  ELSE RAISE EXCEPTION 'tarefa: A situação da tarefa mudou. Abra de novo e tente outra vez.'; END IF;

  IF v_para IN ('revisao', 'concluida') AND v_pend > 0 THEN
    RAISE EXCEPTION 'tarefa: % em aberto. Marque como feita ou tire da lista antes.', CASE WHEN v_pend = 1 THEN 'Há 1 subtarefa' ELSE 'Há ' || v_pend || ' subtarefas' END;
  END IF;
  IF v_pede IS NOT NULL AND length(coalesce(v_texto, '')) < 5 THEN RAISE EXCEPTION 'tarefa: %', v_pede; END IF;
  IF length(v_texto) > 4000 THEN RAISE EXCEPTION 'tarefa: O texto passa de 4.000 letras.'; END IF;

  UPDATE tarefas SET situacao = v_para, versao = versao + 1, entregue_em = CASE WHEN v_para = 'revisao' THEN now() WHEN p_acao IN ('devolver', 'reabrir') THEN NULL ELSE entregue_em END,
    encerrado_em = CASE WHEN v_para IN ('concluida', 'cancelada') THEN now() END WHERE id = t.id;
  IF v_texto IS NOT NULL AND v_tipo IS NOT NULL THEN INSERT INTO tarefa_comentarios (tarefa_id, autor_id, tipo, texto) VALUES (t.id, v, v_tipo, v_texto) RETURNING id INTO v_id; END IF;
  PERFORM _tarefa_evento(t.id, v_frase);

  CASE p_acao
    WHEN 'entregar' THEN PERFORM _tarefa_avisar(ARRAY[t.criado_por], 'tarefa_aprovar', 'Para você aprovar: ' || t.titulo, v_nome || ' entregou. ' || v_texto, t.id);
    WHEN 'bloquear' THEN PERFORM _tarefa_avisar(ARRAY[t.criado_por], 'tarefa_parada', 'Tarefa parada: ' || t.titulo, v_nome || ' precisa de ajuda. ' || v_texto, t.id);
    WHEN 'retomar' THEN PERFORM _tarefa_avisar(t.criado_por || v_resp, 'tarefa_retomada', 'Tarefa retomada: ' || t.titulo, v_nome || ' retomou a tarefa. ' || coalesce(v_texto, ''), t.id);
    WHEN 'devolver' THEN PERFORM _tarefa_avisar(v_resp, 'tarefa_devolvida', 'Devolvida para ajuste: ' || t.titulo, v_nome || ' pediu ajuste. ' || v_texto, t.id);
    WHEN 'reabrir' THEN PERFORM _tarefa_avisar(v_resp, 'tarefa_reaberta', 'Tarefa reaberta: ' || t.titulo, v_nome || ' reabriu a tarefa. ' || v_texto, t.id);
    WHEN 'comecar' THEN NULL;
    ELSE PERFORM _tarefa_avisar(t.criado_por || v_resp || ARRAY(SELECT usuario_id FROM tarefa_pessoas WHERE tarefa_id = t.id AND ativo AND papel = 'observador'),
      CASE WHEN p_acao = 'cancelar' THEN 'tarefa_cancelada' ELSE 'tarefa_concluida' END, CASE WHEN p_acao = 'cancelar' THEN 'Tarefa cancelada: ' ELSE 'Tarefa concluída: ' END || t.titulo, v_nome || ' ' || v_frase || '. ' || coalesce(v_texto, ''), t.id);
  END CASE;
  RETURN v_id;
END $$;

-- ── Conversa, subtarefas e anexos ───────────────────────────
-- Avisa quem age: quem criou e quem faz. Quem só acompanha não recebe comentário.
CREATE OR REPLACE FUNCTION tarefa_comentar(p_tarefa uuid, p_texto text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa); v_id uuid; v_texto text := btrim(coalesce(p_texto, ''));
BEGIN
  IF length(v_texto) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'tarefa: Escreva o comentário, com até 4.000 letras.'; END IF;
  INSERT INTO tarefa_comentarios (tarefa_id, autor_id, texto) VALUES (t.id, auth.uid(), v_texto) RETURNING id INTO v_id;
  UPDATE tarefas SET atualizado_em = clock_timestamp() WHERE id = t.id;
  PERFORM _tarefa_avisar(t.criado_por || _tarefa_responsaveis(t.id) || ARRAY(SELECT responsavel_id FROM tarefa_itens WHERE tarefa_id = t.id AND ativo AND feito_em IS NULL),
    'tarefa_comentario', 'Comentário em: ' || t.titulo, _tarefa_nome(auth.uid()) || ': ' || v_texto, t.id);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tarefa_item_salvar(p_tarefa uuid, p_item uuid, p_texto text, p_responsavel uuid, p_prazo date) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa, true); i tarefa_itens; v uuid := auth.uid(); v_texto text := btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); v_id uuid := p_item;
BEGIN
  IF NOT _tarefa_edita(t, v) THEN RAISE EXCEPTION 'tarefa: Você não pode mudar as subtarefas.' USING ERRCODE = '42501'; END IF;
  IF t.situacao = 'revisao' THEN RAISE EXCEPTION 'tarefa: A tarefa está em revisão. Para mudar, quem criou devolve antes.'; END IF;
  IF length(v_texto) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'tarefa: Escreva a subtarefa em 3 a 200 letras.'; END IF;
  IF p_item IS NOT NULL THEN
    SELECT * INTO i FROM tarefa_itens WHERE id = p_item AND tarefa_id = t.id AND ativo;
    IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Subtarefa não encontrada.'; END IF;
  ELSIF (SELECT count(*) FROM tarefa_itens WHERE tarefa_id = t.id AND ativo) >= 30 THEN RAISE EXCEPTION 'tarefa: São no máximo 30 subtarefas.'; END IF;
  IF p_prazo IS DISTINCT FROM i.prazo AND p_prazo < _tarefa_hoje() THEN RAISE EXCEPTION 'tarefa: O prazo da subtarefa já passou.'; END IF;
  IF p_responsavel IS NOT NULL THEN PERFORM _tarefa_conferir_pessoas(jsonb_build_array(p_responsavel), ARRAY[i.responsavel_id], true); END IF;
  IF p_item IS NULL THEN
    INSERT INTO tarefa_itens (tarefa_id, texto, responsavel_id, prazo) VALUES (t.id, v_texto, p_responsavel, p_prazo) RETURNING id INTO v_id;
    PERFORM _tarefa_evento(t.id, 'incluiu a subtarefa "' || v_texto || '"');
  ELSE
    UPDATE tarefa_itens SET texto = v_texto, responsavel_id = p_responsavel, prazo = p_prazo WHERE id = p_item;
    PERFORM _tarefa_evento(t.id, 'mudou a subtarefa "' || v_texto || '"');
  END IF;
  IF p_responsavel IS DISTINCT FROM i.responsavel_id THEN
    PERFORM _tarefa_avisar(ARRAY[p_responsavel], 'tarefa_subtarefa', 'Uma parte da tarefa é com você: ' || v_texto, 'Na tarefa "' || t.titulo || '"' || coalesce(', até ' || to_char(p_prazo, 'DD/MM/YYYY'), '') || '.', t.id);
  END IF;
  RETURN v_id;
END $$;

-- p_acao: feita | desfazer | tirar
CREATE OR REPLACE FUNCTION tarefa_item_marcar(p_item uuid, p_acao text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i tarefa_itens; t tarefas; v uuid := auth.uid();
BEGIN
  SELECT * INTO i FROM tarefa_itens WHERE id = p_item AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Subtarefa não encontrada.'; END IF;
  t := _tarefa_exigir(i.tarefa_id, true);
  IF t.situacao = 'revisao' THEN RAISE EXCEPTION 'tarefa: A tarefa está em revisão. Para mudar, quem criou devolve antes.'; END IF;
  IF NOT (_tarefa_edita(t, v) OR (p_acao <> 'tirar' AND coalesce(i.responsavel_id = v, false))) THEN RAISE EXCEPTION 'tarefa: Esta subtarefa é de outra pessoa.' USING ERRCODE = '42501'; END IF;
  IF p_acao = 'feita' THEN
    IF i.feito_em IS NOT NULL THEN RETURN; END IF;
    UPDATE tarefa_itens SET feito_em = now(), feito_por = v WHERE id = i.id;
    PERFORM _tarefa_evento(t.id, 'fez a subtarefa "' || i.texto || '"');
    -- só quem depende dela: quem faz a tarefa
    PERFORM _tarefa_avisar(_tarefa_responsaveis(t.id), 'tarefa_subtarefa', 'Subtarefa feita: ' || i.texto, _tarefa_nome(v) || ' terminou esta parte de "' || t.titulo || '".', t.id);
  ELSIF p_acao = 'desfazer' THEN
    UPDATE tarefa_itens SET feito_em = NULL, feito_por = NULL WHERE id = i.id;
    PERFORM _tarefa_evento(t.id, 'desmarcou a subtarefa "' || i.texto || '"');
  ELSIF p_acao = 'tirar' THEN
    UPDATE tarefa_itens SET ativo = false WHERE id = i.id;
    PERFORM _tarefa_evento(t.id, 'tirou a subtarefa "' || i.texto || '"');
  ELSE RAISE EXCEPTION 'tarefa: Ação desconhecida.'; END IF;
END $$;

-- O arquivo já subiu para o bucket; aqui ele entra na tarefa.
CREATE OR REPLACE FUNCTION tarefa_anexar(p_tarefa uuid, p_caminho text, p_nome text, p_comentario uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa); v_id uuid; v_nome text := left(btrim(coalesce(p_nome, '')), 200);
BEGIN
  IF p_comentario IS NULL AND t.situacao IN ('concluida', 'cancelada') THEN RAISE EXCEPTION 'tarefa: Esta tarefa já foi encerrada. Anexe num comentário.'; END IF;
  IF p_comentario IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tarefa_comentarios WHERE id = p_comentario AND tarefa_id = t.id AND autor_id = auth.uid()) THEN RAISE EXCEPTION 'tarefa: Comentário não encontrado.'; END IF;
  IF p_caminho IS NULL OR p_caminho !~ ('^' || t.id::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,5}$') OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'tarefas-anexos' AND name = p_caminho) THEN
    RAISE EXCEPTION 'tarefa: O arquivo não chegou. Envie de novo.';
  END IF;
  IF (SELECT count(*) FROM tarefa_anexos WHERE tarefa_id = t.id AND ativo) >= 60 THEN RAISE EXCEPTION 'tarefa: São no máximo 60 arquivos por tarefa.'; END IF;
  INSERT INTO tarefa_anexos (tarefa_id, comentario_id, caminho, nome, enviado_por) VALUES (t.id, p_comentario, p_caminho, coalesce(nullif(v_nome, ''), 'arquivo'), auth.uid()) RETURNING id INTO v_id;
  PERFORM _tarefa_evento(t.id, 'anexou "' || coalesce(nullif(v_nome, ''), 'arquivo') || '"');
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tarefa_anexo_tirar(p_anexo uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a tarefa_anexos; t tarefas;
BEGIN
  SELECT * INTO a FROM tarefa_anexos WHERE id = p_anexo AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Arquivo não encontrado.'; END IF;
  t := _tarefa_exigir(a.tarefa_id, true);
  IF NOT (coalesce(a.enviado_por = auth.uid(), false) OR _tarefa_gere(t, auth.uid())) THEN RAISE EXCEPTION 'tarefa: Quem tira o arquivo é quem enviou ou quem criou a tarefa.' USING ERRCODE = '42501'; END IF;
  UPDATE tarefa_anexos SET ativo = false WHERE id = a.id;
  PERFORM _tarefa_evento(t.id, 'tirou o arquivo "' || a.nome || '"');
END $$;

-- ── Tipos (só o Super Admin) ────────────────────────────────
CREATE OR REPLACE FUNCTION tarefa_tipo_salvar(p_codigo text, p_nome text, p_ativo boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_nome text := btrim(coalesce(p_nome, '')); v_cod text;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'tarefa: Só o Super Admin muda os tipos.' USING ERRCODE = '42501'; END IF;
  IF length(v_nome) NOT BETWEEN 3 AND 40 THEN RAISE EXCEPTION 'tarefa: O nome do tipo deve ter de 3 a 40 letras.'; END IF;
  IF EXISTS (SELECT 1 FROM tarefa_tipos WHERE lower(nome) = lower(v_nome) AND codigo IS DISTINCT FROM p_codigo) THEN RAISE EXCEPTION 'tarefa: Já existe um tipo com esse nome.'; END IF;
  IF p_codigo IS NULL THEN
    v_cod := 'tipo_' || (SELECT count(*) + 1 FROM tarefa_tipos);
    INSERT INTO tarefa_tipos (codigo, nome, ordem) VALUES (v_cod, v_nome, (SELECT max(ordem) + 10 FROM tarefa_tipos));
  ELSE
    IF NOT coalesce(p_ativo, true) AND NOT EXISTS (SELECT 1 FROM tarefa_tipos WHERE ativo AND codigo <> p_codigo) THEN RAISE EXCEPTION 'tarefa: Pelo menos um tipo precisa continuar em uso.'; END IF;
    UPDATE tarefa_tipos SET nome = v_nome, ativo = coalesce(p_ativo, true) WHERE codigo = p_codigo;
    IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Tipo não encontrado.'; END IF;
  END IF;
END $$;

-- ── Arquivos: bucket privado, na pasta da tarefa ────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('tarefas-anexos', 'tarefas-anexos', false, 15728640, ARRAY[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'text/csv', 'application/zip', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet', 'application/vnd.google-earth.kml+xml', 'application/vnd.google-earth.kmz']) ON CONFLICT (id) DO NOTHING;

-- Lê quem vê a tarefa, menos o arquivo que foi tirado dela. Envia quem vê. Ninguém troca nem apaga.
CREATE OR REPLACE FUNCTION tarefa_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas;
BEGIN
  IF auth.uid() IS NULL OR p_caminho !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{1,5}$' OR NOT _tarefa_conta(auth.uid()) THEN RETURN false; END IF;
  SELECT * INTO t FROM tarefas WHERE id = split_part(p_caminho, '/', 1)::uuid;
  IF NOT FOUND OR _tarefa_papel(t, auth.uid()) IS NULL THEN RETURN false; END IF;
  RETURN p_acao = 'enviar' OR NOT EXISTS (SELECT 1 FROM tarefa_anexos WHERE caminho = p_caminho AND NOT ativo);
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'tarefas_anexos_ler') THEN
    CREATE POLICY tarefas_anexos_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'tarefas-anexos' AND tarefa_arquivo_pode(name, 'ler'));
    CREATE POLICY tarefas_anexos_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'tarefas-anexos' AND tarefa_arquivo_pode(name, 'enviar'));
  END IF;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
-- O projeto dá EXECUTE ao visitante em toda função nova: aqui tudo é fechado e só as da tela reabrem, para quem entrou.
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_tarefa\_%' OR proname LIKE 'tarefa\_%' OR proname = 'tarefas_lista') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'tarefa\_%' OR proname = 'tarefas_lista') LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── Sino: o aviso leva à tarefa ─────────────────────────────
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%tarefa_id%' THEN RETURN; END IF;
  IF d NOT LIKE '%''pulso_id'', m.meta->>''pulso_id'')%' THEN RAISE EXCEPTION '448: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''pulso_id'', m.meta->>''pulso_id'')', '''pulso_id'', m.meta->>''pulso_id'', ''tarefa_id'', m.meta->>''tarefa_id'')');
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-028', 'Painel de Tarefas', 'nucleo', ARRAY['tarefas', 'tarefa_pessoas', 'tarefa_itens', 'tarefa_comentarios', 'tarefa_anexos', 'tarefa_eventos'],
  'Distribuir e acompanhar o trabalho das equipes da Secretaria.', 'politica_publica',
  'Art. 7º, III, com o art. 23: organização do trabalho pela administração pública.',
  ARRAY['servidores e colaboradores da Secretaria', 'pessoas citadas em textos e arquivos'],
  ARRAY['nome e setor de quem cria, faz e acompanha', 'textos, comentários e arquivos', 'histórico de quem fez o quê e quando'],
  'coleta_direta', 'Escrito pelas próprias pessoas no painel.', false, false, false,
  'Uso interno: quem está na tarefa e a chefia do setor. A tarefa restrita, só quem está nela. Operadores: Supabase e Vercel.', true,
  'Enquanto o registro do trabalho for útil à gestão.',
  'Migration 448. Nenhuma leitura direta das tabelas; arquivos em bucket privado, lidos só por quem vê a tarefa.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-028');
