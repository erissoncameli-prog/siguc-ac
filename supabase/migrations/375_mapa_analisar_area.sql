-- 375 · Mapa das UCs — "Analisar área" (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md)
--
-- A pessoa desenha (ou envia, ou escolhe) uma área no mapa e recebe o que há dentro dela.
-- A parte que mora em arquivo do site (UC, TI, assentamentos, municípios, ZEE) é cruzada
-- no navegador; a que mora no banco é cruzada aqui, com PostGIS, numa chamada só:
--   • alertas DETER e outros dos últimos 90 dias (polígono do alerta, senão o ponto);
--   • focos de calor dos últimos 7 dias (FIRMS e BDQueimadas, como o mapa);
--   • focos por ano na temporada de fogo (mesma definição da linha do tempo,
--     focos_linha_tempo_em — série histórica + diário, só a temporada 1º/jul a 4/nov);
--   • embargos ambientais (IBAMA/IMAC) que tocam a área — sem descrição;
--   • autorizações de supressão (ASV/SINAFLOR) — SEM CPF/CNPJ, detentor e nome do imóvel;
--   • ocorrências registradas com ponto na área (só para quem vê Ocorrências).
--
-- Nada é gravado: a análise não fica guardada (decisão do dono, a mesma do DIMA).
-- Acesso: quem vê o Mapa (pode_ver('mapa')). Área máxima: 5 milhões de ha (≈ 1/3 do Acre);
-- os focos por ano só até 1 milhão de ha (a contagem lê a série histórica inteira).

create or replace function public.mapa_analisar_area(p_geojson jsonb)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  g        geometry;
  v_ha     numeric;
  r        jsonb := '{}'::jsonb;
  v_oc     boolean;
begin
  if not coalesce(pode_ver('mapa'), false) then
    raise exception 'analise: sem acesso ao Mapa das UCs';
  end if;
  if p_geojson is null then raise exception 'analise: área não informada'; end if;

  begin
    g := st_makevalid(st_setsrid(st_geomfromgeojson(coalesce(p_geojson->'geometry', p_geojson)::text), 4326));
  exception when others then
    raise exception 'analise: a área enviada não é uma geometria válida';
  end;
  g := st_collectionextract(g, 3);
  if g is null or st_isempty(g) then raise exception 'analise: a área precisa ser um polígono'; end if;

  v_ha := st_area(g::geography) / 10000.0;
  if v_ha > 5000000 then
    raise exception 'analise: área grande demais (% ha); o limite é 5 milhões de ha', round(v_ha);
  end if;

  -- alertas dos últimos 90 dias
  r := r || jsonb_build_object('alertas', (
    select coalesce(jsonb_agg(x order by x->>'data_deteccao' desc), '[]'::jsonb) from (
      select jsonb_build_object(
        'id', a.id, 'tipo', a.tipo, 'fonte', a.fonte, 'severidade', a.severidade,
        'area_ha', a.area_ha, 'data_referencia', a.data_referencia, 'data_deteccao', a.data_deteccao,
        'area_na_analise_ha', case when a.poligono is not null
          then round((st_area(st_intersection(st_makevalid(a.poligono), g)::geography) / 10000.0)::numeric, 2) end,
        'lat', round(st_y(a.geom)::numeric, 6), 'lng', round(st_x(a.geom)::numeric, 6),
        'poligono', case when a.poligono is not null
          then st_asgeojson(st_simplifypreservetopology(a.poligono, 0.00002), 6)::jsonb end) x
      from alertas_ambientais a
      where a.ativo
        and a.data_deteccao >= now() - interval '90 days'
        and coalesce(a.poligono, a.geom) && g
        and st_intersects(coalesce(a.poligono, a.geom), g)
      order by a.data_deteccao desc
      limit 500) s));

  -- focos dos últimos 7 dias
  r := r || jsonb_build_object('focos', (
    select coalesce(jsonb_agg(x order by x->>'data_hora' desc), '[]'::jsonb) from (
      select jsonb_build_object('lat', f.lat, 'lon', f.lon, 'data_hora', f.data_hora,
        'satelite', f.satelite, 'fonte', f.fonte, 'frp', f.frp, 'confianca', f.confianca) x
      from focos_calor f
      where f.fonte in ('FIRMS', 'BDQUEIMADAS')
        and f.data_hora >= now() - interval '7 days'
        and f.geom && g and st_contains(g, f.geom)
      order by f.data_hora desc
      limit 2000) s));

  -- focos por ano (temporada de fogo), mesma regra da linha do tempo
  if v_ha <= 1000000 then
    r := r || jsonb_build_object('focos_ano', (
      select coalesce(jsonb_agg(jsonb_build_object('ano', ano, 'focos', n) order by ano), '[]'::jsonb)
      from (select t.ano, count(*) n from focos_linha_tempo_em(g) t group by t.ano) s));
  else
    r := r || jsonb_build_object('focos_ano', null,
      'focos_ano_nota', 'Focos por ano não calculados: área maior que 1 milhão de ha.');
  end if;

  -- embargos (sem a descrição)
  r := r || jsonb_build_object('embargos', (
    select coalesce(jsonb_agg(x order by x->>'data_embargo' desc nulls last), '[]'::jsonb) from (
      select jsonb_build_object('fonte', e.fonte, 'num_termo', e.num_termo, 'num_auto', e.num_auto,
        'data_embargo', e.data_embargo, 'situacao', e.situacao, 'data_desembargo', e.data_desembargo,
        'area_ha', e.area_ha, 'municipio', e.municipio, 'cod_car', e.cod_car) x
      from embargos_ambientais e
      where e.geom && g and st_intersects(e.geom, g)
      limit 500) s),
    'embargos_carga', (select max(carregado_em) from embargos_ambientais));

  -- ASV (sem CPF/CNPJ, detentor e nome do imóvel)
  r := r || jsonb_build_object('asv', (
    select coalesce(jsonb_agg(x order by x->>'data_emissao' desc nulls last), '[]'::jsonb) from (
      select jsonb_build_object('numero', coalesce(a.nro_autorizacao, a.num_asv), 'cod_imovel', a.cod_imovel,
        'municipio', a.municipio, 'area_ha', a.area_ha, 'data_emissao', a.data_emissao,
        'data_validade', a.data_validade, 'tipo_supressao', a.tipo_supressao,
        'situacao', coalesce(a.situacao, a.status), 'finalidade', a.finalidade) x
      from sinaflor_asv a
      where a.geom is not null and a.geom && g and st_intersects(a.geom, g)
      limit 500) s));

  -- ocorrências (só para quem vê o módulo)
  v_oc := coalesce(pode_ver('ocorrencias'), false);
  if v_oc then
    r := r || jsonb_build_object('ocorrencias', (
      select coalesce(jsonb_agg(x order by x->>'data_ocorrencia' desc nulls last), '[]'::jsonb) from (
        select jsonb_build_object('id', o.id, 'titulo', o.titulo, 'tipo', o.tipo, 'severidade', o.severidade,
          'status', o.status, 'data_ocorrencia', o.data_ocorrencia, 'area_afetada_ha', o.area_afetada_ha) x
        from ocorrencias o
        where o.localizacao is not null and o.localizacao && g and st_intersects(o.localizacao, g)
        limit 500) s));
  else
    r := r || jsonb_build_object('ocorrencias', null);
  end if;

  return r || jsonb_build_object('area_ha', round(v_ha::numeric, 2), 'em', now());
end $$;

revoke all on function public.mapa_analisar_area(jsonb) from public, anon;
grant execute on function public.mapa_analisar_area(jsonb) to authenticated;
comment on function public.mapa_analisar_area(jsonb) is
  'Mapa das UCs — Analisar área (etapa 7): o que o banco tem dentro de uma área (alertas 90 dias, focos 7 dias e por ano, embargos, ASV sem dado pessoal, ocorrências). Nada é gravado. Migration 375.';
