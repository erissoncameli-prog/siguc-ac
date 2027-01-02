-- 482 — Quadro de pessoal: todos que trabalham na Secretaria, com o vínculo, a chefia, a gratificação e o contrato (decisões do dono, 02/01/2027).
--
-- UMA LISTA SÓ. `servidores` (468) passa a ter todos. Quem tem conta: nome, função, setor e foto são lidos da conta, e a lotação continua em usuario_lotacoes, porque dá
--   acesso. A conta que ainda não tem linha aqui aparece do mesmo jeito; a linha nasce na primeira gravação, com o MESMO id da conta. Brigadista e monitor ficam nos módulos deles.
-- O QUE O ORGANOGRAMA MOSTRA NÃO MUDA: nome, função, setor e foto. Vínculo, chefia com portaria, gratificação, contrato, salário, custo e CPF só saem pelas funções daqui.
-- QUEM VÊ (_pes_escopo, única conta disso), pelo CARGO registrado, titular ou substituto de hoje, nunca pelo perfil: Super Admin, secretário e adjunto veem todos; diretor vê a
--   própria diretoria; o diretor acima do setor dono do módulo (a DIGEP fica na DAF) vê todos. Cada um vê a própria ficha em Meus dados.
-- QUEM CADASTRA: o Super Admin e até duas pessoas do setor dono (DIGEP), escolhidas por ele, que passam a ver tudo. Saiu do setor, perde o acesso sozinha.
-- VÍNCULO com data, um por vez; mudar fecha o anterior, que fica guardado. O que cada tipo pede está em servidor_vinculo_tipos.campos: tipo novo é linha na tabela.
-- CHEFIA sem portaria salva e fica cobrada no alto da lista. Quem chefia continua sendo registrado na Estrutura Organizacional; aqui entra a portaria.
-- TERCEIRIZADO: salário e custo são do POSTO do contrato, com data. Reajuste é linha nova; correção de erro pede motivo e a linha errada fica.
-- CARGOS E FAIXAS DA LEI (servidor_simbolos): os símbolos de cargo em comissão e as faixas do auxílio dos efetivos, com o valor e a data em que passa a valer. Lei nova é linha nova.
--   Efetivo ou cedido nomeado para cargo em comissão continua com o vínculo dele: o cargo entra em servidor_funcoes (especie 'comissao').
-- CPF: tabela própria, fora da trilha de auditoria. Nenhuma função devolve o número inteiro.
-- Nenhuma tabela tem policy nem GRANT. Erro no formato "pessoal: texto" ou "servidores: texto".

-- ── Pessoas: o que muda em `servidores` ─────────────────────
ALTER TABLE servidores ALTER COLUMN unidade_id DROP NOT NULL;
ALTER TABLE servidores ADD COLUMN IF NOT EXISTS saiu_em date, ADD COLUMN IF NOT EXISTS saiu_motivo text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'servidores_setor_ou_conta') THEN
    ALTER TABLE servidores ADD CONSTRAINT servidores_setor_ou_conta CHECK (unidade_id IS NOT NULL OR usuario_id IS NOT NULL);
  END IF;
END $$;
COMMENT ON TABLE servidores IS 'Quem trabalha na Secretaria, com ou sem conta (migrations 468 e 482). Não dá acesso a nada. Com usuario_id, nome, função, setor e foto são lidos da conta.';

CREATE TABLE IF NOT EXISTS servidor_cpf (
  servidor_id uuid PRIMARY KEY REFERENCES servidores(id),
  cpf         text NOT NULL UNIQUE CHECK (cpf ~ '^\d{11}$'),
  gravado_em  timestamptz NOT NULL DEFAULT now(),
  gravado_por uuid REFERENCES usuarios(id)
);
COMMENT ON TABLE servidor_cpf IS 'Sem gatilho de trilha de propósito: a trilha guardaria o número. Nenhuma função devolve o CPF inteiro.';

-- ── Contratos de terceirização ──────────────────────────────
CREATE TABLE IF NOT EXISTS terc_contratos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa        text NOT NULL CHECK (length(empresa) BETWEEN 2 AND 160),
  cnpj           text CHECK (cnpj ~ '^\d{14}$'),
  numero         text NOT NULL CHECK (length(numero) BETWEEN 1 AND 40),
  objeto         text CHECK (length(objeto) <= 400),
  processo       text CHECK (length(processo) <= 60),
  fonte          text CHECK (length(fonte) <= 80),
  valor_global   numeric(14,2) CHECK (valor_global >= 0),   -- o que está escrito no contrato; a soma dos postos é conta da tela
  valor_mensal   numeric(14,2) CHECK (valor_mensal >= 0),
  inicio         date,
  fim            date,
  encerrado_em   date,
  observacao     text CHECK (length(observacao) <= 400),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     uuid REFERENCES usuarios(id),
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id),
  CONSTRAINT terc_contratos_datas CHECK (fim IS NULL OR inicio IS NULL OR fim >= inicio)
);
-- "015/2024", "15/2024" e "Nº 15/2024 - aditivo" são o mesmo contrato
CREATE OR REPLACE FUNCTION _terc_numero(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce((SELECT (m[1]::numeric)::text || '/' || m[2] FROM regexp_match(p, '(\d{1,9})\s*/\s*(\d{4})(?!\d)') m), _servidor_chave(p))
$$;
CREATE UNIQUE INDEX IF NOT EXISTS terc_contratos_unico ON terc_contratos (_servidor_chave(empresa), _terc_numero(numero));
CREATE TABLE IF NOT EXISTS terc_postos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id    uuid NOT NULL REFERENCES terc_contratos(id),
  nome           text NOT NULL CHECK (length(nome) BETWEEN 2 AND 120),
  jornada        text CHECK (length(jornada) <= 60),
  quantidade     integer NOT NULL DEFAULT 1 CHECK (quantidade BETWEEN 1 AND 500),
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     uuid REFERENCES usuarios(id),
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS terc_postos_unico ON terc_postos (contrato_id, _servidor_chave(nome), _servidor_chave(coalesce(jornada, ''))) WHERE ativo;
CREATE TABLE IF NOT EXISTS terc_posto_valores (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  posto_id    uuid NOT NULL REFERENCES terc_postos(id),
  salario     numeric(12,2) CHECK (salario BETWEEN 0 AND 1000000),
  custo       numeric(12,2) CHECK (custo BETWEEN 0 AND 1000000),
  desde       date NOT NULL,
  motivo      text CHECK (length(motivo) <= 300),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  criado_por  uuid REFERENCES usuarios(id),
  anulado_em  timestamptz,   -- valor errado: fica guardado, e o certo entra com a mesma data
  anulado_por uuid REFERENCES usuarios(id),
  CONSTRAINT terc_posto_valores_algum CHECK (salario IS NOT NULL OR custo IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS terc_posto_valores_data ON terc_posto_valores (posto_id, desde) WHERE anulado_em IS NULL;

-- ── Cargos em comissão e faixas de auxílio da lei ──────────
-- Cargos e auxílio: anexos do Projeto de Lei Complementar nº 33/2026, aprovado pela Assembleia em 17/12/2026, com efeito em 06/01/2027. Até 31/12/2026 a lei não tinha saído no
-- Diário Oficial: nascem com conferido = false, e quem cuida do pessoal confere na tela. NES não tem valor em reais na lei: é parte da remuneração da governadora (LC 419/2022, art. 52, § 8º).
-- Funções de confiança (FCPE): valores do Anexo IV da LC 419/2022. O projeto mantém a função no art. 52, II e § 6º, mas troca o Anexo IV por outra tabela: confirmar se continuam.
CREATE TABLE IF NOT EXISTS servidor_simbolos (
  codigo         text NOT NULL CHECK (codigo ~ '^[A-Z]{2,8}(-\d{1,2})?$'),
  desde          date NOT NULL,
  especie        text NOT NULL CHECK (especie IN ('comissao', 'efetivo')),
  grupo          text NOT NULL CHECK (length(grupo) BETWEEN 2 AND 120),
  valor          numeric(12,2) CHECK (valor BETWEEN 0 AND 1000000),
  uso            text CHECK (length(uso) <= 80),      -- para que unidade a lei reserva o símbolo
  nota           text CHECK (length(nota) <= 160),
  quem_concede   text CHECK (length(quem_concede) <= 80),
  fonte          text CHECK (length(fonte) <= 160),
  conferido      boolean NOT NULL DEFAULT false,
  ordem          integer NOT NULL DEFAULT 0,
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id),
  PRIMARY KEY (codigo, desde)
);
INSERT INTO servidor_simbolos (codigo, desde, especie, grupo, valor, uso, nota, fonte, ordem)
SELECT c, '2027-01-06', 'comissao', g, v, u, t, 'Projeto de Lei Complementar nº 33/2026', n FROM (VALUES
  ('NES-1', 'Natureza Especial', NULL::numeric, 'Secretário', '90% da remuneração da governadora', 11), ('NES-2', 'Natureza Especial', NULL, 'Secretário adjunto', '80% da remuneração da governadora', 12), ('CDAE-1', 'Chefia, Direção e Assessoramento Especial', 13318.34, 'Coordenadoria', NULL, 21),
  ('CDAE-2', 'Chefia, Direção e Assessoramento Especial', 19251.20, 'Assessoria especial', NULL, 22), ('CDAE-3', 'Chefia, Direção e Assessoramento Especial', 20586.35, 'Diretoria', NULL, 23), ('CDAS-1', 'Chefia, Direção e Assessoramento Superior', 6232.98, NULL, NULL, 31),
  ('CDAS-2', 'Chefia, Direção e Assessoramento Superior', 7167.93, NULL, NULL, 32), ('CDAS-3', 'Chefia, Direção e Assessoramento Superior', 9479.58, NULL, NULL, 33), ('CDAI-1', 'Chefia, Direção e Assessoramento Intermediário', 1902.62, NULL, NULL, 41),
  ('CDAI-2', 'Chefia, Direção e Assessoramento Intermediário', 2663.66, NULL, NULL, 42), ('CDAI-3', 'Chefia, Direção e Assessoramento Intermediário', 3462.76, NULL, NULL, 43), ('CDAI-4', 'Chefia, Direção e Assessoramento Intermediário', 4328.46, NULL, NULL, 44),
  ('CDAI-5', 'Chefia, Direção e Assessoramento Intermediário', 5194.15, NULL, NULL, 45)
) z(c, g, v, u, t, n) ON CONFLICT DO NOTHING;
INSERT INTO servidor_simbolos (codigo, desde, especie, grupo, valor, quem_concede, fonte, ordem)
SELECT 'ASE-' || n, '2027-01-06', 'efetivo', 'Auxílio de Serviço Especial', v, CASE WHEN n > 6 THEN 'Governo do Estado' ELSE 'Secretário' END, 'Projeto de Lei Complementar nº 33/2026', 50 + n
  FROM unnest(ARRAY[433.15, 606.41, 848.97, 1188.56, 1545.13, 2008.67, 3329.58, 4812.80, 5146.59]) WITH ORDINALITY z(v, n) ON CONFLICT DO NOTHING;
INSERT INTO servidor_simbolos (codigo, desde, especie, grupo, valor, quem_concede, nota, fonte, ordem)
SELECT 'FCPE-' || n, '2023-03-01', 'efetivo', 'Função de Confiança do Poder Executivo', v, 'Secretário', 'A reforma troca o anexo que trazia estes valores: confirme se continuam', 'Lei Complementar nº 419/2022, Anexo IV', 60 + n
  FROM unnest(ARRAY[120, 240, 360, 480, 600, 720, 840, 960, 1080, 1200, 2500]) WITH ORDINALITY z(v, n) ON CONFLICT DO NOTHING;

-- ── Vínculo ─────────────────────────────────────────────────
-- campos: [{ k, r (rótulo), t: texto | valor | data | escolha | projeto | simbolo (da tabela da lei), obr: não salva sem, cobra: salva e fica na lista do que falta, ops, dica, ph }]
-- prazo: rótulo de previsto_ate; vazio = este vínculo não tem prazo. cobra_prazo: sem o prazo, fica na lista do que falta.
CREATE TABLE IF NOT EXISTS servidor_vinculo_tipos (
  codigo      text PRIMARY KEY CHECK (codigo ~ '^[a-z_]{3,20}$'),
  nome        text NOT NULL,
  ordem       integer NOT NULL,
  desde       text NOT NULL DEFAULT 'Desde',
  prazo       text,
  cobra_prazo boolean NOT NULL DEFAULT false,
  campos      jsonb NOT NULL DEFAULT '[]',
  ativo       boolean NOT NULL DEFAULT true
);
INSERT INTO servidor_vinculo_tipos (codigo, nome, ordem, desde, prazo, cobra_prazo, campos) VALUES
  ('efetivo', 'Efetivo', 10, 'Entrou em', NULL, false, '[{"k":"cargo","r":"Cargo","t":"texto","cobra":true,"ph":"Técnico em Gestão Pública","dica":"O cargo do concurso. A função que ele exerce fica no cadastro."},{"k":"matricula","r":"Matrícula","t":"texto"}]'),
  ('comissionado', 'Comissionado', 20, 'Nomeado em', NULL, false, '[{"k":"cargo","r":"Cargo em comissão","t":"texto","ph":"Chefe de divisão"},{"k":"simbolo","r":"Símbolo","t":"simbolo","cobra":true},{"k":"ato","r":"Ato de nomeação","t":"texto","cobra":true,"ph":"Decreto nº 12/2026"},{"k":"ato_data","r":"Data do ato","t":"data"},{"k":"doe","r":"Diário Oficial","t":"texto","ph":"DOE nº 14.000"}]'),
  ('terceirizado', 'Terceirizado', 30, 'Começou em', NULL, false, '[{"k":"municipio","r":"Município onde trabalha","t":"texto","ph":"Rio Branco"}]'),
  ('cedido', 'Cedido por outro órgão', 40, 'Cedido desde', 'Prazo da cessão', false, '[{"k":"orgao","r":"Órgão de origem","t":"texto","obr":true},{"k":"cargo","r":"Cargo de lá","t":"texto"},{"k":"quem_paga","r":"Quem paga o salário","t":"escolha","ops":[["origem","O órgão de origem"],["sema","A SEMA"],["ressarce","O órgão de origem, e a SEMA devolve"]]},{"k":"ato","r":"Ato da cessão","t":"texto","cobra":true}]'),
  ('temporario', 'Contrato temporário', 50, 'Começou em', 'Fim do contrato', true, '[{"k":"processo","r":"Processo seletivo","t":"texto","cobra":true,"ph":"Edital nº 1/2026"},{"k":"contrato","r":"Contrato","t":"texto"}]'),
  ('estagiario', 'Estagiário', 60, 'Começou em', 'Fim do termo', true, '[{"k":"instituicao","r":"Instituição de ensino","t":"texto","obr":true},{"k":"curso","r":"Curso","t":"texto"},{"k":"bolsa","r":"Bolsa por mês","t":"valor"},{"k":"supervisor","r":"Quem supervisiona","t":"texto"}]'),
  ('bolsista', 'Bolsista ou consultor', 70, 'Começou em', 'Fim do termo', true, '[{"k":"projeto","r":"Projeto que paga","t":"projeto","cobra":true},{"k":"termo","r":"Termo ou contrato","t":"texto","cobra":true},{"k":"valor","r":"Valor por mês","t":"valor"}]'),
  ('outro', 'Outro', 90, 'Desde', 'Prazo', false, '[{"k":"qual","r":"Qual vínculo","t":"texto","obr":true,"ph":"Voluntário"},{"k":"documento","r":"Documento","t":"texto"}]')
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, ordem = EXCLUDED.ordem, desde = EXCLUDED.desde, prazo = EXCLUDED.prazo, cobra_prazo = EXCLUDED.cobra_prazo, campos = EXCLUDED.campos;

CREATE TABLE IF NOT EXISTS servidor_vinculos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servidor_id    uuid NOT NULL REFERENCES servidores(id),
  tipo           text NOT NULL REFERENCES servidor_vinculo_tipos(codigo),
  desde          date,
  previsto_ate   date,
  ate            date,
  motivo_fim     text CHECK (length(motivo_fim) <= 300),
  posto_id       uuid REFERENCES terc_postos(id),
  dados          jsonb NOT NULL DEFAULT '{}',
  observacao     text CHECK (length(observacao) <= 400),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     uuid REFERENCES usuarios(id),
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id),
  CONSTRAINT servidor_vinculos_datas CHECK ((ate IS NULL OR desde IS NULL OR ate >= desde) AND (previsto_ate IS NULL OR desde IS NULL OR previsto_ate >= desde)),
  CONSTRAINT servidor_vinculos_posto CHECK (posto_id IS NULL OR tipo = 'terceirizado')
);
CREATE UNIQUE INDEX IF NOT EXISTS servidor_vinculos_um ON servidor_vinculos (servidor_id) WHERE ate IS NULL;
CREATE INDEX IF NOT EXISTS servidor_vinculos_posto_i ON servidor_vinculos (posto_id) WHERE ate IS NULL;

-- ── Chefia (a portaria dela), cargo em comissão de quem é efetivo ou cedido, e gratificação ──
CREATE TABLE IF NOT EXISTS servidor_funcoes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  servidor_id    uuid NOT NULL REFERENCES servidores(id),
  especie        text NOT NULL CHECK (especie IN ('chefia', 'comissao', 'gratificacao')),
  unidade_id     uuid REFERENCES unidades_organizacionais(id),
  ocupacao_id    uuid REFERENCES cargo_ocupacoes(id) ON DELETE SET NULL,
  nome           text CHECK (length(nome) BETWEEN 2 AND 120),
  simbolo        text CHECK (length(simbolo) <= 30),
  valor          numeric(12,2) CHECK (valor BETWEEN 0 AND 1000000),   -- só o que não está na tabela da lei
  recebe         text CHECK (recebe IN ('cargo', 'efetivo')),         -- efetivo ou cedido em cargo em comissão: por qual das duas remunerações optou
  portaria       text CHECK (length(portaria) BETWEEN 2 AND 80),
  portaria_data  date,
  doe            text CHECK (length(doe) <= 60),
  arquivo        text,
  arquivo_sha256 text CHECK (arquivo_sha256 ~ '^[0-9a-f]{64}$'),
  desde          date,
  ate            date,
  motivo_fim     text CHECK (length(motivo_fim) <= 300),
  observacao     text CHECK (length(observacao) <= 400),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     uuid REFERENCES usuarios(id),
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id),
  CONSTRAINT servidor_funcoes_especie CHECK ((especie = 'chefia') = (unidade_id IS NOT NULL) AND (especie = 'chefia' OR nome IS NOT NULL)),
  CONSTRAINT servidor_funcoes_datas CHECK (ate IS NULL OR desde IS NULL OR ate >= desde)
);
CREATE INDEX IF NOT EXISTS servidor_funcoes_pessoa ON servidor_funcoes (servidor_id);
CREATE UNIQUE INDEX IF NOT EXISTS servidor_funcoes_uma ON servidor_funcoes (servidor_id, unidade_id, coalesce(ocupacao_id, '00000000-0000-0000-0000-000000000000')) WHERE especie = 'chefia' AND ate IS NULL;

-- Símbolo do cargo de cada setor: sai da tabela aberta `cargos` e serve de sugestão na portaria da chefia
CREATE TABLE IF NOT EXISTS servidor_cargo_simbolos (unidade_id uuid PRIMARY KEY REFERENCES unidades_organizacionais(id), simbolo text NOT NULL CHECK (length(simbolo) <= 30));

-- ── Quem cuida, e quem abriu o quê ──────────────────────────
CREATE TABLE IF NOT EXISTS pessoal_cadastradores (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuarios(id),
  desde       timestamptz NOT NULL DEFAULT now(),
  por         uuid REFERENCES usuarios(id),
  tirado_em   timestamptz,
  tirado_por  uuid REFERENCES usuarios(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS pessoal_cadastradores_um ON pessoal_cadastradores (usuario_id) WHERE tirado_em IS NULL;
-- Uma linha por pessoa que abriu, ficha e dia. ficha_id sem FK: pode ser a conta que ainda não tem linha em servidores.
CREATE TABLE IF NOT EXISTS pessoal_acessos (
  quem      uuid NOT NULL REFERENCES usuarios(id),
  ficha_id  uuid NOT NULL,
  o_que     text NOT NULL CHECK (o_que IN ('ficha', 'arquivo')),
  dia       date NOT NULL,
  vezes     integer NOT NULL DEFAULT 1,
  ultima    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ficha_id, quem, o_que, dia)
);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['servidor_cpf', 'terc_contratos', 'terc_postos', 'terc_posto_valores', 'servidor_simbolos', 'servidor_vinculo_tipos', 'servidor_vinculos', 'servidor_funcoes', 'servidor_cargo_simbolos', 'pessoal_cadastradores', 'pessoal_acessos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['terc_contratos', 'terc_postos', 'terc_posto_valores', 'servidor_vinculos', 'servidor_funcoes', 'pessoal_cadastradores'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER trg_trilha_%s AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', t, t);
  END LOOP;
END $$;

-- ── Módulo: o setor dono é a DIGEP ──────────────────────────
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('pessoal', 'Quadro de pessoal', 'Administrativo', 'pessoal', '../pages/quadro-pessoal.html', 48, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p = 'super_admin' THEN 'editar' ELSE 'sem_acesso' END)::nivel_acesso FROM modulos m, unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'pessoal' ON CONFLICT (perfil, modulo_id) DO NOTHING;
DO $$ DECLARE v uuid := (SELECT id FROM unidades_organizacionais u WHERE ativo AND (sigla = 'DIGEP' OR to_jsonb(u)->'anteriores' ? 'DIGEP') ORDER BY sigla = 'DIGEP' DESC LIMIT 1); BEGIN
  IF v IS NULL THEN RAISE EXCEPTION '482: não achei a Divisão de Gestão de Pessoas (DIGEP) no organograma'; END IF;
  INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido) SELECT m.id, v, 'editar' FROM modulos m WHERE m.chave = 'pessoal' AND NOT EXISTS (SELECT 1 FROM modulo_unidades x WHERE x.modulo_id = m.id);
END $$;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pes_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date $$;

DO $$ BEGIN
  IF to_regtype('public.pes_escopo') IS NULL THEN CREATE TYPE pes_escopo AS (eu uuid, admin boolean, cadastra boolean, tudo boolean, setores uuid[]); END IF;
  IF to_regtype('public.pes_pessoa') IS NULL THEN
    CREATE TYPE pes_pessoa AS (id uuid, servidor_id uuid, usuario_id uuid, conta_ativa boolean, nome text, funcao text, foto text, setores uuid[], unidade_id uuid, chefia boolean, ativo boolean, saiu_em date, saiu_motivo text, foto_em timestamptz, foto_por uuid);
  END IF;
END $$;

-- O setor dono do módulo e tudo abaixo dele
CREATE OR REPLACE FUNCTION _pes_dona() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE s AS (
    SELECT x.unidade_org_id AS id, 0 AS n FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'pessoal'
    UNION SELECT u.id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.n < 20)
  SELECT coalesce(array_agg(DISTINCT id), '{}') FROM s
$$;
CREATE OR REPLACE FUNCTION _pes_e_cadastrador(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM pessoal_cadastradores c JOIN usuarios u ON u.id = c.usuario_id AND u.ativo WHERE c.usuario_id = p AND c.tirado_em IS NULL)
     AND EXISTS (SELECT 1 FROM usuario_unidades(p) x WHERE x.unidade_org_id = ANY (_pes_dona()))
$$;
CREATE OR REPLACE FUNCTION _pes_escopo(p uuid) RETURNS pes_escopo LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE meus AS (
    SELECT c.unidade_org_id AS id, c.nivel::text AS nivel FROM cargos c WHERE c.ativo AND c.nivel::text IN ('secretario', 'diretor') AND (
      EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND o.usuario_id = p AND o.data_inicio <= _pes_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _pes_hoje()))
      OR EXISTS (SELECT 1 FROM delegacoes_temporarias t WHERE t.cargo_id = c.id AND t.delegado_id = p AND t.ativa AND t.data_inicio <= _pes_hoje() AND t.data_fim >= _pes_hoje()))
  ), s AS (
    SELECT id, 0 AS n FROM meus WHERE nivel = 'diretor'
    UNION SELECT u.id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.n < 20
  ), c AS (
    SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo) AS vivo, EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin') AS adm, _pes_e_cadastrador(p) AS cad,
      coalesce((SELECT array_agg(DISTINCT id) FROM s), '{}'::uuid[]) AS ids, EXISTS (SELECT 1 FROM meus WHERE nivel = 'secretario') AS sec)
  SELECT CASE WHEN vivo THEN ROW(p, adm, adm OR cad, adm OR cad OR sec OR ids && ARRAY(SELECT x.unidade_org_id FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'pessoal'), ids)::pes_escopo
    ELSE ROW(p, false, false, false, '{}'::uuid[])::pes_escopo END FROM c
$$;
CREATE OR REPLACE FUNCTION _pes_eu(p_cadastra boolean DEFAULT false) RETURNS pes_escopo LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_escopo(auth.uid());
BEGIN
  IF auth.uid() IS NULL OR NOT (e.tudo OR cardinality(e.setores) > 0) THEN RAISE EXCEPTION 'pessoal: Seu acesso não inclui o Quadro de pessoal.' USING ERRCODE = '42501'; END IF;
  IF p_cadastra AND NOT e.cadastra THEN RAISE EXCEPTION 'pessoal: Só quem cuida do Quadro de pessoal faz isto.' USING ERRCODE = '42501'; END IF;
  RETURN e;
END $$;
-- Usadas pelo menu e pelas regras dos arquivos
CREATE OR REPLACE FUNCTION pessoal_nivel() RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (CASE WHEN e.cadastra THEN 'editar' WHEN e.tudo OR cardinality(e.setores) > 0 THEN 'visualizar' ELSE 'sem_acesso' END)::nivel_acesso FROM _pes_escopo(auth.uid()) e
$$;
CREATE OR REPLACE FUNCTION pessoal_cadastra() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce((_pes_escopo(auth.uid())).cadastra, false) $$;
CREATE OR REPLACE FUNCTION _servidor_so_admin() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$ BEGIN PERFORM _pes_eu(true); END $$;

-- Todas as pessoas: as do cadastro e as contas de mesa que ainda não têm linha nele
CREATE OR REPLACE FUNCTION _pes_pessoas() RETURNS SETOF pes_pessoa LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.id, s.usuario_id, coalesce(u.ativo, false), CASE WHEN u.ativo THEN u.nome_completo ELSE s.nome END, CASE WHEN u.ativo THEN coalesce(nullif(btrim(u.cargo), ''), s.funcao) ELSE s.funcao END,
      CASE WHEN u.ativo THEN coalesce(u.foto_url, s.foto_url) ELSE s.foto_url END,
      coalesce(CASE WHEN u.ativo THEN (SELECT array_agg(DISTINCT x.unidade_org_id) FROM usuario_unidades(u.id) x) END, CASE WHEN s.unidade_id IS NOT NULL THEN ARRAY[s.unidade_id] ELSE '{}'::uuid[] END),
      s.unidade_id, s.chefia, s.ativo, s.saiu_em, s.saiu_motivo, s.foto_autorizada_em, s.foto_autorizada_por
    FROM servidores s LEFT JOIN usuarios u ON u.id = s.usuario_id
  UNION ALL
  SELECT u.id, NULL::uuid, u.id, true, u.nome_completo, nullif(btrim(u.cargo), ''), u.foto_url, coalesce((SELECT array_agg(DISTINCT x.unidade_org_id) FROM usuario_unidades(u.id) x), '{}'::uuid[]), NULL::uuid, false, true, NULL::date, NULL::text, NULL::timestamptz, NULL::uuid
    FROM usuarios u WHERE u.ativo AND u.perfil::text NOT IN ('brigadista', 'pesquisador_externo') AND NOT EXISTS (SELECT 1 FROM servidores s WHERE s.usuario_id = u.id)
$$;
-- O id pode ser o do cadastro ou o da conta (o organograma usa o da conta)
CREATE OR REPLACE FUNCTION _pes_achar(p_id uuid) RETURNS pes_pessoa LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT x FROM _pes_pessoas() x WHERE x.id = p_id OR x.usuario_id = p_id ORDER BY x.id = p_id DESC LIMIT 1 $$;
CREATE OR REPLACE FUNCTION _pes_ve(e pes_escopo, p pes_pessoa) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT coalesce(e.tudo OR p.setores && e.setores, false) $$;

-- O que a pessoa chefia hoje: pelo cargo registrado na Estrutura Organizacional ou, sem conta, pela marca do cadastro
CREATE OR REPLACE FUNCTION _pes_chefias(p pes_pessoa) RETURNS TABLE (unidade_id uuid, desde date, ocupacao_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.unidade_org_id, o.data_inicio, o.id FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id AND c.ativo WHERE p.usuario_id IS NOT NULL AND o.usuario_id = p.usuario_id AND o.data_inicio <= _pes_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _pes_hoje())
  UNION ALL
  SELECT p.unidade_id, NULL::date, NULL::uuid WHERE p.ativo AND p.chefia AND NOT EXISTS (SELECT 1 FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id AND c.ativo WHERE o.usuario_id = p.usuario_id AND c.unidade_org_id = p.unidade_id AND o.data_inicio <= _pes_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _pes_hoje()))
$$;
CREATE OR REPLACE FUNCTION _pes_funcao_da_chefia(p_servidor uuid, p_unidade uuid, p_ocupacao uuid) RETURNS servidor_funcoes LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f FROM servidor_funcoes f WHERE f.servidor_id = p_servidor AND f.especie = 'chefia' AND f.unidade_id = p_unidade AND f.ate IS NULL AND (f.ocupacao_id IS NULL OR f.ocupacao_id = p_ocupacao) ORDER BY f.ocupacao_id IS NULL, f.criado_em DESC LIMIT 1
$$;
-- A linha da tabela da lei que vale no dia; antes de a lei valer, a primeira que vai valer
CREATE OR REPLACE FUNCTION _pes_simbolo(p_codigo text, p_dia date) RETURNS servidor_simbolos LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s FROM servidor_simbolos s WHERE s.codigo = upper(btrim(p_codigo)) ORDER BY s.desde > p_dia, CASE WHEN s.desde <= p_dia THEN p_dia - s.desde ELSE s.desde - p_dia END LIMIT 1
$$;
CREATE OR REPLACE FUNCTION _terc_valor(p_posto uuid, p_dia date) RETURNS terc_posto_valores LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v FROM terc_posto_valores v WHERE v.posto_id = p_posto AND v.anulado_em IS NULL AND v.desde <= p_dia ORDER BY v.desde DESC LIMIT 1
$$;

-- O que falta em cada ficha, do mais importante para o menos: [{ c: grupo da lista, t: frase }]. É a única conta disso.
CREATE OR REPLACE FUNCTION _pes_falta(p pes_pessoa) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb := '[]'; v servidor_vinculos; t servidor_vinculo_tipos; x record; v_lista text[]; v_fim date;
BEGIN
  IF NOT p.ativo THEN
    IF p.conta_ativa THEN r := r || '[{"c":"saida","t":"Saiu, mas a conta no Sigabio continua ativa"}]'; END IF;
    RETURN r;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = ANY (p.setores) AND ativo) THEN r := r || '[{"c":"setor","t":"Falta o setor onde trabalha"}]'; END IF;
  FOR x IN SELECT u.sigla FROM _pes_chefias(p) c JOIN unidades_organizacionais u ON u.id = c.unidade_id WHERE (_pes_funcao_da_chefia(p.servidor_id, c.unidade_id, c.ocupacao_id)).portaria IS NULL ORDER BY u.sigla LOOP
    r := r || jsonb_build_object('c', 'portaria', 't', 'Falta a portaria da chefia: ' || x.sigla);
  END LOOP;
  FOR x IN SELECT f.nome, f.especie FROM servidor_funcoes f WHERE f.servidor_id = p.servidor_id AND f.especie <> 'chefia' AND f.portaria IS NULL AND (f.ate IS NULL OR f.ate >= _pes_hoje()) ORDER BY f.especie, f.nome LOOP
    r := r || jsonb_build_object('c', 'portaria', 't', CASE WHEN x.especie = 'comissao' THEN 'Falta o ato de nomeação: ' ELSE 'Falta a portaria da gratificação: ' END || x.nome);
  END LOOP;
  SELECT * INTO v FROM servidor_vinculos WHERE servidor_id = p.servidor_id AND ate IS NULL;
  IF NOT FOUND THEN RETURN r || '[{"c":"vinculo","t":"Falta o vínculo"}]'; END IF;
  SELECT * INTO t FROM servidor_vinculo_tipos WHERE codigo = v.tipo;
  SELECT array_agg(lower(c->>'r') ORDER BY n) INTO v_lista FROM jsonb_array_elements(t.campos) WITH ORDINALITY z(c, n) WHERE ((c->>'cobra')::boolean OR (c->>'obr')::boolean) AND NOT v.dados ? (c->>'k');
  IF v.tipo = 'terceirizado' AND v.posto_id IS NULL THEN v_lista := v_lista || 'contrato e posto'::text; END IF;
  IF t.cobra_prazo AND v.previsto_ate IS NULL THEN v_lista := v_lista || lower(t.prazo); END IF;
  IF cardinality(v_lista) > 0 THEN r := r || jsonb_build_object('c', 'dados', 't', 'Falta: ' || array_to_string(v_lista, ', ')); END IF;
  IF v.previsto_ate < _pes_hoje() THEN r := r || jsonb_build_object('c', 'prazo', 't', 'O prazo terminou em ' || to_char(v.previsto_ate, 'DD/MM/YYYY')); END IF;
  SELECT least(c.fim, c.encerrado_em) INTO v_fim FROM terc_postos q JOIN terc_contratos c ON c.id = q.contrato_id WHERE q.id = v.posto_id;
  IF v_fim < _pes_hoje() THEN r := r || jsonb_build_object('c', 'prazo', 't', 'O contrato da empresa terminou em ' || to_char(v_fim, 'DD/MM/YYYY')); END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION _pes_vinculo_json(v servidor_vinculos, p_custo boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', v.id, 'tipo', v.tipo, 'nome', t.nome, 'campos', t.campos, 'rotulo_desde', t.desde, 'rotulo_prazo', t.prazo, 'desde', v.desde, 'ate', v.ate, 'previsto_ate', v.previsto_ate, 'motivo_fim', v.motivo_fim, 'dados', v.dados, 'observacao', v.observacao,
      'projeto', (SELECT nome FROM projetos_institucionais WHERE codigo = v.dados->>'projeto'), 'posto_id', v.posto_id,
      'posto', (SELECT jsonb_build_object('nome', p.nome, 'jornada', p.jornada, 'contrato_id', c.id, 'numero', c.numero, 'empresa', c.empresa, 'fim', c.fim, 'salario', x.salario, 'valor_desde', x.desde) || CASE WHEN p_custo THEN jsonb_build_object('custo', x.custo) ELSE '{}' END
                  FROM terc_postos p JOIN terc_contratos c ON c.id = p.contrato_id LEFT JOIN LATERAL _terc_valor(p.id, coalesce(v.ate, _pes_hoje())) x ON true WHERE p.id = v.posto_id))
    FROM servidor_vinculo_tipos t WHERE t.codigo = v.tipo
$$;
CREATE OR REPLACE FUNCTION _pes_funcao_json(f servidor_funcoes) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN f.id IS NOT NULL THEN jsonb_build_object('id', f.id, 'especie', f.especie, 'unidade_id', f.unidade_id, 'sigla', (SELECT sigla FROM unidades_organizacionais WHERE id = f.unidade_id), 'nome', f.nome, 'simbolo', f.simbolo, 'valor', f.valor, 'recebe', f.recebe, 'portaria', f.portaria,
    'tabela', CASE WHEN f.especie = 'gratificacao' AND f.valor IS NULL THEN (SELECT jsonb_build_object('valor', s.valor, 'conferido', s.conferido) FROM _pes_simbolo(f.simbolo, least(coalesce(f.ate, _pes_hoje()), _pes_hoje())) s WHERE s.codigo IS NOT NULL) END,
    'portaria_data', f.portaria_data, 'doe', f.doe, 'arquivo', f.arquivo IS NOT NULL, 'desde', f.desde, 'ate', f.ate, 'motivo_fim', f.motivo_fim, 'observacao', f.observacao) END
$$;
-- p_custo: o custo do posto e o texto interno não vão para a própria pessoa
CREATE OR REPLACE FUNCTION _pes_ficha(p pes_pessoa, p_custo boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', p.id, 'usuario_id', p.usuario_id, 'conta_ativa', p.conta_ativa, 'nome', p.nome, 'funcao', p.funcao, 'foto', p.foto, 'setores', to_jsonb(p.setores), 'unidade_id', p.unidade_id, 'chefia', p.chefia, 'ativo', p.ativo, 'saiu_em', p.saiu_em, 'saiu_motivo', p.saiu_motivo,
      'foto_em', p.foto_em, 'foto_por', (SELECT nome_completo FROM usuarios WHERE id = p.foto_por), 'nasceu_da_conta', p.id = p.usuario_id,
      'cpf', (SELECT car_mascarar_documento(cpf) FROM servidor_cpf WHERE servidor_id = p.servidor_id), 'falta', _pes_falta(p),
      'vinculo', (SELECT _pes_vinculo_json(v, p_custo) FROM servidor_vinculos v WHERE v.servidor_id = p.servidor_id AND v.ate IS NULL),
      'anteriores', (SELECT coalesce(jsonb_agg(_pes_vinculo_json(v, p_custo) ORDER BY v.ate DESC, v.criado_em DESC), '[]') FROM servidor_vinculos v WHERE v.servidor_id = p.servidor_id AND v.ate IS NOT NULL),
      'chefias', (SELECT coalesce(jsonb_agg(jsonb_build_object('unidade_id', c.unidade_id, 'sigla', u.sigla, 'setor', u.nome, 'desde', c.desde, 'simbolo', (SELECT simbolo FROM servidor_cargo_simbolos WHERE unidade_id = c.unidade_id),
                    'ato', _pes_funcao_json(_pes_funcao_da_chefia(p.servidor_id, c.unidade_id, c.ocupacao_id))) ORDER BY u.sigla), '[]') FROM _pes_chefias(p) c JOIN unidades_organizacionais u ON u.id = c.unidade_id),
      'comissoes', (SELECT coalesce(jsonb_agg(_pes_funcao_json(f) ORDER BY f.desde DESC NULLS LAST, f.criado_em DESC), '[]') FROM servidor_funcoes f WHERE f.servidor_id = p.servidor_id AND f.especie = 'comissao' AND (f.ate IS NULL OR f.ate >= _pes_hoje())),
      'gratificacoes', (SELECT coalesce(jsonb_agg(_pes_funcao_json(f) ORDER BY f.desde DESC NULLS LAST, f.criado_em DESC), '[]') FROM servidor_funcoes f WHERE f.servidor_id = p.servidor_id AND f.especie = 'gratificacao' AND (f.ate IS NULL OR f.ate >= _pes_hoje())),
      'terminadas', (SELECT coalesce(jsonb_agg(_pes_funcao_json(f) ORDER BY coalesce(f.ate, f.desde) DESC NULLS LAST), '[]') FROM servidor_funcoes f WHERE f.servidor_id = p.servidor_id AND (f.ate < _pes_hoje()
                    OR (f.especie = 'chefia' AND f.id NOT IN (SELECT (_pes_funcao_da_chefia(p.servidor_id, c.unidade_id, c.ocupacao_id)).id FROM _pes_chefias(p) c WHERE (_pes_funcao_da_chefia(p.servidor_id, c.unidade_id, c.ocupacao_id)).id IS NOT NULL)))))
$$;
CREATE OR REPLACE FUNCTION _pes_registrar(p_ficha uuid, p_que text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO pessoal_acessos AS a (quem, ficha_id, o_que, dia) VALUES (auth.uid(), p_ficha, p_que, _pes_hoje()) ON CONFLICT (ficha_id, quem, o_que, dia) DO UPDATE SET vezes = a.vezes + 1, ultima = now()
$$;

-- Leitura do que a tela manda, com a frase certa quando não serve
CREATE OR REPLACE FUNCTION _pes_data(p text, p_rotulo text) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d date;
BEGIN
  IF nullif(btrim(p), '') IS NULL THEN RETURN NULL; END IF;
  BEGIN d := p::date; EXCEPTION WHEN OTHERS THEN d := NULL; END;
  IF d IS NULL OR d NOT BETWEEN '1950-01-01' AND '2100-12-31' THEN RAISE EXCEPTION 'pessoal: Confira a data em "%".', p_rotulo; END IF;
  RETURN d;
END $$;
CREATE OR REPLACE FUNCTION _pes_valor(p text, p_rotulo text, p_max numeric DEFAULT 1000000) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
BEGIN
  IF nullif(btrim(p), '') IS NULL THEN RETURN NULL; END IF;
  IF btrim(p) !~ '^\d{1,10}(\.\d{1,2})?$' OR btrim(p)::numeric > p_max THEN RAISE EXCEPTION 'pessoal: Confira o valor em "%".', p_rotulo; END IF;
  RETURN btrim(p)::numeric(14,2);
END $$;
CREATE OR REPLACE FUNCTION _pes_cpf(p text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d text := regexp_replace(coalesce(p, ''), '\D', '', 'g'); s integer; k integer;
BEGIN
  IF length(d) <> 11 OR d ~ '^(\d)\1{10}$' THEN RAISE EXCEPTION 'pessoal: O CPF não confere. Veja se os 11 números estão certos.'; END IF;
  FOR k IN 9..10 LOOP
    SELECT sum(substr(d, i, 1)::int * (k + 2 - i)) INTO s FROM generate_series(1, k) i;
    IF (s * 10 % 11) % 10 <> substr(d, k + 1, 1)::int THEN RAISE EXCEPTION 'pessoal: O CPF não confere. Veja se os 11 números estão certos.'; END IF;
  END LOOP;
  RETURN d;
END $$;
-- Confere os campos do tipo e devolve só os que ele tem. Não exige os de `cobra`: esses ficam na lista do que falta.
CREATE OR REPLACE FUNCTION _pes_dados(p_tipo text, p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c jsonb; v text; r jsonb := '{}';
BEGIN
  FOR c IN SELECT x FROM servidor_vinculo_tipos t, jsonb_array_elements(t.campos) x WHERE t.codigo = p_tipo LOOP
    v := _servidor_txt(p->>(c->>'k'));
    IF v IS NULL THEN
      IF (c->>'obr')::boolean THEN RAISE EXCEPTION 'pessoal: Falta preencher: %.', c->>'r'; END IF;
      CONTINUE;
    END IF;
    CASE c->>'t'
      WHEN 'data' THEN v := to_char(_pes_data(v, c->>'r'), 'YYYY-MM-DD');
      WHEN 'valor' THEN v := _pes_valor(v, c->>'r')::text;
      WHEN 'simbolo' THEN v := upper(v); IF length(v) > 30 THEN RAISE EXCEPTION 'pessoal: "%" passa de 30 letras.', c->>'r'; END IF;
      WHEN 'escolha' THEN IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c->'ops') o WHERE o->>0 = v) THEN RAISE EXCEPTION 'pessoal: Escolha "%" na lista.', c->>'r'; END IF;
      WHEN 'projeto' THEN IF NOT EXISTS (SELECT 1 FROM projetos_institucionais WHERE codigo = v) THEN RAISE EXCEPTION 'pessoal: Escolha "%" na lista.', c->>'r'; END IF;
      ELSE IF length(v) > 160 THEN RAISE EXCEPTION 'pessoal: "%" passa de 160 letras.', c->>'r'; END IF;
    END CASE;
    r := r || jsonb_build_object(c->>'k', v);
  END LOOP;
  RETURN r;
END $$;

-- A linha da pessoa em `servidores`; a da conta nasce aqui, com o mesmo id
CREATE OR REPLACE FUNCTION _pes_garantir(p_id uuid, p_ativa boolean DEFAULT true) RETURNS pes_pessoa LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pes_pessoa := _pes_achar(p_id);
BEGIN
  IF p.id IS NULL THEN RAISE EXCEPTION 'pessoal: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
  IF p.servidor_id IS NULL THEN
    INSERT INTO servidores (id, nome, usuario_id, criado_por, atualizado_por) SELECT u.id, left(coalesce(nullif(btrim(u.nome_completo), ''), 'Sem nome'), 120), u.id, auth.uid(), auth.uid() FROM usuarios u WHERE u.id = p.usuario_id;
    p.servidor_id := p.id;
  END IF;
  PERFORM 1 FROM servidores WHERE id = p.servidor_id FOR UPDATE;
  IF p_ativa AND NOT p.ativo THEN RAISE EXCEPTION 'pessoal: % saiu da Secretaria. Use Voltou antes de mudar a ficha.', p.nome; END IF;
  RETURN p;
END $$;
CREATE OR REPLACE FUNCTION _pes_gravar_cpf(p_servidor uuid, p_cpf text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d text; v_quem text;
BEGIN
  IF nullif(btrim(p_cpf), '') IS NULL THEN DELETE FROM servidor_cpf WHERE servidor_id = p_servidor; RETURN; END IF;
  d := _pes_cpf(p_cpf);
  SELECT x.nome INTO v_quem FROM servidor_cpf c JOIN _pes_pessoas() x ON x.id = c.servidor_id WHERE c.cpf = d AND c.servidor_id <> p_servidor;
  IF v_quem IS NOT NULL THEN RAISE EXCEPTION 'pessoal: Este CPF já está na ficha de %. Confira se a pessoa não foi cadastrada duas vezes.', v_quem; END IF;
  INSERT INTO servidor_cpf (servidor_id, cpf, gravado_por) VALUES (p_servidor, d, auth.uid()) ON CONFLICT (servidor_id) DO UPDATE SET cpf = EXCLUDED.cpf, gravado_em = now(), gravado_por = auth.uid() WHERE servidor_cpf.cpf <> EXCLUDED.cpf;
END $$;

-- Recriada da 468: a chefia que acaba por aqui encerra também a portaria dela
CREATE OR REPLACE FUNCTION _servidor_gravar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s servidores; v_id uuid := nullif(p->>'id', '')::uuid; v_quem text;
BEGIN
  IF v_id IS NOT NULL THEN
    SELECT * INTO s FROM servidores WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
    IF NOT s.ativo THEN RAISE EXCEPTION 'servidores: % saiu da Secretaria. Use Voltou antes de mudar o cadastro.', s.nome; END IF;
  END IF;
  IF p ? 'nome' THEN s.nome := _servidor_txt(p->>'nome'); END IF;
  IF p ? 'funcao' THEN s.funcao := _servidor_txt(p->>'funcao'); END IF;
  IF p ? 'unidade_id' THEN s.unidade_id := nullif(p->>'unidade_id', '')::uuid; END IF;
  s.chefia := coalesce((p->>'chefia')::boolean, s.chefia, false);
  IF s.nome IS NULL OR length(s.nome) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'servidores: O nome deve ter de 3 a 120 letras.'; END IF;
  IF length(s.funcao) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'servidores: A função de % deve ter de 2 a 120 letras.', s.nome; END IF;
  IF NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = s.unidade_id AND ativo AND tipo::text <> 'colegiado') THEN RAISE EXCEPTION 'servidores: Escolha o setor de %.', s.nome; END IF;
  IF s.chefia THEN
    SELECT u.nome_completo INTO v_quem FROM cargos c JOIN cargo_ocupacoes o ON o.cargo_id = c.id JOIN usuarios u ON u.id = o.usuario_id AND u.ativo
     WHERE c.unidade_org_id = s.unidade_id AND c.ativo AND o.data_inicio <= _pes_hoje() AND (o.data_fim IS NULL OR o.data_fim >= _pes_hoje()) AND o.usuario_id IS DISTINCT FROM s.usuario_id LIMIT 1;
    IF v_quem IS NULL THEN SELECT nome INTO v_quem FROM servidores WHERE unidade_id = s.unidade_id AND chefia AND ativo AND id IS DISTINCT FROM v_id; END IF;
    IF v_quem IS NOT NULL THEN RAISE EXCEPTION 'servidores: % já tem chefia: %.', (SELECT sigla FROM unidades_organizacionais WHERE id = s.unidade_id), v_quem; END IF;
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO servidores (nome, funcao, unidade_id, chefia, criado_por, atualizado_por) VALUES (s.nome, s.funcao, s.unidade_id, s.chefia, auth.uid(), auth.uid()) RETURNING id INTO v_id;
  ELSE
    UPDATE servidores SET nome = s.nome, funcao = s.funcao, unidade_id = s.unidade_id, chefia = s.chefia, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v_id;
    UPDATE servidor_funcoes SET ate = greatest(_pes_hoje(), desde), motivo_fim = 'Deixou a chefia', atualizado_em = clock_timestamp(), atualizado_por = auth.uid()
     WHERE servidor_id = v_id AND especie = 'chefia' AND ocupacao_id IS NULL AND ate IS NULL AND (NOT s.chefia OR unidade_id <> s.unidade_id);
  END IF;
  RETURN v_id;
END $$;

-- ── Pessoas ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pessoal_quadro() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_eu();
BEGIN
  RETURN jsonb_build_object('admin', e.admin, 'cadastra', e.cadastra, 'tudo', e.tudo, 'meus', to_jsonb(e.setores),
    'dona', (SELECT string_agg(u.sigla, ', ') FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id JOIN unidades_organizacionais u ON u.id = x.unidade_org_id WHERE m.chave = 'pessoal'),
    'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'sigla', sigla, 'nome', nome, 'tipo', tipo, 'pai_id', pai_id, 'ativo', ativo, 'anteriores', to_jsonb(u)->'anteriores') ORDER BY sigla), '[]') FROM unidades_organizacionais u),
    'tipos', (SELECT jsonb_agg(to_jsonb(t) ORDER BY ordem) FROM servidor_vinculo_tipos t WHERE ativo),
    'projetos', (SELECT coalesce(jsonb_agg(jsonb_build_array(codigo, nome) ORDER BY ordem, nome), '[]') FROM projetos_institucionais WHERE ativo),
    'simbolos', (SELECT coalesce(jsonb_agg(jsonb_build_object('codigo', s.codigo, 'especie', s.especie, 'grupo', s.grupo, 'valor', s.valor, 'quem', s.quem_concede, 'uso', s.uso, 'nota', s.nota, 'desde', s.desde, 'fonte', s.fonte, 'conferido', s.conferido) ORDER BY s.ordem, s.codigo), '[]')
      FROM (SELECT DISTINCT codigo FROM servidor_simbolos) k, _pes_simbolo(k.codigo, _pes_hoje()) s),
    'cadastradores', CASE WHEN e.admin THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.usuario_id, 'nome', u.nome_completo, 'desde', c.desde, 'vale', _pes_e_cadastrador(c.usuario_id)) ORDER BY u.nome_completo), '[]') FROM pessoal_cadastradores c JOIN usuarios u ON u.id = c.usuario_id WHERE c.tirado_em IS NULL) END,
    'do_setor', CASE WHEN e.admin THEN (SELECT coalesce(jsonb_agg(jsonb_build_array(u.id, u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE u.ativo AND u.perfil <> 'super_admin' AND EXISTS (SELECT 1 FROM usuario_unidades(u.id) x WHERE x.unidade_org_id = ANY (_pes_dona()))) END,
    'contas', CASE WHEN e.cadastra THEN (SELECT coalesce(jsonb_agg(jsonb_build_array(u.id, u.nome_completo) ORDER BY u.nome_completo), '[]') FROM usuarios u WHERE u.ativo AND NOT EXISTS (SELECT 1 FROM servidores s WHERE s.usuario_id = u.id)) END,
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'usuario_id', p.usuario_id, 'conta_ativa', p.conta_ativa, 'nome', p.nome, 'funcao', p.funcao, 'foto', p.foto, 'setores', to_jsonb(p.setores), 'unidade_id', p.unidade_id, 'chefia', p.chefia, 'ativo', p.ativo, 'saiu_em', p.saiu_em,
        'chefias', (SELECT coalesce(jsonb_agg(c.unidade_id), '[]') FROM _pes_chefias(p) c), 'tipo', v.tipo, 'tem_cpf', EXISTS (SELECT 1 FROM servidor_cpf k WHERE k.servidor_id = p.servidor_id),
        'texto', CASE WHEN v.tipo = 'terceirizado' THEN (SELECT c.empresa FROM terc_postos q JOIN terc_contratos c ON c.id = q.contrato_id WHERE q.id = v.posto_id) ELSE coalesce(v.dados->>'qual', v.dados->>'orgao', v.dados->>'instituicao') END, 'falta', _pes_falta(p),
        'parecida', CASE WHEN p.ativo AND p.usuario_id IS NULL AND e.cadastra THEN (SELECT jsonb_build_object('id', u.id, 'nome', u.nome_completo) FROM usuarios u
          WHERE u.ativo AND _servidor_chave(u.nome_completo) = _servidor_chave(p.nome) AND NOT EXISTS (SELECT 1 FROM servidores z WHERE z.usuario_id = u.id) ORDER BY u.id LIMIT 1) END) ORDER BY p.nome, p.id), '[]')
      FROM _pes_pessoas() p LEFT JOIN servidor_vinculos v ON v.servidor_id = p.servidor_id AND v.ate IS NULL WHERE _pes_ve(e, p)));
END $$;

-- Uma ficha inteira. Nulo = não existe ou está fora do acesso. Fica registrado quem abriu.
CREATE OR REPLACE FUNCTION pessoal_ficha(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_eu(); p pes_pessoa := _pes_achar(p_id);
BEGIN
  IF p.id IS NULL OR NOT _pes_ve(e, p) THEN RETURN NULL; END IF;
  IF p.usuario_id IS DISTINCT FROM auth.uid() THEN PERFORM _pes_registrar(p.id, 'ficha'); END IF;
  RETURN _pes_ficha(p, true) || jsonb_build_object('acessos', CASE WHEN e.admin THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', u.nome_completo, 'o_que', a.o_que, 'ultima', a.ultima, 'vezes', a.vezes) ORDER BY a.ultima DESC), '[]')
    FROM (SELECT * FROM pessoal_acessos WHERE ficha_id = p.id ORDER BY ultima DESC LIMIT 20) a JOIN usuarios u ON u.id = a.quem) END);
END $$;

-- Meus dados: a própria ficha, só para ler. Sem o custo do posto e sem as anotações de quem cadastra.
CREATE OR REPLACE FUNCTION pessoal_minha() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p pes_pessoa; r jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  SELECT x.* INTO p FROM _pes_pessoas() x WHERE x.usuario_id = auth.uid() AND x.servidor_id IS NOT NULL;
  IF p.id IS NULL THEN RETURN NULL; END IF;
  r := _pes_ficha(p, false) - 'falta' - 'foto' - 'foto_em' - 'foto_por' - 'saiu_motivo' - 'nasceu_da_conta';
  r := jsonb_set(r, '{vinculo}', coalesce(nullif(r->'vinculo', 'null') - 'observacao', 'null'));
  r := jsonb_set(r, '{anteriores}', (SELECT coalesce(jsonb_agg(x - 'observacao' - 'motivo_fim' ORDER BY n), '[]') FROM jsonb_array_elements(r->'anteriores') WITH ORDINALITY z(x, n)));
  r := jsonb_set(r, '{comissoes}', (SELECT coalesce(jsonb_agg(x - 'observacao' ORDER BY n), '[]') FROM jsonb_array_elements(r->'comissoes') WITH ORDINALITY z(x, n)));
  r := jsonb_set(r, '{gratificacoes}', (SELECT coalesce(jsonb_agg(x - 'observacao' ORDER BY n), '[]') FROM jsonb_array_elements(r->'gratificacoes') WITH ORDINALITY z(x, n)));
  r := jsonb_set(r, '{chefias}', (SELECT coalesce(jsonb_agg(CASE WHEN jsonb_typeof(x->'ato') = 'object' THEN jsonb_set(x, '{ato}', (x->'ato') - 'observacao') ELSE x END - 'simbolo' ORDER BY n), '[]') FROM jsonb_array_elements(r->'chefias') WITH ORDINALITY z(x, n)));
  RETURN r - 'terminadas';
END $$;

-- Cadastro: nome, função, setor, chefia e CPF. De quem tem conta ativa, só o CPF: o resto é da conta.
CREATE OR REPLACE FUNCTION pessoal_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE x pes_pessoa; v_id uuid := nullif(p->>'id', '')::uuid;
BEGIN
  PERFORM _pes_eu(true);
  IF v_id IS NOT NULL THEN
    x := _pes_garantir(v_id); v_id := x.servidor_id;
    IF x.conta_ativa AND p ?| ARRAY['nome', 'funcao', 'unidade_id', 'chefia'] THEN RAISE EXCEPTION 'pessoal: Nome, função, setor e chefia de quem tem conta mudam em Usuários e na Estrutura Organizacional.'; END IF;
  END IF;
  IF v_id IS NULL OR p ?| ARRAY['nome', 'funcao', 'unidade_id', 'chefia'] THEN v_id := _servidor_gravar(p || jsonb_build_object('id', v_id)); END IF;
  IF p ? 'cpf' THEN PERFORM _pes_gravar_cpf(v_id, p->>'cpf'); END IF;
  RETURN v_id;
END $$;

-- p: { servidor, id (corrigir o que existe), tipo, desde, previsto_ate, posto_id, dados, observacao, motivo }. Sem id, é vínculo novo: fecha o de hoje na véspera.
CREATE OR REPLACE FUNCTION pessoal_vinculo(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE x pes_pessoa; v servidor_vinculos; a servidor_vinculos; t servidor_vinculo_tipos; v_id uuid := nullif(p->>'id', '')::uuid;
BEGIN
  PERFORM _pes_eu(true);
  x := _pes_garantir((p->>'servidor')::uuid);
  SELECT * INTO t FROM servidor_vinculo_tipos WHERE codigo = p->>'tipo' AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Escolha o vínculo.'; END IF;
  IF v_id IS NOT NULL THEN
    SELECT * INTO v FROM servidor_vinculos WHERE id = v_id AND servidor_id = x.servidor_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este vínculo não está mais na ficha. Atualize a página.'; END IF;
  END IF;
  v.tipo := t.codigo; v.desde := _pes_data(p->>'desde', t.desde); v.previsto_ate := CASE WHEN t.prazo IS NOT NULL THEN _pes_data(p->>'previsto_ate', t.prazo) END;
  v.dados := _pes_dados(t.codigo, coalesce(p->'dados', '{}')); v.observacao := _servidor_txt(p->>'observacao'); v.posto_id := CASE WHEN t.codigo = 'terceirizado' THEN nullif(p->>'posto_id', '')::uuid END;
  IF v.posto_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM terc_postos WHERE id = v.posto_id AND ativo) THEN RAISE EXCEPTION 'pessoal: Escolha um posto do contrato.'; END IF;
  IF v.previsto_ate < v.desde THEN RAISE EXCEPTION 'pessoal: "%" é antes do começo.', t.prazo; END IF;
  IF length(v.observacao) > 400 THEN RAISE EXCEPTION 'pessoal: A observação passa de 400 letras.'; END IF;
  IF EXISTS (SELECT 1 FROM servidor_vinculos z WHERE z.servidor_id = x.servidor_id AND z.id IS DISTINCT FROM v_id AND z.ate >= v.desde AND (v.ate IS NULL OR z.ate <= v.ate)) THEN RAISE EXCEPTION 'pessoal: Nesta data ainda valia o vínculo anterior.'; END IF;
  IF v_id IS NOT NULL THEN
    IF v.ate < v.desde THEN RAISE EXCEPTION 'pessoal: Este vínculo terminou em %, antes desta data.', to_char(v.ate, 'DD/MM/YYYY'); END IF;
    UPDATE servidor_vinculos SET tipo = v.tipo, desde = v.desde, previsto_ate = v.previsto_ate, dados = v.dados, observacao = v.observacao, posto_id = v.posto_id, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v_id;
    RETURN v_id;
  END IF;
  SELECT * INTO a FROM servidor_vinculos WHERE servidor_id = x.servidor_id AND ate IS NULL FOR UPDATE;
  IF a.id IS NOT NULL THEN
    IF v.desde IS NULL THEN RAISE EXCEPTION 'pessoal: Diga quando o novo vínculo começou: o de hoje termina na véspera.'; END IF;
    IF v.desde <= a.desde THEN RAISE EXCEPTION 'pessoal: O novo vínculo precisa começar depois de %, quando começou o de hoje. Se o de hoje está errado, use Corrigir.', to_char(a.desde, 'DD/MM/YYYY'); END IF;
    UPDATE servidor_vinculos SET ate = v.desde - 1, motivo_fim = coalesce(_servidor_txt(p->>'motivo'), 'Mudou de vínculo'), atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = a.id;
  END IF;
  INSERT INTO servidor_vinculos (servidor_id, tipo, desde, previsto_ate, posto_id, dados, observacao, criado_por, atualizado_por) VALUES (x.servidor_id, v.tipo, v.desde, v.previsto_ate, v.posto_id, v.dados, v.observacao, auth.uid(), auth.uid()) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- p: { servidor, id, especie, unidade_id, nome, simbolo, valor, recebe, portaria, portaria_data, doe, desde, observacao, arquivo, sha256 }. Chefia: uma ficha por setor que a pessoa chefia hoje.
-- Cargo em comissão aqui é só de quem é efetivo ou cedido: o de quem é comissionado é o próprio vínculo. Faixa do auxílio da lei: nome e valor vêm da tabela, uma por vez.
CREATE OR REPLACE FUNCTION pessoal_funcao(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE x pes_pessoa; f servidor_funcoes; s servidor_simbolos; v_oc uuid; v_arq text := nullif(p->>'arquivo', ''); v_esp text := p->>'especie'; v_outra text;
BEGIN
  PERFORM _pes_eu(true);
  IF v_esp IS NULL OR v_esp NOT IN ('chefia', 'comissao', 'gratificacao') THEN RAISE EXCEPTION 'pessoal: Diga se é chefia, cargo em comissão ou gratificação.'; END IF;
  x := _pes_garantir((p->>'servidor')::uuid);
  IF v_esp = 'chefia' THEN
    SELECT c.ocupacao_id INTO v_oc FROM _pes_chefias(x) c WHERE c.unidade_id = (p->>'unidade_id')::uuid;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: % não chefia este setor hoje. Registre antes em Estrutura Organizacional.', x.nome; END IF;
    f := _pes_funcao_da_chefia(x.servidor_id, (p->>'unidade_id')::uuid, v_oc);
  ELSIF nullif(p->>'id', '') IS NOT NULL THEN
    SELECT * INTO f FROM servidor_funcoes WHERE id = (p->>'id')::uuid AND servidor_id = x.servidor_id AND especie = v_esp FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este registro não está mais na ficha. Atualize a página.'; END IF;
  ELSIF v_esp = 'comissao' AND NOT EXISTS (SELECT 1 FROM servidor_vinculos WHERE servidor_id = x.servidor_id AND ate IS NULL AND tipo IN ('efetivo', 'cedido')) THEN
    RAISE EXCEPTION 'pessoal: Aqui entra o cargo em comissão de quem é efetivo ou cedido. Para os outros, o vínculo é Comissionado.';
  END IF;
  f.nome := CASE WHEN v_esp <> 'chefia' THEN _servidor_txt(p->>'nome') END; f.simbolo := upper(_servidor_txt(p->>'simbolo')); f.valor := CASE WHEN v_esp = 'gratificacao' THEN _pes_valor(p->>'valor', 'Valor por mês') END; f.portaria := _servidor_txt(p->>'portaria');
  f.recebe := CASE WHEN v_esp <> 'gratificacao' THEN nullif(p->>'recebe', '') END;
  IF f.recebe NOT IN ('cargo', 'efetivo') THEN RAISE EXCEPTION 'pessoal: Escolha "Como recebe" na lista.'; END IF;
  IF v_esp = 'gratificacao' THEN
    s := _pes_simbolo(f.simbolo, _pes_hoje());
    IF s.especie = 'efetivo' THEN
      f.nome := s.grupo; f.valor := NULL;
      SELECT z.simbolo INTO v_outra FROM servidor_funcoes z WHERE z.servidor_id = x.servidor_id AND z.especie = 'gratificacao' AND z.ate IS NULL AND z.id IS DISTINCT FROM f.id AND (_pes_simbolo(z.simbolo, _pes_hoje())).grupo = s.grupo LIMIT 1;
      IF v_outra IS NOT NULL THEN RAISE EXCEPTION 'pessoal: Já recebe o %. Registre antes que ele terminou.', v_outra; END IF;
    END IF;
  END IF;
  f.portaria_data := _pes_data(p->>'portaria_data', 'Data da portaria'); f.doe := _servidor_txt(p->>'doe'); f.desde := _pes_data(p->>'desde', 'Desde'); f.observacao := _servidor_txt(p->>'observacao');
  IF v_esp <> 'chefia' AND (f.nome IS NULL OR length(f.nome) NOT BETWEEN 2 AND 120) THEN RAISE EXCEPTION 'pessoal: Diga qual é %.', CASE WHEN v_esp = 'comissao' THEN 'o cargo' ELSE 'a gratificação' END; END IF;
  IF length(f.portaria) NOT BETWEEN 2 AND 80 OR length(f.simbolo) > 30 OR length(f.doe) > 60 OR length(f.observacao) > 400 THEN RAISE EXCEPTION 'pessoal: Um dos textos está comprido demais.'; END IF;
  IF f.ate < f.desde THEN RAISE EXCEPTION 'pessoal: Já terminou em %, antes desta data.', to_char(f.ate, 'DD/MM/YYYY'); END IF;
  IF v_arq IS NOT NULL THEN
    IF v_arq !~ ('^' || x.id::text || '/[0-9a-f-]{36}\.(pdf|jpg|png)$') OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'pessoal' AND name = v_arq) THEN RAISE EXCEPTION 'pessoal: O arquivo da portaria não chegou. Envie de novo.'; END IF;
    f.arquivo := v_arq; f.arquivo_sha256 := lower(nullif(p->>'sha256', ''));
  END IF;
  IF f.id IS NULL THEN
    INSERT INTO servidor_funcoes (servidor_id, especie, unidade_id, ocupacao_id, nome, simbolo, valor, recebe, portaria, portaria_data, doe, arquivo, arquivo_sha256, desde, observacao, criado_por, atualizado_por)
    VALUES (x.servidor_id, v_esp, CASE WHEN v_esp = 'chefia' THEN (p->>'unidade_id')::uuid END, v_oc, f.nome, f.simbolo, f.valor, f.recebe, f.portaria, f.portaria_data, f.doe, f.arquivo, f.arquivo_sha256, f.desde, f.observacao, auth.uid(), auth.uid())
    RETURNING id INTO f.id;
  ELSE
    UPDATE servidor_funcoes SET ocupacao_id = coalesce(v_oc, ocupacao_id), nome = f.nome, simbolo = f.simbolo, valor = f.valor, recebe = f.recebe, portaria = f.portaria, portaria_data = f.portaria_data, doe = f.doe, arquivo = f.arquivo, arquivo_sha256 = f.arquivo_sha256, desde = f.desde, observacao = f.observacao,
      atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = f.id;
  END IF;
  RETURN f.id;
END $$;
-- Gratificação ou cargo em comissão que terminou
CREATE OR REPLACE FUNCTION pessoal_gratificacao_fim(p_id uuid, p_ate date, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f servidor_funcoes;
BEGIN
  PERFORM _pes_eu(true);
  SELECT * INTO f FROM servidor_funcoes WHERE id = p_id AND especie <> 'chefia' AND ate IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este registro já terminou. Atualize a página.'; END IF;
  IF p_ate IS NULL THEN RAISE EXCEPTION 'pessoal: Diga o último dia.'; END IF;
  IF p_ate < f.desde THEN RAISE EXCEPTION 'pessoal: O último dia é antes do começo.'; END IF;
  UPDATE servidor_funcoes SET ate = p_ate, motivo_fim = _servidor_txt(p_motivo), atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id;
END $$;
-- O caminho do arquivo só sai por aqui, e fica registrado
CREATE OR REPLACE FUNCTION pessoal_arquivo(p_funcao uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f servidor_funcoes; p pes_pessoa;
BEGIN
  SELECT * INTO f FROM servidor_funcoes WHERE id = p_funcao;
  IF f.id IS NOT NULL THEN p := _pes_achar(f.servidor_id); END IF;
  IF p.id IS NULL OR f.arquivo IS NULL OR NOT (_pes_ve(_pes_escopo(auth.uid()), p) OR coalesce(p.usuario_id = auth.uid(), false)) THEN RAISE EXCEPTION 'pessoal: Arquivo não encontrado ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF p.usuario_id IS DISTINCT FROM auth.uid() THEN PERFORM _pes_registrar(p.id, 'arquivo'); END IF;
  RETURN f.arquivo;
END $$;
CREATE OR REPLACE FUNCTION pessoal_pode_arquivo(p_nome text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p pes_pessoa;
BEGIN
  IF p_nome !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$' THEN RETURN false; END IF;
  p := _pes_achar(split_part(p_nome, '/', 1)::uuid);
  RETURN p.id IS NOT NULL AND (_pes_ve(_pes_escopo(auth.uid()), p) OR coalesce(p.usuario_id = auth.uid(), false));
END $$;

-- Saiu: encerra vínculo e gratificações, tira a foto daqui e a chefia deste cadastro. A conta NÃO é desativada: o Super Admin recebe o aviso.
CREATE OR REPLACE FUNCTION pessoal_saiu(p_id uuid, p_dia date, p_motivo text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE x pes_pessoa; v_foto text; v_desde date; v_motivo text := _servidor_txt(p_motivo);
BEGIN
  PERFORM _pes_eu(true);
  x := _pes_garantir(p_id);
  IF p_dia IS NULL OR p_dia > _pes_hoje() THEN RAISE EXCEPTION 'pessoal: Diga o último dia de trabalho, até hoje.'; END IF;
  IF v_motivo IS NULL OR length(v_motivo) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'pessoal: Diga o motivo da saída.'; END IF;
  SELECT desde INTO v_desde FROM servidor_vinculos WHERE servidor_id = x.servidor_id AND ate IS NULL;
  IF p_dia < v_desde THEN RAISE EXCEPTION 'pessoal: O vínculo começou em %, depois desta data.', to_char(v_desde, 'DD/MM/YYYY'); END IF;
  SELECT foto_url INTO v_foto FROM servidores WHERE id = x.servidor_id;
  UPDATE servidor_vinculos SET ate = p_dia, motivo_fim = v_motivo, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE servidor_id = x.servidor_id AND ate IS NULL;
  UPDATE servidor_funcoes SET ate = greatest(p_dia, desde), motivo_fim = 'Saiu da Secretaria', atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE servidor_id = x.servidor_id AND ate IS NULL;
  UPDATE servidores SET ativo = false, chefia = false, foto_url = NULL, foto_autorizada_em = NULL, foto_autorizada_por = NULL, saiu_em = p_dia, saiu_motivo = v_motivo, nome = left(x.nome, 120), funcao = CASE WHEN length(x.funcao) BETWEEN 2 AND 120 THEN x.funcao ELSE funcao END,
    unidade_id = coalesce(x.setores[1], unidade_id), atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = x.servidor_id;
  IF x.conta_ativa THEN
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
    SELECT 'sistema', 'Saiu da Secretaria e a conta continua ativa', x.nome || ' saiu em ' || to_char(p_dia, 'DD/MM/YYYY') || '. Desative a conta em Usuários e, se chefiava algum setor, registre a saída em Estrutura Organizacional.', u.id, auth.uid(), jsonb_build_object('modulo', 'pessoal', 'subtipo', 'pessoal_saiu')
      FROM usuarios u WHERE u.ativo AND u.perfil = 'super_admin' AND u.id IS DISTINCT FROM auth.uid();
  END IF;
  RETURN jsonb_build_object('foto', v_foto, 'conta_ativa', x.conta_ativa);
END $$;
CREATE OR REPLACE FUNCTION pessoal_voltou(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM _pes_eu(true);
  UPDATE servidores SET ativo = true, saiu_em = NULL, saiu_motivo = NULL, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id AND NOT ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Esta pessoa já está na Secretaria. Atualize a página.'; END IF;
END $$;

-- Recriada da 468: quem nasceu da conta não se separa dela
CREATE OR REPLACE FUNCTION servidor_conta(p_id uuid, p_usuario uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s servidores;
BEGIN
  PERFORM _servidor_so_admin();
  SELECT * INTO s FROM servidores WHERE id = p_id AND ativo FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'servidores: Esta pessoa não está mais no cadastro. Atualize a página.'; END IF;
  IF s.id = s.usuario_id THEN RAISE EXCEPTION 'servidores: Esta ficha nasceu da conta e não se separa dela.'; END IF;
  IF p_usuario IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = p_usuario AND ativo) THEN RAISE EXCEPTION 'servidores: Esta conta não está ativa.'; END IF;
  IF EXISTS (SELECT 1 FROM servidores WHERE usuario_id = p_usuario AND id <> p_id) THEN RAISE EXCEPTION 'servidores: Esta conta já tem ficha no quadro. Se for a mesma pessoa, marque uma das duas como saída, com o motivo "cadastro repetido".'; END IF;
  IF p_usuario IS NULL AND s.unidade_id IS NULL THEN RAISE EXCEPTION 'servidores: Diga o setor da pessoa antes de desligar a conta.'; END IF;
  UPDATE servidores SET usuario_id = p_usuario, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = p_id;
END $$;

-- A planilha inteira ou nada. Linha: { id, nome, funcao, unidade_id, chefia, cpf, vinculo: { tipo, desde, previsto_ate, posto_id, dados } }.
-- Vínculo do mesmo tipo é completado, sem apagar o que já havia; vínculo de outro tipo se muda na ficha, que pede a data.
CREATE OR REPLACE FUNCTION pessoal_importar(p_linhas jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; x pes_pessoa; v servidor_vinculos; v_id uuid; v_novos int := 0; v_muda int := 0; v_vinc int := 0;
BEGIN
  PERFORM _pes_eu(true);
  IF jsonb_typeof(p_linhas) IS DISTINCT FROM 'array' OR jsonb_array_length(p_linhas) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'pessoal: Envie de 1 a 1.000 pessoas por vez.'; END IF;
  -- quem deixa de chefiar vem antes, senão a troca de chefia na mesma planilha seria recusada
  FOR l IN SELECT z FROM jsonb_array_elements(p_linhas) z ORDER BY coalesce((z->>'chefia')::boolean, false) LOOP
    v_id := nullif(l->>'id', '')::uuid;
    IF v_id IS NULL THEN SELECT id INTO v_id FROM servidores WHERE ativo AND unidade_id = nullif(l->>'unidade_id', '')::uuid AND _servidor_chave(nome) = _servidor_chave(l->>'nome') ORDER BY criado_em LIMIT 1; END IF;
    IF v_id IS NULL THEN v_novos := v_novos + 1; v_id := _servidor_gravar(l - 'id');
    ELSE
      v_muda := v_muda + 1; x := _pes_garantir(v_id); v_id := x.servidor_id;
      IF NOT x.conta_ativa THEN PERFORM _servidor_gravar(l || jsonb_build_object('id', v_id)); END IF;
    END IF;
    IF nullif(l->>'cpf', '') IS NOT NULL THEN PERFORM _pes_gravar_cpf(v_id, l->>'cpf'); END IF;
    IF nullif(l->'vinculo'->>'tipo', '') IS NOT NULL THEN
      SELECT * INTO v FROM servidor_vinculos WHERE servidor_id = v_id AND ate IS NULL;
      IF v.id IS NOT NULL AND v.tipo <> l->'vinculo'->>'tipo' THEN RAISE EXCEPTION 'pessoal: % já tem outro vínculo. Mude pela ficha, com a data.', l->>'nome'; END IF;
      PERFORM pessoal_vinculo(jsonb_build_object('servidor', v_id, 'id', v.id, 'tipo', l->'vinculo'->>'tipo', 'desde', coalesce(nullif(l->'vinculo'->>'desde', ''), v.desde::text), 'previsto_ate', coalesce(nullif(l->'vinculo'->>'previsto_ate', ''), v.previsto_ate::text),
        'posto_id', coalesce(nullif(l->'vinculo'->>'posto_id', ''), v.posto_id::text), 'dados', coalesce(v.dados, '{}') || coalesce(l->'vinculo'->'dados', '{}'), 'observacao', v.observacao));
      v_vinc := v_vinc + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('novos', v_novos, 'atualizados', v_muda, 'vinculos', v_vinc);
END $$;

-- Só o Super Admin escolhe quem cuida: no máximo duas pessoas, do setor dono do módulo
CREATE OR REPLACE FUNCTION pessoal_cadastrador(p_usuario uuid, p_cuida boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(is_super_admin(), false) THEN RAISE EXCEPTION 'pessoal: Só o Super Admin escolhe quem cuida do Quadro de pessoal.' USING ERRCODE = '42501'; END IF;
  LOCK TABLE pessoal_cadastradores IN SHARE ROW EXCLUSIVE MODE;
  IF NOT p_cuida THEN
    UPDATE pessoal_cadastradores SET tirado_em = now(), tirado_por = auth.uid() WHERE usuario_id = p_usuario AND tirado_em IS NULL;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM pessoal_cadastradores WHERE usuario_id = p_usuario AND tirado_em IS NULL) THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = p_usuario AND u.ativo AND EXISTS (SELECT 1 FROM usuario_unidades(u.id) x WHERE x.unidade_org_id = ANY (_pes_dona()))) THEN
    RAISE EXCEPTION 'pessoal: A pessoa precisa ter conta ativa e trabalhar no setor que cuida do pessoal. Confira a lotação em Estrutura Organizacional.'; END IF;
  IF (SELECT count(*) FROM pessoal_cadastradores WHERE tirado_em IS NULL) >= 2 THEN RAISE EXCEPTION 'pessoal: Já são duas pessoas. Tire uma antes.'; END IF;
  INSERT INTO pessoal_cadastradores (usuario_id, por) VALUES (p_usuario, auth.uid());
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  VALUES ('sistema', 'Você agora cuida do Quadro de pessoal', 'Pode cadastrar e corrigir as fichas de todos. São dados pessoais: cada ficha aberta fica registrada.', p_usuario, auth.uid(), jsonb_build_object('modulo', 'pessoal', 'subtipo', 'pessoal_cuida'));
END $$;

-- A tabela de cargos e faixas. p: { desde, fonte, conferido, linhas: [{ codigo, especie, grupo, valor }] }. Mesma data corrige; data nova é reajuste, e o valor de antes fica.
CREATE OR REPLACE FUNCTION pessoal_simbolos(p jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; s servidor_simbolos; v_cod text; v_val numeric; v_desde date := _pes_data(p->>'desde', 'Valem desde'); v_fonte text := _servidor_txt(p->>'fonte'); v_ok boolean := coalesce((p->>'conferido')::boolean, false); n int := 0;
BEGIN
  PERFORM _pes_eu(true);
  IF v_desde IS NULL THEN RAISE EXCEPTION 'pessoal: Diga desde quando os valores valem.'; END IF;
  IF length(v_fonte) > 160 THEN RAISE EXCEPTION 'pessoal: O nome da lei passa de 160 letras.'; END IF;
  IF v_ok AND v_fonte IS NULL THEN RAISE EXCEPTION 'pessoal: Diga em qual lei ou decreto você conferiu.'; END IF;
  FOR l IN SELECT z FROM jsonb_array_elements(coalesce(p->'linhas', '[]')) z LOOP
    v_cod := upper(regexp_replace(coalesce(l->>'codigo', ''), '\s', '', 'g')); v_val := _pes_valor(l->>'valor', v_cod);
    IF v_cod !~ '^[A-Z]{2,8}(-\d{1,2})?$' THEN RAISE EXCEPTION 'pessoal: Confira o símbolo "%". O formato é CDAS-1.', v_cod; END IF;
    s := _pes_simbolo(v_cod, v_desde);
    IF s.codigo IS NULL AND (l->>'especie' IS NULL OR l->>'especie' NOT IN ('comissao', 'efetivo') OR _servidor_txt(l->>'grupo') IS NULL) THEN RAISE EXCEPTION 'pessoal: Diga o nome de % e se é cargo em comissão ou de efetivo.', v_cod; END IF;
    INSERT INTO servidor_simbolos (codigo, desde, especie, grupo, valor, quem_concede, uso, nota, fonte, conferido, ordem, atualizado_por)
    VALUES (v_cod, v_desde, coalesce(s.especie, l->>'especie'), left(coalesce(s.grupo, _servidor_txt(l->>'grupo')), 120), v_val, s.quem_concede, s.uso, CASE WHEN NOT v_ok THEN s.nota END, v_fonte, v_ok, coalesce(s.ordem, 900), auth.uid())
    ON CONFLICT (codigo, desde) DO UPDATE SET valor = EXCLUDED.valor, nota = EXCLUDED.nota, fonte = EXCLUDED.fonte, conferido = EXCLUDED.conferido, atualizado_em = clock_timestamp(), atualizado_por = auth.uid();
    n := n + 1;
  END LOOP;
  IF n = 0 THEN RAISE EXCEPTION 'pessoal: Nenhum valor para gravar.'; END IF;
  RETURN n;
END $$;

-- ── Contratos e postos: só para quem vê todos ───────────────
CREATE OR REPLACE FUNCTION pessoal_contratos() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_eu();
BEGIN
  IF NOT e.tudo THEN RETURN '[]'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'empresa', c.empresa, 'cnpj', c.cnpj, 'numero', c.numero, 'objeto', c.objeto, 'processo', c.processo, 'fonte', c.fonte, 'valor_global', c.valor_global, 'valor_mensal', c.valor_mensal, 'inicio', c.inicio, 'fim', c.fim, 'encerrado_em', c.encerrado_em, 'observacao', c.observacao,
      'postos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'jornada', p.jornada, 'quantidade', p.quantidade, 'ativo', p.ativo, 'salario', x.salario, 'custo', x.custo, 'valor_desde', x.desde,
          'valores', (SELECT coalesce(jsonb_agg(jsonb_build_object('salario', v.salario, 'custo', v.custo, 'desde', v.desde, 'motivo', v.motivo, 'anulado', v.anulado_em IS NOT NULL) ORDER BY v.desde DESC, v.criado_em DESC), '[]') FROM terc_posto_valores v WHERE v.posto_id = p.id),
          'gente', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'setores', to_jsonb(g.setores)) ORDER BY g.nome), '[]') FROM servidor_vinculos k JOIN _pes_pessoas() g ON g.servidor_id = k.servidor_id WHERE k.posto_id = p.id AND k.ate IS NULL)) ORDER BY p.nome, p.jornada), '[]')
        FROM terc_postos p LEFT JOIN LATERAL _terc_valor(p.id, _pes_hoje()) x ON true WHERE p.contrato_id = c.id)) ORDER BY c.empresa, c.numero), '[]')
    FROM terc_contratos c);
END $$;
CREATE OR REPLACE FUNCTION pessoal_contrato(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c terc_contratos; v_id uuid := nullif(p->>'id', '')::uuid;
BEGIN
  PERFORM _pes_eu(true);
  IF v_id IS NOT NULL THEN
    SELECT * INTO c FROM terc_contratos WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este contrato não está mais no cadastro. Atualize a página.'; END IF;
  END IF;
  IF p ? 'empresa' THEN c.empresa := _servidor_txt(p->>'empresa'); END IF;
  IF p ? 'numero' THEN c.numero := _servidor_txt(p->>'numero'); END IF;
  IF p ? 'cnpj' THEN c.cnpj := nullif(regexp_replace(coalesce(p->>'cnpj', ''), '\D', '', 'g'), ''); END IF;
  IF p ? 'objeto' THEN c.objeto := _servidor_txt(p->>'objeto'); END IF;
  IF p ? 'processo' THEN c.processo := _servidor_txt(p->>'processo'); END IF;
  IF p ? 'fonte' THEN c.fonte := _servidor_txt(p->>'fonte'); END IF;
  IF p ? 'valor_global' THEN c.valor_global := _pes_valor(p->>'valor_global', 'Valor global', 1000000000); END IF;
  IF p ? 'valor_mensal' THEN c.valor_mensal := _pes_valor(p->>'valor_mensal', 'Valor mensal', 1000000000); END IF;
  IF p ? 'inicio' THEN c.inicio := _pes_data(p->>'inicio', 'Início'); END IF;
  IF p ? 'fim' THEN c.fim := _pes_data(p->>'fim', 'Fim'); END IF;
  IF p ? 'encerrado_em' THEN c.encerrado_em := _pes_data(p->>'encerrado_em', 'Último dia'); END IF;
  IF p ? 'observacao' THEN c.observacao := _servidor_txt(p->>'observacao'); END IF;
  IF c.empresa IS NULL OR length(c.empresa) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'pessoal: Diga o nome da empresa.'; END IF;
  IF c.numero IS NULL OR length(c.numero) > 40 THEN RAISE EXCEPTION 'pessoal: Diga o número do contrato.'; END IF;
  IF length(c.cnpj) <> 14 THEN RAISE EXCEPTION 'pessoal: O CNPJ tem 14 números.'; END IF;
  IF c.fim < c.inicio THEN RAISE EXCEPTION 'pessoal: O fim do contrato é antes do início.'; END IF;
  IF length(c.objeto) > 400 OR length(c.observacao) > 400 OR length(c.processo) > 60 OR length(c.fonte) > 80 THEN RAISE EXCEPTION 'pessoal: Um dos textos está comprido demais.'; END IF;
  IF EXISTS (SELECT 1 FROM terc_contratos z WHERE _servidor_chave(z.empresa) = _servidor_chave(c.empresa) AND _terc_numero(z.numero) = _terc_numero(c.numero) AND z.id IS DISTINCT FROM v_id) THEN RAISE EXCEPTION 'pessoal: O contrato % da % já está cadastrado.', c.numero, c.empresa; END IF;
  IF v_id IS NULL THEN
    INSERT INTO terc_contratos (empresa, cnpj, numero, objeto, processo, fonte, valor_global, valor_mensal, inicio, fim, encerrado_em, observacao, criado_por, atualizado_por) VALUES (c.empresa, c.cnpj, c.numero, c.objeto, c.processo, c.fonte, c.valor_global, c.valor_mensal, c.inicio, c.fim, c.encerrado_em, c.observacao, auth.uid(), auth.uid()) RETURNING id INTO v_id;
  ELSE
    UPDATE terc_contratos SET empresa = c.empresa, cnpj = c.cnpj, numero = c.numero, objeto = c.objeto, processo = c.processo, fonte = c.fonte, valor_global = c.valor_global, valor_mensal = c.valor_mensal, inicio = c.inicio, fim = c.fim, encerrado_em = c.encerrado_em, observacao = c.observacao, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v_id;
  END IF;
  RETURN v_id;
END $$;
-- Valor com data. Mesma data de um valor que já existe = correção: pede o motivo, e o errado fica guardado.
CREATE OR REPLACE FUNCTION pessoal_posto_valor(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_posto uuid := (p->>'posto')::uuid; v_desde date := _pes_data(p->>'desde', 'Desde'); v_sal numeric := _pes_valor(p->>'salario', 'Salário'); v_cus numeric := _pes_valor(p->>'custo', 'Custo para a SEMA'); v_motivo text := _servidor_txt(p->>'motivo');
BEGIN
  PERFORM _pes_eu(true);
  PERFORM 1 FROM terc_postos WHERE id = v_posto FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este posto não está mais no contrato. Atualize a página.'; END IF;
  IF v_desde IS NULL THEN RAISE EXCEPTION 'pessoal: Diga desde quando valem o salário e o custo.'; END IF;
  IF v_sal IS NULL AND v_cus IS NULL THEN RAISE EXCEPTION 'pessoal: Informe o salário ou o custo.'; END IF;
  IF EXISTS (SELECT 1 FROM terc_posto_valores WHERE posto_id = v_posto AND desde = v_desde AND anulado_em IS NULL) THEN
    IF v_motivo IS NULL OR length(v_motivo) < 5 THEN RAISE EXCEPTION 'pessoal: Já há um valor desde %. Para corrigir, diga o motivo.', to_char(v_desde, 'DD/MM/YYYY'); END IF;
    UPDATE terc_posto_valores SET anulado_em = now(), anulado_por = auth.uid() WHERE posto_id = v_posto AND desde = v_desde AND anulado_em IS NULL;
  END IF;
  INSERT INTO terc_posto_valores (posto_id, salario, custo, desde, motivo, criado_por) VALUES (v_posto, v_sal, v_cus, v_desde, left(v_motivo, 300), auth.uid());
END $$;
CREATE OR REPLACE FUNCTION pessoal_posto(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q terc_postos; v_id uuid := nullif(p->>'id', '')::uuid;
BEGIN
  PERFORM _pes_eu(true);
  IF v_id IS NOT NULL THEN
    SELECT * INTO q FROM terc_postos WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este posto não está mais no contrato. Atualize a página.'; END IF;
  ELSE
    q.contrato_id := (p->>'contrato')::uuid; q.ativo := true;
    PERFORM 1 FROM terc_contratos WHERE id = q.contrato_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'pessoal: Este contrato não está mais no cadastro. Atualize a página.'; END IF;
  END IF;
  IF p ? 'nome' THEN q.nome := _servidor_txt(p->>'nome'); END IF;
  IF p ? 'jornada' THEN q.jornada := _servidor_txt(p->>'jornada'); END IF;
  IF p ? 'quantidade' THEN q.quantidade := (p->>'quantidade')::int; END IF;
  IF p ? 'ativo' THEN q.ativo := (p->>'ativo')::boolean; END IF;
  IF q.nome IS NULL OR length(q.nome) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'pessoal: Diga qual é o posto.'; END IF;
  IF length(q.jornada) > 60 THEN RAISE EXCEPTION 'pessoal: A jornada passa de 60 letras.'; END IF;
  IF q.quantidade IS NULL OR q.quantidade NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'pessoal: Diga quantas pessoas o contrato prevê neste posto, de 1 a 500.'; END IF;
  IF NOT q.ativo AND EXISTS (SELECT 1 FROM servidor_vinculos WHERE posto_id = v_id AND ate IS NULL) THEN RAISE EXCEPTION 'pessoal: Ainda há gente neste posto. Mude o posto delas antes.'; END IF;
  IF q.ativo AND EXISTS (SELECT 1 FROM terc_postos z WHERE z.contrato_id = q.contrato_id AND z.ativo AND _servidor_chave(z.nome) = _servidor_chave(q.nome) AND _servidor_chave(coalesce(z.jornada, '')) = _servidor_chave(coalesce(q.jornada, '')) AND z.id IS DISTINCT FROM v_id) THEN RAISE EXCEPTION 'pessoal: Este contrato já tem o posto %, com a mesma jornada.', q.nome; END IF;
  IF v_id IS NULL THEN
    INSERT INTO terc_postos (contrato_id, nome, jornada, quantidade, criado_por, atualizado_por) VALUES (q.contrato_id, q.nome, q.jornada, q.quantidade, auth.uid(), auth.uid()) RETURNING id INTO v_id;
  ELSE
    UPDATE terc_postos SET nome = q.nome, jornada = q.jornada, quantidade = q.quantidade, ativo = q.ativo, atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v_id;
  END IF;
  IF nullif(p->>'salario', '') IS NOT NULL OR nullif(p->>'custo', '') IS NOT NULL THEN PERFORM pessoal_posto_valor(p || jsonb_build_object('posto', v_id)); END IF;
  RETURN v_id;
END $$;
-- Os contratos de uma planilha, todos ou nenhum: [{ empresa, numero, fonte, valor_global, valor_mensal, inicio, fim, observacao, postos: [{ nome, quantidade, salario, custo }] }].
-- Contrato e posto que já existem são atualizados com o que a planilha traz; o que ela não traz fica como está, e nada é desativado.
CREATE OR REPLACE FUNCTION pessoal_importar_contratos(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l jsonb; q jsonb; c terc_contratos; o terc_postos; v terc_posto_valores; v_id uuid; v_posto uuid; v_desde text; v_novos int := 0; v_postos int := 0;
BEGIN
  PERFORM _pes_eu(true);
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' OR jsonb_array_length(p) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'pessoal: Envie de 1 a 200 contratos por vez.'; END IF;
  FOR l IN SELECT jsonb_strip_nulls(z) FROM jsonb_array_elements(p) z LOOP
    SELECT * INTO c FROM terc_contratos z WHERE _servidor_chave(z.empresa) = _servidor_chave(l->>'empresa') AND _terc_numero(z.numero) = _terc_numero(l->>'numero');
    IF c.id IS NULL THEN v_novos := v_novos + 1; v_id := pessoal_contrato(l - 'id' - 'postos'); ELSE v_id := pessoal_contrato((l - 'postos' - 'empresa' - 'numero') || jsonb_build_object('id', c.id)); END IF;
    FOR q IN SELECT z FROM jsonb_array_elements(coalesce(l->'postos', '[]')) z LOOP
      SELECT * INTO o FROM terc_postos z WHERE z.contrato_id = v_id AND z.ativo AND _servidor_chave(z.nome) = _servidor_chave(q->>'nome') ORDER BY z.jornada IS NOT NULL LIMIT 1;
      v_postos := v_postos + 1;
      v_posto := pessoal_posto(CASE WHEN o.id IS NULL THEN jsonb_build_object('contrato', v_id, 'nome', q->>'nome', 'quantidade', coalesce(q->>'quantidade', '1')) ELSE jsonb_strip_nulls(jsonb_build_object('id', o.id, 'quantidade', q->>'quantidade')) END);
      CONTINUE WHEN nullif(q->>'salario', '') IS NULL AND nullif(q->>'custo', '') IS NULL;
      v_desde := coalesce(nullif(l->>'inicio', ''), _pes_hoje()::text);
      v := _terc_valor(v_posto, _pes_data(v_desde, 'Início'));
      CONTINUE WHEN v.id IS NOT NULL AND v.salario IS NOT DISTINCT FROM coalesce(_pes_valor(q->>'salario', 'Salário'), v.salario) AND v.custo IS NOT DISTINCT FROM coalesce(_pes_valor(q->>'custo', 'Custo'), v.custo);
      PERFORM pessoal_posto_valor(jsonb_build_object('posto', v_posto, 'desde', v_desde, 'salario', coalesce(nullif(q->>'salario', ''), v.salario::text), 'custo', coalesce(nullif(q->>'custo', ''), v.custo::text), 'motivo', 'Planilha de contratos'));
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('contratos', jsonb_array_length(p), 'novos', v_novos, 'postos', v_postos);
END $$;
-- Trocou a empresa e a equipe seguiu. p_postos: { posto de hoje: posto novo }. Cada pessoa ganha um vínculo novo; o antigo fica na ficha.
CREATE OR REPLACE FUNCTION pessoal_trocar_contrato(p_de uuid, p_para uuid, p_desde date, p_postos jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v servidor_vinculos; v_novo uuid; v_motivo text; n int := 0;
BEGIN
  PERFORM _pes_eu(true);
  IF p_desde IS NULL THEN RAISE EXCEPTION 'pessoal: Diga desde quando a equipe está no novo contrato.'; END IF;
  IF p_de = p_para OR NOT EXISTS (SELECT 1 FROM terc_contratos WHERE id = p_para) THEN RAISE EXCEPTION 'pessoal: Escolha o novo contrato.'; END IF;
  SELECT 'Passou para o contrato ' || numero || ', ' || empresa INTO v_motivo FROM terc_contratos WHERE id = p_para;
  FOR v IN SELECT k.* FROM servidor_vinculos k JOIN terc_postos q ON q.id = k.posto_id WHERE q.contrato_id = p_de AND k.ate IS NULL FOR UPDATE OF k LOOP
    v_novo := nullif(p_postos->>(v.posto_id::text), '')::uuid;
    CONTINUE WHEN v_novo IS NULL;   -- posto que a pessoa escolheu não levar
    IF NOT EXISTS (SELECT 1 FROM terc_postos WHERE id = v_novo AND contrato_id = p_para AND ativo) THEN RAISE EXCEPTION 'pessoal: Escolha postos do novo contrato.'; END IF;
    IF v.desde >= p_desde THEN RAISE EXCEPTION 'pessoal: % começou no contrato de hoje em %, depois desta data.', (SELECT nome FROM _pes_pessoas() WHERE servidor_id = v.servidor_id), to_char(v.desde, 'DD/MM/YYYY'); END IF;
    UPDATE servidor_vinculos SET ate = p_desde - 1, motivo_fim = left(v_motivo, 300), atualizado_em = clock_timestamp(), atualizado_por = auth.uid() WHERE id = v.id;
    INSERT INTO servidor_vinculos (servidor_id, tipo, desde, posto_id, dados, observacao, criado_por, atualizado_por) VALUES (v.servidor_id, 'terceirizado', p_desde, v_novo, v.dados, v.observacao, auth.uid(), auth.uid());
    n := n + 1;
  END LOOP;
  IF n = 0 THEN RAISE EXCEPTION 'pessoal: Ninguém para passar. Escolha para que posto vai cada um.'; END IF;
  RETURN n;
END $$;

-- ── Arquivos: bucket fechado, <id da pessoa>/<uuid>, sem troca nem exclusão ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pessoal', 'pessoal', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png']) ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'pessoal_ver') THEN
    CREATE POLICY pessoal_ver ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'pessoal' AND pessoal_pode_arquivo(name));
    CREATE POLICY pessoal_enviar ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'pessoal' AND pessoal_cadastra() AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$');
  END IF;
END $$;
-- as fotos de quem não tem conta: também por quem cuida do quadro
ALTER POLICY servidores_enviar ON storage.objects WITH CHECK (bucket_id = 'servidores' AND pessoal_cadastra());
ALTER POLICY servidores_apagar ON storage.objects USING (bucket_id = 'servidores' AND pessoal_cadastra());

-- ── Menu: o nível do Quadro vem do cargo, não do perfil ─────
CREATE OR REPLACE VIEW minhas_permissoes WITH (security_invoker = on) AS
  SELECT chave, nome, grupo, icone, rota, ordem, respeita_escopo_uc, CASE WHEN chave = 'pessoal' THEN pessoal_nivel() ELSE nivel_efetivo(auth.uid(), chave) END AS nivel FROM modulos m WHERE ativo;

-- ── O que estava aberto a qualquer conta ────────────────────
-- Símbolo e portaria passam a morar só aqui. As colunas continuam, vazias: a tela e a visão `cargos_atuais` ainda as leem.
INSERT INTO servidor_cargo_simbolos (unidade_id, simbolo) SELECT DISTINCT ON (unidade_org_id) unidade_org_id, btrim(simbolo) FROM cargos WHERE nullif(btrim(simbolo), '') IS NOT NULL ORDER BY unidade_org_id, ativo DESC ON CONFLICT DO NOTHING;
INSERT INTO servidores (id, nome, usuario_id) SELECT DISTINCT u.id, left(u.nome_completo, 120), u.id FROM cargo_ocupacoes o JOIN usuarios u ON u.id = o.usuario_id AND u.ativo WHERE nullif(btrim(o.portaria), '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM servidores s WHERE s.usuario_id = u.id OR s.id = u.id);
INSERT INTO servidor_funcoes (servidor_id, especie, unidade_id, ocupacao_id, portaria, desde, ate)
SELECT s.id, 'chefia', c.unidade_org_id, o.id, left(btrim(o.portaria), 80), o.data_inicio, CASE WHEN o.data_fim < _pes_hoje() THEN o.data_fim END FROM cargo_ocupacoes o JOIN cargos c ON c.id = o.cargo_id JOIN servidores s ON s.usuario_id = o.usuario_id WHERE length(btrim(o.portaria)) > 1;
UPDATE cargos SET simbolo = NULL WHERE simbolo IS NOT NULL;
UPDATE cargo_ocupacoes SET portaria = NULL WHERE portaria IS NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cargos_simbolo_no_quadro') THEN ALTER TABLE cargos ADD CONSTRAINT cargos_simbolo_no_quadro CHECK (simbolo IS NULL); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cargo_ocupacoes_portaria_no_quadro') THEN ALTER TABLE cargo_ocupacoes ADD CONSTRAINT cargo_ocupacoes_portaria_no_quadro CHECK (portaria IS NULL); END IF;
END $$;
COMMENT ON COLUMN cargos.simbolo IS 'Sempre vazio desde a 482: fica no Quadro de pessoal (servidor_funcoes.simbolo), que é fechado.';
COMMENT ON COLUMN cargo_ocupacoes.portaria IS 'Sempre vazio desde a 482: fica no Quadro de pessoal (servidor_funcoes), que é fechado.';

-- A lista da antiga tela Equipe: quem bate com uma conta só entra no quadro com o vínculo; a tabela fecha.
DO $$ BEGIN
  IF to_regclass('public.equipe_servidores') IS NULL THEN RETURN; END IF;
  CREATE TEMP TABLE _eq ON COMMIT DROP AS
    SELECT u.id AS usuario_id, min(u.nome_completo) AS nome, min(e.cargo) AS cargo, min(e.matricula::text) AS matricula, min(e.tipo_vinculo) AS tipo, min(e.data_entrada) AS desde
      FROM equipe_servidores e JOIN usuarios u ON u.ativo AND _servidor_chave(u.nome_completo) = _servidor_chave(e.nome)
     WHERE e.ativo AND e.data_saida IS NULL AND lower(e.tipo_vinculo) IN ('efetivo', 'comissionado') GROUP BY u.id HAVING count(*) = 1;
  INSERT INTO servidores (id, nome, usuario_id) SELECT q.usuario_id, left(q.nome, 120), q.usuario_id FROM _eq q WHERE NOT EXISTS (SELECT 1 FROM servidores s WHERE s.usuario_id = q.usuario_id OR s.id = q.usuario_id);
  INSERT INTO servidor_vinculos (servidor_id, tipo, desde, dados)
  SELECT s.id, lower(q.tipo), q.desde, jsonb_strip_nulls(jsonb_build_object('cargo', left(_servidor_txt(q.cargo), 160), 'matricula', CASE WHEN lower(q.tipo) = 'efetivo' THEN left(_servidor_txt(q.matricula), 160) END))
    FROM _eq q JOIN servidores s ON s.usuario_id = q.usuario_id WHERE NOT EXISTS (SELECT 1 FROM servidor_vinculos v WHERE v.servidor_id = s.id);
  DROP POLICY IF EXISTS equipe_select ON equipe_servidores;
  DROP POLICY IF EXISTS equipe_modify ON equipe_servidores;
  REVOKE ALL ON equipe_servidores FROM PUBLIC, anon, authenticated;
  COMMENT ON TABLE equipe_servidores IS 'Lista da antiga tela Equipe, sem uso. Fechada na 482: o vínculo mora em servidor_vinculos.';
END $$;

-- ── Ajustes em quem lia `servidores` ────────────────────────
-- Agora há linha também para quem tem conta: "sem setor" e "já cadastrou alguém sem conta" olham para isso.
DO $$ DECLARE r record; f record; d text; n int; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('organograma_dados', 'FROM servidores v WHERE v.usuario_id = p.id AND v.ativo)', 'FROM servidores v WHERE v.usuario_id = p.id AND v.ativo AND v.unidade_id IS NOT NULL)'),
    ('_rot_conta', 'FROM servidores WHERE ativo)', 'FROM servidores WHERE ativo AND usuario_id IS NULL)')) z(funcao, de, para) LOOP
    FOR f IN SELECT oid FROM pg_proc WHERE proname = r.funcao AND pronamespace = 'public'::regnamespace LOOP
      d := pg_get_functiondef(f.oid);
      CONTINUE WHEN position(r.para IN d) > 0;
      n := (length(d) - length(replace(d, r.de, ''))) / length(r.de);
      IF n <> 1 THEN RAISE EXCEPTION '482: esperava achar o trecho uma vez em %, achei %', r.funcao, n; END IF;
      EXECUTE replace(d, r.de, r.para);
    END LOOP;
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS servidor_salvar(jsonb);
DROP FUNCTION IF EXISTS servidores_importar(jsonb);
DROP FUNCTION IF EXISTS servidor_ativo(uuid, boolean);

-- ── Permissões ──────────────────────────────────────────────
DO $$ DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS nome, p.proname LIKE 'pessoal\_%' AS aberta FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND (p.proname LIKE 'pessoal\_%' OR p.proname LIKE '\_pes\_%' OR p.proname LIKE '\_terc\_%' OR p.proname IN ('_servidor_so_admin', '_servidor_gravar')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.nome);
    IF f.aberta THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.nome); END IF;
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe, dado_sensivel, dado_de_menor, alto_risco,
  compartilhamento, ativo, retencao_criterio, observacoes)
SELECT 'TRAT-035', 'Quadro de pessoal: vínculo, chefia, gratificação e contrato', 'pessoal', ARRAY['servidores', 'servidor_cpf', 'servidor_vinculos', 'servidor_funcoes', 'terc_contratos', 'terc_postos', 'terc_posto_valores', 'pessoal_cadastradores', 'pessoal_acessos'],
  'Saber quem trabalha na Secretaria, com que vínculo, por qual ato e por qual contrato, para gerir pessoas e fiscalizar os contratos de terceirização.', 'obrigacao_legal', 'Art. 7º, II e III, com o art. 23: gestão de pessoal e fiscalização de contratos pela administração pública.',
  ARRAY['servidores efetivos e comissionados', 'terceirizados', 'cedidos', 'temporários', 'estagiários', 'bolsistas e consultores'], ARRAY['nome', 'CPF', 'função', 'setor', 'foto (opcional)', 'vínculo e datas', 'cargo e matrícula', 'símbolo e gratificação', 'portaria e ato de nomeação', 'empresa, salário e custo do posto (terceirizado)', 'bolsa (estagiário e bolsista)'],
  'coleta_terceiro', 'Cadastro ou planilha enviados pela gestão de pessoas. A própria pessoa vê a ficha dela em Meus dados.', false, false, false,
  'Uso interno: Super Admin, secretário e adjunto, diretores (a própria diretoria; o da administração, todos) e até duas pessoas da gestão de pessoas. Cada ficha aberta fica registrada. Operadores: Supabase e Vercel.', true,
  'Enquanto durar o vínculo. O prazo de guarda depois da saída ainda será definido com a gestão de pessoas e o Jurídico.',
  'Migration 482. CPF em tabela própria, mostrado só em parte e fora da trilha de auditoria. Salário de efetivo e de comissionado não é registrado. Organograma e PDF não mostram nada disto.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-035');
UPDATE lgpd_tratamentos SET observacoes = 'Migrations 468 e 482. O organograma mostra só nome, função, setor e foto. O vínculo e o CPF, desde a 482, estão no TRAT-035, com acesso próprio. Fotos em bucket privado.', atualizado_em = now() WHERE codigo = 'TRAT-033';
