-- Migration 458: painel de reuniões, projeto da reunião e sugestões de lotação. Usa as peças do 10, do 20 e do 30.
\set ON_ERROR_STOP 1
TRUNCATE tarefas, notificacoes CASCADE; TRUNCATE t;
UPDATE unidades_organizacionais SET nome = 'Secretaria de Estado do Meio Ambiente' WHERE sigla = 'SECRETARIA'; UPDATE unidades_organizacionais SET nome = 'Diretoria de Administração e Finanças' WHERE sigla = 'DAF'; UPDATE unidades_organizacionais SET nome = 'Departamento de Unidades de Conservação' WHERE sigla = 'DEUC';
-- por função VOLATILE: na mesma instrução, a leitura vê o que acabou de ser gravado
CREATE FUNCTION lot() RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN presenca_lotacoes(); END $$;
CREATE FUNCTION painel() RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN reunioes_painel(); END $$;
-- marcada para depois e puxada para trás, porque ninguém marca reunião no passado
CREATE FUNCTION foi(k text, h numeric, quem int[], mais jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM reuniao(k, daqui(30), quem, mais); PERFORM passou(k, h); END $$;
CREATE FUNCTION linha(k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(painel()->'reunioes') x WHERE x->>'id' = c(k)::text $$;
CREATE FUNCTION tem() RETURNS text LANGUAGE sql AS $$ SELECT string_agg(t.k, ',' ORDER BY t.k) FROM jsonb_array_elements(painel()->'reunioes') x JOIN t ON t.id::text = x->>'id' $$;
CREATE FUNCTION setor(s text, so text) RETURNS text LANGUAGE sql AS $$ SELECT id::text FROM unidades_organizacionais WHERE sigla = s $$;
-- de onde são, por extenso: "DEUC 2, Ufac 1"
CREATE FUNCTION donde(k text) RETURNS text LANGUAGE sql AS $$ WITH d AS (SELECT painel() AS j) SELECT string_agg(nome || ' ' || n, ', ' ORDER BY nome) FROM (SELECT d.j->'origens'->((x->>1)::int)->>'nome' AS nome, count(*) AS n FROM d, jsonb_array_elements(d.j->'reunioes') r, jsonb_array_elements(r->'presencas') x WHERE r->>'id' = c(k)::text GROUP BY 1) z $$;
CREATE FUNCTION chega(k text, nome text, de text, g text DEFAULT NULL, sim boolean DEFAULT true) RETURNS void LANGUAGE sql AS $$ SELECT presenca_incluir(c(k), jsonb_build_object('nome', nome, 'de_onde', de, 'compartilha', sim) || CASE WHEN g IS NULL THEN '{}' ELSE jsonb_build_object('genero', g, 'raca', 'parda', 'idade', '18_29') END) $$;

-- ── portas ──
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^(_?reunioes_|reuniao_projeto|presenca_lotacoes|_presenca_)' AND has_function_privilege('anon', oid, 'EXECUTE')), 'o visitante não executa nada do painel'),
  ok((SELECT array_agg(proname::text ORDER BY proname) FROM pg_proc WHERE proname ~ '^(_?reunioes_|reuniao_projeto)' AND has_function_privilege('authenticated', oid, 'EXECUTE')) = ARRAY['reuniao_projeto', 'reunioes_painel', 'reunioes_publico'], 'com conta, só as três portas'),
  ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^(_?reunioes_|reuniao_projeto)' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo');
SELECT eu(8), recusa('SELECT reunioes_painel()', 'não inclui o Painel de Tarefas', 'sem acesso a Tarefas, não abre'), recusa('SELECT reunioes_publico()', 'não inclui', 'nem o público'), recusa('SELECT presenca_lotacoes()', 'não inclui', 'nem as sugestões');

-- ── lotação escrita de qualquer jeito ──
SELECT ok(_presenca_lotacao(a) IS NOT DISTINCT FROM b, format('"%s" é %s', a, coalesce(b, 'de fora'))) FROM (VALUES ('Deuc', 'DEUC'), ('SEMA/DEUC', 'DEUC'), ('Sema - Dima', 'DIMA'), ('Depto. de UCs', 'DEUC'), ('departamento de unidades de conservacao', 'DEUC'),
  ('Diretoria de Adm e financas', 'DAF'), ('Núcleo Lago do Amapá', 'DEUC'), ('UC-009', 'DEUC'), ('DUC', 'DEUC'), ('DAF, DEBIO', 'DAF'), ('SEMA, DEUC', 'DEUC'), ('SEMA', 'SEMA'), ('Secretaria de Estado do Meio Ambiente', 'SEMA'), ('SECRETARIA', 'SECRETARIA'),
  ('GIZ', NULL), ('Ufac', NULL), ('Lago do Amapá', NULL), ('Secretaria Municipal de Meio Ambiente', NULL), ('Associação dos Moradores', NULL)) z(a, b);

-- ── sugestões ──
SELECT eu(3), foi('s1', -3, '{4}'), presenca_perguntas(c('s1'), false, false), chega('s1', 'Ana Paula', 'Colônia Z-1'), chega('s1', 'Rosa Lima', 'colonia z 1'), chega('s1', 'Beto Silva', 'Casa da Rosa'), chega('s1', 'Caio Silva', 'Deuc'), chega('s1', 'Davi Silva', 'Deuc'), chega('s1', 'Edu Silva', 'Deuc'), chega('s1', 'Fabi Silva', 'UFAC'), chega('s1', 'Gabi Silva', 'UFAC'), chega('s1', 'Helo Silva', 'UFAC');
SELECT ok(lot() @> '[["DEUC", "Departamento de Unidades de Conservação"], ["Ufac", ""]]', 'oferece os setores e as instituições de sempre'), ok(lot()::text !~ 'Casa da Rosa|Col|Deuc|UFAC', 'lugar usado por menos de 3 pessoas não aparece, e o que já está na lista não se repete');
SELECT chega('s1', 'Ivo Silva', 'Colônia Z-1'), ok(lot() @> '[["Colônia Z-1", ""]]', 'com 3 pessoas, aparece, do jeito mais escrito');
SELECT reuniao('s2', daqui(0.1), '{4}'), reuniao('s3', daqui(30), '{4}'), eu(0);
SELECT ok(presenca_publica(tok('s2'))->'lotacoes' @> '[["DEUC", "Departamento de Unidades de Conservação"]]' AND NOT presenca_publica(tok('s3')) ? 'lotacoes', 'a página do QR recebe, só com a lista aberta');
TRUNCATE tarefas CASCADE; TRUNCATE t;

-- ── projeto ──
SELECT eu(3), reuniao('p', daqui(30) || '{"projeto": "ASL Fase 2"}', '{4,6}'), ok(d('p')->'dados'->>'projeto' = 'ASL Fase 2', 'a reunião guarda o projeto'), recusa($$SELECT reuniao('q', daqui(30) || '{"projeto": "Outro"}', '{4}')$$, 'na lista', 'só projeto da lista');
TRUNCATE notificacoes;
SELECT tarefa_editar(c('p'), jsonb_build_object('dados', (d('p')->'dados') || '{"projeto": "Fundo Amazônia"}'), NULL, NULL), ok(d('p')->'dados'->>'projeto' = 'Fundo Amazônia' AND NOT EXISTS (SELECT 1 FROM notificacoes), 'mudar só o projeto não avisa ninguém');
SELECT tarefa_editar(c('p'), jsonb_build_object('dados', (d('p')->'dados') || '{"local": "Outra sala"}'), NULL, NULL), ok(avisos(4, 'reuniao_mudou') = 1, 'mudar o lugar continua avisando');
SELECT passou('p', -5), tarefa_situacao(c('p'), 'concluir', 'Tudo certo.');
TRUNCATE notificacoes;
SELECT reuniao_projeto(c('p'), ''), ok(NOT d('p')->'dados' ? 'projeto' AND sit('p') = 'concluida' AND d('p')->'historico'->0->>'texto' = 'tirou a reunião do projeto Fundo Amazônia', 'depois de encerrada, o projeto muda sem reabrir e fica no histórico');
SELECT reuniao_projeto(c('p'), 'ASL Fase 2'), reuniao_projeto(c('p'), 'ASL Fase 2'), ok((SELECT count(*) = 1 FROM jsonb_array_elements(d('p')->'historico') x WHERE x->>'texto' = 'pôs a reunião no projeto ASL Fase 2') AND NOT EXISTS (SELECT 1 FROM notificacoes), 'repetir não escreve de novo, e ninguém é avisado');
SELECT recusa($$SELECT reuniao_projeto(c('p'), 'Outro')$$, 'na lista', 'projeto que não existe'), eu(6), recusa($$SELECT reuniao_projeto(c('p'), '')$$, 'quem organiza', 'quem só participou não muda'), eu(11), recusa($$SELECT reuniao_projeto(c('p'), '')$$, 'fora do seu acesso', 'outro setor nem acha');
SELECT eu(3), nova('n', '{3}'), recusa($$SELECT reuniao_projeto(c('n'), 'ASL Fase 2')$$, 'Só reunião', 'tarefa comum não tem projeto');

-- ── quem vê quais ──
TRUNCATE tarefas, notificacoes CASCADE; TRUNCATE t;
SELECT eu(3), foi('deuc', -30, '{4,6}'), foi('fechada', -40, '{4}', '{"restrita": true}'), eu(6), foi('debio', -50, '{3}'), eu(11), foi('daf', -60, '{6}'), eu(1), foi('dima', -70, '{2,5}'), eu(10), foi('solta', -80, '{11}');
SELECT eu(3), ok(tem() = 'deuc,fechada', 'o técnico vê as do setor e as dele; a de outro setor em que foi chamado, não'), eu(4), ok(tem() = 'deuc,fechada', 'o colega vê as do setor, e a restrita em que está');
SELECT eu(2), ok(tem() = 'deuc', 'a chefia vê as do setor; a restrita, não'), eu(6), ok(tem() = 'debio', 'chamada pelo DEUC e pela DAF, a técnica do DEBIO só soma o DEBIO'), eu(1), ok(tem() = 'debio,deuc,dima', 'a diretora vê a dela e o que fica abaixo'), eu(11), ok(tem() = 'daf', 'DAF só a sua');
SELECT eu(10), ok(tem() = 'solta' AND linha('solta')->'setor' = 'null', 'quem não tem setor vê as que marcou'), eu(7), ok(tem() = 'daf,debio,deuc,dima,fechada,solta', 'o Super Admin vê todas');
SELECT ok(painel() @> '{"super": true}' AND (SELECT string_agg(x->>'sigla', ',') FROM jsonb_array_elements(painel()->'setores') x) = 'DAF,DEBIO,DEUC,DIMA' AND painel()->'projetos' = '["ASL Fase 2", "Fundo Amazônia"]', 'com os setores e os projetos para filtrar'), eu(3), ok(painel() @> '{"super": false, "chefia": false, "cria": true}', 'o técnico não é chefia');

-- ── as contas de cada reunião ──
SELECT chega('deuc', 'Tiago Melo', 'Deuc'), chega('deuc', 'Gilda Rocha', 'Ramal do Quixadá'), chega('deuc', 'Ana Paula', 'Colônia Z-1'), chega('deuc', 'Rosa Lima', 'colonia z 1'), chega('deuc', 'Edu Silva', 'SEMA');
SELECT ok(linha('deuc') @> '{"estado": "realizada", "decidida": false, "chamados": 3, "sem_resposta": 0}' AND (SELECT count(*) = 5 AND sum((x->>2)::int) = 2 FROM jsonb_array_elements(linha('deuc')->'presencas') x), 'chamados contam quem organiza; de 5 que assinaram, 2 eram da lista');
SELECT ok(donde('deuc') = 'Colônia Z-1 2, DEUC 2, SEMA 1' OR donde('deuc') = 'DEUC 2, SEMA 1, colonia z 1 2', 'o mesmo lugar escrito de dois jeitos é um só, e quem tem conta conta no setor do cadastro');
SELECT ok(painel()::text !~* 'Tiago|Gilda|Ana Paula|Rosa|Edu Silva|Quixad', 'nenhum nome sai, nem o lugar que não foi usado');
SELECT chega('fechada', 'Tiago Melo', 'Deuc'), ok(linha('fechada')->'presencas'->0->0 IN (SELECT x->0 FROM jsonb_array_elements(linha('deuc')->'presencas') x), 'a mesma pessoa leva o mesmo número nas duas');
SELECT eu(3), ok((SELECT presenca_corrigir(id, 'tirar', 'Nome repetido') IS NOT NULL FROM presenca_assinaturas WHERE chave = 'edu silva') AND jsonb_array_length(linha('deuc')->'presencas') = 4, 'quem foi tirado da lista não conta');
SELECT nova('f1', '{3}', jsonb_build_object('origem', c('deuc'))), nova('f2', '{3}', jsonb_build_object('origem', c('deuc'))), nova('f3', '{4}', jsonb_build_object('origem', c('deuc'))), nova('f4', '{4}', jsonb_build_object('origem', c('deuc'))), reuniao('f5', daqui(30), '{4}', jsonb_build_object('origem', c('deuc')));
SELECT tarefa_situacao(c('f1'), 'concluir', 'Feita.'), tarefa_situacao(c('f4'), 'cancelar', 'Desistimos.');
UPDATE tarefas SET prazo = _tarefa_hoje() - 2 WHERE id = c('f3');
SELECT ok(linha('deuc') @> '{"feitas": 1, "abertas": 2, "vencidas": 1}', 'tarefas que saíram dela: a cancelada e a outra reunião não contam');
SELECT ok(linha('f5') @> '{"estado": "marcada", "sem_resposta": 1, "presencas": []}', 'marcada: conta quem falta responder'), eu(4), tarefa_responder(c('f5'), 'nao_vou'), ok(linha('f5')->>'sem_resposta' = '0', '"não vou" também é resposta'), eu(3), tarefa_situacao(c('f5'), 'cancelar', 'Choveu muito'), ok(linha('f5')->>'estado' = 'cancelada', 'cancelada');
SELECT tarefa_situacao(c('deuc'), 'concluir', 'Fica assim.'), ok(linha('deuc') @> '{"estado": "realizada", "decidida": true}', 'com o que foi decidido');

-- ── o público ──
CREATE FUNCTION pub(s text DEFAULT NULL, pr text DEFAULT NULL, de date DEFAULT NULL, ate date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN reunioes_publico(de, ate, s, pr); END $$;
CREATE FUNCTION varios(k text, n int, g text, sim boolean) RETURNS void LANGUAGE sql AS $$ SELECT chega(k, 'Pessoa ' || chr(64 + i) || ' ' || g || sim, 'Ufac', g, sim) FROM generate_series(1, n) i $$;
SELECT eu(6), presenca_perguntas(c('debio'), true, false), varios('debio', 4, 'mulher_trans', true), eu(5), ok(pub() @> '{"n": 4, "fora": 0, "presencas": 4}' AND NOT pub() ?| ARRAY['genero', 'raca', 'idade'] AND pub()->'por_setor' = jsonb_build_array(jsonb_build_object('setor', setor('DEBIO', ''), 'n', 4)), 'com 4 respostas, só o número');
SELECT eu(6), varios('debio', 1, 'homem_cis', true), ok(pub() IS NULL, 'quem não é chefia não recebe o público, nem do próprio setor'), eu(5), ok(pub()->'genero' = '{"mulher": 4, "homem": 1}' AND pub()->'raca' = '{"parda": 5}', 'com 5, os totais; cis e trans não saem daqui');
SELECT ok(pub()::text !~ 'cis|trans|Pessoa', 'nem no detalhe por setor');
SELECT eu(6), varios('debio', 4, 'outro', false), eu(5), ok(pub() @> '{"n": 5, "fora": 4}' AND NOT pub()->'genero' ? 'outro', '4 respostas de quem não autorizou ficam fora, e a tela sabe quantas');
SELECT eu(6), varios('debio', 1, 'nao_disse', false), eu(5), ok(pub() @> '{"n": 10, "fora": 0, "genero": {"outro": 4, "nao_disse": 1}}', 'com 5 delas, entram todas juntas');
SELECT eu(6), presenca_lista(c('debio'), 'reabrir'), eu(5), ok(pub() @> '{"n": 5, "fora": 5}', 'com a lista aberta, saem de novo'), eu(6), presenca_lista(c('debio'), 'encerrar');
SELECT eu(2), ok(pub() @> '{"n": 0, "presencas": 4, "sem_pergunta": 0}' AND pub()->'por_setor' = '[]', 'a chefia de um setor não recebe o do outro');
SELECT eu(1), presenca_perguntas(c('dima'), false, false), chega('dima', 'Diana Prado', 'DIMA'), ok(pub() @> '{"n": 10, "presencas": 15, "sem_pergunta": 1}' AND pub(setor('DEUC', '')) @> '{"n": 0}' AND jsonb_array_length(pub(setor('DEUC', ''))->'por_setor') = 1, 'a diretora soma os de baixo; o filtro de setor não mexe na comparação entre setores');
SELECT eu(7), ok(pub() @> '{"n": 10}', 'o Super Admin também'), ok(pub('') @> '{"n": 0, "presencas": 0}', 'sem setor');
SELECT eu(6), reuniao_projeto(c('debio'), 'ASL Fase 2'), eu(1), ok(pub(NULL, 'ASL Fase 2') @> '{"n": 10, "presencas": 10}' AND pub(NULL, '') @> '{"n": 0, "presencas": 5}' AND pub(NULL, 'Fundo Amazônia') @> '{"presencas": 0}', 'por projeto');
SELECT ok((pub(NULL, NULL, _tarefa_hoje() - 1)->>'presencas')::int < 15 AND pub(NULL, NULL, _tarefa_hoje() - 9) @> '{"presencas": 15}', 'por período'), ok(pub(NULL, NULL, NULL, _tarefa_hoje() - 400) @> '{"n": 0, "presencas": 0}', 'e até quando');
-- a substituta da chefia do DEBIO trabalha na DAF: vê as reuniões das duas, e o público só do DEBIO
SELECT eu(11), presenca_perguntas(c('daf'), true, false), varios('daf', 6, 'mulher_cis', true), eu(12), ok(tem() = 'daf,debio' AND pub() @> '{"n": 10, "presencas": 10}' AND jsonb_array_length(pub()->'por_setor') = 1, 'chefia de um setor e colega de outro: o público só de onde é chefia');
SELECT eu(7), ok(pub() @> '{"n": 16}', 'e o Super Admin soma os dois');
SELECT 'TUDO CERTO';
