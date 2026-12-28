-- Gera tests/fixtures/pulso.json: o que as funções de verdade devolvem, para os testes de tela não inventarem formato.
-- Respostas sorteadas com semente fixa; nenhuma pessoa real. Uso: rodar.sh --exemplo > tests/fixtures/pulso.json
\set ON_ERROR_STOP 1
SELECT set_config('t.uid', '00000000-0000-0000-0000-000000000001', false), setseed(.42) \g /dev/null
CREATE TABLE t (k text, id uuid);
UPDATE usuarios SET nome_completo = (ARRAY['Pessoa de Teste','Técnica Um','Super Admin de Teste','Gestor de Fora','Brigadista','Visualizadora','Conta Antiga','Técnica Dois','Técnico Três','Técnica Quatro','Técnico Cinco','Técnica Seis','Técnico Sete'])[right(id::text, 2)::int];
-- questionário k: n respostas, quanto concordam (0 a 1), quantos dias atrás
CREATE FUNCTION encher(p_k text, p_titulo text, n int, base numeric, dias int, p_encerrar boolean, p_perguntas jsonb DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v uuid := ('00000000-0000-4000-9000-' || lpad(p_k, 12, '0'))::uuid; q uuid; c pulso_ciclos; i int; r jsonb; p jsonb; s text;
BEGIN
  q := pulso_criar(p_titulo, true, 30, NULL, NULL);
  IF p_perguntas IS NOT NULL THEN PERFORM pulso_salvar_perguntas(q, p_perguntas); END IF;
  UPDATE pulso_ciclos SET id = v, token = 'exemplo' || p_k, criado_em = timestamptz '2026-12-20 15:00-05' - make_interval(days => dias) WHERE id = q;
  SELECT * INTO c FROM pulso_ciclos WHERE id = v;
  FOR i IN 1..n LOOP
    r := '{}';
    FOR p IN SELECT * FROM jsonb_array_elements(c.perguntas) LOOP
      r := r || CASE p->>'tipo' WHEN 'escala' THEN jsonb_build_object(p->>'chave', greatest(1, least(5, round(1 + 4 * (base + (random() - .5) * CASE WHEN p->>'chave' = 'q3' THEN 1.3 ELSE .7 END)))))
        WHEN 'nps' THEN jsonb_build_object(p->>'chave', greatest(0, least(10, round(10 * (base + .1 + (random() - .5) * .6)))))
        WHEN 'escolha' THEN jsonb_build_object(p->>'chave', floor(random() * jsonb_array_length(p->'opcoes')))
        ELSE CASE WHEN i <= 4 THEN jsonb_build_object(p->>'chave', (ARRAY['Reuniões mais curtas, com pauta enviada na véspera.','Definir quem decide cada assunto. Hoje a mesma demanda passa por três pessoas e volta.','Mais visitas de campo.','Avisar as mudanças de prioridade antes de a semana começar.'])[i]) ELSE '{}' END END;
    END LOOP;
    s := (ARRAY['DEUC','DEUC','DEUC','DEBIO','DEBIO','DEBIO','_brigadas','_brigadas','DERHQA','DIMA'])[1 + (i - 1) % 10];
    PERFORM pulso_publico_responder(c.token, 'aparelho-exemplo-' || p_k || i, s, r);
  END LOOP;
  IF p_encerrar THEN PERFORM pulso_situacao(v, 'encerrar'); UPDATE pulso_ciclos SET encerrado_em = criado_em + interval '2 hours' WHERE id = v; END IF;
END $$;
SELECT encher('1', 'Pulso de setembro de 2026', 19, .55, 90, true), encher('2', 'Pulso de outubro de 2026', 22, .62, 60, true) \g /dev/null
SELECT encher('3', 'Reunião geral de novembro', 3, .5, 30, true) \g /dev/null
SELECT encher('4', 'Pulso de dezembro de 2026', 26, .72, 5, false, pulso_perguntas_padrao() || '[{"chave":"onde","tipo":"escolha","tema":"Reunião","texto":"Qual o melhor dia para a reunião da equipe?","opcoes":["Segunda-feira","Quarta-feira","Sexta-feira à tarde"]},{"chave":"peso","tipo":"escala","tema":"Sobrecarga","texto":"Tenho mais trabalho do que consigo entregar no prazo.","invertida":true}]') \g /dev/null
SELECT pulso_salvar_expectativa('00000000-0000-4000-9000-000000000004', '{"q1":4.5,"q3":3}'), pulso_editores_salvar('00000000-0000-4000-9000-000000000004', ARRAY['00000000-0000-0000-0000-000000000002'::uuid]) \g /dev/null
SELECT pulso_situacao('00000000-0000-4000-9000-000000000004', 'encerrar') \g /dev/null
UPDATE pulso_ciclos SET encerrado_em = criado_em + interval '1 day' WHERE id = '00000000-0000-4000-9000-000000000004';
SELECT encher('5', 'Encontro das brigadas', 12, .6, 1, false), encher('6', 'Pulso de janeiro de 2027', 0, .6, 0, false) \g /dev/null
UPDATE pulso_ciclos SET fecha_em = timestamptz '2099-01-10 18:00-05' WHERE id = '00000000-0000-4000-9000-000000000005';
UPDATE pulso_ciclos SET criado_por = '00000000-0000-0000-0000-000000000004' WHERE id = '00000000-0000-4000-9000-000000000001';
SELECT set_config('t.uid', '00000000-0000-0000-0000-000000000003', false) \g /dev/null
CREATE TABLE admin AS SELECT pulso_detalhe('00000000-0000-4000-9000-000000000001') d;
UPDATE pulso_ciclos SET criado_por = '00000000-0000-0000-0000-000000000001' WHERE id = '00000000-0000-4000-9000-000000000001';
-- o mesmo, visto por quem só é do setor: com resultado (4), aberto (5) e encerrado sem resultado (3)
SELECT set_config('t.uid', '00000000-0000-0000-0000-000000000008', false) \g /dev/null
CREATE TABLE colega AS SELECT jsonb_object_agg(id, pulso_detalhe(id)) d FROM pulso_ciclos WHERE right(id::text, 1) IN ('3', '4', '5');
SELECT set_config('t.uid', '00000000-0000-0000-0000-000000000001', false) \g /dev/null
\pset format unaligned
\pset tuples_only on
SELECT jsonb_pretty(jsonb_build_object('lista', pulso_lista(), 'detalhes', (SELECT jsonb_object_agg(id, pulso_detalhe(id)) FROM pulso_ciclos), 'admin', (SELECT d FROM admin), 'colega', (SELECT d FROM colega),
  'editores', pulso_editores_ver('00000000-0000-4000-9000-000000000004'), 'publico', pulso_publico_ciclo('exemplo5'), 'publico_encerrado', pulso_publico_ciclo('exemplo4'), 'padrao', pulso_perguntas_padrao()));
