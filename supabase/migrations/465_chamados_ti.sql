-- 465 — Chamados de TI: equipamentos e chamados (29/12/2026). Proposta aprovada pelo dono; regras e decisões em docs/chamados/plano.md.
--
-- QUEM FAZ O QUÊ:
--   · Abre chamado: qualquer conta da mesa. A TI pode abrir em nome de outra pessoa.
--   · Vê: quem pediu, a chefia do setor e a TI. A anotação interna, só a TI.
--   · TI = quem está na unidade dona do módulo (DITEC, em modulo_unidades) ou abaixo dela, quem o Super Admin credenciar com "editar" e o Super Admin.
--   · Equipamento novo passa pela chefia do setor antes de chegar à TI. Conserto não.
--   · A TI escreve o que foi feito; quem pediu confirma e dá nota. Sem resposta em 5 dias úteis, encerra sozinho.
-- PRAZO: conta só no expediente da TI, sem feriado, e para enquanto o chamado depende de quem pediu, de peça ou da assistência.
-- EQUIPAMENTO: esta é a ficha técnica da TI. Responsável, valor e nota são do Patrimônio (463): o bem que está lá é lido na hora, nunca copiado.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante não executa nenhuma. Nada se apaga.

-- ── Tabelas de apoio ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chamado_categorias (
  codigo         text PRIMARY KEY CHECK (codigo ~ '^[a-z][a-z0-9_]{1,30}$'),
  nome           text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 40),
  dica           text,
  pede_aprovacao boolean NOT NULL DEFAULT false,
  ordem          integer NOT NULL DEFAULT 100,
  ativo          boolean NOT NULL DEFAULT true
);
INSERT INTO chamado_categorias (codigo, nome, dica, pede_aprovacao, ordem) VALUES
  ('computador', 'Computador', 'Não liga, está lento, tela, teclado ou mouse', false, 10),
  ('impressora', 'Impressora', 'Não imprime, papel preso, sem tinta', false, 20),
  ('rede', 'Internet e rede', 'Sem internet, Wi-Fi, pasta da rede', false, 30),
  ('acesso', 'Senha ou acesso', 'Esqueci a senha, conta bloqueada, conta nova', false, 40),
  ('programa', 'Programa', 'Instalar, atualizar ou programa com erro', false, 50),
  ('novo', 'Equipamento novo', 'Pedir ou trocar equipamento. Passa pela chefia do setor', true, 60),
  ('outro', 'Outro assunto', 'O que não está na lista', false, 90) ON CONFLICT (codigo) DO NOTHING;

-- Prazo = minutos + dias de expediente
CREATE TABLE IF NOT EXISTS chamado_prioridades (
  codigo        text PRIMARY KEY CHECK (codigo IN ('critica', 'alta', 'normal', 'baixa')),
  resposta_min  integer NOT NULL DEFAULT 0 CHECK (resposta_min >= 0),
  resposta_dias integer NOT NULL DEFAULT 0 CHECK (resposta_dias >= 0),
  solucao_min   integer NOT NULL DEFAULT 0 CHECK (solucao_min >= 0),
  solucao_dias  integer NOT NULL DEFAULT 0 CHECK (solucao_dias >= 0)
);
INSERT INTO chamado_prioridades VALUES ('critica', 60, 0, 240, 0), ('alta', 120, 0, 0, 1), ('normal', 240, 0, 0, 3), ('baixa', 0, 1, 0, 7) ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS chamado_expediente (
  id             boolean PRIMARY KEY DEFAULT true CHECK (id),
  manha_ini      time NOT NULL,
  manha_fim      time NOT NULL,
  tarde_ini      time,
  tarde_fim      time,
  conferido      boolean NOT NULL DEFAULT false,
  atualizado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CHECK (manha_ini < manha_fim AND (tarde_ini IS NULL) = (tarde_fim IS NULL) AND (tarde_ini IS NULL OR (manha_fim <= tarde_ini AND tarde_ini < tarde_fim)))
);
INSERT INTO chamado_expediente (manha_ini, manha_fim, tarde_ini, tarde_fim) VALUES ('08:00', '12:00', '14:00', '18:00') ON CONFLICT (id) DO NOTHING;
COMMENT ON TABLE chamado_expediente IS 'Horário em que o prazo dos chamados conta, de segunda a sexta. conferido = false: horário de partida, ainda não confirmado pela TI.';

-- ── Equipamentos ────────────────────────────────────────────
-- Plaqueta ou número de série só com letras e números, sem zeros à esquerda: é por aqui que se acha e se evita repetir
CREATE OR REPLACE FUNCTION _ch_chave(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT nullif(regexp_replace(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), '^0+', ''), '')
$$;

CREATE TABLE IF NOT EXISTS ti_equipamentos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bem_id        uuid UNIQUE REFERENCES pat_bens(id),
  tipo          text NOT NULL DEFAULT 'outro' CHECK (tipo IN ('computador', 'notebook', 'monitor', 'impressora', 'rede', 'energia', 'celular', 'servidor', 'outro')),
  tombamento    text CHECK (length(tombamento) <= 40),
  descricao     text CHECK (length(btrim(descricao)) BETWEEN 3 AND 200),
  marca         text CHECK (length(marca) <= 80),
  modelo        text CHECK (length(modelo) <= 120),
  serie         text CHECK (length(serie) <= 80),
  setor_id      uuid REFERENCES unidades_organizacionais(id) ON DELETE SET NULL,
  pessoa_id     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  pessoa_nome   text CHECK (length(pessoa_nome) <= 120),
  local         text CHECK (length(local) <= 120),
  estado        text NOT NULL DEFAULT 'em_uso' CHECK (estado IN ('em_uso', 'reserva', 'conserto', 'fora')),
  tecnico       jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(tecnico) = 'object'),
  observacao    text CHECK (length(observacao) <= 1000),
  versao        integer NOT NULL DEFAULT 1,
  ativo         boolean NOT NULL DEFAULT true,
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (bem_id IS NOT NULL OR descricao IS NOT NULL)
);
COMMENT ON TABLE ti_equipamentos IS 'Ficha técnica da TI. Com bem_id, o nome, a marca, a série, o tombamento, o setor e o responsável são lidos de pat_bens; as colunas daqui só valem sem ele.';
CREATE UNIQUE INDEX IF NOT EXISTS uq_ti_equip_tombamento ON ti_equipamentos (_ch_chave(tombamento)) WHERE ativo AND tombamento IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ti_equip_serie ON ti_equipamentos (_ch_chave(serie)) WHERE ativo AND serie IS NOT NULL;

CREATE TABLE IF NOT EXISTS ti_equipamento_eventos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipamento_id uuid NOT NULL REFERENCES ti_equipamentos(id),
  autor_id       uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto          text NOT NULL,
  motivo         text,
  criado_em      timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_ti_equip_eventos ON ti_equipamento_eventos (equipamento_id, criado_em);

-- ── Chamados ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chamados (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero         integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  titulo         text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 3 AND 120),
  descricao      text CHECK (length(descricao) <= 4000),
  categoria      text NOT NULL REFERENCES chamado_categorias(codigo),
  impede         smallint NOT NULL CHECK (impede BETWEEN 0 AND 2),
  afeta          smallint NOT NULL CHECK (afeta BETWEEN 0 AND 2),
  prioridade     text NOT NULL REFERENCES chamado_prioridades(codigo),
  solicitante_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  aberto_por     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  setor_id       uuid REFERENCES unidades_organizacionais(id) ON DELETE SET NULL,
  local          text CHECK (length(local) <= 120),
  contato        text CHECK (length(contato) <= 60),
  plaqueta       text CHECK (length(plaqueta) <= 40),
  situacao       text NOT NULL DEFAULT 'recebido' CHECK (situacao IN ('aprovacao', 'recebido', 'analise', 'atendimento', 'resolvido', 'encerrado', 'cancelado')),
  parado         text CHECK (parado IN ('pessoa', 'peca', 'assistencia')),
  parado_em      timestamptz,
  parado_texto   text,
  atendente_id   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  inicio_em      timestamptz,
  respondido_em  timestamptz,
  comecou_em     timestamptz,
  resolvido_em   timestamptz,
  encerrado_em   timestamptz,
  pausado_min    integer NOT NULL DEFAULT 0,
  prazo_resposta timestamptz,
  prazo_solucao  timestamptz,
  nota           smallint CHECK (nota BETWEEN 1 AND 5),
  reaberturas    integer NOT NULL DEFAULT 0,
  avisos         text[] NOT NULL DEFAULT '{}',
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CHECK ((parado IS NULL) = (parado_em IS NULL)),
  CHECK (parado IS NULL OR situacao IN ('analise', 'atendimento'))
);
COMMENT ON COLUMN chamados.plaqueta IS 'Número que a pessoa digitou e que não está cadastrado: a TI cadastra e liga.';
COMMENT ON COLUMN chamados.inicio_em IS 'Quando o prazo começou a contar: na abertura, na aprovação da chefia ou na última reabertura.';
COMMENT ON COLUMN chamados.pausado_min IS 'Minutos de expediente em que o chamado ficou parado desde inicio_em.';
CREATE INDEX IF NOT EXISTS idx_chamados_abertos ON chamados (situacao) WHERE situacao NOT IN ('encerrado', 'cancelado');
CREATE INDEX IF NOT EXISTS idx_chamados_solicitante ON chamados (solicitante_id);

CREATE TABLE IF NOT EXISTS chamado_bens (
  chamado_id     uuid NOT NULL REFERENCES chamados(id),
  equipamento_id uuid NOT NULL REFERENCES ti_equipamentos(id),
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (chamado_id, equipamento_id)
);
CREATE INDEX IF NOT EXISTS idx_chamado_bens_equip ON chamado_bens (equipamento_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS chamado_mensagens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id uuid NOT NULL REFERENCES chamados(id),
  autor_id   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  tipo       text NOT NULL DEFAULT 'mensagem' CHECK (tipo IN ('mensagem', 'pergunta', 'parou', 'solucao', 'confirmacao', 'reabertura', 'cancelamento', 'aprovacao', 'recusa')),
  texto      text NOT NULL CHECK (length(btrim(texto)) BETWEEN 1 AND 4000),
  interna    boolean NOT NULL DEFAULT false,
  criado_em  timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_chamado_mensagens ON chamado_mensagens (chamado_id, criado_em);

CREATE TABLE IF NOT EXISTS chamado_anexos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id  uuid NOT NULL REFERENCES chamados(id),
  mensagem_id uuid REFERENCES chamado_mensagens(id),
  caminho     text NOT NULL UNIQUE,
  nome        text NOT NULL,
  enviado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  ativo       boolean NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_chamado_anexos ON chamado_anexos (chamado_id) WHERE ativo;

CREATE TABLE IF NOT EXISTS chamado_eventos (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id uuid NOT NULL REFERENCES chamados(id),
  autor_id   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto      text NOT NULL,
  motivo     text,
  criado_em  timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMENT ON TABLE chamado_eventos IS 'Histórico do chamado. Só inclusão: nenhuma função altera nem apaga.';
CREATE INDEX IF NOT EXISTS idx_chamado_eventos ON chamado_eventos (chamado_id, criado_em);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['chamado_categorias', 'chamado_prioridades', 'chamado_expediente', 'ti_equipamentos', 'ti_equipamento_eventos', 'chamados', 'chamado_bens', 'chamado_mensagens', 'chamado_anexos', 'chamado_eventos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  CREATE OR REPLACE TRIGGER trg_trilha_ti_equipamentos AFTER INSERT OR UPDATE ON ti_equipamentos FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
  CREATE OR REPLACE TRIGGER trg_trilha_chamado_expediente AFTER INSERT OR UPDATE ON chamado_expediente FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
END $$;

-- ── Módulo e permissões ─────────────────────────────────────
-- "visualizar" = abre e acompanha os próprios. "editar" = atende. Quem é da DITEC atende pela lotação, sem precisar de credenciamento.
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('chamados', 'Chamados de TI', 'Principal', 'chamados', '../pages/chamados.html', 47, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p = 'super_admin' THEN 'editar' WHEN p::text IN ('brigadista', 'biologo', 'pesquisador_externo', 'validador_brigada', 'validador_fauna') THEN 'sem_acesso' ELSE 'visualizar' END)::nivel_acesso
  FROM modulos m, unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'chamados' ON CONFLICT (perfil, modulo_id) DO NOTHING;
DO $$ DECLARE v uuid := (SELECT id FROM unidades_organizacionais u WHERE ativo AND (sigla = 'DITEC' OR to_jsonb(u)->'anteriores' ? 'DITEC') ORDER BY sigla = 'DITEC' DESC LIMIT 1); BEGIN
  IF v IS NULL THEN RAISE EXCEPTION '465: não achei a Divisão de Tecnologia da Informação (DITEC) no organograma'; END IF;
  INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido) SELECT m.id, v, 'editar' FROM modulos m WHERE m.chave = 'chamados' AND NOT EXISTS (SELECT 1 FROM modulo_unidades x WHERE x.modulo_id = m.id);
END $$;

-- ── Expediente e prazo ──────────────────────────────────────
CREATE OR REPLACE FUNCTION _ch_periodos(p_dia date) RETURNS TABLE (ini timestamptz, fim timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (p_dia + t.i) AT TIME ZONE 'America/Rio_Branco', (p_dia + t.f) AT TIME ZONE 'America/Rio_Branco'
    FROM chamado_expediente e CROSS JOIN LATERAL (VALUES (e.manha_ini, e.manha_fim), (e.tarde_ini, e.tarde_fim)) t(i, f) WHERE t.i IS NOT NULL AND _tarefa_dia_util(p_dia) ORDER BY 1
$$;
CREATE OR REPLACE FUNCTION _ch_dia_min() RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (extract(epoch FROM (manha_fim - manha_ini) + coalesce(tarde_fim - tarde_ini, interval '0')) / 60)::int FROM chamado_expediente
$$;
-- O instante em que se completam p_min minutos de expediente depois de p_de
CREATE OR REPLACE FUNCTION _ch_somar(p_de timestamptz, p_min integer) RETURNS timestamptz LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := (p_de AT TIME ZONE 'America/Rio_Branco')::date; falta numeric := p_min * 60; r record; a timestamptz; s numeric;
BEGIN
  FOR n IN 0..800 LOOP
    FOR r IN SELECT * FROM _ch_periodos(d + n) ORDER BY ini LOOP
      a := greatest(r.ini, p_de);
      CONTINUE WHEN a >= r.fim;
      s := extract(epoch FROM r.fim - a);
      IF s >= falta THEN RETURN a + make_interval(secs => falta::double precision); END IF;
      falta := falta - s;
    END LOOP;
  END LOOP;
  RETURN NULL;
END $$;
-- Minutos de expediente entre dois instantes
CREATE OR REPLACE FUNCTION _ch_uteis(p_de timestamptz, p_ate timestamptz) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(extract(epoch FROM least(x.fim, p_ate) - greatest(x.ini, p_de)) / 60), 0)::int
    FROM generate_series((p_de AT TIME ZONE 'America/Rio_Branco')::date, (p_ate AT TIME ZONE 'America/Rio_Branco')::date, interval '1 day') g CROSS JOIN LATERAL _ch_periodos(g::date) x
   WHERE x.fim > p_de AND x.ini < p_ate
$$;
-- Dias úteis inteiros desde um instante
CREATE OR REPLACE FUNCTION _ch_dias(p_de timestamptz) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM generate_series((p_de AT TIME ZONE 'America/Rio_Branco')::date + 1, _tarefa_hoje(), interval '1 day') g WHERE _tarefa_dia_util(g::date)
$$;
-- Refaz os dois prazos a partir do início, da prioridade e do tempo parado. É a única conta de prazo.
CREATE OR REPLACE FUNCTION _ch_prazos(p_chamado uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE chamados c SET prazo_resposta = CASE WHEN c.respondido_em IS NULL OR c.respondido_em < c.inicio_em THEN _ch_somar(c.inicio_em, p.resposta_min + p.resposta_dias * _ch_dia_min()) ELSE c.prazo_resposta END,
      prazo_solucao = _ch_somar(c.inicio_em, p.solucao_min + p.solucao_dias * _ch_dia_min() + c.pausado_min)
    FROM chamado_prioridades p WHERE c.id = p_chamado AND p.codigo = c.prioridade AND c.inicio_em IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION _ch_prioridade(p_impede integer, p_afeta integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_impede + p_afeta >= 4 THEN 'critica' WHEN p_impede + p_afeta >= 2 THEN 'alta' WHEN p_impede + p_afeta = 1 THEN 'normal' ELSE 'baixa' END
$$;
CREATE OR REPLACE FUNCTION _ch_prioridade_nome(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT CASE p WHEN 'critica' THEN 'crítica' ELSE p END $$;

-- ── Quem é quem ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _ch_txt(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT nullif(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), '') $$;
CREATE OR REPLACE FUNCTION _ch_nome(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce((SELECT nome_completo FROM usuarios WHERE id = p), 'Conta apagada') $$;
CREATE OR REPLACE FUNCTION _ch_pessoa(p uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT CASE WHEN p IS NOT NULL THEN jsonb_build_object('id', p, 'nome', _ch_nome(p)) END $$;
CREATE OR REPLACE FUNCTION _ch_codigo(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'TI-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _ch_sigla(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT sigla::text FROM unidades_organizacionais WHERE id = p $$;

-- As unidades da TI: a dona do módulo e o que fica abaixo dela
CREATE OR REPLACE FUNCTION _ch_unidades() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (
    SELECT x.unidade_org_id AS id, 0 AS n FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'chamados'
    UNION SELECT u.id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.n < 20)
  SELECT coalesce(array_agg(DISTINCT id), '{}') FROM s
$$;
CREATE OR REPLACE FUNCTION _ch_ti(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo) AND (nivel_efetivo(p, 'chamados') = 'editar' OR EXISTS (SELECT 1 FROM usuario_unidades(p) x WHERE x.unidade_org_id = ANY (_ch_unidades())))
$$;
CREATE OR REPLACE FUNCTION _ch_super(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin') $$;
-- Chefia da TI: quem ocupa cargo numa unidade dela. Recebe o aviso de prazo vencido e muda o expediente, como o Super Admin.
CREATE OR REPLACE FUNCTION _ch_chefia_ti() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT o.usuario_id), '{}') FROM cargos c JOIN cargo_ocupacoes o ON o.cargo_id = c.id
   WHERE c.ativo AND c.unidade_org_id = ANY (_ch_unidades()) AND o.data_inicio <= _tarefa_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _tarefa_hoje())
$$;
CREATE OR REPLACE FUNCTION _ch_equipe() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(array_agg(id), '{}') FROM usuarios WHERE ativo AND _ch_ti(id) $$;
-- Quem recebe o aviso de chamado que chegou: a TI. Sem ninguém lá, o Super Admin, para o pedido não se perder.
CREATE OR REPLACE FUNCTION _ch_plantao() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH e AS (SELECT x, _ch_super(x) AS s FROM unnest(_ch_equipe()) x) SELECT coalesce((SELECT array_agg(x) FROM e WHERE NOT s), (SELECT array_agg(x) FROM e), '{}')
$$;
-- Quem chefia o setor. Sem chefe registrado, sobe até achar um.
CREATE OR REPLACE FUNCTION _ch_chefes(p_setor uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s uuid := p_setor; v uuid[];
BEGIN
  FOR n IN 1..20 LOOP
    EXIT WHEN s IS NULL;
    SELECT array_agg(id) INTO v FROM usuarios WHERE ativo AND s = ANY (_tarefa_chefias(id));
    IF v IS NOT NULL THEN RETURN v; END IF;
    SELECT pai_id INTO s FROM unidades_organizacionais WHERE id = s;
  END LOOP;
  RETURN '{}';
END $$;

DO $$ BEGIN
  IF to_regtype('public.ch_escopo') IS NULL THEN CREATE TYPE ch_escopo AS (eu uuid, ti boolean, super boolean, alcance uuid[]); END IF;
END $$;
-- Quem está chamando. p_ti: só a TI passa.
CREATE OR REPLACE FUNCTION _ch_eu(p_ti boolean DEFAULT false) RETURNS ch_escopo LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := auth.uid(); e ch_escopo;
BEGIN
  IF v IS NOT NULL AND EXISTS (SELECT 1 FROM usuarios WHERE id = v AND ativo) THEN e := ROW(v, _ch_ti(v), _ch_super(v), _tarefa_alcance(v))::ch_escopo; END IF;
  IF e.eu IS NULL OR NOT (e.ti OR nivel_efetivo(v, 'chamados') = 'visualizar') THEN RAISE EXCEPTION 'chamado: Seu acesso não inclui os Chamados de TI.' USING ERRCODE = '42501'; END IF;
  IF p_ti AND NOT e.ti THEN RAISE EXCEPTION 'chamado: Só a TI faz isto.' USING ERRCODE = '42501'; END IF;
  RETURN e;
END $$;
-- Quem decide o pedido de equipamento novo: a chefia de quem pediu, nunca a própria pessoa. O Super Admin também, para setor sem chefe.
CREATE OR REPLACE FUNCTION _ch_aprova(c chamados, e ch_escopo) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT c.situacao = 'aprovacao' AND (e.super OR (coalesce(c.setor_id = ANY (e.alcance), false) AND c.solicitante_id IS DISTINCT FROM e.eu))
$$;
-- O que a pessoa é neste chamado. Nulo = não vê. É a única conta disso. A TI só vê o pedido de equipamento novo depois de aprovado.
CREATE OR REPLACE FUNCTION _ch_papel(c chamados, e ch_escopo) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN c.solicitante_id = e.eu THEN 'solicitante' WHEN e.super OR (e.ti AND c.situacao <> 'aprovacao' AND c.inicio_em IS NOT NULL) THEN 'ti' WHEN c.setor_id = ANY (e.alcance) THEN 'chefia' END
$$;
-- De quem é a vez, para quem está olhando
CREATE OR REPLACE FUNCTION _ch_vez(c chamados, e ch_escopo) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN c.situacao IN ('encerrado', 'cancelado') THEN 'encerrada'
    WHEN c.situacao = 'aprovacao' THEN CASE WHEN _ch_aprova(c, e) THEN 'aprovar' ELSE 'aprovacao' END
    WHEN c.solicitante_id = e.eu AND (c.situacao = 'resolvido' OR c.parado = 'pessoa') THEN 'sua'
    WHEN NOT e.ti THEN CASE WHEN c.solicitante_id = e.eu THEN 'ti' ELSE 'setor' END
    WHEN c.situacao = 'recebido' THEN 'chegou'
    WHEN c.situacao = 'resolvido' THEN 'confirmar'
    WHEN c.parado IS NOT NULL THEN 'parado'
    WHEN c.atendente_id = e.eu THEN 'sua'
    ELSE 'colega' END
$$;

-- Lê o chamado com trava, para gravar
CREATE OR REPLACE FUNCTION _ch_exigir(p_chamado uuid, e ch_escopo, p_aberto boolean DEFAULT true) RETURNS chamados LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c chamados;
BEGIN
  SELECT * INTO c FROM chamados WHERE id = p_chamado FOR UPDATE;
  IF NOT FOUND OR _ch_papel(c, e) IS NULL THEN RAISE EXCEPTION 'chamado: Chamado não encontrado ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF p_aberto AND c.situacao IN ('encerrado', 'cancelado') THEN RAISE EXCEPTION 'chamado: Este chamado já foi encerrado.'; END IF;
  RETURN c;
END $$;
CREATE OR REPLACE FUNCTION _ch_evento(p_chamado uuid, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO chamado_eventos (chamado_id, autor_id, texto, motivo) VALUES (p_chamado, auth.uid(), p_texto, _ch_txt(p_motivo));
  UPDATE chamados SET atualizado_em = clock_timestamp() WHERE id = p_chamado
$$;
-- Sino. Nunca avisa quem fez a ação nem conta desativada.
CREATE OR REPLACE FUNCTION _ch_avisar(p_quem uuid[], p_subtipo text, p_titulo text, p_texto text, p_chamado uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), u.id, auth.uid(), jsonb_build_object('modulo', 'chamados', 'subtipo', p_subtipo, 'chamado_id', p_chamado)
    FROM usuarios u WHERE u.ativo AND u.id = ANY (p_quem) AND u.id IS DISTINCT FROM auth.uid()
$$;
CREATE OR REPLACE FUNCTION _ch_mensagem(p_chamado uuid, p_tipo text, p_texto text, p_interna boolean DEFAULT false) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO chamado_mensagens (chamado_id, autor_id, tipo, texto, interna) VALUES (p_chamado, auth.uid(), p_tipo, p_texto, p_interna) RETURNING id
$$;

-- ── Equipamentos: ler ───────────────────────────────────────
CREATE OR REPLACE FUNCTION _ch_tipo(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN t ~ 'notebook|laptop|ultrabook' THEN 'notebook' WHEN t ~ '\mmonitor' THEN 'monitor' WHEN t ~ 'impressora|multifuncional|scanner|plotter' THEN 'impressora'
    WHEN t ~ 'roteador|\mswitch|access point|\mmodem|ponto de acesso|\mrack\M|patch panel' THEN 'rede' WHEN t ~ 'no-?break|estabilizador' THEN 'energia'
    WHEN t ~ 'celular|smartphone|\mtablet' THEN 'celular' WHEN t ~ '\mservidor' THEN 'servidor'
    WHEN t ~ 'computador|microcomputador|desktop|\mcpu\M|\mgabinete.*(computador|cpu)|all in one' THEN 'computador' ELSE 'outro' END FROM (SELECT lower(coalesce(p, '')) AS t) z
$$;
-- Traz para a TI o que o Patrimônio tem de informática e comunicação, e liga pela plaqueta ou pela série o que a TI já tinha cadastrado
CREATE OR REPLACE FUNCTION _ch_sincronizar() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  FOR r IN WITH b AS (SELECT * FROM pat_bens x WHERE x.situacao <> 'anulado' AND NOT EXISTS (SELECT 1 FROM ti_equipamentos e WHERE e.bem_id = x.id)), e AS (SELECT * FROM ti_equipamentos WHERE ativo AND bem_id IS NULL)
    SELECT b.id AS bem, e.id AS equip, 1 AS o FROM b JOIN e ON _ch_chave(e.tombamento) = _ch_chave(b.tombamento) UNION ALL SELECT b.id, e.id, 2 FROM b JOIN e ON _ch_chave(e.serie) = _ch_chave(b.serie) ORDER BY o LOOP
    UPDATE ti_equipamentos SET bem_id = r.bem, versao = versao + 1, atualizado_em = now() WHERE id = r.equip AND bem_id IS NULL AND NOT EXISTS (SELECT 1 FROM ti_equipamentos z WHERE z.bem_id = r.bem);
    IF FOUND THEN INSERT INTO ti_equipamento_eventos (equipamento_id, texto) VALUES (r.equip, 'entrou no Patrimônio da SEMA; os dados do bem agora vêm de lá'); END IF;
  END LOOP;
  INSERT INTO ti_equipamentos (bem_id, tipo) SELECT b.id, _ch_tipo(b.descricao) FROM pat_bens b WHERE b.situacao <> 'anulado' AND b.categoria IN ('informatica', 'comunicacao') AND NOT EXISTS (SELECT 1 FROM ti_equipamentos e WHERE e.bem_id = b.id) ON CONFLICT (bem_id) DO NOTHING;
END $$;
-- O equipamento com os dados do bem por cima, quando ele está no Patrimônio
CREATE OR REPLACE FUNCTION _ch_equip(e ti_equipamentos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', e.id, 'bem_id', b.id, 'codigo', b.codigo, 'tipo', e.tipo, 'descricao', coalesce(b.descricao, e.descricao), 'marca', CASE WHEN b.id IS NULL THEN e.marca ELSE coalesce(b.marca, e.marca) END,
    'modelo', coalesce(b.modelo, e.modelo), 'serie', coalesce(b.serie, e.serie), 'tombamento', coalesce(b.tombamento, e.tombamento), 'estado', e.estado,
    'setor_id', coalesce(b.setor_id, e.setor_id), 'setor', _ch_sigla(coalesce(b.setor_id, e.setor_id)), 'local', coalesce((SELECT nome FROM pat_locais WHERE id = b.local_id), e.local),
    'pessoa_id', coalesce(b.responsavel_id, e.pessoa_id), 'pessoa', coalesce((SELECT nome_completo FROM usuarios WHERE id = coalesce(b.responsavel_id, e.pessoa_id)), e.pessoa_nome), 'garantia_ate', b.garantia_ate)
    FROM (SELECT 1) z LEFT JOIN pat_bens b ON b.id = e.bem_id
$$;
-- O pouco que qualquer pessoa pode ver de um equipamento: o que é e o número dele. Nunca com quem está.
CREATE OR REPLACE FUNCTION _ch_equip_curto(e ti_equipamentos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', x->'id', 'tipo', x->'tipo', 'descricao', x->'descricao', 'marca', x->'marca', 'modelo', x->'modelo', 'tombamento', x->'tombamento', 'codigo', x->'codigo') FROM (SELECT _ch_equip(e) AS x) z
$$;
CREATE OR REPLACE FUNCTION _ch_equip_vale(e ti_equipamentos) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.ativo AND NOT EXISTS (SELECT 1 FROM pat_bens b WHERE b.id = e.bem_id AND b.situacao = 'anulado')
$$;
CREATE OR REPLACE FUNCTION _ch_equip_achar(p_numero text) RETURNS ti_equipamentos LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e FROM ti_equipamentos e LEFT JOIN pat_bens b ON b.id = e.bem_id
   WHERE _ch_equip_vale(e) AND length(_ch_chave(p_numero)) >= 2 AND _ch_chave(p_numero) IN (_ch_chave(b.tombamento), _ch_chave(e.tombamento), _ch_chave(b.codigo), _ch_chave(b.serie), _ch_chave(e.serie))
   ORDER BY coalesce(_ch_chave(p_numero) IN (_ch_chave(b.tombamento), _ch_chave(e.tombamento), _ch_chave(b.codigo)), false) DESC LIMIT 1
$$;

-- A lista da TI
CREATE OR REPLACE FUNCTION chamado_equipamentos() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true);
BEGIN
  PERFORM _ch_sincronizar();
  RETURN jsonb_build_object(
    'equipamentos', (SELECT coalesce(jsonb_agg(_ch_equip(q) || jsonb_build_object('abertos', coalesce(n.abertos, 0), 'chamados', coalesce(n.todos, 0)) ORDER BY q.criado_em DESC, q.id), '[]')
      FROM ti_equipamentos q LEFT JOIN (SELECT x.equipamento_id, count(*) AS todos, count(*) FILTER (WHERE c.situacao NOT IN ('encerrado', 'cancelado', 'resolvido')) AS abertos FROM chamado_bens x JOIN chamados c ON c.id = x.chamado_id WHERE x.ativo GROUP BY 1) n ON n.equipamento_id = q.id
     WHERE _ch_equip_vale(q)),
    'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'sigla', sigla, 'nome', nome) ORDER BY sigla), '[]') FROM unidades_organizacionais WHERE ativo AND _unidade_e_setor(id)),
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome_completo) ORDER BY nome_completo), '[]') FROM usuarios WHERE ativo AND nivel_efetivo(id, 'chamados') <> 'sem_acesso'));
END $$;

CREATE OR REPLACE FUNCTION chamado_equipamento(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); q ti_equipamentos;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_id;
  IF NOT FOUND OR NOT _ch_equip_vale(q) THEN RETURN NULL; END IF;
  RETURN _ch_equip(q) || jsonb_build_object('tecnico', q.tecnico, 'observacao', q.observacao, 'versao', q.versao, 'criado_em', q.criado_em,
    'chamados', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'codigo', _ch_codigo(c.numero), 'titulo', c.titulo, 'situacao', c.situacao, 'parado', c.parado, 'criado_em', c.criado_em, 'solucao',
        (SELECT m.texto FROM chamado_mensagens m WHERE m.chamado_id = c.id AND m.tipo = 'solucao' ORDER BY m.criado_em DESC LIMIT 1)) ORDER BY c.criado_em DESC), '[]')
      FROM chamado_bens x JOIN chamados c ON c.id = x.chamado_id WHERE x.equipamento_id = q.id AND x.ativo AND _ch_papel(c, e) IS NOT NULL),
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('texto', x.texto, 'motivo', x.motivo, 'autor', CASE WHEN x.autor_id IS NULL THEN 'Sistema' ELSE _ch_nome(x.autor_id) END, 'criado_em', x.criado_em) ORDER BY x.criado_em DESC), '[]') FROM ti_equipamento_eventos x WHERE x.equipamento_id = q.id));
END $$;

-- ── Equipamentos: gravar ────────────────────────────────────
-- Plaqueta e série que só dizem que não há número viram vazio
CREATE OR REPLACE FUNCTION _ch_numero(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN _ch_chave(p) IS NULL OR _ch_chave(p) IN ('SN', 'SNUMERO', 'SEMNUMERO', 'SEMSERIE', 'SEMPLAQUETA', 'SEMTOMBAMENTO', 'NAOCONSTA', 'NOCONSTA', 'NOINFORMADO', 'NAOINFORMADO', 'NAOPOSSUI', 'NOPOSSUI', 'NATEM', 'NAOTEM', 'NA', 'NULL', 'NENHUM') THEN NULL ELSE left(_ch_txt(p), 80) END
$$;
CREATE OR REPLACE FUNCTION _ch_tecnico(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(jsonb_object_agg(k, left(v, 80)), '{}') FROM (SELECT k, _ch_txt(p->>k) AS v FROM unnest(ARRAY['processador', 'memoria', 'disco', 'sistema', 'nome_rede']) k) z WHERE v IS NOT NULL
$$;
-- Já há outro com esta plaqueta ou série? Devolve o nome dele.
CREATE OR REPLACE FUNCTION _ch_equip_repetido(p_tombamento text, p_serie text, p_menos uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(b.descricao, e.descricao) || CASE WHEN _ch_chave(p_tombamento) IN (_ch_chave(e.tombamento), _ch_chave(b.tombamento)) THEN ' tem esta plaqueta' ELSE ' tem este número de série' END
    FROM ti_equipamentos e LEFT JOIN pat_bens b ON b.id = e.bem_id
   WHERE _ch_equip_vale(e) AND e.id IS DISTINCT FROM p_menos AND (_ch_chave(p_tombamento) IN (_ch_chave(e.tombamento), _ch_chave(b.tombamento)) OR _ch_chave(p_serie) IN (_ch_chave(e.serie), _ch_chave(b.serie))) LIMIT 1
$$;
-- p: { id?, tipo, tombamento, descricao, marca, modelo, serie, setor_id, pessoa_id, pessoa_nome, local, estado, tecnico: {}, observacao, chamado? }
CREATE OR REPLACE FUNCTION chamado_equipamento_salvar(p jsonb, p_versao integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); q ti_equipamentos; a ti_equipamentos; v_rep text; v_mudou text[] := '{}'; k text; r record;
BEGIN
  IF nullif(p->>'id', '') IS NOT NULL THEN
    SELECT * INTO a FROM ti_equipamentos WHERE id = (p->>'id')::uuid FOR UPDATE;
    IF NOT FOUND OR NOT _ch_equip_vale(a) THEN RAISE EXCEPTION 'chamado: Equipamento não encontrado.'; END IF;
    IF p_versao IS DISTINCT FROM a.versao THEN RAISE EXCEPTION 'chamado: Alguém mudou este equipamento enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  ELSE PERFORM _ch_sincronizar(); END IF;
  q := a;
  q.tipo := coalesce(p->>'tipo', 'outro'); q.estado := coalesce(p->>'estado', 'em_uso'); q.tecnico := _ch_tecnico(coalesce(p->'tecnico', '{}')); q.observacao := nullif(btrim(coalesce(p->>'observacao', '')), '');
  IF q.tipo NOT IN ('computador', 'notebook', 'monitor', 'impressora', 'rede', 'energia', 'celular', 'servidor', 'outro') OR q.estado NOT IN ('em_uso', 'reserva', 'conserto', 'fora') THEN RAISE EXCEPTION 'chamado: Escolha o tipo e a situação na lista.'; END IF;
  -- do bem que está no Patrimônio, o resto se muda lá
  IF a.bem_id IS NULL THEN
    q.tombamento := left(_ch_numero(p->>'tombamento'), 40); q.serie := _ch_numero(p->>'serie'); q.descricao := left(_ch_txt(p->>'descricao'), 200); q.marca := left(_ch_txt(p->>'marca'), 80); q.modelo := left(_ch_txt(p->>'modelo'), 120);
    q.setor_id := nullif(p->>'setor_id', '')::uuid; q.pessoa_id := nullif(p->>'pessoa_id', '')::uuid; q.pessoa_nome := CASE WHEN q.pessoa_id IS NULL THEN left(_ch_txt(p->>'pessoa_nome'), 120) END; q.local := left(_ch_txt(p->>'local'), 120);
    IF length(coalesce(q.descricao, '')) < 3 THEN RAISE EXCEPTION 'chamado: Escreva o que é o equipamento.'; END IF;
    IF q.setor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = q.setor_id) THEN RAISE EXCEPTION 'chamado: Escolha o setor na lista.'; END IF;
    IF q.pessoa_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = q.pessoa_id) THEN RAISE EXCEPTION 'chamado: Escolha a pessoa na lista.'; END IF;
    v_rep := _ch_equip_repetido(q.tombamento, q.serie, a.id);
    IF v_rep IS NOT NULL THEN RAISE EXCEPTION 'chamado: Já está cadastrado: %.', v_rep; END IF;
  END IF;
  IF a.id IS NULL THEN
    INSERT INTO ti_equipamentos (tipo, tombamento, descricao, marca, modelo, serie, setor_id, pessoa_id, pessoa_nome, local, estado, tecnico, observacao, criado_por)
    VALUES (q.tipo, q.tombamento, q.descricao, q.marca, q.modelo, q.serie, q.setor_id, q.pessoa_id, q.pessoa_nome, q.local, q.estado, q.tecnico, q.observacao, e.eu) RETURNING * INTO q;
    INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (q.id, e.eu, 'cadastrou o equipamento');
  ELSE
    FOR r IN SELECT * FROM (VALUES ('tipo', 'o tipo'), ('tombamento', 'a plaqueta'), ('descricao', 'o nome'), ('marca', 'a marca'), ('modelo', 'o modelo'), ('serie', 'a série'), ('setor_id', 'o setor'), ('pessoa_id', 'com quem está'), ('pessoa_nome', 'com quem está'), ('local', 'o lugar'), ('estado', 'a situação'), ('tecnico', 'a configuração'), ('observacao', 'a observação')) x(col, rot) LOOP
      IF to_jsonb(q)->r.col IS DISTINCT FROM to_jsonb(a)->r.col AND NOT r.rot = ANY (v_mudou) THEN v_mudou := v_mudou || r.rot; END IF;
    END LOOP;
    IF cardinality(v_mudou) = 0 THEN RETURN a.id; END IF;
    UPDATE ti_equipamentos SET tipo = q.tipo, tombamento = q.tombamento, descricao = q.descricao, marca = q.marca, modelo = q.modelo, serie = q.serie, setor_id = q.setor_id, pessoa_id = q.pessoa_id, pessoa_nome = q.pessoa_nome, local = q.local,
      estado = q.estado, tecnico = q.tecnico, observacao = q.observacao, versao = versao + 1, atualizado_em = now() WHERE id = a.id;
    INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (a.id, e.eu, 'mudou ' || array_to_string(v_mudou, ', '));
  END IF;
  -- cadastrado de dentro de um chamado: já sai ligado a ele
  IF nullif(p->>'chamado', '') IS NOT NULL THEN PERFORM chamado_equipamento_ligar((p->>'chamado')::uuid, q.id, true); END IF;
  RETURN q.id;
END $$;

CREATE OR REPLACE FUNCTION chamado_equipamento_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); q ti_equipamentos;
BEGIN
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_id AND ativo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'chamado: Equipamento não encontrado.'; END IF;
  IF q.bem_id IS NOT NULL THEN RAISE EXCEPTION 'chamado: Este bem está no Patrimônio. O cadastro dele se anula lá.'; END IF;
  IF length(coalesce(_ch_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'chamado: Escreva por que está tirando.'; END IF;
  UPDATE ti_equipamentos SET ativo = false, atualizado_em = now() WHERE id = q.id;
  INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto, motivo) VALUES (q.id, e.eu, 'tirou do cadastro', _ch_txt(p_motivo));
END $$;

-- Planilha de bens. p_linhas: [{ n, tombamento, descricao, marca, modelo, serie, setor, local, pessoa }], até 1.000 por vez.
-- O que já existe só tem os campos VAZIOS preenchidos: a planilha nunca passa por cima do que a TI escreveu. p_gravar = false só confere.
CREATE OR REPLACE FUNCTION chamado_equipamentos_importar(p_linhas jsonb, p_gravar boolean DEFAULT false, p_outros boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); l jsonb; v_tomb text; v_serie text; v_desc text; v_tipo text; v_setor uuid; v_txt text; v_pessoa uuid; v_nome text; x ti_equipamentos; y ti_equipamentos; v_novos int := 0; v_comp int := 0; v_iguais int := 0; v_fora int := 0; v_prob jsonb := '[]'; v_sem jsonb := '[]'; v_tipos jsonb := '{}'; v_id uuid;
  v_setores jsonb; v_contas jsonb; v_pat_t jsonb; v_pat_s jsonb;
BEGIN
  IF jsonb_typeof(p_linhas) IS DISTINCT FROM 'array' OR jsonb_array_length(p_linhas) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'chamado: Envie de 1 a 1.000 linhas por vez.'; END IF;
  PERFORM _ch_sincronizar();
  -- montados uma vez: procurar em cada linha passava do tempo limite com 500 linhas
  SELECT coalesce(jsonb_object_agg(k, id ORDER BY o DESC), '{}') INTO v_setores FROM (SELECT _presenca_chave(nm.n) AS k, u.id, nm.o FROM unidades_organizacionais u CROSS JOIN LATERAL (SELECT u.sigla::text AS n, 1 AS o UNION ALL SELECT u.nome, 2 UNION ALL SELECT a, 3 FROM unnest(u.anteriores) a) nm WHERE u.ativo) z WHERE k <> '';
  SELECT coalesce(jsonb_object_agg(k, id), '{}') INTO v_contas FROM (SELECT _presenca_chave(nome_completo) AS k, min(id::text) AS id FROM usuarios WHERE ativo AND _presenca_chave(nome_completo) <> '' GROUP BY 1 HAVING count(*) = 1) z;
  SELECT coalesce(jsonb_object_agg(_ch_chave(b.tombamento), e2.id) FILTER (WHERE _ch_chave(b.tombamento) IS NOT NULL), '{}'), coalesce(jsonb_object_agg(_ch_chave(b.serie), e2.id) FILTER (WHERE _ch_chave(b.serie) IS NOT NULL), '{}')
    INTO v_pat_t, v_pat_s FROM pat_bens b JOIN ti_equipamentos e2 ON e2.bem_id = b.id WHERE b.situacao <> 'anulado';
  FOR l IN SELECT * FROM jsonb_array_elements(p_linhas) LOOP
    v_tomb := left(_ch_numero(l->>'tombamento'), 40); v_serie := _ch_numero(l->>'serie'); v_desc := left(_ch_txt(l->>'descricao'), 200); v_tipo := _ch_tipo(v_desc);
    IF length(coalesce(v_desc, '')) < 3 THEN v_prob := v_prob || jsonb_build_object('n', l->'n', 'motivo', 'sem descrição'); CONTINUE; END IF;
    IF v_tomb IS NULL AND v_serie IS NULL THEN v_prob := v_prob || jsonb_build_object('n', l->'n', 'motivo', 'sem plaqueta e sem número de série'); CONTINUE; END IF;
    IF v_tipo = 'outro' AND NOT p_outros THEN v_fora := v_fora + 1; CONTINUE; END IF;
    v_setor := NULL; v_txt := _ch_txt(l->>'setor'); v_nome := left(_ch_txt(l->>'pessoa'), 120); v_pessoa := NULL;
    IF v_txt IS NOT NULL THEN
      v_setor := (v_setores->>_presenca_chave(v_txt))::uuid;
      IF v_setor IS NULL AND NOT v_sem ? v_txt THEN v_sem := v_sem || to_jsonb(v_txt); END IF;
    END IF;
    IF v_nome IS NOT NULL THEN v_pessoa := (v_contas->>_presenca_chave(v_nome))::uuid; END IF;
    x := NULL; y := NULL;
    IF v_tomb IS NOT NULL THEN SELECT * INTO x FROM ti_equipamentos q WHERE q.ativo AND q.tombamento IS NOT NULL AND _ch_chave(q.tombamento) = _ch_chave(v_tomb) AND _ch_equip_vale(q);
      IF NOT FOUND THEN SELECT * INTO x FROM ti_equipamentos q WHERE q.id = (v_pat_t->>_ch_chave(v_tomb))::uuid; END IF; END IF;
    IF v_serie IS NOT NULL THEN SELECT * INTO y FROM ti_equipamentos q WHERE q.ativo AND q.serie IS NOT NULL AND _ch_chave(q.serie) = _ch_chave(v_serie) AND _ch_equip_vale(q);
      IF NOT FOUND THEN SELECT * INTO y FROM ti_equipamentos q WHERE q.id = (v_pat_s->>_ch_chave(v_serie))::uuid; END IF; END IF;
    IF x.id IS NOT NULL AND y.id IS NOT NULL AND x.id <> y.id THEN v_prob := v_prob || jsonb_build_object('n', l->'n', 'motivo', 'a plaqueta é de um equipamento e a série é de outro'); CONTINUE; END IF;
    IF x.id IS NULL THEN x := y; END IF;
    IF x.id IS NOT NULL THEN
      -- mesmo número de série e outra plaqueta: não dá para saber qual está certa
      IF v_tomb IS NOT NULL AND _ch_chave(_ch_equip(x)->>'tombamento') <> _ch_chave(v_tomb) THEN v_prob := v_prob || jsonb_build_object('n', l->'n', 'motivo', 'a série já está cadastrada com a plaqueta ' || (_ch_equip(x)->>'tombamento')); CONTINUE; END IF;
      IF x.bem_id IS NOT NULL OR NOT ((x.tombamento IS NULL AND v_tomb IS NOT NULL) OR (x.serie IS NULL AND v_serie IS NOT NULL) OR (x.marca IS NULL AND _ch_txt(l->>'marca') IS NOT NULL) OR (x.modelo IS NULL AND _ch_txt(l->>'modelo') IS NOT NULL)
        OR (x.setor_id IS NULL AND v_setor IS NOT NULL) OR (x.local IS NULL AND coalesce(_ch_txt(l->>'local'), CASE WHEN v_setor IS NULL THEN v_txt END) IS NOT NULL) OR (x.pessoa_id IS NULL AND x.pessoa_nome IS NULL AND v_nome IS NOT NULL)) THEN v_iguais := v_iguais + 1; CONTINUE; END IF;
      v_comp := v_comp + 1;
      IF p_gravar THEN
        UPDATE ti_equipamentos SET tombamento = coalesce(tombamento, v_tomb), serie = coalesce(serie, v_serie), marca = coalesce(marca, left(_ch_txt(l->>'marca'), 80)), modelo = coalesce(modelo, left(_ch_txt(l->>'modelo'), 120)), setor_id = coalesce(setor_id, v_setor),
          local = coalesce(local, left(coalesce(_ch_txt(l->>'local'), CASE WHEN v_setor IS NULL THEN v_txt END), 120)), pessoa_id = CASE WHEN pessoa_id IS NULL AND pessoa_nome IS NULL THEN v_pessoa ELSE pessoa_id END,
          pessoa_nome = CASE WHEN pessoa_id IS NULL AND pessoa_nome IS NULL AND v_pessoa IS NULL THEN v_nome ELSE pessoa_nome END, versao = versao + 1, atualizado_em = now() WHERE id = x.id;
        INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (x.id, e.eu, 'completou com a planilha');
      END IF;
      CONTINUE;
    END IF;
    v_novos := v_novos + 1; v_tipos := v_tipos || jsonb_build_object(v_tipo, coalesce((v_tipos->>v_tipo)::int, 0) + 1);
    IF p_gravar THEN
      INSERT INTO ti_equipamentos (tipo, tombamento, descricao, marca, modelo, serie, setor_id, pessoa_id, pessoa_nome, local, criado_por)
      VALUES (v_tipo, v_tomb, v_desc, left(_ch_txt(l->>'marca'), 80), left(_ch_txt(l->>'modelo'), 120), v_serie, v_setor, v_pessoa, CASE WHEN v_pessoa IS NULL THEN v_nome END, left(coalesce(_ch_txt(l->>'local'), CASE WHEN v_setor IS NULL THEN v_txt END), 120), e.eu) RETURNING id INTO v_id;
      INSERT INTO ti_equipamento_eventos (equipamento_id, autor_id, texto) VALUES (v_id, e.eu, 'cadastrou pela planilha');
    END IF;
  END LOOP;
  RETURN jsonb_build_object('novos', v_novos, 'completados', v_comp, 'iguais', v_iguais, 'fora', v_fora, 'problemas', v_prob, 'tipos', v_tipos, 'setores_sem', v_sem);
END $$;

-- ── Chamados: ler ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION _ch_linha(c chamados, e ch_escopo) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', c.id, 'codigo', _ch_codigo(c.numero), 'titulo', c.titulo, 'categoria', c.categoria, 'prioridade', c.prioridade, 'situacao', c.situacao, 'parado', c.parado, 'parado_em', c.parado_em, 'papel', _ch_papel(c, e), 'vez', _ch_vez(c, e),
    'solicitante', _ch_pessoa(c.solicitante_id), 'setor', _ch_sigla(c.setor_id), 'atendente', _ch_pessoa(c.atendente_id), 'prazo_resposta', c.prazo_resposta, 'prazo_solucao', c.prazo_solucao, 'respondido_em', c.respondido_em, 'resolvido_em', c.resolvido_em, 'encerrado_em', c.encerrado_em,
    'nota', c.nota, 'reaberturas', c.reaberturas, 'criado_em', c.criado_em, 'atualizado_em', c.atualizado_em,
    'equipamentos', (SELECT coalesce(jsonb_agg(_ch_equip_curto(q) ORDER BY x.criado_em), '[]') FROM chamado_bens x JOIN ti_equipamentos q ON q.id = x.equipamento_id WHERE x.chamado_id = c.id AND x.ativo),
    -- a última palavra foi de quem pediu: a TI ainda não respondeu
    'espera_resposta', e.ti AND c.situacao IN ('analise', 'atendimento') AND coalesce((SELECT m.autor_id = c.solicitante_id FROM chamado_mensagens m WHERE m.chamado_id = c.id AND NOT m.interna ORDER BY m.criado_em DESC LIMIT 1), false))
$$;
-- Tudo o que a tela usa. Encerrados: os dos últimos 180 dias.
CREATE OR REPLACE FUNCTION chamados_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu();
BEGIN
  RETURN jsonb_build_object(
    'eu', jsonb_build_object('id', e.eu, 'nome', _ch_nome(e.eu), 'ti', e.ti, 'super', e.super, 'chefia', cardinality(e.alcance) > 0, 'regras', e.super OR e.eu = ANY (_ch_chefia_ti())),
    'chamados', (SELECT coalesce(jsonb_agg(_ch_linha(c, e) ORDER BY c.numero DESC), '[]') FROM chamados c WHERE _ch_papel(c, e) IS NOT NULL AND (c.situacao NOT IN ('encerrado', 'cancelado') OR c.atualizado_em > now() - interval '180 days')),
    'categorias', (SELECT jsonb_agg(to_jsonb(k) ORDER BY k.ordem) FROM chamado_categorias k),
    'prioridades', (SELECT jsonb_object_agg(codigo, to_jsonb(k) - 'codigo') FROM chamado_prioridades k),
    'expediente', (SELECT jsonb_build_object('manha_ini', to_char(manha_ini, 'HH24:MI'), 'manha_fim', to_char(manha_fim, 'HH24:MI'), 'tarde_ini', to_char(tarde_ini, 'HH24:MI'), 'tarde_fim', to_char(tarde_fim, 'HH24:MI'), 'conferido', conferido) FROM chamado_expediente),
    'equipe', CASE WHEN e.ti THEN (SELECT coalesce(jsonb_agg(_ch_pessoa(x) || jsonb_build_object('super', _ch_super(x)) ORDER BY _ch_nome(x)), '[]') FROM unnest(_ch_equipe()) x) END);
END $$;

-- O que o formulário de abrir precisa: os equipamentos da pessoa e os do setor. A TI também escolhe em nome de quem abre.
CREATE OR REPLACE FUNCTION chamado_apoio(p_pessoa uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); v uuid := CASE WHEN e.ti THEN coalesce(p_pessoa, e.eu) ELSE e.eu END; v_setores uuid[];
BEGIN
  PERFORM _ch_sincronizar();
  v_setores := _tarefa_setores(v);
  RETURN jsonb_build_object('pessoa', _ch_pessoa(v), 'setor', _ch_sigla(v_setores[1]), 'contato', (SELECT telefone FROM usuarios WHERE id = v),
    'equipamentos', (SELECT coalesce(jsonb_agg(_ch_equip_curto(q) || jsonb_build_object('meu', z.meu) ORDER BY z.meu DESC, z.nome), '[]') FROM ti_equipamentos q LEFT JOIN pat_bens b ON b.id = q.bem_id
      CROSS JOIN LATERAL (SELECT coalesce(coalesce(b.responsavel_id, q.pessoa_id) = v, false) AS meu, coalesce(b.descricao, q.descricao) AS nome) z
      WHERE _ch_equip_vale(q) AND q.estado <> 'fora' AND (z.meu OR _tarefa_setor(coalesce(b.setor_id, q.setor_id)) = ANY (v_setores))),
    'pessoas', CASE WHEN e.ti THEN (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome_completo) ORDER BY nome_completo) FROM usuarios WHERE ativo AND nivel_efetivo(id, 'chamados') <> 'sem_acesso') END);
END $$;
-- Achar pelo número da plaqueta ou da série. Devolve só o que é.
CREATE OR REPLACE FUNCTION chamado_equipamento_achar(p_numero text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); q ti_equipamentos := _ch_equip_achar(p_numero);
BEGIN RETURN CASE WHEN q.id IS NOT NULL THEN _ch_equip_curto(q) END; END $$;

CREATE OR REPLACE FUNCTION chamado_detalhe(p_chamado uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); c chamados; v_aberto boolean; v_dono boolean; v_tem boolean;
BEGIN
  SELECT * INTO c FROM chamados WHERE id = p_chamado;
  IF NOT FOUND OR _ch_papel(c, e) IS NULL THEN RETURN NULL; END IF;
  v_aberto := c.situacao NOT IN ('encerrado', 'cancelado'); v_dono := coalesce(c.solicitante_id = e.eu, false); v_tem := c.situacao IN ('analise', 'atendimento');
  RETURN _ch_linha(c, e) || jsonb_build_object('descricao', c.descricao, 'impede', c.impede, 'afeta', c.afeta, 'local', c.local, 'contato', c.contato, 'plaqueta', c.plaqueta, 'aberto_por', CASE WHEN c.aberto_por IS DISTINCT FROM c.solicitante_id THEN _ch_pessoa(c.aberto_por) END,
    'comecou_em', c.comecou_em, 'inicio_em', c.inicio_em, 'parado_texto', c.parado_texto,
    'aprovam', CASE WHEN c.situacao = 'aprovacao' THEN (SELECT coalesce(jsonb_agg(_ch_nome(x) ORDER BY _ch_nome(x)), '[]') FROM unnest(_ch_chefes(c.setor_id)) x WHERE x IS DISTINCT FROM c.solicitante_id) END,
    'mensagens', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'texto', m.texto, 'interna', m.interna, 'autor', _ch_pessoa(m.autor_id), 'da_ti', m.autor_id IS DISTINCT FROM c.solicitante_id AND m.tipo NOT IN ('aprovacao', 'recusa'), 'criado_em', m.criado_em) ORDER BY m.criado_em), '[]') FROM chamado_mensagens m WHERE m.chamado_id = c.id AND (e.ti OR NOT m.interna)),
    'anexos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'caminho', a.caminho, 'nome', a.nome, 'mensagem', a.mensagem_id, 'criado_em', a.criado_em) ORDER BY a.criado_em), '[]') FROM chamado_anexos a LEFT JOIN chamado_mensagens m ON m.id = a.mensagem_id WHERE a.chamado_id = c.id AND a.ativo AND (e.ti OR NOT coalesce(m.interna, false))),
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('texto', x.texto, 'motivo', x.motivo, 'autor', CASE WHEN x.autor_id IS NULL THEN 'Sistema' ELSE _ch_nome(x.autor_id) END, 'criado_em', x.criado_em) ORDER BY x.criado_em DESC), '[]') FROM chamado_eventos x WHERE x.chamado_id = c.id),
    'pode', jsonb_build_object('assumir', e.ti AND c.situacao = 'recebido', 'passar', e.ti AND c.situacao IN ('recebido', 'analise', 'atendimento'), 'comecar', e.ti AND c.situacao = 'analise' AND c.parado IS NULL, 'parar', e.ti AND v_tem AND c.parado IS NULL, 'retomar', e.ti AND c.parado IS NOT NULL, 'resolver', e.ti AND v_tem,
      'ajustar', e.ti AND c.situacao IN ('recebido', 'analise', 'atendimento'), 'equipamento', v_aberto AND (v_dono OR e.ti), 'comentar', v_aberto, 'interna', e.ti AND v_aberto, 'confirmar', v_dono AND c.situacao = 'resolvido',
      'reabrir', (v_dono OR e.ti) AND (c.situacao = 'resolvido' OR (c.situacao = 'encerrado' AND c.encerrado_em > now() - interval '30 days')), 'cancelar', c.situacao IN ('aprovacao', 'recebido', 'analise', 'atendimento') AND (v_dono OR (e.ti AND c.situacao <> 'aprovacao')), 'aprovar', _ch_aprova(c, e)));
END $$;

-- ── Chamados: abrir ─────────────────────────────────────────
-- p: { id, categoria, titulo, descricao, impede, afeta, local, contato, plaqueta, equipamentos: [id], para? }. O id nasce no navegador: repetir o envio não abre outro.
CREATE OR REPLACE FUNCTION chamado_abrir(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); v uuid := coalesce(nullif(p->>'id', '')::uuid, gen_random_uuid()); v_quem uuid := coalesce(nullif(p->>'para', '')::uuid, e.eu); k chamado_categorias; v_setor uuid; v_aprova boolean; v_titulo text := _ch_txt(p->>'titulo'); v_plaq text := left(_ch_numero(p->>'plaqueta'), 40); q ti_equipamentos; v_ids uuid[]; c chamados; v_chefes uuid[];
BEGIN
  IF EXISTS (SELECT 1 FROM chamados WHERE id = v AND aberto_por = e.eu) THEN RETURN v; END IF;
  IF v_quem <> e.eu AND NOT e.ti THEN RAISE EXCEPTION 'chamado: Só a TI abre chamado em nome de outra pessoa.' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = v_quem AND ativo) THEN RAISE EXCEPTION 'chamado: Escolha quem pediu na lista.'; END IF;
  SELECT * INTO k FROM chamado_categorias WHERE codigo = p->>'categoria' AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'chamado: Escolha o assunto.'; END IF;
  IF length(coalesce(v_titulo, '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'chamado: Diga o que está acontecendo, em 3 a 120 letras.'; END IF;
  IF length(p->>'descricao') > 4000 THEN RAISE EXCEPTION 'chamado: Os detalhes passam de 4.000 letras.'; END IF;
  IF coalesce((p->>'impede')::int, -1) NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'chamado: Responda se isso impede o trabalho.'; END IF;
  IF coalesce((p->>'afeta')::int, -1) NOT BETWEEN 0 AND 2 THEN RAISE EXCEPTION 'chamado: Responda quem é afetado.'; END IF;
  SELECT coalesce(array_agg(DISTINCT x::uuid), '{}') INTO v_ids FROM jsonb_array_elements_text(coalesce(p->'equipamentos', '[]')) x;
  IF cardinality(v_ids) > 20 OR (SELECT count(*) FROM ti_equipamentos z WHERE z.id = ANY (v_ids) AND _ch_equip_vale(z)) <> cardinality(v_ids) THEN RAISE EXCEPTION 'chamado: Um dos equipamentos não está mais no cadastro. Escolha de novo.'; END IF;
  -- número digitado que já está cadastrado vira ligação
  IF v_plaq IS NOT NULL THEN q := _ch_equip_achar(v_plaq); IF q.id IS NOT NULL THEN v_plaq := NULL; IF NOT q.id = ANY (v_ids) THEN v_ids := v_ids || q.id; END IF; END IF; END IF;
  v_setor := (_tarefa_setores(v_quem))[1];
  v_chefes := CASE WHEN k.pede_aprovacao THEN _ch_chefes(v_setor) END;
  v_aprova := k.pede_aprovacao AND NOT coalesce(v_quem = ANY (v_chefes), false);   -- o pedido da própria chefia já chega aprovado
  INSERT INTO chamados (id, titulo, descricao, categoria, impede, afeta, prioridade, solicitante_id, aberto_por, setor_id, local, contato, plaqueta, situacao, inicio_em)
  VALUES (v, v_titulo, nullif(btrim(coalesce(p->>'descricao', '')), ''), k.codigo, (p->>'impede')::int, (p->>'afeta')::int, _ch_prioridade((p->>'impede')::int, (p->>'afeta')::int), v_quem, e.eu, v_setor, left(_ch_txt(p->>'local'), 120), left(_ch_txt(p->>'contato'), 60), v_plaq,
    CASE WHEN v_aprova THEN 'aprovacao' ELSE 'recebido' END, CASE WHEN NOT v_aprova THEN now() END) RETURNING * INTO c;
  INSERT INTO chamado_bens (chamado_id, equipamento_id) SELECT v, x FROM unnest(v_ids) x;
  PERFORM _ch_prazos(v), _ch_evento(v, 'abriu o chamado' || CASE WHEN v_quem <> e.eu THEN ' em nome de ' || _ch_nome(v_quem) ELSE '' END);
  IF v_aprova THEN
    PERFORM _ch_avisar(CASE WHEN cardinality(v_chefes) > 0 THEN v_chefes ELSE ARRAY(SELECT id FROM usuarios WHERE ativo AND perfil = 'super_admin') END, 'chamado_aprovar', 'Pedido de equipamento para você decidir: ' || v_titulo, _ch_nome(v_quem) || ' pediu à TI. O pedido só segue depois da sua aprovação.', v);
  ELSE
    PERFORM _ch_avisar(_ch_plantao(), 'chamado_novo', 'Chamado novo: ' || v_titulo, _ch_nome(v_quem) || coalesce(' (' || _ch_sigla(v_setor) || ')', '') || '. Prioridade ' || _ch_prioridade_nome(c.prioridade) || '.', v);
  END IF;
  IF v_quem <> e.eu THEN PERFORM _ch_avisar(ARRAY[v_quem], 'chamado_andamento', 'A TI abriu um chamado para você: ' || v_titulo, 'Acompanhe por aqui e responda se a TI perguntar algo.', v); END IF;
  RETURN v;
END $$;

-- ── Chamados: andar ─────────────────────────────────────────
-- Soma o tempo parado e volta a contar o prazo
CREATE OR REPLACE FUNCTION _ch_voltar(c chamados) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE chamados SET pausado_min = pausado_min + _ch_uteis(c.parado_em, now()), parado = NULL, parado_em = NULL, parado_texto = NULL, avisos = array_remove(avisos, 'espera') WHERE id = c.id;
  PERFORM _ch_prazos(c.id);
END $$;
-- p_acao: assumir | passar {para} | comecar | parar {motivo, texto} | retomar {texto} | resolver {texto} | confirmar {nota, texto} | reabrir {texto} | cancelar {texto} | aprovar {texto} | recusar {texto} | ajustar {categoria, prioridade, texto}
-- Devolve a mensagem criada, para os arquivos entrarem nela.
CREATE OR REPLACE FUNCTION chamado_acao(p_chamado uuid, p_acao text, p jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); c chamados := _ch_exigir(p_chamado, e, p_acao <> 'reabrir'); d jsonb := chamado_detalhe(p_chamado)->'pode'; v_texto text := nullif(btrim(coalesce(p->>'texto', '')), ''); v_msg uuid; v_eu text := _ch_nome(e.eu); v_para uuid; v_nota int; v_mudou text[] := '{}'; v_cat chamado_categorias;
  minimo int := CASE p_acao WHEN 'resolver' THEN 10 WHEN 'parar' THEN 5 WHEN 'reabrir' THEN 5 WHEN 'cancelar' THEN 5 WHEN 'recusar' THEN 5 WHEN 'ajustar' THEN 5 ELSE 0 END;
BEGIN
  IF p_acao NOT IN ('assumir', 'passar', 'comecar', 'parar', 'retomar', 'resolver', 'confirmar', 'reabrir', 'cancelar', 'aprovar', 'recusar', 'ajustar') THEN RAISE EXCEPTION 'chamado: Ação desconhecida.'; END IF;
  IF p_acao = 'assumir' AND e.ti AND c.atendente_id IS NOT NULL THEN RAISE EXCEPTION 'chamado: % já assumiu este chamado.', _ch_nome(c.atendente_id); END IF;
  IF NOT coalesce((d->>CASE p_acao WHEN 'recusar' THEN 'aprovar' ELSE p_acao END)::boolean, false) THEN RAISE EXCEPTION 'chamado: Isto não vale mais para este chamado. Abra de novo para ver como ele está.' USING ERRCODE = '42501'; END IF;
  IF length(v_texto) > 4000 THEN RAISE EXCEPTION 'chamado: O texto passa de 4.000 letras.'; END IF;
  IF length(coalesce(v_texto, '')) < minimo THEN
    RAISE EXCEPTION 'chamado: %', CASE p_acao WHEN 'resolver' THEN 'Escreva o que foi feito, com pelo menos 10 letras.' WHEN 'parar' THEN 'Escreva o que está faltando.' WHEN 'reabrir' THEN 'Escreva o que ainda falta.' ELSE 'Escreva o motivo.' END;
  END IF;

  CASE p_acao
  WHEN 'assumir' THEN
    UPDATE chamados SET situacao = 'analise', atendente_id = e.eu, respondido_em = now() WHERE id = c.id;
    PERFORM _ch_evento(c.id, 'assumiu o chamado'), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_andamento', 'Seu chamado está com a TI: ' || c.titulo, v_eu || ' vai atender você.', c.id);
  WHEN 'passar' THEN
    v_para := nullif(p->>'para', '')::uuid;
    IF v_para IS NULL OR NOT _ch_ti(v_para) THEN RAISE EXCEPTION 'chamado: Escolha alguém da TI.'; END IF;
    IF v_para = c.atendente_id THEN RAISE EXCEPTION 'chamado: O chamado já está com %.', _ch_nome(v_para); END IF;
    UPDATE chamados SET atendente_id = v_para, situacao = CASE WHEN c.situacao = 'recebido' THEN 'analise' ELSE c.situacao END, respondido_em = coalesce(respondido_em, now()) WHERE id = c.id;
    IF c.situacao = 'recebido' THEN PERFORM _ch_avisar(ARRAY[c.solicitante_id], 'chamado_andamento', 'Seu chamado está com a TI: ' || c.titulo, _ch_nome(v_para) || ' vai atender você.', c.id); END IF;
    PERFORM _ch_evento(c.id, 'passou o chamado para ' || _ch_nome(v_para), v_texto), _ch_avisar(ARRAY[v_para], 'chamado_passado', 'Chamado passado para você: ' || c.titulo, v_eu || coalesce(': ' || v_texto, ' passou este chamado.'), c.id);
  WHEN 'comecar' THEN
    UPDATE chamados SET situacao = 'atendimento', comecou_em = now() WHERE id = c.id;
    PERFORM _ch_evento(c.id, 'começou o atendimento');
  WHEN 'parar' THEN
    IF coalesce(p->>'motivo', '') NOT IN ('pessoa', 'peca', 'assistencia') THEN RAISE EXCEPTION 'chamado: Escolha o que o chamado está esperando.'; END IF;
    UPDATE chamados SET parado = p->>'motivo', parado_em = now(), parado_texto = v_texto WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, CASE p->>'motivo' WHEN 'pessoa' THEN 'pergunta' ELSE 'parou' END, v_texto);
    PERFORM _ch_evento(c.id, CASE p->>'motivo' WHEN 'pessoa' THEN 'fez uma pergunta a quem pediu; o prazo parou' WHEN 'peca' THEN 'parou: esperando peça ou compra' ELSE 'parou: na assistência técnica' END),
      _ch_avisar(ARRAY[c.solicitante_id], CASE p->>'motivo' WHEN 'pessoa' THEN 'chamado_pergunta' ELSE 'chamado_andamento' END, CASE p->>'motivo' WHEN 'pessoa' THEN 'A TI precisa da sua resposta: ' WHEN 'peca' THEN 'Seu chamado espera uma peça ou compra: ' ELSE 'Seu equipamento foi para a assistência: ' END || c.titulo, v_eu || ': ' || v_texto, c.id);
  WHEN 'retomar' THEN
    PERFORM _ch_voltar(c), _ch_evento(c.id, 'retomou o chamado', v_texto);
  WHEN 'resolver' THEN
    IF c.parado IS NOT NULL THEN PERFORM _ch_voltar(c); END IF;
    UPDATE chamados SET situacao = 'resolvido', resolvido_em = now(), comecou_em = coalesce(comecou_em, now()) WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, 'solucao', v_texto);
    PERFORM _ch_evento(c.id, 'resolveu o chamado'), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_resolvido', 'Resolvido? Confirme: ' || c.titulo, v_eu || ': ' || v_texto, c.id);
  WHEN 'confirmar' THEN
    v_nota := nullif(p->>'nota', '')::int;
    IF v_nota NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'chamado: A nota vai de 1 a 5.'; END IF;
    UPDATE chamados SET situacao = 'encerrado', encerrado_em = now(), nota = v_nota WHERE id = c.id;
    IF v_texto IS NOT NULL THEN v_msg := _ch_mensagem(c.id, 'confirmacao', v_texto); END IF;
    PERFORM _ch_evento(c.id, 'confirmou que está resolvido' || coalesce(' e deu nota ' || v_nota, '')), _ch_avisar(ARRAY[c.atendente_id], 'chamado_encerrado', 'Confirmado: ' || c.titulo, v_eu || ' confirmou que está resolvido' || coalesce(' e deu nota ' || v_nota, '') || '.' || coalesce(' ' || v_texto, ''), c.id);
  WHEN 'reabrir' THEN
    -- volta para quem atendeu, se ainda é da TI; senão, para a fila
    v_para := CASE WHEN _ch_ti(c.atendente_id) THEN c.atendente_id END;
    UPDATE chamados SET situacao = CASE WHEN v_para IS NULL THEN 'recebido' ELSE 'analise' END, atendente_id = v_para, inicio_em = now(), respondido_em = CASE WHEN v_para IS NOT NULL THEN now() END, comecou_em = NULL, resolvido_em = NULL, encerrado_em = NULL,
      pausado_min = 0, nota = NULL, avisos = '{}', reaberturas = reaberturas + 1 WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, 'reabertura', v_texto);
    PERFORM _ch_prazos(c.id), _ch_evento(c.id, 'reabriu o chamado'), _ch_avisar(CASE WHEN v_para IS NULL THEN _ch_plantao() ELSE ARRAY[v_para, c.solicitante_id] END, 'chamado_reaberto', 'Chamado reaberto: ' || c.titulo, v_eu || ': ' || v_texto, c.id);
  WHEN 'cancelar' THEN
    UPDATE chamados SET situacao = 'cancelado', encerrado_em = now(), parado = NULL, parado_em = NULL, parado_texto = NULL WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, 'cancelamento', v_texto);
    PERFORM _ch_evento(c.id, 'cancelou o chamado'), _ch_avisar(ARRAY[c.solicitante_id, c.atendente_id], 'chamado_cancelado', 'Chamado cancelado: ' || c.titulo, v_eu || ': ' || v_texto, c.id);
  WHEN 'aprovar' THEN
    UPDATE chamados SET situacao = 'recebido', inicio_em = now(), avisos = '{}' WHERE id = c.id;
    IF v_texto IS NOT NULL THEN v_msg := _ch_mensagem(c.id, 'aprovacao', v_texto); END IF;
    PERFORM _ch_prazos(c.id), _ch_evento(c.id, 'aprovou o pedido'), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_andamento', 'Pedido aprovado: ' || c.titulo, v_eu || ' aprovou. Agora está com a TI.', c.id),
      _ch_avisar(_ch_plantao(), 'chamado_novo', 'Pedido de equipamento aprovado: ' || c.titulo, _ch_nome(c.solicitante_id) || coalesce(' (' || _ch_sigla(c.setor_id) || ')', '') || '. Aprovado por ' || v_eu || '.', c.id);
  WHEN 'recusar' THEN
    UPDATE chamados SET situacao = 'cancelado', encerrado_em = now() WHERE id = c.id;
    v_msg := _ch_mensagem(c.id, 'recusa', v_texto);
    PERFORM _ch_evento(c.id, 'não aprovou o pedido'), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_cancelado', 'Pedido não aprovado: ' || c.titulo, v_eu || ': ' || v_texto, c.id);
  WHEN 'ajustar' THEN
    SELECT * INTO v_cat FROM chamado_categorias WHERE codigo = coalesce(p->>'categoria', c.categoria);
    IF v_cat.codigo IS NULL OR (v_cat.codigo <> c.categoria AND NOT v_cat.ativo) THEN RAISE EXCEPTION 'chamado: Escolha o assunto na lista.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM chamado_prioridades WHERE codigo = coalesce(p->>'prioridade', c.prioridade)) THEN RAISE EXCEPTION 'chamado: Escolha a prioridade na lista.'; END IF;
    IF v_cat.codigo <> c.categoria THEN v_mudou := v_mudou || ('o assunto para ' || v_cat.nome); END IF;
    IF coalesce(p->>'prioridade', c.prioridade) <> c.prioridade THEN v_mudou := v_mudou || ('a prioridade de ' || _ch_prioridade_nome(c.prioridade) || ' para ' || _ch_prioridade_nome(p->>'prioridade')); END IF;
    IF cardinality(v_mudou) = 0 THEN RAISE EXCEPTION 'chamado: Nada mudou.'; END IF;
    UPDATE chamados SET categoria = v_cat.codigo, prioridade = coalesce(p->>'prioridade', c.prioridade), avisos = CASE WHEN coalesce(p->>'prioridade', c.prioridade) <> c.prioridade THEN '{}' ELSE avisos END WHERE id = c.id;
    PERFORM _ch_prazos(c.id), _ch_evento(c.id, 'mudou ' || array_to_string(v_mudou, ' e '), v_texto);
  END CASE;
  RETURN v_msg;
END $$;

CREATE OR REPLACE FUNCTION chamado_comentar(p_chamado uuid, p_texto text, p_interna boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); c chamados := _ch_exigir(p_chamado, e); v_texto text := btrim(coalesce(p_texto, '')); v uuid;
BEGIN
  IF length(v_texto) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'chamado: Escreva a mensagem, com até 4.000 letras.'; END IF;
  IF p_interna AND NOT e.ti THEN RAISE EXCEPTION 'chamado: Anotação interna é só da TI.' USING ERRCODE = '42501'; END IF;
  v := _ch_mensagem(c.id, 'mensagem', v_texto, coalesce(p_interna, false));
  UPDATE chamados SET atualizado_em = clock_timestamp() WHERE id = c.id;
  IF p_interna THEN PERFORM _ch_avisar(ARRAY[c.atendente_id], 'chamado_mensagem', 'Anotação da TI em: ' || c.titulo, _ch_nome(e.eu) || ': ' || v_texto, c.id);
  ELSIF c.solicitante_id = e.eu THEN
    -- a pessoa respondeu: o prazo volta a contar sozinho
    IF c.parado = 'pessoa' THEN PERFORM _ch_voltar(c), _ch_evento(c.id, 'respondeu; o prazo voltou a contar'); END IF;
    PERFORM _ch_avisar(ARRAY[c.atendente_id], 'chamado_mensagem', CASE WHEN c.parado = 'pessoa' THEN 'Respondeu: ' ELSE 'Mensagem em: ' END || c.titulo, _ch_nome(e.eu) || ': ' || v_texto, c.id);
  ELSE PERFORM _ch_avisar(ARRAY[c.solicitante_id, c.atendente_id], 'chamado_mensagem', 'Mensagem no seu chamado: ' || c.titulo, _ch_nome(e.eu) || ': ' || v_texto, c.id); END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION chamado_equipamento_ligar(p_chamado uuid, p_equipamento uuid, p_ligar boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); c chamados := _ch_exigir(p_chamado, e); q ti_equipamentos; n int;
BEGIN
  IF NOT (e.ti OR c.solicitante_id = e.eu) THEN RAISE EXCEPTION 'chamado: Quem liga o equipamento é a TI ou quem pediu.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO q FROM ti_equipamentos WHERE id = p_equipamento;
  IF NOT FOUND OR (p_ligar AND NOT _ch_equip_vale(q)) THEN RAISE EXCEPTION 'chamado: Equipamento não encontrado.'; END IF;
  IF p_ligar THEN
    IF (SELECT count(*) FROM chamado_bens WHERE chamado_id = c.id AND ativo) >= 20 THEN RAISE EXCEPTION 'chamado: São no máximo 20 equipamentos por chamado.'; END IF;
    INSERT INTO chamado_bens (chamado_id, equipamento_id) VALUES (c.id, q.id) ON CONFLICT (chamado_id, equipamento_id) DO UPDATE SET ativo = true WHERE NOT chamado_bens.ativo;
  ELSE UPDATE chamado_bens SET ativo = false WHERE chamado_id = c.id AND equipamento_id = q.id AND ativo; END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN; END IF;
  IF p_ligar AND _ch_chave(c.plaqueta) IN (SELECT _ch_chave(x) FROM jsonb_array_elements_text(jsonb_build_array(_ch_equip(q)->'tombamento', _ch_equip(q)->'serie', _ch_equip(q)->'codigo')) x) THEN UPDATE chamados SET plaqueta = NULL WHERE id = c.id; END IF;
  PERFORM _ch_evento(c.id, CASE WHEN p_ligar THEN 'ligou o equipamento ' ELSE 'tirou o equipamento ' END || (_ch_equip(q)->>'descricao') || coalesce(' (' || (_ch_equip(q)->>'tombamento') || ')', ''));
END $$;

-- ── Arquivos: bucket privado, na pasta do chamado ───────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('chamados', 'chamados', false, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'text/csv', 'application/zip', 'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']) ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION chamado_anexar(p_chamado uuid, p_caminho text, p_nome text, p_mensagem uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(); c chamados := _ch_exigir(p_chamado, e, p_mensagem IS NULL); v uuid; v_nome text := coalesce(nullif(left(btrim(coalesce(p_nome, '')), 200), ''), 'arquivo');
BEGIN
  IF p_mensagem IS NOT NULL AND NOT EXISTS (SELECT 1 FROM chamado_mensagens WHERE id = p_mensagem AND chamado_id = c.id AND autor_id = e.eu) THEN RAISE EXCEPTION 'chamado: Mensagem não encontrada.'; END IF;
  IF p_caminho IS NULL OR p_caminho !~ ('^' || c.id::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,5}$') OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'chamados' AND name = p_caminho) THEN RAISE EXCEPTION 'chamado: O arquivo não chegou. Envie de novo.'; END IF;
  IF (SELECT count(*) FROM chamado_anexos WHERE chamado_id = c.id AND ativo) >= 40 THEN RAISE EXCEPTION 'chamado: São no máximo 40 arquivos por chamado.'; END IF;
  INSERT INTO chamado_anexos (chamado_id, mensagem_id, caminho, nome, enviado_por) VALUES (c.id, p_mensagem, p_caminho, v_nome, e.eu) RETURNING id INTO v;
  RETURN v;
END $$;
-- Lê quem vê o chamado, menos o arquivo tirado e o da anotação interna. Ninguém troca nem apaga.
CREATE OR REPLACE FUNCTION chamado_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo; c chamados;
BEGIN
  IF auth.uid() IS NULL OR p_caminho !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{1,5}$' THEN RETURN false; END IF;
  BEGIN e := _ch_eu(); EXCEPTION WHEN insufficient_privilege THEN RETURN false; END;
  SELECT * INTO c FROM chamados WHERE id = split_part(p_caminho, '/', 1)::uuid;
  IF NOT FOUND OR _ch_papel(c, e) IS NULL THEN RETURN false; END IF;
  RETURN p_acao = 'enviar' OR NOT EXISTS (SELECT 1 FROM chamado_anexos a LEFT JOIN chamado_mensagens m ON m.id = a.mensagem_id WHERE a.caminho = p_caminho AND (NOT a.ativo OR (coalesce(m.interna, false) AND NOT e.ti)));
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'chamados_ler') THEN
    CREATE POLICY chamados_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'chamados' AND chamado_arquivo_pode(name, 'ler'));
    CREATE POLICY chamados_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'chamados' AND chamado_arquivo_pode(name, 'enviar'));
  END IF;
END $$;

-- ── Expediente da TI ────────────────────────────────────────
CREATE OR REPLACE FUNCTION chamado_expediente_salvar(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ch_escopo := _ch_eu(true); a time := nullif(p->>'manha_ini', '')::time; b time := nullif(p->>'manha_fim', '')::time; c time := nullif(p->>'tarde_ini', '')::time; d time := nullif(p->>'tarde_fim', '')::time;
BEGIN
  IF NOT (e.super OR e.eu = ANY (_ch_chefia_ti())) THEN RAISE EXCEPTION 'chamado: Quem muda o expediente é a chefia da TI.' USING ERRCODE = '42501'; END IF;
  IF a IS NULL OR b IS NULL OR a >= b OR (c IS NULL) <> (d IS NULL) OR (c IS NOT NULL AND (c < b OR c >= d)) THEN RAISE EXCEPTION 'chamado: Confira os horários: cada período termina depois que começa.'; END IF;
  UPDATE chamado_expediente SET manha_ini = a, manha_fim = b, tarde_ini = c, tarde_fim = d, conferido = true, atualizado_por = e.eu, atualizado_em = now();
  -- o prazo dos abertos passa a seguir o horário novo
  PERFORM _ch_prazos(id) FROM chamados WHERE situacao IN ('recebido', 'analise', 'atendimento');
END $$;

-- ── Rotina: a cada 15 minutos, dentro do expediente ─────────
CREATE OR REPLACE FUNCTION chamados_rotina() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c chamados; n int := 0; v_aviso text; v_ti uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM _ch_periodos(_tarefa_hoje()) x WHERE now() >= x.ini AND now() < x.fim) THEN RETURN 0; END IF;
  v_ti := _ch_plantao();
  FOR c IN SELECT * FROM chamados WHERE situacao NOT IN ('encerrado', 'cancelado') FOR UPDATE SKIP LOCKED LOOP
    v_aviso := NULL;
    IF c.situacao = 'recebido' AND c.prazo_resposta < now() AND NOT 'resposta' = ANY (c.avisos) THEN
      v_aviso := 'resposta'; PERFORM _ch_avisar(v_ti || _ch_chefia_ti(), 'chamado_prazo', 'Ninguém assumiu: ' || c.titulo, 'O prazo para responder já passou.', c.id);
    ELSIF c.situacao IN ('analise', 'atendimento') AND c.parado IS NULL AND c.prazo_solucao < now() AND NOT 'venceu' = ANY (c.avisos) THEN
      v_aviso := 'venceu'; PERFORM _ch_avisar(c.atendente_id || _ch_chefia_ti(), 'chamado_prazo', 'Prazo vencido: ' || c.titulo, 'O prazo para resolver já passou. Se depende de alguém, avise que parou.', c.id);
    ELSIF c.situacao IN ('analise', 'atendimento') AND c.parado IS NULL AND NOT c.avisos && ARRAY['perto', 'venceu'] AND _ch_uteis(now(), c.prazo_solucao) <= 60 THEN
      v_aviso := 'perto'; PERFORM _ch_avisar(ARRAY[c.atendente_id], 'chamado_prazo', 'Falta menos de uma hora: ' || c.titulo, 'O prazo para resolver está acabando.', c.id);
    ELSIF c.parado = 'pessoa' AND NOT 'espera' = ANY (c.avisos) AND _ch_dias(c.parado_em) >= 3 THEN
      v_aviso := 'espera'; PERFORM _ch_avisar(ARRAY[c.solicitante_id], 'chamado_pergunta', 'A TI ainda espera a sua resposta: ' || c.titulo, coalesce(c.parado_texto, 'Responda no chamado para o atendimento continuar.'), c.id);
    ELSIF c.situacao = 'aprovacao' AND NOT 'aprovacao' = ANY (c.avisos) AND _ch_dias(c.criado_em) >= 3 THEN
      v_aviso := 'aprovacao'; PERFORM _ch_avisar(ARRAY(SELECT x FROM unnest(_ch_chefes(c.setor_id)) x WHERE x IS DISTINCT FROM c.solicitante_id) || ARRAY(SELECT id FROM usuarios WHERE ativo AND perfil = 'super_admin' AND cardinality(_ch_chefes(c.setor_id)) = 0), 'chamado_aprovar', 'Ainda falta a sua decisão: ' || c.titulo, _ch_nome(c.solicitante_id) || ' espera a resposta da chefia.', c.id);
    ELSIF c.situacao = 'resolvido' AND _ch_dias(c.resolvido_em) >= 5 THEN
      UPDATE chamados SET situacao = 'encerrado', encerrado_em = now() WHERE id = c.id;
      v_aviso := 'encerrado'; PERFORM _ch_evento(c.id, 'encerrou: passaram 5 dias úteis sem resposta de quem pediu'), _ch_avisar(ARRAY[c.solicitante_id], 'chamado_encerrado', 'Chamado encerrado: ' || c.titulo, 'Passaram 5 dias úteis sem resposta. Se o problema continua, reabra em até 30 dias.', c.id);
    ELSIF c.situacao = 'resolvido' AND NOT 'confirmar' = ANY (c.avisos) AND _ch_dias(c.resolvido_em) >= 3 THEN
      v_aviso := 'confirmar'; PERFORM _ch_avisar(ARRAY[c.solicitante_id], 'chamado_resolvido', 'Ficou resolvido? Confirme: ' || c.titulo, 'Sem resposta, o chamado encerra sozinho em 2 dias úteis.', c.id);
    END IF;
    IF v_aviso IS NOT NULL THEN UPDATE chamados SET avisos = avisos || v_aviso WHERE id = c.id; n := n + 1; END IF;
  END LOOP;
  RETURN n;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('chamados-rotina', '*/15 * * * 1-5', 'SELECT public.chamados_rotina()'); END IF;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
-- O projeto dá EXECUTE ao visitante em toda função nova: aqui tudo é fechado e só as da tela reabrem, para quem entrou.
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ch\_%' OR proname LIKE 'chamado\_%' OR proname LIKE 'chamados\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'chamado\_%' OR proname LIKE 'chamados\_%') AND proname <> 'chamados_rotina' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── Sino: o aviso leva ao chamado ───────────────────────────
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%chamado_id%' THEN RETURN; END IF;
  IF d NOT LIKE '%''termo_id'', m.meta->>''termo_id'')%' THEN RAISE EXCEPTION '465: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''termo_id'', m.meta->>''termo_id'')', '''termo_id'', m.meta->>''termo_id'', ''chamado_id'', m.meta->>''chamado_id'')');
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-032', 'Chamados de TI', 'nucleo', ARRAY['chamados', 'chamado_mensagens', 'chamado_anexos', 'chamado_eventos', 'chamado_bens', 'ti_equipamentos', 'ti_equipamento_eventos'],
  'Atender os pedidos de suporte de informática e saber que equipamentos a Secretaria usa.', 'politica_publica',
  'Art. 7º, III, com o art. 23: funcionamento dos serviços da administração pública.',
  ARRAY['servidores e colaboradores da Secretaria', 'pessoas citadas em textos e arquivos'],
  ARRAY['nome, setor e telefone de contato de quem pede', 'textos, fotos e arquivos do chamado', 'com quem está cada equipamento', 'histórico de quem fez o quê e quando', 'nota dada ao atendimento'],
  'coleta_direta', 'Escrito pela própria pessoa, pela TI ou trazido da planilha de bens do Estado.', false, false, false,
  'Uso interno: quem pediu, a chefia do setor e a TI. A anotação interna, só a TI. Operadores: Supabase e Vercel.', true,
  'Enquanto o registro do atendimento for útil à gestão do equipamento.',
  'Migration 465. Nenhuma leitura direta das tabelas; arquivos em bucket privado. Quem procura um equipamento pelo número vê só o que ele é, nunca com quem está.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-032');
