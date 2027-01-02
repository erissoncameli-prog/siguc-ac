-- 484 — Contratos da Secretaria (02/01/2027). Etapa 2 da proposta aprovada pelo dono; regras e decisões em docs/projetos/plano.md.
--
-- UMA LISTA SÓ. Contrato de terceirização (terc_contratos, 482) é o MESMO contrato, com o mesmo id: o que é do contrato muda num lado e vale no outro (gatilhos no fim).
-- Postos, salário e custo continuam só no Quadro de pessoal. Combustível (Frota) entra na etapa 4.
-- TRÊS JEITOS (tipo): 'consumo' vai sendo usado (água, papel), 'mensal' todo mês (limpeza, internet), 'unica' entrega única (veículo, obra).
-- CONTAS SÓ AQUI: saldo, ritmo e quando acaba (_ct_itens). O que já tinha sido usado antes do cadastro é perguntado; sem resposta (usado_antes nulo) o saldo é "no máximo".
-- QUEM VÊ (_ct_papel é a única conta disso): toda a equipe vê a lista, a vigência e o saldo. Valor, entrega, documento e histórico, só quem cuida, o setor, quem cuida do projeto que paga e a chefia.
-- Valor, vigência e quem paga, depois de informados, só mudam com motivo; com entrega registrada, valor e quem paga só pela DAF, pela chefia da Secretaria e pelo Super Admin.
-- Nenhuma tabela tem policy nem GRANT: tudo passa pelas funções. O visitante não executa nenhuma. Nada se apaga.
-- REPOSITÓRIO PÚBLICO: número, empresa, valor e nome reais só no banco.

-- ── Tabelas ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ct_contratos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),   -- o mesmo de terc_contratos, quando é terceirização
  numero        text NOT NULL CHECK (length(numero) BETWEEN 1 AND 40),
  empresa       text NOT NULL CHECK (length(empresa) BETWEEN 2 AND 160),
  cnpj          text CHECK (cnpj ~ '^\d{14}$'),               -- pessoa física fica sem: CPF não se guarda aqui
  objeto        text CHECK (length(objeto) <= 400),
  tipo          text NOT NULL DEFAULT 'mensal' CHECK (tipo IN ('consumo', 'mensal', 'unica')),
  sei           text CHECK (length(sei) <= 60),
  origem        text CHECK (length(origem) <= 120),           -- pregão, ata, dispensa
  fonte         text CHECK (length(fonte) <= 80),
  quem_paga     text[] NOT NULL DEFAULT '{}',                 -- códigos de projetos_institucionais e 'sema' (recurso da Secretaria)
  valor         numeric(14,2) CHECK (valor >= 0),
  valor_mensal  numeric(14,2) CHECK (valor_mensal >= 0),
  inicio        date,
  fim           date,
  entrega_ate   date,                                         -- só para entrega única
  setor_id      uuid REFERENCES unidades_organizacionais(id) ON DELETE SET NULL,
  terceirizado  boolean NOT NULL DEFAULT false,
  encerrado_em  date,
  observacao    text CHECK (length(observacao) <= 400),
  ativo         boolean NOT NULL DEFAULT true,
  versao        integer NOT NULL DEFAULT 1,
  criado_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio IS NULL OR fim IS NULL OR fim >= inicio)
);
COMMENT ON COLUMN ct_contratos.ativo IS 'false = cadastrado por engano. Contrato que acabou tem encerrado_em.';
-- "015/2024", "15/2024" e "Nº 15/2024" da mesma empresa são o mesmo contrato
CREATE UNIQUE INDEX IF NOT EXISTS ct_contratos_unico ON ct_contratos (_servidor_chave(empresa), _terc_numero(numero)) WHERE ativo;

CREATE TABLE IF NOT EXISTS ct_itens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id   uuid NOT NULL REFERENCES ct_contratos(id),
  descricao     text NOT NULL CHECK (length(descricao) BETWEEN 2 AND 300),
  por_valor     boolean NOT NULL DEFAULT false,               -- controlado em reais (passagens, manutenção): a quantidade é o valor contratado
  unidade       text NOT NULL CHECK (length(unidade) BETWEEN 1 AND 30),
  quantidade    numeric(14,3) NOT NULL CHECK (quantidade > 0),
  preco         numeric(14,4) CHECK (preco >= 0),
  usado_antes   numeric(14,3) CHECK (usado_antes >= 0),       -- usado antes de entrar no Sigabio; nulo = ninguém informou
  ordem         integer NOT NULL DEFAULT 0,
  versao        integer NOT NULL DEFAULT 1,
  ativo         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (usado_antes IS NULL OR usado_antes <= quantidade)
);
CREATE INDEX IF NOT EXISTS idx_ct_itens ON ct_itens (contrato_id, ordem) WHERE ativo;

CREATE TABLE IF NOT EXISTS ct_entregas (
  id             uuid PRIMARY KEY,                            -- nasce no navegador: repetir o envio não duplica
  contrato_id    uuid NOT NULL REFERENCES ct_contratos(id),
  data           date NOT NULL,
  nota           text CHECK (length(nota) <= 60),
  local          text CHECK (length(local) <= 120),
  observacao     text CHECK (length(observacao) <= 1000),
  anulada_em     timestamptz,
  anulada_por    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  anulada_motivo text,
  por            uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ct_entregas ON ct_entregas (contrato_id, data);
CREATE TABLE IF NOT EXISTS ct_entrega_itens (
  entrega_id uuid NOT NULL REFERENCES ct_entregas(id),
  item_id    uuid NOT NULL REFERENCES ct_itens(id),
  quantidade numeric(14,3) NOT NULL CHECK (quantidade > 0),
  PRIMARY KEY (entrega_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_ct_entrega_itens ON ct_entrega_itens (item_id);

-- Gestor, fiscal e substitutos, com a portaria. Quem não tem conta entra pelo nome: não recebe aviso nem registra.
CREATE TABLE IF NOT EXISTS ct_pessoas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES ct_contratos(id),
  papel       text NOT NULL CHECK (papel IN ('gestor', 'gestor_sub', 'fiscal', 'fiscal_sub')),
  usuario_id  uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  nome        text CHECK (length(nome) BETWEEN 3 AND 120),
  portaria    text CHECK (length(portaria) <= 120),
  desde       date NOT NULL,
  ate         date,
  por         uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  CHECK (ate IS NULL OR ate >= desde)
);
CREATE UNIQUE INDEX IF NOT EXISTS ct_pessoas_um ON ct_pessoas (contrato_id, papel, coalesce(usuario_id::text, _servidor_chave(nome))) WHERE ate IS NULL;
CREATE INDEX IF NOT EXISTS idx_ct_pessoas_conta ON ct_pessoas (usuario_id) WHERE ate IS NULL;

CREATE TABLE IF NOT EXISTS ct_arquivos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES ct_contratos(id),
  entrega_id  uuid REFERENCES ct_entregas(id),
  tipo        text NOT NULL CHECK (tipo IN ('contrato', 'aditivo', 'portaria', 'ordem', 'empenho', 'nota', 'foto', 'outro')),
  nome        text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  caminho     text NOT NULL UNIQUE,
  ativo       boolean NOT NULL DEFAULT true,
  enviado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  enviado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ct_arquivos ON ct_arquivos (contrato_id) WHERE ativo;
CREATE TABLE IF NOT EXISTS ct_eventos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES ct_contratos(id),
  autor_id    uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  texto       text NOT NULL,
  motivo      text,
  criado_em   timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_ct_eventos ON ct_eventos (contrato_id, criado_em);
CREATE TABLE IF NOT EXISTS ct_avisos (chave text PRIMARY KEY, criado_em timestamptz NOT NULL DEFAULT now());
-- Uma ou duas pessoas escolhidas pelo Super Admin para cadastrar (decisão do dono)
CREATE TABLE IF NOT EXISTS ct_cuidadores (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  por        uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  desde      timestamptz NOT NULL DEFAULT now(),
  tirado_em  timestamptz,
  tirado_por uuid REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ct_cuidadores_um ON ct_cuidadores (usuario_id) WHERE tirado_em IS NULL;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ct_contratos', 'ct_itens', 'ct_entregas', 'ct_entrega_itens', 'ct_pessoas', 'ct_arquivos', 'ct_eventos', 'ct_avisos', 'ct_cuidadores'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['ct_contratos', 'ct_itens', 'ct_entregas', 'ct_pessoas', 'ct_arquivos', 'ct_cuidadores'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t);
  END LOOP;
END $$;

-- ── Módulo: todo perfil de mesa abre; "editar" gere. Dona: a Divisão de Licitações e Contratos ──
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('contratos', 'Contratos', 'Administrativo', 'contratos', '../pages/contratos.html', 60, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p::text = 'super_admin' THEN 'editar' WHEN p::text IN ('brigadista', 'pesquisador_externo') THEN 'sem_acesso' ELSE 'visualizar' END)::nivel_acesso
  FROM modulos m CROSS JOIN unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'contratos' ON CONFLICT (perfil, modulo_id) DO NOTHING;
INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido)
SELECT m.id, u.id, 'editar' FROM modulos m, unidades_organizacionais u WHERE m.chave = 'contratos' AND u.sigla = 'DILIC' AND u.ativo
   AND NOT EXISTS (SELECT 1 FROM modulo_unidades x WHERE x.modulo_id = m.id AND x.unidade_org_id = u.id);

-- ── Peças internas ──────────────────────────────────────────
DO $$ BEGIN
  IF to_regtype('public.ct_escopo') IS NULL THEN CREATE TYPE ct_escopo AS (eu uuid, super boolean, gere boolean, chefe boolean, setores uuid[]); END IF;
END $$;
CREATE OR REPLACE FUNCTION _ct_conta(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT u.ativo AND nivel_efetivo(u.id, 'contratos')::text IN ('visualizar', 'editar') FROM usuarios u WHERE u.id = p), false)
$$;
CREATE OR REPLACE FUNCTION _ct_e_cuidador(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM ct_cuidadores WHERE usuario_id = p AND tirado_em IS NULL) AND _ct_conta(p)
$$;
-- chefe: quem está à frente da diretoria da área de contratos ou acima dela. Corrige valor e quem paga, e lê tudo.
CREATE OR REPLACE FUNCTION _ct_eu(p_gere boolean DEFAULT false) RETURNS ct_escopo LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := auth.uid(); n text; a uuid[]; e ct_escopo;
BEGIN
  n := CASE WHEN v IS NOT NULL AND EXISTS (SELECT 1 FROM usuarios WHERE id = v AND ativo) THEN nivel_efetivo(v, 'contratos')::text END;
  IF coalesce(n, 'sem_acesso') NOT IN ('visualizar', 'editar') THEN RAISE EXCEPTION 'contratos: Seu acesso não inclui os contratos.' USING ERRCODE = '42501'; END IF;
  a := _tarefa_alcance(v);
  e := ROW(v, n = 'editar', n = 'editar' OR _ct_e_cuidador(v), n = 'editar' OR EXISTS (SELECT 1 FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id JOIN unidades_organizacionais u ON u.id = x.unidade_org_id WHERE m.chave = 'contratos' AND u.pai_id = ANY (a)), _tarefa_setores(v) || a)::ct_escopo;
  IF p_gere AND NOT e.gere THEN RAISE EXCEPTION 'contratos: Só quem cuida dos contratos faz isto.' USING ERRCODE = '42501'; END IF;
  RETURN e;
END $$;
-- O que a pessoa é para o contrato: gere | cuida | ler | resumo. É a única conta disso no sistema.
CREATE OR REPLACE FUNCTION _ct_papel(c ct_contratos, e ct_escopo) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN e.gere THEN 'gere'
    WHEN EXISTS (SELECT 1 FROM ct_pessoas x WHERE x.contrato_id = c.id AND x.usuario_id = e.eu AND x.ate IS NULL) THEN 'cuida'
    WHEN e.chefe OR c.setor_id = ANY (e.setores)
      OR EXISTS (SELECT 1 FROM projetos_institucionais j WHERE j.codigo = ANY (c.quem_paga) AND (j.responsavel_id = e.eu OR _prj_abre(j, e.eu) OR EXISTS (SELECT 1 FROM prj_pessoas y WHERE y.projeto = j.codigo AND y.usuario_id = e.eu AND y.ativo)))
      OR (c.terceirizado AND _pes_e_cadastrador(e.eu)) THEN 'ler'
    ELSE 'resumo' END
$$;
CREATE OR REPLACE FUNCTION _ct_evento(p_contrato uuid, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO ct_eventos (contrato_id, autor_id, texto, motivo) VALUES (p_contrato, auth.uid(), p_texto, nullif(btrim(p_motivo), ''))
$$;
-- Lê com trava, para gravar. p_cuida: gestor e fiscal também podem.
CREATE OR REPLACE FUNCTION _ct_exigir(p_id uuid, e ct_escopo, p_cuida boolean DEFAULT false) RETURNS ct_contratos LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos; v text;
BEGIN
  SELECT * INTO c FROM ct_contratos WHERE id = p_id AND ativo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Contrato não encontrado. Atualize a página.'; END IF;
  v := _ct_papel(c, e);
  IF v = 'gere' OR (p_cuida AND v = 'cuida') THEN RETURN c; END IF;
  RAISE EXCEPTION 'contratos: %', CASE WHEN p_cuida THEN 'Só o gestor, o fiscal e quem cuida dos contratos fazem isto.' ELSE 'Só quem cuida dos contratos faz isto.' END USING ERRCODE = '42501';
END $$;
CREATE OR REPLACE FUNCTION _ct_br(d date) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT to_char(d, 'DD/MM/YYYY') $$;
-- 1234.5 → 1.234,5
CREATE OR REPLACE FUNCTION _ct_num(n numeric, p_casas int DEFAULT 3) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_casas = 2 THEN translate(to_char(n, 'FM999,999,999,990.00'), ',.', '.,') ELSE rtrim(translate(to_char(n, 'FM999,999,999,990.999'), ',.', '.,'), ',') END
$$;
CREATE OR REPLACE FUNCTION _ct_qtd(i ct_itens, n numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN i.por_valor THEN 'R$ ' || _ct_num(n, 2) ELSE _ct_num(n) || ' ' || i.unidade END
$$;
CREATE OR REPLACE FUNCTION _ct_data(p text, p_campo text) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d date;
BEGIN
  d := nullif(btrim(coalesce(p, '')), '')::date;
  IF d IS NOT NULL AND d NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN RAISE EXCEPTION 'contratos: Confira a data em "%".', p_campo; END IF;
  RETURN d;
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RAISE EXCEPTION 'contratos: Confira a data em "%".', p_campo;
END $$;
CREATE OR REPLACE FUNCTION _ct_numero(p text, p_campo text, p_max numeric DEFAULT 99999999999) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE n numeric;
BEGIN
  n := nullif(btrim(coalesce(p, '')), '')::numeric;
  IF n < 0 OR n > p_max OR n = 'NaN'::numeric THEN RAISE EXCEPTION 'contratos: Confira o número em "%".', p_campo; END IF;
  RETURN n;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'contratos: Confira o número em "%".', p_campo;
END $$;
CREATE OR REPLACE FUNCTION _ct_avisar(p_quem uuid[], p_subtipo text, p_titulo text, p_texto text, p_contrato uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), x, auth.uid(), jsonb_build_object('modulo', 'contratos', 'subtipo', p_subtipo, 'contrato_id', p_contrato)
    FROM (SELECT DISTINCT q AS x FROM unnest(p_quem) q WHERE q IS NOT NULL AND q IS DISTINCT FROM auth.uid()) y WHERE _ct_conta(x)
$$;
CREATE OR REPLACE FUNCTION _ct_nome(c ct_contratos) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'contrato ' || c.numero || ', ' || c.empresa $$;
CREATE OR REPLACE FUNCTION _ct_tem_entrega(p_contrato uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM ct_entregas WHERE contrato_id = p_contrato AND anulada_em IS NULL)
$$;

-- As contas de cada item: usado, saldo, ritmo por dia e quando acaba. Só aqui.
-- Ritmo: desde o início do contrato, se se sabe o que foi usado antes; senão, desde que entrou no Sigabio. Menos de 30 dias não dá ritmo.
CREATE OR REPLACE FUNCTION _ct_itens(c ct_contratos) RETURNS TABLE (id uuid, descricao text, unidade text, por_valor boolean, quantidade numeric, preco numeric, usado_antes numeric, usado numeric, saldo numeric, acaba_em date, ultima date, ordem integer, versao integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT z.id, z.descricao, z.unidade, z.por_valor, z.quantidade, z.preco, z.usado_antes, z.usado, z.quantidade - z.usado,
      CASE WHEN c.tipo = 'consumo' AND z.quantidade > z.usado AND z.ritmo > 0 AND (z.quantidade - z.usado) / z.ritmo < 3650 THEN _tarefa_hoje() + ceil((z.quantidade - z.usado) / z.ritmo)::int END, z.ultima, z.ordem, z.versao
    FROM (SELECT i.*, coalesce(i.usado_antes, 0) + r.q AS usado, r.ultima,
        CASE WHEN i.usado_antes IS NOT NULL AND _tarefa_hoje() - c.inicio >= 30 THEN (i.usado_antes + r.q) / (_tarefa_hoje() - c.inicio)
             WHEN i.usado_antes IS NULL AND _tarefa_hoje() - (i.criado_em AT TIME ZONE 'America/Rio_Branco')::date >= 30 THEN r.q / (_tarefa_hoje() - (i.criado_em AT TIME ZONE 'America/Rio_Branco')::date) END AS ritmo
      FROM ct_itens i CROSS JOIN LATERAL (SELECT coalesce(sum(x.quantidade), 0) AS q, max(n.data) AS ultima FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = i.id) r
     WHERE i.contrato_id = c.id AND i.ativo) z
$$;

-- A linha da lista. Quem só vê o resumo não recebe valor, nem o que falta no cadastro; item controlado em reais vai só em porcentagem.
CREATE OR REPLACE FUNCTION _ct_linha(c ct_contratos, e ct_escopo) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_papel text := _ct_papel(c, e); v jsonb; v_fis text[]; v_ges text[]; n int; v_zero int; v_sem int; v_pct numeric; v_um jsonb; v_acaba jsonb; v_ult date;
BEGIN
  SELECT coalesce(array_agg(coalesce(u.nome_completo, x.nome) ORDER BY x.papel, x.desde) FILTER (WHERE x.papel LIKE 'fiscal%'), '{}'), coalesce(array_agg(coalesce(u.nome_completo, x.nome) ORDER BY x.papel, x.desde) FILTER (WHERE x.papel LIKE 'gestor%'), '{}')
    INTO v_fis, v_ges FROM ct_pessoas x LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.contrato_id = c.id AND x.ate IS NULL;
  SELECT count(*), count(*) FILTER (WHERE i.saldo <= 0), count(*) FILTER (WHERE i.usado_antes IS NULL), max(i.ultima),
      100 * CASE WHEN count(*) = count(i.preco) AND sum(i.quantidade * i.preco) > 0 THEN sum(i.usado * i.preco) / sum(i.quantidade * i.preco) ELSE avg(i.usado / i.quantidade) END,
      CASE WHEN count(*) = 1 THEN (array_agg(CASE WHEN i.por_valor THEN jsonb_build_object('por_valor', true) ELSE jsonb_build_object('saldo', i.saldo, 'quantidade', i.quantidade, 'unidade', i.unidade) END))[1] END,
      (array_agg(jsonb_build_object('item', i.descricao, 'em', i.acaba_em) ORDER BY i.acaba_em) FILTER (WHERE i.acaba_em IS NOT NULL))[1]
    INTO n, v_zero, v_sem, v_ult, v_pct, v_um, v_acaba FROM _ct_itens(c) i;
  v := jsonb_build_object('id', c.id, 'numero', c.numero, 'empresa', c.empresa, 'objeto', c.objeto, 'tipo', c.tipo, 'inicio', c.inicio, 'fim', c.fim, 'entrega_ate', c.entrega_ate, 'encerrado_em', c.encerrado_em, 'terceirizado', c.terceirizado,
    'setor', (SELECT sigla FROM unidades_organizacionais WHERE id = c.setor_id), 'papel', v_papel, 'fiscais', to_jsonb(v_fis), 'gestores', to_jsonb(v_ges),
    'itens', n, 'zerados', v_zero, 'sem_usado', v_sem, 'pct', round(v_pct, 1), 'um', v_um, 'acaba', v_acaba, 'ultima', v_ult);
  IF v_papel = 'resumo' THEN RETURN v; END IF;
  RETURN v || jsonb_build_object('quem_paga', to_jsonb(c.quem_paga), 'meu', EXISTS (SELECT 1 FROM ct_pessoas x WHERE x.contrato_id = c.id AND x.usuario_id = e.eu AND x.ate IS NULL),
    'faltas', CASE WHEN c.encerrado_em IS NOT NULL THEN '[]'::jsonb ELSE to_jsonb(array_remove(ARRAY[CASE WHEN cardinality(v_fis) = 0 THEN 'fiscal' END, CASE WHEN c.objeto IS NULL THEN 'objeto' END, CASE WHEN c.inicio IS NULL THEN 'inicio' END, CASE WHEN c.fim IS NULL THEN 'fim' END,
      CASE WHEN c.valor IS NULL THEN 'valor' END, CASE WHEN cardinality(c.quem_paga) = 0 THEN 'quem_paga' END, CASE WHEN cardinality(v_ges) = 0 THEN 'gestor' END, CASE WHEN c.tipo <> 'mensal' AND n = 0 THEN 'itens' END, CASE WHEN v_sem > 0 THEN 'usado' END,
      CASE WHEN c.tipo = 'unica' AND c.entrega_ate IS NULL AND coalesce(v_pct, 0) < 100 THEN 'entrega_ate' END], NULL)) END);
END $$;

-- ── Ler ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION ct_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu();
BEGIN
  RETURN jsonb_build_object('eu', jsonb_build_object('id', e.eu, 'super', e.super, 'gere', e.gere, 'chefe', e.chefe), 'hoje', _tarefa_hoje(),
    'contratos', (SELECT coalesce(jsonb_agg(_ct_linha(c, e) ORDER BY c.empresa, c.numero), '[]') FROM ct_contratos c WHERE c.ativo),
    'projetos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', codigo, 'nome', nome, 'ativo', ativo) ORDER BY ordem, nome), '[]') FROM projetos_institucionais),
    'setores', CASE WHEN e.gere THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'sigla', sigla, 'nome', nome) ORDER BY nome), '[]') FROM unidades_organizacionais WHERE ativo AND tipo::text <> 'colegiado') END,
    'cuidadores', CASE WHEN e.super THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', k.usuario_id, 'nome', u.nome_completo, 'vale', _ct_e_cuidador(k.usuario_id)) ORDER BY u.nome_completo), '[]') FROM ct_cuidadores k JOIN usuarios u ON u.id = k.usuario_id WHERE k.tirado_em IS NULL) END);
END $$;
-- Quem pode ser gestor, fiscal ou cuidar dos contratos
CREATE OR REPLACE FUNCTION ct_contas() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _ct_eu(true);
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'nome', u.nome_completo, 'setor', (SELECT o.sigla FROM unidades_organizacionais o WHERE o.id = (_tarefa_setores(u.id))[1])) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE _ct_conta(u.id));
END $$;
CREATE OR REPLACE FUNCTION ct_detalhe(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos; v jsonb; v_papel text; v_le boolean; v_tem boolean;
BEGIN
  SELECT * INTO c FROM ct_contratos WHERE id = p_id AND ativo;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_papel := _ct_papel(c, e); v_le := v_papel <> 'resumo'; v_tem := _ct_tem_entrega(c.id);
  v := _ct_linha(c, e) || jsonb_build_object('pode', jsonb_build_object('gerir', e.gere, 'corrigir', e.gere AND (e.chefe OR NOT v_tem), 'registrar', v_papel IN ('gere', 'cuida')),
    'lista', (SELECT coalesce(jsonb_agg(CASE WHEN v_le THEN to_jsonb(i) - 'ordem' ELSE jsonb_build_object('id', i.id, 'descricao', i.descricao, 'usado_antes', i.usado_antes IS NOT NULL, 'acaba_em', i.acaba_em, 'por_valor', i.por_valor, 'pct', round(100 * i.usado / i.quantidade, 1))
        || CASE WHEN i.por_valor THEN '{}'::jsonb ELSE jsonb_build_object('unidade', i.unidade, 'quantidade', i.quantidade, 'usado', i.usado, 'saldo', i.saldo) END END ORDER BY i.ordem, i.descricao), '[]') FROM _ct_itens(c) i));
  IF NOT v_le THEN RETURN v; END IF;
  RETURN v || jsonb_build_object('cnpj', c.cnpj, 'sei', c.sei, 'origem', c.origem, 'fonte', c.fonte, 'valor', c.valor, 'valor_mensal', c.valor_mensal, 'setor_id', c.setor_id, 'observacao', c.observacao, 'versao', c.versao, 'tem_entrega', v_tem,
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'papel', x.papel, 'nome', coalesce(u.nome_completo, x.nome), 'conta', x.usuario_id IS NOT NULL AND _ct_conta(x.usuario_id), 'portaria', x.portaria, 'desde', x.desde, 'ate', x.ate) ORDER BY (x.ate IS NOT NULL), array_position(ARRAY['gestor', 'gestor_sub', 'fiscal', 'fiscal_sub'], x.papel), x.desde), '[]')
      FROM ct_pessoas x LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.contrato_id = c.id),
    'entregas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'data', n.data, 'nota', n.nota, 'local', n.local, 'observacao', n.observacao, 'por', (SELECT nome_completo FROM usuarios WHERE id = n.por), 'em', n.criado_em, 'meu', n.por = e.eu, 'fora', n.data > c.fim OR n.data > c.encerrado_em, 'anulada', CASE WHEN n.anulada_em IS NOT NULL THEN coalesce(n.anulada_motivo, '') END,
        'itens', (SELECT coalesce(jsonb_agg(jsonb_build_object('item', i.descricao, 'quantidade', x.quantidade, 'unidade', i.unidade, 'por_valor', i.por_valor) ORDER BY i.ordem), '[]') FROM ct_entrega_itens x JOIN ct_itens i ON i.id = x.item_id WHERE x.entrega_id = n.id)) ORDER BY n.data DESC, n.criado_em DESC), '[]')
      FROM ct_entregas n WHERE n.contrato_id = c.id),
    'arquivos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'nome', a.nome, 'caminho', a.caminho, 'entrega', a.entrega_id, 'em', a.enviado_em, 'meu', a.enviado_por = e.eu, 'por', (SELECT nome_completo FROM usuarios WHERE id = a.enviado_por)) ORDER BY a.enviado_em DESC), '[]') FROM ct_arquivos a WHERE a.contrato_id = c.id AND a.ativo),
    'equipe', CASE WHEN c.terceirizado THEN jsonb_build_object('pessoas', (SELECT count(*) FROM servidor_vinculos k JOIN terc_postos q ON q.id = k.posto_id WHERE q.contrato_id = c.id AND k.ate IS NULL), 'abre', coalesce((_pes_escopo(e.eu)).tudo, false)) END,
    'historico', (SELECT coalesce(jsonb_agg(jsonb_build_object('em', h.criado_em, 'quem', coalesce((SELECT nome_completo FROM usuarios WHERE id = h.autor_id), 'Sigabio'), 'texto', h.texto, 'motivo', h.motivo) ORDER BY h.criado_em DESC), '[]') FROM (SELECT * FROM ct_eventos WHERE contrato_id = c.id ORDER BY criado_em DESC LIMIT 200) h));
END $$;

-- ── Gravar: o contrato ──────────────────────────────────────
-- p traz só o que mudou. motivo: obrigatório para mudar valor, vigência ou quem paga depois de informados.
CREATE OR REPLACE FUNCTION ct_salvar(p_id uuid, p jsonb, p_versao integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos; a ct_contratos; v_motivo text := _pat_txt(p->>'motivo'); v_mudou text[]; v_dinheiro boolean; v_vigencia boolean;
BEGIN
  IF p_id IS NOT NULL THEN
    c := _ct_exigir(p_id, e); a := c;
    IF p_versao IS NOT NULL AND p_versao <> c.versao THEN RAISE EXCEPTION 'contratos: Alguém mudou este contrato enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
  ELSE c.quem_paga := '{}'; c.terceirizado := false; c.tipo := 'consumo'; END IF;
  IF p_id IS NULL OR p ? 'numero' THEN c.numero := _pat_txt(p->>'numero'); END IF;
  IF c.numero IS NULL OR length(c.numero) > 40 THEN RAISE EXCEPTION 'contratos: Diga o número do contrato, com até 40 letras.'; END IF;
  IF p_id IS NULL OR p ? 'empresa' THEN c.empresa := _pat_txt(p->>'empresa'); END IF;
  IF length(coalesce(c.empresa, '')) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'contratos: Diga o nome da empresa ou da pessoa contratada.'; END IF;
  IF p ? 'cnpj' THEN c.cnpj := nullif(regexp_replace(coalesce(p->>'cnpj', ''), '\D', '', 'g'), ''); END IF;
  IF length(c.cnpj) <> 14 THEN RAISE EXCEPTION 'contratos: O CNPJ tem 14 números. Para pessoa física, deixe em branco.'; END IF;
  IF p ? 'tipo' THEN c.tipo := coalesce(p->>'tipo', ''); END IF;
  IF c.tipo NOT IN ('consumo', 'mensal', 'unica') THEN RAISE EXCEPTION 'contratos: Diga que tipo de contrato é.'; END IF;
  IF p ? 'objeto' THEN c.objeto := _pat_txt(p->>'objeto'); END IF;
  IF p ? 'sei' THEN c.sei := _pat_txt(p->>'sei'); END IF;
  IF p ? 'origem' THEN c.origem := _pat_txt(p->>'origem'); END IF;
  IF p ? 'fonte' THEN c.fonte := _pat_txt(p->>'fonte'); END IF;
  IF p ? 'observacao' THEN c.observacao := nullif(btrim(p->>'observacao'), ''); END IF;
  IF length(c.objeto) > 400 OR length(c.observacao) > 400 THEN RAISE EXCEPTION 'contratos: O objeto e a observação vão até 400 letras.'; END IF;
  IF length(c.sei) > 60 OR length(c.fonte) > 80 OR length(c.origem) > 120 THEN RAISE EXCEPTION 'contratos: Processo, fonte ou origem está comprido demais.'; END IF;
  IF p ? 'valor' THEN c.valor := _ct_numero(p->>'valor', 'Valor total'); END IF;
  IF p ? 'valor_mensal' THEN c.valor_mensal := _ct_numero(p->>'valor_mensal', 'Valor por mês'); END IF;
  IF p ? 'inicio' THEN c.inicio := _ct_data(p->>'inicio', 'Início'); END IF;
  IF p ? 'fim' THEN c.fim := _ct_data(p->>'fim', 'Fim'); END IF;
  IF c.inicio > c.fim THEN RAISE EXCEPTION 'contratos: O fim vem depois do início.'; END IF;
  IF p ? 'entrega_ate' THEN c.entrega_ate := _ct_data(p->>'entrega_ate', 'Prazo de entrega'); END IF;
  IF c.tipo <> 'unica' THEN c.entrega_ate := NULL; END IF;
  IF p ? 'setor_id' THEN
    c.setor_id := nullif(p->>'setor_id', '')::uuid;
    IF c.setor_id IS NOT NULL AND c.setor_id IS DISTINCT FROM a.setor_id AND NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = c.setor_id AND ativo) THEN RAISE EXCEPTION 'contratos: Escolha o setor na lista.'; END IF;
  END IF;
  IF p ? 'quem_paga' THEN
    IF jsonb_typeof(p->'quem_paga') NOT IN ('array', 'null') THEN RAISE EXCEPTION 'contratos: Escolha quem paga na lista.'; END IF;
    c.quem_paga := ARRAY(SELECT DISTINCT x FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p->'quem_paga') = 'array' THEN p->'quem_paga' ELSE '[]' END) x ORDER BY x);
    IF EXISTS (SELECT 1 FROM unnest(c.quem_paga) x WHERE x <> 'sema' AND NOT EXISTS (SELECT 1 FROM projetos_institucionais WHERE codigo = x)) THEN RAISE EXCEPTION 'contratos: Escolha quem paga na lista.'; END IF;
  END IF;
  IF p ? 'terceirizado' THEN
    c.terceirizado := coalesce((p->>'terceirizado')::boolean, false);
    IF a.terceirizado AND NOT c.terceirizado AND EXISTS (SELECT 1 FROM terc_postos WHERE contrato_id = c.id) THEN RAISE EXCEPTION 'contratos: Este contrato tem postos no Quadro de pessoal. Ele continua sendo de terceirização.'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM ct_contratos z WHERE z.ativo AND _servidor_chave(z.empresa) = _servidor_chave(c.empresa) AND _terc_numero(z.numero) = _terc_numero(c.numero) AND z.id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'contratos: O contrato % da % já está cadastrado.', c.numero, c.empresa; END IF;
  IF p_id IS NULL THEN
    INSERT INTO ct_contratos (numero, empresa, cnpj, objeto, tipo, sei, origem, fonte, quem_paga, valor, valor_mensal, inicio, fim, entrega_ate, setor_id, terceirizado, observacao, criado_por)
      VALUES (c.numero, c.empresa, c.cnpj, c.objeto, c.tipo, c.sei, c.origem, c.fonte, c.quem_paga, c.valor, c.valor_mensal, c.inicio, c.fim, c.entrega_ate, c.setor_id, c.terceirizado, c.observacao, e.eu) RETURNING id INTO c.id;
    PERFORM _ct_evento(c.id, 'cadastrou o contrato');
    RETURN c.id;
  END IF;
  v_dinheiro := (a.valor IS NOT NULL AND c.valor IS DISTINCT FROM a.valor) OR (a.valor_mensal IS NOT NULL AND c.valor_mensal IS DISTINCT FROM a.valor_mensal) OR (cardinality(a.quem_paga) > 0 AND c.quem_paga <> a.quem_paga);
  v_vigencia := (a.inicio IS NOT NULL AND c.inicio IS DISTINCT FROM a.inicio) OR (a.fim IS NOT NULL AND c.fim IS DISTINCT FROM a.fim);
  IF v_dinheiro AND NOT e.chefe AND _ct_tem_entrega(c.id) THEN RAISE EXCEPTION 'contratos: Já há entrega registrada. Valor e quem paga, agora, só a DAF, a chefia da Secretaria ou o Super Admin corrigem.' USING ERRCODE = '42501'; END IF;
  IF (v_dinheiro OR v_vigencia) AND length(coalesce(v_motivo, '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga o motivo: % já estava informado.', CASE WHEN v_vigencia THEN 'a vigência' ELSE 'o valor ou quem paga' END; END IF;
  UPDATE ct_contratos SET numero = c.numero, empresa = c.empresa, cnpj = c.cnpj, objeto = c.objeto, tipo = c.tipo, sei = c.sei, origem = c.origem, fonte = c.fonte, quem_paga = c.quem_paga, valor = c.valor, valor_mensal = c.valor_mensal,
    inicio = c.inicio, fim = c.fim, entrega_ate = c.entrega_ate, setor_id = c.setor_id, terceirizado = c.terceirizado, observacao = c.observacao, versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  v_mudou := _ct_diferenca(a, c);
  IF cardinality(v_mudou) > 0 THEN PERFORM _ct_evento(c.id, 'mudou ' || array_to_string(v_mudou, '; '), v_motivo); END IF;
  RETURN c.id;
END $$;
-- O que mudou, em palavras, para o histórico
CREATE OR REPLACE FUNCTION _ct_diferenca(a ct_contratos, c ct_contratos) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT array_remove(ARRAY[CASE WHEN c.numero <> a.numero THEN 'o número, antes ' || a.numero END, CASE WHEN c.empresa <> a.empresa THEN 'a empresa, antes ' || a.empresa END, CASE WHEN c.cnpj IS DISTINCT FROM a.cnpj THEN 'o CNPJ' END, CASE WHEN c.objeto IS DISTINCT FROM a.objeto THEN 'o objeto' END,
    CASE WHEN c.tipo <> a.tipo THEN 'o tipo de contrato' END, CASE WHEN c.sei IS DISTINCT FROM a.sei THEN 'o processo no SEI' END, CASE WHEN c.origem IS DISTINCT FROM a.origem THEN 'a origem' END, CASE WHEN c.fonte IS DISTINCT FROM a.fonte THEN 'a fonte' END,
    CASE WHEN c.quem_paga <> a.quem_paga THEN 'quem paga' END, CASE WHEN c.valor IS DISTINCT FROM a.valor THEN 'o valor total' || coalesce(', antes R$ ' || _ct_num(a.valor, 2), '') END, CASE WHEN c.valor_mensal IS DISTINCT FROM a.valor_mensal THEN 'o valor por mês' || coalesce(', antes R$ ' || _ct_num(a.valor_mensal, 2), '') END,
    CASE WHEN c.inicio IS DISTINCT FROM a.inicio THEN 'o início' || coalesce(', antes ' || _ct_br(a.inicio), '') END, CASE WHEN c.fim IS DISTINCT FROM a.fim THEN 'o fim para ' || coalesce(_ct_br(c.fim), 'em aberto') || coalesce(', antes ' || _ct_br(a.fim), '') END,
    CASE WHEN c.entrega_ate IS DISTINCT FROM a.entrega_ate THEN 'o prazo de entrega' || coalesce(', antes ' || _ct_br(a.entrega_ate), '') END, CASE WHEN c.setor_id IS DISTINCT FROM a.setor_id THEN 'o setor' END, CASE WHEN c.terceirizado <> a.terceirizado THEN 'se é de terceirização' END,
    CASE WHEN c.encerrado_em IS DISTINCT FROM a.encerrado_em THEN 'o encerramento' END, CASE WHEN c.observacao IS DISTINCT FROM a.observacao THEN 'a observação' END], NULL)
$$;
CREATE OR REPLACE FUNCTION ct_encerrar(p_id uuid, p_em text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_id, e); v date := coalesce(_ct_data(p_em, 'Último dia'), _tarefa_hoje());
BEGIN
  IF c.encerrado_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Este contrato já está encerrado.'; END IF;
  IF v > _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: O último dia não pode ser no futuro.'; END IF;
  IF v < c.inicio THEN RAISE EXCEPTION 'contratos: O último dia é antes do início do contrato.'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está encerrando.'; END IF;
  UPDATE ct_contratos SET encerrado_em = v, versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  PERFORM _ct_evento(c.id, 'encerrou o contrato em ' || _ct_br(v), p_motivo);
END $$;
CREATE OR REPLACE FUNCTION ct_reabrir(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_id, e);
BEGIN
  IF c.encerrado_em IS NULL THEN RAISE EXCEPTION 'contratos: Este contrato não está encerrado.'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está reabrindo.'; END IF;
  UPDATE ct_contratos SET encerrado_em = NULL, versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  PERFORM _ct_evento(c.id, 'reabriu o contrato', p_motivo);
END $$;
-- Cadastrado por engano: sai da lista, com motivo. Com entrega registrada não é engano.
CREATE OR REPLACE FUNCTION ct_anular(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_id, e);
BEGIN
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está tirando da lista.'; END IF;
  IF _ct_tem_entrega(c.id) THEN RAISE EXCEPTION 'contratos: Este contrato já tem entrega registrada. Encerre em vez de tirar da lista.'; END IF;
  IF c.terceirizado AND EXISTS (SELECT 1 FROM terc_postos WHERE contrato_id = c.id) THEN RAISE EXCEPTION 'contratos: Este contrato tem postos no Quadro de pessoal. Encerre em vez de tirar da lista.'; END IF;
  UPDATE ct_contratos SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE id = c.id;
  PERFORM _ct_evento(c.id, 'tirou o contrato da lista', p_motivo);
END $$;

-- ── Gravar: itens ───────────────────────────────────────────
-- usado_antes: "quanto já foi usado até hoje". Contrato que começa hoje ou depois começa do zero.
CREATE OR REPLACE FUNCTION ct_item_salvar(p_id uuid, p_contrato uuid, p jsonb, p_versao integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos; i ct_itens; a ct_itens; v_motivo text := _pat_txt(p->>'motivo'); v_reg numeric := 0; v_mudou text[];
BEGIN
  IF p_id IS NOT NULL THEN SELECT contrato_id INTO p_contrato FROM ct_itens WHERE id = p_id AND ativo; END IF;
  c := _ct_exigir(p_contrato, e);
  IF p_id IS NOT NULL THEN
    SELECT * INTO i FROM ct_itens WHERE id = p_id FOR UPDATE; a := i;
    IF p_versao IS NOT NULL AND p_versao <> i.versao THEN RAISE EXCEPTION 'contratos: Alguém mudou este item enquanto você editava. Abra de novo e refaça a mudança.'; END IF;
    SELECT coalesce(sum(x.quantidade), 0) INTO v_reg FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = i.id;
  ELSE i.por_valor := false; END IF;
  IF p_id IS NULL OR p ? 'descricao' THEN i.descricao := _pat_txt(p->>'descricao'); END IF;
  IF length(coalesce(i.descricao, '')) NOT BETWEEN 2 AND 300 THEN RAISE EXCEPTION 'contratos: Descreva o item, em 2 a 300 letras.'; END IF;
  IF p ? 'por_valor' THEN i.por_valor := coalesce((p->>'por_valor')::boolean, false); END IF;
  IF p_id IS NOT NULL AND i.por_valor <> a.por_valor AND v_reg > 0 THEN RAISE EXCEPTION 'contratos: Este item já tem entrega. O jeito de medir não muda mais.'; END IF;
  IF p_id IS NULL OR p ? 'unidade' OR p ? 'por_valor' THEN i.unidade := CASE WHEN i.por_valor THEN 'R$' ELSE coalesce(_pat_txt(p->>'unidade'), CASE WHEN NOT a.por_valor THEN a.unidade END, 'unidades') END; END IF;
  IF length(i.unidade) > 30 THEN RAISE EXCEPTION 'contratos: A unidade vai até 30 letras.'; END IF;
  IF p_id IS NULL OR p ? 'quantidade' THEN i.quantidade := _ct_numero(p->>'quantidade', CASE WHEN i.por_valor THEN 'Valor contratado' ELSE 'Quantidade' END); END IF;
  IF coalesce(i.quantidade, 0) <= 0 THEN RAISE EXCEPTION 'contratos: Diga %.', CASE WHEN i.por_valor THEN 'o valor contratado' ELSE 'a quantidade contratada' END; END IF;
  IF p ? 'preco' THEN i.preco := _ct_numero(p->>'preco', 'Preço de cada um'); END IF;
  IF i.por_valor THEN i.preco := 1; ELSIF a.por_valor AND NOT p ? 'preco' THEN i.preco := NULL; END IF;
  IF p ? 'usado_antes' THEN i.usado_antes := _ct_numero(p->>'usado_antes', 'Já usado'); END IF;
  IF p_id IS NULL AND i.usado_antes IS NULL AND c.inicio >= _tarefa_hoje() THEN i.usado_antes := 0; END IF;
  IF i.quantidade < coalesce(i.usado_antes, 0) + v_reg THEN RAISE EXCEPTION 'contratos: O contratado não pode ser menor do que o já usado, que é %.', _ct_qtd(i, coalesce(i.usado_antes, 0) + v_reg); END IF;
  IF p_id IS NULL THEN
    IF _ct_tem_entrega(c.id) AND NOT e.chefe THEN RAISE EXCEPTION 'contratos: Já há entrega registrada. Item novo, agora, só a DAF, a chefia da Secretaria ou o Super Admin incluem.' USING ERRCODE = '42501'; END IF;
    INSERT INTO ct_itens (contrato_id, descricao, por_valor, unidade, quantidade, preco, usado_antes, ordem) VALUES (c.id, i.descricao, i.por_valor, i.unidade, i.quantidade, i.preco, i.usado_antes, (SELECT coalesce(max(ordem), 0) + 1 FROM ct_itens WHERE contrato_id = c.id)) RETURNING id INTO i.id;
    PERFORM _ct_evento(c.id, 'cadastrou o item ' || i.descricao || ', ' || _ct_qtd(i, i.quantidade));
    RETURN i.id;
  END IF;
  IF i.quantidade <> a.quantidade OR (a.preco IS NOT NULL AND i.preco IS DISTINCT FROM a.preco) OR (a.usado_antes IS NOT NULL AND i.usado_antes IS DISTINCT FROM a.usado_antes) THEN
    IF v_reg > 0 AND NOT e.chefe THEN RAISE EXCEPTION 'contratos: Este item já tem entrega. Quantidade e preço, agora, só a DAF, a chefia da Secretaria ou o Super Admin corrigem.' USING ERRCODE = '42501'; END IF;
    IF length(coalesce(v_motivo, '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga o motivo: o número já estava informado.'; END IF;
  END IF;
  UPDATE ct_itens SET descricao = i.descricao, por_valor = i.por_valor, unidade = i.unidade, quantidade = i.quantidade, preco = i.preco, usado_antes = i.usado_antes, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
  v_mudou := array_remove(ARRAY[CASE WHEN i.descricao <> a.descricao THEN 'o nome, antes ' || a.descricao END, CASE WHEN i.quantidade <> a.quantidade THEN 'o contratado para ' || _ct_qtd(i, i.quantidade) || ', antes ' || _ct_qtd(a, a.quantidade) END, CASE WHEN i.unidade <> a.unidade THEN 'a unidade' END,
    CASE WHEN i.preco IS DISTINCT FROM a.preco AND NOT i.por_valor THEN 'o preço' || coalesce(', antes R$ ' || _ct_num(a.preco, 2), '') END, CASE WHEN i.usado_antes IS DISTINCT FROM a.usado_antes THEN 'o já usado para ' || coalesce(_ct_qtd(i, i.usado_antes), 'não informado') || coalesce(', antes ' || _ct_qtd(a, a.usado_antes), '') END], NULL);
  IF cardinality(v_mudou) > 0 THEN PERFORM _ct_evento(c.id, 'mudou no item ' || i.descricao || ': ' || array_to_string(v_mudou, '; '), v_motivo); END IF;
  RETURN i.id;
END $$;
-- Vários de uma vez, já separados pela tela: [{ descricao, unidade, quantidade, preco, usado_antes, por_valor }]. Item com o mesmo nome é pulado.
CREATE OR REPLACE FUNCTION ct_itens_varios(p_contrato uuid, p jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; n int := 0;
BEGIN
  PERFORM _ct_exigir(p_contrato, _ct_eu(true));
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' OR jsonb_array_length(p) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'contratos: Envie de 1 a 300 itens por vez.'; END IF;
  FOR l IN SELECT x FROM jsonb_array_elements(p) x LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM ct_itens WHERE contrato_id = p_contrato AND ativo AND _servidor_chave(descricao) = _servidor_chave(l->>'descricao'));
    PERFORM ct_item_salvar(NULL, p_contrato, l); n := n + 1;
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION ct_item_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); i ct_itens; c ct_contratos;
BEGIN
  SELECT * INTO i FROM ct_itens WHERE id = p_id AND ativo; c := _ct_exigir(i.contrato_id, e);
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está tirando.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_entrega_itens x JOIN ct_entregas n ON n.id = x.entrega_id AND n.anulada_em IS NULL WHERE x.item_id = i.id) THEN RAISE EXCEPTION 'contratos: Este item já tem entrega e não sai da lista.'; END IF;
  UPDATE ct_itens SET ativo = false, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
  PERFORM _ct_evento(c.id, 'tirou o item ' || i.descricao, p_motivo);
END $$;
-- Quanto já tinha sido usado quando o contrato entrou no Sigabio. O fiscal sabe; depois de informado, só quem cuida dos contratos corrige, com motivo.
CREATE OR REPLACE FUNCTION ct_usado_antes(p_contrato uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); k text; i ct_itens; n numeric; r numeric;
BEGIN
  FOR k IN SELECT jsonb_object_keys(p) LOOP
    n := _ct_numero(p->>k, 'Já usado');
    CONTINUE WHEN n IS NULL;
    SELECT * INTO i FROM ct_itens WHERE id = k::uuid AND contrato_id = c.id AND ativo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Um dos itens não está mais no contrato. Atualize a página.'; END IF;
    IF i.usado_antes IS NOT NULL THEN RAISE EXCEPTION 'contratos: O já usado de % foi informado por outra pessoa. Atualize a página.', i.descricao; END IF;
    SELECT coalesce(sum(x.quantidade), 0) INTO r FROM ct_entrega_itens x JOIN ct_entregas z ON z.id = x.entrega_id AND z.anulada_em IS NULL WHERE x.item_id = i.id;
    IF n + r > i.quantidade THEN RAISE EXCEPTION 'contratos: Em %, o já usado passa do contratado, que é %.', i.descricao, _ct_qtd(i, i.quantidade); END IF;
    UPDATE ct_itens SET usado_antes = n, versao = versao + 1, atualizado_em = now() WHERE id = i.id;
    PERFORM _ct_evento(c.id, 'informou o já usado de ' || i.descricao || ': ' || _ct_qtd(i, n));
  END LOOP;
END $$;

-- ── Gravar: entregas ────────────────────────────────────────
-- p: { data, nota, local, observacao, itens: { id: quantidade } }. O saldo cai na hora. Mais do que resta é recusado: o acréscimo entra antes, no item.
CREATE OR REPLACE FUNCTION ct_entregar(p_id uuid, p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); v_data date := _ct_data(p->>'data', 'Quando chegou'); v_nota text := _pat_txt(p->>'nota'); k text; n numeric; i record; v_oque text[] := '{}';
BEGIN
  IF p_id IS NULL THEN RAISE EXCEPTION 'contratos: Atualize a página e tente de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_entregas WHERE id = p_id) THEN RETURN p_id; END IF;   -- envio repetido
  IF c.encerrado_em <= _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: Este contrato está encerrado.'; END IF;
  IF v_data IS NULL THEN RAISE EXCEPTION 'contratos: Diga quando chegou.'; END IF;
  IF v_data > _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: A data da entrega não pode ser no futuro.'; END IF;
  IF v_data < c.inicio THEN RAISE EXCEPTION 'contratos: O contrato começou em %. Confira a data.', _ct_br(c.inicio); END IF;
  IF length(v_nota) > 60 OR length(p->>'local') > 120 OR length(p->>'observacao') > 1000 THEN RAISE EXCEPTION 'contratos: Um dos textos está comprido demais.'; END IF;
  INSERT INTO ct_entregas (id, contrato_id, data, nota, local, observacao, por) VALUES (p_id, c.id, v_data, v_nota, _pat_txt(p->>'local'), nullif(btrim(p->>'observacao'), ''), e.eu);
  FOR k IN SELECT jsonb_object_keys(coalesce(p->'itens', '{}')) LOOP
    n := _ct_numero(p->'itens'->>k, 'Quanto chegou');
    CONTINUE WHEN coalesce(n, 0) = 0;
    SELECT z.*, t.saldo INTO i FROM ct_itens z JOIN _ct_itens(c) t ON t.id = z.id WHERE z.id = k::uuid;
    IF NOT FOUND THEN RAISE EXCEPTION 'contratos: Um dos itens não está mais no contrato. Atualize a página.'; END IF;
    IF n > i.saldo THEN RAISE EXCEPTION 'contratos: De %, resta só %. Se o contrato cresceu, peça a quem cuida dos contratos para corrigir o item antes.', i.descricao, CASE WHEN i.por_valor THEN 'R$ ' || _ct_num(i.saldo, 2) ELSE _ct_num(i.saldo) || ' ' || i.unidade END; END IF;
    INSERT INTO ct_entrega_itens (entrega_id, item_id, quantidade) VALUES (p_id, i.id, n);
    v_oque := v_oque || (CASE WHEN i.por_valor THEN 'R$ ' || _ct_num(n, 2) ELSE _ct_num(n) || ' ' || i.unidade END || ' de ' || i.descricao);
  END LOOP;
  IF cardinality(v_oque) = 0 THEN RAISE EXCEPTION 'contratos: Diga quanto chegou de pelo menos um item.'; END IF;
  PERFORM _ct_evento(c.id, 'registrou a entrega de ' || _ct_br(v_data) || coalesce(', nota ' || v_nota, '') || ': ' || left(array_to_string(v_oque, '; '), 600));
  RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION ct_entrega_anular(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); n ct_entregas; c ct_contratos;
BEGIN
  SELECT * INTO n FROM ct_entregas WHERE id = p_id; c := _ct_exigir(n.contrato_id, e, true);
  IF n.anulada_em IS NOT NULL THEN RAISE EXCEPTION 'contratos: Esta entrega já foi anulada.'; END IF;
  IF n.por IS DISTINCT FROM e.eu AND NOT e.gere THEN RAISE EXCEPTION 'contratos: Só quem registrou ou quem cuida dos contratos anula esta entrega.' USING ERRCODE = '42501'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está anulando.'; END IF;
  UPDATE ct_entregas SET anulada_em = now(), anulada_por = e.eu, anulada_motivo = btrim(p_motivo) WHERE id = n.id AND anulada_em IS NULL;
  PERFORM _ct_evento(c.id, 'anulou a entrega de ' || _ct_br(n.data) || coalesce(', nota ' || n.nota, ''), p_motivo);
END $$;

-- ── Gravar: gestor e fiscal ─────────────────────────────────
CREATE OR REPLACE FUNCTION _ct_papel_nome(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p WHEN 'gestor' THEN 'gestor(a)' WHEN 'gestor_sub' THEN 'gestor(a) substituto(a)' WHEN 'fiscal' THEN 'fiscal' ELSE 'fiscal substituto(a)' END
$$;
CREATE OR REPLACE FUNCTION ct_pessoa_incluir(p_contrato uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); c ct_contratos := _ct_exigir(p_contrato, e); v_conta uuid := nullif(p->>'usuario_id', '')::uuid; v_nome text := _pat_txt(p->>'nome'); v_papel text := coalesce(p->>'papel', ''); v_desde date := coalesce(_ct_data(p->>'desde', 'Desde'), _tarefa_hoje()); v_port text := _pat_txt(p->>'portaria'); v uuid;
BEGIN
  IF v_papel NOT IN ('gestor', 'gestor_sub', 'fiscal', 'fiscal_sub') THEN RAISE EXCEPTION 'contratos: Diga se é gestor ou fiscal.'; END IF;
  IF v_conta IS NOT NULL THEN v_nome := NULL; IF NOT _ct_conta(v_conta) THEN RAISE EXCEPTION 'contratos: Essa pessoa não abre os contratos no Sigabio.'; END IF;
  ELSIF length(coalesce(v_nome, '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'contratos: Escolha a pessoa ou escreva o nome dela.'; END IF;
  IF length(v_port) > 120 THEN RAISE EXCEPTION 'contratos: A portaria vai até 120 letras.'; END IF;
  IF v_desde > _tarefa_hoje() THEN RAISE EXCEPTION 'contratos: A data não pode ser no futuro.'; END IF;
  IF EXISTS (SELECT 1 FROM ct_pessoas WHERE contrato_id = c.id AND papel = v_papel AND ate IS NULL AND (usuario_id = v_conta OR (v_conta IS NULL AND _servidor_chave(nome) = _servidor_chave(v_nome)))) THEN RAISE EXCEPTION 'contratos: Essa pessoa já está nesse papel.'; END IF;
  INSERT INTO ct_pessoas (contrato_id, papel, usuario_id, nome, portaria, desde, por) VALUES (c.id, v_papel, v_conta, v_nome, v_port, v_desde, e.eu) RETURNING id INTO v;
  PERFORM _ct_evento(c.id, 'indicou ' || coalesce((SELECT nome_completo FROM usuarios WHERE id = v_conta), v_nome) || ' como ' || _ct_papel_nome(v_papel) || coalesce(', ' || v_port, ''));
  PERFORM _ct_avisar(ARRAY[v_conta], 'ct_pessoa', 'Você é ' || _ct_papel_nome(v_papel) || ' do ' || _ct_nome(c), CASE WHEN v_papel LIKE 'fiscal%' AND c.tipo <> 'mensal' THEN 'Registre aqui cada entrega que chegar. ' ELSE '' END || 'O que vence e o que acaba passa a chegar para você no sino.', c.id);
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION ct_pessoa_sair(p_id uuid, p_ate text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true); x ct_pessoas; c ct_contratos; v date := coalesce(_ct_data(p_ate, 'Até'), _tarefa_hoje());
BEGIN
  SELECT * INTO x FROM ct_pessoas WHERE id = p_id; c := _ct_exigir(x.contrato_id, e);
  IF x.ate IS NOT NULL THEN RAISE EXCEPTION 'contratos: Essa pessoa já saiu.'; END IF;
  IF v > _tarefa_hoje() OR v < x.desde THEN RAISE EXCEPTION 'contratos: Confira a data: vai de % até hoje.', _ct_br(x.desde); END IF;
  UPDATE ct_pessoas SET ate = v WHERE id = x.id;
  PERFORM _ct_evento(c.id, coalesce((SELECT nome_completo FROM usuarios WHERE id = x.usuario_id), x.nome) || ' deixou de ser ' || _ct_papel_nome(x.papel) || ' em ' || _ct_br(v));
END $$;
CREATE OR REPLACE FUNCTION ct_cuidador(p_usuario uuid, p_cuida boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(true);
BEGIN
  IF NOT e.super THEN RAISE EXCEPTION 'contratos: Só o Super Admin escolhe quem cuida dos contratos.' USING ERRCODE = '42501'; END IF;
  LOCK TABLE ct_cuidadores IN SHARE ROW EXCLUSIVE MODE;
  IF NOT p_cuida THEN UPDATE ct_cuidadores SET tirado_em = now(), tirado_por = e.eu WHERE usuario_id = p_usuario AND tirado_em IS NULL; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM ct_cuidadores WHERE usuario_id = p_usuario AND tirado_em IS NULL) THEN RETURN; END IF;
  IF NOT _ct_conta(p_usuario) THEN RAISE EXCEPTION 'contratos: A pessoa precisa ter conta ativa no Sigabio.'; END IF;
  IF (SELECT count(*) FROM ct_cuidadores WHERE tirado_em IS NULL) >= 2 THEN RAISE EXCEPTION 'contratos: Já são duas pessoas. Tire uma antes.'; END IF;
  INSERT INTO ct_cuidadores (usuario_id, por) VALUES (p_usuario, e.eu);
  PERFORM _ct_avisar(ARRAY[p_usuario], 'ct_cuida', 'Você agora cuida dos contratos', 'Pode cadastrar, corrigir, indicar gestor e fiscal e encerrar. Os avisos do que vence chegam aqui no sino.', NULL);
END $$;

-- ── Arquivos: bucket privado, na pasta do contrato. Ninguém troca nem apaga ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('contratos', 'contratos', false, 26214400, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/csv', 'application/zip', 'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']) ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION ct_arquivo_guardar(p_contrato uuid, p_caminho text, p_nome text, p_tipo text, p_entrega uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); c ct_contratos := _ct_exigir(p_contrato, e, true); v uuid; v_nome text := coalesce(nullif(left(btrim(coalesce(p_nome, '')), 200), ''), 'arquivo');
BEGIN
  IF coalesce(p_tipo, '') NOT IN ('contrato', 'aditivo', 'portaria', 'ordem', 'empenho', 'nota', 'foto', 'outro') THEN RAISE EXCEPTION 'contratos: Diga que documento é.'; END IF;
  IF p_caminho IS NULL OR split_part(p_caminho, '/', 1) <> c.id::text OR split_part(p_caminho, '/', 2) !~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$' OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'contratos' AND name = p_caminho) THEN RAISE EXCEPTION 'contratos: O arquivo não chegou. Envie de novo.'; END IF;
  IF p_entrega IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ct_entregas WHERE id = p_entrega AND contrato_id = c.id) THEN RAISE EXCEPTION 'contratos: Entrega não encontrada.'; END IF;
  INSERT INTO ct_arquivos (contrato_id, entrega_id, tipo, nome, caminho, enviado_por) VALUES (c.id, p_entrega, p_tipo, v_nome, p_caminho, e.eu) RETURNING id INTO v;
  PERFORM _ct_evento(c.id, 'guardou o documento "' || v_nome || '"');
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION ct_arquivo_tirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo := _ct_eu(); a ct_arquivos; c ct_contratos;
BEGIN
  SELECT * INTO a FROM ct_arquivos WHERE id = p_id AND ativo; c := _ct_exigir(a.contrato_id, e, true);
  IF a.enviado_por IS DISTINCT FROM e.eu AND NOT e.gere THEN RAISE EXCEPTION 'contratos: Só quem guardou ou quem cuida dos contratos tira este documento.' USING ERRCODE = '42501'; END IF;
  IF length(coalesce(btrim(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'contratos: Diga por que está tirando.'; END IF;
  UPDATE ct_arquivos SET ativo = false WHERE id = a.id;
  PERFORM _ct_evento(c.id, 'tirou o documento "' || a.nome || '"', p_motivo);
END $$;
CREATE OR REPLACE FUNCTION ct_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e ct_escopo; c ct_contratos; v text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  BEGIN e := _ct_eu(); EXCEPTION WHEN insufficient_privilege THEN RETURN false; END;
  SELECT * INTO c FROM ct_contratos WHERE id::text = split_part(p_caminho, '/', 1) AND ativo;
  IF NOT FOUND THEN RETURN false; END IF;
  v := _ct_papel(c, e);
  IF p_acao = 'enviar' THEN RETURN v IN ('gere', 'cuida') AND split_part(p_caminho, '/', 2) ~ '^[0-9a-f-]{36}\.[a-z0-9]{1,5}$' AND split_part(p_caminho, '/', 3) = ''; END IF;
  RETURN v <> 'resumo' AND (EXISTS (SELECT 1 FROM ct_arquivos a WHERE a.caminho = p_caminho AND a.ativo) OR (v IN ('gere', 'cuida') AND NOT EXISTS (SELECT 1 FROM ct_arquivos a WHERE a.caminho = p_caminho)));
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'contratos_ler') THEN
    CREATE POLICY contratos_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'contratos' AND ct_arquivo_pode(name, 'ler'));
    CREATE POLICY contratos_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'contratos' AND ct_arquivo_pode(name, 'enviar'));
  END IF;
END $$;

-- ── Planilha: todos ou nenhum. O que já existe só recebe o que está vazio ──
-- [{ numero, empresa, cnpj, objeto, tipo, sei, origem, fonte, quem_paga, valor, valor_mensal, inicio, fim, entrega_ate, setor_id, terceirizado, gestor, gestor_id, fiscal, fiscal_id, itens: [...] }]
CREATE OR REPLACE FUNCTION ct_importar(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; q jsonb; c ct_contratos; v_id uuid; v_novos int := 0; v_itens int := 0; v_papel text; v_nome text;
BEGIN
  PERFORM _ct_eu(true);
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' OR jsonb_array_length(p) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'contratos: Envie de 1 a 300 contratos por vez.'; END IF;
  FOR l IN SELECT x FROM jsonb_array_elements(p) x LOOP
    v_nome := concat_ws(', ', l->>'numero', l->>'empresa');
    BEGIN
      SELECT z.id INTO v_id FROM ct_contratos z WHERE z.ativo AND _servidor_chave(z.empresa) = _servidor_chave(l->>'empresa') AND _terc_numero(z.numero) = _terc_numero(l->>'numero');
      IF v_id IS NULL THEN v_novos := v_novos + 1; v_id := ct_salvar(NULL, l - 'motivo');
      ELSE
        SELECT * INTO c FROM ct_contratos WHERE id = v_id;
        -- o que já está preenchido fica como está
        q := (SELECT coalesce(jsonb_object_agg(k, v), '{}') FROM jsonb_each(l) z(k, v) WHERE k IN ('cnpj', 'objeto', 'sei', 'origem', 'fonte', 'quem_paga', 'valor', 'valor_mensal', 'inicio', 'fim', 'entrega_ate', 'setor_id', 'observacao') AND coalesce(nullif(to_jsonb(c)->>k, ''), '[]') = '[]' AND v <> 'null');
        IF q <> '{}' THEN PERFORM ct_salvar(v_id, q); END IF;
      END IF;
      FOREACH v_papel IN ARRAY ARRAY['gestor', 'fiscal'] LOOP
        CONTINUE WHEN coalesce(l->>(v_papel || '_id'), l->>v_papel, '') = '' OR EXISTS (SELECT 1 FROM ct_pessoas WHERE contrato_id = v_id AND papel = v_papel AND ate IS NULL);
        PERFORM ct_pessoa_incluir(v_id, jsonb_build_object('papel', v_papel, 'usuario_id', l->>(v_papel || '_id'), 'nome', l->>v_papel));
      END LOOP;
      IF jsonb_typeof(l->'itens') = 'array' AND jsonb_array_length(l->'itens') > 0 THEN v_itens := v_itens + ct_itens_varios(v_id, l->'itens'); END IF;
    EXCEPTION WHEN raise_exception THEN RAISE EXCEPTION 'contratos: %: %', v_nome, regexp_replace(SQLERRM, '^contratos: ', ''); END;
  END LOOP;
  RETURN jsonb_build_object('contratos', jsonb_array_length(p), 'novos', v_novos, 'itens', v_itens);
END $$;

-- ── Terceirização: o mesmo contrato nos dois lugares ────────
-- pg_trigger_depth evita a volta: quem começou a mudança escreve no outro, e o outro não responde.
CREATE OR REPLACE FUNCTION _ct_para_pessoal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  IF NEW.terceirizado AND NEW.ativo THEN
    INSERT INTO terc_contratos AS t (id, empresa, cnpj, numero, objeto, processo, fonte, valor_global, valor_mensal, inicio, fim, encerrado_em, observacao, criado_por, atualizado_por)
      VALUES (NEW.id, NEW.empresa, NEW.cnpj, NEW.numero, NEW.objeto, NEW.sei, NEW.fonte, NEW.valor, NEW.valor_mensal, NEW.inicio, NEW.fim, NEW.encerrado_em, NEW.observacao, auth.uid(), auth.uid())
      ON CONFLICT (id) DO UPDATE SET empresa = excluded.empresa, cnpj = excluded.cnpj, numero = excluded.numero, objeto = excluded.objeto, processo = excluded.processo, fonte = excluded.fonte, valor_global = excluded.valor_global, valor_mensal = excluded.valor_mensal,
        inicio = excluded.inicio, fim = excluded.fim, encerrado_em = excluded.encerrado_em, observacao = excluded.observacao, atualizado_em = clock_timestamp(), atualizado_por = excluded.atualizado_por
      WHERE (t.empresa, t.cnpj, t.numero, t.objeto, t.processo, t.fonte, t.valor_global, t.valor_mensal, t.inicio, t.fim, t.encerrado_em, t.observacao)
        IS DISTINCT FROM (excluded.empresa, excluded.cnpj, excluded.numero, excluded.objeto, excluded.processo, excluded.fonte, excluded.valor_global, excluded.valor_mensal, excluded.inicio, excluded.fim, excluded.encerrado_em, excluded.observacao);
  ELSIF TG_OP = 'UPDATE' AND OLD.terceirizado THEN DELETE FROM terc_contratos WHERE id = NEW.id;   -- só chega aqui sem nenhum posto (ct_salvar e ct_anular conferem)
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_ct_para_pessoal AFTER INSERT OR UPDATE ON ct_contratos FOR EACH ROW EXECUTE FUNCTION _ct_para_pessoal();
-- Cadastrado no Quadro de pessoal um contrato que já está aqui: é ele. O que veio vazio fica com o que já se sabia.
CREATE OR REPLACE FUNCTION _terc_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  SELECT * INTO c FROM ct_contratos z WHERE z.ativo AND _servidor_chave(z.empresa) = _servidor_chave(NEW.empresa) AND _terc_numero(z.numero) = _terc_numero(NEW.numero);
  IF NOT FOUND THEN RETURN NEW; END IF;
  NEW.id := c.id; NEW.cnpj := coalesce(NEW.cnpj, c.cnpj); NEW.objeto := coalesce(NEW.objeto, c.objeto); NEW.processo := coalesce(NEW.processo, c.sei); NEW.fonte := coalesce(NEW.fonte, c.fonte); NEW.valor_global := coalesce(NEW.valor_global, c.valor);
  NEW.valor_mensal := coalesce(NEW.valor_mensal, c.valor_mensal); NEW.inicio := coalesce(NEW.inicio, c.inicio); NEW.fim := coalesce(NEW.fim, c.fim); NEW.encerrado_em := coalesce(NEW.encerrado_em, c.encerrado_em); NEW.observacao := coalesce(NEW.observacao, c.observacao);
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_terc_antes BEFORE INSERT ON terc_contratos FOR EACH ROW EXECUTE FUNCTION _terc_antes();
CREATE OR REPLACE FUNCTION _terc_para_contratos() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos; a ct_contratos; v text[];
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM ct_contratos z WHERE z.ativo AND z.id <> NEW.id AND _servidor_chave(z.empresa) = _servidor_chave(NEW.empresa) AND _terc_numero(z.numero) = _terc_numero(NEW.numero)) THEN RAISE EXCEPTION 'pessoal: O contrato % da % já está em Contratos.', NEW.numero, NEW.empresa; END IF;
  SELECT * INTO a FROM ct_contratos WHERE id = NEW.id FOR UPDATE;
  INSERT INTO ct_contratos AS z (id, numero, empresa, cnpj, objeto, tipo, sei, fonte, valor, valor_mensal, inicio, fim, encerrado_em, observacao, terceirizado, criado_por)
    VALUES (NEW.id, NEW.numero, NEW.empresa, NEW.cnpj, NEW.objeto, 'mensal', NEW.processo, NEW.fonte, NEW.valor_global, NEW.valor_mensal, NEW.inicio, NEW.fim, NEW.encerrado_em, NEW.observacao, true, auth.uid())
    ON CONFLICT (id) DO UPDATE SET numero = excluded.numero, empresa = excluded.empresa, cnpj = excluded.cnpj, objeto = excluded.objeto, sei = excluded.sei, fonte = excluded.fonte, valor = excluded.valor, valor_mensal = excluded.valor_mensal, inicio = excluded.inicio, fim = excluded.fim,
      encerrado_em = excluded.encerrado_em, observacao = excluded.observacao, terceirizado = true, versao = z.versao + 1, atualizado_em = now() RETURNING * INTO c;
  IF a.id IS NULL THEN PERFORM _ct_evento(c.id, 'cadastrou o contrato pelo Quadro de pessoal'); RETURN NULL; END IF;
  v := _ct_diferenca(a, c);
  IF cardinality(v) > 0 THEN PERFORM _ct_evento(c.id, 'mudou pelo Quadro de pessoal: ' || array_to_string(v, '; ')); END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_terc_para_contratos AFTER INSERT OR UPDATE ON terc_contratos FOR EACH ROW EXECUTE FUNCTION _terc_para_contratos();
-- Os de terceirização que já existirem entram na lista
INSERT INTO ct_contratos (id, numero, empresa, cnpj, objeto, tipo, sei, fonte, valor, valor_mensal, inicio, fim, encerrado_em, observacao, terceirizado, criado_por, criado_em)
SELECT t.id, t.numero, t.empresa, t.cnpj, t.objeto, 'mensal', t.processo, t.fonte, t.valor_global, t.valor_mensal, t.inicio, t.fim, t.encerrado_em, t.observacao, true, t.criado_por, t.criado_em FROM terc_contratos t WHERE NOT EXISTS (SELECT 1 FROM ct_contratos c WHERE c.id = t.id);

-- ── Rotina diária: avisos no sino ───────────────────────────
-- Vigência: 120, 60 e 30 dias antes (decisão do dono); vencido e não encerrado, no dia seguinte e a cada 7 dias, até quatro vezes. Vai para gestor, fiscal, substitutos e quem cuida dos contratos.
-- Saldo que acaba antes do contrato: a 60 e a 30 dias de acabar, e quando zera. Entrega única: 30, 7 e 1 dia antes do prazo; atrasada, como o vencido. Vai para o gestor e o fiscal.
-- Sem ninguém com conta: quem cuida dos contratos; sem ninguém cuidando, o Super Admin.
CREATE OR REPLACE FUNCTION _ct_gente(p_contrato uuid, p_todos boolean) RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid[] := ARRAY(SELECT usuario_id FROM ct_pessoas WHERE contrato_id = p_contrato AND ate IS NULL AND _ct_conta(usuario_id));
BEGIN
  IF p_todos OR cardinality(v) = 0 THEN v := v || ARRAY(SELECT usuario_id FROM ct_cuidadores WHERE tirado_em IS NULL AND _ct_conta(usuario_id)); END IF;
  IF p_todos AND EXISTS (SELECT 1 FROM ct_contratos WHERE id = p_contrato AND terceirizado) THEN v := v || ARRAY(SELECT usuario_id FROM pessoal_cadastradores WHERE tirado_em IS NULL AND _pes_e_cadastrador(usuario_id)); END IF;
  IF cardinality(v) = 0 THEN v := ARRAY(SELECT id FROM usuarios WHERE ativo AND nivel_efetivo(id, 'contratos') = 'editar'); END IF;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION _ct_marca(p_dias integer, p_antes integer[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_dias < 0 THEN CASE WHEN (-p_dias - 1) / 7 < 4 THEN 'v' || (-p_dias - 1) / 7 END ELSE (SELECT 'd' || min(x) FROM unnest(p_antes) x WHERE p_dias <= x) END
$$;
CREATE OR REPLACE FUNCTION _ct_novo(p_chave text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN INSERT INTO ct_avisos (chave) VALUES (p_chave) ON CONFLICT DO NOTHING; RETURN FOUND; END $$;
CREATE OR REPLACE FUNCTION _ct_faltam(p_dias integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_dias = 0 THEN 'É hoje' WHEN p_dias = 1 THEN 'É amanhã' ELSE 'Faltam ' || p_dias || ' dias' END
$$;
CREATE OR REPLACE FUNCTION ct_rotina() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ct_contratos; i record; d int; m text; n int := 0; g int; h date := _tarefa_hoje();
BEGIN
  FOR c IN SELECT * FROM ct_contratos WHERE ativo AND encerrado_em IS NULL LOOP
    d := c.fim - h; m := _ct_marca(d, ARRAY[30, 60, 120]);
    IF m IS NOT NULL AND _ct_novo(concat_ws('|', c.id, 'fim', c.fim, m)) THEN
      SELECT count(*) INTO g FROM servidor_vinculos k JOIN terc_postos q ON q.id = k.posto_id WHERE c.terceirizado AND q.contrato_id = c.id AND k.ate IS NULL;
      PERFORM _ct_avisar(_ct_gente(c.id, true), 'ct_fim', CASE WHEN d < 0 THEN 'Contrato vencido: ' WHEN d <= 1 THEN _ct_faltam(d) || ': termina o ' ELSE _ct_faltam(d) || ' para vencer: ' END || _ct_nome(c),
        CASE WHEN d < 0 THEN 'Terminou em ' || _ct_br(c.fim) || '. Se foi prorrogado, atualize a vigência. Se acabou, encerre.' ELSE 'Vai até ' || _ct_br(c.fim) || '. Para continuar, o termo precisa ser assinado antes de vencer.' END
          || CASE WHEN g = 1 THEN ' Uma pessoa terceirizada trabalha por ele.' WHEN g > 1 THEN ' ' || g || ' pessoas terceirizadas trabalham por ele.' ELSE '' END, c.id);
      n := n + 1;
    END IF;
    IF c.tipo = 'consumo' THEN
      FOR i IN SELECT * FROM _ct_itens(c) LOOP
        m := CASE WHEN i.saldo <= 0 THEN 'zero' WHEN i.acaba_em < c.fim - 30 THEN _ct_marca(i.acaba_em - h, ARRAY[30, 60]) END;
        CONTINUE WHEN m IS NULL OR (m = 'zero' AND c.fim < h) OR NOT _ct_novo(concat_ws('|', i.id, i.quantidade, m));
        PERFORM _ct_avisar(_ct_gente(c.id, false), 'ct_saldo', CASE WHEN m = 'zero' THEN 'Acabou o saldo de ' ELSE 'O saldo acaba antes do contrato: ' END || i.descricao,
          'No ' || _ct_nome(c) || CASE WHEN m = 'zero' THEN ', não resta nada a receber.' ELSE ', neste ritmo ele acaba por volta de ' || _ct_br(i.acaba_em) || ', e o contrato vai até ' || _ct_br(c.fim) || '.' END, c.id);
        n := n + 1;
      END LOOP;
    ELSIF c.tipo = 'unica' AND c.entrega_ate IS NOT NULL AND EXISTS (SELECT 1 FROM _ct_itens(c) z WHERE z.saldo > 0) THEN
      d := c.entrega_ate - h; m := _ct_marca(d, ARRAY[1, 7, 30]);
      IF m IS NOT NULL AND _ct_novo(concat_ws('|', c.id, 'entrega', c.entrega_ate, m)) THEN
        PERFORM _ct_avisar(_ct_gente(c.id, false), 'ct_entrega', CASE WHEN d < 0 THEN 'Entrega atrasada: ' ELSE _ct_faltam(d) || ' para a entrega: ' END || _ct_nome(c),
          CASE WHEN d < 0 THEN 'O prazo era ' || _ct_br(c.entrega_ate) || '. Se já chegou, registre. Se não, cobre a empresa.' ELSE 'O prazo é ' || _ct_br(c.entrega_ate) || '.' END, c.id);
        n := n + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN n;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('contratos-diario', '41 10 * * *', 'SELECT public.ct_rotina()'); END IF;
END $$;
-- O aviso do contrato de terceirização saía pelo Quadro de pessoal (483) e passa a sair por aqui, para as mesmas pessoas e mais gestor e fiscal: um aviso, não dois. Lá fica o prazo do vínculo.
CREATE OR REPLACE FUNCTION _pes_renova(h date) RETURNS TABLE (item text, quem text, chave text, ate date, o_que text, fazer text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'prazo-vinculo', 'pessoal', concat_ws(':', v.tipo, v.previsto_ate, CASE WHEN v.previsto_ate > h + 30 THEN 60 ELSE 30 END), v.previsto_ate,
      'prazo de ' || count(*) || CASE count(*) WHEN 1 THEN ' pessoa' ELSE ' pessoas' END || ' (' || lower(t.nome) || ')', 'Quem continua: corrija o prazo na ficha. Quem não continua: registre a saída.'
    FROM servidor_vinculos v JOIN servidores s ON s.id = v.servidor_id AND s.ativo JOIN servidor_vinculo_tipos t ON t.codigo = v.tipo
   WHERE v.ate IS NULL AND v.previsto_ate BETWEEN h - 30 AND h + 60 GROUP BY v.tipo, v.previsto_ate, t.nome
$$;
REVOKE ALL ON FUNCTION _pes_renova(date) FROM PUBLIC, anon, authenticated;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_ct\_%' OR proname LIKE 'ct\_%' OR proname IN ('_terc_antes', '_terc_para_contratos')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'ct\_%' AND proname <> 'ct_rotina' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── Ligações: o sino leva ao contrato; o projeto diz quantos contratos paga ──
DO $$ DECLARE d text := pg_get_functiondef('public.sino_resumo(integer)'::regprocedure); BEGIN
  IF d LIKE '%contrato_id%' THEN RETURN; END IF;
  IF d NOT LIKE '%''projeto_codigo'', m.meta->>''projeto_codigo'')%' THEN RAISE EXCEPTION '484: sino_resumo não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, '''projeto_codigo'', m.meta->>''projeto_codigo'')', '''projeto_codigo'', m.meta->>''projeto_codigo'', ''contrato_id'', m.meta->>''contrato_id'')');
END $$;
DO $$ DECLARE d text := pg_get_functiondef('public.prj_detalhe(text)'::regprocedure); a text := '''reunioes'', (SELECT count(*) FROM tarefas t'; BEGIN
  IF d LIKE '%ct_contratos%' THEN RETURN; END IF;
  IF position(a in d) = 0 THEN RAISE EXCEPTION '484: prj_detalhe não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, a, '''contratos'', (SELECT count(*) FROM ct_contratos k WHERE k.ativo AND j.codigo = ANY (k.quem_paga)), ' || a);
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-036', 'Contratos da Secretaria', 'nucleo', ARRAY['ct_contratos', 'ct_itens', 'ct_entregas', 'ct_entrega_itens', 'ct_pessoas', 'ct_arquivos', 'ct_eventos', 'ct_cuidadores'],
  'Acompanhar vigência, saldo, entregas e responsáveis de cada contrato.', 'obrigacao_legal',
  'Art. 7º, II, com o art. 23: fiscalização de contratos administrativos (Lei nº 14.133/2021, art. 117).',
  ARRAY['servidores designados gestores e fiscais', 'pessoas físicas contratadas', 'pessoas citadas em documentos dos contratos'],
  ARRAY['nome e portaria de gestor e fiscal', 'nome de contratado pessoa física (sem CPF)', 'histórico de quem fez o quê e quando', 'dados que constem dos documentos guardados'],
  'coleta_direta', 'Escrito por quem cuida dos contratos, pelo gestor e pelo fiscal, ou trazido de planilha.', false, false, false,
  'Uso interno. Toda a equipe vê o objeto, a vigência, o saldo e o nome de gestor e fiscal; valores e documentos, só quem cuida, o setor e a chefia. Operadores: Supabase e Vercel.', true,
  'Enquanto durar o dever de prestar contas do contrato.',
  'Migration 484. Nenhuma leitura direta das tabelas; arquivos em bucket privado. CPF de contratado não se registra.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-036');
