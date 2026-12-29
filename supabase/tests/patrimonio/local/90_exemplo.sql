-- Dados INVENTADOS dos testes de tela (tests/fixtures/patrimonio.json), feitos pelas próprias funções do banco. Hoje = 16/12/2026.
-- 1 com Tiago · 2 esperando Tiago aceitar · 3 recusado por Gilda · 4 e 5 guardados (5 já foi e voltou) · 6 com Tiago, quer devolver · 7 sem responsável, sem nota
-- 8 emprestado a Bia, atrasado, usado também no Fundo Amazônia, separado para as Brigadas · 9 doado, guardado, no Biomonitor com o monitor · 10 anulado
-- 11 furtada com Tiago, falta o boletim · 12 com defeito, na garantia · 13 no conserto, atrasado, com Bia · 14 baixa pedida pela gestora · 15 com baixa por furto, era de Tiago · 16 voltou sem conserto
-- Nos módulos, sem ficha: uma barraca (Biomonitor), três sopradores numa linha só (Brigadas) e uma lanterna que não é patrimônio
\set ON_ERROR_STOP 1
CREATE OR REPLACE FUNCTION _pat_hoje() RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$ SELECT date '2026-12-16' $$;
CREATE SEQUENCE sx;
CREATE FUNCTION sid() RETURNS uuid LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$ SELECT ('00000000-0000-4000-a000-' || lpad(nextval('sx')::text, 12, '0'))::uuid $$;
GRANT EXECUTE ON FUNCTION sid() TO PUBLIC;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'id' AND data_type = 'uuid' AND table_name ~ '^(pat_(?!registros)|biomonitor_equipamentos$|equipamentos_brigada$)' LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN id SET DEFAULT sid()', r.table_name); END LOOP; END $$;
UPDATE unidades_conservacao SET id = md5(nome)::uuid;
CREATE FUNCTION ent(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-b000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION termo(k text, bens int[], pessoa int, mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$
  INSERT INTO t SELECT k, pat_termo_criar(jsonb_build_object('bens', (SELECT jsonb_agg(bem(x)) FROM unnest(bens) x), 'pessoa', p(pessoa), 'tipo', 'uso') || mais) $$;
CREATE FUNCTION aceitar(k text, pessoa int) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM eu(pessoa, 'ok'); PERFORM pat_termo_decidir(c(k), true, NULL, pat_documento('termo', c(k))->>'hash'); PERFORM eu(15); END $$;

SELECT eu(15) \g /dev/null
INSERT INTO t SELECT 'dep', pat_local_salvar(NULL, 'Depósito da sede', NULL);
INSERT INTO t SELECT 'sala', pat_local_salvar(NULL, 'Sala 3, sede', NULL);
INSERT INTO t SELECT 'base', pat_local_salvar(NULL, 'Base do Lago do Amapá', (SELECT id FROM unidades_conservacao WHERE nome LIKE 'APA%'));
SELECT pat_projeto_salvar('fundo-amazonia', '{"nome": "Fundo Amazônia", "financiador": "BNDES", "contrato": "CT-000/2025", "titularidade": "a_confirmar", "frase_etiqueta": "Adquirido com recursos do Fundo Amazônia", "ativo": true}') \g /dev/null
SELECT pat_entrada(jsonb_build_object('id', ent(1), 'origem', 'projeto', 'fornecedor', 'Loja Exemplo Ltda', 'empenho', '100/2026', 'adquirido_em', '2026-05-04', 'uso_desde', '2026-05-20', 'local_id', c('sala'),
  'nota', jsonb_build_object('numero', '1234', 'data', '2026-05-02', 'chave', repeat('1', 44), 'caminho', arq(ent(1), 9, 'pdf'), 'nome', 'nota.pdf'),
  'linhas', jsonb_build_array(linha(ent(1), 'Notebook intermediário', 'informatica', 3, 30500, 'fundo-amazonia', '11.13', '{"marca": "Marca A", "modelo": "NX-15", "series": ["SN-001", "SN-002"], "garantia_ate": "2027-05-02"}')))) \g /dev/null
SELECT pat_entrada(jsonb_build_object('id', ent(2), 'origem', 'projeto', 'adquirido_em', '2026-08-10', 'local_id', c('dep'), 'linhas', jsonb_build_array(linha(ent(2), 'Cadeira giratória', 'mobiliario', 4, 7600, 'fundo-amazonia', '1.13')))) \g /dev/null
SELECT pat_entrada(jsonb_build_object('id', ent(3), 'origem', 'projeto', 'fornecedor', 'Aeroteste', 'adquirido_em', '2026-09-01', 'local_id', c('base'), 'nota', jsonb_build_object('numero', '77', 'data', '2026-09-01', 'caminho', arq(ent(3), 9, 'pdf'), 'nome', 'nota.pdf'),
  'linhas', jsonb_build_array(linha(ent(3), 'Drone com câmera térmica', (SELECT codigo FROM pat_categorias WHERE pede_serie ORDER BY ordem DESC LIMIT 1), 1, 5000.5, 'asl-fase-2', '0007', '{"series": ["DR-9"]}')))) \g /dev/null
SELECT pat_entrada(jsonb_build_object('id', ent(4), 'origem', 'doacao', 'origem_detalhe', 'Instituto Exemplo, termo 5/2026', 'adquirido_em', '2026-10-05', 'local_id', c('dep'), 'linhas', jsonb_build_array(
  linha(ent(4), 'GPS de mão', 'informatica', 1, 900, NULL, NULL), linha(ent(4), 'Item lançado duas vezes', 'informatica', 1, 900, NULL, NULL)))) \g /dev/null

SELECT termo('a', ARRAY[1], 3), aceitar('a', 3) \g /dev/null
SELECT termo('b', ARRAY[2], 3, jsonb_build_object('observacao', 'Vai com carregador e mochila', 'local_id', c('sala'))) \g /dev/null
SELECT termo('r', ARRAY[3], 4) \g /dev/null
SELECT eu(4), pat_termo_decidir(c('r'), false, 'Já tenho um notebook', NULL), eu(15) \g /dev/null
SELECT pat_bem_guardar(bem(4), c('dep')), pat_bem_guardar(bem(9), c('dep')) \g /dev/null
SELECT termo('d', ARRAY[5, 6], 3), aceitar('d', 3) \g /dev/null
SELECT eu(15, 'ok') \g /dev/null
INSERT INTO t SELECT 'td', pat_devolver(jsonb_build_object('bens', jsonb_build_array(jsonb_build_object('id', bem(5), 'condicao', 'bom')), 'local_id', c('dep'), 'observacao', 'Sem marcas'));
SELECT eu(3), pat_pedir(bem(6), 'devolver', 'Mudei de sala. Posso entregar na sexta.'), eu(15) \g /dev/null
SELECT termo('e', ARRAY[8], 6, '{"tipo": "emprestimo", "devolver_ate": "2026-12-20"}'), aceitar('e', 6) \g /dev/null
UPDATE pat_bens SET devolver_ate = '2026-12-10' WHERE id = bem(8);
SELECT pat_projeto_ligar(bem(8), 'fundo-amazonia', '1.14', '2026-10-01') \g /dev/null
SELECT eu(14), pat_bem_anular(bem(10), 'Lançado duas vezes por engano'), eu(15) \g /dev/null

INSERT INTO cred VALUES ('00000000-0000-0000-0000-000000000015', 'biomonitor', 'visualizar'), ('00000000-0000-0000-0000-000000000015', 'brigadas', 'editar');
SELECT eu(15), pat_bem_destinar(ARRAY[bem(9)], 'biomonitor'), pat_bem_destinar(ARRAY[bem(8)], 'brigadas') \g /dev/null
INSERT INTO biomonitor_equipamentos (descricao, categoria, grupo_id, status, bem_id) SELECT 'GPS de mão', 'gps', id, 'em_cautela', bem(9) FROM grupos_biomonitor;
INSERT INTO biomonitor_cautelas (monitor_id, assinado_em, data_prevista_devolucao) SELECT id, '2026-12-14 08:00-05', '2026-12-21' FROM monitores_biodiversidade; INSERT INTO biomonitor_cautela_itens (cautela_id, equipamento_id, entregue_em) SELECT c.id, e.id, c.assinado_em FROM biomonitor_cautelas c, biomonitor_equipamentos e;
INSERT INTO biomonitor_equipamentos (descricao, categoria, grupo_id, marca, data_aquisicao) SELECT x, 'mobiliario_campo', g.id, m, d FROM grupos_biomonitor g, (VALUES ('Barraca de quatro pessoas', 'Marca T', date '2026-03-02'), ('Lanterna de cabeça', NULL, NULL)) v(x, m, d);
INSERT INTO equipamentos_brigada (brigada_id, descricao, quantidade, valor_aquisicao) SELECT id, 'Soprador costal', 3, 2700 FROM brigadas;
SELECT pat_modulo_fora('biomonitor', (SELECT id FROM biomonitor_equipamentos WHERE descricao LIKE 'Lanterna%'), 'Material de consumo') \g /dev/null

-- etapa 4
SELECT pat_entrada(jsonb_build_object('id', ent(5), 'origem', 'sema', 'fornecedor', 'Loja Exemplo Ltda', 'adquirido_em', '2026-07-01', 'uso_desde', '2026-07-10', 'local_id', c('dep'), 'nota', jsonb_build_object('numero', '88', 'data', '2026-06-30', 'caminho', arq(ent(5), 9, 'pdf'), 'nome', 'nota.pdf'), 'linhas', jsonb_build_array(
  linha(ent(5), 'Câmera fotográfica', 'audio_video', 1, 3200, NULL, NULL, '{"series": ["CAM-1"]}'), linha(ent(5), 'Projetor', 'audio_video', 1, 2800, NULL, NULL, '{"series": ["PRJ-1"], "garantia_ate": "2027-06-30"}'), linha(ent(5), 'Impressora', 'informatica', 1, 1900, NULL, NULL, '{"series": ["IMP-1"]}'),
  linha(ent(5), 'Bebedouro', 'maquinas', 1, 700, NULL, NULL), linha(ent(5), 'Celular', 'comunicacao', 1, 1500, NULL, NULL, '{"series": ["CEL-1"]}'), linha(ent(5), 'Caixa de som', 'audio_video', 1, 900, NULL, NULL, '{"series": ["SOM-1"]}')))) \g /dev/null
SELECT termo('f', ARRAY[11, 15], 3), aceitar('f', 3), termo('g', ARRAY[13], 6), aceitar('g', 6) \g /dev/null
CREATE FUNCTION oc(n int, cod int, tipo text, dia date, txt text, mais jsonb DEFAULT '{}') RETURNS uuid LANGUAGE sql AS $$ SELECT pat_ocorrencia_registrar(jsonb_build_object('id', ('00000000-0000-4000-d000-' || lpad(n::text, 12, '0')), 'bem', bem(cod), 'tipo', tipo, 'ocorrido_em', dia, 'relato', txt) || mais) $$;
CREATE FUNCTION bid(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-e000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION doc(cod int, n int, rot text, ext text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_array(jsonb_build_object('caminho', arq(bem(cod), n, ext), 'nome', rot || '.' || ext, 'rotulo', rot)) $$;
SELECT eu(3), oc(1, 11, 'furto', '2026-12-13', 'Estava no carro, no estacionamento. Quebraram o vidro durante a noite.', '{"lugar": "Estacionamento da sede"}'), oc(2, 15, 'furto', '2026-11-20', 'Levaram a mochila com o celular dentro, na rodoviária.', jsonb_build_object('boletim', '4567/2026', 'arquivos', doc(15, 21, 'boletim', 'pdf'))) \g /dev/null
SELECT eu(15), oc(3, 12, 'defeito', '2026-12-12', 'Liga e apaga sozinho depois de alguns minutos.', jsonb_build_object('condicao', 'ruim', 'arquivos', doc(12, 22, 'foto', 'jpg'))), oc(4, 13, 'defeito', '2026-11-25', 'Puxa o papel torto e mancha a folha.', '{"condicao": "ruim"}'), oc(5, 16, 'acidente', '2026-11-28', 'Caiu na água durante a oficina.', '{"condicao": "ruim"}') \g /dev/null
SELECT pat_conserto_sair(jsonb_build_object('bem', bem(13), 'oficina', 'Assistência Exemplo', 'servico', 'Trocar o rolo e limpar', 'saiu_em', '2026-12-01', 'previsto_para', '2026-12-11')) \g /dev/null
SELECT pat_conserto_sair(jsonb_build_object('bem', bem(16), 'oficina', 'Eletrônica Exemplo', 'servico', 'Avaliar a placa', 'saiu_em', '2026-12-02', 'previsto_para', '2026-12-10')) \g /dev/null
SELECT pat_conserto_voltar(jsonb_build_object('bem', bem(16), 'voltou_em', '2026-12-09', 'resultado', 'sem_conserto', 'condicao', 'inservivel', 'custo', 60, 'texto', 'Placa queimada', 'arquivos', doc(16, 23, 'laudo', 'pdf'))) \g /dev/null
SELECT pat_baixa_pedir(jsonb_build_object('id', bid(1), 'bens', jsonb_build_array(bem(15)), 'motivo', 'furto', 'justificativa', 'Furtado em 20/11. A polícia não localizou, e o boletim está anexado à ocorrência.', 'processo', '0000.000000.00001/2026-00')), eu(14, 'ok') \g /dev/null
SELECT pat_baixa_decidir(bid(1), true, 'Conferido com o processo', pat_documento('baixa', bid(1))->>'hash') \g /dev/null
SELECT eu(15), pat_baixa_pedir(jsonb_build_object('id', bid(2), 'bens', jsonb_build_array(bem(14)), 'motivo', 'inservivel', 'justificativa', 'O tanque furou e a assistência não fabrica mais a peça.', 'arquivos', doc(14, 24, 'foto', 'jpg') || doc(14, 25, 'laudo', 'pdf'))) \g /dev/null
UPDATE pat_ocorrencias SET registrado_em = ocorrido_em + time '14:00', encerrada_em = CASE WHEN encerrada_em IS NULL THEN NULL ELSE timestamptz '2026-12-10 10:00-05' END; UPDATE pat_consertos SET criado_em = saiu_em + time '14:00';
UPDATE pat_baixas SET pedido_em = '2026-12-01 09:00-05'::timestamptz + numero * interval '7 days', decidido_em = CASE WHEN decidido_em IS NULL THEN NULL ELSE timestamptz '2026-12-10 10:00-05' END; UPDATE pat_baixas SET hash = _pat_baixa_hash(id) WHERE hash IS NOT NULL;

-- datas fixas, em ordem
UPDATE pat_bens SET criado_em = '2026-12-01 09:00-05', atualizado_em = '2026-12-15 09:00-05', pedido = CASE WHEN pedido IS NULL THEN NULL ELSE pedido || '{"em": "2026-12-15T09:00:00-05:00"}' END;
UPDATE pat_termos SET criado_em = '2026-12-02 09:00-05'::timestamptz + numero * interval '1 day', decidido_em = CASE WHEN decidido_em IS NULL THEN NULL ELSE '2026-12-02 11:30-05'::timestamptz + numero * interval '1 day' END;
UPDATE pat_devolucoes SET criado_em = '2026-12-12 15:00-05', hash = repeat('e4a1496f8b5f0a26', 4);   -- o id e o hash nascem do relógio: fixos, para o arquivo não mudar a cada geração
WITH e AS (SELECT id, row_number() OVER (ORDER BY criado_em, id) AS k FROM pat_eventos) UPDATE pat_eventos x SET criado_em = '2026-12-01 09:00-05'::timestamptz + e.k * interval '6 hours' FROM e WHERE e.id = x.id;

CREATE FUNCTION tudo(q int) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE d jsonb; BEGIN PERFORM eu(q); d := pat_dados();
  RETURN jsonb_build_object('dados', d, 'detalhes', (SELECT coalesce(jsonb_object_agg(x->>'id', pat_bem((x->>'id')::uuid)), '{}') FROM jsonb_array_elements(d->'bens') x), 'meus', pat_meus()); END $$;
CREATE FUNCTION rel(x text) RETURNS jsonb LANGUAGE sql AS $$ SELECT pat_relacao(x) || '{"em": "2026-12-16T15:00:00+00:00"}' $$;
CREATE TABLE saida AS SELECT jsonb_build_object('gestora', tudo(15), 'chefia', tudo(14), 'tecnico', tudo(3), 'fundo', tudo(16)) j;
SELECT eu(15) \g /dev/null
\pset format unaligned
\pset tuples_only on
SELECT replace(jsonb_pretty(j || jsonb_build_object('itens', pat_itens(), 'pessoas', pat_pessoas(), 'relacao', jsonb_build_object('tudo', rel(NULL), 'fundo-amazonia', rel('fundo-amazonia'), 'asl-fase-2', rel('asl-fase-2')),
  'documentos', (SELECT jsonb_object_agg(id, pat_documento('termo', id)) FROM pat_termos) || (SELECT jsonb_object_agg(id, pat_documento('devolucao', id)) FROM pat_devolucoes) || (SELECT jsonb_object_agg(id, pat_documento('baixa', id)) FROM pat_baixas))), c('td')::text, '00000000-0000-4000-c000-000000000001') FROM saida;
