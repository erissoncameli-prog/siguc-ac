-- 384 — Fundo Amazônia, fase 1 (produtos da SEMA no Contrato BNDES 24.2.0037.1)
--
-- Base única do controle do projeto, no vocabulário do Plano de Trabalho e do
-- Manual Operacional do Projeto (MOP): produtos → itens → processos,
-- pagamentos e prazos.
--
-- REPOSITÓRIO PÚBLICO: aqui vai só a estrutura. Valor de item, pagamento,
-- processo e responsável entram pela tela ou por carga direta no banco —
-- nunca em migration, fixture ou script versionado.
--
-- Pagamentos: a fonte é o relatório "Pagamentos de Empenhos" do SICAF.
--  • a chave é a nota de pagamento (nº/exercício): reimportar o relatório
--    acumulado atualiza, nunca duplica;
--  • a anulação fica na própria linha (valor_anulado); líquido é calculado;
--  • o item do Plano de Trabalho é ligado ao EMPENHO, não ao pagamento:
--    classificar um empenho classifica todos os pagamentos dele;
--  • fa_importar_sicaf() recusa relatório cuja soma não bate com o total
--    impresso nele, e relatório mais antigo que o último da mesma fonte.
--
-- Acesso: grupo próprio no catálogo ('Fundo Amazônia'), sem padrão de grupo —
-- quem não está listado abaixo fica sem acesso. As demais pessoas entram por
-- credenciamento ou permissão individual.

INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('fundo-amazonia', 'Fundo Amazônia', 'Fundo Amazônia', 'fundo-amazonia', '../pages/fundo-amazonia.html', 10, true)
ON CONFLICT (chave) DO NOTHING;

INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT v.perfil::perfil_usuario, m.id, v.nivel::nivel_acesso
  FROM modulos m
 CROSS JOIN (VALUES ('super_admin', 'editar'), ('diretor', 'editar'), ('secretario', 'visualizar')) AS v(perfil, nivel)
 WHERE m.chave = 'fundo-amazonia'
ON CONFLICT (perfil, modulo_id) DO NOTHING;

-- ── Tabelas ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fa_produtos (
  codigo        text PRIMARY KEY CHECK (codigo ~ '^P[0-9]{1,2}$'),
  ordem         int  NOT NULL DEFAULT 0,
  nome          text NOT NULL,
  area          text,
  valor         numeric(14,2) NOT NULL CHECK (valor >= 0),
  fisico_pct    numeric(5,2) CHECK (fisico_pct BETWEEN 0 AND 100),
  fisico_data   date,
  fisico_fonte  text,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  -- percentual sem data e fonte é o número que ninguém sabe defender depois
  CHECK (fisico_pct IS NULL OR (fisico_data IS NOT NULL AND btrim(coalesce(fisico_fonte, '')) <> ''))
);

CREATE TABLE IF NOT EXISTS fa_itens (
  codigo        text PRIMARY KEY CHECK (codigo ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  produto       text NOT NULL REFERENCES fa_produtos(codigo),
  ordem         int  NOT NULL DEFAULT 0,
  rubrica       text,
  descricao     text NOT NULL,
  quantidade    numeric(14,2),
  unidade       text,
  valor         numeric(14,2) NOT NULL CHECK (valor >= 0),
  situacao      text NOT NULL DEFAULT 'nao_iniciado'
                CHECK (situacao IN ('nao_iniciado', 'em_contratacao', 'em_execucao', 'concluido', 'cancelado')),
  responsavel   text,
  observacao    text,
  -- Pago em exercício cujo relatório do SICAF ainda não foi importado. Ao
  -- importar aquele exercício, volta a zero (a tela avisa enquanto não volta).
  pago_anterior     numeric(14,2) NOT NULL DEFAULT 0 CHECK (pago_anterior >= 0),
  pago_anterior_ano int,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (pago_anterior = 0 OR pago_anterior_ano IS NOT NULL),
  CHECK ('P' || split_part(codigo, '.', 1) = produto)
);

CREATE TABLE IF NOT EXISTS fa_processos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item          text NOT NULL REFERENCES fa_itens(codigo),
  numero_sei    text,
  assunto       text NOT NULL,
  etapa         text NOT NULL DEFAULT 'instrucao'
                CHECK (etapa IN ('instrucao', 'seplan_ugp', 'selic', 'pge', 'contratacao', 'execucao', 'concluido', 'suspenso')),
  com_quem      text,
  desde         date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Rio_Branco')::date,
  proximo_passo text,
  responsavel   text,
  prazo         date,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fa_processos_item ON fa_processos (item);

CREATE TABLE IF NOT EXISTS fa_processos_historico (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  processo_id uuid NOT NULL REFERENCES fa_processos(id),
  etapa       text NOT NULL,
  com_quem    text,
  desde       date NOT NULL,
  usuario_id  uuid,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fa_proc_hist ON fa_processos_historico (processo_id, id);

CREATE TABLE IF NOT EXISTS fa_empenhos (
  empenho       text PRIMARY KEY,
  item          text REFERENCES fa_itens(codigo),
  credor        text,
  historico     text,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fa_importacoes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exercicio      int  NOT NULL,
  fonte          text NOT NULL,
  periodo_fim    date NOT NULL,
  arquivo        text,
  pagamentos     int  NOT NULL,
  total_liquido  numeric(14,2) NOT NULL,
  usuario_id     uuid,
  criado_em      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fa_pagamentos (
  nota          text PRIMARY KEY,
  exercicio     int  NOT NULL,
  data          date NOT NULL,
  credor        text NOT NULL,
  empenho       text NOT NULL REFERENCES fa_empenhos(empenho),
  programa      text,
  despesa       text,
  fonte         text NOT NULL,
  valor         numeric(14,2) NOT NULL CHECK (valor >= 0),
  valor_anulado numeric(14,2) NOT NULL DEFAULT 0 CHECK (valor_anulado >= 0),
  valor_liquido numeric(14,2) GENERATED ALWAYS AS (valor - valor_anulado) STORED,
  importacao_id uuid REFERENCES fa_importacoes(id),
  criado_em     timestamptz NOT NULL DEFAULT now(),
  CHECK (valor_anulado <= valor)
);
CREATE INDEX IF NOT EXISTS idx_fa_pag_empenho ON fa_pagamentos (empenho);

CREATE TABLE IF NOT EXISTS fa_prazos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo        text NOT NULL,
  data          date NOT NULL,
  produto       text REFERENCES fa_produtos(codigo),
  responsavel   text,
  observacao    text,
  concluido_em  date,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- ── RLS ─────────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fa_produtos','fa_itens','fa_processos','fa_processos_historico','fa_empenhos',
                           'fa_importacoes','fa_pagamentos','fa_prazos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_ver', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (pode_ver(''fundo-amazonia''))', t || '_ver', t);
  END LOOP;
  -- Edição direta só do que a tela edita. Pagamento e importação: só pela RPC.
  -- Nada se apaga (sem policy de DELETE): prazo se conclui, processo se encerra.
  FOREACH t IN ARRAY ARRAY['fa_produtos','fa_itens','fa_processos','fa_empenhos','fa_prazos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_upd', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE TO authenticated USING (pode_editar(''fundo-amazonia'')) WITH CHECK (pode_editar(''fundo-amazonia''))', t || '_upd', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['fa_processos','fa_prazos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_ins', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT TO authenticated WITH CHECK (pode_editar(''fundo-amazonia''))', t || '_ins', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['fa_produtos','fa_itens','fa_processos','fa_empenhos','fa_prazos'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_atualizado_em()', 'trg_' || t || '_touch', t);
  END LOOP;
END $$;

CREATE OR REPLACE TRIGGER trg_trilha_fa_produtos AFTER INSERT OR UPDATE ON fa_produtos
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('codigo');
CREATE OR REPLACE TRIGGER trg_trilha_fa_itens AFTER INSERT OR UPDATE ON fa_itens
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('codigo');
CREATE OR REPLACE TRIGGER trg_trilha_fa_processos AFTER INSERT OR UPDATE ON fa_processos
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');
CREATE OR REPLACE TRIGGER trg_trilha_fa_prazos AFTER INSERT OR UPDATE ON fa_prazos
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');

-- ── Processo: mudou de etapa ou de mão, zera a contagem ─────
CREATE OR REPLACE FUNCTION fa_processo_desde()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- data informada na tela (processo que já estava parado) prevalece
  IF (NEW.etapa, NEW.com_quem) IS DISTINCT FROM (OLD.etapa, OLD.com_quem) AND NEW.desde = OLD.desde THEN
    NEW.desde := (now() AT TIME ZONE 'America/Rio_Branco')::date;
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_fa_processo_desde BEFORE UPDATE ON fa_processos
  FOR EACH ROW EXECUTE FUNCTION fa_processo_desde();

CREATE OR REPLACE FUNCTION fa_processo_historico()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (NEW.etapa, NEW.com_quem, NEW.desde) IS DISTINCT FROM (OLD.etapa, OLD.com_quem, OLD.desde) THEN
    INSERT INTO fa_processos_historico (processo_id, etapa, com_quem, desde, usuario_id)
    VALUES (NEW.id, NEW.etapa, NEW.com_quem, NEW.desde, auth.uid());
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_fa_processo_historico AFTER INSERT OR UPDATE ON fa_processos
  FOR EACH ROW EXECUTE FUNCTION fa_processo_historico();
REVOKE ALL ON FUNCTION fa_processo_desde(), fa_processo_historico() FROM PUBLIC, anon, authenticated;

-- ── Leitura: uma chamada com tudo o que a tela usa ──────────
CREATE OR REPLACE FUNCTION fa_dados()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_ver('fundo-amazonia'), false) THEN
    RAISE EXCEPTION 'fundo-amazonia: sem acesso' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'pode_editar', coalesce(pode_editar('fundo-amazonia'), false),
    'produtos',    (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.ordem), '[]') FROM fa_produtos p),
    'itens',       (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.ordem), '[]') FROM fa_itens i),
    'processos',   (SELECT coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('historico',
                      (SELECT coalesce(jsonb_agg(jsonb_build_object('etapa', h.etapa, 'com_quem', h.com_quem, 'desde', h.desde) ORDER BY h.id), '[]')
                         FROM fa_processos_historico h WHERE h.processo_id = x.id)) ORDER BY x.desde), '[]') FROM fa_processos x),
    'empenhos',    (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.empenho), '[]') FROM fa_empenhos e),
    'pagamentos',  (SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.data DESC, g.nota DESC), '[]') FROM fa_pagamentos g),
    'importacoes', (SELECT coalesce(jsonb_agg(to_jsonb(m) - 'usuario_id' ORDER BY m.criado_em DESC), '[]') FROM fa_importacoes m),
    'prazos',      (SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.data), '[]') FROM fa_prazos z)
  );
END $$;

-- ── Importação do relatório do SICAF ────────────────────────
-- p = { exercicio, fonte, periodo_fim, arquivo, total_liquido,
--       pagamentos: [{ nota, data, credor, empenho, programa, despesa, valor, valor_anulado, historico, item }] }
-- `item` é a sugestão conferida na tela; só preenche empenho ainda sem item.
CREATE OR REPLACE FUNCTION fa_importar_sicaf(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ex    int  := (p->>'exercicio')::int;
  v_fonte text := p->>'fonte';
  v_fim   date := (p->>'periodo_fim')::date;
  v_total numeric := round((p->>'total_liquido')::numeric, 2);
  v_soma  numeric;
  v_n     int;
  v_novos int;
  v_ult   date;
  v_id    uuid;
  v_fora  jsonb;
BEGIN
  IF NOT coalesce(pode_editar('fundo-amazonia'), false) THEN
    RAISE EXCEPTION 'fundo-amazonia: sem permissão para importar' USING ERRCODE = '42501';
  END IF;
  IF v_ex IS NULL OR v_fim IS NULL OR v_total IS NULL OR coalesce(v_fonte, '') !~ '^[0-9]{8}$' THEN
    RAISE EXCEPTION 'Relatório sem exercício, fonte, período ou total' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('fa_importar_sicaf'));

  SELECT count(*), sum((x->>'valor')::numeric - coalesce((x->>'valor_anulado')::numeric, 0))
    INTO v_n, v_soma FROM jsonb_array_elements(p->'pagamentos') x;
  IF v_n = 0 OR v_soma IS DISTINCT FROM v_total THEN
    RAISE EXCEPTION 'A soma dos pagamentos (%) não bate com o total do relatório (%)', coalesce(v_soma, 0), v_total USING ERRCODE = '22023';
  END IF;

  SELECT max(periodo_fim) INTO v_ult FROM fa_importacoes WHERE exercicio = v_ex AND fonte = v_fonte;
  IF v_ult > v_fim THEN
    RAISE EXCEPTION 'Já existe um relatório mais novo desta fonte (até %)', to_char(v_ult, 'DD/MM/YYYY') USING ERRCODE = '22023';
  END IF;

  INSERT INTO fa_importacoes (exercicio, fonte, periodo_fim, arquivo, pagamentos, total_liquido, usuario_id)
  VALUES (v_ex, v_fonte, v_fim, left(p->>'arquivo', 200), v_n, v_total, auth.uid()) RETURNING id INTO v_id;

  INSERT INTO fa_empenhos (empenho, credor, historico, item)
  SELECT DISTINCT ON (x->>'empenho') x->>'empenho', x->>'credor', left(x->>'historico', 1500), nullif(x->>'item', '')
    FROM jsonb_array_elements(p->'pagamentos') x ORDER BY x->>'empenho', nullif(x->>'item', '') NULLS LAST, x->>'data' DESC
  ON CONFLICT (empenho) DO UPDATE SET item = coalesce(fa_empenhos.item, EXCLUDED.item),
    credor = coalesce(fa_empenhos.credor, EXCLUDED.credor), historico = coalesce(fa_empenhos.historico, EXCLUDED.historico);

  SELECT count(*) INTO v_novos FROM jsonb_array_elements(p->'pagamentos') x
   WHERE NOT EXISTS (SELECT 1 FROM fa_pagamentos g WHERE g.nota = x->>'nota');

  INSERT INTO fa_pagamentos (nota, exercicio, data, credor, empenho, programa, despesa, fonte, valor, valor_anulado, importacao_id)
  SELECT x->>'nota', v_ex, (x->>'data')::date, x->>'credor', x->>'empenho', x->>'programa', x->>'despesa', v_fonte,
         (x->>'valor')::numeric, coalesce((x->>'valor_anulado')::numeric, 0), v_id
    FROM jsonb_array_elements(p->'pagamentos') x
  ON CONFLICT (nota) DO UPDATE SET data = EXCLUDED.data, credor = EXCLUDED.credor, valor = EXCLUDED.valor,
         valor_anulado = EXCLUDED.valor_anulado, fonte = EXCLUDED.fonte, importacao_id = EXCLUDED.importacao_id;

  -- Nota que estava no banco e sumiu do relatório novo: avisa, não apaga.
  SELECT coalesce(jsonb_agg(g.nota ORDER BY g.nota), '[]') INTO v_fora FROM fa_pagamentos g
   WHERE g.exercicio = v_ex AND g.fonte = v_fonte AND g.importacao_id IS DISTINCT FROM v_id;

  RETURN jsonb_build_object('pagamentos', v_n, 'novos', v_novos, 'fora_do_relatorio', v_fora);
END $$;

REVOKE ALL ON FUNCTION fa_dados(), fa_importar_sicaf(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fa_dados(), fa_importar_sicaf(jsonb) TO authenticated;
