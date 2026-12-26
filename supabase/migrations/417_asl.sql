-- 417 (aplicada em produção com o nome 413_asl; renumerada porque a 413 já era de outra entrega) — ASL Fase 2: demandas da SEMA no POA 3 (grupo Projetos do menu)
--
-- A base é a planilha de execução que sai do Monday. O navegador lê o arquivo
-- (js/asl.js), guarda só as demandas da SEMA Acre e manda para
-- asl_planilha_enviar(). As contas são feitas na leitura, nunca gravadas.
--
-- REPOSITÓRIO PÚBLICO: aqui vai só a estrutura. Planilha, nomes de demanda,
-- fornecedor, valor e pendência entram pela tela ou por carga direta no banco —
-- nunca em migration, fixture ou script versionado.
--
-- Acesso igual ao do Fundo Amazônia: grupo próprio no catálogo, sem padrão de
-- grupo. Quem não está na lista abaixo fica sem acesso até ser liberado.

INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('asl', 'ASL Fase 2', 'ASL', 'asl', '../pages/asl.html', 11, true)
ON CONFLICT (chave) DO NOTHING;

INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT v.perfil::perfil_usuario, m.id, v.nivel::nivel_acesso
  FROM modulos m
 CROSS JOIN (VALUES ('super_admin', 'editar'), ('diretor', 'editar'), ('secretario', 'visualizar')) AS v(perfil, nivel)
 WHERE m.chave = 'asl'
ON CONFLICT (perfil, modulo_id) DO NOTHING;

-- ── Tabelas ─────────────────────────────────────────────────
-- Em uso = a de `usada_em` mais recente. Voltar à anterior só atualiza essa
-- data: nenhuma planilha se perde.
CREATE TABLE IF NOT EXISTS asl_planilhas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome        text NOT NULL,
  demandas    jsonb NOT NULL CHECK (jsonb_typeof(demandas) = 'array'),
  enviada_por uuid DEFAULT auth.uid(),
  enviada_em  timestamptz NOT NULL DEFAULT now(),
  usada_por   uuid DEFAULT auth.uid(),
  usada_em    timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_asl_planilhas_uso ON asl_planilhas (usada_em DESC);

-- Nome curto da demanda; sem ele a tela usa o da planilha.
CREATE TABLE IF NOT EXISTS asl_nomes (
  codigo text PRIMARY KEY CHECK (codigo ~ '^[0-9]{4}$'),
  nome   text NOT NULL
);

CREATE TABLE IF NOT EXISTS asl_pendencias (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  acao          text NOT NULL CHECK (btrim(acao) <> '' AND length(acao) <= 160),
  com_quem      text CHECK (length(com_quem) <= 80),
  demanda       text CHECK (demanda ~ '^[0-9]{4}$'),
  prazo         date,
  valor         numeric(14,2) CHECK (valor >= 0),
  obs           text CHECK (length(obs) <= 1000),
  feito         boolean NOT NULL DEFAULT false,
  excluida_em   timestamptz,          -- excluir = sair da tela; a linha fica
  criado_por    uuid DEFAULT auth.uid(),
  criado_em     timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- ── RLS ─────────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['asl_planilhas', 'asl_nomes', 'asl_pendencias'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON %I TO authenticated', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (pode_ver(''asl''))', t || '_ver', t);
  END LOOP;
END $$;
-- Planilha só entra pelas funções; pendência é editada direto pela tela.
GRANT INSERT (acao, com_quem, demanda, prazo, valor, obs) ON asl_pendencias TO authenticated;
GRANT UPDATE (acao, com_quem, demanda, prazo, valor, obs, feito, excluida_em) ON asl_pendencias TO authenticated;
CREATE POLICY asl_pendencias_ins ON asl_pendencias FOR INSERT TO authenticated WITH CHECK (pode_editar('asl'));
CREATE POLICY asl_pendencias_upd ON asl_pendencias FOR UPDATE TO authenticated USING (pode_editar('asl')) WITH CHECK (pode_editar('asl'));

CREATE OR REPLACE TRIGGER trg_asl_pendencias_touch BEFORE UPDATE ON asl_pendencias
  FOR EACH ROW EXECUTE FUNCTION touch_atualizado_em();
CREATE OR REPLACE TRIGGER trg_trilha_asl_pendencias AFTER INSERT OR UPDATE ON asl_pendencias
  FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('id');

-- ── Leitura: uma chamada com tudo o que a tela usa ──────────
CREATE OR REPLACE FUNCTION asl_dados()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(pode_ver('asl'), false) THEN
    RAISE EXCEPTION 'asl: sem acesso' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'pode_editar', coalesce(pode_editar('asl'), false),
    'planilha',   (SELECT jsonb_build_object('id', p.id, 'nome', p.nome, 'enviada_em', p.enviada_em, 'demandas', p.demandas)
                     FROM asl_planilhas p ORDER BY p.usada_em DESC LIMIT 1),
    'anterior',   (SELECT jsonb_build_object('id', p.id, 'nome', p.nome, 'enviada_em', p.enviada_em)
                     FROM asl_planilhas p ORDER BY p.usada_em DESC OFFSET 1 LIMIT 1),
    'nomes',      (SELECT coalesce(jsonb_object_agg(n.codigo, n.nome), '{}') FROM asl_nomes n),
    'pendencias', (SELECT coalesce(jsonb_agg(to_jsonb(x) - 'criado_por' - 'excluida_em' ORDER BY x.criado_em), '[]')
                     FROM asl_pendencias x WHERE x.excluida_em IS NULL)
  );
END $$;

-- p = { nome, demandas: [{ c, nome, atividade, planejado, realizado, linha, inicio, fim, situacao, docs, espera, itens }] }
CREATE OR REPLACE FUNCTION asl_planilha_enviar(p jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_d  jsonb := p->'demandas';
  v_id uuid;
BEGIN
  IF NOT coalesce(pode_editar('asl'), false) THEN
    RAISE EXCEPTION 'asl: sem permissão para atualizar a planilha' USING ERRCODE = '42501';
  END IF;
  IF btrim(coalesce(p->>'nome', '')) = '' OR jsonb_typeof(v_d) IS DISTINCT FROM 'array' OR length(v_d::text) > 3000000 THEN
    RAISE EXCEPTION 'asl: planilha sem demandas da SEMA Acre' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_d) = 0 OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(v_d) x
        WHERE coalesce(x->>'c', '') !~ '^[0-9]{4}$'
           OR jsonb_typeof(x->'planejado') IS DISTINCT FROM 'number' OR jsonb_typeof(x->'realizado') IS DISTINCT FROM 'number'
           OR jsonb_typeof(x->'itens') IS DISTINCT FROM 'array' OR jsonb_typeof(x->'docs') IS DISTINCT FROM 'array')
     OR (SELECT count(*) <> count(DISTINCT x->>'c') FROM jsonb_array_elements(v_d) x) THEN
    RAISE EXCEPTION 'asl: planilha com demanda sem código, sem valor ou repetida' USING ERRCODE = '22023';
  END IF;
  INSERT INTO asl_planilhas (nome, demandas) VALUES (left(btrim(p->>'nome'), 200), v_d) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION asl_planilha_usar(p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT coalesce(pode_editar('asl'), false) THEN
    RAISE EXCEPTION 'asl: sem permissão para trocar a planilha' USING ERRCODE = '42501';
  END IF;
  UPDATE asl_planilhas SET usada_em = clock_timestamp(), usada_por = auth.uid() WHERE id = p_id RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'asl: planilha não encontrada' USING ERRCODE = '22023'; END IF;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION asl_dados(), asl_planilha_enviar(jsonb), asl_planilha_usar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION asl_dados(), asl_planilha_enviar(jsonb), asl_planilha_usar(uuid) TO authenticated;

-- ── ROPA ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, origem, origem_detalhe, tabelas, base_legal, base_legal_detalhe,
  finalidade, categorias_dados, categorias_titulares, compartilhamento, retencao_criterio, dado_sensivel, dado_de_menor,
  alto_risco, transferencia_internacional, observacoes, ativo)
SELECT 'TRAT-025', 'Execução do ASL Fase 2', 'nucleo', origem,
  'Planilha de execução do POA enviada pela FGV, com as demandas da SEMA Acre.',
  ARRAY['asl_planilhas', 'asl_pendencias'], base_legal, base_legal_detalhe,
  'Acompanhar a execução física e financeira das demandas da SEMA no projeto.',
  ARRAY['nome de fornecedor ou beneficiário de reembolso e diária', 'valor pago', 'com quem está cada pendência'],
  ARRAY['fornecedores pessoa física', 'servidores e colaboradores do projeto'],
  'Uso interno: só quem tem o módulo ASL liberado.',
  'Prazo de guarda da prestação de contas do projeto.',
  false, false, false, false, 'Migration 417.', true
FROM lgpd_tratamentos
WHERE codigo = 'TRAT-024' AND NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-025');
