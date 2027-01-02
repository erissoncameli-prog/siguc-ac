-- Dados INVENTADOS das telas (tests/fixtures/pessoal.json), tirados do banco de verdade: rodar.sh --exemplo
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', p(n)::text, false) $$;
CREATE FUNCTION uni(s text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM unidades_organizacionais WHERE sigla = s $$;
CREATE FUNCTION srv(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM servidores WHERE nome = n $$;
CREATE FUNCTION cpf(b text) RETURNS text LANGUAGE plpgsql AS $$ DECLARE d text := b; s int; BEGIN FOR k IN 9..10 LOOP SELECT sum(substr(d, i, 1)::int * (k + 2 - i)) INTO s FROM generate_series(1, k) i; d := d || ((s * 10 % 11) % 10)::text; END LOOP; RETURN d; END $$;
-- ids sempre iguais, para o arquivo não mudar a cada geração
CREATE SEQUENCE ids; CREATE FUNCTION prox() RETURNS uuid LANGUAGE sql AS $$ SELECT ('10000000-0000-4000-8000-' || lpad(nextval('ids')::text, 12, '0'))::uuid $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['servidores', 'servidor_vinculos', 'servidor_funcoes', 'terc_contratos', 'terc_postos', 'terc_posto_valores'] LOOP EXECUTE format('ALTER TABLE %I ALTER COLUMN id SET DEFAULT prox()', t); END LOOP; END $$;
-- "hoje" do exemplo é o relógio dos testes de tela: 16/12/2026
CREATE OR REPLACE FUNCTION _pes_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT '2026-12-16'::date $$;
UPDATE cargo_ocupacoes SET data_inicio = '2026-03-02'; UPDATE delegacoes_temporarias SET data_inicio = '2026-12-14', data_fim = '2026-12-21';
TRUNCATE servidor_vinculos, servidor_funcoes, servidor_cpf, servidores CASCADE;
UPDATE usuarios SET cargo = CASE nome_completo WHEN 'Carlos Lima' THEN 'Geógrafo' WHEN 'Tiago Melo' THEN 'Gestor da unidade' END WHERE nome_completo <> 'Bia Castro';

SELECT eu(7), pessoal_cadastrador(p(13), true); SELECT eu(13);
SELECT pessoal_contrato('{"empresa":"Limpa Tudo Ltda.","numero":"10/2025","cnpj":"11222333000181","inicio":"2025-01-01","fim":"2027-12-31","objeto":"Limpeza e copa das unidades da sede.","fonte":"Tesouro Estadual","valor_global":"350000","valor_mensal":"13530"}'::jsonb), pessoal_contrato('{"empresa":"Asseio Bom","numero":"4/2024","inicio":"2024-06-01","fim":"2026-10-31"}'::jsonb), pessoal_contrato('{"empresa":"Vigia Certo","numero":"7/2026","inicio":"2026-08-01"}'::jsonb);
CREATE FUNCTION con(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM terc_contratos WHERE numero = n $$;
CREATE FUNCTION pos(n text, c text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM terc_postos WHERE nome = n AND contrato_id = con(c) $$;
SELECT pessoal_posto(jsonb_build_object('contrato', con('10/2025'), 'nome', 'Servente de limpeza', 'jornada', '44 h por semana', 'quantidade', 3, 'salario', '1500', 'custo', '4200', 'desde', '2025-01-01'));
SELECT pessoal_posto_valor(jsonb_build_object('posto', pos('Servente de limpeza', '10/2025'), 'salario', '1650.50', 'custo', '4510', 'desde', '2026-05-01', 'motivo', 'Convenção coletiva'));
SELECT pessoal_posto(jsonb_build_object('contrato', con('10/2025'), 'nome', 'Copeira', 'quantidade', 1)), pessoal_posto(jsonb_build_object('contrato', con('4/2024'), 'nome', 'Servente de limpeza', 'quantidade', 2, 'salario', '1400', 'custo', '3900', 'desde', '2024-06-01'));

SELECT pessoal_salvar(jsonb_build_object('nome', 'Marta Rios', 'funcao', 'Servente', 'unidade_id', uni('DAF'), 'cpf', cpf('123456789'))), pessoal_salvar(jsonb_build_object('nome', 'Nélio Sá', 'funcao', 'Vigia', 'unidade_id', uni('DAF'))), pessoal_salvar(jsonb_build_object('nome', 'Rosa Pio', 'funcao', 'Engenheira', 'unidade_id', uni('DUC'), 'chefia', true)),
  pessoal_salvar(jsonb_build_object('nome', 'Caio Sul', 'funcao', 'Estagiário', 'unidade_id', uni('DEBIO'))), pessoal_salvar(jsonb_build_object('nome', 'SARA DIAS', 'funcao', 'Assistente', 'unidade_id', uni('DAF'))), pessoal_salvar(jsonb_build_object('nome', 'Zilda Antiga', 'funcao', 'Copeira', 'unidade_id', uni('DAF')));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'terceirizado', 'desde', '2024-06-01', 'posto_id', pos('Servente de limpeza', '4/2024')));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'terceirizado', 'desde', '2025-01-01', 'posto_id', pos('Servente de limpeza', '10/2025'), 'motivo', 'Passou para o contrato 10/2025, Limpa Tudo Ltda.'));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Nélio Sá'), 'tipo', 'terceirizado', 'desde', '2024-06-01', 'posto_id', pos('Servente de limpeza', '4/2024')));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Rosa Pio'), 'tipo', 'efetivo', 'desde', '2012-02-01', 'dados', '{"cargo":"Engenheira agrônoma","matricula":"900-1"}'::jsonb));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Caio Sul'), 'tipo', 'estagiario', 'desde', '2026-02-01', 'previsto_ate', '2026-11-30', 'dados', '{"instituicao":"Faculdade de Teste","curso":"Biologia","bolsa":"900"}'::jsonb));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Zilda Antiga'), 'tipo', 'outro', 'desde', '2020-01-01', 'dados', '{"qual":"Voluntária"}'::jsonb)), pessoal_saiu(srv('Zilda Antiga'), '2026-06-30', 'Mudou de cidade');
SELECT pessoal_vinculo(jsonb_build_object('servidor', p(3), 'tipo', 'comissionado', 'desde', '2026-01-05', 'dados', '{"cargo":"Gestor de unidade","simbolo":"X-1"}'::jsonb));
SELECT pessoal_vinculo(jsonb_build_object('servidor', p(1), 'tipo', 'comissionado', 'desde', '2026-03-02', 'dados', '{"cargo":"Diretora","simbolo":"X-3","ato":"Decreto nº 9/2026","ato_data":"2026-03-01","doe":"DOE nº 14.100"}'::jsonb));
INSERT INTO storage.objects (bucket_id, name) VALUES ('pessoal', p(1) || '/00000000-0000-0000-0000-0000000000aa.pdf');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(1), 'especie', 'chefia', 'unidade_id', uni('DIMA'), 'simbolo', 'X-3', 'portaria', 'Portaria nº 12/2026', 'portaria_data', '2026-03-02', 'doe', 'DOE nº 14.101', 'arquivo', p(1) || '/00000000-0000-0000-0000-0000000000aa.pdf', 'sha256', repeat('a', 64))),
  pessoal_funcao(jsonb_build_object('servidor', p(3), 'especie', 'gratificacao', 'nome', 'Função gratificada', 'simbolo', 'G-1', 'valor', '800', 'portaria', 'Portaria nº 20/2026', 'desde', '2026-04-01'));
SELECT pessoal_funcao(jsonb_build_object('servidor', srv('Rosa Pio'), 'especie', 'comissao', 'nome', 'Assessora técnica', 'simbolo', 'CDAS-1', 'recebe', 'efetivo', 'portaria', 'Decreto nº 31/2026', 'desde', '2026-11-03')),
  pessoal_funcao(jsonb_build_object('servidor', srv('Rosa Pio'), 'especie', 'gratificacao', 'simbolo', 'ASE-3', 'portaria', 'Portaria nº 88/2026', 'desde', '2026-11-03'));
SELECT eu(1), pessoal_ficha(p(3)); SELECT eu(7);
UPDATE pessoal_acessos SET ultima = '2026-12-15T14:00:00Z', dia = '2026-12-15'; UPDATE pessoal_cadastradores SET desde = '2026-12-01T13:00:00Z';
CREATE FUNCTION fichas() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_object_agg(x->>'id', pessoal_ficha((x->>'id')::uuid) || CASE WHEN pessoal_nivel() = 'editar' AND (SELECT perfil FROM usuarios WHERE id = auth.uid()) = 'super_admin' THEN jsonb_build_object('acessos', CASE WHEN x->>'nome' = 'Tiago Melo' THEN '[{"nome":"Diana Prado","o_que":"ficha","ultima":"2026-12-15T14:00:00Z","vezes":1}]' ELSE '[]' END::jsonb) ELSE '{}' END) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x $$;
CREATE FUNCTION visao(n int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN jsonb_build_object('quadro', pessoal_quadro(), 'contratos', pessoal_contratos(), 'fichas', fichas(), 'relatorio', pessoal_relatorio(), 'linhas', pessoal_exportar('xlsx')->'linhas'); END $$;
CREATE FUNCTION minha(n int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(n); RETURN pessoal_minha(); END $$;
\pset format unaligned
\echo EXEMPLO
SELECT jsonb_pretty(jsonb_build_object('admin', visao(7), 'digep', visao(13), 'diretora', visao(1), 'minha', minha(3)));
