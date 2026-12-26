-- 407 — Frota: frota_notificar e frota_registrar_inspecao são peças internas das RPCs da viagem (o checklist viaja dentro
-- da saída e da chegada, migration 204). Só são chamadas por funções SECURITY DEFINER do mesmo dono, que não dependem
-- de GRANT. Nenhuma tela nem o app as chama direto.
REVOKE EXECUTE ON FUNCTION public.frota_notificar(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.frota_registrar_inspecao(uuid, public.momento_inspecao_frota, jsonb, text) FROM PUBLIC, anon, authenticated;
