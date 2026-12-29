-- 462 — Organograma da SEMA em vigor (29/12/2026, decisões do dono): 85 caixas, das quais 24 já tinham setor cadastrado.
-- Setor que mudou de nome é o MESMO registro, renomeado: chefia, lotação, telas e histórico continuam nele, e o nome antigo fica em `anteriores` (461).
--   · diretorias, CIGMA e assessorias ligadas direto à Secretaria (não ao Gabinete do Adjunto), como já era;
--   · Mogno, Liberdade e Gregório viram um núcleo só (NUFERG); cada UC continua com o próprio gestor (unidades_conservacao.gestor_id);
--   · a Divisão de Bioeconomia vira a DIPBIO, no DEFBIO; a UGAI do Antimary não está no organograma e fica na DIGAIS;
--   · colegiados, fundo e secretarias-executivas entram com tipo próprio e nunca contam como setor (461).
-- Precisa da 460 já gravada. Rodar de novo não muda nada.

-- ── O cargo de chefia que nasce com o setor ─────────────────────────
-- Coordenadoria e centro valem como departamento: quem chefia a Biodiversidade e o CIGMA mantém o acesso que tinha.
CREATE OR REPLACE FUNCTION _nivel_cargo(p_tipo tipo_unidade_org) RETURNS nivel_hierarquico
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE p_tipo::text
    WHEN 'secretaria' THEN 'secretario' WHEN 'gabinete' THEN 'secretario' WHEN 'diretoria' THEN 'diretor'
    WHEN 'departamento' THEN 'chefe_deuc' WHEN 'coordenacao' THEN 'chefe_deuc' WHEN 'centro' THEN 'chefe_deuc'
    WHEN 'divisao' THEN 'coordenador' WHEN 'assessoria' THEN 'coordenador'
    WHEN 'nucleo' THEN 'gestor_uc' ELSE 'analista_uc' END::nivel_hierarquico
$$;
CREATE OR REPLACE FUNCTION _prefixo_cargo(p_tipo tipo_unidade_org) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE p_tipo::text
    WHEN 'secretaria' THEN 'Secretário(a) da' WHEN 'gabinete' THEN 'Responsável pelo' WHEN 'diretoria' THEN 'Diretor(a) da' WHEN 'centro' THEN 'Coordenador(a) do'
    WHEN 'departamento' THEN 'Chefe do' WHEN 'coordenacao' THEN 'Coordenador(a) da' WHEN 'assessoria' THEN 'Chefe da' WHEN 'divisao' THEN 'Chefe da'
    WHEN 'setorial' THEN 'Chefe do' WHEN 'nucleo' THEN 'Gestor(a) do' WHEN 'setor' THEN 'Chefe do Setor' ELSE 'Responsável por' END
$$;

-- ── Núcleo que nasce com a UC estadual ──────────────────────────────
-- Fica no DEUC. Núcleo do organograma (NUPEC, NUFERG…) não é renomeado junto com a UC, nem desativado enquanto cuidar de outra.
CREATE OR REPLACE FUNCTION criar_nucleo_uc() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_pai uuid;
BEGIN
  IF NEW.esfera <> 'estadual' OR NEW.unidade_org_id IS NOT NULL THEN RETURN NEW; END IF;
  SELECT id INTO v_pai FROM unidades_organizacionais WHERE sigla = 'DEUC' AND ativo;
  IF v_pai IS NULL THEN RETURN NEW; END IF;
  INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) VALUES (NEW.codigo, 'Núcleo ' || NEW.nome, 'nucleo', v_pai)
  ON CONFLICT (sigla) DO UPDATE SET nome = EXCLUDED.nome, ativo = true RETURNING id INTO NEW.unidade_org_id;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION atualizar_nucleo_uc() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_pai uuid;
BEGIN
  IF NEW.esfera = 'estadual' AND NEW.nome <> OLD.nome THEN
    UPDATE unidades_organizacionais SET nome = 'Núcleo ' || NEW.nome WHERE id = NEW.unidade_org_id AND sigla = NEW.codigo AND tipo = 'nucleo';
  END IF;
  IF OLD.esfera = 'estadual' AND NEW.esfera <> 'estadual' AND NEW.unidade_org_id IS NOT NULL THEN
    UPDATE unidades_organizacionais SET ativo = false WHERE id = NEW.unidade_org_id AND NOT EXISTS (SELECT 1 FROM unidades_conservacao x WHERE x.unidade_org_id = NEW.unidade_org_id AND x.id <> NEW.id);
    NEW.unidade_org_id := NULL;
  ELSIF OLD.esfera <> 'estadual' AND NEW.esfera = 'estadual' AND NEW.unidade_org_id IS NULL THEN
    SELECT id INTO v_pai FROM unidades_organizacionais WHERE sigla = 'DEUC' AND ativo;
    IF v_pai IS NOT NULL THEN
      INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) VALUES (NEW.codigo, 'Núcleo ' || NEW.nome, 'nucleo', v_pai)
      ON CONFLICT (sigla) DO UPDATE SET nome = EXCLUDED.nome, ativo = true RETURNING id INTO NEW.unidade_org_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ── O organograma ───────────────────────────────────────────────────
DO $$
DECLARE v_falta text; v_novo uuid;
BEGIN
  CREATE TEMP TABLE _org (ordem int GENERATED ALWAYS AS IDENTITY, antiga text, sigla text, nome text, tipo text, pai text, cargo text) ON COMMIT DROP;
  -- cargo: nulo = o que o tipo dá; '-' = caixa sem chefia própria (quem responde é a de cima ou as de dentro)
  INSERT INTO _org (antiga, sigla, nome, tipo, pai, cargo) VALUES
    ('SECRETARIA', 'SEMA', 'Secretaria de Estado do Meio Ambiente', 'secretaria', NULL, 'Secretário de Estado do Meio Ambiente'),
    (NULL, 'GABIN', 'Gabinete do Secretário', 'gabinete', 'SEMA', '-'),
    (NULL, 'CHGAB', 'Chefia de Gabinete', 'assessoria', 'GABIN', 'Chefe de Gabinete'),
    ('SECADJ', 'GABIN/ADJ', 'Gabinete do Secretário Adjunto', 'gabinete', 'SEMA', 'Secretário(a) Adjunto(a) do Meio Ambiente'),
    (NULL, 'ASGAB/ADJ', 'Assessoria de Gabinete Adjunto', 'assessoria', 'GABIN/ADJ', NULL),
    (NULL, 'CIMAS', 'Divisão de Gestão dos Centros Integrados de Meio Ambiente', 'divisao', 'GABIN/ADJ', NULL),
    (NULL, 'CIMAF', 'Centro Integrado de Meio Ambiente de Feijó', 'nucleo', 'CIMAS', NULL),
    (NULL, 'CIMAB', 'Centro Integrado de Meio Ambiente de Brasiléia', 'nucleo', 'CIMAS', NULL),
    (NULL, 'CIMAC', 'Centro Integrado de Meio Ambiente de Cruzeiro do Sul', 'nucleo', 'CIMAS', NULL),
    -- assessorias e controle
    (NULL, 'ASPLAC', 'Assessoria de Planejamento e Convênios', 'assessoria', 'SEMA', NULL),
    (NULL, 'ASPEX', 'Assessoria Superior Executiva', 'assessoria', 'SEMA', NULL),
    (NULL, 'ASCOM', 'Assessoria de Comunicação', 'assessoria', 'SEMA', NULL),
    (NULL, 'ASSIN', 'Assessoria de Integridade', 'assessoria', 'SEMA', NULL),
    (NULL, 'ASGOP', 'Assessoria de Governança Participativa', 'assessoria', 'SEMA', NULL),
    (NULL, 'ASBM', 'Assessoria Militar do Corpo de Bombeiros', 'assessoria', 'SEMA', NULL),
    (NULL, 'CONJUR', 'Consultoria Jurídica', 'assessoria', 'SEMA', NULL),
    (NULL, 'CI', 'Controle Interno', 'assessoria', 'SEMA', 'Chefe do Controle Interno'),
    (NULL, 'OUV', 'Ouvidorias', 'assessoria', 'SEMA', '-'),
    (NULL, 'OUVSISA', 'Ouvidoria do Sistema Estadual de Incentivos a Serviços Ambientais', 'assessoria', 'OUV', NULL),
    (NULL, 'OUVSEMA', 'Ouvidoria da Secretaria de Estado do Meio Ambiente', 'assessoria', 'OUV', NULL),
    -- CIGMA
    ('CIGMA', 'CIGMA', 'Centro Integrado de Inteligência, Geoprocessamento e Monitoramento Ambiental', 'centro', 'SEMA', NULL),
    (NULL, 'COORD/CIGMA', 'Coordenadoria do Centro Integrado de Inteligência, Geoprocessamento e Monitoramento Ambiental', 'assessoria', 'CIGMA', '-'),
    (NULL, 'DITINF', 'Divisão de Tecnologia e Sistemas de Informação', 'divisao', 'CIGMA', NULL),
    (NULL, 'SISMA', 'Sala de Situação e Monitoramento Ambiental', 'assessoria', 'CIGMA', NULL),
    (NULL, 'UCGEO', 'Unidade Central de Geoprocessamento e Sensoriamento Remoto', 'assessoria', 'CIGMA', NULL),
    (NULL, 'NUGECC', 'Núcleo de Gestão de Comando e Controle', 'nucleo', 'UCGEO', NULL),
    (NULL, 'NUGZEE', 'Núcleo de Gestão do Zoneamento Ecológico-Econômico', 'nucleo', 'UCGEO', NULL),
    (NULL, 'NUPPCDQ', 'Núcleo de Gestão do Plano Estadual de Prevenção e Controle do Desmatamento e Queimadas', 'nucleo', 'UCGEO', NULL),
    (NULL, 'NUGMIF', 'Núcleo de Gestão do Manejo Integrado do Fogo', 'nucleo', 'UCGEO', NULL),
    -- DAF
    ('DAF', 'DAF', 'Diretoria de Administração e Finanças', 'diretoria', 'SEMA', 'Diretor(a) de Administração e Finanças'),
    (NULL, 'ASDAF', 'Assessoria da Diretoria de Administração e Finanças', 'assessoria', 'DAF', NULL),
    (NULL, 'DILIC', 'Divisão de Licitações e Contratos', 'divisao', 'DAF', NULL),
    (NULL, 'DIOF', 'Divisão de Orçamento e Finanças', 'divisao', 'DAF', NULL),
    (NULL, 'DIGEP', 'Divisão de Gestão de Pessoas', 'divisao', 'DAF', NULL),
    ('DITEC', 'DITEC', 'Divisão de Tecnologia da Informação', 'divisao', 'DAF', NULL),
    (NULL, 'DIREP', 'Divisão de Recepção e Protocolo', 'divisao', 'DAF', NULL),
    ('DIMAL', 'DIMAL', 'Divisão de Infraestrutura, Manutenção e Logística', 'divisao', 'DAF', NULL),
    ('DITLOG', 'SETLOG', 'Setorial de Transporte e Logística', 'setorial', 'DIMAL', NULL),
    (NULL, 'SEPA', 'Setorial de Patrimônio e Almoxarifado', 'setorial', 'DIMAL', NULL),
    (NULL, 'SSG', 'Setorial de Serviços Gerais', 'setorial', 'DIMAL', NULL),
    (NULL, 'SAGD', 'Setorial de Arquivo e Gestão Documental', 'setorial', 'DIMAL', NULL),
    (NULL, 'SCC', 'Setorial de Copa e Cozinha', 'setorial', 'DIMAL', NULL),
    -- DIMA
    ('DIMA', 'DIMA', 'Diretoria de Meio Ambiente', 'diretoria', 'SEMA', 'Diretor de Meio Ambiente'),
    ('JURIDICO', 'ASDIMA', 'Assessoria da Diretoria de Meio Ambiente', 'assessoria', 'DIMA', NULL),
    ('DERHQA', 'DERHQA', 'Departamento de Recursos Hídricos e Qualidade Ambiental', 'departamento', 'DIMA', NULL),
    ('DIVRH', 'DIVRH', 'Divisão de Recursos Hídricos', 'divisao', 'DERHQA', NULL),
    (NULL, 'NUMQA', 'Núcleo de Monitoramento da Qualidade da Água', 'nucleo', 'DIVRH', NULL),
    (NULL, 'NUHIDRO', 'Núcleo de Monitoramento Hidrometeorológico', 'nucleo', 'DIVRH', NULL),
    (NULL, 'DIVRS', 'Divisão de Resíduos Sólidos', 'divisao', 'DERHQA', NULL),
    (NULL, 'DIVCS', 'Divisão de Cidades Sustentáveis', 'divisao', 'DERHQA', NULL),
    (NULL, 'DITER', 'Divisão de Transição Energética e Energias Renováveis', 'divisao', 'DERHQA', NULL),
    ('DEUC', 'DEUC', 'Departamento de Unidades de Conservação', 'departamento', 'DIMA', 'Chefe do Departamento de Unidades de Conservação'),
    ('DUC', 'DIVGUC', 'Divisão de Gestão de Unidades de Conservação', 'divisao', 'DEUC', NULL),
    ('UC-008', 'NUPEC', 'Núcleo de Gestão do Parque Estadual Chandless', 'nucleo', 'DEUC', NULL),
    ('UC-021', 'NUGAP', 'Núcleo de Gestão da Área de Relevante Interesse Ecológico Japiim-Pentecoste', 'nucleo', 'DEUC', NULL),
    ('UC-012', 'NUGASF', 'Núcleo de Gestão da Área de Proteção Ambiental São Francisco', 'nucleo', 'DEUC', NULL),
    ('UC-009', 'NUGALA', 'Núcleo de Gestão da Área de Proteção Ambiental Lago do Amapá', 'nucleo', 'DEUC', NULL),
    ('UC-016', 'NUFEA', 'Núcleo de Gestão da Floresta Estadual do Antimary', 'nucleo', 'DEUC', NULL),
    ('UC-017', 'NUFEAF', 'Núcleo de Gestão da Floresta Estadual do Afluente', 'nucleo', 'DEUC', NULL),
    ('UC-020', 'NUFERG', 'Núcleo de Gestão do Complexo de Florestas Estaduais do Rio Gregório', 'nucleo', 'DEUC', NULL),
    ('DIGAIS', 'DIGAIS', 'Divisão de Gestão das Unidades de Gestão Integradas', 'divisao', 'DEUC', NULL),
    ('DEFLOR', 'DEFBIO', 'Departamento de Florestas e Bioeconomia', 'departamento', 'DIMA', NULL),
    (NULL, 'DICOF', 'Divisão de Concessões Florestais', 'divisao', 'DEFBIO', NULL),
    ('DIVBIO', 'DIPBIO', 'Divisão de Manejo de Produtos da Sociobiodiversidade', 'divisao', 'DEFBIO', NULL),
    (NULL, 'DIRF', 'Divisão de Reposição Florestal', 'divisao', 'DEFBIO', NULL),
    ('DESIL', 'DESIL', 'Departamento de Silvicultura', 'departamento', 'DIMA', NULL),
    (NULL, 'DIVFLOR', 'Divisão de Viveiros Florestais', 'divisao', 'DESIL', NULL),
    (NULL, 'DIBCLO', 'Divisão da Biofábrica de Clones Vegetais', 'divisao', 'DESIL', NULL),
    (NULL, 'CEA', 'Coordenadoria de Educação Ambiental', 'coordenacao', 'DIMA', NULL),
    (NULL, 'DIPA', 'Divisão de Práticas Ambientais', 'divisao', 'CEA', NULL),
    (NULL, 'DIPEEA', 'Divisão do Programa Estadual de Educação Ambiental', 'divisao', 'CEA', NULL),
    (NULL, 'DIA3P', 'Divisão de Agenda Ambiental na Administração Pública', 'divisao', 'CEA', NULL),
    ('DEBIO', 'CBIO', 'Coordenadoria de Biodiversidade', 'coordenacao', 'DIMA', NULL),
    (NULL, 'DIESP', 'Divisão de Espécies da Fauna e Flora', 'divisao', 'CBIO', NULL),
    (NULL, 'DIAA', 'Divisão de Ativos Ambientais', 'divisao', 'CBIO', NULL),
    -- colegiados, sistema e fundo
    (NULL, 'REGAR', 'Rede de Governança Ambiental do Estado do Acre', 'colegiado', 'SEMA', '-'),
    (NULL, 'SECEX/REGAR', 'Secretaria-Executiva da Rede de Governança Ambiental do Estado do Acre', 'colegiado', 'REGAR', 'Secretário(a)-Executivo(a) da REGAR'),
    (NULL, 'SIMAMC', 'Sistema Estadual do Meio Ambiente e Mudança do Clima', 'colegiado', 'SEMA', '-'),
    (NULL, 'PRES/SIMAMC', 'Presidência e Comitê Gestor do Sistema Estadual do Meio Ambiente e Mudança do Clima', 'colegiado', 'SIMAMC', 'Presidente do Comitê Gestor do SIMAMC'),
    (NULL, 'SECEX/SIMAMC', 'Secretaria-Executiva do Sistema Integrado de Meio Ambiente e Mudança do Clima', 'colegiado', 'SIMAMC', 'Secretário(a)-Executivo(a) do SIMAMC'),
    (NULL, 'FEMAF', 'Fundo de Meio Ambiente e Florestas', 'colegiado', 'SEMA', '-'),
    (NULL, 'SECEX/FEMAF', 'Secretaria-Executiva do Fundo de Meio Ambiente e Florestas', 'colegiado', 'FEMAF', 'Secretário(a)-Executivo(a) do FEMAF'),
    (NULL, 'CEMAF', 'Conselho Estadual de Meio Ambiente e Floresta', 'colegiado', 'SEMA', '-'),
    (NULL, 'PRES/CEMAF', 'Presidência do Conselho Estadual do Meio Ambiente e Florestas', 'colegiado', 'CEMAF', 'Presidente do CEMAF'),
    (NULL, 'SECEX/CEMAF', 'Secretaria-Executiva do Conselho Estadual do Meio Ambiente e Florestas', 'colegiado', 'CEMAF', 'Secretário(a)-Executivo(a) do CEMAF');
  IF (SELECT count(*) FROM _org) <> 85 THEN RAISE EXCEPTION 'organograma: esperava 85 caixas, vieram %', (SELECT count(*) FROM _org); END IF;

  -- renomeia o que já existe (a sigla nova ainda não pode ter dono)
  UPDATE unidades_organizacionais u SET sigla = o.sigla, nome = o.nome, tipo = o.tipo::tipo_unidade_org, ativo = true
    FROM _org o WHERE u.sigla = o.antiga AND (u.sigla, u.nome, u.tipo::text, u.ativo) IS DISTINCT FROM (o.sigla, o.nome, o.tipo, true)
     AND (o.antiga = o.sigla OR NOT EXISTS (SELECT 1 FROM unidades_organizacionais x WHERE x.sigla = o.sigla));
  SELECT string_agg(o.antiga, ', ') INTO v_falta FROM _org o WHERE o.antiga IS NOT NULL AND NOT EXISTS (SELECT 1 FROM unidades_organizacionais u WHERE u.sigla = o.sigla);
  IF v_falta IS NOT NULL THEN RAISE EXCEPTION 'organograma: setor esperado que não existe: %', v_falta; END IF;
  -- cadastra o que falta e liga cada um ao de cima
  INSERT INTO unidades_organizacionais (sigla, nome, tipo) SELECT sigla, nome, tipo::tipo_unidade_org FROM _org ORDER BY ordem ON CONFLICT (sigla) DO NOTHING;
  UPDATE unidades_organizacionais u SET pai_id = p.id FROM _org o LEFT JOIN unidades_organizacionais p ON p.sigla = o.pai WHERE u.sigla = o.sigla AND u.pai_id IS DISTINCT FROM p.id;
  -- cargos que o tipo não acerta sozinho e caixas sem chefia própria
  UPDATE cargos c SET denominacao = o.cargo FROM _org o JOIN unidades_organizacionais u ON u.sigla = o.sigla WHERE c.unidade_org_id = u.id AND o.cargo <> '-' AND c.denominacao <> o.cargo;
  UPDATE cargos c SET ativo = false FROM _org o JOIN unidades_organizacionais u ON u.sigla = o.sigla WHERE c.unidade_org_id = u.id AND o.cargo = '-' AND c.ativo;

  -- Mogno e Liberdade passam para o NUFERG; os dois núcleos saem do organograma, com a chefia encerrada hoje
  SELECT id INTO v_novo FROM unidades_organizacionais WHERE sigla = 'NUFERG';
  UPDATE unidades_conservacao SET unidade_org_id = v_novo WHERE codigo IN ('UC-018', 'UC-019', 'UC-020') AND unidade_org_id IS DISTINCT FROM v_novo;
  UPDATE cargo_ocupacoes o SET data_fim = current_date, observacoes = concat_ws(' ', nullif(o.observacoes, ''), 'Núcleo reunido no NUFERG no organograma de 2026.')
    FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE o.cargo_id = c.id AND u.sigla IN ('UC-018', 'UC-019') AND o.data_fim IS NULL;
  UPDATE unidades_organizacionais SET ativo = false, pai_id = v_novo WHERE sigla IN ('UC-018', 'UC-019') AND ativo;
END $$;

-- ── Regras escritas com a sigla antiga ──────────────────────────────
-- Trocadas no corpo que está em produção: DEBIO → CBIO e SECRETARIA → SEMA. Falha se sobrar alguma.
DO $$
DECLARE f record; d text; sobra text;
BEGIN
  FOR f IN SELECT oid FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prokind = 'f' AND (prosrc ~ '\mDEBIO\M' OR prosrc ~ '''SECRETARIA''') LOOP
    d := pg_get_functiondef(f.oid);
    d := replace(replace(replace(replace(replace(d, '''DEBIO''', '''CBIO'''), 'do DEBIO', 'da CBIO'), 'pelo DEBIO', 'pela CBIO'), '(DEBIO)', '(CBIO)'), '''SECRETARIA''', '''SEMA''');
    EXECUTE d;
  END LOOP;
  SELECT string_agg(proname, ', ') INTO sobra FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosrc ~ '\mDEBIO\M|''SECRETARIA''|''DUC''|''SECADJ''|''DITLOG''';
  IF sobra IS NOT NULL THEN RAISE EXCEPTION 'organograma: ainda há sigla antiga em %', sobra; END IF;
END $$;
UPDATE lgpd_tratamentos SET compartilhamento = replace(compartilhamento, 'DEBIO', 'CBIO'), observacoes = replace(observacoes, 'DEBIO', 'CBIO') WHERE concat(compartilhamento, observacoes) LIKE '%DEBIO%';
