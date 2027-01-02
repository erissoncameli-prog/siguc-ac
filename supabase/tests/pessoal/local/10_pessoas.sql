-- Pessoas (tarefas/local/05_pessoas.sql): 1 diretora DIMA · 2 chefe DEUC · 3 técnico DUC · 4 gestor da UC-009 · 5 chefe DEBIO · 6 técnica DEBIO · 7 super admin sem setor
-- 9 conta desativada · 10 sem setor · 11 técnico DAF · 12 substituta no DEBIO, lotada no DAF · 13 e 14 DIGEP · 15 DIGEP desativada · 16 brigadista. DAF e SECRETARIA sem titular.
\set ON_ERROR_STOP 1
CREATE FUNCTION ok(c boolean, m text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', m; END IF; RAISE NOTICE 'ok %', m; END $$;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', p(n)::text, false) $$;
CREATE FUNCTION uni(s text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM unidades_organizacionais WHERE sigla = s $$;
CREATE FUNCTION recusa(c text, m text, frase text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE c; RAISE EXCEPTION 'FALHOU: passou: %', m; EXCEPTION WHEN OTHERS THEN
  IF SQLERRM LIKE 'FALHOU%' OR SQLERRM !~ '^(pessoal|servidores): ' OR SQLERRM NOT LIKE '%' || frase || '%' THEN RAISE EXCEPTION 'FALHOU: % → %', m, SQLERRM; END IF; RAISE NOTICE 'ok % (%)', m, SQLERRM; END $$;
CREATE FUNCTION srv(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM servidores WHERE nome = n $$;
CREATE FUNCTION linha(n text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE x->>'nome' = n $$;
CREATE FUNCTION nomes() RETURNS text LANGUAGE sql AS $$ SELECT string_agg(x->>'nome', ', ' ORDER BY x->>'nome' COLLATE "C") FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x $$;
CREATE FUNCTION falta(n text) RETURNS text LANGUAGE sql AS $$ SELECT string_agg(f->>'t', ' | ' ORDER BY i) FROM jsonb_array_elements(linha(n)->'falta') WITH ORDINALITY z(f, i) $$;
-- CPF inventado, com os dígitos certos
CREATE FUNCTION cpf(b text) RETURNS text LANGUAGE plpgsql AS $$ DECLARE d text := b; s int; BEGIN FOR k IN 9..10 LOOP SELECT sum(substr(d, i, 1)::int * (k + 2 - i)) INTO s FROM generate_series(1, k) i; d := d || ((s * 10 % 11) % 10)::text; END LOOP; RETURN d; END $$;

-- ── carga da migration ──
SELECT ok((SELECT count(*) FROM servidor_vinculos) = 2 AND (SELECT tipo = 'comissionado' AND dados = '{"cargo": "Gestor da unidade"}' FROM servidor_vinculos WHERE servidor_id = p(3)), 'a lista antiga entra com o vínculo, só quem bate com uma conta, uma vez'),
  ok((SELECT count(*) FROM pg_policies WHERE tablename = 'equipe_servidores') = 0 AND NOT has_table_privilege('authenticated', 'equipe_servidores', 'SELECT'), 'e a tabela antiga fecha'),
  ok((SELECT count(*) FROM cargos WHERE simbolo IS NOT NULL) = 0 AND (SELECT count(*) FROM cargo_ocupacoes WHERE portaria IS NOT NULL) = 0 AND (SELECT count(*) FROM servidor_cargo_simbolos) = 2, 'símbolo e portaria saem do lugar aberto'),
  ok((SELECT portaria = 'Portaria nº 7/2025' FROM servidor_funcoes WHERE servidor_id = p(1) AND especie = 'chefia'), 'e a portaria vai para a ficha de quem chefia'),
  ok((SELECT count(*) FROM modulo_unidades) = 1 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-035') = 1, 'um dono e um registro da LGPD');
DO $$ BEGIN UPDATE cargos SET simbolo = 'X-1'; RAISE EXCEPTION 'FALHOU: símbolo voltou à tabela aberta'; EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok símbolo não volta à tabela aberta'; END $$;
SELECT ok(_rot_conta('servidores') = 1, 'quem tem conta não encerra o passo "quem não usa o Sigabio"');

-- ── nada aberto ──
SELECT ok(NOT EXISTS (SELECT 1 FROM unnest(ARRAY['servidores', 'servidor_cpf', 'terc_contratos', 'terc_postos', 'terc_posto_valores', 'servidor_simbolos', 'servidor_vinculo_tipos', 'servidor_vinculos', 'servidor_funcoes', 'servidor_cargo_simbolos', 'pessoal_cadastradores', 'pessoal_acessos']) t, unnest(ARRAY['anon', 'authenticated']) r
  WHERE has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE')), 'nenhuma tabela aberta');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'pessoal\_%' OR proname LIKE '\_pes\_%' OR proname LIKE '\_terc\_%') AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada'),
  ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pes\_%' OR proname LIKE '\_terc\_%' OR proname = '_servidor_gravar') AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'e as peças internas não são chamadas de fora'),
  ok(to_regprocedure('servidor_salvar(jsonb)') IS NULL AND to_regprocedure('servidor_ativo(uuid,boolean)') IS NULL, 'os caminhos antigos saíram');

-- ── quem vê ──
SELECT eu(3), ok(pessoal_nivel() = 'sem_acesso', 'técnico não vê'), recusa('SELECT pessoal_quadro()', 'nem a lista', 'não inclui'), recusa(format('SELECT pessoal_ficha(%L)', p(1)), 'nem uma ficha', 'não inclui'), recusa('SELECT pessoal_contratos()', 'nem os contratos', 'não inclui');
SELECT eu(2), ok(pessoal_nivel() = 'sem_acesso', 'chefe de departamento não vê');
SELECT eu(13), ok(pessoal_nivel() = 'sem_acesso', 'da DIGEP, sem ser escolhida, não vê');
SELECT eu(1), ok(pessoal_nivel() = 'visualizar' AND nomes() = 'Beto Nunes, Bia Castro, Carlos Lima, Diana Prado, Gilda Rocha, Nilo Sem Acesso, Tiago Melo', 'diretora vê a própria diretoria: ' || nomes()),
  ok(pessoal_ficha(p(3)) IS NOT NULL AND pessoal_ficha(p(11)) IS NULL AND pessoal_contratos() = '[]', 'abre a ficha dos seus, não a da outra diretoria, nem os contratos'),
  recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('id', p(3), 'cpf', '')), 'e não muda nada', 'Só quem cuida');
SELECT eu(7), ok(pessoal_nivel() = 'editar' AND jsonb_array_length(pessoal_quadro()->'pessoas') = 13, 'Super Admin vê todos, sem brigadista nem conta desativada');
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id) SELECT id, p(11) FROM cargos WHERE unidade_org_id = uni('DAF');
SELECT eu(11), ok(pessoal_nivel() = 'visualizar' AND jsonb_array_length(pessoal_quadro()->'pessoas') = 13, 'a diretoria acima da DIGEP vê todos');
DELETE FROM cargo_ocupacoes WHERE usuario_id = p(11);
INSERT INTO delegacoes_temporarias (cargo_id, delegado_id, data_fim) SELECT id, p(11), current_date + 3 FROM cargos WHERE unidade_org_id = uni('SECRETARIA');
SELECT ok(pessoal_nivel() = 'visualizar' AND (SELECT (_pes_escopo(p(11))).tudo), 'quem substitui o secretário vê todos');
UPDATE delegacoes_temporarias SET data_fim = current_date - 1 WHERE delegado_id = p(11);
SELECT ok(pessoal_nivel() = 'sem_acesso', 'e deixa de ver no dia seguinte');
UPDATE usuarios SET perfil = 'secretario' WHERE id = p(11); SELECT ok(pessoal_nivel() = 'sem_acesso', 'perfil sem o cargo não dá acesso'); UPDATE usuarios SET perfil = 'tecnico' WHERE id = p(11);
SELECT eu(11), ok((SELECT nivel = 'sem_acesso' FROM minhas_permissoes WHERE chave = 'pessoal') AND (SELECT nivel = 'visualizar' FROM minhas_permissoes WHERE chave = 'organograma'), 'o menu segue o cargo, e os outros módulos não mudam');

-- ── quem cuida ──
SELECT eu(1), recusa(format('SELECT pessoal_cadastrador(%L, true)', p(13)), 'só o Super Admin escolhe', 'Só o Super Admin');
SELECT eu(7), recusa(format('SELECT pessoal_cadastrador(%L, true)', p(11)), 'só gente da DIGEP', 'precisa ter conta ativa'), recusa(format('SELECT pessoal_cadastrador(%L, true)', p(15)), 'conta desativada', 'precisa ter conta ativa');
SELECT pessoal_cadastrador(p(13), true), pessoal_cadastrador(p(13), true), pessoal_cadastrador(p(14), true);
INSERT INTO usuario_lotacoes VALUES (p(10), uni('DIGEP'));
SELECT ok((SELECT count(*) FROM pessoal_cadastradores) = 2 AND (SELECT count(*) FROM notificacoes WHERE meta->>'subtipo' = 'pessoal_cuida') = 2, 'repetir não duplica, e cada uma é avisada'), recusa(format('SELECT pessoal_cadastrador(%L, true)', p(10)), 'no máximo duas', 'Já são duas');
DELETE FROM usuario_lotacoes WHERE usuario_id = p(10);
SELECT eu(13), ok(pessoal_nivel() = 'editar' AND jsonb_array_length(pessoal_quadro()->'pessoas') = 13 AND pessoal_quadro()->>'cadastradores' IS NULL, 'escolhida, vê todos e cadastra');
UPDATE usuario_lotacoes SET unidade_org_id = uni('DEUC') WHERE usuario_id = p(13); SELECT ok(pessoal_nivel() = 'sem_acesso', 'mudou de setor, perde o acesso'); UPDATE usuario_lotacoes SET unidade_org_id = uni('DIGEP') WHERE usuario_id = p(13);
SELECT eu(7), pessoal_cadastrador(p(14), false); SELECT eu(14), ok(pessoal_nivel() = 'sem_acesso', 'tirada, perde o acesso');

-- ── cadastro: quem não tem conta ──
SELECT eu(13), pessoal_salvar(jsonb_build_object('nome', '  Marta   Rios ', 'funcao', 'Copeira', 'unidade_id', uni('DAF'), 'cpf', cpf('123456789')));
SELECT ok(linha('Marta Rios')->>'funcao' = 'Copeira' AND falta('Marta Rios') = 'Falta o vínculo' AND (linha('Marta Rios')->>'tem_cpf')::boolean, 'cadastra a copeira, e a lista cobra o vínculo'), ok(_rot_conta('servidores') = 0, 'agora sim o passo dos Primeiros cadastros termina');
SELECT ok(pessoal_ficha(srv('Marta Rios'))->>'cpf' = '***.456.789-**', 'o CPF volta só em parte'), ok((pessoal_quadro()::text || pessoal_ficha(srv('Marta Rios'))::text) !~ cpf('123456789'), 'e o número inteiro não sai em lugar nenhum'),
  ok(NOT EXISTS (SELECT 1 FROM trilha WHERE tabela = 'servidor_cpf'), 'nem na trilha');
SELECT recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('id', srv('Marta Rios'), 'cpf', '123.456.789-00')), 'CPF errado', 'não confere'), recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('id', srv('Marta Rios'), 'cpf', '11111111111')), 'CPF repetido de um número só', 'não confere'),
  recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('nome', 'Marta Repetida', 'unidade_id', uni('DUC'), 'cpf', cpf('123456789'))), 'o mesmo CPF em outra ficha', 'já está na ficha de Marta Rios');
SELECT ok(srv('Marta Repetida') IS NULL, 'e a ficha repetida não fica'), recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('nome', 'Sem Setor')), 'sem setor', 'Escolha o setor');

-- ── vínculo ──
SELECT recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'inventado')), 'tipo que não existe', 'Escolha o vínculo'),
  recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'cedido', 'dados', jsonb_build_object('cargo', 'Auxiliar'))), 'campo obrigatório', 'Órgão de origem'),
  recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'estagiario', 'dados', jsonb_build_object('instituicao', 'Escola X', 'bolsa', '1.200,00'))), 'valor mal escrito', 'Confira o valor'),
  recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo', 'desde', '31/02/2026x')), 'data que não existe', 'Confira a data'),
  recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'temporario', 'desde', '2026-05-01', 'previsto_ate', '2026-04-01')), 'prazo antes do começo', 'antes do começo');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'estagiario', 'desde', '2026-02-01', 'dados', jsonb_build_object('instituicao', 'Escola X', 'bolsa', '1200.5', 'inventado', 'não entra')));
SELECT ok((SELECT dados = '{"bolsa": "1200.50", "instituicao": "Escola X"}' FROM servidor_vinculos WHERE servidor_id = srv('Marta Rios')), 'guarda só os campos do tipo'), ok(falta('Marta Rios') = 'Falta: fim do termo', 'e cobra o prazo do estágio');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'id', (SELECT id FROM servidor_vinculos WHERE servidor_id = srv('Marta Rios')), 'tipo', 'estagiario', 'desde', '2026-02-01', 'previsto_ate', '2026-03-01', 'dados', jsonb_build_object('instituicao', 'Escola X')));
SELECT ok(falta('Marta Rios') = 'O prazo terminou em 01/03/2026' AND (SELECT count(*) FROM servidor_vinculos WHERE servidor_id = srv('Marta Rios')) = 1, 'corrigir não cria outro, e prazo vencido é cobrado');
SELECT recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo')), 'vínculo novo sem data', 'quando o novo vínculo começou'),
  recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo', 'desde', '2026-02-01')), 'vínculo novo no mesmo dia', 'precisa começar depois');
SELECT pessoal_vinculo(jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo', 'desde', '2026-08-10', 'dados', jsonb_build_object('cargo', 'Auxiliar')));
SELECT ok(f->'vinculo'->>'tipo' = 'efetivo' AND f->'anteriores'->0->>'ate' = '2026-08-09' AND f->'anteriores'->0->>'motivo_fim' = 'Mudou de vínculo' AND f->'falta' = '[]', 'mudar fecha o de antes na véspera, e ele fica na ficha') FROM pessoal_ficha(srv('Marta Rios')) f;
SELECT recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'id', (SELECT id FROM servidor_vinculos WHERE servidor_id = srv('Marta Rios') AND ate IS NULL), 'tipo', 'efetivo', 'desde', '2026-08-01')), 'corrigir para dentro do anterior', 'ainda valia o vínculo anterior');

-- ── quem tem conta ──
SELECT eu(13), ok(linha('Davi Alves')->>'id' = p(11)::text AND NOT EXISTS (SELECT 1 FROM servidores WHERE id = p(11)) AND falta('Davi Alves') = 'Falta o vínculo', 'a conta aparece sem ninguém cadastrar');
SELECT pessoal_vinculo(jsonb_build_object('servidor', p(11), 'tipo', 'efetivo', 'dados', jsonb_build_object('cargo', 'Analista', 'matricula', '123-4')));
SELECT ok((SELECT usuario_id = p(11) AND unidade_id IS NULL FROM servidores WHERE id = p(11)) AND (SELECT count(*) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE x->>'nome' = 'Davi Alves') = 1, 'a ficha nasce na primeira gravação, com o id da conta, e aparece uma vez só');
SELECT recusa(format('SELECT pessoal_salvar(%L)', jsonb_build_object('id', p(11), 'nome', 'Outro Nome')), 'nome de quem tem conta', 'mudam em Usuários'), recusa(format('SELECT servidor_conta(%L, NULL)', p(11)), 'a ficha não se separa da conta', 'nasceu da conta');
SELECT pessoal_salvar(jsonb_build_object('id', p(11), 'cpf', cpf('987654321'))); SELECT ok(pessoal_ficha(p(11))->>'cpf' = '***.654.321-**', 'mas o CPF entra');
SELECT ok(falta('Lia Sem Setor') = 'Falta o setor onde trabalha | Falta o vínculo', 'conta sem setor é cobrada');
SELECT ok((organograma_dados()->>'sem_setor') IS NULL, 'quem cuida do pessoal não vira Super Admin no organograma');
SELECT pessoal_vinculo(jsonb_build_object('servidor', p(10), 'tipo', 'efetivo', 'dados', '{"cargo": "Analista"}'::jsonb));
SELECT eu(7), ok((organograma_dados()->>'sem_setor')::int = 2, 'conta com ficha e sem setor continua contada como sem setor: ' || (organograma_dados()->>'sem_setor'));

-- ── chefia: a portaria ──
SELECT eu(13), ok(falta('Carlos Lima') = 'Falta a portaria da chefia: DEUC | Falta o vínculo', 'chefia sem portaria é cobrada'), ok(falta('Diana Prado') = 'Falta o vínculo', 'e a que já tinha, não');
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(2), 'especie', 'chefia', 'unidade_id', uni('DIMA'), 'portaria', 'Portaria nº 1')), 'portaria de setor que não chefia', 'não chefia este setor');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(2), 'especie', 'chefia', 'unidade_id', uni('DEUC'), 'simbolo', 'X-2'));
SELECT ok(falta('Carlos Lima') LIKE 'Falta a portaria da chefia: DEUC%', 'só o símbolo não basta');
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(2), 'especie', 'chefia', 'unidade_id', uni('DEUC'), 'portaria', 'Portaria nº 12/2026', 'arquivo', p(2) || '/00000000-0000-0000-0000-0000000000aa.pdf')), 'arquivo que não chegou', 'não chegou');
INSERT INTO storage.objects (bucket_id, name) VALUES ('pessoal', p(2) || '/00000000-0000-0000-0000-0000000000aa.pdf');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(2), 'especie', 'chefia', 'unidade_id', uni('DEUC'), 'simbolo', 'X-2', 'portaria', 'Portaria nº 12/2026', 'portaria_data', '2026-03-02', 'doe', 'DOE nº 14.000', 'arquivo', p(2) || '/00000000-0000-0000-0000-0000000000aa.pdf', 'sha256', repeat('a', 64)));
SELECT ok(falta('Carlos Lima') = 'Falta o vínculo' AND (SELECT count(*) FROM servidor_funcoes WHERE servidor_id = p(2)) = 1, 'completar é na mesma linha, e a cobrança some');
UPDATE cargo_ocupacoes SET data_fim = current_date - 1 WHERE usuario_id = p(2);
SELECT ok(jsonb_array_length(f->'chefias') = 0 AND f->'terminadas'->0->>'portaria' = 'Portaria nº 12/2026', 'deixou o cargo: a portaria fica na história') FROM pessoal_ficha(p(2)) f;
INSERT INTO cargo_ocupacoes (cargo_id, usuario_id, data_inicio) SELECT id, p(2), current_date FROM cargos WHERE unidade_org_id = uni('DEUC');
SELECT ok(falta('Carlos Lima') LIKE 'Falta a portaria da chefia: DEUC%', 'voltou ao cargo: a nomeação nova pede a portaria nova');
SELECT pessoal_salvar(jsonb_build_object('id', srv('Marta Rios'), 'chefia', true)); SELECT ok(falta('Marta Rios') = 'Falta a portaria da chefia: DAF', 'chefia de quem não tem conta também');
SELECT pessoal_funcao(jsonb_build_object('servidor', srv('Marta Rios'), 'especie', 'chefia', 'unidade_id', uni('DAF'), 'portaria', 'Portaria nº 3/2026')); SELECT ok(falta('Marta Rios') IS NULL, 'e some com a portaria');
SELECT pessoal_salvar(jsonb_build_object('id', srv('Marta Rios'), 'chefia', false)); SELECT ok((SELECT ate IS NOT NULL AND motivo_fim = 'Deixou a chefia' FROM servidor_funcoes WHERE servidor_id = srv('Marta Rios')), 'deixar a chefia encerra a portaria');

-- ── gratificação ──
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(3), 'especie', 'gratificacao', 'valor', '100')), 'gratificação sem dizer qual', 'qual é a gratificação');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(3), 'especie', 'gratificacao', 'nome', 'Função gratificada', 'simbolo', 'G-1', 'valor', '800', 'desde', '2026-01-05'));
SELECT ok(falta('Tiago Melo') LIKE 'Falta a portaria da gratificação: Função gratificada%', 'sem chefia também pode, e a portaria é cobrada');
SELECT recusa(format('SELECT pessoal_gratificacao_fim(%L, %L, NULL)', (SELECT id FROM servidor_funcoes WHERE servidor_id = p(3)), '2025-12-31'), 'terminar antes de começar', 'antes do começo'), pessoal_gratificacao_fim((SELECT id FROM servidor_funcoes WHERE servidor_id = p(3)), current_date - 1, 'Dispensa');
SELECT ok(jsonb_array_length(f->'gratificacoes') = 0 AND f->'terminadas'->0->>'nome' = 'Função gratificada', 'terminada, fica na história') FROM pessoal_ficha(p(3)) f;

-- ── quem abriu ──
SELECT eu(1), pessoal_ficha(p(3)), pessoal_ficha(p(3)), pessoal_ficha(p(1)); SELECT eu(7);
SELECT ok((SELECT vezes >= 2 FROM pessoal_acessos WHERE quem = p(1) AND ficha_id = p(3) AND o_que = 'ficha') AND NOT EXISTS (SELECT 1 FROM pessoal_acessos WHERE quem = p(1) AND ficha_id = p(1)), 'abrir fica registrado, uma linha por dia; a própria, não'),
  ok(pessoal_ficha(p(3))->'acessos' @> '[{"nome": "Diana Prado"}]', 'o Super Admin vê quem abriu');
SELECT eu(1), ok(pessoal_ficha(p(3))->>'acessos' IS NULL, 'os outros, não'), ok(pessoal_arquivo((SELECT id FROM servidor_funcoes WHERE arquivo IS NOT NULL)) LIKE '%aa.pdf', 'baixa a portaria');
SELECT ok(EXISTS (SELECT 1 FROM pessoal_acessos WHERE quem = p(1) AND o_que = 'arquivo'), 'e isso também fica registrado');
SELECT eu(6), recusa(format('SELECT pessoal_arquivo(%L)', (SELECT id FROM servidor_funcoes WHERE arquivo IS NOT NULL)), 'arquivo fora do acesso', 'fora do seu acesso'), ok(NOT pessoal_pode_arquivo(p(2) || '/00000000-0000-0000-0000-0000000000aa.pdf'), 'nem pelo Storage');
SELECT eu(2), ok(pessoal_pode_arquivo(p(2) || '/00000000-0000-0000-0000-0000000000aa.pdf') AND NOT pessoal_cadastra(), 'a própria pessoa lê o dela e não envia nada');

-- ── a própria ficha ──
SELECT eu(3); SELECT ok(m->'vinculo'->>'tipo' = 'comissionado' AND m->>'nome' = 'Tiago Melo' AND NOT m ?| ARRAY['falta', 'terminadas', 'foto_por', 'acessos'], 'cada um vê a própria ficha') FROM pessoal_minha() m;
SELECT eu(16), ok(pessoal_minha() IS NULL, 'brigadista não tem ficha aqui'); SELECT eu(8), ok(pessoal_minha() IS NULL, 'nem quem ainda não foi cadastrado');

-- ── organograma: nada disto aparece ──
SELECT eu(3); SELECT ok(o !~ 'efetivo|comissionado|Portaria|X-2|matricula|vinculo|cpf|Auxiliar|Analista|G-1' AND o ~ 'Marta Rios', 'o organograma continua só com nome, função, setor e foto') FROM (SELECT organograma_dados()::text AS o) z;
SELECT ok((SELECT array_agg(DISTINCT k ORDER BY k) = ARRAY['cargo', 'foto', 'id', 'nome', 'setores'] FROM jsonb_array_elements(organograma_dados()->'pessoas') x, jsonb_object_keys(x) k), 'nenhum campo a mais por pessoa');

-- ── saiu e voltou ──
SELECT eu(13), servidor_foto(srv('Marta Rios'), 'http://x/storage/v1/object/public/servidores/' || srv('Marta Rios') || '/a.jpg', true);
SELECT recusa(format('SELECT pessoal_saiu(%L, %L, %L)', srv('Marta Rios'), current_date + 1, 'Pediu para sair'), 'saída no futuro', 'até hoje'), recusa(format('SELECT pessoal_saiu(%L, %L, NULL)', srv('Marta Rios'), current_date), 'sem motivo', 'motivo'),
  recusa(format('SELECT pessoal_saiu(%L, %L, %L)', srv('Marta Rios'), '2026-08-01', 'Pediu para sair'), 'antes do vínculo', 'começou em 10/08/2026');
SELECT ok(pessoal_saiu(srv('Marta Rios'), '2026-08-20', 'Pediu para sair')->>'foto' LIKE '%/a.jpg', 'ao sair, devolve a foto para apagar');
SELECT ok(NOT (f->>'ativo')::boolean AND f->>'foto' IS NULL AND f->>'vinculo' IS NULL AND f->'anteriores'->0->>'motivo_fim' = 'Pediu para sair' AND f->'falta' = '[]', 'a ficha fica, com o vínculo encerrado') FROM pessoal_ficha(srv('Marta Rios')) f;
SELECT recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo')), 'quem saiu não é mudado', 'Use Voltou');
SELECT pessoal_voltou(srv('Marta Rios')), recusa(format('SELECT pessoal_vinculo(%L)', jsonb_build_object('servidor', srv('Marta Rios'), 'tipo', 'efetivo', 'desde', '2026-08-15')), 'voltou: vínculo novo dentro do antigo', 'ainda valia o vínculo anterior'); SELECT ok(falta('Marta Rios') = 'Falta o vínculo', 'voltou: pede vínculo novo'), recusa(format('SELECT pessoal_voltou(%L)', srv('Marta Rios')), 'voltar duas vezes', 'já está');
SELECT pessoal_saiu(p(6), _pes_hoje(), 'Exoneração'); SELECT ok(falta('Bia Castro') = 'Saiu, mas a conta no Sigabio continua ativa' AND (SELECT ativo FROM usuarios WHERE id = p(6)), 'a conta não é desativada sozinha'),
  ok((SELECT count(*) FROM notificacoes WHERE meta->>'subtipo' = 'pessoal_saiu' AND destinatario_id = p(7)) = 1, 'e o Super Admin recebe o aviso');
SELECT eu(1), ok(nomes() LIKE '%Bia Castro%', 'a diretora continua vendo quem saiu da diretoria dela');
UPDATE usuarios SET ativo = false WHERE id = p(6); SELECT ok(falta('Bia Castro') IS NULL AND (SELECT count(*) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE x->>'nome' = 'Bia Castro') = 1, 'desativada a conta, a cobrança some e a ficha fica');

-- ── ganhou conta ──
SELECT eu(13), pessoal_salvar(jsonb_build_object('nome', 'SARA DIAS', 'funcao', 'Assistente', 'unidade_id', uni('DAF')));
SELECT ok(linha('SARA DIAS')->'parecida'->>'id' = p(12)::text, 'avisa que há conta com o mesmo nome'); SELECT servidor_conta(srv('SARA DIAS'), p(12));
SELECT ok((SELECT count(*) FROM jsonb_array_elements(pessoal_quadro()->'pessoas') x WHERE upper(x->>'nome') = 'SARA DIAS') = 1 AND linha('Sara Dias')->>'usuario_id' = p(12)::text AND pessoal_ficha(p(12))->>'id' = srv('SARA DIAS')::text, 'ligada, é uma pessoa só, e o id da conta também acha a ficha');
SELECT recusa(format('SELECT servidor_conta(%L, %L)', srv('Marta Rios'), p(11)), 'conta que já tem ficha', 'já tem ficha no quadro');
