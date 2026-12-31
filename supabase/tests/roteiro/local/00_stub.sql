-- O que o roteiro lê além do que os testes do Patrimônio já montam, como em produção. Dados INVENTADOS.
CREATE TABLE servidores (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL, unidade_id uuid, ativo boolean NOT NULL DEFAULT true);
CREATE TABLE frota_fontes_recurso (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text NOT NULL, ativo boolean NOT NULL DEFAULT true);
CREATE TABLE frota_contratos_combustivel (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), numero text NOT NULL, ativo boolean NOT NULL DEFAULT true);
CREATE TYPE status_motorista_frota AS ENUM ('ativo', 'ferias', 'afastado', 'inativo');
ALTER TABLE frota_motoristas ADD COLUMN ativo boolean NOT NULL DEFAULT true, ADD COLUMN status status_motorista_frota NOT NULL DEFAULT 'ativo';
CREATE TYPE tipo_documento_veiculo AS ENUM ('crlv', 'licenciamento', 'ipva', 'seguro', 'vistoria', 'tacografo', 'outro');
CREATE TABLE frota_veiculo_documentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id), tipo tipo_documento_veiculo NOT NULL, data_vencimento date);
CREATE TABLE frota_planos_manutencao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id), item text NOT NULL, ativo boolean NOT NULL DEFAULT true);
-- a Frota tem dono (SETLOG), e quem trabalha ou chefia lá edita, como a regra de verdade (alcance por lotação); visualizador não passa de consultar
ALTER TABLE usuario_lotacoes ADD COLUMN data_fim date;
INSERT INTO unidades_organizacionais (id, sigla, nome, tipo, pai_id) SELECT md5('SETLOG')::uuid, 'SETLOG', 'Setorial de Transporte', 'setorial', id FROM unidades_organizacionais WHERE sigla = 'DAF';
INSERT INTO cargos (unidade_org_id) SELECT id FROM unidades_organizacionais WHERE sigla IN ('SETLOG', 'DITEC') AND NOT EXISTS (SELECT 1 FROM cargos c WHERE c.unidade_org_id = unidades_organizacionais.id);
INSERT INTO modulos (chave, nome) VALUES ('frota', 'Frota') ON CONFLICT DO NOTHING;
INSERT INTO modulo_unidades (modulo_id, unidade_org_id, nivel_concedido) SELECT m.id, md5('SETLOG')::uuid, 'editar' FROM modulos m WHERE m.chave = 'frota';
CREATE OR REPLACE FUNCTION nivel_efetivo(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce((SELECT ativo FROM usuarios WHERE id = p_usuario), false) THEN 'sem_acesso' WHEN (SELECT perfil FROM usuarios WHERE id = p_usuario) = 'super_admin' THEN 'editar'
    ELSE coalesce((SELECT nivel FROM cred WHERE usuario_id = p_usuario AND modulo = p_modulo_chave),
      (SELECT CASE WHEN (SELECT perfil FROM usuarios WHERE id = p_usuario) = 'visualizador' THEN 'visualizar'::nivel_acesso ELSE x.nivel_concedido END FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id JOIN usuario_unidades(p_usuario) u ON u.unidade_org_id = x.unidade_org_id WHERE m.chave = p_modulo_chave AND p_modulo_chave = 'frota' LIMIT 1),
      (SELECT p.nivel FROM usuarios u JOIN perfil_permissoes_padrao p ON p.perfil = u.perfil JOIN modulos m ON m.id = p.modulo_id WHERE u.id = p_usuario AND m.chave = p_modulo_chave), 'sem_acesso') END $$;
INSERT INTO lgpd_tratamentos (codigo, nome, finalidade, base_legal, base_legal_detalhe, origem, retencao_criterio) VALUES ('TRAT-001', 'Contas', 'x', 'politica_publica', 'x', 'coleta_terceiro', 'x') ON CONFLICT DO NOTHING;
-- como nasce a produção: nada na Frota, ninguém no SETLOG nem na DITEC, só o Super Admin (7) cuida do Patrimônio
DELETE FROM cred; TRUNCATE frota_viagens, frota_veiculos, frota_motoristas CASCADE;
DELETE FROM cargo_ocupacoes o USING cargos c, unidades_organizacionais u WHERE c.id = o.cargo_id AND u.id = c.unidade_org_id AND u.sigla = 'DAF';

-- ── Etapa 2: DEUC, Brigadas, Biomonitor, Água, Plataformas e Diagnóstico ──
CREATE TYPE status_brigadista AS ENUM ('ativo', 'afastado', 'encerrado', 'suspenso');
CREATE TYPE funcao_brigadista AS ENUM ('chefe_brigada', 'brigadista', 'motorista', 'apoio_administrativo', 'cozinheiro', 'gestor');
CREATE TYPE rh_tipo_estacao AS ENUM ('fluviometrica', 'pluviometrica', 'fluviopluviometrica');
CREATE TYPE status_uc AS ENUM ('criada', 'regularizada', 'em_regularizacao', 'decreto_suspenso', 'em_revisao');
CREATE TABLE IF NOT EXISTS brigadas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL);
ALTER TABLE brigadas ADD COLUMN IF NOT EXISTS temporada_inicio date, ADD COLUMN IF NOT EXISTS temporada_fim date, ADD COLUMN IF NOT EXISTS chefe_id uuid, ADD COLUMN IF NOT EXISTS ativa boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS brigadistas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brigada_id uuid);
ALTER TABLE brigadistas ADD COLUMN IF NOT EXISTS nome_completo text, ADD COLUMN IF NOT EXISTS funcao funcao_brigadista DEFAULT 'brigadista', ADD COLUMN IF NOT EXISTS status status_brigadista DEFAULT 'ativo', ADD COLUMN IF NOT EXISTS data_fim date,
  ADD COLUMN IF NOT EXISTS usuario_id uuid, ADD COLUMN IF NOT EXISTS equipe_id uuid, ADD COLUMN IF NOT EXISTS contato_emergencia_telefone text;
CREATE TABLE IF NOT EXISTS equipes_brigada (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brigada_id uuid, nome text, ativa boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS monitores_biodiversidade (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome_completo text);
ALTER TABLE monitores_biodiversidade ADD COLUMN IF NOT EXISTS usuario_id uuid, ADD COLUMN IF NOT EXISTS status text DEFAULT 'ativo';
CREATE TABLE rh_estacoes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, tipo rh_tipo_estacao NOT NULL, cota_atencao_cm int, cota_alerta_cm int, cota_inundacao_cm int, geom text, ativo boolean NOT NULL DEFAULT true);
CREATE TABLE agua_pontos_coleta (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, coordenada_conferida boolean NOT NULL DEFAULT false, ativo boolean NOT NULL DEFAULT true);
CREATE TYPE ordem_campanha_agua AS ENUM ('primeira', 'segunda', 'terceira', 'quarta');
CREATE TABLE agua_campanhas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ano smallint, ordem ordem_campanha_agua, data_inicio date);
CREATE TABLE IF NOT EXISTS unidades_conservacao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text);
ALTER TABLE unidades_conservacao ADD COLUMN IF NOT EXISTS esfera text, ADD COLUMN IF NOT EXISTS status status_uc DEFAULT 'criada', ADD COLUMN IF NOT EXISTS telefone_contato text, ADD COLUMN IF NOT EXISTS email_contato text,
  ADD COLUMN IF NOT EXISTS tem_plano_manejo boolean DEFAULT false, ADD COLUMN IF NOT EXISTS plano_manejo_ano int, ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;
CREATE TABLE car_fundamentacao_modelos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), chave text, versao int, situacao text);
CREATE TABLE socio_instrumentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text, ativo boolean NOT NULL DEFAULT true, gestor uuid);
CREATE TABLE socio_questionarios (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instrumento_id uuid, status text);
CREATE TABLE socio_campanhas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), instrumento_id uuid);
CREATE TABLE socio_campanha_aplicadores (campanha_id uuid, usuario_id uuid, ativo boolean NOT NULL DEFAULT true);
CREATE FUNCTION fn_socio_pode_de(p_uid uuid, p_instrumento uuid, p_acao text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM socio_instrumentos WHERE id = p_instrumento AND gestor = p_uid AND p_acao = 'gerir') $$;
-- quem trabalha no setor dono das estações (em produção, a lotação no DERHQA)
CREATE TABLE do_setor (usuario_id uuid, modulo text);
CREATE FUNCTION alcance_por_lotacao(p_usuario uuid, p_modulo_chave text) RETURNS nivel_acesso LANGUAGE sql STABLE AS $$ SELECT CASE WHEN EXISTS (SELECT 1 FROM do_setor WHERE usuario_id = p_usuario AND modulo = p_modulo_chave) THEN 'editar'::nivel_acesso ELSE 'sem_acesso' END $$;
INSERT INTO modulos (chave, nome) VALUES ('brigadas', 'Brigadas'), ('biomonitor', 'Biomonitor'), ('bacias', 'Bacias'), ('agua', 'Água'), ('unidades', 'Unidades'), ('monitoramento', 'Monitoramento') ON CONFLICT DO NOTHING;
-- como está a produção: temporada no fim, contratos vencidos, estações sem cota, unidades todas "Criada"
DELETE FROM brigadistas; DELETE FROM brigadas; DELETE FROM unidades_conservacao;
INSERT INTO brigadas (id, nome, temporada_inicio, temporada_fim) VALUES (md5('B1')::uuid, 'Brigada 1', current_date - 200, current_date + 1), (md5('B2')::uuid, 'Brigada 2', current_date - 200, current_date + 31), (md5('B3')::uuid, 'Desativada', NULL, NULL);
UPDATE brigadas SET ativa = false WHERE nome = 'Desativada';
INSERT INTO equipes_brigada (brigada_id, nome) VALUES (md5('B1')::uuid, 'A');
INSERT INTO brigadistas (id, brigada_id, nome_completo, funcao, data_fim) VALUES (md5('p1')::uuid, md5('B1')::uuid, 'Um', 'chefe_brigada', current_date - 20), (md5('p2')::uuid, md5('B1')::uuid, 'Dois', 'brigadista', current_date - 20),
  (md5('p3')::uuid, md5('B1')::uuid, 'Três', 'brigadista', current_date), (md5('p4')::uuid, md5('B2')::uuid, 'Quatro', 'brigadista', NULL);
UPDATE monitores_biodiversidade SET status = 'encerrado';
INSERT INTO monitores_biodiversidade (nome_completo, usuario_id, status) VALUES ('M1', NULL, 'ativo'), ('M2', md5('x')::uuid, 'ativo'), ('M3', NULL, 'encerrado');
INSERT INTO rh_estacoes (nome, tipo) VALUES ('E1', 'fluviopluviometrica'), ('E2', 'fluviometrica'), ('E3', 'pluviometrica');
INSERT INTO agua_pontos_coleta (nome) VALUES ('P1'), ('P2'); INSERT INTO agua_campanhas (ano) VALUES (2026);
INSERT INTO unidades_conservacao (nome, esfera, tem_plano_manejo) VALUES ('U1', 'estadual', true), ('U2', 'estadual', false), ('U3', 'federal', true);
INSERT INTO car_fundamentacao_modelos (chave, versao, situacao) VALUES ('a', 1, 'minuta'), ('b', 1, 'validado'), ('b', 2, 'minuta');
-- ── Apoio dos testes ──
CREATE FUNCTION passo(n int, k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN (SELECT x FROM jsonb_array_elements(roteiro_passos()->'passos') x WHERE x->>'passo' = k); END $$;
CREATE FUNCTION abertos(n int) RETURNS text LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN (SELECT string_agg(x->>'passo', ' ') FROM jsonb_array_elements(roteiro_passos()->'passos') x WHERE NOT (x->>'feito')::boolean AND NOT coalesce((x->>'oculto')::boolean, false)); END $$;
CREATE FUNCTION chefiar(n int, s text, d date DEFAULT current_date - 1) RETURNS void LANGUAGE sql AS $$ INSERT INTO cargo_ocupacoes (cargo_id, usuario_id, data_inicio) SELECT c.id, p(n), d FROM cargos c JOIN unidades_organizacionais u ON u.id = c.unidade_org_id WHERE u.sigla = s $$;
CREATE FUNCTION deixar(s text) RETURNS void LANGUAGE sql AS $$ DELETE FROM cargo_ocupacoes o USING cargos c, unidades_organizacionais u WHERE c.id = o.cargo_id AND u.id = c.unidade_org_id AND u.sigla = s $$;

-- ── Etapa 3 ──
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS foto_url text, ADD COLUMN IF NOT EXISTS telefone text; UPDATE usuarios SET foto_url = 'f', telefone = '1';   -- quem não tem é testado no 30_etapa3.sql
ALTER TABLE monitores_biodiversidade ADD COLUMN IF NOT EXISTS data_fim date; ALTER TABLE cargos ADD COLUMN IF NOT EXISTS denominacao text; ALTER TABLE delegacoes_temporarias ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE frota_contratos_combustivel ADD COLUMN IF NOT EXISTS vigencia_fim date; ALTER TABLE notificacoes ADD COLUMN IF NOT EXISTS resolvido_em timestamptz;
CREATE TABLE rh_medicoes (id int); CREATE TABLE temporadas_biomonitor (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), programa_id int, nome text, data_fim date, is_atual boolean);
CREATE TABLE pesquisa_prazos_regras (chave text PRIMARY KEY, dias int NOT NULL, uteis boolean NOT NULL, base text, conferido boolean NOT NULL DEFAULT true); INSERT INTO pesquisa_prazos_regras VALUES ('analise', 30, false, 'art. 7º'), ('ida_campo', 5, true, 'art. 14');
INSERT INTO modulos (chave, nome) VALUES ('pesquisas', 'Pesquisas') ON CONFLICT DO NOTHING;
CREATE FUNCTION _pesq_no_setor(p uuid, s text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM do_setor WHERE usuario_id = p AND modulo = s) $$;
CREATE FUNCTION _agua_campanha_da_data(d date, OUT ano smallint, OUT ordem ordem_campanha_agua) LANGUAGE sql IMMUTABLE AS $$ SELECT (extract(year FROM d) - CASE WHEN extract(month FROM d) = 1 THEN 1 ELSE 0 END)::smallint,
  (CASE WHEN m < 200 OR m > 1115 THEN 'quarta' WHEN m <= 520 THEN 'primeira' WHEN m < 800 THEN 'segunda' ELSE 'terceira' END)::ordem_campanha_agua FROM (SELECT extract(month FROM d) * 100 + extract(day FROM d) AS m) x $$;
ALTER TYPE status_notificacao ADD VALUE IF NOT EXISTS 'visualizada';
CREATE TABLE config_sistema (id int PRIMARY KEY, dados jsonb); INSERT INTO config_sistema VALUES (1, '{"hidro": {"emails": [" Antigo@B.gov.br ", "torto"], "x": 1}, "logos": {}}');
DO $$ DECLARE c text; BEGIN FOR c IN SELECT column_name FROM information_schema.columns WHERE table_name = 'lgpd_tratamentos' AND is_nullable = 'NO' AND column_name NOT IN ('id', 'codigo') LOOP EXECUTE format('ALTER TABLE lgpd_tratamentos ALTER COLUMN %I DROP NOT NULL', c); END LOOP; END $$;
ALTER TABLE lgpd_tratamentos ADD COLUMN IF NOT EXISTS tabelas text[], ADD COLUMN IF NOT EXISTS categorias_dados text[], ADD COLUMN IF NOT EXISTS atualizado_em timestamptz; INSERT INTO lgpd_tratamentos (codigo, tabelas, categorias_dados) VALUES ('TRAT-016', '{notificacoes}', '{e-mail}');
