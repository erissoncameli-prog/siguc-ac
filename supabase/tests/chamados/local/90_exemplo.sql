-- Gera tests/fixtures/chamados.json: o que as funções de verdade devolvem, para os testes de tela não inventarem formato.
-- "Agora" é segunda, 28/12/2026, 10h no Acre. Nenhuma pessoa real. Uso: rodar.sh --exemplo > tests/fixtures/chamados.json
\set ON_ERROR_STOP 1
-- códigos previsíveis, uma faixa para cada tabela: chamado 1 = …9000-000000000001
CREATE FUNCTION faixa(t text, s regclass) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-' || t || '-' || lpad(nextval(s)::text, 12, '0'))::uuid $$;
CREATE SEQUENCE s1; CREATE SEQUENCE s2; CREATE SEQUENCE s3; CREATE SEQUENCE s4;
ALTER TABLE ti_equipamentos ALTER id SET DEFAULT faixa('9100', 's1'); ALTER TABLE chamado_mensagens ALTER id SET DEFAULT faixa('9200', 's2'); ALTER TABLE chamado_anexos ALTER id SET DEFAULT faixa('9300', 's3'); ALTER TABLE pat_bens ALTER id SET DEFAULT faixa('9400', 's4');
CREATE FUNCTION n(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-9000-' || lpad(i::text, 12, '0'))::uuid $$;
CREATE FUNCTION e(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-9100-' || lpad(i::text, 12, '0'))::uuid $$;
CREATE FUNCTION novo(i int, de int, titulo text, cat text, im int, af int, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de), chamado_abrir(jsonb_build_object('id', n(i), 'titulo', titulo, 'categoria', cat, 'impede', im, 'afeta', af) || mais); END $$;
CREATE FUNCTION anda(de int, i int, acao text, p jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de); RETURN chamado_acao(n(i), acao, p); END $$;
CREATE FUNCTION equipa(x jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(15), chamado_equipamento_salvar(x); END $$;

SELECT equipa(jsonb_build_object('tipo', 'computador', 'descricao', 'Computador Dell', 'marca', 'Dell', 'modelo', 'OptiPlex 3080', 'tombamento', '000451', 'serie', 'ABC123', 'setor_id', md5('DEUC')::uuid, 'pessoa_id', p(3), 'local', 'Sala 4', 'tecnico', '{"processador": "Intel i5", "memoria": "8 GB", "disco": "SSD 256 GB", "sistema": "Windows 11"}'::jsonb)) \g /dev/null
SELECT equipa(jsonb_build_object('tipo', 'impressora', 'descricao', 'Impressora HP', 'marca', 'HP', 'modelo', 'M404', 'tombamento', '000788', 'setor_id', md5('DEUC')::uuid, 'local', 'Corredor')) \g /dev/null
SELECT equipa(jsonb_build_object('tipo', 'notebook', 'descricao', 'Notebook Lenovo', 'serie', 'LNV-77', 'setor_id', md5('DEBIO')::uuid, 'pessoa_nome', 'Estagiária do setor')) \g /dev/null
SELECT equipa('{"tipo": "monitor", "descricao": "Monitor LG 22", "tombamento": "1200"}') \g /dev/null
SELECT equipa(jsonb_build_object('tipo', 'energia', 'descricao', 'Nobreak SMS 1200VA', 'tombamento', '1310', 'setor_id', md5('DAF')::uuid, 'estado', 'conserto')) \g /dev/null
SELECT equipa('{"tipo": "computador", "descricao": "Computador antigo", "tombamento": "0099", "estado": "fora", "local": "Depósito"}') \g /dev/null
SELECT bem('b1', 'Notebook Acer Aspire', 'informatica', jsonb_build_object('tombamento', '2001', 'serie', 'ACR-1', 'marca', 'Acer', 'setor', md5('DEUC')::uuid)) \g /dev/null

SELECT novo(1, 3, 'O computador não liga', 'computador', 2, 0, jsonb_build_object('equipamentos', jsonb_build_array(e(1)), 'descricao', E'Desligou sozinho ontem à tarde.\nA luz da frente não acende.', 'local', 'Sala 4', 'contato', 'ramal 12')) \g /dev/null
SELECT novo(2, 6, 'Sem internet no prédio', 'rede', 2, 2, '{"local": "Bloco B"}'), anda(15, 2, 'assumir'), anda(15, 2, 'comecar') \g /dev/null
SELECT eu(15), chamado_comentar(n(2), 'A operadora confirmou a queda. Protocolo 555.', true) \g /dev/null
SELECT novo(3, 3, 'A impressora puxa duas folhas', 'impressora', 1, 1, jsonb_build_object('equipamentos', jsonb_build_array(e(2)))), anda(15, 3, 'assumir') \g /dev/null
INSERT INTO storage.objects (bucket_id, name) SELECT 'chamados', n(3) || '/' || n(700 + k) || x FROM (VALUES (1, '.webp'), (2, '.pdf')) z(k, x);
SELECT eu(3), chamado_anexar(n(3), n(3) || '/' || n(701) || '.webp', 'folhas.jpg'), chamado_anexar(n(3), n(3) || '/' || n(702) || '.pdf', 'Manual.pdf') \g /dev/null
SELECT anda(15, 3, 'parar', '{"motivo": "pessoa", "texto": "Acontece com qualquer papel ou só com o reciclado?"}') \g /dev/null
SELECT novo(4, 11, 'Instalar o leitor de PDF', 'programa', 0, 0), anda(16, 4, 'assumir') \g /dev/null
SELECT novo(5, 3, 'Senha do e-mail bloqueada', 'acesso', 1, 0), anda(15, 5, 'assumir'), anda(15, 5, 'resolver', '{"texto": "Conta liberada. A senha nova foi passada por telefone."}') \g /dev/null
SELECT novo(6, 4, 'Notebook para o trabalho de campo', 'novo', 1, 0, '{"descricao": "O atual não segura a bateria."}') \g /dev/null
SELECT novo(7, 3, 'Teclado com teclas presas', 'computador', 1, 0, jsonb_build_object('equipamentos', jsonb_build_array(e(1)))), anda(15, 7, 'assumir'), anda(15, 7, 'resolver', '{"texto": "Teclado trocado por um novo."}'), anda(3, 7, 'confirmar', '{"nota": 5, "texto": "Foi rápido, obrigado."}') \g /dev/null
SELECT novo(8, 6, 'Monitor com listras', 'computador', 0, 0, '{"plaqueta": "7788"}') \g /dev/null
SELECT novo(9, 3, 'Mouse sem fio parou', 'computador', 0, 0), anda(3, 9, 'cancelar', '{"texto": "Era só a pilha."}') \g /dev/null
SELECT novo(10, 11, 'Nobreak apitando', 'computador', 1, 1, jsonb_build_object('equipamentos', jsonb_build_array(e(5)))), anda(15, 10, 'assumir'), anda(15, 10, 'comecar'), anda(15, 10, 'parar', '{"motivo": "peca", "texto": "Pedi duas baterias ao almoxarifado."}') \g /dev/null

-- datas fixas: quando cada um nasceu e quanto depois veio cada passo
CREATE TEMP TABLE q (i int, em timestamptz);
INSERT INTO q VALUES (1, ac('2026-12-28 09:30')), (2, ac('2026-12-28 08:10')), (3, ac('2026-12-22 09:00')), (4, ac('2026-12-23 15:00')), (5, ac('2026-12-23 10:00')), (6, ac('2026-12-24 11:00')), (7, ac('2026-12-14 08:30')), (8, ac('2026-12-22 16:00')), (9, ac('2026-12-10 14:00')), (10, ac('2026-12-21 08:00'));
WITH z AS (SELECT x.id, q.em + (row_number() OVER (PARTITION BY x.chamado_id ORDER BY x.criado_em)) * interval '20 minutes' AS em FROM chamado_mensagens x JOIN q ON n(q.i) = x.chamado_id) UPDATE chamado_mensagens m SET criado_em = z.em FROM z WHERE z.id = m.id;
WITH z AS (SELECT x.id, q.em + (row_number() OVER (PARTITION BY x.chamado_id ORDER BY x.criado_em) - 1) * interval '15 minutes' AS em FROM chamado_eventos x JOIN q ON n(q.i) = x.chamado_id) UPDATE chamado_eventos m SET criado_em = z.em FROM z WHERE z.id = m.id;
UPDATE chamado_anexos a SET criado_em = q.em FROM q WHERE n(q.i) = a.chamado_id;
UPDATE chamados c SET criado_em = q.em, inicio_em = CASE WHEN c.inicio_em IS NOT NULL THEN q.em END, respondido_em = CASE WHEN c.respondido_em IS NOT NULL THEN q.em + interval '15 minutes' END, comecou_em = CASE WHEN c.comecou_em IS NOT NULL THEN q.em + interval '30 minutes' END, parado_em = CASE WHEN c.parado IS NOT NULL THEN q.em + interval '45 minutes' END,
  resolvido_em = CASE WHEN c.resolvido_em IS NOT NULL THEN q.em + interval '45 minutes' END, encerrado_em = CASE WHEN c.encerrado_em IS NOT NULL THEN q.em + interval '1 hour' END, atualizado_em = q.em + interval '1 hour', pausado_min = 0 FROM q WHERE n(q.i) = c.id;
SELECT _ch_prazos(id) FROM chamados \g /dev/null
UPDATE chamados c SET prazo_resposta = _ch_somar(c.inicio_em, p.resposta_min + p.resposta_dias * _ch_dia_min()) FROM chamado_prioridades p WHERE p.codigo = c.prioridade;
WITH z AS (SELECT id, ac('2026-12-01 08:00') + (row_number() OVER (ORDER BY id)) * interval '5 minutes' AS em FROM ti_equipamentos) UPDATE ti_equipamentos m SET criado_em = z.em, atualizado_em = z.em FROM z WHERE z.id = m.id;
UPDATE ti_equipamento_eventos v SET criado_em = m.criado_em FROM ti_equipamentos m WHERE m.id = v.equipamento_id;
UPDATE pat_bens SET criado_em = ac('2026-12-01 08:00');
SELECT eu(15), chamado_equipamentos() \g /dev/null
UPDATE ti_equipamentos SET criado_em = ac('2026-12-01 09:00') WHERE bem_id IS NOT NULL;

CREATE FUNCTION visao(quem int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(quem);
  RETURN jsonb_build_object('lista', chamados_lista(), 'apoio', chamado_apoio(), 'detalhes', (SELECT jsonb_object_agg(id, chamado_detalhe(id)) FROM chamados WHERE chamado_detalhe(id) IS NOT NULL)); END $$;
CREATE FUNCTION tudo() RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb; BEGIN
  r := jsonb_build_object('pessoa', visao(3), 'chefe', visao(2), 'ti', visao(15), 'chefe_ti', visao(16) - 'detalhes' - 'apoio');
  PERFORM eu(15);
  RETURN r || jsonb_build_object('equipamentos', chamado_equipamentos(), 'equip_detalhes', (SELECT jsonb_object_agg(id, chamado_equipamento(id)) FROM ti_equipamentos WHERE ativo)); END $$;
-- O QR Code: o que a página sem conta recebe em cada momento, e o mesmo chamado visto na mesa. Fica fora das listas acima.
CREATE FUNCTION passo(quando text, coluna text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
  EXECUTE format('UPDATE chamados SET atualizado_em = $1%s WHERE id = n(11)', CASE WHEN coluna <> '' THEN format(', %I = $1', coluna) ELSE '' END) USING ac(quando);
  UPDATE chamado_mensagens SET criado_em = ac(quando) WHERE chamado_id = n(11) AND criado_em > ac('2026-12-28 12:00'); UPDATE chamado_eventos SET criado_em = ac(quando) WHERE chamado_id = n(11) AND criado_em > ac('2026-12-28 12:00');
END $$;
CREATE FUNCTION publico() RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb := '{}'; k text := repeat('0123456789abcdef', 2); q text := (SELECT qr FROM ti_equipamentos WHERE id = e(2)); BEGIN
  PERFORM eu(0); r := jsonb_build_object('equipamento', chamado_publico_equipamento(q), 'patrimonio', chamado_publico_equipamento((SELECT codigo FROM pat_bens LIMIT 1)));
  PERFORM chamado_publico_abrir(q, jsonb_build_object('id', n(11), 'categoria', 'impressora', 'titulo', 'Papel preso na bandeja', 'descricao', 'Já desliguei e liguei.', 'impede', 1, 'afeta', 1, 'nome', 'Zélia Visitante', 'contato', '(68) 90000-0011', 'local', 'Recepção'));
  UPDATE chamados SET acompanhar = k, criado_em = ac('2026-12-28 08:40'), inicio_em = ac('2026-12-28 08:40') WHERE id = n(11); PERFORM _ch_prazos(n(11)), passo('2026-12-28 08:40', '');
  r := r || jsonb_build_object('recebido', chamado_publico_ver(k)); PERFORM eu(15); r := r || jsonb_build_object('mesa', chamado_detalhe(n(11)), 'link', k);
  PERFORM chamado_acao(n(11), 'assumir'), passo('2026-12-28 09:00', 'respondido_em');
  PERFORM chamado_acao(n(11), 'parar', '{"motivo": "pessoa", "texto": "Aparece algum número no visor?"}'), passo('2026-12-28 09:10', 'parado_em');
  PERFORM eu(0); r := r || jsonb_build_object('pergunta', chamado_publico_ver(k));
  PERFORM chamado_publico_agir(k, 'responder', '{"texto": "Aparece E-04."}'), passo('2026-12-28 09:20', '');
  UPDATE chamados SET pausado_min = 10 WHERE id = n(11); PERFORM _ch_prazos(n(11));   -- o tempo parado é medido pelo relógio de verdade
  PERFORM eu(15); r := r || jsonb_build_object('mesa_respondeu', chamado_detalhe(n(11)));
  PERFORM chamado_acao(n(11), 'resolver', '{"texto": "Rolo de papel limpo e testado com dez folhas."}'); UPDATE chamados SET comecou_em = ac('2026-12-28 09:30') WHERE id = n(11); PERFORM passo('2026-12-28 09:40', 'resolvido_em');
  PERFORM eu(0); r := r || jsonb_build_object('resolvido', chamado_publico_ver(k));
  PERFORM chamado_publico_agir(k, 'confirmar', '{"nota": 5}'), passo('2026-12-28 09:50', 'encerrado_em');
  RETURN r || jsonb_build_object('encerrado', chamado_publico_ver(k)); END $$;
\pset format unaligned
UPDATE ti_equipamentos SET qr = right(id::text, 12);
-- O painel: um ano de histórico inventado, com as medidas já gravadas. "Agora" fica parado em 28/12/2026, às 10h.
CREATE FUNCTION historico() RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN
  CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE AS 'SELECT date ''2026-12-28''';
  -- as medidas saíram do relógio de verdade: refaz com os horários fixos (é o próprio gatilho que mede)
  ALTER TABLE chamados DISABLE TRIGGER trg_ch_medir; UPDATE chamados SET resposta_min = NULL, resposta_ok = NULL, solucao_min = NULL, solucao_ok = NULL, voltas_min = 0, atrasou = false; ALTER TABLE chamados ENABLE TRIGGER trg_ch_medir; UPDATE chamados SET titulo = titulo;
  EXECUTE replace(pg_get_functiondef('chamados_painel(date)'::regprocedure), '< now()', '< ac(''2026-12-28 10:00'')');
  INSERT INTO chamados (id, titulo, categoria, impede, afeta, prioridade, solicitante_id, setor_id, atendente_id, situacao, inicio_em, criado_em, respondido_em, comecou_em, resolvido_em, encerrado_em, resposta_min, resposta_ok, solucao_min, solucao_ok, nota, reaberturas, origem, nome, contato, acompanhar)
  SELECT n(100 + i), 'Chamado antigo ' || i, cat, 1, 0, pri, CASE WHEN i % 5 > 0 THEN p(3) END, md5(setor)::uuid, p(CASE WHEN i % 3 = 0 THEN 16 ELSE 15 END), CASE WHEN i % 13 = 0 THEN 'cancelado' ELSE 'encerrado' END, em, em, em, em, CASE WHEN i % 13 > 0 THEN em + make_interval(days => 1 + sol / 480) END, em + make_interval(days => 2 + sol / 480),
    CASE WHEN i % 13 > 0 THEN res END, CASE WHEN i % 13 > 0 THEN res <= CASE pri WHEN 'alta' THEN 120 WHEN 'normal' THEN 240 ELSE 480 END END, CASE WHEN i % 13 > 0 THEN sol END, CASE WHEN i % 13 > 0 THEN sol <= CASE pri WHEN 'alta' THEN 480 WHEN 'normal' THEN 1440 ELSE 3360 END END,
    CASE WHEN i % 13 > 0 AND i % 4 > 0 THEN 1 + (i * 7) % 5 END, CASE WHEN i % 9 = 0 THEN 1 ELSE 0 END, CASE WHEN i % 5 = 0 THEN 'qr' ELSE 'conta' END, CASE WHEN i % 5 = 0 THEN 'Visitante Inventado' END, CASE WHEN i % 5 = 0 THEN 'ramal 99' END, CASE WHEN i % 5 = 0 THEN 'antigo-' || i END
   FROM (SELECT i, (ARRAY['computador', 'rede', 'computador', 'impressora', 'acesso', 'programa', 'computador', 'outro'])[1 + i % 8] AS cat, (ARRAY['normal', 'alta', 'normal', 'baixa'])[1 + i % 4] AS pri, (ARRAY['DEUC', 'DEBIO', 'DEUC', 'DAF', 'DIMA'])[1 + i % 5] AS setor, ac('2026-01-12 09:00') + make_interval(days => i * 6) AS em, 10 + (i * 37) % 300 AS res, 30 + (i * i * 53) % 2600 AS sol FROM generate_series(1, 54) i) z;
  INSERT INTO chamado_bens (chamado_id, equipamento_id, criado_em) SELECT n(100 + i), e(CASE WHEN i % 8 IN (0, 2, 6) THEN 1 WHEN i % 8 = 3 THEN 2 ELSE 5 END), ac('2026-01-01 08:00') FROM generate_series(1, 54) i WHERE i % 8 IN (0, 2, 3, 6) OR i % 16 = 7;
  PERFORM eu(16); RETURN jsonb_build_object('tudo', chamados_painel(), 'desde_2025', chamados_painel('2025-01-01')); END $$;
CREATE FUNCTION em_ordem() RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE r jsonb := tudo(); BEGIN r := r || jsonb_build_object('qr', publico()); RETURN r || jsonb_build_object('painel', historico()); END $$;
SELECT em_ordem();
