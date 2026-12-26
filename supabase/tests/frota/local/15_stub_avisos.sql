-- O que falta do banco para as migrations 411 e 412 (dados inventados)
CREATE FUNCTION pode_ver(text) RETURNS boolean LANGUAGE sql AS $$ SELECT pode_editar($1) $$;
GRANT SELECT ON usuarios TO authenticated;
CREATE TYPE tipo_notificacao AS ENUM ('frota', 'sistema');
CREATE TYPE status_notificacao AS ENUM ('gerada','enviada','visualizada','em_analise','encaminhada','resolvida');
CREATE TABLE notificacoes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tipo tipo_notificacao, status status_notificacao, titulo text, mensagem text, destinatario_id uuid, meta jsonb, resolvido_em timestamptz, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE notificacoes_historico (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), notificacao_id uuid NOT NULL REFERENCES notificacoes(id) ON DELETE CASCADE, status_anterior status_notificacao, status_novo status_notificacao NOT NULL, usuario_id uuid, observacao text, criado_em timestamptz DEFAULT now());
CREATE TABLE push_t (id uuid);
CREATE FUNCTION frota_push_dispatch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO push_t VALUES (NEW.id); RETURN NEW; END $$;
CREATE TRIGGER trg_frota_push_dispatch AFTER INSERT ON notificacoes FOR EACH ROW EXECUTE FUNCTION frota_push_dispatch();
DROP FUNCTION frota_notificar(uuid, text, text, jsonb);
CREATE FUNCTION frota_checar_motorista_livre(uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE TABLE frota_viagem_passageiros (id uuid PRIMARY KEY, viagem_id uuid);
ALTER TABLE frota_veiculos ADD ativo boolean DEFAULT true;
ALTER TABLE frota_viagens ADD setor_solicitante_id uuid, ADD uc_destino_id uuid, ADD passageiros smallint, ADD viagem_pai_id uuid,
  ADD dedicado_liberado boolean, ADD dedicado_liberado_por uuid, ADD dedicado_liberado_em timestamptz, ADD dedicado_liberado_justificativa text;
