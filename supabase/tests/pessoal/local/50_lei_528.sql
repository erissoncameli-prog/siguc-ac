-- A lei da reforma publicada (488): valores conferidos, funções de confiança sem valor e empregado público. Continua do 40. 7 é Super Admin.
SELECT eu(7), ok(NOT EXISTS (SELECT 1 FROM servidor_simbolos WHERE fonte LIKE 'Projeto de Lei%'), 'nenhum valor ficou com o projeto como fonte');
SELECT ok((a).valor = 2500 AND (a).conferido AND (d).valor IS NULL AND NOT (d).conferido AND (d).nota LIKE '%Confirme com a DIGEP%', 'função de confiança: com o valor até 05/01/2027, sem valor a partir de 06/01')
  FROM (SELECT _pes_simbolo('FCPE-11', '2027-01-05') a, _pes_simbolo('FCPE-11', '2027-01-06') d) z;

-- ── rodar de novo só pega o que ainda está como a 482 deixou ──
UPDATE servidor_simbolos SET valor = 1, fonte = 'Projeto de Lei Complementar nº 33/2026', conferido = false WHERE codigo = 'ASE-9';
UPDATE servidor_simbolos SET valor = 5, fonte = 'Lei Complementar nº 9/2027', conferido = false WHERE codigo = 'CDAS-3' AND desde = '2027-01-06';
UPDATE servidor_simbolos SET valor = 130, conferido = true, nota = NULL WHERE codigo = 'FCPE-1' AND desde = '2027-01-06';
\i :lei
SELECT ok((_pes_simbolo('ASE-9', '2027-02-01')).valor = 5146.59 AND (_pes_simbolo('ASE-9', '2027-02-01')).conferido, 'o que veio do projeto fica com o valor da lei');
SELECT ok((_pes_simbolo('CDAS-3', '2027-02-01')).valor = 5 AND (_pes_simbolo('FCPE-1', '2027-02-01')).valor = 130, 'o que alguém já mudou pela tela não é tocado');

-- ── empregado público ──
SELECT pessoal_salvar(jsonb_build_object('nome', 'Nilza Prado', 'funcao', 'Técnica', 'unidade_id', uni('DEUC')));
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', srv('Nilza Prado'), 'especie', 'comissao', 'nome', 'Assessora')), 'sem vínculo, sem cargo em comissão à parte', 'empregado público');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Nilza Prado'), 'tipo', 'empregado', 'desde', '2026-02-01')); SELECT ok(falta('Nilza Prado') ILIKE '%emprego%', 'sem dizer o emprego, é cobrado');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Nilza Prado'), 'id', (SELECT id FROM servidor_vinculos WHERE servidor_id = srv('Nilza Prado')), 'tipo', 'empregado', 'desde', '2026-02-01', 'dados', jsonb_build_object('cargo', 'Técnica em gestão ambiental')));
SELECT ok(falta('Nilza Prado') IS NULL, 'com o emprego, não');
SELECT pessoal_funcao(jsonb_build_object('servidor', srv('Nilza Prado'), 'especie', 'comissao', 'nome', 'Assessora', 'simbolo', 'CDAS-1', 'portaria', 'Decreto nº 3/2027', 'desde', '2026-12-01')), pessoal_funcao(jsonb_build_object('servidor', srv('Nilza Prado'), 'especie', 'gratificacao', 'simbolo', 'ASE-3', 'portaria', 'Portaria nº 9/2027', 'desde', '2026-12-01'));
SELECT ok(f->'vinculo'->>'tipo' = 'empregado' AND f->'vinculo'->>'nome' = 'Empregado público' AND jsonb_array_length(f->'comissoes') = 1 AND f->'gratificacoes'->0->'tabela' = '{"valor": 848.97, "conferido": true}', 'recebe o auxílio e ocupa cargo em comissão sem perder o vínculo') FROM pessoal_ficha(srv('Nilza Prado')) f;
SELECT ok(EXISTS (SELECT 1 FROM jsonb_array_elements(pessoal_relatorio()->'pessoas') x WHERE x->>'tipo' = 'empregado') AND jsonb_array_length(pessoal_exportar('xlsx', NULL, 'empregado')->'linhas') = 1, 'entra nos relatórios como tipo próprio');
SELECT ok(NOT has_function_privilege('anon', 'pessoal_funcao(jsonb)', 'EXECUTE') AND has_function_privilege('authenticated', 'pessoal_funcao(jsonb)', 'EXECUTE'), 'a função alterada continua só para quem tem conta');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
