-- Equipamentos: cadastro da TI, ligação com o Patrimônio, planilha e chamado.
\set ON_ERROR_STOP 1
CREATE FUNCTION eq(k text, x jsonb, v int DEFAULT NULL) RETURNS void LANGUAGE sql AS $$ INSERT INTO t SELECT k, chamado_equipamento_salvar(x, v) ON CONFLICT (k) DO NOTHING $$;
CREATE FUNCTION q(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN chamado_equipamento(c(k)); END $$;
CREATE FUNCTION lista(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT x FROM jsonb_array_elements(chamado_equipamentos()->'equipamentos') x WHERE x->>'id' = c(k)::text); END $$;

SELECT ok(_ch_chave(' 000.123-A ') = '123A' AND _ch_chave('000') IS NULL AND _ch_numero('S/N') IS NULL AND _ch_numero('Não consta') IS NULL AND _ch_numero(' AB 12 ') = 'AB 12', 'número: sem zeros à esquerda, "sem número" vira vazio');
SELECT ok(array_agg(_ch_tipo(x) ORDER BY o) = ARRAY['notebook', 'computador', 'monitor', 'impressora', 'rede', 'energia', 'outro', 'outro', 'celular', 'computador'], 'tipo pelo nome')
  FROM unnest(ARRAY['NOTEBOOK DELL I5', 'Microcomputador desktop', 'Monitor LED 22', 'Impressora multifuncional', 'Switch 24 portas', 'Nobreak 1200VA', 'Cadeira giratória', 'Gabinete de madeira', 'Tablet', 'CPU HP']) WITH ORDINALITY z(x, o);

SELECT eu(15), eq('pc', jsonb_build_object('tipo', 'computador', 'descricao', 'Computador Dell', 'marca', 'Dell', 'modelo', 'OptiPlex', 'tombamento', '000451', 'serie', 'ABC123', 'setor_id', md5('DEUC')::uuid, 'pessoa_id', p(3), 'local', 'Sala 4', 'tecnico', '{"memoria": "8 GB", "disco": " ", "xis": "não entra"}'::jsonb));
SELECT ok(q('pc')->'tecnico' = '{"memoria": "8 GB"}' AND q('pc')->>'pessoa' = 'Tiago Melo' AND q('pc')->>'setor' = 'DEUC' AND q('pc')->'bem_id' = 'null', 'cadastrado, só com o que foi preenchido');
SELECT recusa($$SELECT eq('x', '{"tipo": "monitor", "descricao": "Outro", "tombamento": "451"}')$$, 'tem esta plaqueta', 'plaqueta repetida, mesmo sem os zeros'), recusa($$SELECT eq('x', '{"tipo": "monitor", "descricao": "Outro", "serie": "abc-123"}')$$, 'número de série', 'série repetida'), recusa($$SELECT eq('x', '{"tipo": "monitor"}')$$, 'o que é', 'sem nome'), recusa($$SELECT eq('x', '{"tipo": "nave", "descricao": "Nave"}')$$, 'tipo', 'tipo inexistente');
SELECT eq('semnum1', '{"tipo": "monitor", "descricao": "Monitor velho", "serie": "S/N"}'), eq('semnum2', '{"tipo": "monitor", "descricao": "Monitor velho", "serie": "S/N"}'), ok(c('semnum1') <> c('semnum2'), 'dois sem número não se confundem');
SELECT recusa(format($$SELECT chamado_equipamento_salvar('{"id": "%s", "tipo": "computador", "descricao": "Computador Dell"}', 9)$$, c('pc')), 'Alguém mudou', 'versão antiga não grava');
SELECT chamado_equipamento_salvar(jsonb_build_object('id', c('pc'), 'tipo', 'computador', 'descricao', 'Computador Dell', 'marca', 'Dell', 'modelo', 'OptiPlex', 'tombamento', '000451', 'serie', 'ABC123', 'setor_id', md5('DEUC')::uuid, 'pessoa_id', p(3), 'local', 'Sala 9', 'estado', 'em_uso', 'tecnico', '{"memoria": "16 GB"}'::jsonb), 1);
SELECT ok(q('pc')->'historico'->0->>'texto' = 'mudou o lugar, a configuração' AND (q('pc')->>'versao')::int = 2, 'histórico diz o que mudou');

-- ── ao abrir o chamado ──
SELECT eu(3), ok((SELECT jsonb_agg(x->>'descricao') FROM jsonb_array_elements(chamado_apoio()->'equipamentos') x WHERE (x->>'meu')::boolean) = '["Computador Dell"]' AND chamado_apoio()->>'contato' = '(68) 90000-0003' AND chamado_apoio()->'pessoas' = 'null', 'a pessoa vê o que está com ela');
SELECT eu(4), ok((SELECT count(*) FROM jsonb_array_elements(chamado_apoio()->'equipamentos') x WHERE NOT (x->>'meu')::boolean) = 1 AND chamado_apoio()::text NOT LIKE '%Tiago%', 'o colega vê o equipamento do setor, sem o nome de quem usa');
SELECT eu(6), ok(jsonb_array_length(chamado_apoio()->'equipamentos') = 0, 'outro setor não vê'), ok(chamado_equipamento_achar('451')->>'descricao' = 'Computador Dell' AND NOT chamado_equipamento_achar('451') ? 'pessoa', 'pelo número acha, sem dizer com quem está'), ok(chamado_equipamento_achar('9') IS NULL AND chamado_equipamento_achar('99999') IS NULL, 'número que não existe');
SELECT recusa($$SELECT q('pc')$$, 'Só a TI', 'a ficha é da TI');
SELECT abre('comnum', '{"plaqueta": "0451"}'), ok(jsonb_array_length(d('comnum')->'equipamentos') = 1 AND d('comnum')->'plaqueta' = 'null', 'número cadastrado vira ligação');
SELECT abre('desconhecido', '{"plaqueta": "7788"}'), ok(d('desconhecido')->>'plaqueta' = '7788', 'número que a TI não tem fica anotado');
SELECT eu(15), eq('achado', jsonb_build_object('tipo', 'impressora', 'descricao', 'Impressora HP', 'tombamento', '7788', 'chamado', c('desconhecido'))), ok(d('desconhecido')->'plaqueta' = 'null' AND d('desconhecido')->'equipamentos'->0->>'descricao' = 'Impressora HP', 'cadastrado de dentro do chamado, já sai ligado');
SELECT ok((lista('pc')->>'abertos')::int = 1 AND jsonb_array_length(q('pc')->'chamados') = 1, 'a ficha mostra os chamados do equipamento');
SELECT chamado_equipamento_ligar(c('desconhecido'), c('pc'), true), chamado_equipamento_ligar(c('desconhecido'), c('achado'), false), ok(d('desconhecido')->'equipamentos'->0->>'descricao' = 'Computador Dell' AND jsonb_array_length(d('desconhecido')->'equipamentos') = 1, 'liga um, tira outro');
SELECT eu(4), recusa($$SELECT chamado_equipamento_ligar(c('desconhecido'), c('pc'), false)$$, 'fora do seu acesso', 'quem não vê não mexe');

-- ── Patrimônio ──
SELECT bem('b1', 'Notebook Lenovo', 'informatica', jsonb_build_object('tombamento', '900', 'marca', 'Lenovo', 'setor', md5('DEBIO')::uuid)), bem('b2', 'Mesa de reunião', 'mobiliario'), bem('b3', 'Desktop Dell completo', 'informatica', '{"serie": "abc 123"}');
SELECT eu(15), chamado_equipamentos();
SELECT ok((SELECT count(*) FROM ti_equipamentos WHERE bem_id = c('b1')) = 1 AND NOT EXISTS (SELECT 1 FROM ti_equipamentos WHERE bem_id = c('b2')), 'bem de informática entra sozinho; móvel, não');
SELECT ok(q('pc')->>'descricao' = 'Desktop Dell completo' AND q('pc')->>'codigo' LIKE 'SEMA-%' AND q('pc')->'tecnico'->>'memoria' = '16 GB' AND q('pc')->>'tombamento' = '000451', 'o que a TI já tinha se liga pela série, sem repetir nem perder a configuração');
SELECT ok(position('"valor"' IN chamado_equipamentos()::text) = 0 AND position('fornecedor' IN q('pc')::text) = 0, 'a TI não recebe valor nem fornecedor');
SELECT chamado_equipamento_salvar(jsonb_build_object('id', c('pc'), 'tipo', 'computador', 'descricao', 'Trocado', 'tecnico', '{"memoria": "32 GB"}'::jsonb), (q('pc')->>'versao')::int), ok(q('pc')->>'descricao' = 'Desktop Dell completo' AND q('pc')->'tecnico'->>'memoria' = '32 GB', 'do bem do Patrimônio, a TI só muda a parte técnica');
SELECT recusa($$SELECT chamado_equipamento_tirar(c('pc'), 'erro de cadastro')$$, 'Patrimônio', 'nem tira do cadastro'), recusa($$SELECT eq('x', '{"tipo": "notebook", "descricao": "Outro", "tombamento": "0900"}')$$, 'tem esta plaqueta', 'plaqueta que é de um bem não se repete');
UPDATE pat_bens SET situacao = 'anulado' WHERE id = c('b1');
SELECT ok(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(chamado_equipamentos()->'equipamentos') x WHERE x->>'bem_id' = c('b1')::text) AND chamado_equipamento_achar('900') IS NULL, 'bem anulado some da lista');
SELECT recusa($$SELECT chamado_equipamento_tirar(c('semnum1'), '')$$, 'por que', 'tirar pede motivo'), chamado_equipamento_tirar(c('semnum1'), 'Cadastrado em dobro'), ok(q('semnum1') IS NULL AND EXISTS (SELECT 1 FROM ti_equipamentos WHERE id = c('semnum1')), 'sai da lista, fica no banco');

-- ── planilha ──
CREATE TEMP TABLE pl AS SELECT '[{"n": 2, "tombamento": "1001", "descricao": "MICROCOMPUTADOR HP", "marca": "HP", "setor": "Departamento de UCs", "pessoa": "tiago melo"}, {"n": 3, "tombamento": "1002", "descricao": "Notebook Acer", "setor": "Almoxarifado antigo", "pessoa": "Fulano de Tal"},
  {"n": 4, "tombamento": "1003", "descricao": "Cadeira"}, {"n": 5, "descricao": "Monitor LG"}, {"n": 6, "tombamento": "1004"}, {"n": 7, "tombamento": "7788", "descricao": "Impressora", "marca": "HP", "modelo": "M404"}, {"n": 8, "tombamento": "1001", "serie": "ABC123", "descricao": "Computador"}]'::jsonb AS j;
SELECT recusa($$SELECT chamado_equipamentos_importar('[]')$$, '1 a 1.000', 'planilha vazia');
CREATE TEMP TABLE r1 AS SELECT chamado_equipamentos_importar(j) AS r FROM pl;
SELECT ok(r->>'novos' = '2' AND r->>'completados' = '1' AND r->>'fora' = '1' AND jsonb_array_length(r->'problemas') = 3 AND r->'setores_sem' = '["Almoxarifado antigo"]' AND r->'tipos' = '{"computador": 1, "notebook": 1}', 'confere: ' || r::text) FROM r1;
SELECT ok(chamado_equipamento_achar('1002') IS NULL, 'conferir não grava');
SELECT ok(chamado_equipamentos_importar(j, true)->>'novos' = '2', 'grava') FROM pl;
SELECT ok(chamado_equipamento_achar('1002')->>'tipo' = 'notebook' AND (SELECT pessoa_id = p(3) AND setor_id = md5('DEUC')::uuid FROM ti_equipamentos WHERE tombamento = '1001') AND (SELECT pessoa_nome = 'Fulano de Tal' AND local = 'Almoxarifado antigo' FROM ti_equipamentos WHERE tombamento = '1002'), 'acha a conta e o setor pelo nome; sem achar, guarda o texto');
SELECT ok(q('achado')->>'marca' = 'HP' AND q('achado')->>'descricao' = 'Impressora HP', 'completa o vazio e não passa por cima do que estava escrito');
SELECT ok(r->>'novos' = '0' AND r->>'completados' = '0' AND r->>'iguais' = '3', 'importar de novo não muda nada') FROM (SELECT chamado_equipamentos_importar(j, true) AS r FROM pl) z;
SELECT eu(3), recusa($$SELECT chamado_equipamentos_importar('[{"descricao": "x"}]')$$, 'Só a TI', 'só a TI importa');
SELECT ok((SELECT count(*) FROM trilha WHERE tabela = 'ti_equipamentos') > 5, 'a trilha registra');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
