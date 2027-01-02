-- Contratos, postos e planilha. Continua do 10: 13 cuida do quadro, 1 é diretora da DIMA, 7 é Super Admin.
CREATE FUNCTION contrato(n text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(pessoal_contratos()) x WHERE x->>'numero' = n $$;
CREATE FUNCTION posto(n text, c text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(contrato(c)->'postos') x WHERE x->>'nome' = n $$;

SELECT eu(1), recusa('SELECT pessoal_contrato(''{"empresa":"Limpa Tudo","numero":"1"}'')', 'diretora não cadastra contrato', 'Só quem cuida');
SELECT eu(13), recusa('SELECT pessoal_contrato(''{"numero":"1"}'')', 'sem empresa', 'nome da empresa'), recusa('SELECT pessoal_contrato(''{"empresa":"Limpa Tudo","numero":"1","cnpj":"123"}'')', 'CNPJ curto', '14 números'),
  recusa('SELECT pessoal_contrato(''{"empresa":"Limpa Tudo","numero":"1","inicio":"2026-05-01","fim":"2026-04-01"}'')', 'fim antes do início', 'antes do início');
SELECT pessoal_contrato('{"empresa":"Limpa Tudo","numero":"10/2025","cnpj":"11.222.333/0001-81","inicio":"2025-01-01","fim":"2099-12-31"}'::jsonb), pessoal_contrato('{"empresa":"Asseio Bom","numero":"4/2026","inicio":"2026-06-01"}'::jsonb);
SELECT recusa('SELECT pessoal_contrato(''{"empresa":"LIMPA  TUDO","numero":"10/2025"}'')', 'contrato repetido', 'já está cadastrado');

SELECT recusa(format('SELECT pessoal_posto(%L)', jsonb_build_object('contrato', contrato('10/2025')->>'id', 'nome', 'Servente', 'quantidade', 0)), 'posto sem ninguém', 'quantas pessoas'),
  recusa(format('SELECT pessoal_posto(%L)', jsonb_build_object('contrato', contrato('10/2025')->>'id', 'nome', 'Servente', 'quantidade', 2, 'salario', '1500')), 'salário sem data', 'desde quando');
SELECT ok(posto('Servente', '10/2025') IS NULL, 'e o posto não fica pela metade');
SELECT pessoal_posto(jsonb_build_object('contrato', contrato('10/2025')->>'id', 'nome', 'Servente', 'jornada', '44 h', 'quantidade', 2, 'salario', '1500', 'custo', '4200.55', 'desde', '2026-01-01')), pessoal_posto(jsonb_build_object('contrato', contrato('10/2025')->>'id', 'nome', 'Copeira', 'quantidade', 1));
SELECT recusa(format('SELECT pessoal_posto(%L)', jsonb_build_object('contrato', contrato('10/2025')->>'id', 'nome', 'servente', 'jornada', '44 H', 'quantidade', 1)), 'posto repetido', 'já tem o posto');

-- ── reajuste e correção ──
SELECT pessoal_posto_valor(jsonb_build_object('posto', posto('Servente', '10/2025')->>'id', 'salario', '1600', 'custo', '4500', 'desde', '2026-05-01')), pessoal_posto_valor(jsonb_build_object('posto', posto('Servente', '10/2025')->>'id', 'salario', '9999', 'custo', '9999', 'desde', '2099-01-01'));
SELECT ok(posto('Servente', '10/2025')->>'salario' = '1600.00' AND jsonb_array_length(posto('Servente', '10/2025')->'valores') = 3, 'vale o último reajuste que já começou, e os outros ficam');
SELECT recusa(format('SELECT pessoal_posto_valor(%L)', jsonb_build_object('posto', posto('Servente', '10/2025')->>'id', 'salario', '1650', 'custo', '4500', 'desde', '2026-05-01')), 'mesma data sem motivo', 'diga o motivo');
SELECT pessoal_posto_valor(jsonb_build_object('posto', posto('Servente', '10/2025')->>'id', 'salario', '1650', 'custo', '4500', 'desde', '2026-05-01', 'motivo', 'Digitei errado'));
SELECT ok(posto('Servente', '10/2025')->>'salario' = '1650.00' AND (SELECT count(*) FROM terc_posto_valores WHERE anulado_em IS NOT NULL AND salario = 1600) = 1, 'corrigir guarda o valor errado');

-- ── a pessoa no posto ──
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'terceirizado', 'desde', '2026-09-01')); SELECT ok(falta('Marta Rios') = 'Falta: contrato e posto', 'terceirizada sem posto é cobrada');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'id', (SELECT id FROM servidor_vinculos WHERE servidor_id = srv('Marta Rios') AND ate IS NULL), 'tipo', 'terceirizado', 'desde', '2026-09-01', 'posto_id', posto('Servente', '10/2025')->>'id'));
SELECT ok(falta('Marta Rios') IS NULL AND linha('Marta Rios')->>'texto' = 'Limpa Tudo' AND f->'vinculo'->'posto'->>'custo' = '4500.00', 'empresa, salário e custo vêm do posto') FROM pessoal_ficha(srv('Marta Rios')) f;
SELECT ok(jsonb_array_length(posto('Servente', '10/2025')->'gente') = 1, 'e o posto mostra quem está nele'), recusa(format('SELECT pessoal_posto(%L)', jsonb_build_object('id', posto('Servente', '10/2025')->>'id', 'ativo', false)), 'fechar posto com gente', 'Ainda há gente');
SELECT recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', p(3), 'tipo', 'terceirizado', 'desde', '2026-09-01', 'posto_id', p(99))), 'posto que não existe', 'Escolha um posto');
-- terceirizada com conta: vê o salário dela, não o custo
SELECT pessoal_vinculo(jsonb_build_object('servidor', p(8), 'tipo', 'terceirizado', 'posto_id', posto('Servente', '10/2025')->>'id', 'observacao', 'anotação interna'));
SELECT eu(8); SELECT ok(m->'vinculo'->'posto'->>'salario' = '1650.00' AND m::text !~ 'custo|4500|anotação', 'em Meus dados, o salário aparece; o custo e a anotação, não') FROM pessoal_minha() m;
SELECT eu(1), ok(pessoal_ficha(p(8))->'vinculo'->'posto'->>'custo' = '4500.00', 'a diretora vê o custo dos seus') ;
SELECT eu(13); UPDATE terc_contratos SET fim = '2026-10-31' WHERE numero = '10/2025'; SELECT ok(falta('Marta Rios') = 'O contrato da empresa terminou em 31/10/2026', 'contrato vencido é cobrado em cada pessoa dele');

-- ── trocou a empresa ──
SELECT pessoal_posto(jsonb_build_object('contrato', contrato('4/2026')->>'id', 'nome', 'Servente', 'quantidade', 2, 'salario', '1700', 'custo', '4600', 'desde', '2026-06-01'));
SELECT recusa(format('SELECT pessoal_trocar_contrato(%L, %L, %L, %L)', contrato('10/2025')->>'id', contrato('4/2026')->>'id', '2026-11-01', '{}'), 'sem dizer os postos', 'Ninguém para passar'),
  recusa(format('SELECT pessoal_trocar_contrato(%L, %L, %L, %L)', contrato('10/2025')->>'id', contrato('4/2026')->>'id', '2026-11-01', jsonb_build_object(posto('Servente', '10/2025')->>'id', posto('Copeira', '10/2025')->>'id')), 'posto de outro contrato', 'novo contrato'),
  recusa(format('SELECT pessoal_trocar_contrato(%L, %L, %L, %L)', contrato('10/2025')->>'id', contrato('4/2026')->>'id', '2026-09-01', jsonb_build_object(posto('Servente', '10/2025')->>'id', posto('Servente', '4/2026')->>'id')), 'data antes de a pessoa começar', 'Marta Rios começou');
SELECT ok(pessoal_trocar_contrato((contrato('10/2025')->>'id')::uuid, (contrato('4/2026')->>'id')::uuid, '2026-11-01', jsonb_build_object(posto('Servente', '10/2025')->>'id', posto('Servente', '4/2026')->>'id')) = 2, 'a equipe passa de uma vez');
SELECT ok(f->'vinculo'->'posto'->>'empresa' = 'Asseio Bom' AND f->'anteriores'->0->'posto'->>'empresa' = 'Limpa Tudo' AND f->'anteriores'->0->>'ate' = '2026-10-31' AND f->'falta' = '[]', 'e a ficha guarda por que empresas passou') FROM pessoal_ficha(srv('Marta Rios')) f;
SELECT ok(jsonb_array_length(posto('Servente', '10/2025')->'gente') = 0 AND jsonb_array_length(posto('Servente', '4/2026')->'gente') = 2, 'os postos acompanham');

-- ── planilha ──
SELECT ok(pessoal_importar(jsonb_build_array(
  jsonb_build_object('nome', 'Nélio Sá', 'funcao', 'Vigia', 'unidade_id', uni('DAF'), 'cpf', cpf('111222333'), 'vinculo', jsonb_build_object('tipo', 'terceirizado', 'posto_id', posto('Servente', '4/2026')->>'id', 'desde', '2026-07-01')),
  jsonb_build_object('nome', 'Rosa Pio', 'funcao', 'Técnica', 'unidade_id', uni('DUC'), 'vinculo', jsonb_build_object('tipo', 'efetivo', 'dados', jsonb_build_object('cargo', 'Técnica', 'matricula', '55'))),
  jsonb_build_object('id', p(4), 'nome', 'Gilda Rocha', 'vinculo', jsonb_build_object('tipo', 'efetivo', 'dados', jsonb_build_object('cargo', 'Gestora'))))) = '{"novos": 2, "vinculos": 3, "atualizados": 1}', 'planilha: dois novos, e a conta ganha o vínculo');
SELECT ok(pessoal_importar(jsonb_build_array(jsonb_build_object('nome', 'ROSA  PIO', 'funcao', 'Técnica', 'unidade_id', uni('DUC'), 'vinculo', jsonb_build_object('tipo', 'efetivo', 'desde', '2020-01-02', 'dados', jsonb_build_object('cargo', 'Analista'))))) = '{"novos": 0, "vinculos": 1, "atualizados": 1}', 'repetir não duplica');
SELECT ok((SELECT dados = '{"cargo": "Analista", "matricula": "55"}' AND desde = '2020-01-02' FROM servidor_vinculos WHERE servidor_id = srv('ROSA PIO')) AND (SELECT count(*) FROM servidor_vinculos WHERE servidor_id = srv('ROSA PIO')) = 1, 'e completa o vínculo sem apagar o que havia');
SELECT recusa(format('SELECT pessoal_importar(%L)', jsonb_build_array(jsonb_build_object('nome', 'Entra Não', 'unidade_id', uni('DAF')), jsonb_build_object('nome', 'Rosa Pio', 'unidade_id', uni('DUC'), 'vinculo', '{"tipo": "outro", "dados": {"qual": "Voluntária"}}'::jsonb))), 'vínculo diferente na planilha', 'já tem outro vínculo');
SELECT ok(srv('Entra Não') IS NULL, 'e nada fica pela metade'), recusa(format('SELECT pessoal_importar(%L)', jsonb_build_array(jsonb_build_object('nome', 'Cpf Ruim', 'unidade_id', uni('DAF'), 'cpf', '123'))), 'CPF errado na planilha', 'não confere');
SELECT eu(1), recusa('SELECT pessoal_importar(''[{}]'')', 'diretora não importa', 'Só quem cuida');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
