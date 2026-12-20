-- 376d_car_sicar_ucs_revoke.sql
-- A lista de UCs monitoradas só serve ao processamento e ao script (postgres).
-- O painel de segurança apontou a função (definer) executável por authenticated.
REVOKE ALL ON FUNCTION public.car_sicar_ucs_monitoradas() FROM PUBLIC, anon, authenticated;
