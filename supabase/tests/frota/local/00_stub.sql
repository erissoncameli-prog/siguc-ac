-- Mínimo do banco do SIGUC para testar a migration 406 num Postgres local e descartável (dados inventados).
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE EXTENSION btree_gist;
-- Mesmo padrão da produção: toda função nova nasce com EXECUTE para anon e authenticated.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
-- PostGIS de mentira: só o que as funções chamam
CREATE DOMAIN geometry AS text;
CREATE FUNCTION st_makepoint(numeric, numeric) RETURNS geometry LANGUAGE sql AS $$ SELECT ('P ' || $1 || ' ' || $2)::geometry $$;
CREATE FUNCTION st_setsrid(geometry, int) RETURNS geometry LANGUAGE sql AS $$ SELECT $1 $$;

CREATE TYPE medidor_uso_frota AS ENUM ('hodometro','horimetro');
CREATE TYPE status_veiculo_frota AS ENUM ('disponivel','em_viagem','em_manutencao','cedido','baixado');
CREATE TYPE status_viagem_frota AS ENUM ('solicitada','aprovada','recusada','em_andamento','concluida','cancelada','nao_realizada');
CREATE TYPE momento_inspecao_frota AS ENUM ('saida','chegada');
CREATE TYPE status_abastecimento_frota AS ENUM ('pendente','validado','rejeitado');
CREATE TABLE usuarios (id uuid PRIMARY KEY, ativo boolean DEFAULT true, gestor boolean DEFAULT false);
CREATE FUNCTION nivel_efetivo(uuid, text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN gestor THEN 'editar' ELSE 'sem_acesso' END FROM usuarios WHERE id = $1 $$;
CREATE FUNCTION pode_editar(text) RETURNS boolean LANGUAGE sql AS $$ SELECT COALESCE((SELECT gestor FROM usuarios WHERE id = auth.uid()), false) $$;
CREATE TABLE frota_motoristas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text, usuario_id uuid, ativo boolean DEFAULT true, status text DEFAULT 'ativo');
CREATE FUNCTION frota_motorista_apto(p uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE TABLE frota_veiculos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), placa text, medidor medidor_uso_frota DEFAULT 'hodometro', hodometro_km numeric DEFAULT 0, horimetro_horas numeric DEFAULT 0, combustivel text DEFAULT 'diesel', dedicado_setor boolean DEFAULT false, status status_veiculo_frota DEFAULT 'disponivel');
CREATE TABLE frota_viagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), solicitante_id uuid NOT NULL, destino text NOT NULL, finalidade text NOT NULL,
  data_saida_prevista timestamptz NOT NULL, data_retorno_prevista timestamptz NOT NULL, status status_viagem_frota NOT NULL DEFAULT 'solicitada',
  veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id), aprovado_por uuid, aprovado_em timestamptz,
  km_saida numeric, horas_saida numeric, combustivel_saida_pct smallint, checkout_em timestamptz,
  km_chegada numeric, horas_chegada numeric, combustivel_chegada_pct smallint, checkin_em timestamptz,
  observacoes_checkin text, avarias text, criado_em timestamptz DEFAULT now(), aberta_direto boolean NOT NULL DEFAULT false,
  uuid_cliente uuid, localizacao_saida geometry, localizacao_chegada geometry, checkout_uuid_cliente uuid, checkin_uuid_cliente uuid,
  nao_realizada_em timestamptz, motivo_nao_realizacao text,
  EXCLUDE USING gist (motorista_id WITH =, tstzrange(data_saida_prevista, data_retorno_prevista, '[]') WITH &&) WHERE (status IN ('aprovada','em_andamento') AND motorista_id IS NOT NULL),
  EXCLUDE USING gist (veiculo_id WITH =, tstzrange(data_saida_prevista, data_retorno_prevista, '[]') WITH &&) WHERE (status IN ('aprovada','em_andamento') AND veiculo_id IS NOT NULL));
CREATE UNIQUE INDEX ON frota_viagens (uuid_cliente) WHERE uuid_cliente IS NOT NULL;
CREATE TABLE frota_abastecimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid NOT NULL, motorista_id uuid NOT NULL, viagem_id uuid REFERENCES frota_viagens(id),
  data_hora timestamptz NOT NULL DEFAULT now(), medida_no_abastecimento numeric NOT NULL, litros numeric NOT NULL, preco_litro numeric NOT NULL, valor_total numeric NOT NULL,
  tanque_cheio boolean NOT NULL DEFAULT true, posto_nome text, foto_cupom_url text, foto_hodometro_url text, observacoes_motorista text,
  status status_abastecimento_frota NOT NULL DEFAULT 'pendente', uuid_cliente uuid UNIQUE, localizacao geometry, codigo text DEFAULT 'ABAST-' || substr(gen_random_uuid()::text, 1, 4));
CREATE TABLE frota_inspecoes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), viagem_id uuid, momento momento_inspecao_frota, itens jsonb, data_hora timestamptz DEFAULT now(), UNIQUE (viagem_id, momento));
CREATE FUNCTION frota_registrar_inspecao(p_viagem_id uuid, p_momento momento_inspecao_frota, p_itens jsonb, p_observacoes text DEFAULT NULL) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO frota_inspecoes (viagem_id, momento, itens) VALUES (p_viagem_id, p_momento, p_itens) RETURNING id $$;
CREATE TABLE avisos_t (destinatario uuid, titulo text);
CREATE FUNCTION frota_notificar(p uuid, t text, m text, j jsonb) RETURNS void LANGUAGE sql AS $$ INSERT INTO avisos_t VALUES (p, t) $$;
CREATE FUNCTION frota_checar_manutencao_veiculo(uuid, uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION frota_pode_operar_viagem(p_viagem_id uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT pode_editar('frota') OR EXISTS (SELECT 1 FROM frota_viagens v JOIN frota_motoristas fm ON fm.id = v.motorista_id WHERE v.id = p_viagem_id AND fm.usuario_id = auth.uid()) $$;
CREATE VIEW vw_frota_viagens_detalhe WITH (security_invoker = true) AS
  SELECT fv.id, fv.status, COALESCE(fv.motivo_nao_realizacao, CASE WHEN fv.status = 'aprovada' THEN 'x'::text ELSE NULL::text END) AS motivo_nao_realizacao FROM frota_viagens fv;

-- pessoas: 1 motorista A · 2 motorista B · 3 solicitante · 4 gestão
INSERT INTO usuarios SELECT ('00000000-0000-0000-0000-00000000000' || i)::uuid, true, i = 4 FROM generate_series(1, 4) i;
INSERT INTO frota_motoristas (id, nome, usuario_id) VALUES ('00000000-0000-0000-0001-000000000001', 'Motorista A', '00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0001-000000000002', 'Motorista B', '00000000-0000-0000-0000-000000000002');
INSERT INTO frota_veiculos (id, placa, hodometro_km) SELECT ('00000000-0000-0000-0002-00000000000' || i)::uuid, 'TST000' || i, 1000 * i FROM generate_series(1, 5) i;
-- viagem marcada (criada há 2 dias): motorista, veículo, início e duração em horas a partir de agora
CREATE FUNCTION t_viagem(p_mot int, p_veic int, p_ini numeric, p_horas numeric, p_status status_viagem_frota DEFAULT 'aprovada') RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO frota_viagens (solicitante_id, destino, finalidade, data_saida_prevista, data_retorno_prevista, status, motorista_id, veiculo_id, criado_em)
  VALUES ('00000000-0000-0000-0000-000000000003', 'Destino', 'Teste', now() + p_ini * interval '1 hour', now() + (p_ini + p_horas) * interval '1 hour', p_status,
    ('00000000-0000-0000-0001-00000000000' || p_mot)::uuid, ('00000000-0000-0000-0002-00000000000' || p_veic)::uuid, now() - interval '2 days') RETURNING id $$;
