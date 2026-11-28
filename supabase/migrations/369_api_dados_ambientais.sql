-- 369 — API de dados ambientais (somente leitura) para outros sistemas
-- Primeiro cliente: DIMA (Plataforma de Gestão de Projetos, mesmo autor), que
-- LÊ do SIGUC os alertas DETER, os focos de calor, as séries anuais e, para o
-- relatório do CAR, embargos e autorizações de supressão (decisão E-1 do
-- inventário do Mapa do DIMA, 28/11/2026). O DIMA não coleta nada disso.
--
-- Desenho (mesmo padrão da API do DIMA):
--   • chave própria por cliente, guardada só como SHA-256 (api_externa_clientes);
--   • Edge Function `api-dados-ambientais` (verify_jwt false) confere a chave e
--     chama as funções abaixo com service_role; NENHUMA tem EXECUTE para
--     anon/authenticated;
--   • trilha em api_externa_acessos (cliente, rota, status, quando);
--   • limite por minuto por cliente.
-- Dado entregue: público (INPE, NASA, IBAMA/IMAC, SINAFLOR). Da ASV saem só
-- número, datas, área, situação e polígono — NUNCA CPF/CNPJ, detentor ou nome
-- do imóvel. Do embargo não sai a descrição (texto livre).
-- Recorte pelo Acre: o mesmo do mapa (geo_ponto_no_acre / dentro_acre).

create table if not exists public.api_externa_clientes (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null,
  chave_hash     text not null unique check (chave_hash ~ '^[0-9a-f]{64}$'),
  escopos        text[] not null default array['ambiental'],
  limite_minuto  integer not null default 240 check (limite_minuto between 1 and 5000),
  ativo          boolean not null default true,
  expira_em      timestamptz,
  ultimo_uso_em  timestamptz,
  criado_em      timestamptz not null default now(),
  observacao     text
);
alter table public.api_externa_clientes enable row level security;
revoke all on public.api_externa_clientes from public, anon, authenticated;
comment on table public.api_externa_clientes is
  'Clientes da API de dados ambientais (Edge Function api-dados-ambientais). Chave só como SHA-256. Sem policy: só service_role. Revogar = ativo=false. Migration 369.';

create table if not exists public.api_externa_acessos (
  id          bigserial primary key,
  cliente_id  uuid not null references public.api_externa_clientes(id),
  rota        text not null,
  status      integer not null,
  ms          integer,
  criado_em   timestamptz not null default now()
);
create index if not exists api_externa_acessos_cli_idx on public.api_externa_acessos (cliente_id, criado_em desc);
alter table public.api_externa_acessos enable row level security;
revoke all on public.api_externa_acessos from public, anon, authenticated;
comment on table public.api_externa_acessos is 'Trilha da API de dados ambientais (sem dado pessoal: o cliente é um sistema). Migration 369.';

-- ── Autenticação e trilha ────────────────────────────────────────────────
create or replace function public.fn_apix_cliente(p_hash text)
returns table(id uuid, nome text, escopos text[], limite_minuto integer, usados_minuto integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.escopos, c.limite_minuto,
         (select count(*)::int from api_externa_acessos a where a.cliente_id = c.id and a.criado_em > now() - interval '1 minute')
    from api_externa_clientes c
   where c.chave_hash = lower(p_hash) and c.ativo and (c.expira_em is null or c.expira_em > now())
$$;

create or replace function public.fn_apix_registrar(p_cliente uuid, p_rota text, p_status integer, p_ms integer)
returns void language sql security definer set search_path = public as $$
  insert into api_externa_acessos (cliente_id, rota, status, ms) values (p_cliente, left(p_rota, 80), p_status, p_ms);
  update api_externa_clientes set ultimo_uso_em = now() where id = p_cliente;
$$;

-- ── Alertas DETER (sem queimada: fogo vem de focos) ──────────────────────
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
      and a.data_deteccao >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 7), 90)))
      and geo_ponto_no_acre(st_y(a.geom), st_x(a.geom))
    order by a.data_deteccao desc
    limit 1000
  ) s
$$;

-- ── Focos de calor recentes (FIRMS e BDQueimadas) ────────────────────────
create or replace function public.fn_apix_focos(p_dias integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', f.id, 'lat', f.lat, 'lon', f.lon, 'data_hora', f.data_hora, 'satelite', f.satelite,
      'fonte', f.fonte, 'frp', f.frp, 'confianca', f.confianca, 'municipio', f.municipio, 'uc_nome', u.nome
    ) x
    from focos_calor f
    left join unidades_conservacao u on u.id = f.uc_id
    where f.fonte in ('FIRMS', 'BDQUEIMADAS')
      and f.data_hora >= now() - make_interval(days => greatest(1, least(coalesce(p_dias, 3), 30)))
      and geo_ponto_no_acre(f.lat, f.lon)
    order by f.data_hora desc
    limit 5000
  ) s
$$;

-- ── Séries anuais (linha do tempo) ───────────────────────────────────────
create or replace function public.fn_apix_resumo_anual()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'focos', (select coalesce(jsonb_agg(to_jsonb(f) - 'atualizado_em' order by f.ano), '[]') from focos_resumo_ano f),
    'prodes', (select coalesce(jsonb_agg(jsonb_build_object('ano', p.ano, 'poligonos', p.poligonos, 'area_ha', p.area_ha) order by p.ano), '[]') from prodes_resumo_ano p),
    'prodes_taxa', (select coalesce(jsonb_agg(jsonb_build_object('ano', t.ano, 'km2', t.km2, 'tipo', t.tipo, 'km2_estimado', t.km2_estimado, 'divulgado_em', t.divulgado_em) order by t.ano), '[]') from prodes_taxa_ano t where t.uf = 'AC'),
    'temporada', 'A série de focos é da temporada de fogo (1º/jul a 4/nov), igual à linha do tempo do SIGUC.'
  )
$$;

-- Focos de um ano (vw_focos_linha_tempo = definição única da linha do tempo)
create or replace function public.fn_apix_focos_ano(p_ano integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('lat', v.lat, 'lon', v.lon, 'source', v.source, 'frp', v.frp, 'data', v.acq_date)), '[]')
    from (select * from vw_focos_linha_tempo where ano = p_ano::smallint limit 1500) v
$$;

-- Focos por ano dentro de um polígono (imóvel do CAR), mesma série
create or replace function public.fn_apix_focos_poligono(p_geojson text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g geometry;
begin
  g := st_setsrid(st_geomfromgeojson(p_geojson), 4326);
  if st_area(g::geography) > 2e9 then raise exception 'APIX_POLIGONO_GRANDE'; end if;  -- 200 mil ha
  return (select coalesce(jsonb_agg(jsonb_build_object('ano', ano, 'focos', n) order by ano), '[]')
    from (select v.ano, count(*) n from vw_focos_linha_tempo v
           where v.lon between st_xmin(g) and st_xmax(g) and v.lat between st_ymin(g) and st_ymax(g)
             and st_contains(g, st_setsrid(st_makepoint(v.lon, v.lat), 4326))
           group by v.ano) s);
end $$;

-- ── Embargos e ASV no retângulo (relatório do CAR) ───────────────────────
create or replace function public.fn_apix_embargos(p_xmin float8, p_ymin float8, p_xmax float8, p_ymax float8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', e.id, 'fonte', e.fonte, 'num_termo', e.num_termo, 'num_auto', e.num_auto,
      'data_embargo', e.data_embargo, 'situacao', e.situacao, 'data_desembargo', e.data_desembargo,
      'area_ha', e.area_ha, 'municipio', e.municipio, 'cod_car', e.cod_car,
      'geojson', st_asgeojson(case when geometrytype(e.geom) like '%POLYGON' then st_simplifypreservetopology(e.geom, 0.00002) else e.geom end, 6)::jsonb) x
    from embargos_ambientais e
    where (p_xmax - p_xmin) * (p_ymax - p_ymin) <= 4   -- no máximo ~2°×2°
      and e.geom && st_makeenvelope(p_xmin, p_ymin, p_xmax, p_ymax, 4326)
    order by e.data_embargo desc nulls last
    limit 500
  ) s
$$;

create or replace function public.fn_apix_asv(p_xmin float8, p_ymin float8, p_xmax float8, p_ymax float8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', a.id, 'numero', coalesce(a.nro_autorizacao, a.num_asv), 'cod_imovel', a.cod_imovel,
      'municipio', a.municipio, 'area_ha', a.area_ha, 'data_emissao', a.data_emissao, 'data_validade', a.data_validade,
      'tipo_supressao', a.tipo_supressao, 'situacao', coalesce(a.situacao, a.status), 'atividade', a.atividade,
      'finalidade', a.finalidade, 'orgao', a.orgao_ambiental,
      'geojson', st_asgeojson(st_simplifypreservetopology(a.geom, 0.00002), 6)::jsonb) x
    from sinaflor_asv a
    where (p_xmax - p_xmin) * (p_ymax - p_ymin) <= 4
      and a.geom is not null and a.geom && st_makeenvelope(p_xmin, p_ymin, p_xmax, p_ymax, 4326)
    order by a.data_emissao desc nulls last
    limit 500
  ) s
$$;

-- ── Última coleta de cada fonte (substitui o "Testar APIs") ──────────────
create or replace function public.fn_apix_coletas()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'alertas', (select coalesce(jsonb_object_agg(fonte, ultima), '{}') from (select fonte::text, max(data_deteccao) ultima from alertas_ambientais where tipo <> 'queimada' group by 1) a),
    'focos', (select coalesce(jsonb_object_agg(fonte, ultima), '{}') from (select fonte, max(data_hora) ultima from focos_calor where fonte in ('FIRMS','BDQUEIMADAS') group by 1) f),
    'embargos', (select coalesce(jsonb_object_agg(fonte, jsonb_build_object('em', executado_em, 'ok', ok)), '{}') from car_embargos_atualizacao()),
    'asv', (select max(atualizado_em) from sinaflor_asv),
    'focos_resumo', (select max(atualizado_em) from focos_resumo_ano),
    'prodes_resumo', (select max(atualizado_em) from prodes_resumo_ano),
    'agora', now()
  )
$$;

-- Nenhuma função da API é executável por cliente do Supabase: só a Edge Function (service_role).
do $$ declare f text; begin
  foreach f in array array['fn_apix_cliente(text)','fn_apix_registrar(uuid,text,integer,integer)','fn_apix_alertas(integer)',
    'fn_apix_focos(integer)','fn_apix_resumo_anual()','fn_apix_focos_ano(integer)','fn_apix_focos_poligono(text)',
    'fn_apix_embargos(double precision,double precision,double precision,double precision)',
    'fn_apix_asv(double precision,double precision,double precision,double precision)','fn_apix_coletas()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ── 369b: ASV também pelo ponto e pelo código do CAR ─────────────────────
-- Conferido em 28/11/2026: as 46 ASV não têm polígono (geom nulo), todas têm
-- ponto (lat/lon) e 10 têm o código do imóvel. A busca aceita os dois.
create or replace function public.fn_apix_asv(p_xmin float8, p_ymin float8, p_xmax float8, p_ymax float8, p_cods text[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', a.id, 'numero', coalesce(a.nro_autorizacao, a.num_asv), 'cod_imovel', a.cod_imovel,
      'municipio', a.municipio, 'area_ha', a.area_ha, 'data_emissao', a.data_emissao, 'data_validade', a.data_validade,
      'tipo_supressao', a.tipo_supressao, 'situacao', coalesce(a.situacao, a.status), 'atividade', a.atividade,
      'finalidade', a.finalidade, 'orgao', a.orgao_ambiental, 'lat', a.lat, 'lon', a.lon,
      'geojson', case when a.geom is not null then st_asgeojson(st_simplifypreservetopology(a.geom, 0.00002), 6)::jsonb end) x
    from sinaflor_asv a
    where (p_cods is not null and a.cod_imovel = any (p_cods))
       or ((p_xmax - p_xmin) * (p_ymax - p_ymin) <= 4 and (
            (a.geom is not null and a.geom && st_makeenvelope(p_xmin, p_ymin, p_xmax, p_ymax, 4326))
         or (a.lon between p_xmin and p_xmax and a.lat between p_ymin and p_ymax)))
    order by a.data_emissao desc nulls last
    limit 500
  ) s
$$;
create or replace function public.fn_apix_asv(p_xmin float8, p_ymin float8, p_xmax float8, p_ymax float8)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.fn_apix_asv(p_xmin, p_ymin, p_xmax, p_ymax, null::text[])
$$;
revoke all on function public.fn_apix_asv(float8,float8,float8,float8,text[]) from public, anon, authenticated;
grant execute on function public.fn_apix_asv(float8,float8,float8,float8,text[]) to service_role;
revoke all on function public.fn_apix_asv(float8,float8,float8,float8) from public, anon, authenticated;
grant execute on function public.fn_apix_asv(float8,float8,float8,float8) to service_role;
