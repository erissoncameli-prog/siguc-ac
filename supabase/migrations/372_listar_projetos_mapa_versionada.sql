-- 372 — Mapa das UCs, etapa 0 do WebGIS (docs/mapa-ucs/plano-webgis.md)
--
-- listar_projetos_mapa() é chamada pelo Mapa das UCs (carregarProjetos) desde junho,
-- mas nasceu numa migration aplicada direto no banco (019_projetos_geojson_rpc, de
-- 06/06/2026) que nunca entrou no repositório. Esta migration só a VERSIONA, com o
-- corpo e as permissões exatamente como estão em produção (conferido em 20/12/2026
-- por pg_get_functiondef e proacl). Nenhuma mudança de comportamento.
--
-- Hoje ela devolve todos os projetos com geometria a qualquer usuário logado (a
-- mesma regra da policy de SELECT de projetos_analise). Isso muda na etapa 3 do
-- plano, quando o projeto ganha membros e visibilidade por setor.

CREATE OR REPLACE FUNCTION public.listar_projetos_mapa()
 RETURNS TABLE(id uuid, titulo text, tipo text, status text, uc_nome text, area_calculada_ha numeric, geom_geojson text, alerta_id uuid, criado_em timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    id, titulo, tipo, status, uc_nome, area_calculada_ha,
    ST_AsGeoJSON(geom)::TEXT AS geom_geojson,
    alerta_id, criado_em
  FROM projetos_analise
  WHERE geom IS NOT NULL
    AND status != 'arquivado'
  ORDER BY criado_em DESC;
$function$;

REVOKE ALL ON FUNCTION public.listar_projetos_mapa() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.listar_projetos_mapa() FROM anon;
GRANT EXECUTE ON FUNCTION public.listar_projetos_mapa() TO authenticated, service_role;
