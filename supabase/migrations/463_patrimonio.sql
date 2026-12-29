-- 463 — Patrimônio: cadastro de bens ligado aos projetos, entrega e devolução (29/12/2026). Veio do DIMA (mesmo autor). Regras em docs/patrimonio/plano.md.
--
-- DUAS LIGAÇÕES DO BEM COM PROJETO (decisão do dono), que nunca se misturam:
--   · "comprado": quem pagou. Uma só por bem, com o item do plano. Não muda; só a chefia corrige, com motivo.
--   · "usado": a que outros projetos ele serve, com início e fim.
-- A ligação é por BEM, não por nota: uma nota só pode pagar itens diferentes do plano.
-- QUEM VÊ (_pat_papel é a única conta disso): quem está com o bem, o setor dele, quem abre o projeto a que ele está ligado, o gestor do
-- patrimônio (pode_editar) e o Super Admin. Valor e nota: só gestor, Super Admin e quem abre o projeto.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante não executa nenhuma. Nada se apaga.
-- O patrimônio não mexe no dinheiro dos projetos: o pago continua vindo do SICAF e da planilha do ASL.
-- REPOSITÓRIO PÚBLICO: nota, valor, fornecedor e nome reais só no banco.

-- ── Projetos da Secretaria ──────────────────────────────────
-- Lista única. Não são os Projetos do Mapa das UCs (projetos_analise). itens: de onde vêm os itens do plano; vazio = projeto sem tela aqui.
CREATE TABLE IF NOT EXISTS projetos_institucionais (
  codigo         text PRIMARY KEY CHECK (codigo ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  nome           text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 80),
  financiador    text CHECK (length(financiador) <= 120),
  contrato       text CHECK (length(contrato) <= 80),
  titularidade   text NOT NULL DEFAULT 'a_confirmar' CHECK (titularidade IN ('a_confirmar', 'sema', 'executora')),
  frase_etiqueta text CHECK (length(frase_etiqueta) <= 90),
  itens          text CHECK (itens IN ('fundo-amazonia', 'asl')),
  modulo         text,   -- quem abre este módulo vê os bens do projeto, com valor
  ordem          integer NOT NULL DEFAULT 100,
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO projetos_institucionais (codigo, nome, frase_etiqueta, itens, modulo, ordem) VALUES
  ('fundo-amazonia', 'Fundo Amazônia', 'Adquirido com recursos do Fundo Amazônia', 'fundo-amazonia', 'fundo-amazonia', 10),
  ('asl-fase-2', 'ASL Fase 2', 'Adquirido com recursos do projeto ASL', 'asl', 'asl', 20) ON CONFLICT (codigo) DO NOTHING;

-- Item do Plano de Trabalho que vira bem. Nasce marcado pela rubrica; muda em Fundo Amazônia › Itens.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'fa_itens' AND column_name = 'gera_bem') THEN
    ALTER TABLE fa_itens ADD COLUMN gera_bem boolean NOT NULL DEFAULT false;
    UPDATE fa_itens SET gera_bem = true WHERE rubrica IN ('Máquinas e equipamentos', 'Móveis e utensílios', 'Tecnologia de informação', 'Veículos e embarcações');
  END IF;
END $$;

-- ── Tabelas do patrimônio ───────────────────────────────────
CREATE TABLE IF NOT EXISTS pat_categorias (
  codigo          text PRIMARY KEY CHECK (codigo ~ '^[a-z][a-z0-9_]{1,39}$'),
  nome            text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 90),
  vida_util_meses integer NOT NULL CHECK (vida_util_meses BETWEEN 1 AND 1200),
  residual_pct    numeric(5,2) NOT NULL DEFAULT 10 CHECK (residual_pct >= 0 AND residual_pct < 100),
  pede_serie      boolean NOT NULL DEFAULT false,
  conferida       boolean NOT NULL DEFAULT false,   -- a contabilidade confirmou a vida útil e o residual
  ordem           integer NOT NULL DEFAULT 100,
  ativo           boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE pat_categorias IS 'Vida útil e residual por tipo de bem. Referência: tabela federal (STN, Macrofunção 02.03.30), a conferir com a contabilidade da SEMA.';
INSERT INTO pat_categorias (codigo, nome, vida_util_meses, residual_pct, pede_serie, ordem) VALUES
  ('informatica', 'Computadores e informática', 60, 10, true, 10), ('comunicacao', 'Celulares, rádios e GPS', 120, 20, true, 20),
  ('audio_video', 'Áudio, vídeo e foto', 120, 10, true, 30), ('maquinas', 'Máquinas e equipamentos diversos', 120, 10, false, 40),
  ('mobiliario', 'Mobiliário', 120, 10, false, 50), ('estruturas', 'Tendas, barracas e estruturas', 60, 10, false, 60),
  ('veiculos', 'Veículos e embarcações', 180, 10, false, 70) ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS pat_locais (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome      text NOT NULL CHECK (length(btrim(nome)) BETWEEN 3 AND 90),
  uc_id     uuid REFERENCES unidades_conservacao(id),
  ativo     boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_locais_nome ON pat_locais (lower(btrim(nome)));

-- Uma entrada = uma nota (ou um documento de doação ou cessão), com um ou mais bens
CREATE TABLE IF NOT EXISTS pat_entradas (
  id             uuid PRIMARY KEY,   -- gerado no navegador: enviar de novo não cadastra duas vezes
  origem         text NOT NULL CHECK (origem IN ('projeto', 'sema', 'doacao', 'cessao', 'outra')),
  origem_detalhe text CHECK (length(origem_detalhe) <= 300),
  fornecedor     text CHECK (length(fornecedor) <= 160),
  empenho        text CHECK (length(empenho) <= 60),
  nf_numero      text CHECK (length(nf_numero) <= 40),
  nf_data        date,
  nf_chave       text CHECK (nf_chave ~ '^[0-9]{44}$'),
  nf_caminho     text,
  nf_nome        text CHECK (length(nf_nome) <= 200),
  valor_total    numeric(14,2) NOT NULL DEFAULT 0,
  leitura        jsonb,              -- como a nota foi lida (xml | pdf) e as linhas que ficaram de fora como consumo
  registrado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  registrado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_entradas_chave ON pat_entradas (nf_chave) WHERE nf_chave IS NOT NULL;

CREATE SEQUENCE IF NOT EXISTS pat_bens_numero_seq;
CREATE TABLE IF NOT EXISTS pat_bens (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo          text NOT NULL UNIQUE CHECK (codigo ~ '^SEMA-[0-9]{6,}$'),   -- nunca reaproveitado. PAT-… é do DIMA
  tombamento      text CHECK (length(tombamento) BETWEEN 1 AND 40),            -- número do Estado, quando chegar
  categoria       text NOT NULL REFERENCES pat_categorias(codigo),
  descricao       text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 3 AND 200),
  marca           text CHECK (length(marca) <= 80),
  modelo          text CHECK (length(modelo) <= 80),
  serie           text CHECK (length(serie) <= 80),
  especificacao   text CHECK (length(especificacao) <= 500),
  entrada_id      uuid NOT NULL REFERENCES pat_entradas(id),
  valor           numeric(14,2) NOT NULL CHECK (valor >= 0),
  adquirido_em    date NOT NULL,
  uso_desde       date,              -- a depreciação começa no mês seguinte
  vida_util_meses integer NOT NULL CHECK (vida_util_meses BETWEEN 1 AND 1200),
  residual_pct    numeric(5,2) NOT NULL CHECK (residual_pct >= 0 AND residual_pct < 100),
  garantia_ate    date,
  observacao      text CHECK (length(observacao) <= 1000),
  situacao        text NOT NULL DEFAULT 'sem_destino' CHECK (situacao IN ('sem_destino', 'guardado', 'em_uso', 'emprestado', 'anulado')),
  condicao        text NOT NULL DEFAULT 'novo' CHECK (condicao IN ('novo', 'bom', 'regular', 'ruim', 'inservivel')),
  local_id        uuid REFERENCES pat_locais(id),
  setor_id        uuid REFERENCES unidades_organizacionais(id),
  responsavel_id  uuid REFERENCES usuarios(id),
  devolver_ate    date,
  pedido          jsonb,             -- quem está com o bem avisou: { tipo: devolver | problema, texto, em }
  versao          integer NOT NULL DEFAULT 1,
  criado_por      uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  -- bem em uso sempre tem quem responda por ele
  CONSTRAINT pat_em_uso_com_responsavel CHECK ((situacao IN ('em_uso', 'emprestado')) = (responsavel_id IS NOT NULL)),
  CONSTRAINT pat_emprestado_com_prazo CHECK ((situacao = 'emprestado') = (devolver_ate IS NOT NULL)),
  CONSTRAINT pat_uso_depois_da_compra CHECK (uso_desde IS NULL OR uso_desde >= adquirido_em)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_bens_serie ON pat_bens (lower(btrim(serie))) WHERE serie IS NOT NULL AND situacao <> 'anulado';
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_bens_tombamento ON pat_bens (lower(btrim(tombamento))) WHERE tombamento IS NOT NULL AND situacao <> 'anulado';
CREATE INDEX IF NOT EXISTS idx_pat_bens_entrada ON pat_bens (entrada_id);
CREATE INDEX IF NOT EXISTS idx_pat_bens_responsavel ON pat_bens (responsavel_id) WHERE responsavel_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS pat_vinculos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bem_id        uuid NOT NULL REFERENCES pat_bens(id),
  projeto       text NOT NULL REFERENCES projetos_institucionais(codigo),
  papel         text NOT NULL CHECK (papel IN ('comprado', 'usado')),
  item          text CHECK (length(item) <= 20),   -- item do plano (11.13) ou demanda do ASL (0007)
  desde         date NOT NULL,
  ate           date,                              -- vazio = valendo
  motivo        text CHECK (length(motivo) <= 500),
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (ate IS NULL OR ate >= desde)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_vinculo_compra ON pat_vinculos (bem_id) WHERE papel = 'comprado' AND ate IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_vinculo_uso ON pat_vinculos (bem_id, projeto) WHERE papel = 'usado' AND ate IS NULL;
CREATE INDEX IF NOT EXISTS idx_pat_vinculos_projeto ON pat_vinculos (projeto, item) WHERE ate IS NULL;

CREATE TABLE IF NOT EXISTS pat_arquivos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bem_id      uuid NOT NULL REFERENCES pat_bens(id),
  tipo        text NOT NULL CHECK (tipo IN ('frente', 'placa', 'detalhe', 'documento')),
  caminho     text NOT NULL,   -- bucket patrimonio. As unidades de uma mesma linha da nota dividem a foto da entrada
  nome        text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  ativo       boolean NOT NULL DEFAULT true,
  enviado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_arquivos_foto ON pat_arquivos (bem_id, tipo) WHERE ativo AND tipo <> 'documento';
CREATE INDEX IF NOT EXISTS idx_pat_arquivos_caminho ON pat_arquivos (caminho);

CREATE TABLE IF NOT EXISTS pat_eventos (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bem_id    uuid NOT NULL REFERENCES pat_bens(id),
  autor_id  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto     text NOT NULL,   -- a frase que a pessoa lê
  motivo    text,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMENT ON TABLE pat_eventos IS 'Histórico do bem. Só inclusão: erro se corrige com outro registro.';
CREATE INDEX IF NOT EXISTS idx_pat_eventos_bem ON pat_eventos (bem_id, criado_em);

-- Item do plano que não tem mais nada a cadastrar, mesmo com menos fichas que o previsto (veio menos, ou era consumo)
CREATE TABLE IF NOT EXISTS pat_itens_fechados (
  projeto    text NOT NULL REFERENCES projetos_institucionais(codigo),
  item       text NOT NULL,
  motivo     text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 5 AND 500),
  por        uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  em         timestamptz NOT NULL DEFAULT now(),
  ativo      boolean NOT NULL DEFAULT true,
  PRIMARY KEY (projeto, item)
);

-- ── Entrega e devolução ─────────────────────────────────────
-- Termo: quem recebe aceita com a senha. Só o aceite muda com quem o bem está.
CREATE TABLE IF NOT EXISTS pat_termos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero       integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  tipo         text NOT NULL CHECK (tipo IN ('uso', 'emprestimo')),
  situacao     text NOT NULL DEFAULT 'aguardando' CHECK (situacao IN ('aguardando', 'aceito', 'recusado', 'cancelado', 'encerrado')),
  pessoa_id    uuid NOT NULL REFERENCES usuarios(id),
  setor_id     uuid REFERENCES unidades_organizacionais(id),
  local_id     uuid REFERENCES pat_locais(id),   -- vazio = o bem continua onde está
  devolver_ate date,
  texto        text NOT NULL,                    -- a declaração, como a pessoa leu
  observacao   text CHECK (length(observacao) <= 500),
  criado_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  decidido_em  timestamptz,
  motivo       text CHECK (length(motivo) <= 500),
  hash         text,                             -- impressão digital do que foi aceito
  encerrado_em timestamptz,
  CHECK ((tipo = 'emprestimo') = (devolver_ate IS NOT NULL)),
  CHECK (situacao NOT IN ('aceito', 'encerrado') OR hash IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_pat_termos_pessoa ON pat_termos (pessoa_id);

-- Devolução: quem recebe de volta assina com a senha. Quem devolve nunca assina a própria devolução.
CREATE TABLE IF NOT EXISTS pat_devolucoes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero       integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  pessoa_id    uuid NOT NULL REFERENCES usuarios(id),
  recebido_por uuid NOT NULL REFERENCES usuarios(id),
  local_id     uuid NOT NULL REFERENCES pat_locais(id),
  observacao   text CHECK (length(observacao) <= 500),
  hash         text NOT NULL,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  CHECK (pessoa_id <> recebido_por)
);

-- Cópia do bem como estava no dia: o termo não muda se a ficha mudar depois
CREATE TABLE IF NOT EXISTS pat_termo_itens (
  termo_id       uuid NOT NULL REFERENCES pat_termos(id),
  bem_id         uuid NOT NULL REFERENCES pat_bens(id),
  codigo         text NOT NULL,
  descricao      text NOT NULL,
  serie          text,
  condicao       text NOT NULL,
  devolucao_id   uuid REFERENCES pat_devolucoes(id),
  condicao_volta text,
  PRIMARY KEY (termo_id, bem_id)
);
CREATE INDEX IF NOT EXISTS idx_pat_termo_itens_bem ON pat_termo_itens (bem_id);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['projetos_institucionais', 'pat_categorias', 'pat_locais', 'pat_entradas', 'pat_bens', 'pat_vinculos', 'pat_arquivos', 'pat_eventos', 'pat_itens_fechados', 'pat_termos', 'pat_termo_itens', 'pat_devolucoes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  REVOKE ALL ON SEQUENCE pat_bens_numero_seq FROM PUBLIC, anon, authenticated;
  FOREACH t IN ARRAY ARRAY['pat_bens', 'pat_entradas', 'pat_vinculos', 'pat_termos', 'pat_devolucoes'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t);
  END LOOP;
  CREATE OR REPLACE TRIGGER trg_trilha_projetos_institucionais AFTER INSERT OR UPDATE ON projetos_institucionais FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('codigo');
END $$;

-- ── Módulo e permissões ─────────────────────────────────────
-- Dona: a DAF. Gestor do patrimônio = quem o Super Admin credenciar com "editar" (Estrutura Organizacional › Credenciamentos).
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('patrimonio', 'Patrimônio', 'Patrimônio', 'patrimonio', '../pages/patrimonio.html', 10, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT v.perfil::perfil_usuario, m.id, v.nivel::nivel_acesso FROM modulos m CROSS JOIN (VALUES ('super_admin', 'editar'), ('secretario', 'visualizar')) AS v(perfil, nivel)
 WHERE m.chave = 'patrimonio' ON CONFLICT (perfil, modulo_id) DO NOTHING;
-- A DAF pode ter mudado de sigla (reforma do organograma, 462): vale também a sigla anterior. Sem achar, para aqui.
DO $$ DECLARE v uuid := (SELECT id FROM unidades_organizacionais u WHERE ativo AND (sigla = 'DAF' OR to_jsonb(u)->'anteriores' ? 'DAF') ORDER BY sigla = 'DAF' DESC LIMIT 1); BEGIN
  IF v IS NULL THEN RAISE EXCEPTION '463: não achei a Diretoria de Administração (DAF) no organograma'; END IF;
  INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido) SELECT m.id, v, 'editar' FROM modulos m WHERE m.chave = 'patrimonio' AND NOT EXISTS (SELECT 1 FROM modulo_unidades x WHERE x.modulo_id = m.id AND x.unidade_org_id = v);
END $$;

-- ── Peças internas (sem EXECUTE para ninguém) ───────────────
CREATE OR REPLACE FUNCTION _pat_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date $$;
CREATE OR REPLACE FUNCTION _pat_nome(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce((SELECT nome_completo FROM usuarios WHERE id = p), 'Conta apagada') $$;
CREATE OR REPLACE FUNCTION _pat_txt(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT nullif(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), '') $$;

-- Conta que pode responder por um bem ou abrir a tela: ativa e da mesa. Nas equipes de campo, quem assina é o responsável (decisão do dono).
CREATE OR REPLACE FUNCTION _pat_conta(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo') FROM usuarios u WHERE u.id = p), false)
$$;
-- Quem corrige valor e origem e anula cadastro: o Super Admin e a chefia do setor dono do módulo
CREATE OR REPLACE FUNCTION _pat_chefia(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin')
    OR _tarefa_chefias(p) && ARRAY(SELECT x.unidade_org_id FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'patrimonio')
$$;

-- O que a pessoa alcança, calculado uma vez por chamada
DO $$ BEGIN
  IF to_regtype('public.pat_escopo') IS NULL THEN
    CREATE TYPE pat_escopo AS (eu uuid, gere boolean, geral boolean, chefia boolean, projetos text[], setores uuid[]);
  END IF;
END $$;
CREATE OR REPLACE FUNCTION _pat_escopo(p uuid) RETURNS pat_escopo LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ROW(p, n = 'editar' OR c, n IN ('visualizar', 'editar') OR c, c,
      ARRAY(SELECT codigo FROM projetos_institucionais WHERE modulo IS NOT NULL AND nivel_efetivo(p, modulo) IN ('visualizar', 'editar')),
      _tarefa_setores(p) || _tarefa_alcance(p))::pat_escopo
    FROM (SELECT nivel_efetivo(p, 'patrimonio') AS n, _pat_chefia(p) AS c) z
$$;
-- Quem está chamando. p_gere: só o gestor do patrimônio passa.
CREATE OR REPLACE FUNCTION _pat_eu(p_gere boolean DEFAULT false) RETURNS pat_escopo LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo;
BEGIN
  IF auth.uid() IS NULL OR NOT _pat_conta(auth.uid()) THEN RAISE EXCEPTION 'patrimonio: Seu acesso não inclui o Patrimônio.' USING ERRCODE = '42501'; END IF;
  e := _pat_escopo(auth.uid());
  IF p_gere AND NOT e.gere THEN RAISE EXCEPTION 'patrimonio: Só o gestor do patrimônio faz isto.' USING ERRCODE = '42501'; END IF;
  RETURN e;
END $$;

-- O que a pessoa é para este bem. Nulo = não vê. É a única conta disso no sistema.
CREATE OR REPLACE FUNCTION _pat_papel(b pat_bens, e pat_escopo) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN e.gere THEN 'gestor' WHEN e.geral THEN 'geral'
    WHEN b.situacao = 'anulado' THEN NULL
    WHEN cardinality(e.projetos) > 0 AND EXISTS (SELECT 1 FROM pat_vinculos v WHERE v.bem_id = b.id AND v.ate IS NULL AND v.projeto = ANY (e.projetos)) THEN 'projeto'
    WHEN b.responsavel_id = e.eu THEN 'responsavel'
    WHEN b.setor_id = ANY (e.setores) THEN 'setor' END
$$;
CREATE OR REPLACE FUNCTION _pat_ve_valor(p_papel text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT coalesce(p_papel IN ('gestor', 'geral', 'projeto'), false) $$;

-- Lê o bem com trava, para gravar
CREATE OR REPLACE FUNCTION _pat_exigir(p_bem uuid, e pat_escopo, p_versao integer DEFAULT NULL) RETURNS pat_bens LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b pat_bens;
BEGIN
  SELECT * INTO b FROM pat_bens WHERE id = p_bem FOR UPDATE;
  IF NOT FOUND OR _pat_papel(b, e) IS NULL THEN RAISE EXCEPTION 'patrimonio: Bem não encontrado ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF b.situacao = 'anulado' THEN RAISE EXCEPTION 'patrimonio: O cadastro % foi anulado.', b.codigo; END IF;
  IF p_versao IS NOT NULL AND p_versao <> b.versao THEN RAISE EXCEPTION 'patrimonio: Alguém mudou este bem enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  RETURN b;
END $$;
CREATE OR REPLACE FUNCTION _pat_evento(p_bem uuid, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO pat_eventos (bem_id, autor_id, texto, motivo) VALUES (p_bem, auth.uid(), p_texto, _pat_txt(p_motivo))
$$;
CREATE OR REPLACE FUNCTION _pat_brl(v numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'R$ ' || translate(to_char(v, 'FM999,999,999,990.00'), ',.', '.,') $$;

-- Depreciação em linha reta, por mês fechado, a partir do mês seguinte ao início do uso; para no residual. Calculada, nunca gravada.
CREATE OR REPLACE FUNCTION _pat_valor_em(b pat_bens, p_dia date) RETURNS numeric LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT b.valor - CASE WHEN b.uso_desde IS NULL OR m <= 0 THEN 0 WHEN m >= b.vida_util_meses THEN b.valor - r ELSE round((b.valor - r) * m / b.vida_util_meses, 2) END
    FROM (SELECT round(b.valor * b.residual_pct / 100, 2) AS r,
      (extract(year FROM age(p_dia + 1, i)) * 12 + extract(month FROM age(p_dia + 1, i)))::int AS m FROM (SELECT (date_trunc('month', b.uso_desde) + interval '1 month')::date AS i) x) z
$$;

-- ── Itens dos planos ────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_asl() RETURNS TABLE (item text, nome text, compras integer, pago numeric) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  -- compras: subitens finalizados com nome de equipamento. A planilha é trocada inteira a cada envio; por isso a ligação é com a demanda.
  SELECT x->>'c', coalesce((SELECT n.nome FROM asl_nomes n WHERE n.codigo = x->>'c'), initcap(x->>'nome')), z.n, z.v
    FROM (SELECT demandas FROM asl_planilhas ORDER BY usada_em DESC LIMIT 1) p CROSS JOIN LATERAL jsonb_array_elements(p.demandas) x
    CROSS JOIN LATERAL (SELECT count(*)::int AS n, coalesce(sum((i->>'realizado')::numeric), 0) AS v FROM jsonb_array_elements(coalesce(x->'itens', '[]')) i
      WHERE i->>'situacao' = 'Finalizado' AND i->>'n' ~* 'equipament' AND coalesce((i->>'realizado')::numeric, 0) > 0) z
$$;
CREATE OR REPLACE FUNCTION _pat_item_nome(p_projeto text, p_item text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE (SELECT itens FROM projetos_institucionais WHERE codigo = p_projeto)
    WHEN 'fundo-amazonia' THEN (SELECT descricao FROM fa_itens WHERE codigo = p_item)
    WHEN 'asl' THEN (SELECT nome FROM _pat_asl() WHERE item = p_item) END
$$;
-- Confere projeto e item. Projeto com plano no Sigabio exige o item.
CREATE OR REPLACE FUNCTION _pat_conferir_projeto(p_projeto text, p_item text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE j projetos_institucionais; v_item text := _pat_txt(p_item);
BEGIN
  SELECT * INTO j FROM projetos_institucionais WHERE codigo = p_projeto;
  IF NOT FOUND OR NOT j.ativo THEN RAISE EXCEPTION 'patrimonio: Escolha o projeto na lista.'; END IF;
  IF j.itens IS NULL THEN RETURN v_item; END IF;
  IF v_item IS NULL OR _pat_item_nome(p_projeto, v_item) IS NULL THEN RAISE EXCEPTION 'patrimonio: Escolha o item do projeto % na lista.', j.nome; END IF;
  RETURN v_item;
END $$;

-- O que cada projeto comprou e quanto já tem ficha. quantidade vazia = a planilha não diz (ASL).
CREATE OR REPLACE FUNCTION _pat_plano() RETURNS TABLE (projeto text, item text, nome text, grupo text, quantidade integer, com_ficha integer, previsto numeric, pago numeric, comprado boolean, fechado text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH f AS (SELECT v.projeto, v.item, count(*)::int AS n FROM pat_vinculos v JOIN pat_bens b ON b.id = v.bem_id WHERE v.papel = 'comprado' AND v.ate IS NULL AND b.situacao <> 'anulado' GROUP BY 1, 2),
  p AS (
    SELECT j.codigo AS projeto, i.codigo AS item, i.descricao AS nome, i.produto AS grupo, ceil(i.quantidade)::int AS quantidade, i.valor AS previsto, z.pago, i.situacao = 'concluido' OR z.pago > 0 AS comprado, j.ordem AS o1, i.ordem AS o2
      FROM projetos_institucionais j, fa_itens i, LATERAL (SELECT i.pago_anterior + coalesce((SELECT sum(g.valor_liquido) FROM fa_empenhos e JOIN fa_pagamentos g ON g.empenho = e.empenho WHERE e.item = i.codigo), 0) AS pago) z
     WHERE j.itens = 'fundo-amazonia' AND j.ativo AND i.situacao <> 'cancelado' AND (i.gera_bem OR EXISTS (SELECT 1 FROM f WHERE f.projeto = j.codigo AND f.item = i.codigo))
    UNION ALL
    SELECT j.codigo, a.item, a.nome, NULL, NULL, NULL, a.pago, a.compras > 0, j.ordem, a.item::int
      FROM projetos_institucionais j, _pat_asl() a WHERE j.itens = 'asl' AND j.ativo AND (a.compras > 0 OR EXISTS (SELECT 1 FROM f WHERE f.projeto = j.codigo AND f.item = a.item)))
  SELECT p.projeto, p.item, p.nome, p.grupo, p.quantidade, coalesce(f.n, 0), p.previsto, p.pago, p.comprado, x.motivo
    FROM p LEFT JOIN f ON f.projeto = p.projeto AND f.item = p.item LEFT JOIN pat_itens_fechados x ON x.projeto = p.projeto AND x.item = p.item AND x.ativo ORDER BY p.o1, p.o2, p.item
$$;

-- ── Entrega: termo aceito com a senha ───────────────────────
CREATE OR REPLACE FUNCTION _pat_termo_cod(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'TR-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _pat_devolucao_cod(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'TD-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _pat_termo_aberto(p_bem uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = p_bem AND t.situacao = 'aguardando' LIMIT 1
$$;
-- A pessoa tem um termo para decidir com este bem: precisa ver a foto antes de aceitar
CREATE OR REPLACE FUNCTION _pat_termo_de(p_bem uuid, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = p_bem AND t.situacao = 'aguardando' AND t.pessoa_id = p)
$$;

-- ── Leitura ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_vinculo_json(v pat_vinculos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', v.id, 'projeto', v.projeto, 'nome', (SELECT nome FROM projetos_institucionais WHERE codigo = v.projeto), 'item', v.item, 'desde', v.desde, 'ate', v.ate)
$$;
-- A linha da lista
CREATE OR REPLACE FUNCTION _pat_linha(b pat_bens, p_papel text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', b.id, 'codigo', b.codigo, 'tombamento', b.tombamento, 'descricao', b.descricao, 'marca', b.marca, 'modelo', b.modelo, 'serie', b.serie,
    'categoria', b.categoria, 'categoria_nome', c.nome, 'pede_serie', c.pede_serie, 'situacao', b.situacao, 'condicao', b.condicao, 'devolver_ate', b.devolver_ate, 'papel', p_papel,
    'local_id', b.local_id, 'local', l.nome, 'uc', (SELECT nome FROM unidades_conservacao WHERE id = l.uc_id), 'setor', (SELECT sigla FROM unidades_organizacionais WHERE id = b.setor_id),
    'responsavel', CASE WHEN b.responsavel_id IS NOT NULL THEN jsonb_build_object('id', b.responsavel_id, 'nome', _pat_nome(b.responsavel_id)) END,
    'origem', n.origem, 'nota_pendente', n.nf_caminho IS NULL AND n.origem IN ('projeto', 'sema'),
    'compra', (SELECT _pat_vinculo_json(v) FROM pat_vinculos v WHERE v.bem_id = b.id AND v.papel = 'comprado' AND v.ate IS NULL),
    'usos', (SELECT coalesce(jsonb_agg(_pat_vinculo_json(v) ORDER BY v.desde, v.criado_em), '[]') FROM pat_vinculos v WHERE v.bem_id = b.id AND v.papel = 'usado' AND v.ate IS NULL),
    'foto', (SELECT caminho FROM pat_arquivos a WHERE a.bem_id = b.id AND a.tipo = 'frente' AND a.ativo),
    'valor', CASE WHEN _pat_ve_valor(p_papel) THEN b.valor END, 'criado_em', b.criado_em, 'pedido', b.pedido,
    'termo', (SELECT jsonb_build_object('id', t.id, 'codigo', _pat_termo_cod(t.numero), 'pessoa', _pat_nome(t.pessoa_id), 'desde', t.criado_em, 'tipo', t.tipo) FROM pat_termos t WHERE t.id = _pat_termo_aberto(b.id)),
    'recusa', CASE WHEN b.situacao IN ('sem_destino', 'guardado') THEN (SELECT jsonb_build_object('pessoa', _pat_nome(t.pessoa_id), 'motivo', t.motivo, 'em', t.decidido_em) FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = b.id AND t.situacao <> 'cancelado' ORDER BY t.numero DESC LIMIT 1) END)
    FROM pat_categorias c, pat_entradas n LEFT JOIN pat_locais l ON l.id = b.local_id WHERE c.codigo = b.categoria AND n.id = b.entrada_id
$$;

-- Tudo o que a tela Controle de bens usa: os bens que a pessoa vê, o que os projetos compraram e as listas de apoio
CREATE OR REPLACE FUNCTION pat_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu();
BEGIN
  RETURN jsonb_build_object(
    'eu', jsonb_build_object('id', e.eu, 'gere', e.gere, 'geral', e.geral, 'chefia', e.chefia, 'projetos', to_jsonb(e.projetos), 'tem_setor', cardinality(e.setores) > 0),
    'bens', (SELECT coalesce(jsonb_agg(_pat_linha(x.b, x.papel) ORDER BY (x.b).codigo), '[]') FROM (SELECT b, _pat_papel(b, e) AS papel FROM pat_bens b) x WHERE x.papel IS NOT NULL),
    'plano', (SELECT coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('projeto_nome', (SELECT j.nome FROM projetos_institucionais j WHERE j.codigo = p.projeto))), '[]') FROM _pat_plano() p WHERE e.geral OR p.projeto = ANY (e.projetos)),
    'projetos', (SELECT coalesce(jsonb_agg(to_jsonb(j) - 'criado_em' - 'atualizado_em' ORDER BY j.ordem, j.nome), '[]') FROM projetos_institucionais j),
    'categorias', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.ordem, c.nome), '[]') FROM pat_categorias c),
    'locais', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.nome, 'uc_id', l.uc_id, 'ativo', l.ativo) ORDER BY l.nome), '[]') FROM pat_locais l),
    'ucs', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) ORDER BY c.nome), '[]') FROM unidades_conservacao c));
END $$;

-- Itens que se pode escolher ao ligar um bem a um projeto
CREATE OR REPLACE FUNCTION pat_itens() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true);
BEGIN
  RETURN (SELECT coalesce(jsonb_object_agg(j.codigo, CASE j.itens
      WHEN 'fundo-amazonia' THEN (SELECT jsonb_agg(jsonb_build_object('item', i.codigo, 'nome', i.descricao, 'gera_bem', i.gera_bem) ORDER BY i.ordem, i.codigo) FROM fa_itens i WHERE i.situacao <> 'cancelado')
      WHEN 'asl' THEN (SELECT jsonb_agg(jsonb_build_object('item', a.item, 'nome', a.nome, 'gera_bem', a.compras > 0) ORDER BY a.item) FROM _pat_asl() a) END), '{}')
    FROM projetos_institucionais j WHERE j.itens IS NOT NULL AND j.ativo);
END $$;

-- ── Entrada ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_arquivo_chegou(p_caminho text, p_pasta uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(p_caminho ~ ('^' || p_pasta::text || '/[0-9a-f-]{36}\.(pdf|xml|jpg|png|webp)$') AND EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'patrimonio' AND name = p_caminho), false)
$$;
CREATE OR REPLACE FUNCTION _pat_faixa(p_entrada uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN count(*) = 1 THEN min(codigo) ELSE min(codigo) || ' a ' || max(codigo) END FROM pat_bens WHERE entrada_id = p_entrada
$$;
-- A nota já entrou? Devolve os números dos bens dela.
CREATE OR REPLACE FUNCTION pat_nota_usada(p_chave text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM _pat_eu(true); RETURN (SELECT _pat_faixa(id) FROM pat_entradas WHERE nf_chave = p_chave); END $$;

-- p: { id, origem, origem_detalhe, fornecedor, empenho, adquirido_em, uso_desde, local_id, leitura, nota: { numero, data, chave, caminho, nome },
--      linhas: [{ descricao, categoria, quantidade, valor (da linha inteira), marca, modelo, especificacao, garantia_ate, series: [], projeto, item, fotos: { frente, placa, detalhe } }] }
CREATE OR REPLACE FUNCTION pat_entrada(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v_id uuid := nullif(p->>'id', '')::uuid; n jsonb := coalesce(p->'nota', '{}'); v_origem text := p->>'origem'; v_dia date := nullif(p->>'adquirido_em', '')::date; v_uso date := nullif(p->>'uso_desde', '')::date;
        l jsonb; v_n int; k int; i int := 0; v_total numeric; v_soma numeric := 0; v_un numeric; c pat_categorias; v_item text; v_series text[]; v_desc text; v_bem uuid; v_cod text; f text; v_todas text[] := '{}'; v_unidades int := 0;
        v_numero text := _pat_txt(n->>'numero'); v_data date := nullif(n->>'data', '')::date; v_chave text := nullif(regexp_replace(coalesce(n->>'chave', ''), '\D', '', 'g'), ''); v_caminho text := nullif(n->>'caminho', ''); v_local uuid := nullif(p->>'local_id', '')::uuid; v_pronta jsonb := '[]';
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'patrimonio: Entrada sem identificação. Recarregue a página.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('pat_entrada'));   -- os números de uma entrada saem em sequência
  IF EXISTS (SELECT 1 FROM pat_entradas WHERE id = v_id) THEN
    RETURN jsonb_build_object('faixa', _pat_faixa(v_id), 'bens', (SELECT jsonb_agg(id ORDER BY codigo) FROM pat_bens WHERE entrada_id = v_id));
  END IF;
  IF coalesce(v_origem, '') NOT IN ('projeto', 'sema', 'doacao', 'cessao', 'outra') THEN RAISE EXCEPTION 'patrimonio: Diga de onde vieram os bens.'; END IF;
  IF v_origem IN ('doacao', 'cessao', 'outra') AND length(coalesce(_pat_txt(p->>'origem_detalhe'), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Escreva quem doou ou cedeu e o documento.'; END IF;
  IF v_dia IS NULL OR v_dia > _pat_hoje() OR v_dia < DATE '1990-01-01' THEN RAISE EXCEPTION 'patrimonio: Confira a data em que os bens chegaram.'; END IF;
  IF v_uso < v_dia OR v_uso > _pat_hoje() THEN RAISE EXCEPTION 'patrimonio: "Em uso desde" fica entre a chegada e hoje.'; END IF;
  IF v_data > _pat_hoje() THEN RAISE EXCEPTION 'patrimonio: A data da nota está no futuro.'; END IF;
  IF v_local IS NULL OR NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha onde os bens estão.'; END IF;
  IF v_chave IS NOT NULL AND length(v_chave) <> 44 THEN v_chave := NULL; END IF;
  SELECT _pat_faixa(id) INTO v_cod FROM pat_entradas WHERE nf_chave = v_chave;
  IF v_cod IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Esta nota já foi cadastrada: %.', v_cod; END IF;
  IF v_caminho IS NOT NULL AND NOT _pat_arquivo_chegou(v_caminho, v_id) THEN RAISE EXCEPTION 'patrimonio: A nota não chegou. Envie de novo.'; END IF;
  IF jsonb_typeof(p->'linhas') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'linhas') NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'patrimonio: Inclua de 1 a 60 linhas.'; END IF;

  -- Confere tudo antes de gastar número
  FOR l IN SELECT * FROM jsonb_array_elements(p->'linhas') LOOP
    i := i + 1; v_desc := _pat_txt(l->>'descricao'); v_n := (l->>'quantidade')::int; v_total := round((l->>'valor')::numeric, 2);
    IF length(coalesce(v_desc, '')) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'patrimonio: Linha %: escreva o que é o bem.', i; END IF;
    IF coalesce(v_n, 0) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'patrimonio: Linha %: a quantidade vai de 1 a 300.', i; END IF;
    IF v_total IS NULL OR v_total < 0 THEN RAISE EXCEPTION 'patrimonio: Linha %: informe o valor total.', i; END IF;
    SELECT * INTO c FROM pat_categorias WHERE codigo = l->>'categoria' AND ativo;
    IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Linha %: escolha a categoria.', i; END IF;
    v_item := NULL;
    IF v_origem = 'projeto' THEN v_item := _pat_conferir_projeto(l->>'projeto', l->>'item'); END IF;
    v_series := ARRAY(SELECT _pat_txt(s) FROM jsonb_array_elements_text(coalesce(l->'series', '[]')) s WHERE _pat_txt(s) IS NOT NULL);
    IF cardinality(v_series) > v_n THEN RAISE EXCEPTION 'patrimonio: Linha %: há mais números de série do que unidades.', i; END IF;
    v_todas := v_todas || v_series; v_unidades := v_unidades + v_n;
    IF NOT _pat_arquivo_chegou(l->'fotos'->>'frente', v_id) THEN RAISE EXCEPTION 'patrimonio: Linha %: falta a foto de frente.', i; END IF;
    FOREACH f IN ARRAY ARRAY['placa', 'detalhe'] LOOP
      IF nullif(l->'fotos'->>f, '') IS NOT NULL AND NOT _pat_arquivo_chegou(l->'fotos'->>f, v_id) THEN RAISE EXCEPTION 'patrimonio: Linha %: uma das fotos não chegou. Envie de novo.', i; END IF;
    END LOOP;
    v_soma := v_soma + v_total;
    v_pronta := v_pronta || jsonb_build_array(l || jsonb_build_object('descricao', v_desc, 'item', v_item, 'series', to_jsonb(v_series), 'valor', v_total));
  END LOOP;
  IF v_unidades > 500 THEN RAISE EXCEPTION 'patrimonio: São no máximo 500 bens por entrada.'; END IF;
  SELECT string_agg(DISTINCT s, ', ') INTO f FROM (SELECT s, count(*) OVER (PARTITION BY lower(s)) AS vezes FROM unnest(v_todas) s) z
   WHERE vezes > 1 OR EXISTS (SELECT 1 FROM pat_bens b WHERE lower(btrim(b.serie)) = lower(z.s) AND b.situacao <> 'anulado');
  IF f IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Número de série repetido ou já cadastrado: %.', f; END IF;

  INSERT INTO pat_entradas (id, origem, origem_detalhe, fornecedor, empenho, nf_numero, nf_data, nf_chave, nf_caminho, nf_nome, valor_total, leitura, registrado_por)
  VALUES (v_id, v_origem, _pat_txt(p->>'origem_detalhe'), _pat_txt(p->>'fornecedor'), _pat_txt(p->>'empenho'), v_numero, v_data, v_chave, v_caminho, CASE WHEN v_caminho IS NOT NULL THEN left(coalesce(_pat_txt(n->>'nome'), 'nota'), 200) END, v_soma, p->'leitura', e.eu);
  FOR l IN SELECT * FROM jsonb_array_elements(v_pronta) LOOP
    v_n := (l->>'quantidade')::int; v_total := (l->>'valor')::numeric; v_un := trunc(v_total / v_n, 2);
    SELECT * INTO c FROM pat_categorias WHERE codigo = l->>'categoria';
    FOR k IN 1..v_n LOOP
      v_cod := lpad(nextval('pat_bens_numero_seq')::text, 6, '0');
      INSERT INTO pat_bens (codigo, categoria, descricao, marca, modelo, serie, especificacao, entrada_id, valor, adquirido_em, uso_desde, vida_util_meses, residual_pct, garantia_ate, condicao, local_id, criado_por)
      VALUES ('SEMA-' || v_cod, c.codigo, l->>'descricao', left(_pat_txt(l->>'marca'), 80), left(_pat_txt(l->>'modelo'), 80), l->'series'->>(k - 1), left(_pat_txt(l->>'especificacao'), 500), v_id,
        CASE WHEN k = v_n THEN v_total - v_un * (v_n - 1) ELSE v_un END,   -- a última unidade fecha o centavo
        v_dia, v_uso, c.vida_util_meses, c.residual_pct, nullif(l->>'garantia_ate', '')::date, CASE WHEN v_uso IS NULL OR v_uso = v_dia THEN 'novo' ELSE 'bom' END, v_local, e.eu) RETURNING id INTO v_bem;
      INSERT INTO pat_arquivos (bem_id, tipo, caminho, nome, enviado_por) SELECT v_bem, key, value, 'Foto', e.eu FROM jsonb_each_text(l->'fotos') WHERE key IN ('frente', 'placa', 'detalhe') AND value <> '';
      IF v_origem = 'projeto' THEN INSERT INTO pat_vinculos (bem_id, projeto, papel, item, desde, criado_por) VALUES (v_bem, l->>'projeto', 'comprado', l->>'item', v_dia, e.eu); END IF;
      PERFORM _pat_evento(v_bem, 'cadastrou o bem' || CASE WHEN v_origem = 'projeto' THEN ', comprado por ' || (SELECT nome FROM projetos_institucionais WHERE codigo = l->>'projeto') || coalesce(', item ' || (l->>'item'), '') ELSE '' END);
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('faixa', _pat_faixa(v_id), 'bens', (SELECT jsonb_agg(id ORDER BY codigo) FROM pat_bens WHERE entrada_id = v_id));
END $$;

-- A nota que faltava. Vale para todos os bens da mesma entrada.
CREATE OR REPLACE FUNCTION pat_entrada_nota(p_bem uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e); n pat_entradas; v_chave text := nullif(regexp_replace(coalesce(p->>'chave', ''), '\D', '', 'g'), ''); v_data date := nullif(p->>'data', '')::date; x uuid;
BEGIN
  SELECT * INTO n FROM pat_entradas WHERE id = b.entrada_id FOR UPDATE;
  IF n.nf_caminho IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Esta entrada já tem a nota.'; END IF;
  IF length(v_chave) <> 44 THEN v_chave := NULL; END IF;
  IF EXISTS (SELECT 1 FROM pat_entradas WHERE nf_chave = v_chave AND id <> n.id) THEN RAISE EXCEPTION 'patrimonio: Esta nota já está em outra entrada.'; END IF;
  IF _pat_txt(p->>'numero') IS NULL THEN RAISE EXCEPTION 'patrimonio: Informe o número da nota.'; END IF;
  IF v_data > _pat_hoje() THEN RAISE EXCEPTION 'patrimonio: A data da nota está no futuro.'; END IF;
  IF NOT _pat_arquivo_chegou(p->>'caminho', n.id) THEN RAISE EXCEPTION 'patrimonio: A nota não chegou. Envie de novo.'; END IF;
  UPDATE pat_entradas SET nf_numero = left(_pat_txt(p->>'numero'), 40), nf_data = coalesce(v_data, nf_data), nf_chave = v_chave, nf_caminho = p->>'caminho', nf_nome = left(coalesce(_pat_txt(p->>'nome'), 'nota'), 200),
    fornecedor = coalesce(_pat_txt(p->>'fornecedor'), fornecedor) WHERE id = n.id;
  FOR x IN SELECT id FROM pat_bens WHERE entrada_id = n.id AND situacao <> 'anulado' LOOP PERFORM _pat_evento(x, 'anexou a nota fiscal ' || _pat_txt(p->>'numero')); END LOOP;
END $$;

-- ── Mudar a ficha ───────────────────────────────────────────
-- Só grava o que veio e mudou. Valor, categoria, datas e vida útil: só a chefia, com motivo.
CREATE OR REPLACE FUNCTION pat_bem_editar(p_bem uuid, p jsonb, p_motivo text, p_versao integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e, p_versao); n pat_bens; d jsonb := '{}'; k text; v_muda text[] := '{}'; v_forte boolean;
BEGIN
  FOR k IN SELECT jsonb_object_keys(coalesce(p, '{}')) LOOP
    IF k IN ('descricao', 'marca', 'modelo', 'serie', 'especificacao', 'tombamento', 'observacao') THEN d := d || jsonb_build_object(k, _pat_txt(p->>k));
    ELSIF k IN ('garantia_ate', 'condicao', 'local_id', 'valor', 'categoria', 'adquirido_em', 'uso_desde', 'vida_util_meses', 'residual_pct') THEN d := d || jsonb_build_object(k, nullif(p->>k, '')); END IF;
  END LOOP;
  SELECT * INTO n FROM jsonb_populate_record(b, d);
  IF length(coalesce(n.descricao, '')) < 3 THEN RAISE EXCEPTION 'patrimonio: Escreva o que é o bem.'; END IF;
  IF n.condicao IS NULL OR n.condicao NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Escolha o estado do bem.'; END IF;
  IF n.local_id IS DISTINCT FROM b.local_id AND NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = n.local_id AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha o lugar na lista.'; END IF;
  IF n.categoria IS DISTINCT FROM b.categoria THEN
    IF NOT EXISTS (SELECT 1 FROM pat_categorias WHERE codigo = n.categoria AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha a categoria na lista.'; END IF;
    IF NOT d ? 'vida_util_meses' THEN SELECT vida_util_meses, residual_pct INTO n.vida_util_meses, n.residual_pct FROM pat_categorias WHERE codigo = n.categoria; END IF;
  END IF;
  v_forte := (n.valor, n.categoria, n.adquirido_em, n.uso_desde, n.vida_util_meses, n.residual_pct) IS DISTINCT FROM (b.valor, b.categoria, b.adquirido_em, b.uso_desde, b.vida_util_meses, b.residual_pct);
  IF v_forte THEN
    IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Valor, categoria, datas e vida útil só a chefia corrige.' USING ERRCODE = '42501'; END IF;
    IF length(coalesce(_pat_txt(p_motivo), '')) < 10 THEN RAISE EXCEPTION 'patrimonio: Diga por que está corrigindo, em pelo menos 10 letras.'; END IF;
    IF n.valor IS NULL OR n.valor < 0 OR n.adquirido_em IS NULL OR n.adquirido_em > _pat_hoje() OR n.uso_desde > _pat_hoje() OR n.uso_desde < n.adquirido_em OR n.vida_util_meses IS NULL OR n.vida_util_meses NOT BETWEEN 1 AND 1200 OR n.residual_pct IS NULL OR n.residual_pct < 0 OR n.residual_pct >= 100 THEN
      RAISE EXCEPTION 'patrimonio: Confira valor, datas e vida útil.'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pat_bens WHERE lower(btrim(serie)) = lower(n.serie) AND id <> b.id AND situacao <> 'anulado') THEN RAISE EXCEPTION 'patrimonio: Este número de série já está em outro bem.'; END IF;
  IF EXISTS (SELECT 1 FROM pat_bens WHERE lower(btrim(tombamento)) = lower(n.tombamento) AND id <> b.id AND situacao <> 'anulado') THEN RAISE EXCEPTION 'patrimonio: Este tombamento já está em outro bem.'; END IF;

  IF n.descricao <> b.descricao THEN v_muda := v_muda || ('nome, que era "' || b.descricao || '"'); END IF;
  IF n.marca IS DISTINCT FROM b.marca THEN v_muda := v_muda || 'marca'::text; END IF;
  IF n.modelo IS DISTINCT FROM b.modelo THEN v_muda := v_muda || 'modelo'::text; END IF;
  IF n.serie IS DISTINCT FROM b.serie THEN v_muda := v_muda || ('número de série, que era ' || coalesce(b.serie, 'vazio')); END IF;
  IF n.especificacao IS DISTINCT FROM b.especificacao THEN v_muda := v_muda || 'especificação'::text; END IF;
  IF n.tombamento IS DISTINCT FROM b.tombamento THEN v_muda := v_muda || ('tombamento do Estado: ' || coalesce(n.tombamento, 'nenhum')); END IF;
  IF n.garantia_ate IS DISTINCT FROM b.garantia_ate THEN v_muda := v_muda || 'garantia'::text; END IF;
  IF n.observacao IS DISTINCT FROM b.observacao THEN v_muda := v_muda || 'observação'::text; END IF;
  IF n.condicao <> b.condicao THEN v_muda := v_muda || ('estado, de ' || b.condicao || ' para ' || n.condicao); END IF;
  IF n.local_id IS DISTINCT FROM b.local_id THEN v_muda := v_muda || ('lugar: ' || (SELECT nome FROM pat_locais WHERE id = n.local_id)); END IF;
  IF n.valor <> b.valor THEN v_muda := v_muda || ('valor, de ' || _pat_brl(b.valor) || ' para ' || _pat_brl(n.valor)); END IF;
  IF n.categoria <> b.categoria THEN v_muda := v_muda || ('categoria: ' || (SELECT nome FROM pat_categorias WHERE codigo = n.categoria)); END IF;
  IF n.adquirido_em <> b.adquirido_em THEN v_muda := v_muda || ('data da compra: ' || to_char(n.adquirido_em, 'DD/MM/YYYY')); END IF;
  IF n.uso_desde IS DISTINCT FROM b.uso_desde THEN v_muda := v_muda || ('em uso desde ' || coalesce(to_char(n.uso_desde, 'DD/MM/YYYY'), 'nunca')); END IF;
  IF (n.vida_util_meses, n.residual_pct) IS DISTINCT FROM (b.vida_util_meses, b.residual_pct) THEN v_muda := v_muda || 'vida útil e residual'::text; END IF;
  IF cardinality(v_muda) = 0 THEN RETURN; END IF;
  UPDATE pat_bens SET descricao = n.descricao, marca = left(n.marca, 80), modelo = left(n.modelo, 80), serie = left(n.serie, 80), especificacao = left(n.especificacao, 500), tombamento = left(n.tombamento, 40), garantia_ate = n.garantia_ate, observacao = left(n.observacao, 1000),
    condicao = n.condicao, local_id = n.local_id, valor = n.valor, categoria = n.categoria, adquirido_em = n.adquirido_em, uso_desde = n.uso_desde, vida_util_meses = n.vida_util_meses, residual_pct = n.residual_pct, versao = b.versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'mudou ' || array_to_string(v_muda, '; '), p_motivo);
END $$;

-- Cadastro feito por engano. O número não volta a ser usado.
CREATE OR REPLACE FUNCTION pat_bem_anular(p_bem uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e);
BEGIN
  IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Só a chefia anula um cadastro.' USING ERRCODE = '42501'; END IF;
  IF length(coalesce(_pat_txt(p_motivo), '')) < 10 THEN RAISE EXCEPTION 'patrimonio: Diga por que o cadastro está errado, em pelo menos 10 letras.'; END IF;
  IF b.situacao NOT IN ('sem_destino', 'guardado') OR _pat_termo_aberto(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: O bem está com alguém ou num termo. Receba de volta ou cancele o termo antes.'; END IF;
  UPDATE pat_vinculos SET ate = greatest(desde, _pat_hoje()) WHERE bem_id = b.id AND ate IS NULL;
  UPDATE pat_bens SET situacao = 'anulado', versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'anulou o cadastro', p_motivo);
END $$;

-- Bem novo que vai para o depósito, por enquanto sem dono
CREATE OR REPLACE FUNCTION pat_bem_guardar(p_bem uuid, p_local uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e);
BEGIN
  IF b.situacao <> 'sem_destino' OR _pat_termo_aberto(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Só bem sem responsável vai para guardado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = p_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha onde o bem fica guardado.'; END IF;
  UPDATE pat_bens SET situacao = 'guardado', local_id = p_local, versao = versao + 1, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'deixou guardado em ' || (SELECT nome FROM pat_locais WHERE id = p_local));
END $$;

-- Foto nova. A troca guarda a antiga. Envia o gestor e quem está com o bem.
CREATE OR REPLACE FUNCTION pat_bem_foto(p_bem uuid, p_tipo text, p_caminho text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); b pat_bens := _pat_exigir(p_bem, e);
BEGIN
  IF NOT e.gere AND b.responsavel_id IS DISTINCT FROM e.eu THEN RAISE EXCEPTION 'patrimonio: A foto é trocada pelo gestor ou por quem está com o bem.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_tipo, '') NOT IN ('frente', 'placa', 'detalhe') THEN RAISE EXCEPTION 'patrimonio: Escolha qual foto é.'; END IF;
  IF NOT _pat_arquivo_chegou(p_caminho, b.id) THEN RAISE EXCEPTION 'patrimonio: A foto não chegou. Envie de novo.'; END IF;
  UPDATE pat_arquivos SET ativo = false WHERE bem_id = b.id AND tipo = p_tipo AND ativo;
  INSERT INTO pat_arquivos (bem_id, tipo, caminho, nome, enviado_por) VALUES (b.id, p_tipo, p_caminho, 'Foto', e.eu);
  PERFORM _pat_evento(b.id, 'pôs a foto ' || CASE p_tipo WHEN 'frente' THEN 'de frente' WHEN 'placa' THEN 'da placa' ELSE 'de detalhe' END);
END $$;

-- ── Ligação com projetos ────────────────────────────────────
CREATE OR REPLACE FUNCTION pat_projeto_ligar(p_bem uuid, p_projeto text, p_item text, p_desde date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e); v_item text := _pat_conferir_projeto(p_projeto, p_item); v_dia date := coalesce(p_desde, _pat_hoje());
BEGIN
  IF v_dia > _pat_hoje() OR v_dia < b.adquirido_em THEN RAISE EXCEPTION 'patrimonio: O início fica entre a chegada do bem e hoje.'; END IF;
  IF EXISTS (SELECT 1 FROM pat_vinculos WHERE bem_id = b.id AND projeto = p_projeto AND ate IS NULL) THEN RAISE EXCEPTION 'patrimonio: O bem já está ligado a este projeto.'; END IF;
  INSERT INTO pat_vinculos (bem_id, projeto, papel, item, desde, criado_por) VALUES (b.id, p_projeto, 'usado', v_item, v_dia, e.eu);
  PERFORM _pat_evento(b.id, 'ligou ao projeto ' || (SELECT nome FROM projetos_institucionais WHERE codigo = p_projeto) || coalesce(', item ' || v_item, '') || ', desde ' || to_char(v_dia, 'DD/MM/YYYY'));
END $$;
CREATE OR REPLACE FUNCTION pat_projeto_desligar(p_vinculo uuid, p_ate date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v pat_vinculos; v_dia date := coalesce(p_ate, _pat_hoje());
BEGIN
  SELECT * INTO v FROM pat_vinculos WHERE id = p_vinculo AND papel = 'usado' AND ate IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Esta ligação já terminou.'; END IF;
  PERFORM _pat_exigir(v.bem_id, e);
  IF v_dia > _pat_hoje() OR v_dia < v.desde THEN RAISE EXCEPTION 'patrimonio: O fim fica entre o início da ligação e hoje.'; END IF;
  UPDATE pat_vinculos SET ate = v_dia WHERE id = v.id;
  PERFORM _pat_evento(v.bem_id, 'desligou do projeto ' || (SELECT nome FROM projetos_institucionais WHERE codigo = v.projeto) || ' em ' || to_char(v_dia, 'DD/MM/YYYY'));
END $$;
-- Quem pagou estava errado: a ligação antiga fica no histórico
CREATE OR REPLACE FUNCTION pat_projeto_corrigir(p_bem uuid, p_projeto text, p_item text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e); v_item text := _pat_conferir_projeto(p_projeto, p_item); a pat_vinculos;
BEGIN
  IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Só a chefia corrige quem pagou.' USING ERRCODE = '42501'; END IF;
  IF length(coalesce(_pat_txt(p_motivo), '')) < 10 THEN RAISE EXCEPTION 'patrimonio: Diga por que está corrigindo, em pelo menos 10 letras.'; END IF;
  SELECT * INTO a FROM pat_vinculos WHERE bem_id = b.id AND papel = 'comprado' AND ate IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Este bem não foi comprado por projeto.'; END IF;
  IF (a.projeto, a.item) IS NOT DISTINCT FROM (p_projeto, v_item) THEN RAISE EXCEPTION 'patrimonio: Já está neste item.'; END IF;
  UPDATE pat_vinculos SET ate = greatest(desde, _pat_hoje()), motivo = _pat_txt(p_motivo) WHERE id = a.id;
  UPDATE pat_vinculos SET ate = greatest(desde, _pat_hoje()) WHERE bem_id = b.id AND papel = 'usado' AND projeto = p_projeto AND ate IS NULL;
  INSERT INTO pat_vinculos (bem_id, projeto, papel, item, desde, criado_por) VALUES (b.id, p_projeto, 'comprado', v_item, b.adquirido_em, e.eu);
  PERFORM _pat_evento(b.id, 'corrigiu quem pagou: ' || (SELECT nome FROM projetos_institucionais WHERE codigo = p_projeto) || coalesce(', item ' || v_item, '') || '. Antes, ' || (SELECT nome FROM projetos_institucionais WHERE codigo = a.projeto) || coalesce(', item ' || a.item, ''), p_motivo);
END $$;

-- "Não há mais nada para cadastrar neste item." Motivo vazio reabre.
CREATE OR REPLACE FUNCTION pat_item_fechar(p_projeto text, p_item text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true);
BEGIN
  IF _pat_txt(p_motivo) IS NULL THEN UPDATE pat_itens_fechados SET ativo = false, por = e.eu, em = now() WHERE projeto = p_projeto AND item = p_item; RETURN; END IF;
  IF length(_pat_txt(p_motivo)) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que não há mais nada para cadastrar.'; END IF;
  INSERT INTO pat_itens_fechados (projeto, item, motivo, por) VALUES (p_projeto, _pat_conferir_projeto(p_projeto, p_item), left(_pat_txt(p_motivo), 500), e.eu)
  ON CONFLICT (projeto, item) DO UPDATE SET motivo = EXCLUDED.motivo, por = EXCLUDED.por, em = now(), ativo = true;
END $$;

-- ── Listas de apoio ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION pat_local_salvar(p_id uuid, p_nome text, p_uc uuid, p_ativo boolean DEFAULT true) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_nome text := _pat_txt(p_nome); v uuid := p_id;
BEGIN
  PERFORM _pat_eu(true);
  IF length(coalesce(v_nome, '')) NOT BETWEEN 3 AND 90 THEN RAISE EXCEPTION 'patrimonio: O nome do lugar vai de 3 a 90 letras.'; END IF;
  IF EXISTS (SELECT 1 FROM pat_locais WHERE lower(btrim(nome)) = lower(v_nome) AND id IS DISTINCT FROM p_id) THEN RAISE EXCEPTION 'patrimonio: Já existe um lugar com esse nome.'; END IF;
  IF p_id IS NULL THEN INSERT INTO pat_locais (nome, uc_id) VALUES (v_nome, p_uc) RETURNING id INTO v;
  ELSE UPDATE pat_locais SET nome = v_nome, uc_id = p_uc, ativo = coalesce(p_ativo, true) WHERE id = p_id; IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Lugar não encontrado.'; END IF; END IF;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pat_categoria_salvar(p_codigo text, p_vida integer, p_residual numeric, p_conferida boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true);
BEGIN
  IF NOT e.chefia THEN RAISE EXCEPTION 'patrimonio: Só a chefia muda a vida útil.' USING ERRCODE = '42501'; END IF;
  IF p_vida IS NULL OR p_vida NOT BETWEEN 1 AND 1200 OR p_residual IS NULL OR p_residual < 0 OR p_residual >= 100 THEN RAISE EXCEPTION 'patrimonio: Confira a vida útil e o residual.'; END IF;
  -- quem já foi cadastrado guarda a vida útil do dia da entrada; só o que ninguém conferiu ainda acompanha
  UPDATE pat_bens b SET vida_util_meses = p_vida, residual_pct = p_residual FROM pat_categorias c WHERE c.codigo = p_codigo AND NOT c.conferida AND b.categoria = c.codigo AND (b.vida_util_meses, b.residual_pct) = (c.vida_util_meses, c.residual_pct) AND (c.vida_util_meses, c.residual_pct) IS DISTINCT FROM (p_vida, p_residual);
  UPDATE pat_categorias SET vida_util_meses = p_vida, residual_pct = p_residual, conferida = coalesce(p_conferida, false) WHERE codigo = p_codigo;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Categoria não encontrada.'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pat_projeto_salvar(p_codigo text, p jsonb) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_nome text := _pat_txt(p->>'nome'); v text := p_codigo;
BEGIN
  PERFORM _pat_eu(true);
  IF length(coalesce(v_nome, '')) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'patrimonio: O nome do projeto vai de 3 a 80 letras.'; END IF;
  IF EXISTS (SELECT 1 FROM projetos_institucionais WHERE lower(nome) = lower(v_nome) AND codigo IS DISTINCT FROM p_codigo) THEN RAISE EXCEPTION 'patrimonio: Já existe um projeto com esse nome.'; END IF;
  IF coalesce(p->>'titularidade', '') NOT IN ('a_confirmar', 'sema', 'executora') THEN RAISE EXCEPTION 'patrimonio: Diga de quem são os bens.'; END IF;
  IF p_codigo IS NULL THEN
    v := 'projeto-' || (SELECT count(*) + 1 FROM projetos_institucionais);
    INSERT INTO projetos_institucionais (codigo, nome) VALUES (v, v_nome);
  END IF;
  UPDATE projetos_institucionais SET nome = v_nome, financiador = left(_pat_txt(p->>'financiador'), 120), contrato = left(_pat_txt(p->>'contrato'), 80), titularidade = p->>'titularidade', frase_etiqueta = left(_pat_txt(p->>'frase_etiqueta'), 90),
    ativo = coalesce((p->>'ativo')::boolean, true), atualizado_em = now() WHERE codigo = v;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Projeto não encontrado.'; END IF;
  RETURN v;
END $$;

-- A senha foi digitada agora há pouco (js/reautenticar.js confere num cliente à parte e o Supabase carimba a hora)
CREATE OR REPLACE FUNCTION _pat_senha() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN IF NOT coalesce(agua_reauth_valida(5), false) THEN RAISE EXCEPTION 'patrimonio: Confirme com a sua senha.' USING ERRCODE = '42501'; END IF; END $$;

-- Impressão digital: o termo e os bens dele. O que a pessoa leu tem de ser o que ela aceita.
CREATE OR REPLACE FUNCTION _pat_termo_hash(p_termo uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', _pat_termo_cod(t.numero), t.tipo, t.pessoa_id, t.setor_id, t.local_id, t.devolver_ate, t.texto, t.observacao,
    (SELECT string_agg(concat_ws(';', i.codigo, i.descricao, i.serie, i.condicao), '|' ORDER BY i.codigo) FROM pat_termo_itens i WHERE i.termo_id = t.id)), 'UTF8')), 'hex') FROM pat_termos t WHERE t.id = p_termo
$$;

-- Sino. Nunca avisa quem fez a ação nem conta desativada.
CREATE OR REPLACE FUNCTION _pat_avisar(p_quem uuid[], p_subtipo text, p_titulo text, p_texto text, p_bem uuid, p_termo uuid DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), x, auth.uid(), jsonb_build_object('modulo', 'patrimonio', 'subtipo', p_subtipo, 'bem_id', p_bem, 'termo_id', p_termo)
    FROM (SELECT DISTINCT q AS x FROM unnest(p_quem) q WHERE q IS NOT NULL AND q IS DISTINCT FROM auth.uid()) y WHERE _pat_conta(x)
$$;
CREATE OR REPLACE FUNCTION _pat_gestores() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(u.id), '{}') FROM usuarios u WHERE u.ativo AND _pat_conta(u.id) AND nivel_efetivo(u.id, 'patrimonio') = 'editar'
$$;
-- "3 bens" ou o nome do único
CREATE OR REPLACE FUNCTION _pat_termo_oque(p_termo uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN count(*) = 1 THEN min(descricao) || ' (' || min(codigo) || ')' ELSE count(*) || ' bens' END FROM pat_termo_itens WHERE termo_id = p_termo
$$;

-- Quem pode receber um bem, com o setor
CREATE OR REPLACE FUNCTION pat_pessoas() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _pat_eu(true);
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo, 'setor', (SELECT o.sigla FROM unidades_organizacionais o WHERE o.id = (_tarefa_setores(u.id))[1])) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE _pat_conta(u.id));
END $$;

-- p: { bens: [uuid], pessoa, tipo: uso | emprestimo, devolver_ate, local_id, observacao }
CREATE OR REPLACE FUNCTION pat_termo_criar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v_pessoa uuid := nullif(p->>'pessoa', '')::uuid; v_tipo text := p->>'tipo'; v_ate date := nullif(p->>'devolver_ate', '')::date; v_local uuid := nullif(p->>'local_id', '')::uuid; v_bens uuid[]; x uuid; b pat_bens; t pat_termos;
BEGIN
  v_bens := ARRAY(SELECT DISTINCT q::uuid FROM jsonb_array_elements_text(coalesce(p->'bens', '[]')) q ORDER BY 1);
  IF cardinality(v_bens) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'patrimonio: Escolha de 1 a 100 bens.'; END IF;
  IF v_pessoa IS NULL OR NOT _pat_conta(v_pessoa) THEN RAISE EXCEPTION 'patrimonio: Escolha quem vai receber.'; END IF;
  IF coalesce(v_tipo, '') NOT IN ('uso', 'emprestimo') THEN RAISE EXCEPTION 'patrimonio: Diga se é para uso ou empréstimo.'; END IF;
  IF v_tipo = 'uso' THEN v_ate := NULL;
  ELSIF v_ate IS NULL OR v_ate <= _pat_hoje() OR v_ate > _pat_hoje() + 366 THEN RAISE EXCEPTION 'patrimonio: O empréstimo precisa de uma data para devolver, em até um ano.'; END IF;
  IF v_local IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha o lugar na lista.'; END IF;
  -- confere tudo antes de criar: recusa não gasta número de termo
  FOREACH x IN ARRAY v_bens LOOP
    b := _pat_exigir(x, e);
    IF b.responsavel_id IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % está com %. Receba de volta antes de entregar a outra pessoa.', b.codigo, _pat_nome(b.responsavel_id); END IF;
    IF _pat_termo_aberto(b.id) IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: % já está num termo esperando aceite.', b.codigo; END IF;
  END LOOP;
  INSERT INTO pat_termos (tipo, pessoa_id, setor_id, local_id, devolver_ate, observacao, criado_por, texto)
  VALUES (v_tipo, v_pessoa, (_tarefa_setores(v_pessoa))[1], v_local, v_ate, left(_pat_txt(p->>'observacao'), 500), e.eu,
    'Recebi os bens listados neste termo, no estado descrito, e respondo pela guarda e pelo bom uso deles no serviço da Secretaria. Vou avisar o gestor do patrimônio se houver dano, perda, furto ou mudança de lugar, e devolvo os bens '
    || CASE WHEN v_tipo = 'emprestimo' THEN 'até ' || to_char(v_ate, 'DD/MM/YYYY') || ', ou antes, se forem pedidos.' ELSE 'quando deixar a função ou quando forem pedidos.' END) RETURNING * INTO t;
  FOREACH x IN ARRAY v_bens LOOP
    SELECT * INTO b FROM pat_bens WHERE id = x;
    INSERT INTO pat_termo_itens (termo_id, bem_id, codigo, descricao, serie, condicao) VALUES (t.id, b.id, b.codigo, concat_ws(' ', b.descricao, b.marca, b.modelo), b.serie, b.condicao);
    PERFORM _pat_evento(b.id, 'mandou o termo ' || _pat_termo_cod(t.numero) || ' para ' || _pat_nome(v_pessoa) || CASE WHEN v_tipo = 'emprestimo' THEN ', empréstimo até ' || to_char(v_ate, 'DD/MM/YYYY') ELSE '' END);
  END LOOP;
  PERFORM _pat_avisar(ARRAY[v_pessoa], 'patrimonio_termo', 'Bem para você aceitar: ' || _pat_termo_oque(t.id), _pat_nome(e.eu) || ' mandou o termo ' || _pat_termo_cod(t.numero) || '. Confira e aceite com a sua senha.', NULL, t.id);
  RETURN t.id;
END $$;

-- Só a pessoa indicada decide. Aceitar pede a senha; recusar pede o motivo.
CREATE OR REPLACE FUNCTION pat_termo_decidir(p_termo uuid, p_aceita boolean, p_motivo text, p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); t pat_termos; x uuid; v_hoje date := _pat_hoje(); v_oque text;
BEGIN
  SELECT * INTO t FROM pat_termos WHERE id = p_termo AND pessoa_id = e.eu FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Termo não encontrado ou de outra pessoa.' USING ERRCODE = '42501'; END IF;
  IF t.situacao <> 'aguardando' THEN RAISE EXCEPTION 'patrimonio: Este termo já foi %.', CASE t.situacao WHEN 'cancelado' THEN 'cancelado por quem mandou' WHEN 'recusado' THEN 'recusado' ELSE 'aceito' END; END IF;
  v_oque := _pat_termo_oque(t.id);
  IF NOT coalesce(p_aceita, false) THEN
    IF length(coalesce(_pat_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está recusando.'; END IF;
    UPDATE pat_termos SET situacao = 'recusado', decidido_em = now(), motivo = left(_pat_txt(p_motivo), 500) WHERE id = t.id;
    FOR x IN SELECT bem_id FROM pat_termo_itens WHERE termo_id = t.id LOOP PERFORM _pat_evento(x, 'recusou o termo ' || _pat_termo_cod(t.numero), p_motivo); END LOOP;
    PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_recusa', 'Termo recusado: ' || v_oque, _pat_nome(e.eu) || ' recusou: ' || _pat_txt(p_motivo), (SELECT bem_id FROM pat_termo_itens WHERE termo_id = t.id ORDER BY codigo LIMIT 1), t.id);
    RETURN;
  END IF;
  IF p_hash IS DISTINCT FROM _pat_termo_hash(t.id) THEN RAISE EXCEPTION 'patrimonio: O termo mudou depois que você abriu. Confira de novo antes de aceitar.'; END IF;
  IF t.devolver_ate < v_hoje THEN RAISE EXCEPTION 'patrimonio: O prazo deste empréstimo já passou. Peça um termo novo.'; END IF;
  PERFORM _pat_senha();
  UPDATE pat_termos SET situacao = 'aceito', decidido_em = now(), hash = p_hash WHERE id = t.id;
  UPDATE pat_bens b SET situacao = CASE t.tipo WHEN 'uso' THEN 'em_uso' ELSE 'emprestado' END, responsavel_id = e.eu, setor_id = t.setor_id, local_id = coalesce(t.local_id, b.local_id), devolver_ate = t.devolver_ate, uso_desde = coalesce(b.uso_desde, v_hoje), versao = b.versao + 1, atualizado_em = now()
    FROM pat_termo_itens i WHERE i.termo_id = t.id AND b.id = i.bem_id;
  FOR x IN SELECT bem_id FROM pat_termo_itens WHERE termo_id = t.id LOOP PERFORM _pat_evento(x, 'recebeu o bem e aceitou o termo ' || _pat_termo_cod(t.numero) || ' com a senha'); END LOOP;
  PERFORM _pat_avisar(ARRAY[t.criado_por], 'patrimonio_aceite', 'Termo aceito: ' || v_oque, _pat_nome(e.eu) || ' aceitou o termo ' || _pat_termo_cod(t.numero) || ' com a senha.', (SELECT bem_id FROM pat_termo_itens WHERE termo_id = t.id ORDER BY codigo LIMIT 1), t.id);
END $$;

CREATE OR REPLACE FUNCTION pat_termo_cancelar(p_termo uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); t pat_termos; x uuid;
BEGIN
  SELECT * INTO t FROM pat_termos WHERE id = p_termo FOR UPDATE;
  IF NOT FOUND OR t.situacao <> 'aguardando' THEN RAISE EXCEPTION 'patrimonio: Só dá para cancelar termo que ainda espera aceite.'; END IF;
  IF length(coalesce(_pat_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está cancelando.'; END IF;
  UPDATE pat_termos SET situacao = 'cancelado', decidido_em = now(), motivo = left(_pat_txt(p_motivo), 500) WHERE id = t.id;
  FOR x IN SELECT bem_id FROM pat_termo_itens WHERE termo_id = t.id LOOP PERFORM _pat_evento(x, 'cancelou o termo ' || _pat_termo_cod(t.numero), p_motivo); END LOOP;
  PERFORM _pat_avisar(ARRAY[t.pessoa_id], 'patrimonio_cancelado', 'Termo cancelado: ' || _pat_termo_oque(t.id), 'Não precisa mais aceitar. ' || _pat_txt(p_motivo), NULL, NULL);
END $$;

-- p: { bens: [{ id, condicao }], local_id, observacao }. Todos com a mesma pessoa: sai um comprovante por pessoa.
CREATE OR REPLACE FUNCTION pat_devolver(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); v_local uuid := nullif(p->>'local_id', '')::uuid; q jsonb; b pat_bens; v_pessoa uuid; v_id uuid := gen_random_uuid(); v_num int; v_txt text := ''; v_n int := 0; v_um text;
BEGIN
  IF jsonb_typeof(p->'bens') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'bens') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'patrimonio: Escolha de 1 a 100 bens.'; END IF;
  IF v_local IS NULL OR NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_local AND ativo) THEN RAISE EXCEPTION 'patrimonio: Escolha onde o bem vai ficar.'; END IF;
  PERFORM _pat_senha();
  FOR q IN SELECT x FROM jsonb_array_elements(p->'bens') x ORDER BY x->>'id' LOOP
    b := _pat_exigir((q->>'id')::uuid, e);
    IF b.responsavel_id IS NULL THEN RAISE EXCEPTION 'patrimonio: % não está com ninguém.', b.codigo; END IF;
    IF b.responsavel_id = e.eu THEN RAISE EXCEPTION 'patrimonio: Quem devolve não assina a própria devolução. Peça a outro gestor ou ao Super Admin.' USING ERRCODE = '42501'; END IF;
    IF v_pessoa <> b.responsavel_id THEN RAISE EXCEPTION 'patrimonio: Receba os bens de uma pessoa por vez.'; END IF;
    IF coalesce(q->>'condicao', '') NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN RAISE EXCEPTION 'patrimonio: Diga em que estado % voltou.', b.codigo; END IF;
    v_pessoa := b.responsavel_id;
  END LOOP;
  INSERT INTO pat_devolucoes (id, pessoa_id, recebido_por, local_id, observacao, hash) VALUES (v_id, v_pessoa, e.eu, v_local, left(_pat_txt(p->>'observacao'), 500), '-') RETURNING numero INTO v_num;
  FOR q IN SELECT x FROM jsonb_array_elements(p->'bens') x ORDER BY x->>'id' LOOP
    SELECT * INTO b FROM pat_bens WHERE id = (q->>'id')::uuid;
    CONTINUE WHEN b.responsavel_id IS NULL;   -- o mesmo bem duas vezes na lista
    UPDATE pat_termo_itens i SET devolucao_id = v_id, condicao_volta = q->>'condicao' FROM pat_termos t WHERE t.id = i.termo_id AND t.situacao = 'aceito' AND i.bem_id = b.id AND i.devolucao_id IS NULL;
    UPDATE pat_bens SET situacao = 'guardado', responsavel_id = NULL, setor_id = NULL, devolver_ate = NULL, local_id = v_local, condicao = q->>'condicao', pedido = NULL, versao = versao + 1, atualizado_em = now() WHERE id = b.id;
    PERFORM _pat_evento(b.id, 'recebeu de volta de ' || _pat_nome(v_pessoa) || ', em estado ' || (q->>'condicao') || ', com a senha (' || _pat_devolucao_cod(v_num) || ')', p->>'observacao');
    v_txt := v_txt || '|' || concat_ws(';', b.codigo, b.descricao, b.serie, b.condicao, q->>'condicao'); v_n := v_n + 1; v_um := b.descricao || ' (' || b.codigo || ')';
  END LOOP;
  UPDATE pat_devolucoes d SET hash = encode(sha256(convert_to(concat_ws('|', _pat_devolucao_cod(v_num), d.pessoa_id, d.recebido_por, d.local_id, d.observacao, d.criado_em) || v_txt, 'UTF8')), 'hex') WHERE d.id = v_id;
  UPDATE pat_termos t SET situacao = 'encerrado', encerrado_em = now() WHERE t.situacao = 'aceito' AND t.pessoa_id = v_pessoa AND NOT EXISTS (SELECT 1 FROM pat_termo_itens i WHERE i.termo_id = t.id AND i.devolucao_id IS NULL);
  PERFORM _pat_avisar(ARRAY[v_pessoa], 'patrimonio_devolucao', 'Devolução registrada: ' || CASE WHEN v_n = 1 THEN v_um ELSE v_n || ' bens' END, _pat_nome(e.eu) || ' recebeu de volta e assinou. O comprovante ' || _pat_devolucao_cod(v_num) || ' está em Meus bens.', NULL, NULL);
  RETURN v_id;
END $$;

-- Quem está com o bem avisa o gestor: quer devolver ou houve um problema
CREATE OR REPLACE FUNCTION pat_pedir(p_bem uuid, p_tipo text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); b pat_bens := _pat_exigir(p_bem, e); v_txt text := left(_pat_txt(p_texto), 500);
BEGIN
  IF b.responsavel_id IS DISTINCT FROM e.eu THEN RAISE EXCEPTION 'patrimonio: Só quem está com o bem avisa por aqui.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_tipo, '') NOT IN ('devolver', 'problema') THEN RAISE EXCEPTION 'patrimonio: Escolha o motivo do aviso.'; END IF;
  IF length(coalesce(v_txt, '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Escreva o que aconteceu ou quando pode devolver.'; END IF;
  UPDATE pat_bens SET pedido = jsonb_build_object('tipo', p_tipo, 'texto', v_txt, 'em', now()), atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, CASE p_tipo WHEN 'devolver' THEN 'pediu para devolver' ELSE 'avisou um problema' END, v_txt);
  PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_pedido', CASE p_tipo WHEN 'devolver' THEN 'Quer devolver: ' ELSE 'Problema com um bem: ' END || b.descricao || ' (' || b.codigo || ')', _pat_nome(e.eu) || ': ' || v_txt, b.id);
END $$;
CREATE OR REPLACE FUNCTION pat_pedido_resolver(p_bem uuid, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); b pat_bens := _pat_exigir(p_bem, e); v_txt text := left(_pat_txt(p_texto), 500);
BEGIN
  IF b.pedido IS NULL THEN RAISE EXCEPTION 'patrimonio: Este aviso já foi respondido.'; END IF;
  IF length(coalesce(v_txt, '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Escreva o que ficou combinado.'; END IF;
  UPDATE pat_bens SET pedido = NULL, atualizado_em = now() WHERE id = b.id;
  PERFORM _pat_evento(b.id, 'respondeu ao aviso', v_txt);
  PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Resposta sobre ' || b.descricao || ' (' || b.codigo || ')', v_txt, b.id);
END $$;

-- ── Ficha, termo e Meus bens ────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_termo_json(t pat_termos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', t.id, 'codigo', _pat_termo_cod(t.numero), 'tipo', t.tipo, 'situacao', t.situacao, 'pessoa', _pat_nome(t.pessoa_id), 'setor', (SELECT nome FROM unidades_organizacionais WHERE id = t.setor_id), 'local', (SELECT nome FROM pat_locais WHERE id = t.local_id),
    'devolver_ate', t.devolver_ate, 'texto', t.texto, 'observacao', t.observacao, 'criado_por', _pat_nome(t.criado_por), 'criado_em', t.criado_em, 'decidido_em', t.decidido_em, 'motivo', t.motivo, 'encerrado_em', t.encerrado_em, 'hash', coalesce(t.hash, _pat_termo_hash(t.id)),
    'integro', t.hash IS NULL OR t.hash = _pat_termo_hash(t.id),
    'bens', (SELECT jsonb_agg(jsonb_build_object('id', i.bem_id, 'codigo', i.codigo, 'descricao', i.descricao, 'serie', i.serie, 'condicao', i.condicao, 'condicao_volta', i.condicao_volta, 'devolucao', (SELECT _pat_devolucao_cod(d.numero) FROM pat_devolucoes d WHERE d.id = i.devolucao_id), 'devolvido_em', (SELECT d.criado_em FROM pat_devolucoes d WHERE d.id = i.devolucao_id),
        'foto', (SELECT caminho FROM pat_arquivos a WHERE a.bem_id = i.bem_id AND a.tipo = 'frente' AND a.ativo)) ORDER BY i.codigo) FROM pat_termo_itens i WHERE i.termo_id = t.id))
$$;
CREATE OR REPLACE FUNCTION _pat_devolucao_json(d pat_devolucoes) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', d.id, 'codigo', _pat_devolucao_cod(d.numero), 'pessoa', _pat_nome(d.pessoa_id), 'recebido_por', _pat_nome(d.recebido_por), 'local', (SELECT nome FROM pat_locais WHERE id = d.local_id), 'observacao', d.observacao, 'criado_em', d.criado_em, 'hash', d.hash,
    'bens', (SELECT jsonb_agg(jsonb_build_object('id', i.bem_id, 'codigo', i.codigo, 'descricao', i.descricao, 'serie', i.serie, 'condicao', i.condicao, 'condicao_volta', i.condicao_volta, 'termo', (SELECT _pat_termo_cod(t.numero) FROM pat_termos t WHERE t.id = i.termo_id)) ORDER BY i.codigo) FROM pat_termo_itens i WHERE i.devolucao_id = d.id))
$$;
-- Termo e comprovante de devolução: quem recebeu, quem mandou, o gestor e quem vê todos
CREATE OR REPLACE FUNCTION pat_documento(p_tipo text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu();
BEGIN
  IF p_tipo = 'termo' THEN RETURN (SELECT _pat_termo_json(t) FROM pat_termos t WHERE t.id = p_id AND (e.geral OR t.pessoa_id = e.eu)); END IF;
  RETURN (SELECT _pat_devolucao_json(d) FROM pat_devolucoes d WHERE d.id = p_id AND (e.geral OR d.pessoa_id = e.eu));
END $$;

CREATE OR REPLACE FUNCTION pat_bem(p_bem uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); b pat_bens; n pat_entradas; c pat_categorias; v_papel text; v_valor boolean; v_livre boolean;
BEGIN
  SELECT * INTO b FROM pat_bens WHERE id = p_bem;
  v_papel := CASE WHEN FOUND THEN _pat_papel(b, e) END;
  IF v_papel IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO n FROM pat_entradas WHERE id = b.entrada_id; SELECT * INTO c FROM pat_categorias WHERE codigo = b.categoria;
  v_valor := _pat_ve_valor(v_papel); v_livre := b.situacao IN ('sem_destino', 'guardado') AND _pat_termo_aberto(b.id) IS NULL;
  RETURN _pat_linha(b, v_papel) || jsonb_build_object('especificacao', b.especificacao, 'garantia_ate', b.garantia_ate, 'observacao', b.observacao, 'adquirido_em', b.adquirido_em, 'uso_desde', b.uso_desde, 'versao', b.versao,
    'titularidade', (SELECT j.titularidade FROM pat_vinculos v JOIN projetos_institucionais j ON j.codigo = v.projeto WHERE v.bem_id = b.id AND v.papel = 'comprado' AND v.ate IS NULL),
    'item_nome', (SELECT _pat_item_nome(v.projeto, v.item) FROM pat_vinculos v WHERE v.bem_id = b.id AND v.papel = 'comprado' AND v.ate IS NULL),
    'entrada', jsonb_build_object('id', n.id, 'origem_detalhe', n.origem_detalhe, 'junto', (SELECT count(*) - 1 FROM pat_bens x WHERE x.entrada_id = n.id AND x.situacao <> 'anulado'), 'faixa', _pat_faixa(n.id))
      || CASE WHEN v_valor THEN jsonb_build_object('fornecedor', n.fornecedor, 'empenho', n.empenho, 'nf_numero', n.nf_numero, 'nf_data', n.nf_data, 'nf_caminho', n.nf_caminho) ELSE '{}' END,
    'contas', CASE WHEN v_valor THEN jsonb_build_object('hoje', _pat_valor_em(b, _pat_hoje()), 'vida_util_meses', b.vida_util_meses, 'residual_pct', b.residual_pct, 'conferida', c.conferida) END,
    'fotos', (SELECT coalesce(jsonb_object_agg(a.tipo, a.caminho), '{}') FROM pat_arquivos a WHERE a.bem_id = b.id AND a.ativo AND a.tipo <> 'documento'),
    'termos', CASE WHEN e.geral THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'codigo', _pat_termo_cod(t.numero), 'situacao', t.situacao, 'pessoa', _pat_nome(t.pessoa_id), 'criado_em', t.criado_em, 'devolucao', i.devolucao_id, 'devolucao_codigo', (SELECT _pat_devolucao_cod(d.numero) FROM pat_devolucoes d WHERE d.id = i.devolucao_id)) ORDER BY t.numero DESC), '[]')
        FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = b.id) ELSE '[]' END,
    'pode', jsonb_build_object('editar', e.gere AND b.situacao <> 'anulado', 'corrigir', e.chefia AND b.situacao <> 'anulado', 'entregar', e.gere AND v_livre, 'guardar', e.gere AND v_livre AND b.situacao = 'sem_destino', 'anular', e.chefia AND v_livre,
      'receber', e.gere AND b.responsavel_id IS NOT NULL AND b.responsavel_id <> e.eu, 'foto', b.situacao <> 'anulado' AND (e.gere OR b.responsavel_id = e.eu), 'pedir', coalesce(b.responsavel_id = e.eu, false)),
    'historico', CASE WHEN v_papel = 'setor' THEN '[]' ELSE (SELECT coalesce(jsonb_agg(jsonb_build_object('texto', x.texto, 'motivo', x.motivo, 'autor', CASE WHEN x.autor_id IS NULL THEN 'Sistema' ELSE _pat_nome(x.autor_id) END, 'criado_em', x.criado_em) ORDER BY x.criado_em DESC), '[]') FROM pat_eventos x WHERE x.bem_id = b.id
        AND (v_valor OR x.texto NOT LIKE '%valor, de R$%')) END);
END $$;

CREATE OR REPLACE FUNCTION pat_meus() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu();
BEGIN
  RETURN jsonb_build_object('gere', e.gere,
    'termos', (SELECT coalesce(jsonb_agg(_pat_termo_json(t) ORDER BY t.numero), '[]') FROM pat_termos t WHERE t.pessoa_id = e.eu AND t.situacao = 'aguardando'),
    'bens', (SELECT coalesce(jsonb_agg(_pat_linha(b, 'responsavel') || jsonb_build_object('termo', (SELECT jsonb_build_object('id', t.id, 'codigo', _pat_termo_cod(t.numero), 'aceito_em', t.decidido_em) FROM pat_termo_itens i JOIN pat_termos t ON t.id = i.termo_id WHERE i.bem_id = b.id AND t.situacao = 'aceito' AND i.devolucao_id IS NULL LIMIT 1)) ORDER BY b.devolver_ate NULLS LAST, b.codigo), '[]') FROM pat_bens b WHERE b.responsavel_id = e.eu),
    'devolvidos', (SELECT coalesce(jsonb_agg(_pat_devolucao_json(d) ORDER BY d.numero DESC), '[]') FROM pat_devolucoes d WHERE d.pessoa_id = e.eu));
END $$;

-- ── Lembretes: empréstimo perto do prazo ou vencido, e termo parado ──
CREATE OR REPLACE FUNCTION pat_lembretes() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h date := _pat_hoje(); b pat_bens; t pat_termos; n int := 0;
BEGIN
  FOR b IN SELECT * FROM pat_bens WHERE situacao = 'emprestado' AND (devolver_ate IN (h, h + 3) OR (devolver_ate < h AND (h - devolver_ate) % 7 = 1))
       AND NOT EXISTS (SELECT 1 FROM notificacoes x WHERE x.meta->>'subtipo' = 'patrimonio_prazo' AND x.meta->>'bem_id' = pat_bens.id::text AND x.criado_em > now() - interval '20 hours') LOOP
    PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_prazo', CASE WHEN b.devolver_ate < h THEN 'Devolução atrasada: ' WHEN b.devolver_ate = h THEN 'Devolver hoje: ' ELSE 'Devolver em 3 dias: ' END || b.descricao || ' (' || b.codigo || ')', 'O prazo do empréstimo é ' || to_char(b.devolver_ate, 'DD/MM/YYYY') || '. Entregue ao gestor do patrimônio.', b.id);
    IF b.devolver_ate < h THEN PERFORM _pat_avisar(_pat_gestores(), 'patrimonio_atraso', 'Empréstimo atrasado: ' || b.descricao || ' (' || b.codigo || ')', 'Está com ' || _pat_nome(b.responsavel_id) || ' e o prazo era ' || to_char(b.devolver_ate, 'DD/MM/YYYY') || '.', b.id); END IF;
    n := n + 1;
  END LOOP;
  FOR t IN SELECT * FROM pat_termos WHERE situacao = 'aguardando' AND h - (criado_em AT TIME ZONE 'America/Rio_Branco')::date IN (3, 7, 14)
       AND NOT EXISTS (SELECT 1 FROM notificacoes x WHERE x.meta->>'subtipo' = 'patrimonio_termo' AND x.meta->>'termo_id' = pat_termos.id::text AND x.criado_em > now() - interval '20 hours') LOOP
    PERFORM _pat_avisar(ARRAY[t.pessoa_id], 'patrimonio_termo', 'Ainda falta aceitar: ' || _pat_termo_oque(t.id), 'O termo ' || _pat_termo_cod(t.numero) || ' espera você desde ' || to_char(t.criado_em AT TIME ZONE 'America/Rio_Branco', 'DD/MM') || '. Se não recebeu o bem, recuse e diga por quê.', NULL, t.id);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- ── Bens de um projeto: a tela do projeto e a relação em PDF e Excel ──
CREATE OR REPLACE FUNCTION pat_relacao(p_projeto text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu();
BEGIN
  IF p_projeto IS NOT NULL AND NOT (e.geral OR p_projeto = ANY (e.projetos)) THEN RAISE EXCEPTION 'patrimonio: Você não abre este projeto.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('por', _pat_nome(e.eu), 'em', now(), 'gere', e.gere,
    'projeto', (SELECT to_jsonb(j) - 'criado_em' - 'atualizado_em' FROM projetos_institucionais j WHERE j.codigo = p_projeto),
    'plano', (SELECT coalesce(jsonb_agg(to_jsonb(p)), '[]') FROM _pat_plano() p WHERE p.projeto = p_projeto),
    'bens', (SELECT coalesce(jsonb_agg(_pat_linha(x.b, x.papel) || jsonb_build_object('adquirido_em', (x.b).adquirido_em, 'uso_desde', (x.b).uso_desde)
        || CASE WHEN _pat_ve_valor(x.papel) THEN jsonb_build_object('valor_hoje', _pat_valor_em(x.b, _pat_hoje()), 'nf_numero', n.nf_numero, 'nf_data', n.nf_data, 'fornecedor', n.fornecedor, 'empenho', n.empenho) ELSE '{}' END ORDER BY (x.b).codigo), '[]')
      FROM (SELECT b, _pat_papel(b, e) AS papel FROM pat_bens b WHERE b.situacao <> 'anulado' AND (p_projeto IS NULL OR EXISTS (SELECT 1 FROM pat_vinculos v WHERE v.bem_id = b.id AND v.projeto = p_projeto AND v.ate IS NULL))) x
      JOIN pat_entradas n ON n.id = (x.b).entrada_id WHERE x.papel IS NOT NULL));
END $$;

-- ── Arquivos: bucket privado ────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('patrimonio', 'patrimonio', false, 15728640,
  ARRAY['application/pdf', 'application/xml', 'text/xml', 'image/jpeg', 'image/png', 'image/webp']) ON CONFLICT (id) DO NOTHING;
-- Pasta = a entrada ou o bem. Foto: quem vê o bem. Nota: quem vê o valor. Ninguém troca nem apaga.
CREATE OR REPLACE FUNCTION pat_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo;
BEGIN
  IF auth.uid() IS NULL OR p_caminho !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|xml|jpg|png|webp)$' OR NOT _pat_conta(auth.uid()) THEN RETURN false; END IF;
  e := _pat_escopo(auth.uid());
  IF e.gere THEN RETURN true; END IF;
  IF p_acao = 'enviar' THEN RETURN EXISTS (SELECT 1 FROM pat_bens WHERE id = split_part(p_caminho, '/', 1)::uuid AND responsavel_id = e.eu); END IF;
  RETURN EXISTS (SELECT 1 FROM pat_arquivos a JOIN pat_bens b ON b.id = a.bem_id WHERE a.caminho = p_caminho AND a.ativo AND (_pat_papel(b, e) IS NOT NULL OR _pat_termo_de(b.id, e.eu)))
      OR EXISTS (SELECT 1 FROM pat_entradas n JOIN pat_bens b ON b.entrada_id = n.id WHERE n.nf_caminho = p_caminho AND _pat_ve_valor(_pat_papel(b, e)));
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'patrimonio_ler') THEN
    CREATE POLICY patrimonio_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'patrimonio' AND pat_arquivo_pode(name, 'ler'));
    CREATE POLICY patrimonio_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'patrimonio' AND pat_arquivo_pode(name, 'enviar'));
  END IF;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
-- O projeto dá EXECUTE ao visitante em toda função nova: aqui tudo é fechado e só as da tela reabrem, para quem entrou.
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pat\_%' OR proname LIKE 'pat\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pat\_%' AND proname <> 'pat_lembretes' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── Sino: o aviso leva ao bem ou ao termo ───────────────────
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%termo_id%' THEN RETURN; END IF;
  IF d NOT LIKE '%''comunicado_id'', m.meta->>''comunicado_id'')%' THEN RAISE EXCEPTION '463: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''comunicado_id'', m.meta->>''comunicado_id'')', '''comunicado_id'', m.meta->>''comunicado_id'', ''bem_id'', m.meta->>''bem_id'', ''termo_id'', m.meta->>''termo_id'')');
END $$;

-- ── Rotina diária (05h41 no Acre) ───────────────────────────
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('patrimonio-lembretes', '41 10 * * *', 'SELECT public.pat_lembretes()'); END IF;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-031', 'Patrimônio: guarda de bens', 'nucleo', ARRAY['pat_bens', 'pat_termos', 'pat_termo_itens', 'pat_devolucoes', 'pat_eventos', 'pat_entradas', 'pat_arquivos', 'pat_vinculos'],
  'Saber que bens a Secretaria tem, com que recurso foram comprados e quem responde por cada um.', 'obrigacao_legal',
  'Art. 7º, II e III, com o art. 23: guarda e prestação de contas de bens públicos (Lei 4.320/1964, arts. 94 a 96).',
  ARRAY['servidores e colaboradores da Secretaria', 'fornecedores que assinam ou constam na nota fiscal'],
  ARRAY['nome e setor de quem está ou esteve com o bem', 'data do aceite e da devolução, confirmados com a senha', 'histórico de quem fez o quê e quando', 'nota fiscal e fotos do bem'],
  'coleta_direta', 'Cadastrado pelo gestor do patrimônio; aceite e devolução feitos pela própria pessoa.', false, false, false,
  'Uso interno: a própria pessoa, o setor dela, quem cuida do projeto que comprou o bem, o gestor do patrimônio e o Super Admin. A relação de bens de um projeto pode ir ao financiador, sem nome de pessoa. Operadores: Supabase e Vercel.', true,
  'Enquanto o bem existir e pelo prazo da prestação de contas do projeto.',
  'Migration 463. Nenhuma leitura direta das tabelas; nota e fotos em bucket privado. A etiqueta não leva nome nem valor.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-031');
