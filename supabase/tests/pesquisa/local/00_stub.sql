-- Mínimo do banco do SIGUC para testar a migration 400 num Postgres local e descartável.
CREATE ROLE service_role;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto SCHEMA extensions;
GRANT USAGE ON SCHEMA auth, storage, extensions TO authenticated;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, encrypted_password text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE TABLE storage.objects (bucket_id text, name text, metadata jsonb);
CREATE TYPE perfil_usuario AS ENUM ('super_admin','gestor','tecnico','financeiro','visualizador','brigadista','biologo','gestor_uc','chefe_departamento');
CREATE TABLE usuarios (id uuid PRIMARY KEY, nome_completo text, perfil perfil_usuario, ativo boolean DEFAULT true);
CREATE TABLE unidades_organizacionais (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sigla text, pai_id uuid);
CREATE TABLE cargos_t (unidade_id uuid, usuario_id uuid);
CREATE VIEW cargos_atuais AS SELECT c.unidade_id AS cargo_id, u.sigla AS unidade_sigla, c.usuario_id AS responsavel_atual_id FROM cargos_t c JOIN unidades_organizacionais u ON u.id = c.unidade_id;
CREATE FUNCTION usuario_unidades(p uuid) RETURNS TABLE(unidade_org_id uuid, origem text, principal boolean) LANGUAGE sql STABLE AS $$ SELECT unidade_id, 'cargo', false FROM cargos_t WHERE usuario_id = p $$;
CREATE TABLE unidades_conservacao (id uuid PRIMARY KEY, nome text, gestor_id uuid, codigo text, esfera text DEFAULT 'estadual');
CREATE TYPE tipo_notificacao AS ENUM ('sistema'); CREATE TYPE status_notificacao AS ENUM ('gerada','resolvida');
CREATE TABLE notificacoes (id uuid DEFAULT gen_random_uuid(), tipo tipo_notificacao, status status_notificacao DEFAULT 'gerada', titulo text NOT NULL, mensagem text NOT NULL, destinatario_id uuid, remetente_id uuid REFERENCES usuarios(id), uc_id uuid, sla_prazo timestamptz, resolvido_em timestamptz, meta jsonb DEFAULT '{}', criado_em timestamptz DEFAULT now());
CREATE TYPE etapa_pesquisa AS ENUM ('submetida','triagem','analise_tecnica','parecer_juridico','aap_emissao','aap_assinatura','aap_publicada','em_campo','relatorio_parcial','relatorio_final','analise_relatorio','encerrada','arquivada');
CREATE TYPE tipo_documento_pesquisa AS ENUM ('formulario','proposta','sisbio','conep','aap_pdf','relatorio_parcial','relatorio_final','complementar','outro');
CREATE TYPE tipo_relatorio_pesquisa AS ENUM ('parcial','final','complementar');
CREATE TYPE status_relatorio AS ENUM ('pendente','entregue','aprovado','reprovado','exigencia');
CREATE TYPE tipo_pesquisa AS ENUM ('fauna','flora'); CREATE TYPE vinculo_sisbio AS ENUM ('pendente','valido','invalido','nao_requerido'); CREATE TYPE resultado_triagem AS ENUM ('pendente','aprovada','rejeitada');
CREATE TABLE pesquisadores (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, nome_completo text, email text, cpf text, ativo boolean DEFAULT true);
CREATE TABLE pesquisas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), numero_processo text, titulo text, resumo text, tipo tipo_pesquisa, etapa etapa_pesquisa DEFAULT 'submetida', uc_id uuid, area_pesquisa_ha numeric,
  data_inicio_prevista date, data_fim_prevista date, data_fim_real date, pesquisador_id uuid, pesquisador_nome text, pesquisador_cpf text, pesquisador_email text, pesquisador_instituicao text,
  triagem_resultado resultado_triagem DEFAULT 'pendente', triagem_responsavel uuid, triagem_em timestamptz, triagem_observacao text, aap_numero text UNIQUE, aap_emitida_em timestamptz, aap_validade date, aap_qr_token text, aap_assinado_por uuid, aap_assinado_em timestamptz, aap_pdf_path text, aap_condicionantes text, aap_emitido_por uuid,
  inadimplente boolean DEFAULT false, inadimplencia_motivo text, inadimplencia_em timestamptz, analista_id uuid, gestor_uc_id uuid, criado_em timestamptz DEFAULT now(), token_publico text,
  coleta_biologica boolean DEFAULT false, pesquisa_humanos boolean DEFAULT false, complementacao_solicitada boolean NOT NULL DEFAULT false, complementacao_motivo text, complementacao_prazo date, pesquisador_conta_id uuid, sisbio_numero text);
CREATE TABLE pesquisa_documentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pesquisa_id uuid, tipo tipo_documento_pesquisa, nome_original text NOT NULL, storage_path text NOT NULL, tamanho_bytes bigint, mime_type text, enviado_por text, observacao text, criado_em timestamptz DEFAULT now());
CREATE TABLE pesquisa_relatorios (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pesquisa_id uuid, tipo tipo_relatorio_pesquisa, status status_relatorio, periodo_ref text, prazo date, entregue_em timestamptz, avaliado_em timestamptz, avaliado_por uuid, arquivo_path text, observacoes text, criado_em timestamptz DEFAULT now());
CREATE TABLE pesquisa_historico (id uuid DEFAULT gen_random_uuid(), pesquisa_id uuid, etapa_anterior etapa_pesquisa, etapa_nova etapa_pesquisa NOT NULL, usuario_id uuid REFERENCES usuarios(id), observacao text, criado_em timestamptz DEFAULT clock_timestamp());
CREATE TABLE pesquisa_emails (id uuid DEFAULT gen_random_uuid(), pesquisa_id uuid, evento text, destinatario text, assunto text, status text DEFAULT 'pendente', criado_em timestamptz DEFAULT now());
CREATE TABLE pesquisa_equipe (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pesquisa_id uuid, nome_completo text, cpf text, email text, funcao text, instituicao text, lattes text, criado_em timestamptz DEFAULT now());
CREATE SEQUENCE seq_pesquisa_processo;
CREATE FUNCTION submeter_pesquisa_autenticada(p_titulo text, p_resumo text, p_tipo tipo_pesquisa, p_uc uuid, p_ini date, p_fim date, p_area numeric, p_sisbio text, p_sisgen text, p_coleta boolean, p_humanos boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; BEGIN INSERT INTO pesquisas (numero_processo, titulo, resumo, tipo, uc_id, data_inicio_prevista, data_fim_prevista, coleta_biologica, pesquisa_humanos, pesquisador_conta_id, pesquisador_nome, pesquisador_cpf, pesquisador_email, token_publico)
  SELECT 'P' || nextval('seq_pesquisa_processo'), p_titulo, p_resumo, p_tipo, p_uc, p_ini, p_fim, p_coleta, p_humanos, r.id, r.nome_completo, '123', r.email, 'tok' FROM pesquisadores r WHERE r.user_id = auth.uid() RETURNING id INTO v;
  RETURN jsonb_build_object('id', v, 'token_publico', 'tok'); END $$;
CREATE FUNCTION bloquear_avanco_inadimplente() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER trg_bloqueio_inadimplencia BEFORE UPDATE OF etapa ON pesquisas FOR EACH ROW EXECUTE FUNCTION bloquear_avanco_inadimplente();
CREATE FUNCTION verificar_prazos_pesquisa() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION pesquisa_pode(p_pesquisa uuid, p_acao text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
-- pessoas: 1 pesquisadora · 2 gestor da UC · 3 titular DEUC · 4 titular DEBIO · 5 titular DIMA · 6 secretário · 7 super_admin · 8 técnico de fora · 9 brigadista · 10 pesquisador interno e gestor de outra UC
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, i || '@t', extensions.crypt('certa' || i, extensions.gen_salt('bf', 4)) FROM generate_series(1, 10) i;
INSERT INTO usuarios SELECT id, 'Pessoa ' || right(id::text, 2), (ARRAY['visualizador','gestor','gestor','gestor','gestor','gestor','super_admin','tecnico','brigadista','gestor'])[right(id::text, 2)::int]::perfil_usuario FROM auth.users WHERE right(id::text, 2) <> '01';
INSERT INTO unidades_organizacionais (sigla) VALUES ('SECRETARIA');
INSERT INTO unidades_organizacionais (sigla, pai_id) SELECT 'DIMA', id FROM unidades_organizacionais WHERE sigla = 'SECRETARIA';
INSERT INTO unidades_organizacionais (sigla, pai_id) SELECT x, id FROM unidades_organizacionais, unnest(ARRAY['DEUC','DEBIO']) x WHERE sigla = 'DIMA';
INSERT INTO cargos_t SELECT u.id, ('00000000-0000-0000-0000-0000000000' || x.n)::uuid FROM (VALUES ('DEUC','03'),('DEBIO','04'),('DIMA','05'),('SECRETARIA','06')) x(s, n) JOIN unidades_organizacionais u ON u.sigla = x.s;
INSERT INTO unidades_conservacao VALUES ('00000000-0000-0000-0001-000000000001', 'UC A', '00000000-0000-0000-0000-000000000002'), ('00000000-0000-0000-0001-000000000002', 'UC B', '00000000-0000-0000-0000-000000000010');
INSERT INTO pesquisadores (user_id, nome_completo, email) VALUES ('00000000-0000-0000-0000-000000000001', 'Ana', 'ana@t'), ('00000000-0000-0000-0000-000000000010', 'Beto', 'beto@t');
INSERT INTO unidades_conservacao (id, nome, codigo) SELECT gen_random_uuid(), 'UC ' || n, 'UC-' || lpad(n::text, 3, '0') FROM unnest(ARRAY[8,9,12,16,18,19,20,21]) n;
CREATE TABLE lgpd_tratamentos (codigo text, tabelas text[], observacoes text, atualizado_em timestamptz); INSERT INTO lgpd_tratamentos VALUES ('TRAT-012', ARRAY['pesquisas'], 'x', now());
