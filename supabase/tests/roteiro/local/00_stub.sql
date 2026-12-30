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
