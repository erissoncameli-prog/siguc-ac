-- 416: cupom fiscal do abastecimento. O app lê o QR da nota e manda o texto; o banco tira dele a chave de 44 caracteres,
-- que é única por nota. A mesma chave em dois abastecimentos = cupom repetido: o sistema ACUSA (no app e na mesa) e nunca
-- recusa, porque um registro recusado prenderia a fila do celular de quem está em campo.

ALTER TABLE frota_abastecimentos
  ADD COLUMN IF NOT EXISTS cupom_chave text,
  ADD COLUMN IF NOT EXISTS cupom_qr    text;
CREATE INDEX IF NOT EXISTS idx_frota_abast_cupom ON frota_abastecimentos (cupom_chave) WHERE cupom_chave IS NOT NULL;
COMMENT ON COLUMN frota_abastecimentos.cupom_chave IS 'Chave de acesso da NFC-e/NF-e lida no QR (44 caracteres, dígito conferido)';
COMMENT ON COLUMN frota_abastecimentos.cupom_qr    IS 'Endereço de consulta que está no QR, para a gestão abrir a nota na Sefaz';

-- Primeira chave válida dentro do texto do QR. Dígito: módulo 11, pesos 2 a 9 da direita para a esquerda; desde 2026 o CNPJ
-- pode ter letras, que valem o código do caractere menos 48. A mesma regra está em js/frota-cupom.js (fcuChaveOk).
CREATE OR REPLACE FUNCTION _frota_cupom_chave(p_texto text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT x.c FROM (SELECT left(m[1], 44) AS c, ord FROM regexp_matches(upper(left(p_texto, 1000)), '[0-9A-Z]{44,}', 'g') WITH ORDINALITY AS r(m, ord)) x
   WHERE x.c ~ '^\d{6}[0-9A-Z]{12}\d{26}$'
     AND right(x.c, 1) = (SELECT (CASE WHEN s.r < 2 THEN 0 ELSE 11 - s.r END)::text
                            FROM (SELECT sum((ascii(substr(x.c, 44 - i, 1)) - 48) * (2 + (i - 1) % 8)) % 11 AS r FROM generate_series(1, 43) i) s)
   ORDER BY x.ord LIMIT 1
$$;

-- O mesmo registro de sempre (trava de veículo, leitura, 120 minutos, reenvio) e mais o cupom. O nome antigo continua valendo
-- para o app que ainda não se atualizou. Texto que não tem chave válida é ignorado, nunca erro.
CREATE OR REPLACE FUNCTION frota_abastecimento_com_cupom(
  p_veiculo_id uuid, p_medida numeric, p_litros numeric, p_preco_litro numeric, p_valor_total numeric,
  p_tanque_cheio boolean, p_viagem_id uuid DEFAULT NULL, p_posto_nome text DEFAULT NULL,
  p_foto_cupom_url text DEFAULT NULL, p_foto_hodometro_url text DEFAULT NULL,
  p_observacoes text DEFAULT NULL, p_uuid_cliente uuid DEFAULT NULL, p_lat numeric DEFAULT NULL,
  p_lng numeric DEFAULT NULL, p_data_hora timestamptz DEFAULT NULL, p_cupom text DEFAULT NULL)
RETURNS frota_abastecimentos LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_abast frota_abastecimentos := frota_registrar_abastecimento(p_veiculo_id, p_medida, p_litros, p_preco_litro, p_valor_total, p_tanque_cheio,
    p_viagem_id, p_posto_nome, p_foto_cupom_url, p_foto_hodometro_url, p_observacoes, p_uuid_cliente, p_lat, p_lng, p_data_hora);
  v_chave text := _frota_cupom_chave(p_cupom);
BEGIN
  IF v_chave IS NOT NULL THEN
    UPDATE frota_abastecimentos
       SET cupom_chave = v_chave, cupom_qr = CASE WHEN p_cupom ~* '^https?://' AND length(p_cupom) <= 600 THEN p_cupom END
     WHERE id = v_abast.id AND cupom_chave IS NULL   -- reenvio não mexe no que já entrou
     RETURNING * INTO v_abast;
    IF NOT FOUND THEN SELECT * INTO v_abast FROM frota_abastecimentos WHERE uuid_cliente = p_uuid_cliente; END IF;
  END IF;
  RETURN v_abast;
END $$;

-- Este cupom já foi lançado? Rejeitado não conta: o motorista registra de novo com o mesmo cupom.
CREATE OR REPLACE FUNCTION frota_cupom_usado(p_cupom text)
RETURNS TABLE (codigo text, data_hora timestamptz, placa text, meu boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM frota_motoristas m WHERE m.usuario_id = auth.uid() AND m.ativo AND m.status = 'ativo') AND NOT pode_ver('frota') THEN
    RAISE EXCEPTION 'Usuário não está cadastrado como motorista ativo';
  END IF;
  RETURN QUERY SELECT a.codigo, a.data_hora, v.placa, COALESCE(m.usuario_id = auth.uid(), false)
    FROM frota_abastecimentos a JOIN frota_veiculos v ON v.id = a.veiculo_id JOIN frota_motoristas m ON m.id = a.motorista_id
   WHERE a.cupom_chave = _frota_cupom_chave(p_cupom) AND a.status <> 'rejeitado'
   ORDER BY a.data_hora LIMIT 1;
END $$;

-- Postos onde a frota abasteceu nos últimos 180 dias, do mais recente ao mais antigo. O nome é o último que alguém escreveu.
CREATE OR REPLACE FUNCTION frota_postos_recentes() RETURNS TABLE (nome text, cnpj text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM frota_motoristas m WHERE m.usuario_id = auth.uid() AND m.ativo AND m.status = 'ativo') AND NOT pode_ver('frota') THEN
    RAISE EXCEPTION 'Usuário não está cadastrado como motorista ativo';
  END IF;
  RETURN QUERY SELECT x.nome, x.cnpj FROM (
      SELECT DISTINCT ON (COALESCE(substr(a.cupom_chave, 7, 14), lower(btrim(a.posto_nome)))) btrim(a.posto_nome) AS nome, substr(a.cupom_chave, 7, 14) AS cnpj, a.data_hora
        FROM frota_abastecimentos a
       WHERE btrim(COALESCE(a.posto_nome, '')) <> '' AND a.status <> 'rejeitado' AND a.data_hora > now() - interval '180 days'
       ORDER BY COALESCE(substr(a.cupom_chave, 7, 14), lower(btrim(a.posto_nome))), a.data_hora DESC) x
   ORDER BY x.data_hora DESC LIMIT 40;
END $$;

-- View da mesa: as colunas novas entram ao final, sobre a definição ATUAL do banco (molde da 406).
DO $$
DECLARE
  v_def   text := pg_get_viewdef('vw_frota_abastecimentos_detalhe'::regclass);
  v_ponto text := 'v.combustivel';
BEGIN
  IF position('cupom_repetido' IN v_def) > 0 THEN RETURN; END IF;
  IF (length(v_def) - length(replace(v_def, v_ponto, ''))) / length(v_ponto) <> 1 THEN
    RAISE EXCEPTION '416: ponto de troca da view não é único';
  END IF;
  EXECUTE 'CREATE OR REPLACE VIEW vw_frota_abastecimentos_detalhe WITH (security_invoker = true) AS '
    || replace(v_def, v_ponto, v_ponto || $v$, a.cupom_chave, a.cupom_qr, substr(a.cupom_chave, 7, 14) AS posto_cnpj,
      (SELECT string_agg(concat_ws(', ', o.codigo, ov.placa), ' · ' ORDER BY o.data_hora)
         FROM frota_abastecimentos o JOIN frota_veiculos ov ON ov.id = o.veiculo_id
        WHERE o.cupom_chave = a.cupom_chave AND o.id <> a.id AND o.status <> 'rejeitado' AND a.status <> 'rejeitado') AS cupom_repetido$v$);
END $$;

REVOKE ALL ON FUNCTION _frota_cupom_chave(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION frota_abastecimento_com_cupom(uuid, numeric, numeric, numeric, numeric, boolean, uuid, text, text, text, text, uuid, numeric, numeric, timestamptz, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION frota_cupom_usado(text)   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION frota_postos_recentes()   FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION frota_abastecimento_com_cupom(uuid, numeric, numeric, numeric, numeric, boolean, uuid, text, text, text, text, uuid, numeric, numeric, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION frota_cupom_usado(text) TO authenticated;
GRANT EXECUTE ON FUNCTION frota_postos_recentes() TO authenticated;
