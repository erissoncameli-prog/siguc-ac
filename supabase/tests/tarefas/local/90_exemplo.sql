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
CREATE TABLE base AS SELECT jsonb_build_object('lista', tarefas_lista(), 'detalhes', (SELECT jsonb_object_agg(id, tarefa_detalhe(id)) FROM tarefas), 'outros', (SELECT j FROM outros)) j;

-- ── Reuniões, presença, atividades ligadas e comunicados (chave "agenda"): as 13 de cima e estas ──
-- O banco usa a hora de verdade; aqui, agora() é a hora que o exemplo disser (28/12/2026 às 10h, se não disser)
CREATE FUNCTION agora() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('t.agora', true), ''), '2026-12-28 10:00-05')::timestamptz $$;
DO $$ DECLARE f regprocedure; BEGIN FOR f IN SELECT oid FROM pg_proc WHERE proname ~ '^_?(tarefa|presenca|comunicado|reuni)' AND prosrc ~ '\mnow\(\)' LOOP EXECUTE replace(pg_get_functiondef(f), 'now()', 'agora()'); END LOOP; END $$;
CREATE OR REPLACE FUNCTION _tarefa_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT (agora() AT TIME ZONE 'America/Rio_Branco')::date $$;
CREATE FUNCTION as_(q text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('t.agora', q, false) $$;
CREATE FUNCTION reuniao(de int, titulo text, com int[], dados jsonb, mais jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de);
  RETURN tarefa_criar(jsonb_build_object('titulo', titulo, 'tipo', 'reuniao', 'dados', dados, 'observadores', (SELECT jsonb_agg(p(x) ORDER BY o) FROM unnest(com) WITH ORDINALITY z(x, o))) || mais); END $$;
CREATE FUNCTION responde(q int, t int, r text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(q), tarefa_responder(n(t), r); END $$;
CREATE FUNCTION assina(t int, nome text, de text, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$ SELECT presenca_publica_assinar((SELECT token FROM presenca_listas WHERE tarefa_id = n(t)), jsonb_build_object('nome', nome, 'de_onde', de, 'compartilha', true, 'autorizacao', 1) || mais) $$;

-- 14 marcada, sou eu que organizo · 15 fui chamado e falta responder · 16 acontecendo agora, com perfil e imagem · 17 terminou e falta escrever o que foi decidido · 18 realizada · 19 e 20 nasceram da 18
SELECT as_('2026-12-14 09:00-05') \g /dev/null
SELECT reuniao(2, 'Planejar a prevenção de fogo de 2027', '{1,3,4}', '{"dia": "2027-01-05", "hora": "09:00", "ate": "10:30", "formato": "Presencial", "local": "Sala de reuniões da SEMA", "pauta": "1. O que funcionou em 2026\n2. Quem fica em cada UC\n3. Compra de equipamentos", "de_fora": "Corpo de Bombeiros"}', uc(1)) \g /dev/null
SELECT responde(3, 14, 'vou'), responde(1, 14, 'nao_vou') \g /dev/null
SELECT reuniao(5, 'Combinar a soltura dos filhotes de quelônio', '{2,6}', '{"dia": "2026-12-29", "hora": "14:00", "formato": "Pela internet", "link": "https://meet.google.com/abc-defg-hij"}') \g /dev/null
SELECT reuniao(2, 'Oficina do plano de manejo da APA Lago do Amapá', '{3,4}', '{"dia": "2026-12-28", "hora": "09:30", "ate": "12:00", "formato": "Presencial", "local": "Associação de Moradores"}', uc(1)) \g /dev/null
SELECT responde(3, 16, 'vou'), responde(4, 16, 'vou'), eu(2), presenca_perguntas(n(16), true, true) \g /dev/null
SELECT reuniao(2, 'Acertar a escala de fim de ano', '{3,4}', '{"dia": "2026-12-22", "hora": "08:00", "ate": "09:00", "formato": "Presencial", "local": "Sala do DEUC"}') \g /dev/null
UPDATE usuarios SET email = 'carlos@exemplo.invalid', telefone = '68 90000-0002' WHERE id = p(2);
SELECT presenca_perguntas(n(17), false, false) \g /dev/null
SELECT reuniao(1, 'Reunião de dezembro da DIMA', '{2,5}', '{"dia": "2026-12-15", "hora": "10:00", "ate": "11:30", "formato": "Dos dois jeitos", "local": "Sala da diretoria", "link": "https://meet.google.com/xyz-abcd-efg", "pauta": "Fechamento do ano"}') \g /dev/null
SELECT responde(2, 18, 'vou'), responde(5, 18, 'vou'), eu(1), presenca_perguntas(n(18), false, false) \g /dev/null
SELECT as_('2026-12-15 10:10-05') \g /dev/null
SELECT eu(1), presenca_assinar(n(18), '{"compartilha": false, "autorizacao": 1}'), eu(2), presenca_assinar(n(18), '{"compartilha": true, "autorizacao": 1, "email": "carlos@exemplo.invalid", "telefone": "68 90000-0002"}') \g /dev/null
SELECT as_('2026-12-15 11:40-05') \g /dev/null
SELECT faz(1, 18, 'concluir', E'1. O relatório anual fecha dia 28.\n2. O DEUC pede ao INCRA a base dos assentamentos.\n3. Nova reunião em janeiro.') \g /dev/null
SELECT nova(2, 'Pedir ao INCRA a base dos assentamentos', '{3}', jsonb_build_object('tipo', 'diligencia', 'prazo', '2027-01-11', 'origem', n(18), 'dados', '{"destinatario": "INCRA, Superintendência do Acre", "documento": "Ofício 214/2026"}'::jsonb)) \g /dev/null
SELECT reuniao(1, 'Reunião de janeiro da DIMA', '{2,5}', '{"dia": "2027-01-19", "hora": "10:00", "formato": "Presencial", "local": "Sala da diretoria"}', jsonb_build_object('origem', n(18))) \g /dev/null
SELECT responde(2, 20, 'vou') \g /dev/null
SELECT as_('2026-12-22 08:05-05') \g /dev/null
SELECT eu(3), presenca_assinar(n(17), '{"compartilha": true, "autorizacao": 1}'), assina(17, 'Raimundo Exemplo', 'Associação de Moradores') \g /dev/null
SELECT as_('2026-12-28 09:40-05') \g /dev/null
SELECT eu(3), presenca_assinar(n(16), jsonb_build_object('genero', 'homem_cis', 'raca', 'parda', 'idade', '30_50', 'imagem', true, 'termo', 1, 'compartilha', true, 'autorizacao', 1, 'email', 'tiago@exemplo.invalid')) \g /dev/null
SELECT assina(16, nome, de, jsonb_build_object('genero', g, 'raca', r, 'idade', i, 'imagem', im, 'termo', 1, 'compartilha', cp, 'telefone', fone, 'email', email)) FROM (VALUES ('Ana Exemplo da Silva', 'Comunidade Lago do Amapá', 'mulher_cis', 'preta', '30_50', true, true, '68 90000-0001', ''), ('Francisca Exemplo', 'Comunidade Lago do Amapá', 'mulher_cis', 'parda', 'mais_50', false, false, '68 90000-0003', ''),
  ('José Exemplo Souza', 'Colônia de Pescadores', 'homem_cis', 'indigena', 'mais_50', true, true, '', ''), ('Marta Exemplo', 'Universidade Federal do Acre', 'nao_disse', 'branca', '18_29', true, true, '', 'marta@exemplo.invalid')) z(nome, de, g, r, i, im, cp, fone, email) \g /dev/null
SELECT eu(2), presenca_incluir(n(16), '{"nome": "Sebastião Exemplo", "de_onde": "Ramal do Aquiri"}') \g /dev/null
SELECT as_('') \g /dev/null
CREATE TABLE termos_ab AS SELECT jsonb_build_object('aberta', presenca_publica((SELECT token FROM presenca_listas WHERE tarefa_id = n(16))), 'antes', presenca_publica((SELECT token FROM presenca_listas WHERE tarefa_id = n(14))), 'encerrada', presenca_publica((SELECT token FROM presenca_listas WHERE tarefa_id = n(17)))) j;

-- comunicados: 1 falta a minha ciência · 2 enviado por mim, falta gente · 3 rascunho meu · 4 agendado meu · 5 já confirmei · 6 corrige o 5
CREATE SEQUENCE s5; CREATE SEQUENCE s6; ALTER TABLE comunicados ALTER id SET DEFAULT faixa('9400', 's5'); ALTER TABLE comunicado_anexos ALTER id SET DEFAULT faixa('9500', 's6');
CREATE FUNCTION c(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-9400-' || lpad(i::text, 12, '0'))::uuid $$;
CREATE FUNCTION com(de int, titulo text, texto text, para jsonb) RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(de); RETURN comunicado_salvar(NULL, jsonb_build_object('titulo', titulo, 'texto', texto) || para); END $$;
CREATE FUNCTION do_deuc() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('setores', jsonb_build_array((SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'))) $$;
SELECT as_('2026-12-28 08:00-05'), com(7, 'Recesso de fim de ano', E'A Secretaria funciona em regime de plantão de 30/12 a 02/01.\n\nCada setor manda a escala até amanhã.', '{"todos": true}') \g /dev/null
SELECT comunicado_enviar(c(1)) \g /dev/null
SELECT as_('2026-12-27 09:00-05'), com(2, 'Novo modelo de relatório de campo', E'A partir de janeiro, o relatório de campo segue o modelo em anexo.\n\nDúvidas, falem comigo.', do_deuc()) \g /dev/null
INSERT INTO storage.objects (bucket_id, name) VALUES ('tarefas-anexos', c(2) || '/' || n(704) || '.docx');
SELECT comunicado_anexar(c(2), c(2) || '/' || n(704) || '.docx', 'Modelo de relatório.docx'), comunicado_enviar(c(2)) \g /dev/null
SELECT eu(3), comunicado_abrir(c(2)), comunicado_ciente(c(2)) \g /dev/null
SELECT com(2, 'Troca de crachás', 'Os crachás novos ficam prontos no dia 15. Tragam o antigo.', do_deuc()) \g /dev/null
SELECT com(2, 'Vistoria dos veículos', 'A vistoria será no pátio, das 8h às 12h.', jsonb_build_object('pessoas', jsonb_build_array(p(3)))), comunicado_enviar(c(4), '2027-01-04 08:00-05') \g /dev/null
SELECT as_('2026-12-20 09:00-05'), com(1, 'Prazo das diárias', 'As diárias de dezembro fecham no dia 29.', '{}'::jsonb || jsonb_build_object('pessoas', jsonb_build_array(p(2), p(5)))) \g /dev/null
SELECT comunicado_enviar(c(5)), eu(2), comunicado_ciente(c(5)) \g /dev/null
SELECT as_('2026-12-21 09:00-05'), eu(1), comunicado_salvar(NULL, jsonb_build_object('titulo', 'Prazo das diárias (corrigido)', 'texto', 'As diárias de dezembro fecham no dia 30, e não 29.', 'pessoas', jsonb_build_array(p(2), p(5)), 'retifica', c(5))) \g /dev/null
SELECT comunicado_enviar(c(6)), eu(2), comunicado_ciente(c(6)) \g /dev/null
SELECT as_('') \g /dev/null

UPDATE tarefas SET criado_em = timestamptz '2026-12-14 09:00-05' + numero * interval '10 minutes', atualizado_em = timestamptz '2026-12-28 09:00-05' WHERE numero > 13;
UPDATE tarefa_comentarios SET criado_em = timestamptz '2026-12-15 11:40-05' WHERE tarefa_id = n(18);
WITH e AS (SELECT id, row_number() OVER (ORDER BY criado_em, id) AS k FROM tarefa_eventos WHERE tarefa_id >= n(14)) UPDATE tarefa_eventos x SET criado_em = timestamptz '2026-12-14 09:00-05' + e.k * interval '1 hour' FROM e WHERE e.id = x.id;
WITH a AS (SELECT id, tarefa_id, row_number() OVER (PARTITION BY tarefa_id ORDER BY nome) AS k FROM presenca_assinaturas) UPDATE presenca_assinaturas x SET assinada_em = _tarefa_reuniao_inicio(t.dados) + a.k * interval '2 minutes', id = ('00000000-0000-4000-9600-' || lpad((t.numero * 100 + a.k)::text, 12, '0'))::uuid FROM a, tarefas t WHERE a.id = x.id AND t.id = x.tarefa_id;
UPDATE presenca_listas l SET token = 'exemplo' || t.numero FROM tarefas t WHERE t.id = l.tarefa_id;
UPDATE comunicados SET criado_em = coalesce(enviado_em, '2026-12-27 10:00-05');
CREATE FUNCTION comunicado(q int, i int) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(q); RETURN comunicado_abrir(c(i)); END $$;

CREATE TABLE agenda AS SELECT jsonb_build_object('participante16', visto(3, 16), 'participante17', visto(3, 17)) j;
SELECT eu(2) \g /dev/null
UPDATE agenda SET j = j || jsonb_build_object('lista', tarefas_lista(), 'detalhes', (SELECT jsonb_object_agg(id, tarefa_detalhe(id)) FROM tarefas WHERE numero > 13), 'publica', (SELECT x.j FROM termos_ab x));
-- só o que muda do detalhe para o arquivo
UPDATE agenda SET j = j || jsonb_build_object('baixada16', (SELECT jsonb_build_object('presenca', x->'presenca', 'exportado_por', x->'exportado_por', 'exportado_em', x->'exportado_em') FROM presenca_exportar(n(16), 'pdf') x));
CREATE TABLE avisos_ AS SELECT comunicados_lista() || jsonb_build_object('detalhes', (SELECT jsonb_object_agg(i, comunicado_abrir(c(i))) FROM generate_series(1, 6) i)) j;
\pset format unaligned
\pset tuples_only on
SELECT jsonb_pretty((SELECT j FROM base) || jsonb_build_object('apoio', tarefa_apoio(),
  'assuntos', jsonb_build_object('imac', tarefa_assuntos('imac'), 'projeto', tarefa_assuntos('projeto'), 'ocorrencia', tarefa_assuntos('ocorrencia'), 'pesquisa', tarefa_assuntos('pesquisa')),
  'ucs', (SELECT jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome) FROM unidades_conservacao), 'agenda', (SELECT j FROM agenda), 'comunicados', (SELECT j FROM avisos_)));
