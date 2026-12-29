-- Servidores sem conta (468). Usa as pessoas e as peças do 10. Vagos aqui: DAF (sem titular), DUC, SECRETARIA. Com chefia de conta: DIMA (1), DEUC (2), DEBIO (5, com a 12 no lugar).
CREATE FUNCTION recusa_s(c text, m text, frase text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE c; RAISE EXCEPTION 'FALHOU: passou: %', m; EXCEPTION WHEN OTHERS THEN
  IF SQLERRM LIKE 'FALHOU%' OR SQLERRM NOT LIKE 'servidores: %' || frase || '%' THEN RAISE EXCEPTION 'FALHOU: % → %', m, SQLERRM; END IF; RAISE NOTICE 'ok % (%)', m, SQLERRM; END $$;
CREATE FUNCTION srv(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM servidores WHERE nome = n $$;
CREATE FUNCTION linha(n text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(servidores_lista()) x WHERE x->>'nome' = n $$;
CREATE FUNCTION no_org(n text) RETURNS SETOF jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(organograma_dados()->'pessoas') x WHERE x->>'nome' = n $$;
CREATE FUNCTION foto(n text, a text) RETURNS text LANGUAGE sql AS $$ SELECT 'http://x/storage/v1/object/public/servidores/' || srv(n) || '/' || a $$;

-- ── só o Super Admin ──
SELECT eu(2), recusa_s('SELECT servidores_lista()', 'chefia não abre o cadastro', 'Só o Super Admin'), recusa_s('SELECT servidor_salvar(''{"nome":"Zé"}'')', 'nem cadastra', 'Só o Super Admin'),
  recusa_s('SELECT servidores_importar(''[{}]'')', 'nem importa', 'Só o Super Admin'), recusa_s('SELECT servidor_foto(p(1), null, true)', 'nem mexe em foto', 'Só o Super Admin'),
  recusa_s('SELECT servidor_ativo(p(1), false)', 'nem tira gente', 'Só o Super Admin'), recusa_s('SELECT servidor_conta(p(1), null)', 'nem liga conta', 'Só o Super Admin');

-- ── formulário ──
SELECT eu(7), servidor_salvar(jsonb_build_object('nome', '  Marta   Rios ', 'funcao', 'Contadora', 'unidade_id', uni('DAF'), 'chefia', true));
SELECT ok(linha('Marta Rios')->>'funcao' = 'Contadora' AND (linha('Marta Rios')->>'chefia')::boolean, 'cadastra, sem espaço sobrando');
SELECT recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('nome', 'Jô', 'unidade_id', uni('DAF'))), 'nome curto', 'de 3 a 120'), recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('nome', 'Sem Setor')), 'sem setor', 'Escolha o setor'),
  recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('nome', 'Setor Morto', 'unidade_id', uni('UC-009'))), 'setor desativado', 'Escolha o setor'),
  recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('nome', 'Outra Chefe', 'unidade_id', uni('DAF'), 'chefia', true)), 'duas chefias no mesmo setor', 'DAF já tem chefia: Marta Rios'),
  recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('nome', 'Outra Chefe', 'unidade_id', uni('DEUC'), 'chefia', true)), 'chefia onde já há uma com conta', 'DEUC já tem chefia: Carlos Lima');
SELECT servidor_salvar(jsonb_build_object('id', srv('Marta Rios'), 'funcao', 'Economista'));
SELECT ok(linha('Marta Rios')->>'funcao' = 'Economista' AND linha('Marta Rios')->>'unidade_id' = uni('DAF')::text AND (linha('Marta Rios')->>'chefia')::boolean, 'mudar um campo não mexe nos outros');

-- ── no organograma ──
SELECT eu(3), ok((SELECT count(*) FROM no_org('Marta Rios')) = 1 AND setor('DAF')->>'titular' = srv('Marta Rios')::text, 'aparece para todos, como chefia do setor vago');
SELECT ok(cardinality(_org_chefia(srv('Marta Rios'))) = 0 AND NOT EXISTS (SELECT 1 FROM usuario_unidades(srv('Marta Rios'))), 'e não ganha acesso nenhum');
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT id, p(11) FROM cargos WHERE unidade_org_id = uni('DAF');
SELECT ok(setor('DAF')->>'titular' = p(11)::text AND (SELECT count(*) FROM no_org('Marta Rios')) = 1, 'quem tem conta e é nomeado vence; a outra segue na equipe');
DELETE FROM cargo_ocupacoes WHERE usuario_id = p(11);

-- ── foto ──
SELECT eu(7), recusa_s(format('SELECT servidor_foto(%L, %L, false)', srv('Marta Rios'), foto('Marta Rios', 'a.jpg')), 'foto sem autorização', 'autorização da pessoa'),
  recusa_s(format('SELECT servidor_foto(%L, %L, true)', srv('Marta Rios'), 'http://x/storage/v1/object/public/servidores/outra/a.jpg'), 'foto da pasta de outra pessoa', 'inválido'),
  recusa_s(format('SELECT servidor_foto(%L, %L, true)', srv('Marta Rios'), 'http://mau.invalid/a.jpg'), 'foto de fora', 'inválido');
SELECT ok(servidor_foto(srv('Marta Rios'), foto('Marta Rios', 'a.jpg'), true) IS NULL, 'a primeira foto não tem anterior');
SELECT ok(servidor_foto(srv('Marta Rios'), foto('Marta Rios', 'b.jpg'), true) LIKE '%/a.jpg', 'trocar devolve a antiga, para apagar o arquivo');
SELECT ok(linha('Marta Rios')->>'foto_por' = 'Sofia Reis' AND linha('Marta Rios')->>'foto_em' IS NOT NULL, 'fica quem disse que a pessoa autorizou, e quando');

-- ── planilha ──
SELECT ok(servidores_importar(jsonb_build_array(jsonb_build_object('nome', 'Nélio Sá', 'funcao', 'Motorista', 'unidade_id', uni('DAF')), jsonb_build_object('nome', 'Rosa Pio', 'unidade_id', uni('DUC'), 'chefia', true),
  jsonb_build_object('id', srv('Marta Rios'), 'nome', 'Marta Rios', 'funcao', 'Economista', 'unidade_id', uni('DAF'), 'chefia', true))) = '{"novos": 2, "atualizados": 1}', 'planilha: dois novos e um atualizado');
SELECT ok(servidores_importar(jsonb_build_array(jsonb_build_object('nome', 'NELIO  SA', 'funcao', 'Motorista', 'unidade_id', uni('DAF')))) = '{"novos": 0, "atualizados": 1}' AND (SELECT count(*) FROM servidores) = 3, 'repetir o envio não duplica, mesmo sem acento');
SELECT servidor_salvar(jsonb_build_object('id', srv('NELIO SA'), 'nome', 'Nélio Sá'));
SELECT ok(linha('Marta Rios')->>'foto_url' LIKE '%/b.jpg', 'e a planilha não mexe na foto');
SELECT recusa_s(format('SELECT servidores_importar(%L)', jsonb_build_array(jsonb_build_object('nome', 'Entra Não', 'unidade_id', uni('DAF')), jsonb_build_object('nome', 'X', 'unidade_id', uni('DAF')))), 'uma linha errada recusa tudo', 'de 3 a 120');
SELECT ok(srv('Entra Não') IS NULL, 'e nada fica pela metade');
SELECT ok(servidores_importar(jsonb_build_array(jsonb_build_object('nome', 'Nélio Sá', 'unidade_id', uni('DAF'), 'chefia', true, 'id', srv('Nélio Sá')), jsonb_build_object('nome', 'Marta Rios', 'unidade_id', uni('DAF'), 'chefia', false, 'id', srv('Marta Rios')))) IS NOT NULL
  AND (linha('Nélio Sá')->>'chefia')::boolean, 'troca de chefia na mesma planilha');

-- ── ganhou conta ──
SELECT servidor_salvar(jsonb_build_object('nome', 'LIA SEM SETOR', 'funcao', 'Assistente', 'unidade_id', uni('DUC')));
SELECT servidor_foto(srv('LIA SEM SETOR'), foto('LIA SEM SETOR', 'l.jpg'), true);
SELECT ok(linha('LIA SEM SETOR')->'parecida'->>'id' = p(10)::text AND linha('Marta Rios')->>'parecida' IS NULL, 'avisa que há conta com o mesmo nome');
SELECT ok((organograma_dados()->>'sem_setor')::int = 3, 'a conta ainda está sem setor');
SELECT servidor_conta(srv('LIA SEM SETOR'), p(10));
SELECT ok((SELECT count(*) FROM no_org('LIA SEM SETOR')) = 0 AND (SELECT count(*) FROM no_org('Lia Sem Setor')) = 1, 'ligada, aparece uma vez só, com o nome da conta');
SELECT ok(x->>'id' = p(10)::text AND x->>'cargo' = 'Assistente' AND x->>'foto' LIKE '%/l.jpg' AND x->'setores' = jsonb_build_array(uni('DUC')), 'e herda daqui a função, a foto e o setor que faltam na conta') FROM no_org('Lia Sem Setor') x;
SELECT ok((organograma_dados()->>'sem_setor')::int = 2 AND linha('LIA SEM SETOR')->>'conta' = 'Lia Sem Setor' AND linha('LIA SEM SETOR')->>'parecida' IS NULL, 'e sai da conta dos sem setor');
SELECT ok(NOT EXISTS (SELECT 1 FROM usuario_unidades(p(10))), 'sem mudar a lotação de verdade, que dá acesso');
SELECT recusa_s(format('SELECT servidor_conta(%L, %L)', srv('Rosa Pio'), p(10)), 'uma conta, uma pessoa', 'já está ligada'), recusa_s(format('SELECT servidor_conta(%L, %L)', srv('Rosa Pio'), p(9)), 'conta desativada', 'não está ativa');
UPDATE usuarios SET ativo = false WHERE id = p(10); SELECT ok((SELECT count(*) FROM no_org('LIA SEM SETOR')) = 1, 'conta desativada: a pessoa continua, pelo cadastro daqui'); UPDATE usuarios SET ativo = true WHERE id = p(10);
SELECT servidor_salvar(jsonb_build_object('id', srv('Rosa Pio'), 'chefia', false)), servidor_salvar(jsonb_build_object('id', srv('LIA SEM SETOR'), 'chefia', true));
SELECT ok(setor('DUC')->>'titular' = p(10)::text, 'chefia de quem já tem conta aponta para a conta');

-- ── saiu ──
SELECT ok(servidor_ativo(srv('LIA SEM SETOR'), false) LIKE '%/l.jpg', 'ao sair, devolve a foto para apagar');
SELECT ok(foto_url IS NULL AND foto_autorizada_em IS NULL AND NOT chefia AND usuario_id IS NULL AND NOT ativo, 'e não guarda foto, chefia nem ligação') FROM servidores WHERE nome = 'LIA SEM SETOR';
SELECT ok(setor('DUC')->>'titular' IS NULL AND (SELECT count(*) FROM no_org('Lia Sem Setor')) = 0, 'some do organograma');
SELECT recusa_s(format('SELECT servidor_salvar(%L)', jsonb_build_object('id', srv('LIA SEM SETOR'), 'funcao', 'Outra')), 'quem saiu não é editado', 'Use Voltou');
SELECT servidor_ativo(srv('LIA SEM SETOR'), true); SELECT ok((SELECT count(*) FROM no_org('LIA SEM SETOR')) = 1, 'e pode voltar');
UPDATE unidades_organizacionais SET ativo = false WHERE sigla = 'DUC'; SELECT ok((SELECT count(*) FROM no_org('Rosa Pio')) = 0, 'setor desativado: a pessoa espera um setor novo'); UPDATE unidades_organizacionais SET ativo = true WHERE sigla = 'DUC';

-- ── portas fechadas ──
SELECT ok(NOT has_table_privilege(r, 'servidores', 'SELECT, INSERT, UPDATE, DELETE'), r || ' não lê nem escreve a tabela') FROM unnest(ARRAY['anon', 'authenticated']) r;
SELECT ok(bool_and(NOT has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada disto') FROM pg_proc WHERE proname ~ '^_?servidor(es)?_';
SELECT ok(bool_and(NOT has_function_privilege('authenticated', oid, 'EXECUTE')), 'as peças internas ficam fechadas') FROM pg_proc WHERE proname ~ '^_servidor_';
GRANT DELETE ON storage.objects TO authenticated; INSERT INTO storage.objects (bucket_id, name) VALUES ('servidores', 'x/a.jpg');
SET ROLE authenticated;
SELECT eu(3), ok((SELECT count(*) FROM storage.objects WHERE bucket_id = 'servidores') = 1, 'técnico vê a foto'), eu(20);
SELECT ok((SELECT count(*) FROM storage.objects WHERE bucket_id = 'servidores') = 0, 'brigadista não vê');
SELECT eu(21), ok((SELECT count(*) FROM storage.objects WHERE bucket_id = 'servidores') = 0, 'pesquisador de fora não vê');
DO $$ BEGIN PERFORM eu(3); INSERT INTO storage.objects (bucket_id, name) VALUES ('servidores', 'y/a.jpg'); RAISE EXCEPTION 'FALHOU: técnico enviou foto'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok técnico não envia foto'; END $$;
SELECT eu(7); INSERT INTO storage.objects (bucket_id, name) VALUES ('servidores', 'y/a.jpg'); DELETE FROM storage.objects WHERE bucket_id = 'servidores';
SELECT ok((SELECT count(*) FROM storage.objects WHERE bucket_id = 'servidores') = 0, 'o Super Admin envia e apaga'); RESET ROLE;
SELECT ok((SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-033') = 1, 'registrado na LGPD uma vez');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
