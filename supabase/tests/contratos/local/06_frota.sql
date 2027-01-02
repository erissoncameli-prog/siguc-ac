-- O que a 487 usa da Frota, como está em produção (174, 175 e 185). Tudo inventado.
CREATE TYPE fonte_recurso_frota AS ENUM ('orcamentaria', 'nao_orcamentaria');
CREATE TYPE status_abastecimento_frota AS ENUM ('pendente', 'validado', 'rejeitado');
CREATE TABLE frota_fontes_recurso (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tipo fonte_recurso_frota NOT NULL, codigo text NOT NULL, descricao text NOT NULL, ativo boolean NOT NULL DEFAULT true);
CREATE TABLE frota_contratos_combustivel (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), numero text NOT NULL CONSTRAINT uq_frota_contrato_numero UNIQUE, fornecedor text NOT NULL, fonte_recurso_id uuid NOT NULL REFERENCES frota_fontes_recurso(id), vigencia_inicio date NOT NULL, vigencia_fim date NOT NULL,
  valor_global numeric(14,2), ativo boolean NOT NULL DEFAULT true, observacoes text, criado_em timestamptz DEFAULT now(), atualizado_em timestamptz DEFAULT now(), saldo_atual numeric(14,2), CONSTRAINT chk_frota_contrato_vigencia CHECK (vigencia_fim >= vigencia_inicio));
CREATE TABLE frota_abastecimentos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_hora timestamptz NOT NULL DEFAULT now(), litros numeric NOT NULL, valor_total numeric NOT NULL, litros_ajustado numeric, valor_ajustado numeric, status status_abastecimento_frota NOT NULL DEFAULT 'pendente', contrato_id uuid REFERENCES frota_contratos_combustivel(id));
CREATE FUNCTION frota_inicializar_saldo_contrato() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.valor_global IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.valor_global IS NULL) THEN NEW.saldo_atual := NEW.valor_global; END IF; RETURN NEW; END $$;
CREATE TRIGGER trg_frota_contrato_saldo_init BEFORE INSERT OR UPDATE ON frota_contratos_combustivel FOR EACH ROW EXECUTE FUNCTION frota_inicializar_saldo_contrato();
CREATE FUNCTION frota_ajustar_saldo_contrato() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status = 'validado' THEN UPDATE frota_contratos_combustivel SET saldo_atual = saldo_atual + coalesce(OLD.valor_ajustado, OLD.valor_total) WHERE id = OLD.contrato_id; END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.status = 'validado' THEN UPDATE frota_contratos_combustivel SET saldo_atual = saldo_atual - coalesce(NEW.valor_ajustado, NEW.valor_total) WHERE id = NEW.contrato_id; END IF; RETURN NULL; END $$;
CREATE TRIGGER trg_frota_abast_saldo AFTER INSERT OR UPDATE OR DELETE ON frota_abastecimentos FOR EACH ROW EXECUTE FUNCTION frota_ajustar_saldo_contrato();
-- dois contratos que já existiam na Frota antes da 487: um com uso e saldo acertado à mão, outro sem valor
INSERT INTO frota_fontes_recurso (id, tipo, codigo, descricao) VALUES (md5('fonte')::uuid, 'orcamentaria', 'FR-01', 'Fundo de exemplo');
INSERT INTO frota_contratos_combustivel (id, numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim, valor_global) VALUES (md5('velho')::uuid, '1/2026', 'Posto Antigo', md5('fonte')::uuid, current_date - 100, current_date + 200, 10000), (md5('semvalor')::uuid, '2/2026', 'Posto Sem Valor', md5('fonte')::uuid, current_date - 100, current_date + 200, NULL);
INSERT INTO frota_abastecimentos (litros, valor_total, status, contrato_id) VALUES (100, 700, 'validado', md5('velho')::uuid), (10, 70, 'validado', md5('semvalor')::uuid);
UPDATE frota_contratos_combustivel SET saldo_atual = 9000 WHERE id = md5('velho')::uuid;
INSERT INTO modulos (chave, nome) VALUES ('frota', 'Frota') ON CONFLICT DO NOTHING;
