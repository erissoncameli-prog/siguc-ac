-- 488: a reforma administrativa publicada, no Quadro de pessoal.
-- Lei Complementar nº 528, de 1º/01/2027 (Diário Oficial nº 14.428, de 02/01/2027), com efeitos a contar de 06/01/2027. Comparada com o arquivo do Diário Oficial em 02/01/2027:
-- os 20 valores de cargo em comissão e de auxílio são os mesmos do projeto que a 482 trouxe.
--
-- 1. Cargos e auxílio passam a conferidos, com a lei como fonte. Linha que alguém já tiver mudado pela tela não é tocada.
-- 2. Funções de confiança (FCPE): a lei mantém a função (LC 419/2022, art. 52, II e § 6º), mas o Anexo IV, que dizia os valores, virou a tabela do CDAI. A partir de 06/01/2027 ficam sem valor,
--    até alguém dizer qual vale. Os valores de antes continuam guardados, com a data deles.
-- 3. Empregado público: o art. 6º, II, vincula à SEMA os técnicos em gestão ambiental do quadro em extinção do IGESAC (Lei nº 3.779/2021), concursados e regidos pela CLT. É tipo de vínculo próprio.
--    Como o efetivo, pode receber o auxílio (art. 55-A, § 1º) e continua com o vínculo dele ao ocupar cargo em comissão.
-- Rodar de novo não muda nada.

-- ── 1. Cargos em comissão e auxílio ─────────────────────────
UPDATE servidor_simbolos s SET valor = l.valor, fonte = 'Lei Complementar nº 528/2027 (DOE nº 14.428)', conferido = true, atualizado_em = clock_timestamp()
  FROM (VALUES ('NES-1', NULL::numeric), ('NES-2', NULL), ('CDAE-1', 13318.34), ('CDAE-2', 19251.20), ('CDAE-3', 20586.35), ('CDAS-1', 6232.98), ('CDAS-2', 7167.93), ('CDAS-3', 9479.58),
    ('CDAI-1', 1902.62), ('CDAI-2', 2663.66), ('CDAI-3', 3462.76), ('CDAI-4', 4328.46), ('CDAI-5', 5194.15),
    ('ASE-1', 433.15), ('ASE-2', 606.41), ('ASE-3', 848.97), ('ASE-4', 1188.56), ('ASE-5', 1545.13), ('ASE-6', 2008.67), ('ASE-7', 3329.58), ('ASE-8', 4812.80), ('ASE-9', 5146.59)) l(codigo, valor)
 WHERE s.codigo = l.codigo AND s.desde = '2027-01-06' AND NOT s.conferido AND s.fonte = 'Projeto de Lei Complementar nº 33/2026';

-- ── 2. Funções de confiança ─────────────────────────────────
INSERT INTO servidor_simbolos (codigo, desde, especie, grupo, valor, quem_concede, nota, fonte, ordem)
SELECT codigo, '2027-01-06', especie, grupo, NULL, quem_concede, 'A lei mantém a função, mas não diz mais o valor: o Anexo IV agora é a tabela do CDAI. Confirme com a DIGEP antes de usar.', 'Lei Complementar nº 528/2027 (DOE nº 14.428)', ordem
  FROM servidor_simbolos WHERE codigo LIKE 'FCPE-%' AND desde = '2023-03-01' ON CONFLICT DO NOTHING;
UPDATE servidor_simbolos SET nota = 'Valores até 05/01/2027: a Lei Complementar nº 528/2027 trocou o anexo que os trazia', conferido = true, atualizado_em = clock_timestamp()
 WHERE codigo LIKE 'FCPE-%' AND desde = '2023-03-01' AND NOT conferido AND fonte = 'Lei Complementar nº 419/2022, Anexo IV';

-- ── 3. Empregado público ────────────────────────────────────
INSERT INTO servidor_vinculo_tipos (codigo, nome, ordem, desde, prazo, cobra_prazo, campos) VALUES
  ('empregado', 'Empregado público', 15, 'Entrou em', NULL, false, '[{"k":"cargo","r":"Emprego","t":"texto","cobra":true,"ph":"Técnico em gestão ambiental","dica":"O emprego do concurso, pela CLT. A função que exerce fica no cadastro."},{"k":"matricula","r":"Matrícula","t":"texto"}]')
ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, ordem = EXCLUDED.ordem, desde = EXCLUDED.desde, prazo = EXCLUDED.prazo, cobra_prazo = EXCLUDED.cobra_prazo, campos = EXCLUDED.campos;

-- Troca um trecho no corpo que está no banco; para se não achar exatamente um
CREATE OR REPLACE FUNCTION pg_temp.troca488(p_funcao text, p_de text, p_para text) RETURNS void LANGUAGE plpgsql AS $t$
DECLARE c text := pg_get_functiondef(p_funcao::regprocedure);
BEGIN
  IF position(p_para IN c) > 0 THEN RETURN; END IF;
  IF (length(c) - length(replace(c, p_de, ''))) <> length(p_de) THEN RAISE EXCEPTION '488: o trecho de % não foi achado uma vez só', p_funcao; END IF;
  EXECUTE replace(c, p_de, p_para);
END $t$;
DO $d$ BEGIN
  PERFORM pg_temp.troca488('pessoal_funcao(jsonb)', $x$tipo IN ('efetivo', 'cedido')$x$, $x$tipo IN ('efetivo', 'empregado', 'cedido')$x$);
  PERFORM pg_temp.troca488('pessoal_funcao(jsonb)', 'de quem é efetivo ou cedido. Para os outros', 'de quem é efetivo, empregado público ou cedido. Para os outros');
END $d$;
