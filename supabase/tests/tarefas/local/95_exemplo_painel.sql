-- Gera tests/fixtures/reunioes.json: um ano de reuniões INVENTADAS, visto pelas funções de verdade. Depois do 90. "Agora" é 28/12/2026 às 10h.
-- Uso: rodar.sh --painel > tests/fixtures/reunioes.json
CREATE TABLE m (i int, de int, dia date, titulo text, projeto text, com int[], vao int, fora int, lugar text, decide boolean, feitas int, abertas int, vencidas int);
INSERT INTO m VALUES
 (1, 2, '2026-02-10', 'Planejar a prevenção de fogo', NULL, '{3,4}', 3, 4, 'Corpo de Bombeiros', true, 3, 0, 0), (2, 1, '2026-02-24', 'Metas do ano da diretoria', NULL, '{2,5}', 3, 0, NULL, true, 4, 1, 0),
 (3, 6, '2026-03-05', 'Calendário da temporada de quelônios', 'ASL Fase 2', '{5}', 2, 6, 'Comunidade Barra', true, 2, 0, 0), (4, 2, '2026-03-19', 'Conselho da APA Lago do Amapá', 'ASL Fase 2', '{3,4}', 2, 14, 'Associação de Moradores', true, 2, 1, 0),
 (5, 4, '2026-04-14', 'Compras do Fundo Amazônia para as unidades', 'Fundo Amazônia', '{2,3}', 3, 2, 'IMAC', true, 2, 0, 1), (6, 2, '2026-05-07', 'Oficina do plano de manejo', 'ASL Fase 2', '{3,4}', 3, 18, 'Comunidade Barra', true, 3, 1, 0),
 (7, 5, '2026-05-21', 'Regras de coleta para pesquisadores', NULL, '{6}', 2, 7, 'Ufac', true, 1, 0, 0), (8, 1, '2026-06-16', 'Balanço do semestre', NULL, '{2,5}', 2, 0, NULL, true, 2, 1, 0),
 (9, 2, '2026-07-09', 'Brigadas: seleção e treinamento', 'Fundo Amazônia', '{3,4}', 3, 9, 'Corpo de Bombeiros', true, 2, 1, 1), (10, 6, '2026-08-12', 'Soltura de filhotes na praia', 'ASL Fase 2', '{5}', 2, 16, 'Comunidade Barra', true, 2, 0, 0),
 (11, 3, '2026-09-17', 'Uso público nas unidades', NULL, '{2,4}', 2, 3, 'Ufac', false, 0, 1, 0), (12, 2, '2026-10-06', 'Conselho do Parque Estadual Chandless', 'ASL Fase 2', '{3}', 1, 12, 'Associação de Moradores', true, 1, 1, 1),
 (13, 5, '2026-11-11', 'Capacitação de monitores', 'ASL Fase 2', '{6}', 2, 15, 'Comunidade Barra', true, 1, 1, 0), (14, 4, '2026-11-26', 'Reunião com as lideranças do ramal', NULL, '{3}', 0, 0, NULL, true, 0, 0, 0);
TRUNCATE tarefas CASCADE; ALTER SEQUENCE s1 RESTART;
SELECT setval(pg_get_serial_sequence('tarefas', 'numero'), 1, false) \g /dev/null
DO $$ DECLARE r m; v uuid; k int; x int; quem int[]; g text[] := ARRAY['mulher_cis', 'homem_cis', 'mulher_cis', 'homem_cis', 'homem_cis', 'mulher_trans', 'nao_disse']; c text[] := ARRAY['parda', 'preta', 'parda', 'branca', 'parda', 'indigena', 'nao_disse']; f text[] := ARRAY['18_29', '30_50', '30_50', 'mais_50', '30_50', 'menos_18', 'nao_disse']; BEGIN
  FOR r IN SELECT * FROM m ORDER BY i LOOP
    PERFORM as_((r.dia - 5)::text || ' 09:00-05');
    v := reuniao(r.de, r.titulo, r.com, jsonb_build_object('dia', r.dia, 'hora', '09:00', 'ate', '11:00', 'formato', 'Presencial', 'local', 'Sala') || CASE WHEN r.projeto IS NULL THEN '{}' ELSE jsonb_build_object('projeto', r.projeto) END);
    IF r.fora = 0 THEN PERFORM presenca_perguntas(v, false, false); END IF;
    PERFORM as_(r.dia::text || ' 09:10-05');
    quem := r.de || r.com;
    FOR k IN 1 .. r.vao LOOP PERFORM eu(quem[k]), presenca_assinar(v, jsonb_build_object('compartilha', true, 'autorizacao', 1, 'genero', g[(k + r.i) % 5 + 1], 'raca', c[(k + r.i) % 4 + 1], 'idade', '30_50')); END LOOP;
    PERFORM eu(0);
    -- a mesma pessoa de fora volta: os nomes se repetem de uma reunião para outra
    FOR k IN 1 .. r.fora LOOP x := (k * 3 + r.i) % 7 + 1; PERFORM presenca_publica_assinar((SELECT token FROM presenca_listas WHERE tarefa_id = v), jsonb_build_object('nome', 'Pessoa Exemplo ' || chr(64 + k) || CASE WHEN r.i % 2 = 0 THEN ' Lima' ELSE ' Alves' END, 'de_onde', CASE WHEN k % 5 = 4 THEN 'Prefeitura' ELSE r.lugar END,
      'compartilha', k % 3 > 0, 'autorizacao', 1, 'genero', g[x], 'raca', c[(k + r.i) % 7 + 1], 'idade', f[(k * 2 + r.i) % 7 + 1])); END LOOP;
    PERFORM as_(r.dia::text || ' 11:30-05');
    FOR k IN 1 .. r.feitas + r.abertas + r.vencidas LOOP PERFORM nova(r.de, 'Tarefa ' || k || ' da reunião ' || r.i, ARRAY[r.de], jsonb_build_object('origem', v)); END LOOP;
    UPDATE tarefas SET situacao = 'concluida' WHERE id IN (SELECT id FROM tarefas WHERE origem_id = v ORDER BY numero LIMIT r.feitas);
    UPDATE tarefas SET prazo = r.dia + 20 WHERE id IN (SELECT id FROM tarefas WHERE origem_id = v ORDER BY numero DESC LIMIT r.vencidas);
    IF r.decide THEN PERFORM eu(r.de), tarefa_situacao(v, 'concluir', 'Fica combinado.'); END IF;
  END LOOP;
  PERFORM as_('2026-12-20 09:00-05');
  v := reuniao(2, 'Conselho da APA Igarapé São Francisco', '{3,4}', '{"dia": "2027-01-12", "hora": "14:00", "formato": "Presencial", "local": "Sede da APA", "projeto": "ASL Fase 2"}');
  v := reuniao(5, 'Boletim da temporada: novo formato', '{6}', '{"dia": "2027-01-19", "hora": "09:00", "formato": "Presencial", "local": "Sala do DEBIO"}'); PERFORM eu(6), tarefa_responder(v, 'vou');
  v := reuniao(1, 'Visita do financiador', '{2}', '{"dia": "2026-12-22", "hora": "09:00", "formato": "Presencial", "local": "Sala"}'); PERFORM eu(1), tarefa_situacao(v, 'cancelar', 'O financiador adiou a vinda.');
  PERFORM as_('');
END $$;
CREATE FUNCTION painel(q int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(q); RETURN reunioes_painel(); END $$;
CREATE FUNCTION pub(q int, s text DEFAULT NULL, pr text DEFAULT NULL, de date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(q); RETURN reunioes_publico(de, NULL, (SELECT id::text FROM unidades_organizacionais WHERE sigla = s), pr); END $$;
\pset format unaligned
\pset tuples_only on
SELECT jsonb_pretty(jsonb_build_object('diretora', painel(1), 'tecnica', painel(6), 'sem_nada', painel(10), 'lotacoes', _presenca_sugestoes(),
  'publico', jsonb_build_object('tudo', pub(1), 'DEUC', pub(1, 'DEUC'), 'Fundo Amazônia', pub(1, NULL, 'Fundo Amazônia'), 'pouco', pub(1, 'DEUC', NULL, '2026-11-20'))));
