-- Relatórios, arquivo registrado e avisos do que vence (migration 483). Continua do 25: 13 cuida do quadro, 7 é Super Admin, 1 é diretora da DIMA, 11 não tem acesso.
CREATE FUNCTION pes(r jsonb, i uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(r->'pessoas') x WHERE x->>'id' = i::text $$;
CREATE FUNCTION con(r jsonb, n text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(r->'contratos') x WHERE x->>'numero' = n $$;
CREATE FUNCTION lin(r jsonb, n text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(r->'linhas') x WHERE x->>'nome' = n $$;

-- ── relatório ──
SELECT eu(13); SELECT ok(jsonb_array_length(r->'pessoas') = (SELECT count(*) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE (x->>'ativo')::boolean) AND jsonb_array_length(r->'pessoas') > 10, 'uma linha por pessoa ativa da lista') FROM pessoal_relatorio() r;
SELECT ok(r::text !~ (SELECT string_agg(nome, '|') FROM servidores) AND r::text !~* 'cpf|salario|nome"', 'sem nome, CPF nem salário'), ok(r->'baixaram' = 'null', 'quem baixou, só o Super Admin vê') FROM pessoal_relatorio() r;
SELECT ok(pes(r, srv('Marta Rios'))->>'tipo' = 'terceirizado' AND pes(r, srv('Marta Rios'))->>'custo' = '4600.00' AND pes(r, srv('Marta Rios'))->>'setor' = uni('DAF')::text, 'terceirizada: o setor e o custo do posto') FROM pessoal_relatorio() r;
SELECT ok((con(r, '4/2026')->>'vagas')::int = (SELECT sum(quantidade) FROM terc_postos q JOIN terc_contratos c ON c.id = q.contrato_id WHERE c.numero = '4/2026' AND q.ativo) AND con(r, '4/2026')->'custo_previsto' <> 'null', 'contrato: vagas e custo previsto'),
  ok(con(r, '10/2025') IS NULL, 'contrato que terminou e não tem ninguém fica de fora') FROM pessoal_relatorio() r;
INSERT INTO terc_contratos (empresa, numero, fim) VALUES ('Sem Valor', '77/2026', '2099-01-01'); INSERT INTO terc_postos (contrato_id, nome, quantidade) SELECT id, 'Vigia', 3 FROM terc_contratos WHERE numero = '77/2026';
SELECT ok(con(pessoal_relatorio(), '77/2026')->'custo_previsto' = 'null' AND con(pessoal_relatorio(), '77/2026')->>'vagas' = '3', 'posto sem custo: o total do contrato não sai pela metade');
SELECT eu(1); SELECT ok(NOT (r->>'tudo')::boolean AND (SELECT bool_and((x->>'setor')::uuid = ANY ((_pes_escopo(p(1))).setores)) FROM jsonb_array_elements(r->'pessoas') x) AND jsonb_array_length(r->'pessoas') = jsonb_array_length((SELECT jsonb_agg(x) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE (x->>'ativo')::boolean)),
  'diretora: só a diretoria dela, e cada pessoa num setor dela'), ok(r::text !~ 'valor_mensal|vagas|custo_previsto' AND con(r, '77/2026') IS NULL, 'e sem o valor dos contratos') FROM pessoal_relatorio() r;
SELECT ok(_pes_setor(ROW(p(1), false, false, false, ARRAY[uni('DUC')])::pes_escopo, jsonb_populate_record(NULL::pes_pessoa, jsonb_build_object('setores', jsonb_build_array(uni('DAF'), uni('DUC'))))) = uni('DUC')
  AND _pes_setor(ROW(p(7), true, true, true, '{}'::uuid[])::pes_escopo, jsonb_populate_record(NULL::pes_pessoa, jsonb_build_object('setores', jsonb_build_array(uni('DAF'), uni('DUC'))))) = uni('DAF'), 'quem tem dois setores conta num só: no que a diretora vê');
SELECT eu(11); DO $$ BEGIN PERFORM pessoal_relatorio(); RAISE EXCEPTION 'FALHOU: passou'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok quem não tem acesso não lê o relatório'; END $$;
DO $$ BEGIN PERFORM pessoal_exportar('xlsx'); RAISE EXCEPTION 'FALHOU: passou'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok nem baixa'; END $$;

-- ── arquivo ──
SELECT eu(13); SELECT ok(r->'linhas' = 'null' AND (r->>'pessoas')::int = jsonb_array_length(pessoal_relatorio()->'pessoas'), 'PDF: só a conta, sem nomes') FROM pessoal_exportar('pdf') r;
SELECT ok(lin(r, 'Marta Rios')->>'empresa' = 'Asseio Bom' AND lin(r, 'Marta Rios')->>'setor' = 'DAF' AND lin(r, 'ROSA PIO')->>'cargo' = 'Analista' AND lin(r, 'ROSA PIO')->>'matricula' = '55', 'planilha: a relação com o vínculo de cada um'),
  ok(r::text !~* 'cpf|salario|custo|\*\*\*' AND r::text !~ '4600|1700', 'sem CPF, salário nem custo'), ok(lin(r, 'Diana Prado')->>'chefia' = 'DIMA', 'e quem chefia') FROM pessoal_exportar('xlsx') r;
SELECT ok((r->>'pessoas')::int = (SELECT count(*) FROM jsonb_array_elements(pessoal_relatorio()->'pessoas') x WHERE x->>'setor' IN (uni('DAF')::text, uni('DIGEP')::text)) AND lin(r, 'Paula Digep') IS NOT NULL, 'setor: leva o que fica abaixo dele') FROM pessoal_exportar('xlsx', uni('DAF')) r;
SELECT ok((SELECT bool_and(x->>'vinculo' IS NULL) FROM jsonb_array_elements(r->'linhas') x), 'sem vínculo também se filtra') FROM pessoal_exportar('xlsx', NULL, 'nenhum') r;
SELECT recusa('SELECT pessoal_exportar(''doc'')', 'formato estranho', 'PDF ou Excel'), recusa('SELECT pessoal_exportar(''pdf'', NULL, ''inventado'')', 'vínculo que não existe', 'não existe'), recusa(format('SELECT pessoal_exportar(''pdf'', %L)', p(99)), 'setor sem ninguém', 'Não há ninguém');
SELECT eu(1); SELECT ok((SELECT bool_and(x->>'setor' <> 'DAF') FROM jsonb_array_elements(r->'linhas') x) AND (r->>'pessoas')::int = jsonb_array_length(pessoal_relatorio()->'pessoas'), 'diretora baixa só a diretoria dela') FROM pessoal_exportar('xlsx') r;
SELECT recusa(format('SELECT pessoal_exportar(''xlsx'', %L)', uni('DAF')), 'e não a de outro', 'Não há ninguém');
SELECT eu(7); SELECT ok(jsonb_array_length(r->'baixaram') = 5 AND r->'baixaram'->0->>'nome' = 'Diana Prado' AND (SELECT count(*) FROM jsonb_array_elements(r->'baixaram') x WHERE x->>'setor' = 'DAF') = 1, 'cada arquivo baixado fica registrado, com quem e quantas pessoas; recusado não conta') FROM pessoal_relatorio() r;

-- ── avisos ──
CREATE FUNCTION dia(d date) RETURNS int LANGUAGE sql AS $$ SELECT set_config('t.hoje', d::text, false); SELECT renovacoes_rotina() $$;
CREATE FUNCTION abertos() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(string_agg(titulo || ' | ' || mensagem, ' ## ' ORDER BY titulo), '') FROM notificacoes WHERE meta->>'modulo' = 'renovacao' AND status <> 'resolvida' $$;
UPDATE terc_contratos SET fim = NULL; UPDATE terc_contratos SET fim = '2030-06-30' WHERE numero = '4/2026';
SELECT ok(dia('2030-02-01') = 0, 'mais de 120 dias antes: nada'), ok(dia('2030-03-10') = 1 AND dia('2030-03-11') = 0, 'a 120 dias, um aviso, e não repete');
SELECT ok((SELECT array_agg(destinatario_id) = ARRAY[p(13)] FROM notificacoes WHERE meta->>'subtipo' = 'renova_contrato-terceirizado'), 'vai para quem cuida do pessoal, e não para o Super Admin');
SELECT ok(abertos() LIKE 'Termina em 30/06/2030: contrato 4/2026, Asseio Bom | % pessoas trabalham por ele. Se foi renovado, corrija a data em Contratos.' AND abertos() !~ (SELECT string_agg(nome, '|') FROM servidores), 'diz o contrato e quantas pessoas, sem nome de ninguém');
SELECT ok(dia('2030-05-05') = 1 AND abertos() NOT LIKE '%##%', 'a 60 dias vem outro, e o de antes se resolve'), ok(dia('2030-06-10') = 1 AND abertos() NOT LIKE '%##%', 'a 30 dias também'), ok(dia('2030-07-02') = 1 AND abertos() LIKE 'Terminou em 30/06/2030%Passe a equipe%', 'terminou com gente: avisa');
UPDATE terc_contratos SET fim = '2032-06-30' WHERE numero = '4/2026'; SELECT ok(dia('2030-07-03') = 0 AND abertos() = '', 'corrigiu a data: o aviso some sozinho');
SELECT ok(dia('2032-06-15') = 1 AND abertos() LIKE 'Termina em 30/06/2032%', 'e perto da data nova avisa de novo'); SELECT dia('2030-07-03');
UPDATE terc_contratos SET encerrado_em = '2030-07-01', fim = '2030-07-20' WHERE numero = '4/2026'; SELECT ok(dia('2030-07-04') = 0, 'contrato encerrado não avisa');
SELECT eu(13), pessoal_salvar(jsonb_build_object('nome', 'Caio Sul', 'unidade_id', uni('DUC'))), pessoal_salvar(jsonb_build_object('nome', 'Lia Norte', 'unidade_id', uni('DUC')));
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv(n), 'tipo', 'estagiario', 'desde', '2026-01-10', 'previsto_ate', '2030-12-20', 'dados', '{"instituicao":"Faculdade de Teste"}'::jsonb)) FROM unnest(ARRAY['Caio Sul', 'Lia Norte']) n;
SELECT ok(dia('2030-10-10') = 0, 'prazo de vínculo: antes de 60 dias, nada'), ok(dia('2030-11-01') = 1 AND abertos() LIKE 'Termina em 20/12/2030: prazo de 2 pessoas (estagiário) | Quem continua%', 'a 60 dias, um aviso só para quem termina no mesmo dia');
UPDATE servidor_vinculos SET previsto_ate = '2031-12-20' WHERE servidor_id = srv('Caio Sul'); SELECT ok(dia('2030-11-25') = 1 AND abertos() LIKE '%prazo de 1 pessoa (estagiário)%' AND abertos() NOT LIKE '%##%', 'renovou um: o aviso seguinte fala só do outro');
SELECT pessoal_saiu(srv('Lia Norte'), (now() AT TIME ZONE 'America/Rio_Branco')::date, 'Fim do estágio'); SELECT ok(dia('2030-11-26') = 0 AND abertos() = '', 'registrou a saída: o aviso some');
UPDATE pessoal_cadastradores SET tirado_em = now() WHERE tirado_em IS NULL; UPDATE servidor_vinculos SET previsto_ate = '2030-12-10' WHERE servidor_id = srv('Caio Sul') AND ate IS NULL;
SELECT dia('2030-11-27'); SELECT ok((SELECT destinatario_id = p(7) FROM notificacoes WHERE meta->>'modulo' = 'renovacao' AND status <> 'resolvida'), 'sem ninguém cuidando, vai para o Super Admin');

-- ── fechado ──
SELECT ok(NOT has_function_privilege('anon', f, 'EXECUTE') AND NOT has_function_privilege('authenticated', f, 'EXECUTE'), f || ' é interna') FROM unnest(ARRAY['_pes_renova(date)', '_pes_setor(pes_escopo,pes_pessoa)']) f;
SELECT ok(NOT has_function_privilege('anon', f, 'EXECUTE') AND has_function_privilege('authenticated', f, 'EXECUTE'), f || ': com conta, sem visitante') FROM unnest(ARRAY['pessoal_relatorio()', 'pessoal_exportar(text,uuid,text)']) f;
SELECT ok(NOT has_table_privilege('authenticated', 'pessoal_exportacoes', 'SELECT,INSERT,UPDATE,DELETE') AND (SELECT relrowsecurity FROM pg_class WHERE relname = 'pessoal_exportacoes'), 'o registro de quem baixou é fechado');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
