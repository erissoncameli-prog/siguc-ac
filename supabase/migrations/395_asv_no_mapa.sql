-- 395 — Autorizações de desmate (ASV/SINAFLOR) no Mapa das UCs
--   1) situacao_atual(sinaflor_asv): prazo encerrado = vencida, mesmo que o IBAMA ainda diga "Emitida".
--      Calculada na leitura (o prazo vence sozinho); a coluna `status` segue sendo o que veio do IBAMA.
--      O PostgREST expõe como coluna: select('status:situacao_atual').
--   2) mapa_asv(): camada do mapa, SEM CPF/CNPJ, detentor e nome do imóvel; diz em que UC o ponto cai.
--   3) mapa_analisar_area e fn_apix_asv: a ASV do IBAMA só tem ponto (geom sempre nulo) e a análise de
--      área procurava polígono — mostrava 0 em qualquer lugar.

create or replace function public.situacao_atual(a public.sinaflor_asv)
returns text language sql stable set search_path = public as $$
  select case when coalesce(a.status, 'vigente') = 'vigente'
                   and a.data_validade < (now() at time zone 'America/Rio_Branco')::date then 'vencida'
              else coalesce(a.status, 'vigente') end
$$;
revoke all on function public.situacao_atual(public.sinaflor_asv) from public, anon;
grant execute on function public.situacao_atual(public.sinaflor_asv) to authenticated, service_role;

create or replace function public.mapa_asv()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(pode_ver('mapa'), false) then
    raise exception 'asv: sem acesso ao Mapa das UCs' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'carga', (select max(atualizado_em) from sinaflor_asv),
    'sem_ponto', (select count(*) from sinaflor_asv where lat is null or lon is null),
    'asv', (select coalesce(jsonb_agg(x order by x->>'data_emissao' desc nulls last), '[]'::jsonb) from (
      select jsonb_build_object('id', a.id, 'numero', coalesce(a.nro_autorizacao, a.num_asv), 'lat', a.lat, 'lon', a.lon,
        'municipio', initcap(a.municipio), 'area_ha', a.area_ha, 'data_emissao', a.data_emissao, 'data_validade', a.data_validade,
        'situacao', situacao_atual(a), 'finalidade', a.finalidade, 'orgao', a.orgao_ambiental, 'cod_imovel', a.cod_imovel,
        'ucs', (select coalesce(jsonb_agg(u.nome order by u.nome), '[]'::jsonb) from unidades_conservacao u
                where u.ativo and u.geom && p.g and st_intersects(u.geom, p.g)),
        'uc_perto', v.nome, 'uc_perto_km', round((v.m / 1000)::numeric, 1)) x
      from sinaflor_asv a
      cross join lateral (select st_setsrid(st_makepoint(a.lon, a.lat), 4326) g) p
      -- a UC mais próxima sai do índice; medir as 21 em geography levava 3 s
      left join lateral (select n.nome, st_distance(st_closestpoint(n.geom, p.g)::geography, p.g::geography) m
                         from (select u.nome, u.geom from unidades_conservacao u where u.ativo and u.geom is not null
                               order by u.geom <-> p.g limit 1) n) v on true
      where a.lat is not null and a.lon is not null) s));
end $$;
revoke all on function public.mapa_asv() from public, anon;
grant execute on function public.mapa_asv() to authenticated;
comment on function public.mapa_asv() is
  'Mapa das UCs — autorizações de supressão (ASV) por ponto, com a UC em que o ponto cai e a mais próxima. Sem dado pessoal. Migration 395.';

-- Troca pontual no corpo que está em produção; para se o trecho não aparecer exatamente uma vez.
do $$
declare
  t record; d text;
begin
  for t in select * from (values
    ('mapa_analisar_area(jsonb)', 'where a.geom is not null and a.geom && g and st_intersects(a.geom, g)',
      'where st_intersects(coalesce(a.geom, st_setsrid(st_makepoint(a.lon, a.lat), 4326)), g)'),
    ('mapa_analisar_area(jsonb)', '''situacao'', coalesce(a.situacao, a.status)', '''situacao'', initcap(situacao_atual(a))'),
    ('fn_apix_asv(float8,float8,float8,float8,text[])', '''situacao'', coalesce(a.situacao, a.status)',
      '''situacao'', case when situacao_atual(a) = ''vencida'' then ''Autorização Vencida'' else coalesce(a.situacao, a.status) end'),
    ('asv_por_imovel(text,text)', 'tipo_supressao, status' || chr(10) || '  FROM sinaflor_asv',
      'tipo_supressao, situacao_atual(sinaflor_asv)' || chr(10) || '  FROM sinaflor_asv')
  ) v(fn, de, para) loop
    d := pg_get_functiondef(('public.' || t.fn)::regprocedure);
    if (length(d) - length(replace(d, t.de, ''))) / length(t.de) <> 1 then
      raise exception '395: trecho não encontrado uma única vez em %', t.fn;
    end if;
    execute replace(d, t.de, t.para);
  end loop;
end $$;
