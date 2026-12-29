-- Migrations 461 e 463: o que conta como setor, com os tipos do organograma em vigor, e os nomes anteriores. Usa as pessoas do 05.
\set ON_ERROR_STOP 1
TRUNCATE tarefas, notificacoes CASCADE; TRUNCATE t;
CREATE FUNCTION uni(s text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM unidades_organizacionais WHERE sigla = s $$;
CREATE FUNCTION sigla_de(s text) RETURNS text LANGUAGE sql AS $$ SELECT sigla FROM unidades_organizacionais WHERE id = _tarefa_setor(uni(s)) $$;
INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) VALUES ('GABIN/ADJ', 'Gabinete do Secretário Adjunto', 'gabinete', uni('SECRETARIA')), ('CIGMA', 'Centro Integrado de Geoprocessamento', 'centro', uni('SECRETARIA')),
  ('GABIN', 'Gabinete do Secretário', 'gabinete', uni('SECRETARIA')), ('CI', 'Controle Interno', 'assessoria', uni('SECRETARIA')), ('ASDAF', 'Assessoria da Diretoria de Administração', 'assessoria', uni('DAF')), ('CEMAF', 'Conselho Estadual de Meio Ambiente', 'colegiado', uni('SECRETARIA'));
INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) VALUES ('ASCOM', 'Assessoria de Comunicação', 'assessoria', uni('GABIN')), ('CIMAS', 'Divisão dos Centros Integrados', 'divisao', uni('GABIN/ADJ')), ('UCGEO', 'Unidade Central de Geoprocessamento', 'assessoria', uni('CIGMA')), ('DIMAL', 'Divisão de Infraestrutura', 'divisao', uni('DAF'));
INSERT INTO unidades_organizacionais (sigla, nome, tipo, pai_id) VALUES ('SETLOG', 'Setorial de Transporte e Logística', 'setorial', uni('DIMAL')), ('NUGZEE', 'Núcleo do Zoneamento', 'nucleo', uni('UCGEO'));

SELECT ok(sigla_de(a) = b, format('%s é do setor %s', a, b)) FROM (VALUES ('SECRETARIA', 'SECRETARIA'), ('GABIN/ADJ', 'GABIN/ADJ'), ('CIMAS', 'GABIN/ADJ'), ('CIGMA', 'CIGMA'), ('UCGEO', 'CIGMA'), ('NUGZEE', 'CIGMA'),
  ('ASCOM', 'ASCOM'), ('CI', 'CI'), ('ASDAF', 'DAF'), ('DIMAL', 'DAF'), ('SETLOG', 'DAF'), ('DUC', 'DEUC'), ('DEBIO', 'DEBIO')) z(a, b);

-- ── departamento que vira coordenadoria: quem trabalha lá continua vendo só o dele ──
SELECT eu(5), nova('bio', '{6}'), eu(1), nova('dir', '{1}');
SELECT eu(6), ok(_tarefa_papel_com(x, p(6), _tarefa_alcance(p(6)), _tarefa_setores(p(6)), false) IS NULL, 'antes, a técnica da biodiversidade não vê a tarefa da diretora') FROM tarefas x WHERE id = c('dir');
UPDATE unidades_organizacionais SET sigla = 'CBIO', nome = 'Coordenadoria de Biodiversidade', tipo = 'coordenacao' WHERE sigla = 'DEBIO';
SELECT ok(_tarefa_papel_com(x, p(6), _tarefa_alcance(p(6)), _tarefa_setores(p(6)), false) IS NULL, 'depois, também não') FROM tarefas x WHERE id = c('dir');
SELECT ok(_tarefa_setores(p(6)) = ARRAY[uni('CBIO')] AND _tarefa_chefias(p(5)) = ARRAY[uni('CBIO')], 'a coordenadoria segue como setor, com a mesma chefia'),
  ok(_tarefa_papel_com(x, p(5), _tarefa_alcance(p(5)), _tarefa_setores(p(5)), false) = 'criador' AND _tarefa_papel_com(x, p(12), _tarefa_alcance(p(12)), _tarefa_setores(p(12)), false) = 'chefia', 'e quem substitui a chefia também') FROM tarefas x WHERE id = c('bio');

-- ── Pulso e Comunicados usam a mesma lista ──
SELECT ok((SELECT array_agg(s->>'chave') FROM jsonb_array_elements(_pulso_setores()) s WHERE s->>'chave' !~ '^_') = ARRAY['ASCOM', 'CBIO', 'CI', 'CIGMA', 'DAF', 'DEUC', 'DIMA', 'GABIN', 'GABIN/ADJ', 'SECRETARIA'], 'Pulso: os dez setores, sem divisão, núcleo nem colegiado');
SELECT ok(uni('CBIO') = ANY (_comunicado_setores(p(7))) AND uni('ASCOM') = ANY (_comunicado_setores(p(7))) AND NOT uni('CEMAF') = ANY (_comunicado_setores(p(7))), 'Comunicados: o Super Admin escolhe entre os mesmos'),
  ok(_comunicado_setores(p(1)) @> ARRAY[uni('DIMA'), uni('CBIO'), uni('DEUC')] AND NOT _comunicado_setores(p(1)) && ARRAY[uni('DAF'), uni('CIGMA')], 'e a diretora só os dela');

-- ── nomes anteriores ──
SELECT ok(anteriores = ARRAY['DEBIO', 'Departamento de Biodiversidade'], 'a sigla e o nome antigos ficam guardados') FROM unidades_organizacionais WHERE sigla = 'CBIO';
UPDATE unidades_organizacionais SET nome = 'Divisão de infraestrutura' WHERE sigla = 'DIMAL'; UPDATE unidades_organizacionais SET nome = 'Coordenadoria da Biodiversidade' WHERE sigla = 'CBIO'; UPDATE unidades_organizacionais SET nome = 'Coordenadoria de Biodiversidade' WHERE sigla = 'CBIO';
SELECT ok((SELECT anteriores FROM unidades_organizacionais WHERE sigla = 'DIMAL') = '{}', 'acento e maiúscula não são outro nome'), ok((SELECT cardinality(anteriores) FROM unidades_organizacionais WHERE sigla = 'CBIO') = 3, 'e nada se repete');
SELECT ok(_presenca_lotacao(a) IS NOT DISTINCT FROM b, format('"%s" é %s', a, coalesce(b, 'de fora'))) FROM (VALUES ('DEBIO', 'CBIO'), ('Depto de Biodiversidade', 'CBIO'), ('cbio', 'CBIO'), ('Transporte', NULL), ('SETLOG', 'DAF'), ('GABIN/ADJ', 'GABIN/ADJ'), ('CEMAF', NULL), ('Conselho Estadual de Meio Ambiente', NULL)) z(a, b);
UPDATE unidades_organizacionais SET sigla = 'SEMA' WHERE sigla = 'SECRETARIA';
SELECT ok(_presenca_lotacao(a) = 'SEMA', format('"%s" é SEMA', a)) FROM (VALUES ('SEMA'), ('SEMA-AC'), ('SECRETARIA'), ('Secretaria de Estado do Meio Ambiente')) z(a);
SELECT ok(NOT has_function_privilege('anon', '_unidade_e_setor(uuid)', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_unidade_e_setor(uuid)', 'EXECUTE'), 'a regra é interna');
SELECT 'TUDO CERTO';
