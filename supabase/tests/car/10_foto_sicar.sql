-- Teste da foto diária do SICAR (migrations 376/376b/376c).
-- Roda em PRODUÇÃO dentro de uma transação que termina com RAISE: nada fica
-- gravado. Só roda com as tabelas vazias (antes da 1ª carga) — depois disso,
-- rodar num banco de teste. Resultado esperado: "TUDO CERTO (desfeito): R1 R2 R3".
-- Rodadas, com imóveis sintéticos dentro da FE do Antimary (UC-016):
--   R1 linha de base: grava sem evento; imóvel fora da UC não entra.
--   R2: cancelado (com a data observada), desenho mudou, sumiu, novo, CAR antigo que entrou na UC.
--   R3: voltou (só "voltou", sem "entrou"), saiu da UC (mudou de desenho para fora).
DO $$
DECLARE
  uc uuid; p geometry; fora geometry; e1 uuid; e2 uuid; e3 uuid; r1 jsonb; r2 jsonb; r3 jsonb;
  ok text := ''; ger jsonb;
BEGIN
  IF EXISTS (SELECT 1 FROM car_sicar_execucoes) THEN RAISE EXCEPTION 'tabelas já têm dado — teste não roda'; END IF;
  SELECT id, ST_PointOnSurface(geom), ST_SetSRID(ST_MakePoint(ST_XMax(geom)+0.05, ST_YMax(geom)+0.05),4326)
    INTO uc, p, fora FROM unidades_conservacao WHERE codigo='UC-016';
  INSERT INTO car_sicar_execucoes DEFAULT VALUES RETURNING id INTO e1;
  INSERT INTO car_sicar_staging(execucao_id, cod_imovel, props, geom) VALUES
   (e1,'T-A','{"status_imovel":"AT","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(p,0.002))),
   (e1,'T-B','{"status_imovel":"AT","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(ST_Translate(p,0.006,0),0.002))),
   (e1,'T-C','{"status_imovel":"CA","dat_criacao":"2018-01-01T00:00:00Z"}', ST_Multi(ST_Expand(ST_Translate(p,0,0.006),0.002))),
   (e1,'T-D','{"status_imovel":"AT","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(fora,0.002)));
  r1 := car_sicar_processar(e1);
  IF NOT (r1->>'linha_base')::bool OR (r1->>'eventos')::int <> 0 OR (r1->>'na_area')::int <> 3 THEN RAISE EXCEPTION 'R1 falhou %', r1; END IF;
  IF (SELECT count(*) FROM car_sicar_imoveis) <> 3 THEN RAISE EXCEPTION 'R1 imoveis'; END IF;
  IF (SELECT situacao_desde FROM car_sicar_imoveis WHERE cod_imovel='T-C') IS NOT NULL THEN RAISE EXCEPTION 'R1 situacao_desde deveria ser NULL'; END IF;
  ok := ok || 'R1 ';
  UPDATE car_sicar_execucoes SET concluida_em = now() - interval '1 day' WHERE id = e1;
  UPDATE car_sicar_imoveis SET ultimo_visto_em = now() - interval '1 day';
  INSERT INTO car_sicar_execucoes DEFAULT VALUES RETURNING id INTO e2;
  INSERT INTO car_sicar_staging(execucao_id, cod_imovel, props, geom) VALUES
   (e2,'T-A','{"status_imovel":"CA","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(p,0.002))),
   (e2,'T-B','{"status_imovel":"AT","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(ST_Translate(p,0.006,0),0.003))),
   (e2,'T-D','{"status_imovel":"AT","dat_criacao":"2019-01-01T00:00:00Z"}', ST_Multi(ST_Expand(fora,0.002))),
   (e2,'T-N', jsonb_build_object('status_imovel','PE','dat_criacao', now()), ST_Multi(ST_Expand(p,0.0019))),
   (e2,'T-O','{"status_imovel":"AT","dat_criacao":"2015-05-05T00:00:00Z"}', ST_Multi(ST_Expand(ST_Translate(p,-0.006,0),0.002)));
  r2 := car_sicar_processar(e2);
  ger := r2->'resumo';
  IF (ger->>'cancelado')::int IS DISTINCT FROM 1 OR (ger->>'poligono_mudou')::int IS DISTINCT FROM 1
     OR (ger->>'sumiu')::int IS DISTINCT FROM 1 OR (ger->>'novo')::int IS DISTINCT FROM 1
     OR (ger->>'entrou_na_uc')::int IS DISTINCT FROM 1 OR (r2->>'eventos')::int <> 5 OR (r2->>'linha_base')::bool THEN
    RAISE EXCEPTION 'R2 falhou %', r2; END IF;
  IF (SELECT situacao_desde_min IS NULL OR situacao_desde IS NULL FROM car_sicar_imoveis WHERE cod_imovel='T-A') THEN RAISE EXCEPTION 'R2 data observada do cancelamento'; END IF;
  IF (SELECT sumiu_em FROM car_sicar_imoveis WHERE cod_imovel='T-C') IS NULL THEN RAISE EXCEPTION 'R2 sumiu_em'; END IF;
  IF (SELECT uc_id FROM car_sicar_eventos WHERE execucao_id=e2 AND tipo='novo') IS DISTINCT FROM uc THEN RAISE EXCEPTION 'R2 uc do novo'; END IF;
  ok := ok || 'R2 ';
  UPDATE car_sicar_execucoes SET concluida_em = now() - interval '12 hours' WHERE id = e2;
  INSERT INTO car_sicar_execucoes DEFAULT VALUES RETURNING id INTO e3;
  INSERT INTO car_sicar_staging(execucao_id, cod_imovel, props, geom) VALUES
   (e3,'T-A','{"status_imovel":"CA"}', ST_Multi(ST_Expand(p,0.002))),
   (e3,'T-B','{"status_imovel":"AT"}', ST_Multi(ST_Expand(ST_Translate(fora,0.01,0),0.002))),
   (e3,'T-C','{"status_imovel":"CA"}', ST_Multi(ST_Expand(ST_Translate(p,0,0.006),0.002))),
   (e3,'T-D','{"status_imovel":"AT"}', ST_Multi(ST_Expand(fora,0.002))),
   (e3,'T-N','{"status_imovel":"PE"}', ST_Multi(ST_Expand(p,0.0019))),
   (e3,'T-O','{"status_imovel":"AT"}', ST_Multi(ST_Expand(ST_Translate(p,-0.006,0),0.002)));
  r3 := car_sicar_processar(e3);
  ger := r3->'resumo';
  IF (ger->>'voltou')::int IS DISTINCT FROM 1 OR (ger->>'saiu_da_uc')::int IS DISTINCT FROM 1 OR (r3->>'eventos')::int <> 2 THEN
    RAISE EXCEPTION 'R3 falhou %', r3; END IF;
  IF (SELECT ativo FROM car_sicar_imovel_uc WHERE cod_imovel='T-B') THEN RAISE EXCEPTION 'R3 B ainda ativo na UC'; END IF;
  IF (SELECT sumiu_em FROM car_sicar_imoveis WHERE cod_imovel='T-C') IS NOT NULL THEN RAISE EXCEPTION 'R3 C sumiu_em'; END IF;
  ok := ok || 'R3';
  RAISE EXCEPTION 'TUDO CERTO (desfeito): % | r2=% | r3=%', ok, r2, r3;
END $$;
