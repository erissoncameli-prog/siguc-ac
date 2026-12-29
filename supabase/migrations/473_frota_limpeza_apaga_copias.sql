-- 473 — Frota: apaga as cópias das limpezas de teste (409 e 459) e as funções delas, a pedido do dono em 29/12/2026.
-- Sem volta: os registros de teste, com nome, telefone e CNH de pessoas, deixam de existir. As 16 fotos de teste já saíram do Storage.
-- Limpar ou voltar de novo exige uma migration nova; o molde está nas 409 e 459, com teste em supabase/tests/frota/limpeza.
DROP FUNCTION IF EXISTS _frota_limpeza_desfazer();
DROP FUNCTION IF EXISTS _frota_cadastros_desfazer();
DROP FUNCTION IF EXISTS _frota_limpar_testes(timestamptz, jsonb, boolean, uuid[], jsonb);
DROP FUNCTION IF EXISTS _frota_limpar_cadastros(text[], timestamptz, jsonb);
DROP TABLE IF EXISTS frota_limpeza_copia;
DROP TABLE IF EXISTS frota_cadastro_copia;
