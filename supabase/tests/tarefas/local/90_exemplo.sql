-- Gera tests/fixtures/tarefas.json: o que as funções de verdade devolvem, para os testes de tela não inventarem formato.
-- "Hoje" é sempre 28/12/2026. Nenhuma pessoa real. Uso: rodar.sh --exemplo > tests/fixtures/tarefas.json
\set ON_ERROR_STOP 1
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.uid', '00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'), false) $$;
CREATE FUNCTION p(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT '2026-12-28'::date $$;
-- códigos previsíveis: tarefa 1 = …9000-000000000001, e uma faixa para cada tabela
CREATE FUNCTION faixa(t text, s regclass) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-' || t || '-' || lpad(nextval(s)::text, 12, '0'))::uuid $$;
CREATE SEQUENCE s1; CREATE SEQUENCE s2; CREATE SEQUENCE s3; CREATE SEQUENCE s4;
ALTER TABLE tarefas ALTER id SET DEFAULT faixa('9000', 's1'); ALTER TABLE tarefa_itens ALTER id SET DEFAULT faixa('9100', 's2'); ALTER TABLE tarefa_comentarios ALTER id SET DEFAULT faixa('9200', 's3'); ALTER TABLE tarefa_anexos ALTER id SET DEFAULT faixa('9300', 's4');
CREATE FUNCTION n(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-9000-' || lpad(i::text, 12, '0'))::uuid $$;
CREATE FUNCTION nova(de int, titulo text, para int[], mais jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de);
  RETURN tarefa_criar(jsonb_build_object('titulo', titulo, 'tipo', 'geral', 'responsaveis', (SELECT jsonb_agg(p(x) ORDER BY o) FROM unnest(para) WITH ORDINALITY z(x, o))) || mais); END $$;
CREATE FUNCTION faz(de int, t int, acao text, texto text DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de), tarefa_situacao(n(t), acao, texto); END $$;
CREATE FUNCTION marca(t int, k int) RETURNS void LANGUAGE sql AS $$ SELECT tarefa_item_marcar((SELECT id FROM tarefa_itens WHERE tarefa_id = n(t) ORDER BY id OFFSET k - 1 LIMIT 1), 'feita') $$;
UPDATE usuarios SET nome_completo = 'Pessoa de Teste' WHERE id = p(2);   -- quem usa a tela nos testes: chefe do DEUC
INSERT INTO imac_demandas (id, protocolo, titulo, dono, uc_id) VALUES (n(901), 'IMAC-2026-0004', 'CAR na Floresta Estadual do Antimary', p(2), NULL);
UPDATE unidades_conservacao SET id = CASE WHEN nome LIKE 'APA%' THEN n(801) ELSE n(802) END;
INSERT INTO projetos_analise (id, titulo, uc_id) VALUES (n(902), 'Ramal novo na APA', n(801));
CREATE FUNCTION uc(i int) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('uc_id', n(800 + i)) $$;

SELECT nova(1, 'Conferir a resposta do IMAC sobre o CAR na Floresta Estadual do Antimary', '{2}', jsonb_build_object('prazo', '2026-12-30', 'tipo', 'documento', 'assunto_tipo', 'imac', 'assunto_id', n(901), 'subtarefas', '["Ler o ofício", "Comparar com o SICAR"]'::jsonb,
  'descricao', E'O ofício chegou no dia 21.\nConfira se os quatro imóveis citados são os mesmos que pedimos.')) \g /dev/null
SELECT faz(2, 1, 'comecar'), marca(1, 1) \g /dev/null
SELECT nova(5, 'Revisar o relatório da temporada de quelônios', '{2}', '{"prazo": "2026-12-29", "tipo": "relatorio"}') \g /dev/null
SELECT nova(2, 'Trocar as placas da entrada do Parque Estadual Chandless', '{3}', uc(2) || '{"prazo": "2026-12-29", "tipo": "campo", "subtarefas": ["Retirar as antigas", "Fotografar as novas"]}') \g /dev/null
SELECT faz(3, 3, 'comecar'), marca(3, 1), marca(3, 2) \g /dev/null
SELECT tarefa_comentar(n(3), 'Fui na quinta. A placa da margem direita estava quebrada.') \g /dev/null
SELECT faz(3, 3, 'entregar', 'Placas trocadas nos dois lados. As fotos estão aqui.') \g /dev/null
INSERT INTO storage.objects (bucket_id, name) SELECT 'tarefas-anexos', n(t) || '/' || n(700 + k) || e FROM (VALUES (3, 1, '.webp'), (3, 2, '.pdf'), (1, 3, '.pdf')) z(t, k, e);
SELECT tarefa_anexar(n(3), n(3) || '/' || n(701) || '.webp', 'placa-margem-direita.jpg', (SELECT max(id::text)::uuid FROM tarefa_comentarios)), tarefa_anexar(n(3), n(3) || '/' || n(702) || '.pdf', 'Modelo da placa.pdf') \g /dev/null
SELECT nova(2, 'Separar os frascos da campanha de janeiro', '{4}', uc(1) || '{"prazo": "2027-01-08", "prioridade": "urgente", "subtarefas": ["Pedir gelo", "Imprimir etiquetas"]}') \g /dev/null
SELECT marca(4, 2) \g /dev/null
SELECT nova(2, 'Visitar o foco de calor na APA Lago do Amapá', '{3,4}', uc(1) || '{"tipo": "campo"}') \g /dev/null
SELECT faz(3, 5, 'bloquear', 'Não há veículo livre até quarta.') \g /dev/null
SELECT nova(2, 'Organizar a pasta de ofícios de 2026', '{2}') \g /dev/null
SELECT faz(2, 6, 'comecar') \g /dev/null
SELECT nova(3, 'Atualizar a lista de moradores do núcleo', '{4}', uc(1) || '{"prazo": "2027-02-15"}') \g /dev/null
SELECT nova(5, 'Montar o plano da próxima temporada', '{6}', jsonb_build_object('observadores', jsonb_build_array(p(2)), 'prazo', '2027-01-20')) \g /dev/null
SELECT nova(2, 'Enviar o mapa da trilha para a gráfica', '{3}') \g /dev/null
SELECT faz(2, 9, 'concluir', 'Enviado por e-mail.') \g /dev/null
SELECT nova(2, 'Reunir fotos antigas do Chandless', '{3}') \g /dev/null
SELECT faz(2, 10, 'cancelar', 'As fotos já estavam no acervo.') \g /dev/null
SELECT nova(1, 'Escrever a parte do DEUC no relatório anual', '{2}', '{"prazo": "2026-12-28", "tipo": "relatorio"}') \g /dev/null
SELECT faz(2, 11, 'entregar', 'Texto pronto, faltam só as fotos do Antimary.') \g /dev/null
SELECT nova(2, 'Conferir as diárias de dezembro', '{3}', '{"restrita": true, "prazo": "2027-01-05"}') \g /dev/null
SELECT nova(1, 'Fechar o calendário de 2027 do DEBIO', '{5}', '{"prazo": "2027-01-15"}') \g /dev/null
SELECT eu(1), tarefa_item_salvar(n(13), NULL, 'Mandar as datas do DEUC', p(2), '2027-01-10') \g /dev/null

-- datas fixas, para o arquivo não mudar a cada geração
UPDATE tarefas SET criado_em = timestamptz '2026-12-14 09:00-05' + numero * interval '7 hours', atualizado_em = timestamptz '2026-12-27 09:00-05', entregue_em = CASE WHEN entregue_em IS NOT NULL THEN timestamptz '2026-12-22 16:00-05' END, encerrado_em = CASE WHEN encerrado_em IS NOT NULL THEN timestamptz '2026-12-24 10:00-05' + numero * interval '1 hour' END;
UPDATE tarefas SET prazo = '2026-12-22' WHERE id = n(2);
UPDATE tarefa_itens SET criado_em = timestamptz '2026-12-14 09:00-05' + right(id::text, 4)::int * interval '1 minute', feito_em = CASE WHEN feito_em IS NOT NULL THEN timestamptz '2026-12-21 10:00-05' END;
UPDATE tarefa_comentarios SET criado_em = timestamptz '2026-12-21 09:00-05' + right(id::text, 4)::int * interval '2 hours';
UPDATE tarefa_comentarios SET criado_em = timestamptz '2026-12-22 16:00-05' WHERE tipo = 'entrega';
UPDATE tarefa_anexos SET criado_em = timestamptz '2026-12-22 16:00-05';
WITH e AS (SELECT id, row_number() OVER (ORDER BY criado_em) AS k FROM tarefa_eventos) UPDATE tarefa_eventos x SET criado_em = timestamptz '2026-12-14 09:00-05' + e.k * interval '4 hours' FROM e WHERE e.id = x.id;

CREATE FUNCTION visto(q int, t int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(q); RETURN tarefa_detalhe(n(t)); END $$;
CREATE TABLE outros AS SELECT jsonb_build_object('tecnico5', visto(3, 5), 'tecnico3', visto(3, 3), 'colega3', visto(4, 3), 'super6', visto(7, 6)) j;
UPDATE tarefas SET entregue_em = timestamptz '2026-12-01 16:00-05' WHERE id = n(12); UPDATE tarefas SET situacao = 'revisao' WHERE id = n(12);
INSERT INTO tarefa_comentarios (tarefa_id, autor_id, tipo, texto, criado_em) VALUES (n(12), p(3), 'entrega', 'Tudo conferido.', '2026-12-01 16:00-05');
UPDATE outros SET j = j || jsonb_build_object('admin12', visto(7, 12));
DELETE FROM tarefa_comentarios WHERE tarefa_id = n(12); UPDATE tarefas SET entregue_em = NULL, situacao = 'a_fazer' WHERE id = n(12);
SELECT eu(2) \g /dev/null
\pset format unaligned
\pset tuples_only on
SELECT jsonb_pretty(jsonb_build_object('lista', tarefas_lista(), 'detalhes', (SELECT jsonb_object_agg(id, tarefa_detalhe(id)) FROM tarefas), 'outros', (SELECT j FROM outros), 'apoio', tarefa_apoio(),
  'assuntos', jsonb_build_object('imac', tarefa_assuntos('imac'), 'projeto', tarefa_assuntos('projeto'), 'ocorrencia', tarefa_assuntos('ocorrencia'), 'pesquisa', tarefa_assuntos('pesquisa')),
  'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao)));
