-- 416 — Água: campanha certa e números honestos (entrega 3 da revisão)
--
-- São QUATRO campanhas por ano: duas em cada período de certificação (semestre). O banco guardava duas, e a mais recente cobria a
-- anterior do mesmo ano no mapa e nos gráficos (152 das 450 coletas). A planilha traz período + campanha, que identificam as 450
-- linhas sem repetição; cada campanha é um bloco contínuo de linhas (conferido em docs/qualidade-agua/serie-historica.csv).
--
--   periodo + numero  = o nome oficial: "20º período, 2ª campanha"
--   mes               = mês de referência, também a ordem no tempo: "dez/2026"
--   ordem             = época do ano (primeira: fev a mai · segunda: mai a jul · terceira: ago a nov · quarta: nov a jan). É a régua dos
--                       alertas: março se compara com março. Não é o número da campanha.
--
-- Quem diz a campanha é a DATA DA COLETA, no banco (_agua_campanha_da_data): o que o aparelho manda é ignorado. Desde 2021 a regra acerta
-- todas as coletas da planilha, fora duas datas digitadas errado.

-- ── 1. Campanhas ─────────────────────────────────────────────────────────────
ALTER TABLE agua_campanhas ALTER COLUMN periodo TYPE smallint USING periodo::smallint;
ALTER TABLE agua_campanhas ADD COLUMN IF NOT EXISTS numero smallint, ADD COLUMN IF NOT EXISTS mes date;

CREATE OR REPLACE FUNCTION _agua_campanha_da_data(d date, OUT ano smallint, OUT ordem ordem_campanha_agua)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT (extract(year FROM d) - CASE WHEN extract(month FROM d) = 1 THEN 1 ELSE 0 END)::smallint,
         (CASE WHEN m < 200 OR m > 1115 THEN 'quarta' WHEN m <= 520 THEN 'primeira' WHEN m < 800 THEN 'segunda' ELSE 'terceira' END)::ordem_campanha_agua
  FROM (SELECT extract(month FROM d) * 100 + extract(day FROM d) AS m) x
$$;

-- Campanha nova recebe período, número e mês pela época. Cliente nunca escolhe esses três.
CREATE OR REPLACE FUNCTION agua_campanhas_identificar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user <> 'authenticated' AND NEW.periodo IS NOT NULL THEN RETURN NEW; END IF;
  NEW.periodo := 2 * (NEW.ano - 2026) + CASE WHEN NEW.ordem IN ('primeira', 'segunda') THEN 19 ELSE 20 END;
  NEW.numero  := CASE WHEN NEW.ordem IN ('primeira', 'terceira') THEN 1 ELSE 2 END;
  NEW.mes     := make_date(NEW.ano, CASE NEW.ordem WHEN 'primeira' THEN 3 WHEN 'segunda' THEN 6 WHEN 'terceira' THEN 9 ELSE 12 END, 1);
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_agua_campanhas_identificar BEFORE INSERT ON agua_campanhas
  FOR EACH ROW EXECUTE FUNCTION agua_campanhas_identificar();

CREATE TEMP TABLE _camp ON COMMIT DROP AS
  SELECT x.periodo, x.numero, x.ano, x.ordem::ordem_campanha_agua AS ordem, x.mes::date AS mes, x.linha_de, x.linha_ate FROM (VALUES
    (1,1,2016,'terceira','2016-09-01',2,17), (1,2,2017,'quarta','2017-01-01',18,30), (2,1,2017,'primeira','2017-04-01',31,45),
    (2,2,2017,'segunda','2017-07-01',46,46), (3,1,2017,'terceira','2017-11-01',47,48), (3,2,2018,'primeira','2018-02-01',49,54),
    (4,1,2018,'segunda','2018-05-01',55,60), (5,1,2018,'terceira','2018-08-01',61,73), (5,2,2018,'quarta','2018-11-01',74,89),
    (6,1,2019,'primeira','2019-02-01',90,102), (6,2,2019,'segunda','2019-05-01',103,118), (7,1,2019,'terceira','2019-08-01',119,134),
    (7,2,2019,'quarta','2019-11-01',135,146), (8,1,2020,'primeira','2020-02-01',147,162), (8,2,2020,'quarta','2020-12-01',163,178),
    (9,1,2021,'primeira','2021-02-01',179,191), (9,2,2021,'segunda','2021-06-01',192,206), (10,1,2021,'terceira','2021-09-01',207,223),
    (10,2,2021,'quarta','2021-12-01',224,236), (11,1,2022,'primeira','2022-04-01',237,252), (11,2,2022,'segunda','2022-06-01',253,259),
    (12,1,2022,'terceira','2022-09-01',260,272), (12,2,2022,'quarta','2022-12-01',273,285), (13,1,2023,'primeira','2023-03-01',286,300),
    (13,2,2023,'segunda','2023-06-01',301,313), (14,1,2023,'terceira','2023-09-01',314,326), (14,2,2023,'quarta','2023-12-01',327,339),
    (15,1,2024,'primeira','2024-03-01',340,352), (15,2,2024,'segunda','2024-06-01',353,365), (16,1,2024,'terceira','2024-09-01',366,378),
    (17,1,2025,'primeira','2025-03-01',379,393), (17,2,2025,'segunda','2025-06-01',394,406), (18,1,2025,'terceira','2025-09-01',407,423),
    (18,2,2025,'quarta','2025-12-01',424,436), (19,1,2026,'primeira','2026-03-01',437,451)
  ) x(periodo, numero, ano, ordem, mes, linha_de, linha_ate);

SELECT set_config('app.justificativa', 'Migration 416: coleta religada à campanha verdadeira (período e campanha da planilha original).', true);
-- Nos dois anos com campanha só no 2º semestre ou no começo e no fim, a linha que já existe muda de época.
UPDATE agua_campanhas SET ordem = 'terceira' WHERE ano = 2016 AND ordem = 'primeira';
UPDATE agua_campanhas SET ordem = 'quarta' WHERE ano = 2020 AND ordem = 'segunda';
INSERT INTO agua_campanhas (periodo, numero, ano, ordem, mes) SELECT periodo, numero, ano, ordem, mes FROM _camp
  ON CONFLICT (ano, ordem) DO UPDATE SET periodo = EXCLUDED.periodo, numero = EXCLUDED.numero, mes = EXCLUDED.mes;
UPDATE agua_campanhas SET periodo = 19, numero = 2, mes = '2026-06-01' WHERE ano = 2026 AND ordem = 'segunda';
-- Coletas antigas só com medidas de campo estão como 'completo' desde antes da regra da 310, que recusa qualquer regravação delas, mesmo só da
-- campanha. A regra sai e volta igual nesta transação; nenhuma dessas coletas muda de situação.
ALTER TABLE agua_coletas DROP CONSTRAINT ck_agua_completo_exige_dado_lab;
UPDATE agua_coletas c SET campanha_id = k.id
  FROM _camp x JOIN agua_campanhas k ON k.periodo = x.periodo AND k.numero = x.numero
 WHERE c.linha_origem_planilha BETWEEN x.linha_de AND x.linha_ate AND c.campanha_id IS DISTINCT FROM k.id;
ALTER TABLE agua_coletas ADD CONSTRAINT ck_agua_completo_exige_dado_lab CHECK (
  status <> 'completo' OR (dbo IS NOT NULL OR nitrogenio_total IS NOT NULL OR nitrogenio_amoniacal IS NOT NULL OR nitratos IS NOT NULL
    OR fosforo_total IS NOT NULL OR ortofosfato_dissolvido IS NOT NULL OR solidos_dissolvidos_totais IS NOT NULL OR solidos_suspensao_totais IS NOT NULL
    OR coliformes_termotolerantes IS NOT NULL OR coliformes_totais IS NOT NULL OR escherichia_coli IS NOT NULL OR alcalinidade_total IS NOT NULL
    OR carbono_organico_total IS NOT NULL OR cloreto IS NOT NULL OR condutividade_especifica IS NOT NULL OR descarga_liquida IS NOT NULL)) NOT VALID;
COMMENT ON CONSTRAINT ck_agua_completo_exige_dado_lab ON agua_coletas IS
  'Uma coleta só pode ser marcada completo com pelo menos 1 dos 16 campos de laboratório preenchido — impede laudo "vazio" ser dado como concluído. NOT VALID: 25 linhas históricas grandfathered, regra vale só para escrita nova.';

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM agua_coletas c WHERE c.linha_origem_planilha IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM _camp x WHERE c.linha_origem_planilha BETWEEN x.linha_de AND x.linha_ate)) THEN
    RAISE EXCEPTION '416: há linha da planilha sem campanha.';
  END IF;
  IF EXISTS (SELECT 1 FROM agua_coletas WHERE excluido_em IS NULL AND linha_origem_planilha IS NOT NULL GROUP BY ponto_id, campanha_id HAVING count(*) > 1) THEN
    RAISE EXCEPTION '416: dois registros do mesmo ponto na mesma campanha.';
  END IF;
  IF EXISTS (SELECT 1 FROM agua_campanhas WHERE periodo IS NULL OR numero IS NULL OR mes IS NULL) THEN
    RAISE EXCEPTION '416: campanha sem período, número ou mês.';
  END IF;
END $$;

ALTER TABLE agua_campanhas
  ALTER COLUMN periodo SET NOT NULL, ALTER COLUMN numero SET NOT NULL, ALTER COLUMN mes SET NOT NULL,
  ADD CONSTRAINT ck_agua_campanha_numero CHECK (numero IN (1, 2)),
  ADD CONSTRAINT uq_agua_campanha_periodo UNIQUE (periodo, numero),
  ADD COLUMN nome text GENERATED ALWAYS AS ((ARRAY['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'])[extract(month FROM mes)::int]
    || '/' || extract(year FROM mes)::int::text) STORED,
  ADD COLUMN rotulo text GENERATED ALWAYS AS (periodo::text || 'º período, ' || numero::text || 'ª campanha') STORED;
COMMENT ON COLUMN agua_campanhas.ordem IS 'Época do ano (1 a 4), régua dos alertas. O número oficial da campanha é numero, dentro do período.';

-- ── 2. A data da coleta diz a campanha ───────────────────────────────────────
-- Vale para o app (função 410), para os aparelhos antigos que gravam direto e para a mesa ao corrigir a data. A série importada
-- segue a planilha. Corre depois de trg_agua_coletas_a_direta (ordem alfabética).
CREATE OR REPLACE FUNCTION agua_coletas_campanha() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k record;
BEGIN
  IF NEW.linha_origem_planilha IS NOT NULL OR NEW.data_coleta IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.data_coleta IS NOT DISTINCT FROM OLD.data_coleta THEN RETURN NEW; END IF;
  SELECT * INTO k FROM _agua_campanha_da_data(NEW.data_coleta);
  INSERT INTO agua_campanhas (ano, ordem) VALUES (k.ano, k.ordem) ON CONFLICT (ano, ordem) DO NOTHING;
  SELECT id INTO NEW.campanha_id FROM agua_campanhas c WHERE c.ano = k.ano AND c.ordem = k.ordem;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER trg_agua_coletas_b_campanha BEFORE INSERT OR UPDATE OF data_coleta ON agua_coletas
  FOR EACH ROW EXECUTE FUNCTION agua_coletas_campanha();

-- Troca pontual no corpo que está no banco: aborta se o trecho não aparecer exatamente uma vez.
CREATE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE s text := pg_get_functiondef(f); n int := (length(s) - length(replace(s, de, ''))) / length(de);
BEGIN
  IF n <> 1 THEN RAISE EXCEPTION '416: trecho aparece % vezes em %: %', n, f, de; END IF;
  EXECUTE replace(s, de, para);
END $$;
SELECT pg_temp.trocar(f, de, para) FROM (VALUES
  (1, 'agua_coleta_enviar(jsonb)'::regprocedure, E'  v_ano      smallint := (p->>\'campanha_ano\')::smallint;\n  v_ordem    ordem_campanha_agua := (p->>\'campanha_ordem\')::ordem_campanha_agua;\n', ''),
  (2, 'agua_coleta_enviar(jsonb)', ' OR v_ano IS NULL OR v_ordem IS NULL THEN', ' THEN'),
  (3, 'agua_coleta_enviar(jsonb)', E'  INSERT INTO agua_campanhas (ano, ordem) VALUES (v_ano, v_ordem) ON CONFLICT (ano, ordem) DO NOTHING;\n  SELECT id INTO v.campanha_id FROM agua_campanhas WHERE ano = v_ano AND ordem = v_ordem;\n', ''),
  (4, 'agua_coleta_enviar(jsonb)', '(uuid_cliente, ponto_id, campanha_id, data_coleta', '(uuid_cliente, ponto_id, data_coleta'),
  (5, 'agua_coleta_enviar(jsonb)', '(v_uuid, v.ponto_id, v.campanha_id, v.data_coleta', '(v_uuid, v.ponto_id, v.data_coleta'),
  (6, 'agua_coleta_enviar(jsonb)', 'campanha_id = v.campanha_id, ', ''),
  (7, 'agua_coletas_escrita_direta()', 'v.campanha_id := NEW.campanha_id; ', ''),
  (8, 'agua_avaliar_coleta(uuid,ordem_campanha_agua,jsonb,uuid,uuid)', 'a mediana histórica deste ponto (', 'a mediana histórica ('),
  (9, 'agua_avaliar_coleta(uuid,ordem_campanha_agua,jsonb,uuid,uuid)', 'da faixa histórica deste ponto (', 'da faixa histórica (')
) x(i, f, de, para) ORDER BY i;

-- ── 3. Régua dos alertas por época ───────────────────────────────────────────
-- Com as campanhas misturadas a régua errava mais do que não separar época nenhuma (turbidez, em log: 1,02 × 0,93). Agora: o ponto na
-- mesma época; faltando histórico (menos de 8), o rio na mesma época; depois o ponto, o rio e a série. Coleta excluída fica fora.
CREATE OR REPLACE VIEW vw_agua_valores_longos WITH (security_invoker = true) AS
 SELECT c.id AS coleta_id, c.ponto_id, p.rio, c.campanha_id, ca.ordem, u.parametro, u.valor,
        CASE WHEN agua_parametro_log(u.parametro) THEN ln(GREATEST(u.valor, 0.0001)) ELSE u.valor END AS v_escala
   FROM agua_coletas c
   JOIN agua_pontos_coleta p ON p.id = c.ponto_id
   JOIN agua_campanhas ca ON ca.id = c.campanha_id
  CROSS JOIN LATERAL (VALUES
     ('ph'::text, c.ph), ('od', c.od), ('temp_ar', c.temp_ar), ('temp_amostra', c.temp_amostra), ('turbidez', c.turbidez),
     ('condutividade_eletrica', c.condutividade_eletrica), ('dbo', c.dbo), ('nitrogenio_total', c.nitrogenio_total),
     ('nitrogenio_amoniacal', c.nitrogenio_amoniacal), ('nitratos', c.nitratos), ('fosforo_total', c.fosforo_total),
     ('ortofosfato_dissolvido', c.ortofosfato_dissolvido), ('solidos_dissolvidos_totais', c.solidos_dissolvidos_totais),
     ('solidos_suspensao_totais', c.solidos_suspensao_totais), ('coliformes_termotolerantes', c.coliformes_termotolerantes),
     ('coliformes_totais', c.coliformes_totais), ('escherichia_coli', c.escherichia_coli), ('alcalinidade_total', c.alcalinidade_total),
     ('carbono_organico_total', c.carbono_organico_total), ('cloreto', c.cloreto), ('condutividade_especifica', c.condutividade_especifica),
     ('descarga_liquida', c.descarga_liquida)) u(parametro, valor)
  WHERE u.valor IS NOT NULL AND c.excluido_em IS NULL
    AND agua_valor_plausivel(u.parametro, u.valor, c.temp_amostra) IS DISTINCT FROM 'impossivel';

CREATE OR REPLACE VIEW vw_agua_baseline_ponto WITH (security_invoker = true) AS
 WITH g AS MATERIALIZED (
   SELECT ponto_id, rio, ordem, parametro, count(*) AS n,
          CASE GROUPING(ponto_id, rio, ordem) WHEN 2 THEN 1 WHEN 4 THEN 2 WHEN 3 THEN 3 WHEN 5 THEN 4 ELSE 5 END AS nivel,
          percentile_cont(ARRAY[0.10, 0.25, 0.50, 0.75, 0.90]) WITHIN GROUP (ORDER BY v_escala::double precision) AS q
     FROM vw_agua_valores_longos
    GROUP BY parametro, GROUPING SETS ((ponto_id, ordem), (rio, ordem), (ponto_id), (rio), ())
   HAVING count(*) >= 8
 ), pts AS MATERIALIZED ( -- lido uma vez: a RLS chama pode_ver por linha (~1 ms), e dentro do JOIN a régua levava 8 s
   SELECT id, rio FROM agua_pontos_coleta
 ), e AS (
   SELECT DISTINCT ON (p.id, g.parametro, o.ordem) p.id AS ponto_id, g.parametro, o.ordem, g.nivel, g.n, g.q, agua_parametro_log(g.parametro) AS em_log
     FROM pts p
    CROSS JOIN unnest(enum_range(NULL::ordem_campanha_agua)) o(ordem)
     JOIN g ON (g.nivel IN (1, 3) AND g.ponto_id = p.id OR g.nivel IN (2, 4) AND g.rio = p.rio OR g.nivel = 5)
           AND (g.nivel > 2 OR g.ordem = o.ordem)
    ORDER BY p.id, g.parametro, o.ordem, g.nivel
 )
 SELECT ponto_id, parametro, ordem, (ARRAY['ponto_campanha', 'rio_campanha', 'ponto', 'rio', 'serie'])[nivel] AS base, n,
        CASE WHEN em_log THEN exp(q[3]) ELSE q[3] END AS mediana,
        CASE WHEN em_log THEN exp(q[1]) ELSE q[1] END AS usual_inf,
        CASE WHEN em_log THEN exp(q[5]) ELSE q[5] END AS usual_sup,
        CASE WHEN q[4] <= q[2] THEN NULL WHEN em_log THEN exp(q[2] - 3 * (q[4] - q[2])) ELSE q[2] - 3 * (q[4] - q[2]) END AS lim_inf,
        CASE WHEN q[4] <= q[2] THEN NULL WHEN em_log THEN exp(q[4] + 3 * (q[4] - q[2])) ELSE q[4] + 3 * (q[4] - q[2]) END AS lim_sup
   FROM e;

-- ── 4. CONAMA: quantos dos limites da classe foram de fato medidos ───────────
-- Sem violação e com parâmetro faltando não é "conforme": é avaliação parcial (conama_conforme fica NULL e os dois números dizem por quê).
CREATE OR REPLACE FUNCTION agua_conama_avaliados(p_classe classe_enquadramento_agua, p_od numeric, p_dbo numeric, p_turbidez numeric,
  p_coliformes_termotolerantes numeric, p_ph numeric, p_fosforo_total numeric, OUT avaliados int, OUT limites int)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT count(*) FILTER (WHERE CASE parametro WHEN 'od' THEN p_od WHEN 'dbo' THEN p_dbo WHEN 'turbidez' THEN p_turbidez
           WHEN 'coliformes_termotolerantes' THEN p_coliformes_termotolerantes WHEN 'ph' THEN p_ph WHEN 'fosforo_total' THEN p_fosforo_total END IS NOT NULL)::int,
         NULLIF(count(*), 0)::int
    FROM agua_limites_conama WHERE classe = p_classe
$$;

CREATE OR REPLACE VIEW vw_agua_coletas_detalhe WITH (security_invoker = true) AS
 SELECT c.id, c.ponto_id, c.campanha_id, c.laboratorio_id, c.data_coleta, c.hora_coleta, c.coletor_id,
    COALESCE(c.coletor_nome, u.nome_completo) AS coletor_nome,
    c.localizacao, c.foto_url, c.laudo_url, c.temp_ar, c.temp_amostra, c.ph, c.od, c.turbidez, c.condutividade_eletrica, c.dbo,
    c.nitrogenio_total, c.nitrogenio_amoniacal, c.nitratos, c.fosforo_total, c.ortofosfato_dissolvido, c.solidos_dissolvidos_totais,
    c.solidos_suspensao_totais, c.coliformes_termotolerantes, c.coliformes_totais, c.escherichia_coli, c.alcalinidade_total,
    c.carbono_organico_total, c.cloreto, c.condutividade_especifica, c.descarga_liquida, c.censurados, c.status, c.quarentena_motivo,
    c.observacoes, c.linha_origem_planilha, c.criado_por, c.criado_em, c.atualizado_em,
    p.codigo_ana, p.nome AS ponto_nome, p.municipio AS ponto_municipio, p.rio AS ponto_rio, p.bacia AS ponto_bacia, p.classe_enquadramento,
    p.uc_id, st_y(p.geom) AS ponto_lat, st_x(p.geom) AS ponto_lng, ca.ano AS campanha_ano, ca.ordem AS campanha_ordem,
    l.nome AS laboratorio_nome, st_y(c.localizacao) AS lat, st_x(c.localizacao) AS lng,
    d.delta AS delta_temperatura, (c.temp_ar IS NULL OR c.temp_amostra IS NULL) AS delta_temperatura_neutro,
    d.od_sat AS od_saturacao, d.solidos AS solidos_totais, q.iqa, agua_iqa_faixa(q.iqa) AS iqa_faixa, k.fora AS conama_violacoes,
    CASE WHEN k.fora IS NULL THEN NULL WHEN cardinality(k.fora) > 0 THEN false WHEN n.avaliados = n.limites THEN true END AS conama_conforme,
    c.codigo_amostra, c.excluido_em, c.excluido_por, c.exclusao_justificativa, d.dist AS distancia_ponto_metros,
    agua_gps_faixa(d.dist) AS gps_confirmacao, c.origem_dados, c.data_recebimento_laboratorio, c.equipamento_id, eq.nome AS equipamento_nome,
    ca.mes AS campanha_mes, ca.nome AS campanha_nome, ca.rotulo AS campanha_rotulo, n.avaliados AS conama_avaliados, n.limites AS conama_limites
   FROM agua_coletas c
   JOIN agua_pontos_coleta p ON p.id = c.ponto_id
   JOIN agua_campanhas ca ON ca.id = c.campanha_id
   LEFT JOIN agua_laboratorios l ON l.id = c.laboratorio_id
   LEFT JOIN agua_equipamentos eq ON eq.id = c.equipamento_id
   LEFT JOIN usuarios u ON u.id = c.coletor_id
  CROSS JOIN LATERAL (SELECT abs(c.temp_amostra - c.temp_ar) AS delta, agua_od_saturacao(c.od, c.temp_amostra) AS od_sat,
      CASE WHEN c.solidos_dissolvidos_totais IS NOT NULL OR c.solidos_suspensao_totais IS NOT NULL
           THEN COALESCE(c.solidos_dissolvidos_totais, 0) + COALESCE(c.solidos_suspensao_totais, 0) END AS solidos,
      st_distance(c.localizacao::geography, p.geom::geography)::numeric AS dist) d
  CROSS JOIN LATERAL (SELECT agua_calcular_iqa(d.od_sat, c.coliformes_termotolerantes, c.ph, c.dbo, c.nitrogenio_total, c.fosforo_total,
      d.delta, c.turbidez, d.solidos) AS iqa) q
  CROSS JOIN LATERAL (SELECT agua_conama_violacoes(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph,
      c.fosforo_total) AS fora) k
  CROSS JOIN LATERAL agua_conama_avaliados(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph, c.fosforo_total) n
  WHERE c.excluido_em IS NULL;

-- ── 5. Painel público: mesmas colunas de sempre + campanha, avaliação e "menor que" ──
-- Continuam de fora: coletor, GPS do aparelho, foto, laudo, observações, código da amostra (não existem como coluna aqui).
DROP FUNCTION IF EXISTS agua_publico_coletas();
CREATE FUNCTION agua_publico_coletas()
RETURNS TABLE (ponto_id uuid, ponto_nome text, codigo_ana text, ponto_municipio text, ponto_rio text, ponto_bacia text,
  classe_enquadramento classe_enquadramento_agua, campanha_id uuid, campanha_ano integer, campanha_ordem ordem_campanha_agua, data_coleta date,
  status status_coleta_agua, iqa numeric, iqa_faixa text, conama_violacoes text[], temp_ar numeric, temp_amostra numeric, ph numeric, od numeric,
  turbidez numeric, condutividade_eletrica numeric, dbo numeric, nitrogenio_total numeric, nitrogenio_amoniacal numeric, nitratos numeric,
  fosforo_total numeric, ortofosfato_dissolvido numeric, solidos_dissolvidos_totais numeric, solidos_suspensao_totais numeric,
  coliformes_termotolerantes numeric, coliformes_totais numeric, escherichia_coli numeric, alcalinidade_total numeric, carbono_organico_total numeric,
  cloreto numeric, condutividade_especifica numeric, descarga_liquida numeric,
  campanha_mes date, campanha_nome text, campanha_rotulo text, conama_avaliados integer, conama_limites integer, censurados jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.nome, p.codigo_ana, p.municipio, p.rio, p.bacia, p.classe_enquadramento, c.campanha_id, ca.ano, ca.ordem, c.data_coleta, c.status,
    q.iqa, agua_iqa_faixa(q.iqa),
    agua_conama_violacoes(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph, c.fosforo_total),
    c.temp_ar, c.temp_amostra, c.ph, c.od, c.turbidez, c.condutividade_eletrica, c.dbo, c.nitrogenio_total, c.nitrogenio_amoniacal, c.nitratos,
    c.fosforo_total, c.ortofosfato_dissolvido, c.solidos_dissolvidos_totais, c.solidos_suspensao_totais, c.coliformes_termotolerantes,
    c.coliformes_totais, c.escherichia_coli, c.alcalinidade_total, c.carbono_organico_total, c.cloreto, c.condutividade_especifica, c.descarga_liquida,
    ca.mes, ca.nome, ca.rotulo, n.avaliados, n.limites, c.censurados
  FROM agua_coletas c
  JOIN agua_pontos_coleta p ON p.id = c.ponto_id
  JOIN agua_campanhas ca ON ca.id = c.campanha_id
  CROSS JOIN LATERAL (SELECT agua_calcular_iqa(agua_od_saturacao(c.od, c.temp_amostra), c.coliformes_termotolerantes, c.ph, c.dbo,
      c.nitrogenio_total, c.fosforo_total, abs(c.temp_amostra - c.temp_ar), c.turbidez,
      CASE WHEN c.solidos_dissolvidos_totais IS NOT NULL OR c.solidos_suspensao_totais IS NOT NULL
           THEN COALESCE(c.solidos_dissolvidos_totais, 0) + COALESCE(c.solidos_suspensao_totais, 0) END) AS iqa) q
  CROSS JOIN LATERAL agua_conama_avaliados(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph, c.fosforo_total) n
  WHERE c.excluido_em IS NULL AND p.ativo
  ORDER BY c.data_coleta
$$;

-- ── 6. Permissões ────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION _agua_campanha_da_data(date), agua_campanhas_identificar(), agua_coletas_campanha() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION agua_conama_avaliados(classe_enquadramento_agua, numeric, numeric, numeric, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION agua_conama_avaliados(classe_enquadramento_agua, numeric, numeric, numeric, numeric, numeric, numeric) TO authenticated;
REVOKE ALL ON FUNCTION agua_publico_coletas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION agua_publico_coletas() TO anon, authenticated;
