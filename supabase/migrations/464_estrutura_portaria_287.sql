-- 464 — Cadastro igual à Portaria SEMA nº 287, de 21/12/2026 (Diário Oficial nº 14.425, de 29/12/2026, p. 467).
-- A 462 seguiu o desenho. A portaria manda seguir o texto do art. 2º (art. 3º) e chama o desenho de complementar (art. 8º). O que muda:
--   · as assessorias, o Controle Interno e as Ouvidorias são do Gabinete do Secretário;
--   · os quatro núcleos do CIGMA são do CIGMA, não da UCGEO; NUMQA e NUHIDRO são do DERHQA, não da DIVRH;
--   · quatro nomes. A DIAA está no desenho e não no texto: fica ativa, por decisão do dono, até a portaria ser retificada.
-- Precisa da 463. Rodar de novo não muda nada.
DO $$
DECLARE v_falta text;
BEGIN
  CREATE TEMP TABLE _p287 (sigla text, nome text, pai text, cargo text) ON COMMIT DROP;
  INSERT INTO _p287 VALUES
    ('ASPLAC', NULL, 'GABIN', NULL), ('ASPEX', NULL, 'GABIN', NULL), ('ASCOM', NULL, 'GABIN', NULL), ('ASSIN', NULL, 'GABIN', NULL), ('ASGOP', NULL, 'GABIN', NULL),
    ('ASBM', NULL, 'GABIN', NULL), ('CONJUR', NULL, 'GABIN', NULL), ('CI', NULL, 'GABIN', NULL), ('OUV', NULL, 'GABIN', NULL),
    ('NUGECC', NULL, 'CIGMA', NULL), ('NUGZEE', NULL, 'CIGMA', NULL), ('NUPPCDQ', NULL, 'CIGMA', NULL), ('NUGMIF', NULL, 'CIGMA', NULL),
    ('NUMQA', NULL, 'DERHQA', NULL), ('NUHIDRO', NULL, 'DERHQA', NULL),
    ('ASDIMA', 'Assessoria de Diretoria de Meio Ambiente', 'DIMA', NULL),
    ('NUGAP', 'Núcleo de Gestão da Área de Relevante Interesse Ecológico Japiim Pentecoste', 'DEUC', NULL),
    ('SIMAMC', 'Sistema Integrado de Meio Ambiente e Mudança do Clima', 'SEMA', NULL),
    ('PRES/SIMAMC', 'Presidência e Comitê Gestor do Sistema Integrado de Meio Ambiente e Mudança do Clima', 'SIMAMC', 'Presidente do Comitê Gestor do SIMAMC'),
    ('PRES/CEMAF', 'Presidência do Conselho Estadual de Meio Ambiente e Floresta', 'CEMAF', 'Presidente do CEMAF'),
    ('SECEX/CEMAF', 'Secretaria-Executiva do Conselho Estadual de Meio Ambiente e Floresta', 'CEMAF', 'Secretário(a)-Executivo(a) do CEMAF');
  SELECT string_agg(s, ', ') INTO v_falta FROM (SELECT sigla AS s FROM _p287 UNION SELECT pai FROM _p287) z WHERE NOT EXISTS (SELECT 1 FROM unidades_organizacionais u WHERE u.sigla = z.s);
  IF v_falta IS NOT NULL THEN RAISE EXCEPTION 'portaria 287: setor que não existe: %', v_falta; END IF;
  UPDATE unidades_organizacionais u SET nome = p.nome FROM _p287 p WHERE u.sigla = p.sigla AND p.nome IS NOT NULL AND u.nome <> p.nome;
  UPDATE unidades_organizacionais u SET pai_id = a.id FROM _p287 p JOIN unidades_organizacionais a ON a.sigla = p.pai WHERE u.sigla = p.sigla AND u.pai_id IS DISTINCT FROM a.id;
  -- mudar o nome refaz o nome do cargo pelo tipo: volta o que a 462 definiu
  UPDATE cargos c SET denominacao = p.cargo FROM _p287 p JOIN unidades_organizacionais u ON u.sigla = p.sigla WHERE c.unidade_org_id = u.id AND p.cargo IS NOT NULL AND c.denominacao <> p.cargo;
END $$;
