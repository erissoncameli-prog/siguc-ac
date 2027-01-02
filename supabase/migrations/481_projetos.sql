-- 481 — Todos os projetos da Secretaria (02/01/2027). Etapa 1 da proposta aprovada pelo dono; regras e decisões em docs/projetos/plano.md.
--
-- NÃO SÃO OS PROJETOS DO MAPA (projetos_analise, funções projeto_*): aqui tudo é prj_*.
-- A lista é a projetos_institucionais, que o Patrimônio já usa (463). Projeto novo = linha nova, sem programar.
-- CADA PROJETO SE MEDE DO SEU JEITO (medida): 'entregas' (itens com valor e prazo) ou 'metas' (metas de um ano, certificadas pelo financiador).
-- Fundo Amazônia e ASL continuam nas telas deles: o painel só LÊ o andamento, nada é copiado (coluna itens).
-- QUEM VÊ (_prj_papel é a única conta disso): toda a equipe vê a lista, com vigência e andamento. Valor, prazos, entregas, documentos e histórico,
-- só quem cuida do projeto, o setor dele, a chefia acima e quem gere o módulo. O andamento do Fundo Amazônia e do ASL, só quem abre a tela deles.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante não executa nenhuma. Nada se apaga.
-- REPOSITÓRIO PÚBLICO: valor, documento e nome reais só no banco.

-- ── O projeto ───────────────────────────────────────────────
ALTER TABLE projetos_institucionais
  ADD COLUMN IF NOT EXISTS medida         text NOT NULL DEFAULT 'entregas',
  ADD COLUMN IF NOT EXISTS situacao       text,
  ADD COLUMN IF NOT EXISTS objetivo       text,
  ADD COLUMN IF NOT EXISTS sei            text,
  ADD COLUMN IF NOT EXISTS inicio         date,
  ADD COLUMN IF NOT EXISTS fim            date,
  ADD COLUMN IF NOT EXISTS valor          numeric(14,2),
  ADD COLUMN IF NOT EXISTS responsavel_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS setor_id       uuid REFERENCES unidades_organizacionais(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS versao         integer NOT NULL DEFAULT 1;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projetos_institucionais_481') THEN
    ALTER TABLE projetos_institucionais ADD CONSTRAINT projetos_institucionais_481 CHECK (
      medida IN ('entregas', 'metas') AND (situacao IS NULL OR situacao IN ('preparacao', 'execucao', 'prestacao', 'encerrado'))
      AND length(objetivo) <= 1500 AND length(sei) <= 60 AND (inicio IS NULL OR fim IS NULL OR inicio <= fim) AND (valor IS NULL OR valor >= 0));
  END IF;
END $$;
COMMENT ON COLUMN projetos_institucionais.medida IS 'Como o projeto se mede. Não vale para quem tem tela própria (itens preenchido).';
COMMENT ON COLUMN projetos_institucionais.situacao IS 'Nulo = ninguém informou ainda; a tela pede.';

-- Entregas (ano nulo) ou metas de um ano
CREATE TABLE IF NOT EXISTS prj_itens (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto        text NOT NULL REFERENCES projetos_institucionais(codigo),
  ano            smallint CHECK (ano BETWEEN 2000 AND 2100),
  codigo         text CHECK (length(codigo) <= 20),
  nome           text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 300),
  valor          numeric(14,2) CHECK (valor >= 0),
  situacao       text NOT NULL DEFAULT 'nao_iniciada' CHECK (situacao IN ('nao_iniciada', 'andamento', 'concluida', 'certificada', 'nao_atingida', 'cancelada')),
  prazo          date,
  responsavel_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  nota           numeric(5,2) CHECK (nota BETWEEN 0 AND 100),
  concluido_em   date,
  observacao     text CHECK (length(observacao) <= 2000),
  ordem          integer NOT NULL DEFAULT 0,
  versao         integer NOT NULL DEFAULT 1,
  ativo          boolean NOT NULL DEFAULT true,
  criado_por     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CHECK (ano IS NOT NULL OR (situacao NOT IN ('certificada', 'nao_atingida') AND nota IS NULL))
);
COMMENT ON COLUMN prj_itens.situacao IS 'Meta: concluida = cumprida por nós, à espera do financiador; certificada = ele confirmou (nota em %).';
CREATE INDEX IF NOT EXISTS idx_prj_itens ON prj_itens (projeto, ano, ordem) WHERE ativo;

CREATE TABLE IF NOT EXISTS prj_prazos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto        text NOT NULL REFERENCES projetos_institucionais(codigo),
  titulo         text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 3 AND 160),
  data           date NOT NULL,
  todo_ano       boolean NOT NULL DEFAULT false,   -- ao concluir, nasce o do ano seguinte
  responsavel_id uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  observacao     text CHECK (length(observacao) <= 1000),
  concluido_em   date,
  concluido_por  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anterior_id    uuid UNIQUE REFERENCES prj_prazos(id),
  ativo          boolean NOT NULL DEFAULT true,
  criado_por     uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prj_prazos ON prj_prazos (projeto, data) WHERE ativo;

CREATE TABLE IF NOT EXISTS prj_pessoas (
  projeto    text NOT NULL REFERENCES projetos_institucionais(codigo),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  papel      text NOT NULL CHECK (papel IN ('cuida', 'acompanha')),
  ativo      boolean NOT NULL DEFAULT true,
  por        uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  desde      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (projeto, usuario_id)
);

CREATE TABLE IF NOT EXISTS prj_arquivos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto     text NOT NULL REFERENCES projetos_institucionais(codigo),
  tipo        text NOT NULL CHECK (tipo IN ('instrumento', 'plano', 'relatorio', 'oficio', 'outro')),
  nome        text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  caminho     text NOT NULL UNIQUE,
  ativo       boolean NOT NULL DEFAULT true,
  enviado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  enviado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prj_arquivos ON prj_arquivos (projeto) WHERE ativo;

CREATE TABLE IF NOT EXISTS prj_eventos (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto   text NOT NULL REFERENCES projetos_institucionais(codigo),
  autor_id  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto     text NOT NULL,
  motivo    text,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_prj_eventos ON prj_eventos (projeto, criado_em);

-- Um aviso por prazo e por antecedência; data nova avisa de novo
CREATE TABLE IF NOT EXISTS prj_avisos (chave text PRIMARY KEY, criado_em timestamptz NOT NULL DEFAULT now());

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['prj_itens', 'prj_prazos', 'prj_pessoas', 'prj_arquivos', 'prj_eventos', 'prj_avisos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['prj_itens', 'prj_prazos', 'prj_arquivos'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t);
  END LOOP;
  CREATE OR REPLACE TRIGGER trg_trilha_prj_pessoas AFTER INSERT OR UPDATE ON prj_pessoas FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('projeto');
END $$;

-- ── Módulo: todo perfil de mesa abre; "editar" gere todos os projetos ──
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('projetos', 'Todos os projetos', 'Projetos', 'projetos', '../pages/projetos.html', 9, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p::text IN ('super_admin', 'diretor') THEN 'editar' WHEN p::text IN ('brigadista', 'pesquisador_externo') THEN 'sem_acesso' ELSE 'visualizar' END)::nivel_acesso
  FROM modulos m CROSS JOIN unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'projetos' ON CONFLICT (perfil, modulo_id) DO NOTHING;
-- dona: a Assessoria de Planejamento e Convênios (dá o nome do setor nos relatórios; não muda o acesso de ninguém)
INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido)
SELECT m.id, u.id, 'editar' FROM modulos m, unidades_organizacionais u WHERE m.chave = 'projetos' AND u.sigla = 'ASPLAC' AND u.ativo
   AND NOT EXISTS (SELECT 1 FROM modulo_unidades x WHERE x.modulo_id = m.id AND x.unidade_org_id = u.id);

-- ── Peças internas ──────────────────────────────────────────
DO $$ BEGIN
  IF to_regtype('public.prj_escopo') IS NULL THEN CREATE TYPE prj_escopo AS (eu uuid, gere boolean, geral boolean, setores uuid[]); END IF;
END $$;
-- geral: quem gere e quem está à frente da Secretaria
CREATE OR REPLACE FUNCTION _prj_eu(p_gere boolean DEFAULT false) RETURNS prj_escopo LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := auth.uid(); n text; a uuid[]; e prj_escopo;
BEGIN
  n := CASE WHEN v IS NOT NULL AND EXISTS (SELECT 1 FROM usuarios WHERE id = v AND ativo) THEN nivel_efetivo(v, 'projetos')::text END;
  IF coalesce(n, 'sem_acesso') NOT IN ('visualizar', 'editar') THEN RAISE EXCEPTION 'projetos: Seu acesso não inclui os projetos.' USING ERRCODE = '42501'; END IF;
  a := _tarefa_alcance(v);
  e := ROW(v, n = 'editar', n = 'editar' OR EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = ANY (a) AND tipo::text = 'secretaria'), _tarefa_setores(v) || a)::prj_escopo;
  IF p_gere AND NOT e.gere THEN RAISE EXCEPTION 'projetos: Só quem gere os projetos faz isto.' USING ERRCODE = '42501'; END IF;
  RETURN e;
END $$;
-- Abre a tela própria do projeto? (Fundo Amazônia, ASL)
CREATE OR REPLACE FUNCTION _prj_abre(j projetos_institucionais, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT j.modulo IS NOT NULL AND coalesce(nivel_efetivo(p, j.modulo)::text IN ('visualizar', 'editar'), false)
$$;
-- O que a pessoa é para o projeto: gere | cuida | ler | resumo. É a única conta disso no sistema.
CREATE OR REPLACE FUNCTION _prj_papel(j projetos_institucionais, e prj_escopo) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN e.gere THEN 'gere'
    WHEN j.responsavel_id = e.eu OR EXISTS (SELECT 1 FROM prj_pessoas x WHERE x.projeto = j.codigo AND x.usuario_id = e.eu AND x.ativo AND x.papel = 'cuida') THEN 'cuida'
    WHEN e.geral OR j.setor_id = ANY (e.setores) OR EXISTS (SELECT 1 FROM prj_pessoas x WHERE x.projeto = j.codigo AND x.usuario_id = e.eu AND x.ativo) OR _prj_abre(j, e.eu) THEN 'ler'
    ELSE 'resumo' END
$$;
CREATE OR REPLACE FUNCTION _prj_evento(p_projeto text, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO prj_eventos (projeto, autor_id, texto, motivo) VALUES (p_projeto, auth.uid(), p_texto, nullif(btrim(p_motivo), ''))
$$;
-- Lê com trava, para gravar
CREATE OR REPLACE FUNCTION _prj_exigir(p_codigo text, e prj_escopo) RETURNS projetos_institucionais LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j projetos_institucionais;
BEGIN
  SELECT * INTO j FROM projetos_institucionais WHERE codigo = p_codigo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'projetos: Projeto não encontrado.'; END IF;
  IF _prj_papel(j, e) NOT IN ('gere', 'cuida') THEN RAISE EXCEPTION 'projetos: Só quem cuida deste projeto muda o cadastro dele.' USING ERRCODE = '42501'; END IF;
  RETURN j;
END $$;
CREATE OR REPLACE FUNCTION _prj_br(d date) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT to_char(d, 'DD/MM/YYYY') $$;
CREATE OR REPLACE FUNCTION _prj_conta(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.ativo AND nivel_efetivo(u.id, 'projetos')::text IN ('visualizar', 'editar') FROM usuarios u WHERE u.id = p), false)
$$;
CREATE OR REPLACE FUNCTION _prj_avisar(p_quem uuid[], p_subtipo text, p_titulo text, p_texto text, p_projeto text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), x, auth.uid(), jsonb_build_object('modulo', 'projetos', 'subtipo', p_subtipo, 'projeto_codigo', p_projeto)
    FROM (SELECT DISTINCT q AS x FROM unnest(p_quem) q WHERE q IS NOT NULL AND q IS DISTINCT FROM auth.uid()) y WHERE _prj_conta(x)
$$;

-- Andamento. Tela própria: lido de lá, na hora. Metas: o ano mais antigo que ainda tem meta em aberto; sem nenhum, o último.
CREATE OR REPLACE FUNCTION _prj_ano(p_codigo text) RETURNS smallint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(min(ano) FILTER (WHERE situacao IN ('nao_iniciada', 'andamento', 'concluida')), max(ano)) FROM prj_itens WHERE projeto = p_codigo AND ativo
$$;
CREATE OR REPLACE FUNCTION _prj_andamento(j projetos_institucionais) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN j.itens = 'fundo-amazonia' THEN (SELECT jsonb_build_object('feitos', count(*) FILTER (WHERE situacao = 'concluido'), 'total', count(*)) FROM fa_itens WHERE situacao <> 'cancelado')
    WHEN j.itens = 'asl' THEN (SELECT jsonb_build_object('feitos', NULL, 'total', count(x), 'parados', count(x) FILTER (WHERE x->>'situacao' = 'Parada'))
      FROM (SELECT demandas FROM asl_planilhas ORDER BY usada_em DESC LIMIT 1) p CROSS JOIN LATERAL jsonb_array_elements(p.demandas) x)
    WHEN j.medida = 'metas' THEN (SELECT jsonb_build_object('feitos', count(*) FILTER (WHERE situacao = 'certificada'), 'cumpridas', count(*) FILTER (WHERE situacao = 'concluida'), 'total', count(*), 'ano', _prj_ano(j.codigo))
      FROM prj_itens WHERE projeto = j.codigo AND ativo AND situacao <> 'cancelada' AND ano = _prj_ano(j.codigo))
    ELSE (SELECT jsonb_build_object('feitos', count(*) FILTER (WHERE situacao = 'concluida'), 'total', count(*)) FROM prj_itens WHERE projeto = j.codigo AND ativo AND situacao <> 'cancelada' AND ano IS NULL) END
$$;
-- Prazos em aberto: os daqui, os da tela própria, os das entregas e o fim do projeto. Projeto encerrado não cobra mais nada.
CREATE OR REPLACE FUNCTION _prj_prazos_abertos(j projetos_institucionais) RETURNS TABLE (id text, titulo text, data date, responsavel_id uuid, origem text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM (SELECT p.id::text AS id, p.titulo, p.data, p.responsavel_id, 'prazo' AS origem FROM prj_prazos p WHERE p.projeto = j.codigo AND p.ativo AND p.concluido_em IS NULL
  UNION ALL SELECT i.id::text, concat_ws(' ', i.codigo, i.nome), i.prazo, i.responsavel_id, CASE WHEN i.ano IS NULL THEN 'entrega' ELSE 'meta' END FROM prj_itens i
    WHERE i.projeto = j.codigo AND j.itens IS NULL AND i.ativo AND i.prazo IS NOT NULL AND i.situacao IN ('nao_iniciada', 'andamento') AND (i.ano IS NOT NULL) = (j.medida = 'metas')
  UNION ALL SELECT f.id::text, f.titulo, f.data, NULL, 'tela' FROM fa_prazos f WHERE j.itens = 'fundo-amazonia' AND f.concluido_em IS NULL
  UNION ALL SELECT a.id::text, a.acao, a.prazo, NULL, 'tela' FROM asl_pendencias a WHERE j.itens = 'asl' AND NOT a.feito AND a.excluida_em IS NULL AND a.prazo IS NOT NULL
  UNION ALL SELECT 'fim:' || j.codigo, 'Fim do projeto', j.fim, j.responsavel_id, 'fim' WHERE j.fim IS NOT NULL AND j.situacao IS DISTINCT FROM 'prestacao') z WHERE j.situacao IS DISTINCT FROM 'encerrado'
$$;

-- A linha da lista. Quem só vê o resumo não recebe valor nem prazo.
CREATE OR REPLACE FUNCTION _prj_linha(j projetos_institucionais, e prj_escopo) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_papel text := _prj_papel(j, e); v_abre boolean := _prj_abre(j, e.eu); v jsonb; n int; v_prox jsonb;
BEGIN
  v := jsonb_build_object('id', j.codigo, 'nome', j.nome, 'financiador', j.financiador, 'situacao', j.situacao, 'inicio', j.inicio, 'fim', j.fim, 'medida', CASE WHEN j.itens IS NULL THEN j.medida ELSE 'tela' END,
    'setor', (SELECT sigla FROM unidades_organizacionais WHERE id = j.setor_id), 'responsavel', (SELECT nome_completo FROM usuarios WHERE id = j.responsavel_id), 'papel', v_papel,
    'tela', CASE WHEN v_abre THEN j.modulo END, 'andamento', CASE WHEN j.itens IS NULL OR v_abre THEN _prj_andamento(j) END);
  IF v_papel = 'resumo' THEN RETURN v; END IF;
  SELECT count(*) FILTER (WHERE data < _tarefa_hoje()) INTO n FROM _prj_prazos_abertos(j) WHERE origem <> 'tela' OR v_abre;
  SELECT jsonb_build_object('id', id, 'titulo', titulo, 'data', data, 'origem', origem) INTO v_prox FROM _prj_prazos_abertos(j) WHERE origem <> 'tela' OR v_abre ORDER BY data, titulo LIMIT 1;
  RETURN v || jsonb_build_object('vencidos', n, 'proximo', v_prox,
    'faltas', CASE WHEN j.itens IS NOT NULL OR j.situacao = 'encerrado' THEN '[]'::jsonb ELSE to_jsonb(array_remove(ARRAY[CASE WHEN j.situacao IS NULL THEN 'situacao' END, CASE WHEN j.responsavel_id IS NULL THEN 'responsavel' END, CASE WHEN j.fim IS NULL THEN 'fim' END,
      CASE WHEN NOT EXISTS (SELECT 1 FROM prj_itens i WHERE i.projeto = j.codigo AND i.ativo) THEN 'itens' END], NULL)) END);
END $$;

-- ── Ler ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION prj_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu();
BEGIN
  RETURN jsonb_build_object('eu', jsonb_build_object('id', e.eu, 'gere', e.gere), 'hoje', _tarefa_hoje(),
    'projetos', (SELECT coalesce(jsonb_agg(_prj_linha(j, e) ORDER BY j.ordem, j.nome), '[]') FROM projetos_institucionais j),
    'prazos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'projeto', j.codigo, 'projeto_nome', j.nome, 'titulo', p.titulo, 'data', p.data, 'origem', p.origem, 'tela', j.modulo, 'responsavel', (SELECT nome_completo FROM usuarios WHERE id = p.responsavel_id)) ORDER BY p.data, j.nome, p.titulo), '[]')
      FROM projetos_institucionais j CROSS JOIN LATERAL _prj_prazos_abertos(j) p WHERE _prj_papel(j, e) <> 'resumo' AND (p.origem <> 'tela' OR _prj_abre(j, e.eu))),
    'setores', CASE WHEN e.gere THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'sigla', sigla, 'nome', nome) ORDER BY nome), '[]') FROM unidades_organizacionais WHERE ativo AND _unidade_e_setor(id)) END);
END $$;
-- Quem pode cuidar, acompanhar ou responder por entrega e prazo
CREATE OR REPLACE FUNCTION prj_contas() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM projetos_institucionais j WHERE _prj_papel(j, e) IN ('gere', 'cuida')) THEN RETURN '[]'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo, 'setor', (SELECT o.sigla FROM unidades_organizacionais o WHERE o.id = (_tarefa_setores(u.id))[1])) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE _prj_conta(u.id));
END $$;
CREATE OR REPLACE FUNCTION prj_detalhe(p_codigo text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais; v jsonb; v_papel text;
BEGIN
  SELECT * INTO j FROM projetos_institucionais WHERE codigo = p_codigo;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_papel := _prj_papel(j, e);
  v := _prj_linha(j, e) || jsonb_build_object('objetivo', j.objetivo, 'versao', j.versao, 'pode', jsonb_build_object('editar', v_papel IN ('gere', 'cuida'), 'gerir', e.gere));
  IF v_papel = 'resumo' THEN RETURN v; END IF;
  RETURN v || jsonb_build_object('valor', j.valor, 'contrato', j.contrato, 'sei', j.sei, 'setor_id', j.setor_id, 'responsavel_id', j.responsavel_id,
    'itens', (SELECT coalesce(jsonb_agg(to_jsonb(i) - 'projeto' - 'criado_por' - 'criado_em' - 'ativo' || jsonb_build_object('responsavel', (SELECT nome_completo FROM usuarios WHERE id = i.responsavel_id)) ORDER BY i.ano DESC NULLS LAST, i.ordem, i.criado_em), '[]') FROM prj_itens i WHERE i.projeto = j.codigo AND i.ativo),
    'prazos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'titulo', p.titulo, 'data', p.data, 'todo_ano', p.todo_ano, 'responsavel_id', p.responsavel_id, 'responsavel', (SELECT nome_completo FROM usuarios WHERE id = p.responsavel_id), 'observacao', p.observacao, 'concluido_em', p.concluido_em) ORDER BY (p.concluido_em IS NOT NULL), CASE WHEN p.concluido_em IS NULL THEN p.data END, p.concluido_em DESC), '[]') FROM prj_prazos p WHERE p.projeto = j.codigo AND p.ativo),
    'de_la', CASE WHEN _prj_abre(j, e.eu) THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('titulo', p.titulo, 'data', p.data) ORDER BY p.data, p.titulo), '[]') FROM _prj_prazos_abertos(j) p WHERE p.origem = 'tela') ELSE '[]' END,
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.usuario_id, 'nome', u.nome_completo, 'papel', x.papel) ORDER BY x.papel DESC, u.nome_completo), '[]') FROM prj_pessoas x JOIN usuarios u ON u.id = x.usuario_id WHERE x.projeto = j.codigo AND x.ativo),
    'arquivos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'nome', a.nome, 'caminho', a.caminho, 'em', a.enviado_em, 'por', (SELECT nome_completo FROM usuarios WHERE id = a.enviado_por)) ORDER BY a.enviado_em DESC), '[]') FROM prj_arquivos a WHERE a.projeto = j.codigo AND a.ativo),
    'bens', (SELECT count(DISTINCT v2.bem_id) FROM pat_vinculos v2 JOIN pat_bens b ON b.id = v2.bem_id WHERE v2.projeto = j.codigo AND v2.ate IS NULL AND b.situacao <> 'anulado'),
    've_bens', nivel_efetivo(e.eu, 'patrimonio')::text IN ('visualizar', 'editar') OR _prj_abre(j, e.eu) OR v_papel = 'cuida' OR EXISTS (SELECT 1 FROM prj_pessoas x WHERE x.projeto = j.codigo AND x.usuario_id = e.eu AND x.ativo),
    'reunioes', (SELECT count(*) FROM tarefas t WHERE t.tipo = 'reuniao' AND t.dados->>'projeto' = j.nome AND t.situacao <> 'cancelada'),
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('em', h.criado_em, 'quem', coalesce((SELECT nome_completo FROM usuarios WHERE id = h.autor_id), 'Sigabio'), 'texto', h.texto, 'motivo', h.motivo) ORDER BY h.criado_em DESC), '[]') FROM (SELECT * FROM prj_eventos WHERE projeto = j.codigo ORDER BY criado_em DESC LIMIT 200) h));
END $$;

-- ── Gravar: o projeto ───────────────────────────────────────
CREATE OR REPLACE FUNCTION _prj_data(p text, p_campo text) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d date;
BEGIN
  d := nullif(btrim(coalesce(p, '')), '')::date;   -- dentro do bloco: no DECLARE, o erro de data escaparia do EXCEPTION
  IF d IS NOT NULL AND d NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN RAISE EXCEPTION 'projetos: Confira a data em "%".', p_campo; END IF;
  RETURN d;
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RAISE EXCEPTION 'projetos: Confira a data em "%".', p_campo;
END $$;
-- p traz só o que mudou. Nome, jeito de medir, setor e responsável: só quem gere.
CREATE OR REPLACE FUNCTION prj_salvar(p_codigo text, p jsonb, p_versao integer DEFAULT NULL) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(p_codigo IS NULL); j projetos_institucionais; a projetos_institucionais; v_nome text; v_base text; n int := 1; v_mudou text[] := '{}';
BEGIN
  IF p_codigo IS NULL THEN
    v_nome := _pat_txt(p->>'nome');
    IF length(coalesce(v_nome, '')) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'projetos: O nome do projeto vai de 3 a 80 letras.'; END IF;
    v_base := left(btrim(regexp_replace(translate(lower(v_nome), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'), '-'), 34);
    IF length(v_base) < 2 THEN v_base := 'projeto'; END IF;
    p_codigo := v_base;
    WHILE EXISTS (SELECT 1 FROM projetos_institucionais WHERE codigo = p_codigo) LOOP n := n + 1; p_codigo := v_base || '-' || n; END LOOP;
    IF EXISTS (SELECT 1 FROM projetos_institucionais WHERE lower(nome) = lower(v_nome)) THEN RAISE EXCEPTION 'projetos: Já existe um projeto com esse nome.'; END IF;
    INSERT INTO projetos_institucionais (codigo, nome) VALUES (p_codigo, v_nome);
    PERFORM _prj_evento(p_codigo, 'cadastrou o projeto');
    n := 0;   -- novo: não conta como mudança
  END IF;
  j := _prj_exigir(p_codigo, e); a := j;
  IF p_versao IS NOT NULL AND p_versao <> j.versao THEN RAISE EXCEPTION 'projetos: Alguém mudou este projeto enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  IF p ?| ARRAY['nome', 'medida', 'setor_id', 'responsavel_id'] AND NOT e.gere THEN RAISE EXCEPTION 'projetos: Nome, setor, responsável e jeito de medir, só quem gere os projetos muda.' USING ERRCODE = '42501'; END IF;
  IF p ? 'nome' THEN
    j.nome := _pat_txt(p->>'nome');
    IF length(coalesce(j.nome, '')) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'projetos: O nome do projeto vai de 3 a 80 letras.'; END IF;
    IF EXISTS (SELECT 1 FROM projetos_institucionais WHERE lower(nome) = lower(j.nome) AND codigo <> j.codigo) THEN RAISE EXCEPTION 'projetos: Já existe um projeto com esse nome.'; END IF;
  END IF;
  IF p ? 'medida' THEN
    j.medida := coalesce(p->>'medida', '');
    IF j.medida NOT IN ('entregas', 'metas') THEN RAISE EXCEPTION 'projetos: Diga como o projeto se mede.'; END IF;
    IF j.medida <> a.medida AND EXISTS (SELECT 1 FROM prj_itens WHERE projeto = j.codigo AND ativo) THEN RAISE EXCEPTION 'projetos: Este projeto já tem entregas ou metas cadastradas. Tire-as antes de trocar o jeito de medir.'; END IF;
  END IF;
  IF p ? 'situacao' THEN
    j.situacao := nullif(p->>'situacao', '');
    IF j.situacao IS NOT NULL AND j.situacao NOT IN ('preparacao', 'execucao', 'prestacao', 'encerrado') THEN RAISE EXCEPTION 'projetos: Escolha a situação na lista.'; END IF;
  END IF;
  IF p ? 'financiador' THEN j.financiador := left(_pat_txt(p->>'financiador'), 120); END IF;
  IF p ? 'contrato' THEN j.contrato := left(_pat_txt(p->>'contrato'), 80); END IF;
  IF p ? 'sei' THEN j.sei := left(_pat_txt(p->>'sei'), 60); END IF;
  IF p ? 'objetivo' THEN j.objetivo := left(nullif(btrim(p->>'objetivo'), ''), 1500); END IF;
  IF p ? 'valor' THEN
    j.valor := nullif(p->>'valor', '')::numeric;
    IF j.valor < 0 THEN RAISE EXCEPTION 'projetos: Confira o valor.'; END IF;
  END IF;
  IF p ? 'inicio' THEN j.inicio := _prj_data(p->>'inicio', 'Início'); END IF;
  IF p ? 'fim' THEN j.fim := _prj_data(p->>'fim', 'Fim'); END IF;
  IF j.inicio > j.fim THEN RAISE EXCEPTION 'projetos: O fim vem depois do início.'; END IF;
  IF p ? 'setor_id' THEN
    j.setor_id := nullif(p->>'setor_id', '')::uuid;
    IF j.setor_id IS NOT NULL AND j.setor_id IS DISTINCT FROM a.setor_id AND NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = j.setor_id AND ativo AND _unidade_e_setor(id)) THEN RAISE EXCEPTION 'projetos: Escolha o setor na lista.'; END IF;
  END IF;
  IF p ? 'responsavel_id' THEN
    j.responsavel_id := nullif(p->>'responsavel_id', '')::uuid;
    IF j.responsavel_id IS NOT NULL AND j.responsavel_id IS DISTINCT FROM a.responsavel_id AND NOT _prj_conta(j.responsavel_id) THEN RAISE EXCEPTION 'projetos: Essa pessoa não abre os projetos no Sigabio.'; END IF;
  END IF;
  UPDATE projetos_institucionais SET nome = j.nome, medida = j.medida, situacao = j.situacao, financiador = j.financiador, contrato = j.contrato, sei = j.sei, objetivo = j.objetivo, valor = j.valor, inicio = j.inicio, fim = j.fim,
    setor_id = j.setor_id, responsavel_id = j.responsavel_id, versao = versao + 1, atualizado_em = now() WHERE codigo = j.codigo;
  IF j.responsavel_id IS DISTINCT FROM a.responsavel_id AND j.responsavel_id IS NOT NULL THEN
    PERFORM _prj_avisar(ARRAY[j.responsavel_id], 'prj_pessoa', 'Você responde pelo projeto ' || j.nome, 'Os prazos dele passam a chegar para você aqui no sino.', j.codigo);
  END IF;
  IF n = 0 THEN RETURN j.codigo; END IF;
  v_mudou := array_remove(ARRAY[CASE WHEN j.nome <> a.nome THEN 'nome, antes ' || a.nome END, CASE WHEN j.medida <> a.medida THEN 'jeito de medir' END,
    CASE WHEN j.situacao IS DISTINCT FROM a.situacao THEN 'situação' END, CASE WHEN j.financiador IS DISTINCT FROM a.financiador THEN 'financiador' END, CASE WHEN j.contrato IS DISTINCT FROM a.contrato THEN 'número do instrumento' END,
    CASE WHEN j.sei IS DISTINCT FROM a.sei THEN 'processo no SEI' END, CASE WHEN j.objetivo IS DISTINCT FROM a.objetivo THEN 'objetivo' END, CASE WHEN j.valor IS DISTINCT FROM a.valor THEN 'valor' END,
    CASE WHEN j.inicio IS DISTINCT FROM a.inicio THEN 'início' END, CASE WHEN j.fim IS DISTINCT FROM a.fim THEN 'fim' || coalesce(', antes ' || _prj_br(a.fim), '') END,
    CASE WHEN j.setor_id IS DISTINCT FROM a.setor_id THEN 'setor' END, CASE WHEN j.responsavel_id IS DISTINCT FROM a.responsavel_id THEN 'responsável' END], NULL);
  IF cardinality(v_mudou) > 0 THEN PERFORM _prj_evento(j.codigo, 'mudou o cadastro: ' || array_to_string(v_mudou, '; ')); END IF;
  RETURN j.codigo;
END $$;
CREATE OR REPLACE FUNCTION prj_pessoas_salvar(p_codigo text, p_cuida uuid[], p_acompanha uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(true); j projetos_institucionais := _prj_exigir(p_codigo, e); x record; v_novos uuid[];
BEGIN
  p_cuida := coalesce(p_cuida, '{}'); p_acompanha := coalesce(p_acompanha, '{}');
  IF cardinality(p_cuida) + cardinality(p_acompanha) > 60 THEN RAISE EXCEPTION 'projetos: São no máximo 60 pessoas.'; END IF;
  SELECT array_agg(q) INTO v_novos FROM (SELECT unnest(p_cuida || p_acompanha) AS q) z WHERE NOT EXISTS (SELECT 1 FROM prj_pessoas y WHERE y.projeto = j.codigo AND y.usuario_id = q AND y.ativo);
  IF EXISTS (SELECT 1 FROM unnest(v_novos) q WHERE NOT _prj_conta(q)) THEN RAISE EXCEPTION 'projetos: Há uma pessoa que não abre os projetos no Sigabio.'; END IF;
  UPDATE prj_pessoas SET ativo = false, por = e.eu WHERE projeto = j.codigo AND ativo AND NOT usuario_id = ANY (p_cuida || p_acompanha);
  FOR x IN SELECT q, min(papel) AS papel FROM (SELECT unnest(p_cuida) AS q, 'cuida' AS papel UNION ALL SELECT unnest(p_acompanha), 'acompanha') z GROUP BY q LOOP
    INSERT INTO prj_pessoas (projeto, usuario_id, papel, por) VALUES (j.codigo, x.q, CASE WHEN x.q = ANY (p_cuida) THEN 'cuida' ELSE 'acompanha' END, e.eu)
      ON CONFLICT (projeto, usuario_id) DO UPDATE SET papel = excluded.papel, desde = CASE WHEN prj_pessoas.ativo THEN prj_pessoas.desde ELSE now() END, ativo = true, por = excluded.por;
  END LOOP;
  PERFORM _prj_evento(j.codigo, 'mudou a equipe do projeto');
  PERFORM _prj_avisar(v_novos, 'prj_pessoa', 'Você está no projeto ' || j.nome, 'Veja as entregas, os prazos e os documentos dele.', j.codigo);
END $$;

-- ── Gravar: entregas e metas ────────────────────────────────
CREATE OR REPLACE FUNCTION _prj_sit_nome(p text, p_meta boolean) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'nao_iniciada' THEN 'não iniciada' WHEN 'andamento' THEN 'em andamento' WHEN 'concluida' THEN CASE WHEN p_meta THEN 'cumprida, à espera do financiador' ELSE 'concluída' END WHEN 'certificada' THEN 'certificada' WHEN 'nao_atingida' THEN 'não atingida' ELSE 'cancelada' END
$$;
-- p traz só o que mudou
CREATE OR REPLACE FUNCTION prj_item_salvar(p_id uuid, p_projeto text, p jsonb, p_versao integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais; i prj_itens; a prj_itens; v_meta boolean; v_oque text;
BEGIN
  IF p_id IS NOT NULL THEN SELECT projeto INTO p_projeto FROM prj_itens WHERE id = p_id AND ativo; END IF;
  j := _prj_exigir(p_projeto, e); v_meta := j.medida = 'metas'; v_oque := CASE WHEN v_meta THEN 'a meta' ELSE 'a entrega' END;
  IF j.itens IS NOT NULL THEN RAISE EXCEPTION 'projetos: As entregas deste projeto são controladas na tela dele.'; END IF;
  IF p_id IS NULL THEN
    i.projeto := j.codigo; i.situacao := 'nao_iniciada';
    IF v_meta THEN
      i.ano := nullif(p->>'ano', '')::smallint;
      IF i.ano IS NULL OR i.ano NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'projetos: Diga de que ano é a meta.'; END IF;
    END IF;
  ELSE
    SELECT * INTO i FROM prj_itens WHERE id = p_id FOR UPDATE; a := i;
    IF p_versao IS NOT NULL AND p_versao <> i.versao THEN RAISE EXCEPTION 'projetos: Alguém mudou isto enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  END IF;
  IF p_id IS NULL OR p ? 'nome' THEN i.nome := _pat_txt(p->>'nome'); END IF;
  IF length(coalesce(i.nome, '')) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'projetos: O nome vai de 3 a 300 letras.'; END IF;
  IF p ? 'codigo' THEN i.codigo := left(_pat_txt(p->>'codigo'), 20); END IF;
  IF p ? 'valor' THEN i.valor := nullif(p->>'valor', '')::numeric; IF i.valor < 0 THEN RAISE EXCEPTION 'projetos: Confira o valor.'; END IF; END IF;
  IF p ? 'prazo' THEN i.prazo := _prj_data(p->>'prazo', 'Prazo'); END IF;
  IF p ? 'observacao' THEN i.observacao := left(nullif(btrim(p->>'observacao'), ''), 2000); END IF;
  IF p ? 'responsavel_id' THEN
    i.responsavel_id := nullif(p->>'responsavel_id', '')::uuid;
    IF i.responsavel_id IS NOT NULL AND i.responsavel_id IS DISTINCT FROM a.responsavel_id AND NOT _prj_conta(i.responsavel_id) THEN RAISE EXCEPTION 'projetos: Essa pessoa não abre os projetos no Sigabio.'; END IF;
  END IF;
  IF p ? 'situacao' THEN i.situacao := coalesce(p->>'situacao', ''); END IF;
  IF i.situacao NOT IN ('nao_iniciada', 'andamento', 'concluida', 'cancelada') AND NOT (v_meta AND i.situacao IN ('certificada', 'nao_atingida')) THEN RAISE EXCEPTION 'projetos: Escolha a situação na lista.'; END IF;
  IF p ? 'nota' THEN i.nota := nullif(p->>'nota', '')::numeric; END IF;
  IF i.situacao NOT IN ('certificada', 'nao_atingida') THEN i.nota := NULL; END IF;
  IF i.nota NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'projetos: A nota vai de 0 a 100%%.'; END IF;
  IF p ? 'concluido_em' THEN i.concluido_em := _prj_data(p->>'concluido_em', 'Concluída em'); END IF;
  IF i.situacao IN ('nao_iniciada', 'andamento', 'cancelada') THEN i.concluido_em := NULL;
  ELSIF i.concluido_em IS NULL THEN i.concluido_em := _tarefa_hoje();
  ELSIF i.concluido_em > _tarefa_hoje() THEN RAISE EXCEPTION 'projetos: A data de conclusão não pode ser no futuro.'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO prj_itens (projeto, ano, codigo, nome, valor, situacao, prazo, responsavel_id, nota, concluido_em, observacao, ordem, criado_por)
      VALUES (i.projeto, i.ano, i.codigo, i.nome, i.valor, i.situacao, i.prazo, i.responsavel_id, i.nota, i.concluido_em, i.observacao, (SELECT coalesce(max(ordem), 0) + 1 FROM prj_itens WHERE projeto = j.codigo), e.eu) RETURNING id INTO i.id;
    PERFORM _prj_evento(j.codigo, 'cadastrou ' || v_oque || ' ' || concat_ws(' ', i.codigo, i.nome));
  ELSE
    UPDATE prj_itens SET codigo = i.codigo, nome = i.nome, valor = i.valor, situacao = i.situacao, prazo = i.prazo, responsavel_id = i.responsavel_id, nota = i.nota, concluido_em = i.concluido_em, observacao = i.observacao, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
    PERFORM _prj_evento(j.codigo, CASE WHEN i.situacao <> a.situacao THEN 'pôs ' || v_oque || ' ' || concat_ws(' ', i.codigo, i.nome) || ' como ' || _prj_sit_nome(i.situacao, v_meta) || coalesce(', ' || replace(trim_scale(i.nota)::text, '.', ',') || '%', '')
      ELSE 'mudou ' || v_oque || ' ' || concat_ws(' ', i.codigo, i.nome) || CASE WHEN i.prazo IS DISTINCT FROM a.prazo THEN ', prazo ' || coalesce(_prj_br(i.prazo), 'em aberto') || coalesce(', antes ' || _prj_br(a.prazo), '') ELSE '' END END);
  END IF;
  RETURN i.id;
END $$;
-- Várias de uma vez, uma por linha: "1.2 Nome da entrega". Linha igual a uma que já existe é pulada. Devolve quantas entraram.
CREATE OR REPLACE FUNCTION prj_itens_colar(p_projeto text, p_ano integer, p_linhas text[]) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais := _prj_exigir(p_projeto, e); x text; v_cod text; v_nome text; m text[]; n int := 0; o int;
BEGIN
  IF j.itens IS NOT NULL THEN RAISE EXCEPTION 'projetos: As entregas deste projeto são controladas na tela dele.'; END IF;
  IF j.medida = 'metas' AND (p_ano IS NULL OR p_ano NOT BETWEEN 2000 AND 2100) THEN RAISE EXCEPTION 'projetos: Diga de que ano são as metas.'; END IF;
  IF j.medida <> 'metas' THEN p_ano := NULL; END IF;
  IF cardinality(coalesce(p_linhas, '{}')) > 300 THEN RAISE EXCEPTION 'projetos: São no máximo 300 linhas por vez.'; END IF;
  SELECT coalesce(max(ordem), 0) INTO o FROM prj_itens WHERE projeto = j.codigo;
  FOREACH x IN ARRAY coalesce(p_linhas, '{}') LOOP
    x := _pat_txt(x);
    CONTINUE WHEN x IS NULL;
    -- "1.2 Nome", "I.4 Nome", "3 - Nome", "M3) Nome" têm número; "2 notebooks" e "10-15 visitas", não
    m := coalesce(regexp_match(x, '^([A-Za-z]{1,4}\.[0-9]{1,3}(?:\.[0-9]{1,3})*|[0-9]{1,3}(?:\.[0-9]{1,3})+)[ .):–-]+(.{3,})$'), regexp_match(x, '^([A-Za-z]{0,4}[0-9]{1,3}) *[.):–-]+ +(.{3,})$'));
    v_cod := CASE WHEN m IS NOT NULL AND length(m[1]) <= 20 THEN m[1] END; v_nome := left(CASE WHEN v_cod IS NULL THEN x ELSE m[2] END, 300);
    IF length(v_nome) < 3 THEN RAISE EXCEPTION 'projetos: Linha curta demais: "%".', x; END IF;
    CONTINUE WHEN EXISTS (SELECT 1 FROM prj_itens i WHERE i.projeto = j.codigo AND i.ativo AND i.ano IS NOT DISTINCT FROM p_ano::smallint AND lower(i.nome) = lower(v_nome) AND i.codigo IS NOT DISTINCT FROM v_cod);
    o := o + 1; n := n + 1;
    INSERT INTO prj_itens (projeto, ano, codigo, nome, ordem, criado_por) VALUES (j.codigo, p_ano, v_cod, v_nome, o, e.eu);
  END LOOP;
  IF n > 0 THEN PERFORM _prj_evento(j.codigo, 'cadastrou ' || n || CASE WHEN j.medida = 'metas' THEN CASE WHEN n = 1 THEN ' meta de ' ELSE ' metas de ' END || p_ano ELSE CASE WHEN n = 1 THEN ' entrega' ELSE ' entregas' END END); END IF;
  RETURN n;
END $$;
-- As metas de um ano viram as do outro: nome, número e responsável; a situação recomeça e o prazo anda junto
CREATE OR REPLACE FUNCTION prj_metas_copiar(p_projeto text, p_de integer, p_para integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais := _prj_exigir(p_projeto, e); n int;
BEGIN
  IF j.medida <> 'metas' OR j.itens IS NOT NULL THEN RAISE EXCEPTION 'projetos: Só projeto medido por metas tem metas por ano.'; END IF;
  IF p_para IS NULL OR p_para NOT BETWEEN 2000 AND 2100 OR p_para = p_de THEN RAISE EXCEPTION 'projetos: Diga para que ano copiar.'; END IF;
  IF EXISTS (SELECT 1 FROM prj_itens WHERE projeto = j.codigo AND ativo AND ano = p_para) THEN RAISE EXCEPTION 'projetos: Já há metas cadastradas em %.', p_para; END IF;
  INSERT INTO prj_itens (projeto, ano, codigo, nome, valor, prazo, responsavel_id, ordem, criado_por)
    SELECT projeto, p_para, codigo, nome, valor, (prazo + make_interval(years => p_para - p_de))::date, responsavel_id, ordem, e.eu FROM prj_itens WHERE projeto = j.codigo AND ativo AND ano = p_de AND situacao <> 'cancelada' ORDER BY ordem;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'projetos: Não há metas em % para copiar.', p_de; END IF;
  PERFORM _prj_evento(j.codigo, 'copiou ' || n || ' metas de ' || p_de || ' para ' || p_para);
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION prj_item_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); i prj_itens; j projetos_institucionais;
BEGIN
  SELECT * INTO i FROM prj_itens WHERE id = p_id AND ativo; j := _prj_exigir(i.projeto, e);
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'projetos: Diga por que está tirando.'; END IF;
  UPDATE prj_itens SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
  PERFORM _prj_evento(j.codigo, 'tirou ' || CASE WHEN i.ano IS NULL THEN 'a entrega ' ELSE 'a meta ' END || concat_ws(' ', i.codigo, i.nome), p_motivo);
END $$;

-- ── Gravar: prazos ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION prj_prazo_salvar(p_id uuid, p_projeto text, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais; z prj_prazos; a prj_prazos;
BEGIN
  IF p_id IS NOT NULL THEN SELECT * INTO z FROM prj_prazos WHERE id = p_id AND ativo; p_projeto := z.projeto; END IF;
  j := _prj_exigir(p_projeto, e); a := z;
  IF z.concluido_em IS NOT NULL THEN RAISE EXCEPTION 'projetos: Este prazo já foi cumprido.'; END IF;
  IF p_id IS NULL OR p ? 'titulo' THEN z.titulo := _pat_txt(p->>'titulo'); END IF;
  IF length(coalesce(z.titulo, '')) NOT BETWEEN 3 AND 160 THEN RAISE EXCEPTION 'projetos: Diga o que precisa ser feito, em 3 a 160 letras.'; END IF;
  IF p_id IS NULL OR p ? 'data' THEN z.data := _prj_data(p->>'data', 'Até quando'); END IF;
  IF z.data IS NULL THEN RAISE EXCEPTION 'projetos: Falta dizer até quando.'; END IF;
  IF p ? 'todo_ano' THEN z.todo_ano := (p->>'todo_ano')::boolean; END IF;
  IF p ? 'observacao' THEN z.observacao := left(nullif(btrim(p->>'observacao'), ''), 1000); END IF;
  IF p ? 'responsavel_id' THEN
    z.responsavel_id := nullif(p->>'responsavel_id', '')::uuid;
    IF z.responsavel_id IS NOT NULL AND z.responsavel_id IS DISTINCT FROM a.responsavel_id AND NOT _prj_conta(z.responsavel_id) THEN RAISE EXCEPTION 'projetos: Essa pessoa não abre os projetos no Sigabio.'; END IF;
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO prj_prazos (projeto, titulo, data, todo_ano, responsavel_id, observacao, criado_por) VALUES (j.codigo, z.titulo, z.data, coalesce(z.todo_ano, false), z.responsavel_id, z.observacao, e.eu) RETURNING id INTO z.id;
    PERFORM _prj_evento(j.codigo, 'marcou o prazo "' || z.titulo || '" para ' || _prj_br(z.data));
  ELSE
    UPDATE prj_prazos SET titulo = z.titulo, data = z.data, todo_ano = z.todo_ano, responsavel_id = z.responsavel_id, observacao = z.observacao, atualizado_em = now() WHERE id = z.id;
    PERFORM _prj_evento(j.codigo, 'mudou o prazo "' || z.titulo || '"' || CASE WHEN z.data <> a.data THEN ' para ' || _prj_br(z.data) || ', antes ' || _prj_br(a.data) ELSE '' END);
  END IF;
  RETURN z.id;
END $$;
-- Cumprir. O que se repete todo ano já deixa o seguinte marcado.
CREATE OR REPLACE FUNCTION prj_prazo_concluir(p_id uuid, p_em text) RETURNS date LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); z prj_prazos; j projetos_institucionais; v_em date := coalesce(_prj_data(p_em, 'Cumprido em'), _tarefa_hoje()); v_prox date;
BEGIN
  SELECT * INTO z FROM prj_prazos WHERE id = p_id AND ativo; j := _prj_exigir(z.projeto, e);
  SELECT * INTO z FROM prj_prazos WHERE id = p_id FOR UPDATE;
  IF z.concluido_em IS NOT NULL THEN RAISE EXCEPTION 'projetos: Este prazo já foi cumprido.'; END IF;
  IF v_em > _tarefa_hoje() THEN RAISE EXCEPTION 'projetos: A data não pode ser no futuro.'; END IF;
  UPDATE prj_prazos SET concluido_em = v_em, concluido_por = e.eu, atualizado_em = now() WHERE id = z.id;
  PERFORM _prj_evento(j.codigo, 'cumpriu o prazo "' || z.titulo || '" em ' || _prj_br(v_em) || CASE WHEN v_em > z.data THEN ', ' || (v_em - z.data) || CASE WHEN v_em - z.data = 1 THEN ' dia' ELSE ' dias' END || ' depois' ELSE '' END);
  IF z.todo_ano THEN
    v_prox := (z.data + interval '1 year')::date;
    INSERT INTO prj_prazos (projeto, titulo, data, todo_ano, responsavel_id, observacao, anterior_id, criado_por) VALUES (z.projeto, z.titulo, v_prox, true, z.responsavel_id, z.observacao, z.id, e.eu) ON CONFLICT (anterior_id) DO NOTHING;
  END IF;
  RETURN v_prox;
END $$;
CREATE OR REPLACE FUNCTION prj_prazo_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); z prj_prazos; j projetos_institucionais;
BEGIN
  SELECT * INTO z FROM prj_prazos WHERE id = p_id AND ativo; j := _prj_exigir(z.projeto, e);
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'projetos: Diga por que está tirando.'; END IF;
  UPDATE prj_prazos SET ativo = false, atualizado_em = now() WHERE id = z.id;
  PERFORM _prj_evento(j.codigo, 'tirou o prazo "' || z.titulo || '"', p_motivo);
END $$;

-- ── Arquivos: bucket privado, na pasta do projeto. Ninguém troca nem apaga ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('projetos', 'projetos', false, 26214400, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/csv', 'application/zip', 'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']) ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION prj_arquivo_guardar(p_projeto text, p_caminho text, p_nome text, p_tipo text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); j projetos_institucionais := _prj_exigir(p_projeto, e); v uuid; v_nome text := coalesce(nullif(left(btrim(coalesce(p_nome, '')), 200), ''), 'arquivo');
BEGIN
  IF coalesce(p_tipo, '') NOT IN ('instrumento', 'plano', 'relatorio', 'oficio', 'outro') THEN RAISE EXCEPTION 'projetos: Diga que documento é.'; END IF;
  IF p_caminho IS NULL OR split_part(p_caminho, '/', 1) <> j.codigo OR split_part(p_caminho, '/', 2) !~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$' OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'projetos' AND name = p_caminho) THEN RAISE EXCEPTION 'projetos: O arquivo não chegou. Envie de novo.'; END IF;
  INSERT INTO prj_arquivos (projeto, tipo, nome, caminho, enviado_por) VALUES (j.codigo, p_tipo, v_nome, p_caminho, e.eu) RETURNING id INTO v;
  PERFORM _prj_evento(j.codigo, 'guardou o documento "' || v_nome || '"');
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION prj_arquivo_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo := _prj_eu(); a prj_arquivos; j projetos_institucionais;
BEGIN
  SELECT * INTO a FROM prj_arquivos WHERE id = p_id AND ativo; j := _prj_exigir(a.projeto, e);
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'projetos: Diga por que está tirando.'; END IF;
  UPDATE prj_arquivos SET ativo = false WHERE id = a.id;
  PERFORM _prj_evento(j.codigo, 'tirou o documento "' || a.nome || '"', p_motivo);
END $$;
CREATE OR REPLACE FUNCTION prj_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e prj_escopo; j projetos_institucionais; v text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  BEGIN e := _prj_eu(); EXCEPTION WHEN insufficient_privilege THEN RETURN false; END;
  SELECT * INTO j FROM projetos_institucionais WHERE codigo = split_part(p_caminho, '/', 1);
  IF NOT FOUND THEN RETURN false; END IF;
  v := _prj_papel(j, e);
  IF p_acao = 'enviar' THEN RETURN v IN ('gere', 'cuida') AND split_part(p_caminho, '/', 2) ~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$' AND split_part(p_caminho, '/', 3) = ''; END IF;
  RETURN v <> 'resumo' AND (EXISTS (SELECT 1 FROM prj_arquivos a WHERE a.caminho = p_caminho AND a.ativo) OR (v IN ('gere', 'cuida') AND NOT EXISTS (SELECT 1 FROM prj_arquivos a WHERE a.caminho = p_caminho)));
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'projetos_ler') THEN
    CREATE POLICY projetos_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'projetos' AND prj_arquivo_pode(name, 'ler'));
    CREATE POLICY projetos_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'projetos' AND prj_arquivo_pode(name, 'enviar'));
  END IF;
END $$;

-- ── A lista é uma só: Patrimônio e Reuniões acompanham ──────
-- Encerrado aqui = fora das escolhas do Patrimônio, e o contrário. Nome novo vale também nas reuniões já marcadas.
CREATE OR REPLACE FUNCTION _prj_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.situacao IS DISTINCT FROM OLD.situacao THEN NEW.ativo := NEW.situacao IS DISTINCT FROM 'encerrado' AND (TG_OP = 'UPDATE' OR NEW.ativo);
  ELSIF NEW.ativo IS DISTINCT FROM OLD.ativo THEN NEW.situacao := CASE WHEN NOT NEW.ativo THEN 'encerrado' WHEN NEW.situacao = 'encerrado' THEN 'execucao' ELSE NEW.situacao END; END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_prj_antes BEFORE INSERT OR UPDATE ON projetos_institucionais FOR EACH ROW EXECUTE FUNCTION _prj_antes();
CREATE OR REPLACE FUNCTION _prj_reunioes_lista() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE tarefa_tipos t SET campos = z.novo FROM (
    SELECT codigo, (SELECT jsonb_agg(CASE WHEN c->>'chave' = 'projeto' THEN c || jsonb_build_object('opcoes', (SELECT coalesce(jsonb_agg(nome ORDER BY nome), '[]') FROM projetos_institucionais)) ELSE c END ORDER BY n) FROM jsonb_array_elements(campos) WITH ORDINALITY q(c, n)) AS novo
      FROM tarefa_tipos WHERE codigo = 'reuniao') z
   WHERE t.codigo = z.codigo AND z.novo IS DISTINCT FROM t.campos
$$;
CREATE OR REPLACE FUNCTION _prj_depois() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.nome = OLD.nome THEN RETURN NULL; END IF;
  PERFORM _prj_reunioes_lista();
  IF TG_OP = 'UPDATE' THEN UPDATE tarefas SET dados = jsonb_set(dados, '{projeto}', to_jsonb(NEW.nome)) WHERE tipo = 'reuniao' AND dados->>'projeto' = OLD.nome; END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_prj_depois AFTER INSERT OR UPDATE OF nome ON projetos_institucionais FOR EACH ROW EXECUTE FUNCTION _prj_depois();

-- No Patrimônio, quem cuida ou acompanha o projeto passa a ver os bens dele, como já acontece com quem abre Fundo Amazônia e ASL
DO $$ DECLARE d text := pg_get_functiondef('public._pat_escopo(uuid)'::regprocedure); a text := 'FROM projetos_institucionais WHERE modulo IS NOT NULL AND nivel_efetivo(p, modulo) IN (''visualizar'', ''editar''))'; BEGIN
  IF d LIKE '%prj_pessoas%' THEN RETURN; END IF;
  IF position(a in d) = 0 THEN RAISE EXCEPTION '481: _pat_escopo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, a, 'FROM projetos_institucionais j WHERE (modulo IS NOT NULL AND nivel_efetivo(p, modulo) IN (''visualizar'', ''editar'')) OR responsavel_id = p OR EXISTS (SELECT 1 FROM prj_pessoas x WHERE x.projeto = j.codigo AND x.usuario_id = p AND x.ativo))');
END $$;

-- ── Os três que faltavam entram só com o nome: o resto se completa na tela ──
INSERT INTO projetos_institucionais (codigo, nome, medida, financiador, frase_etiqueta, ordem) VALUES
  ('rem', 'REM', 'entregas', NULL, 'Adquirido com recursos do Programa REM', 30),
  ('progestao', 'Progestão', 'metas', 'Agência Nacional de Águas e Saneamento Básico (ANA)', 'Adquirido com recursos do Progestão', 40),
  ('fundo-clima', 'Fundo Clima', 'entregas', NULL, 'Adquirido com recursos do Fundo Clima', 50) ON CONFLICT (codigo) DO NOTHING;
SELECT _prj_reunioes_lista();

-- ── Rotina diária: prazos no sino ───────────────────────────
-- Prazo e entrega: 60, 30, 7 e 1 dia antes; vencido, na hora e a cada 7 dias, até quatro vezes. Fim do projeto: 120, 60 e 30 dias antes.
-- Vai para quem responde pelo prazo e pelo projeto; sem ninguém, para quem gere. O que vem da tela própria não avisa por aqui.
CREATE OR REPLACE FUNCTION prj_rotina() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j projetos_institucionais; p record; v_dias int; v_marca text; v_quem uuid[]; n int := 0; h date := _tarefa_hoje();
BEGIN
  FOR j IN SELECT * FROM projetos_institucionais WHERE situacao IS DISTINCT FROM 'encerrado' LOOP
    FOR p IN SELECT * FROM _prj_prazos_abertos(j) WHERE origem <> 'tela' LOOP
      v_dias := p.data - h; v_marca := NULL;
      IF v_dias < 0 THEN IF (-v_dias - 1) / 7 < 4 THEN v_marca := 'v' || (-v_dias - 1) / 7; END IF;
      ELSE SELECT 'd' || min(x) INTO v_marca FROM unnest(CASE WHEN p.origem = 'fim' THEN ARRAY[30, 60, 120] ELSE ARRAY[1, 7, 30, 60] END) x WHERE v_dias <= x; END IF;
      CONTINUE WHEN v_marca IS NULL;
      INSERT INTO prj_avisos (chave) VALUES (concat_ws('|', p.id, p.data, v_marca)) ON CONFLICT DO NOTHING;
      CONTINUE WHEN NOT FOUND;
      v_quem := ARRAY(SELECT q FROM unnest(ARRAY[p.responsavel_id, j.responsavel_id]) q WHERE _prj_conta(q));
      IF cardinality(v_quem) = 0 THEN v_quem := ARRAY(SELECT id FROM usuarios WHERE ativo AND nivel_efetivo(id, 'projetos') = 'editar'); END IF;
      PERFORM _prj_avisar(v_quem, CASE WHEN p.origem = 'fim' THEN 'prj_fim' ELSE 'prj_prazo' END,
        CASE WHEN v_dias < 0 THEN 'Prazo vencido: ' WHEN v_dias = 0 THEN 'É hoje: ' WHEN v_dias = 1 THEN 'É amanhã: ' ELSE 'Faltam ' || v_dias || ' dias: ' END || CASE WHEN p.origem = 'fim' THEN 'fim do projeto ' || j.nome ELSE p.titulo END,
        CASE WHEN p.origem = 'fim' THEN CASE WHEN v_dias < 0 THEN 'O projeto passou do fim. Mude a data, se foi prorrogado, ou a situação para prestação de contas.' ELSE 'O projeto termina em ' || _prj_br(p.data) || '. Confira o que falta entregar.' END
          ELSE 'Projeto ' || j.nome || ', até ' || _prj_br(p.data) || '.' END, j.codigo);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('projetos-diario', '33 10 * * *', 'SELECT public.prj_rotina()'); END IF;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_prj\_%' OR proname LIKE 'prj\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'prj\_%' AND proname <> 'prj_rotina' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── Sino: o aviso leva ao projeto ───────────────────────────
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%projeto_codigo%' THEN RETURN; END IF;
  IF d NOT LIKE '%''chamado_id'', m.meta->>''chamado_id'')%' THEN RAISE EXCEPTION '481: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''chamado_id'', m.meta->>''chamado_id'')', '''chamado_id'', m.meta->>''chamado_id'', ''projeto_codigo'', m.meta->>''projeto_codigo'')');
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-034', 'Projetos da Secretaria', 'nucleo', ARRAY['projetos_institucionais', 'prj_itens', 'prj_prazos', 'prj_pessoas', 'prj_arquivos', 'prj_eventos'],
  'Acompanhar entregas, metas, prazos e documentos dos projetos e saber quem responde por cada um.', 'politica_publica',
  'Art. 7º, III, com o art. 23: execução de projetos e convênios da administração pública.',
  ARRAY['servidores e colaboradores da Secretaria', 'pessoas citadas em documentos dos projetos'],
  ARRAY['nome de quem responde, cuida ou acompanha', 'histórico de quem fez o quê e quando', 'dados que constem dos documentos guardados'],
  'coleta_direta', 'Escrito por quem cuida do projeto.', false, false, false,
  'Uso interno. Toda a equipe vê o nome do projeto, quem responde e o andamento; documentos e valores, só quem cuida, o setor e a chefia. Operadores: Supabase e Vercel.', true,
  'Enquanto durar o dever de prestar contas do projeto.',
  'Migration 481. Nenhuma leitura direta das tabelas; arquivos em bucket privado.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-034');
