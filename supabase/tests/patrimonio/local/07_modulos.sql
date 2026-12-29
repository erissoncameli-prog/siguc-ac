-- As quatro listas de equipamento como estão em produção, só com o que o Patrimônio lê. Dados INVENTADOS.
-- Mais pessoas: 17 cuida da Frota · 18 cuida do Biomonitor e das Brigadas · 19 só consulta a Água
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000017', 'Fred da Frota', 'tecnico', true), ('00000000-0000-0000-0000-000000000018', 'Bela do Biomonitor', 'tecnico', true), ('00000000-0000-0000-0000-000000000019', 'Agda da Água', 'tecnico', true);
INSERT INTO cred VALUES ('00000000-0000-0000-0000-000000000017', 'frota', 'editar'), ('00000000-0000-0000-0000-000000000018', 'biomonitor', 'editar'), ('00000000-0000-0000-0000-000000000018', 'brigadas', 'editar'), ('00000000-0000-0000-0000-000000000019', 'agua', 'visualizar'),
  ('00000000-0000-0000-0000-000000000007', 'frota', 'editar'), ('00000000-0000-0000-0000-000000000015', 'agua', 'editar');
CREATE TYPE status_veiculo_frota AS ENUM ('disponivel', 'em_viagem', 'em_manutencao', 'cedido', 'baixado');
CREATE TYPE tipo_veiculo_frota AS ENUM ('carro', 'caminhonete', 'van', 'onibus', 'caminhao', 'motocicleta', 'quadriciclo', 'embarcacao', 'outro');
CREATE TYPE status_viagem_frota AS ENUM ('solicitada', 'aprovada', 'recusada', 'em_andamento', 'concluida', 'cancelada', 'nao_realizada');
CREATE TABLE frota_motoristas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL);
CREATE TABLE frota_veiculos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), placa text NOT NULL UNIQUE, chassi text, marca text, modelo text NOT NULL, tipo tipo_veiculo_frota NOT NULL DEFAULT 'carro', status status_veiculo_frota NOT NULL DEFAULT 'disponivel',
  foto_url text, ativo boolean NOT NULL DEFAULT true, hodometro_km numeric NOT NULL DEFAULT 0);
CREATE TABLE frota_viagens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), veiculo_id uuid REFERENCES frota_veiculos(id), motorista_id uuid REFERENCES frota_motoristas(id), status status_viagem_frota NOT NULL, data_retorno_prevista timestamptz, checkout_em timestamptz, checkin_em timestamptz);
CREATE TYPE status_biomonitor_equipamento AS ENUM ('disponivel', 'em_cautela', 'manutencao', 'baixado');
CREATE TYPE categoria_biomonitor_equipamento AS ENUM ('gps', 'camera', 'equip_medicao', 'equip_mergulho', 'embarcacao', 'radio_comunicacao', 'informatica', 'mobiliario_campo', 'outro');
CREATE TYPE tipo_biomonitor_ocorrencia_equip AS ENUM ('dano', 'defeito', 'extravio', 'perda', 'outro');
CREATE TYPE status_biomonitor_ocorrencia_equip AS ENUM ('aberta', 'em_analise', 'resolvida');
CREATE TABLE grupos_biomonitor (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL);
CREATE TABLE monitores_biodiversidade (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome_completo text NOT NULL);
CREATE SEQUENCE bioeq;
CREATE TABLE biomonitor_equipamentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo text UNIQUE DEFAULT 'BIOEQ-2026-' || lpad(nextval('bioeq')::text, 4, '0'), plaqueta text, descricao text NOT NULL, foto_url text, status status_biomonitor_equipamento NOT NULL DEFAULT 'disponivel',
  categoria categoria_biomonitor_equipamento NOT NULL DEFAULT 'outro', grupo_id uuid REFERENCES grupos_biomonitor(id), marca text, modelo text, numero_serie text, data_aquisicao date, fornecedor text);
CREATE TABLE biomonitor_cautelas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), monitor_id uuid REFERENCES monitores_biodiversidade(id), assinado_em timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'aberta', data_prevista_devolucao date NOT NULL DEFAULT current_date + 7);
CREATE TABLE biomonitor_cautela_itens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cautela_id uuid REFERENCES biomonitor_cautelas(id), equipamento_id uuid REFERENCES biomonitor_equipamentos(id), entregue_em timestamptz NOT NULL DEFAULT now(), devolvido_em timestamptz);
CREATE TABLE biomonitor_equipamento_ocorrencias (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), equipamento_id uuid REFERENCES biomonitor_equipamentos(id), monitor_id uuid REFERENCES monitores_biodiversidade(id), tipo tipo_biomonitor_ocorrencia_equip NOT NULL DEFAULT 'defeito', descricao text NOT NULL, status status_biomonitor_ocorrencia_equip NOT NULL DEFAULT 'aberta', criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE brigadas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL);
CREATE TABLE equipamentos_brigada (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brigada_id uuid NOT NULL REFERENCES brigadas(id) ON DELETE CASCADE, descricao text NOT NULL, quantidade smallint NOT NULL DEFAULT 1, condicao text NOT NULL DEFAULT 'bom' CHECK (condicao IN ('bom', 'regular', 'ruim', 'inoperante')),
  numero_serie text, data_aquisicao date, valor_aquisicao numeric, observacoes text);
CREATE TYPE status_agua_equipamento AS ENUM ('ativo', 'manutencao', 'baixado');
CREATE TABLE agua_equipamentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL, marca text, modelo text, numero_serie text, data_aquisicao date, status status_agua_equipamento NOT NULL DEFAULT 'ativo', observacoes text);
CREATE TABLE agua_coletas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), equipamento_id uuid REFERENCES agua_equipamentos(id), data_coleta date, excluido_em timestamptz);
INSERT INTO grupos_biomonitor (nome) VALUES ('Grupo Exemplo'); INSERT INTO monitores_biodiversidade (nome_completo) VALUES ('Mario Monitor'); INSERT INTO brigadas (nome) VALUES ('Brigada Exemplo'); INSERT INTO frota_motoristas (nome) VALUES ('Moacir Motorista');
