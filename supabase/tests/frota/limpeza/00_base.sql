-- Tabelas do Frota que a limpeza toca, com as mesmas chaves estrangeiras da produção (conferidas em 26/12/2026). Dados inventados.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TYPE medidor_uso_frota AS ENUM ('hodometro','horimetro');
CREATE TYPE status_veiculo_frota AS ENUM ('disponivel','em_viagem','em_manutencao','cedido','baixado');
CREATE FUNCTION touch_atualizado_em() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.atualizado_em := now(); RETURN NEW; END $$;
CREATE TABLE frota_motoristas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text);
CREATE TABLE frota_veiculos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), placa text, medidor medidor_uso_frota DEFAULT 'hodometro', hodometro_km numeric DEFAULT 0, horimetro_horas numeric DEFAULT 0, status status_veiculo_frota DEFAULT 'disponivel');
CREATE TABLE frota_veiculo_motoristas (veiculo_id uuid REFERENCES frota_veiculos(id) ON DELETE CASCADE, motorista_id uuid REFERENCES frota_motoristas(id) ON DELETE CASCADE, PRIMARY KEY (veiculo_id, motorista_id));
CREATE TABLE frota_veiculo_documentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid REFERENCES frota_veiculos(id) ON DELETE CASCADE);
CREATE TABLE frota_multas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid REFERENCES frota_veiculos(id) ON DELETE CASCADE);
CREATE TABLE frota_viagens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), destino text, status text DEFAULT 'concluida', veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id),
  km_saida numeric, horas_saida numeric, km_chegada numeric, horas_chegada numeric, viagem_pai_id uuid REFERENCES frota_viagens(id), criado_em timestamptz DEFAULT now(), atualizado_em timestamptz DEFAULT now());
CREATE TABLE frota_viagem_passageiros (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), viagem_id uuid REFERENCES frota_viagens(id) ON DELETE CASCADE, nome text, necessidade_especifica text);
CREATE TABLE frota_contratos_combustivel (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), valor_global numeric, saldo_atual numeric);
CREATE TABLE frota_abast_contador (ano int PRIMARY KEY, ultimo int); CREATE TABLE frota_os_contador (ano int PRIMARY KEY, ultimo int);
CREATE TABLE frota_abastecimentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text UNIQUE, veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id), viagem_id uuid REFERENCES frota_viagens(id),
  data_hora timestamptz DEFAULT now(), medida_no_abastecimento numeric, valor_total numeric, valor_ajustado numeric, status text DEFAULT 'validado', contrato_id uuid REFERENCES frota_contratos_combustivel(id), criado_em timestamptz DEFAULT now());
CREATE TABLE frota_planos_manutencao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid REFERENCES frota_veiculos(id) ON DELETE CASCADE, item text, ultima_execucao_km numeric, ultima_execucao_data date, criado_em timestamptz DEFAULT now());
CREATE TABLE frota_ordens_servico (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text UNIQUE, veiculo_id uuid REFERENCES frota_veiculos(id), plano_id uuid REFERENCES frota_planos_manutencao(id), status text DEFAULT 'concluida',
  km_veiculo numeric, data_abertura date DEFAULT current_date, data_conclusao date, criado_em timestamptz DEFAULT now());
CREATE TABLE frota_os_itens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), os_id uuid REFERENCES frota_ordens_servico(id) ON DELETE CASCADE, quantidade numeric, valor_unitario numeric, subtotal numeric GENERATED ALWAYS AS (quantidade * valor_unitario) STORED);
CREATE TABLE frota_comunicados_manutencao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id), viagem_id uuid REFERENCES frota_viagens(id),
  os_id uuid REFERENCES frota_ordens_servico(id), descricao text, criado_em timestamptz DEFAULT now());
CREATE TABLE frota_inspecoes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), viagem_id uuid REFERENCES frota_viagens(id), veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id), comunicado_id uuid REFERENCES frota_comunicados_manutencao(id));
CREATE TABLE frota_inspecao_itens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), inspecao_id uuid REFERENCES frota_inspecoes(id) ON DELETE CASCADE, item_nome text);
CREATE TABLE notificacoes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tipo text, meta jsonb, criado_em timestamptz DEFAULT now());
CREATE TABLE notificacoes_historico (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), notificacao_id uuid REFERENCES notificacoes(id) ON DELETE CASCADE);
-- Aviso que sairia de novo pelo celular se a volta disparasse o gatilho
CREATE TABLE t_push (id uuid);
CREATE FUNCTION t_push() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO t_push VALUES (NEW.id); RETURN NEW; END $$;
CREATE TRIGGER t_push AFTER INSERT ON notificacoes FOR EACH ROW EXECUTE FUNCTION t_push();
CREATE TRIGGER t_touch BEFORE UPDATE ON frota_viagens FOR EACH ROW EXECUTE FUNCTION touch_atualizado_em();
