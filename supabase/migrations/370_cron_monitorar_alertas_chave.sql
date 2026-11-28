-- 370 — Coleta de alertas DETER consertada (28/11/2026)
-- Achado pela integração com o DIMA: o último alerta DETER era de 19/10/2026.
--
-- 1) AGENDAMENTO (aplicado direto no banco; a chave NÃO fica no repositório)
--    O job pg_cron `monitorar-alertas-diario` (jobid 1, 09:00 UTC) chamava a Edge Function
--    monitorar-alertas (verify_jwt = true) com o texto literal "Bearer <SERVICE_ROLE_KEY>": o
--    marcador nunca foi trocado. O cron registrava "succeeded" (só confere que o net.http_post
--    saiu) e a função respondia 401 todo dia. Os alertas gravados vieram de rodadas manuais
--    (25/09 e 19/10). O cabeçalho foi copiado, dentro do banco, do job `ingest-focos-diario`:
--      select cron.alter_job(1, command := replace(
--        (select command from cron.job where jobid = 1), 'Bearer <SERVICE_ROLE_KEY>',
--        'Bearer ' || (regexp_match((select command from cron.job where jobid = 5), 'Bearer ([A-Za-z0-9._-]+)'))[1]));
--    Ao trocar a service_role, trocar também nos jobs 1, 5 e 19 (as chaves ficam no comando do cron).
--    E-mails: antes de religar, conferido que não havia alerta crítico/alto (nenhum aviso antigo possível).
--
-- 2) COLETA (supabase/functions/monitorar-alertas/index.ts)
--    buscarDETER pedia "200 alertas quaisquer do retângulo" (maxFeatures=200, sem data nem ordem):
--    cada rodada gravava alertas ANTIGOS ainda não vistos e nunca os recentes. Agora pede
--    uf='AC' e view_date dos últimos 45 dias, do mais recente para o mais antigo. Também:
--    data_referencia = view_date (antes lia `data_imagem`, que não existe, e caía na data da
--    coleta), tipo pela classname do INPE, polígono gravado (o gatilho calcula área e
--    severidade), município (ano_deter é coluna calculada pelo banco).
--
-- 3) API (fn_apix_alertas): "últimos N dias" passa a ser pela data do evento (data_referencia).
--
-- 4) DADOS ANTIGOS — APLICADO em 28/11/2026 com autorização do dono (2.253 registros: datas reais
--    de 2018 a 17/11/2026; 341 passaram a degradação). Comando usado:
--    os DETER já gravados têm data_referencia = dia da coleta e tipo sempre 'desmatamento'.
--    A data e a classe reais estão em raw_data.
--
--    update public.alertas_ambientais a set
--      data_referencia = (a.raw_data->>'view_date')::date,
--      municipio = coalesce(a.municipio, a.raw_data->>'municipality'),
--      tipo = (case a.raw_data->>'classname'
--               when 'DEGRADACAO' then 'degradacao' when 'CS_DESORDENADO' then 'degradacao'
--               when 'CS_GEOMETRICO' then 'degradacao' when 'CICATRIZ_DE_QUEIMADA' then 'degradacao'
--               else 'desmatamento' end)::tipo_alerta
--    where a.fonte = 'DETER' and (a.raw_data->>'view_date') ~ '^\d{4}-\d{2}-\d{2}';
--
--    Área e severidade desses antigos continuam aproximadas (o polígono não foi guardado).

create or replace function public.fn_apix_alertas(p_dias integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'data_referencia' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', a.id, 'tipo', a.tipo, 'severidade', a.severidade, 'fonte', a.fonte,
      'uc_nome', coalesce(a.uc_nome, u.nome), 'municipio', a.municipio, 'area_ha', a.area_ha,
      'data_referencia', a.data_referencia, 'data_deteccao', a.data_deteccao,
      'lat', round(st_y(a.geom)::numeric, 6), 'lng', round(st_x(a.geom)::numeric, 6),
      'poligono', case when a.poligono is not null
        then st_asgeojson(st_simplifypreservetopology(a.poligono, 0.00002), 6)::jsonb end
    ) x
    from alertas_ambientais a
    left join unidades_conservacao u on u.id = a.uc_id
    where a.ativo and a.tipo <> 'queimada' and a.geom is not null
      and a.data_referencia >= (now() at time zone 'America/Rio_Branco')::date - greatest(1, least(coalesce(p_dias, 7), 90))
      and geo_ponto_no_acre(st_y(a.geom), st_x(a.geom))
    order by a.data_referencia desc
    limit 1000
  ) s
$$;
revoke all on function public.fn_apix_alertas(integer) from public, anon, authenticated;
grant execute on function public.fn_apix_alertas(integer) to service_role;
