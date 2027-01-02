-- Contratos, etapa 4: combustível (o mesmo contrato na Frota), bens do Patrimônio que nascem da entrega, contratos do projeto e relatório.
\set ON_ERROR_STOP 1
CREATE FUNCTION fr(x uuid) RETURNS frota_contratos_combustivel LANGUAGE sql AS $$ SELECT f FROM frota_contratos_combustivel f WHERE id = x $$;
CREATE FUNCTION abastece(x uuid, v numeric, dia date DEFAULT _tarefa_hoje(), st status_abastecimento_frota DEFAULT 'validado') RETURNS uuid LANGUAGE sql AS $$ INSERT INTO frota_abastecimentos (data_hora, litros, valor_total, status, contrato_id) VALUES (dia + time '12:00', v / 7, v, st, x) RETURNING id $$;
CREATE FUNCTION ult(x uuid) RETURNS text LANGUAGE sql AS $$ SELECT texto FROM ct_eventos WHERE contrato_id = x ORDER BY criado_em DESC, id DESC LIMIT 1 $$;
-- ── combustível: os que já existiam ──
SELECT eu(30);
SELECT ok((SELECT combustivel AND tipo = 'consumo' AND valor = 10000 AND fonte = 'FR-01 — Fundo de exemplo' FROM ct_contratos WHERE id = md5('velho')::uuid) AND d(md5('velho')::uuid)->'lista'->0 @> '{"usado": 1000, "saldo": 9000, "usado_antes": 300, "por_valor": true}', 'o contrato que já estava na Frota entra com o saldo que tinha');
SELECT ok((fr(md5('velho')::uuid)).saldo_atual = 9000 AND (d(md5('semvalor')::uuid)->>'itens')::int = 0 AND d(md5('semvalor')::uuid)->'faltas' ? 'valor' AND NOT d(md5('semvalor')::uuid)->'faltas' ? 'itens', 'sem valor não há saldo; a ficha cobra o valor, não os itens');
-- ── combustível: cadastrado em Contratos ──
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "50/2026", "empresa": "Posto Novo", "combustivel": true}') $q$, 'o início e o fim', 'a Frota precisa da vigência');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"combustivel": true}') $q$, c('agua')), 'Tire os itens antes', 'contrato com itens próprios não vira de combustível');
SELECT novo('posto', jsonb_build_object('numero', '50/2026', 'empresa', 'Posto Novo', 'tipo', 'mensal', 'combustivel', true, 'inicio', hoje(-60), 'fim', hoje(300), 'valor', 50000, 'quem_paga', '["sema"]'::jsonb));
SELECT ok(d(c('posto')) @> '{"tipo": "consumo", "combustivel": true, "itens": 1}' AND (fr(c('posto'))).fornecedor = 'Posto Novo' AND (fr(c('posto'))).saldo_atual = 50000 AND (fr(c('posto'))).fonte_recurso_id IS NULL AND (fr(c('posto'))).ativo, 'nasce na Frota com o mesmo id, sem fonte');
SELECT ok((d(c('posto'))->>'sem_usado')::int = 1 AND d(c('posto'))->'faltas' ? 'usado', 'contrato em andamento: o já usado continua sendo perguntado');
SELECT recusa(format($q$ SELECT ct_entregar(gen_random_uuid(), %L, jsonb_build_object('data', hoje(), 'itens', jsonb_build_object(%L, 10))) $q$, c('posto'), iid(c('posto'), 'Combustível')), 'abastecimentos validados', 'entrega não se digita');
SELECT recusa(format($q$ SELECT ct_item_salvar(NULL, %L, '{"descricao": "Óleo", "quantidade": 5}') $q$, c('posto')), 'o item é o valor do contrato', 'nem item novo');
SELECT recusa(format($q$ SELECT ct_item_salvar(%L, NULL, '{"quantidade": 60000, "motivo": "errei a conta"}') $q$, iid(c('posto'), 'Combustível')), 'o item é o valor do contrato', 'nem a quantidade à mão');
SELECT recusa(format($q$ SELECT ct_item_tirar(%L, 'não serve') $q$, iid(c('posto'), 'Combustível')), 'valor do contrato', 'nem se tira o item');
SELECT ct_usado_antes(c('posto'), jsonb_build_object(iid(c('posto'), 'Combustível'), 5000));
SELECT ok((fr(c('posto'))).usado_antes = 5000 AND (fr(c('posto'))).saldo_atual = 45000, 'o já usado, dito em Contratos, vale na Frota');
INSERT INTO t SELECT 'ab1', abastece(c('posto'), 700, hoje(-40)); INSERT INTO t SELECT 'ab2', abastece(c('posto'), 1300, hoje(-3)); SELECT abastece(c('posto'), 999, hoje(), 'pendente');
SELECT ok(d(c('posto'))->'lista'->0 @> '{"usado": 7000, "saldo": 43000}' AND (fr(c('posto'))).saldo_atual = 43000 AND l(c('posto'))->>'ultima' = hoje(-3)::text, 'só o validado desconta, igual nos dois lugares');
UPDATE frota_abastecimentos SET valor_ajustado = 1000 WHERE id = c('ab2'); SELECT ok((fr(c('posto'))).saldo_atual = 43300 AND d(c('posto'))->'lista'->0 @> '{"saldo": 43300}', 'valor ajustado vale no lugar do digitado');
UPDATE frota_abastecimentos SET status = 'rejeitado' WHERE id = c('ab1'); SELECT ok((fr(c('posto'))).saldo_atual = 44000, 'rejeitado devolve o saldo'); UPDATE frota_abastecimentos SET status = 'validado' WHERE id = c('ab1');
SELECT ok((d(c('posto'))->'frota'->>'vezes')::int = 2 AND (d(c('posto'))->'dinheiro'->>'recebido')::numeric = 6700 AND NOT d(c('posto'))->'frota' ? 'motorista', 'a ficha traz os abastecimentos por mês e o recebido');
SELECT ok(d(c('posto'))->'lista'->0->>'acaba_em' IS NOT NULL, 'e prevê quando o saldo acaba');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"combustivel": false}') $q$, c('posto')), 'já paga abastecimento', 'com uso, não deixa de ser de combustível');
SELECT recusa(format($q$ SELECT ct_anular(%L, 'cadastrei errado') $q$, c('posto')), 'tem entrega', 'nem sai da lista');
SELECT eu(7); SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"valor": 1000, "motivo": "errei a conta"}') $q$, c('posto')), 'menor do que o já usado, que é R$ 6.700,00', 'o valor não fica abaixo do usado');
SELECT eu(30); INSERT INTO t VALUES ('tpost', gen_random_uuid());
SELECT ct_termo(c('tpost'), c('posto'), jsonb_build_object('numero', '1º termo', 'data', hoje(-1), 'valor', 5000, 'fim', hoje(400))); SELECT ok(d(c('posto'))->'lista'->0 @> '{"quantidade": 55000}' AND (fr(c('posto'))).valor_global = 55000 AND (fr(c('posto'))).vigencia_fim = hoje(400) AND (fr(c('posto'))).saldo_atual = 48300, 'o termo muda valor e prazo nos dois lugares, e o item acompanha');
SELECT ct_termo_anular(c('tpost'), 'registrei errado'); SELECT ok((fr(c('posto'))).valor_global = 50000 AND d(c('posto'))->'lista'->0 @> '{"quantidade": 50000}' AND (fr(c('posto'))).vigencia_fim = hoje(300), 'desfeito, volta ao que era');
-- ── combustível: pela Frota ──
SELECT eu(17);
SELECT ok(l(c('posto'))->>'papel' = 'ler' AND (ct_dados()->'eu'->>'gere')::boolean = false AND (d(c('posto'))->'frota'->>'abre')::boolean AND l(c('agua'))->>'papel' = 'resumo', 'quem cuida da Frota lê os de combustível, e só eles');
INSERT INTO frota_contratos_combustivel (id, numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim, valor_global, usado_antes) VALUES (md5('pf')::uuid, '77/2026', 'Posto da Frota', md5('fonte')::uuid, hoje(-30), hoje(100), 20000, 2000);
SELECT ok(d(md5('pf')::uuid) @> '{"combustivel": true, "valor": 20000, "objeto": "Combustível para a frota", "fonte": "FR-01 — Fundo de exemplo"}' AND d(md5('pf')::uuid)->'lista'->0 @> '{"saldo": 18000, "usado_antes": 2000}' AND ult(md5('pf')::uuid) = 'cadastrou o contrato pela Frota', 'cadastrado na Frota, aparece em Contratos com item e saldo');
SELECT recusa($q$ INSERT INTO frota_contratos_combustivel (numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim) VALUES ('077/2026', 'posto da  frota', md5('fonte')::uuid, hoje(), hoje(9)) $q$, 'já está cadastrado', 'o mesmo contrato escrito de outro jeito');
SELECT recusa($q$ INSERT INTO frota_contratos_combustivel (numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim) VALUES ('10/2026', 'Águas do Exemplo', md5('fonte')::uuid, hoje(), hoje(9)) $q$, 'com itens próprios', 'nem o que já é outra coisa em Contratos');
UPDATE frota_contratos_combustivel SET valor_global = 21000, vigencia_fim = hoje(120) WHERE id = md5('pf')::uuid; SELECT ok((fr(md5('pf')::uuid)).saldo_atual = 19000 AND ult(md5('pf')::uuid) LIKE 'mudou pela Frota: o valor total, antes R$ 20.000,00; o fim para%', 'antes do primeiro uso, a Frota corrige, e fica no histórico');
SELECT abastece(md5('pf')::uuid, 100);
SELECT recusa($q$ UPDATE frota_contratos_combustivel SET valor_global = 30000 WHERE id = md5('pf')::uuid $q$, 'mudam pelo termo', 'em uso, valor só pelo termo');
SELECT recusa($q$ UPDATE frota_contratos_combustivel SET vigencia_fim = hoje(999) WHERE id = md5('pf')::uuid $q$, 'mudam pelo termo', 'e prazo também');
SELECT recusa($q$ UPDATE frota_contratos_combustivel SET ativo = false WHERE id = md5('pf')::uuid $q$, 'em Contratos', 'encerrar é em Contratos');
SELECT recusa($q$ UPDATE frota_contratos_combustivel SET usado_antes = 1 WHERE id = md5('pf')::uuid $q$, 'quem cuida dos contratos', 'o já usado, depois de dito, não se troca por aqui');
UPDATE frota_contratos_combustivel SET saldo_atual = 1, observacoes = 'Cartão do posto' WHERE id = md5('pf')::uuid; SELECT ok((fr(md5('pf')::uuid)).saldo_atual = 18900 AND (fr(md5('pf')::uuid)).observacoes = 'Cartão do posto', 'o saldo é conta: digitar não muda');
SELECT eu(30); SELECT ct_encerrar(md5('pf')::uuid, NULL, 'Acabou o prazo', 'boa', NULL); SELECT ok(NOT (fr(md5('pf')::uuid)).ativo, 'encerrado em Contratos, sai da lista da Frota'); SELECT ct_reabrir(md5('pf')::uuid, 'encerrei cedo demais'); SELECT ok((fr(md5('pf')::uuid)).ativo, 'reaberto, volta');
INSERT INTO frota_contratos_combustivel (id, numero, fornecedor, fonte_recurso_id, vigencia_inicio, vigencia_fim) VALUES (md5('erro')::uuid, '78/2026', 'Posto Errado', md5('fonte')::uuid, hoje(), hoje(100));
SELECT ct_anular(md5('erro')::uuid, 'cadastrei errado'); SELECT ok((fr(md5('erro')::uuid)).id IS NULL, 'tirado da lista sem uso, sai dos dois');
SELECT eu(0); UPDATE ct_contratos SET fim = hoje(25) WHERE id = c('posto'); SELECT ct_rotina(); SELECT ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = p(17) AND meta->>'subtipo' = 'ct_fim' AND meta->>'contrato_id' = c('posto')::text) = 1 AND NOT EXISTS (SELECT 1 FROM notificacoes n JOIN ct_contratos z ON z.id::text = n.meta->>'contrato_id' WHERE n.destinatario_id = p(17) AND NOT z.combustivel), 'quem cuida da Frota recebe o aviso de vencimento');
SELECT ok(pg_get_functiondef('_renova_itens(date)'::regprocedure) NOT LIKE '%contrato de combustível%' AND pg_get_functiondef('_renova_itens(date)'::regprocedure) LIKE '%''substituicao'', ''super''%', 'e o aviso antigo saiu: um aviso, não dois');
-- ── Patrimônio ──
SELECT eu(30); SELECT novo('pcs', jsonb_build_object('numero', '70/2026', 'empresa', 'Computadores Exemplo', 'objeto', 'Notebooks', 'tipo', 'unica', 'inicio', hoje(-30), 'fim', hoje(200), 'valor', 50000, 'entrega_ate', hoje(20), 'quem_paga', '["rem"]'::jsonb));
SELECT ct_itens_varios(c('pcs'), '[{"descricao": "Notebook", "quantidade": 10, "preco": 4500, "usado_antes": 0}, {"descricao": "Mochila", "quantidade": 10, "preco": 100, "usado_antes": 0}]'); SELECT ct_item_salvar(iid(c('pcs'), 'Mochila'), NULL, '{"vira_bem": false}');
SELECT ok((i(c('pcs'), 'Notebook')->>'vira_bem')::boolean AND NOT (i(c('pcs'), 'Mochila')->>'vira_bem')::boolean AND NOT (i(c('agua'), 'Galão de 20 L')->>'vira_bem')::boolean AND ult(c('pcs')) = 'mudou no item Mochila: se vira bem do Patrimônio', 'em entrega única o item já nasce como bem; dá para dizer que não é');
SELECT ct_empenho(c('pcs'), '{"empenho": "7201000877/2026", "paga": "rem"}'); SELECT ct_pessoa_incluir(c('pcs'), jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11)));
SELECT eu(11); INSERT INTO t VALUES ('en', gen_random_uuid());
SELECT ct_entregar(c('en'), c('pcs'), jsonb_build_object('data', hoje(-2), 'nota', '555', 'itens', jsonb_build_object(iid(c('pcs'), 'Notebook'), 3, iid(c('pcs'), 'Mochila'), 3)));
SELECT ok(avisos(15, 'patrimonio_contrato') = 1 AND (SELECT meta->>'contrato_id' FROM notificacoes WHERE meta->>'subtipo' = 'patrimonio_contrato' LIMIT 1) = c('pcs')::text, 'chegou equipamento: o gestor do patrimônio é avisado');
INSERT INTO storage.objects (bucket_id, name) VALUES ('contratos', c('pcs') || '/' || md5('nf')::uuid || '.pdf'); SELECT ct_arquivo_guardar(c('pcs'), c('pcs') || '/' || md5('nf')::uuid || '.pdf', 'nota 555.pdf', 'nota', c('en'));
SELECT ok(pat_dados() @> '{"entregas": [], "contratos": []}', 'quem não é gestor não recebe a lista');
SELECT eu(15);
SELECT ok(jsonb_array_length(pat_dados()->'entregas') = 1 AND pat_dados()->'entregas'->0 @> '{"numero": "70/2026", "empresa": "Computadores Exemplo", "nota": "555", "quem_paga": ["rem"], "empenhos": [{"empenho": "7201000877/2026", "paga": "rem"}], "arquivo": {"nome": "nota 555.pdf"}, "itens": [{"descricao": "Notebook", "falta": 3, "preco": 4500}]}'
  AND jsonb_array_length(pat_dados()->'entregas'->0->'itens') = 1, 'o gestor recebe a entrega com nota, fornecedor, empenho e quem paga; a mochila não');
SELECT ok(ct_arquivo_pode(c('pcs') || '/' || md5('nf')::uuid || '.pdf', 'ler') AND d(c('pcs'))->>'papel' = 'resumo', 'abre a nota da entrega, sem ver o resto do contrato');
INSERT INTO t VALUES ('pe1', gen_random_uuid()), ('pe2', gen_random_uuid());
CREATE FUNCTION entra(k_ text, n int, mais jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN pat_entrada(jsonb_build_object('id', c(k_), 'origem', 'projeto', 'adquirido_em', hoje(-2), 'local_id', (SELECT id FROM pat_locais WHERE ativo ORDER BY nome LIMIT 1), 'nota', jsonb_build_object('numero', '555'), 'entrega', c('en'),
  'linhas', jsonb_build_array(linha(c(k_), 'Notebook', 'informatica', n, 4500 * n, 'rem', NULL, jsonb_build_object('contrato_item', iid(c('pcs'), 'Notebook')))) ) || mais); END $$;
SELECT ok((SELECT count(*) FROM pat_locais) >= 0, 'há lugares'); INSERT INTO pat_locais (nome) SELECT 'Sala de exemplo' WHERE NOT EXISTS (SELECT 1 FROM pat_locais WHERE ativo);
SELECT recusa($q$ SELECT entra('pe1', 4) $q$, 'mais bens do que chegou', 'não cadastra mais do que chegou');
SELECT recusa($q$ SELECT entra('pe1', 1, jsonb_build_object('entrega', gen_random_uuid())) $q$, 'foi anulada em Contratos', 'nem de entrega que não existe');
SELECT ok(jsonb_array_length(entra('pe1', 2)->'bens') = 2, 'cadastra parte da entrega');
SELECT ok((SELECT fornecedor = 'Computadores Exemplo' AND contrato_id = c('pcs') AND entrega_id = c('en') FROM pat_entradas WHERE id = c('pe1')) AND (SELECT count(*) FROM pat_bens WHERE contrato_item_id = iid(c('pcs'), 'Notebook')) = 2, 'a ficha guarda o contrato, a entrega e o item, e o fornecedor vem do contrato');
SELECT ok((SELECT pat_bem(id)->'contrato'->>'numero' FROM pat_bens WHERE entrada_id = c('pe1') LIMIT 1) = '70/2026' AND pat_dados()->'entregas'->0->'itens'->0 @> '{"com_ficha": 2, "falta": 1}', 'o bem diz de que contrato veio, e ainda falta um');
SELECT entra('pe1', 2); SELECT ok((SELECT count(*) FROM pat_bens WHERE entrada_id = c('pe1')) = 2, 'repetir o envio não duplica');
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_entrega_anular(%L, 'nota errada') $q$, c('en')), 'Anule as fichas antes', 'entrega com ficha não se anula');
SELECT ok(d(c('pcs'))->'entregas'->0->'bens' @> '{"chegaram": 3, "com_ficha": 2, "falta": 1}' AND (d(c('pcs'))->'bens'->>'n')::int = 2 AND (d(c('pcs'))->'bens'->>'valor')::numeric = 9000 AND ult(c('pcs')) LIKE 'cadastrou no Patrimônio 2 bens da entrega de%', 'a ficha do contrato diz quantos bens já têm ficha');
SELECT recusa(format($q$ SELECT pat_entrega_fora(%L, 'veio a menos') $q$, c('en')), 'Só o gestor', 'só o gestor do patrimônio tira da lista');
SELECT eu(15); SELECT recusa(format($q$ SELECT pat_entrega_fora(%L, 'x') $q$, c('en')), 'por que não vira ficha', 'com motivo');
SELECT pat_entrega_fora(c('en'), 'Um veio quebrado e voltou'); SELECT ok(jsonb_array_length(pat_dados()->'entregas') = 0, 'tirado, sai da lista');
SELECT pat_entrega_fora(c('en')); SELECT ok(jsonb_array_length(pat_dados()->'entregas') = 1, 'sem motivo, volta para a lista'); SELECT entra('pe2', 1); SELECT ok(jsonb_array_length(pat_dados()->'entregas') = 0, 'tudo cadastrado, nada a fazer');
SELECT recusa(format($q$ SELECT pat_entrega_fora(%L, 'mudei de ideia') $q$, c('en')), 'já têm ficha', 'não há o que tirar');
INSERT INTO t VALUES ('pe3', gen_random_uuid()); SELECT entra('pe3', 1, jsonb_build_object('entrega', NULL, 'contrato', c('pcs'))); SELECT ok((SELECT contrato_id = c('pcs') AND entrega_id IS NULL FROM pat_entradas WHERE id = c('pe3')) AND (SELECT contrato_item_id IS NULL FROM pat_bens WHERE entrada_id = c('pe3')), 'sem entrega registrada, dá para dizer só o contrato');
-- ── contratos do projeto ──
SELECT eu(7); SELECT ok((SELECT x FROM jsonb_array_elements(prj_detalhe('rem')->'lista_contratos') x WHERE x->>'numero' = '70/2026') @> '{"valor": 50000, "recebido": 13800, "pago": 0, "parcial": false, "dividido": false}', 'a ficha do projeto traz o contrato, com recebido e pago');
UPDATE projetos_institucionais SET setor_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC') WHERE codigo = 'rem'; SELECT eu(3);
SELECT ok(d(c('pcs'))->>'papel' = 'resumo' AND (SELECT NOT x ?| ARRAY['valor', 'pago', 'recebido', 'parcial'] AND x->>'empresa' = 'Computadores Exemplo' FROM jsonb_array_elements(prj_detalhe('rem')->'lista_contratos') x WHERE x->>'numero' = '70/2026'), 'quem lê o projeto mas só vê o resumo do contrato não recebe valor');
SELECT eu(30); SELECT ct_salvar(c('pcs'), '{"quem_paga": ["rem", "sema"], "motivo": "a Secretaria completa"}') FROM (SELECT eu(7)) z; SELECT eu(30); SELECT ct_empenho(c('pcs'), '{"empenho": "7201000878/2026", "paga": "sema"}');
INSERT INTO ct_pagamentos (id, origem, contrato_id, nota, data, empenho, valor, valor_anulado) VALUES (gen_random_uuid(), 'mao', c('pcs'), '555', hoje(-1), '7201000877/2026', 9000, 0), (gen_random_uuid(), 'mao', c('pcs'), '556', hoje(-1), '7201000878/2026', 400, 0);
SELECT ok(_ct_pago_por(z, 'rem') = '{"pago": 9000, "parcial": false}' AND _ct_pago_por(z, 'sema') = '{"pago": 400, "parcial": false}', 'pago por dois: cada um com o que saiu do seu empenho') FROM ct_contratos z WHERE id = c('pcs');
INSERT INTO ct_pagamentos (id, origem, contrato_id, data, valor, valor_anulado) VALUES (gen_random_uuid(), 'mao', c('pcs'), hoje(-1), 50, 0); SELECT ok(_ct_pago_por(z, 'rem') = '{"pago": 9000, "parcial": true}', 'pagamento que não diz de quem é deixa a conta incompleta, e isso é dito') FROM ct_contratos z WHERE id = c('pcs');
-- ── relatório ──
SELECT ok(jsonb_array_length(ct_exportar('xlsx', '{"projeto": "rem"}')->'contratos') = (SELECT count(*) FROM ct_contratos WHERE ativo AND 'rem' = ANY (quem_paga)) AND NOT ct_exportar('pdf', '{"projeto": "rem"}')->'contratos'->0 ?| ARRAY['historico', 'arquivos', 'pode'], 'o relatório do projeto leva os contratos dele, sem histórico nem documento');
SELECT ok(ct_exportar('pdf', jsonb_build_object('contrato', c('pcs')))->'contratos'->0->>'numero' = '70/2026', 'a ficha de um só');
SELECT ok((SELECT count(*) FROM ct_exportacoes WHERE por = p(30)) = 3 AND (SELECT contrato_id FROM ct_exportacoes ORDER BY em DESC LIMIT 1) = c('pcs'), 'cada download fica registrado');
SELECT recusa($q$ SELECT ct_exportar('doc') $q$, 'o que baixar', 'formato que não existe'); SELECT recusa($q$ SELECT ct_exportar('pdf', '{"projeto": "nao-existe"}') $q$, 'projeto na lista', 'projeto que não existe');
SELECT ok(ct_dados()->>'baixados' IS NULL, 'quem cuida não vê quem baixou'); SELECT eu(7); SELECT ok(ct_dados()->'baixados'->0 @> '{"formato": "pdf", "contrato": "70/2026", "contratos": 1}', 'o Super Admin vê');
SELECT eu(10); SELECT ok(d(c('posto'))->>'papel' = 'resumo', 'fora do contrato, só o resumo'); SELECT recusa($q$ SELECT ct_exportar('pdf', jsonb_build_object('contrato', c('posto'))) $q$, 'vê por inteiro', 'quem só vê o resumo não baixa');
SELECT eu(11); SELECT ok((SELECT bool_and(x->>'papel' <> 'resumo') FROM jsonb_array_elements(ct_exportar('pdf')->'contratos') x), 'o fiscal baixa só os dele');
SELECT eu(0); SELECT recusa('SELECT ct_exportar(''pdf'')', 'não inclui', 'sem login não baixa');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
