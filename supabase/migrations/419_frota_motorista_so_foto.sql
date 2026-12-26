-- 419: no próprio cadastro, o motorista troca só a foto. CNH, validade, CPF, situação e o resto são do setor de transporte
-- (quem edita a Frota, mesmo que também seja motorista). Amplia a trava da 418, que cobria só a situação. Rotina do servidor passa.
CREATE OR REPLACE FUNCTION frota_motorista_situacao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.usuario_id
     AND to_jsonb(NEW) - 'foto_url' - 'atualizado_em' IS DISTINCT FROM to_jsonb(OLD) - 'foto_url' - 'atualizado_em'
     AND NOT pode_editar('frota') THEN
    RAISE EXCEPTION 'Os dados do motorista são alterados pelo setor de transporte';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION frota_motorista_situacao() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_frota_mot_situacao BEFORE UPDATE ON frota_motoristas
  FOR EACH ROW EXECUTE FUNCTION frota_motorista_situacao();
