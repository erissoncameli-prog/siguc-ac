-- Contratos, etapa 3: mês a mês, problema, empenho e pagamento, termo e limite, prorrogação, encerramento com avaliação e avisos.
\set ON_ERROR_STOP 1
CREATE FUNCTION mes(n int) RETURNS date LANGUAGE sql AS $$ SELECT (date_trunc('month', _tarefa_hoje()) - make_interval(months => n))::date $$;   -- mes(1) = o mês passado, já acabado
CREATE FUNCTION tira(x uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT ct_detalhe(x) $$;
SELECT eu(7); SELECT ct_cuidador(p(30), true);
SELECT eu(30); SELECT novo('nv', jsonb_build_object('numero', '91/2026', 'empresa', 'Envelopes Exemplo', 'tipo', 'consumo', 'inicio', hoje(-20), 'fim', hoje(345))); SELECT ct_item_salvar(NULL, c('nv'), '{"descricao": "Envelope", "quantidade": 1000, "usado_antes": 0}');
-- ── mês a mês ──
SELECT eu(30); SELECT novo('net', jsonb_build_object('numero', '60/2026', 'empresa', 'Internet Exemplo', 'objeto', 'Internet das unidades', 'tipo', 'mensal', 'inicio', mes(4), 'fim', mes(-8) - 1, 'valor', 12000, 'valor_mensal', 1000, 'quem_paga', '["sema"]'::jsonb));
SELECT ok((d(c('net'))->>'meses_falta')::int = 0, 'não cobra o que é de antes de entrar no Sigabio');
UPDATE ct_contratos SET criado_em = mes(3) + interval '12 hours' WHERE id = c('net');
SELECT ok((d(c('net'))->>'meses_falta')::int = 3 AND d(c('net'))->'meses_pendentes'->>0 = mes(3)::text, 'cobra do mês em que entrou até o último que acabou');
SELECT ct_pessoa_incluir(c('net'), jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11)));
SELECT eu(10); SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ok"}') $q$, c('net'), mes(3)), 'Só o gestor, o fiscal', 'quem não cuida não confere');
SELECT eu(11);
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ok"}') $q$, c('net'), mes(0)), 'ainda não acabou', 'mês em andamento não se confere');
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ok"}') $q$, c('net'), mes(5)), 'O contrato começou em', 'nem antes do início');
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{}') $q$, c('net'), mes(3)), 'como foi o serviço', 'tem de dizer como foi');
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ressalva"}') $q$, c('net'), mes(3)), 'o que faltou', 'ressalva pede explicação');
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ok"}') $q$, c('agua'), mes(1)), 'de todo mês', 'consumo não tem conferência do mês');
SELECT ct_mes(c('net'), mes(3)::text, '{"situacao": "ok", "nota": "101"}'), ct_mes(c('net'), mes(3)::text, '{"situacao": "ok", "nota": "101"}');
SELECT ok(jsonb_array_length(d(c('net'))->'meses') = 1 AND (d(c('net'))->'meses'->0->>'valor')::numeric = 1000 AND (d(c('net'))->>'meses_falta')::int = 2, 'repetir não duplica; sem valor, vale o do mês do contrato');
SELECT ct_mes(c('net'), to_char(mes(2), 'YYYY-MM'), '{"situacao": "ressalva", "valor": 800, "observacao": "Três dias sem sinal"}');
SELECT recusa(format($q$ SELECT ct_mes(%L, %L, '{"situacao": "ok"}') $q$, c('net'), mes(2)), 'já foi conferido', 'mês já conferido não se troca sem motivo');
SELECT eu(30); SELECT ct_mes(c('net'), mes(2)::text, '{"situacao": "ressalva", "valor": 900, "observacao": "Três dias sem sinal", "motivo": "glosa recalculada"}');
SELECT ok((SELECT count(*) FROM ct_meses WHERE contrato_id = c('net') AND mes = mes(2)) = 2 AND (SELECT sum((x->>'valor')::numeric) FROM jsonb_array_elements(d(c('net'))->'meses') x) = 1900, 'corrigir guarda a linha de antes e vale a nova');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"valor": 13000, "motivo": "errei a conta"}') $q$, c('net')), 'registre o termo', 'com mês conferido, quem cuida não corrige mais o valor à mão');
SELECT recusa(format($q$ SELECT ct_anular(%L, 'cadastrei errado') $q$, c('net')), 'mês conferido', 'nem tira da lista');
SELECT ok(d(c('net'))->'dinheiro'->>'a_pagar' IS NULL, 'com mês em branco e sem o pago de antes, não compara recebido com pago');
-- ── problema ──
SELECT eu(11); INSERT INTO t VALUES ('prob', gen_random_uuid()), ('prob2', gen_random_uuid());
SELECT recusa(format($q$ SELECT ct_ocorrencia(%L, %L, '{"tipo": "qualidade", "descricao": "ruim"}') $q$, c('prob'), c('net')), 'o que aconteceu', 'problema sem contar o que foi');
SELECT recusa(format($q$ SELECT ct_ocorrencia(%L, %L, '{"descricao": "Sem sinal na sede"}') $q$, c('prob'), c('net')), 'que tipo', 'nem sem o tipo');
SELECT ct_pessoa_incluir(c('net'), jsonb_build_object('papel', 'gestor', 'usuario_id', p(12))) FROM (SELECT eu(30)) z;
SELECT eu(11); SELECT ct_ocorrencia(c('prob'), c('net'), jsonb_build_object('tipo', 'qualidade', 'descricao', 'Sem sinal na sede desde cedo', 'data', hoje(-3), 'providencia', 'Empresa chamada por ofício', 'prazo', hoje(-1))), ct_ocorrencia(c('prob'), c('net'), '{"tipo": "outro", "descricao": "de novo"}');
SELECT ok(jsonb_array_length(d(c('net'))->'ocorrencias') = 1 AND (d(c('net'))->>'problemas')::int = 1 AND d(c('net'))->>'problema_prazo' = hoje(-1)::text AND avisos(12, 'ct_ocorrencia') = 1, 'registra uma vez, conta na lista e avisa o gestor');
SELECT ct_ocorrencia_andar(c('prob'), jsonb_build_object('providencia', 'Empresa vem amanhã', 'prazo', hoje(1)));
SELECT recusa(format($q$ SELECT ct_ocorrencia_andar(%L, '{"resolucao": "ok"}') $q$, c('prob')), 'como foi resolvido', 'resolver pede a explicação');
SELECT ct_ocorrencia_andar(c('prob'), '{"resolucao": "Trocaram o roteador"}'); SELECT ok((d(c('net'))->>'problemas')::int = 0 AND d(c('net'))->'ocorrencias'->0->>'resolucao' = 'Trocaram o roteador', 'resolvido sai da conta e fica na ficha');
SELECT recusa(format($q$ SELECT ct_ocorrencia_andar(%L, '{"providencia": "x"}') $q$, c('prob')), 'já foi resolvido', 'resolvido não muda');
SELECT ct_ocorrencia_andar(c('prob'), '{"reabrir": "voltou a cair"}'); SELECT ok((d(c('net'))->>'problemas')::int = 1, 'reabre com motivo');
SELECT ct_ocorrencia(c('prob2'), c('net'), '{"tipo": "outro", "descricao": "Registrado errado"}'); SELECT eu(12); SELECT recusa(format($q$ SELECT ct_ocorrencia_anular(%L, 'não é comigo') $q$, c('prob2')), 'Só quem registrou', 'outro não anula');
SELECT eu(11); SELECT ct_ocorrencia_anular(c('prob2'), 'Era de outro contrato'); SELECT ok((d(c('net'))->>'problemas')::int = 1 AND jsonb_array_length(d(c('net'))->'ocorrencias') = 2, 'anulado continua na ficha');
-- ── empenho e pagamento ──
SELECT recusa(format($q$ SELECT ct_empenho(%L, '{"empenho": "1234567890/2026"}') $q$, c('net')), 'Só quem cuida dos contratos', 'fiscal não mexe em pagamento');
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_empenho(%L, '{"empenho": "7201000123"}') $q$, c('net')), 'barra e o ano', 'empenho sem o ano');
SELECT ct_empenho(c('net'), '{"empenho": "7201000123 2026", "valor": 12000, "paga": "sema"}'), ct_empenho(c('net'), '{"empenho": "7201000123/2026"}');
SELECT ok(jsonb_array_length(d(c('net'))->'empenhado') = 1 AND d(c('net'))->'empenhos' = '["7201000123/2026"]', 'o número fica como no SICAF, com o ano; repetir não duplica');
SELECT recusa(format($q$ SELECT ct_empenho(%L, '{"empenho": "7201000123/2026"}') $q$, c('nv')), 'já está no contrato 60/2026', 'um empenho é de um contrato só');
INSERT INTO t VALUES ('pg', gen_random_uuid());
SELECT recusa(format($q$ SELECT ct_pagamento(%L, %L, '{"data": "2099-01-01", "valor": 1}') $q$, c('pg'), c('net')), 'até hoje', 'pagamento no futuro');
SELECT ct_pagamento(c('pg'), c('net'), jsonb_build_object('data', hoje(-5), 'valor', 1000, 'nota', '101')), ct_pagamento(c('pg'), c('net'), jsonb_build_object('data', hoje(-5), 'valor', 1000));
SELECT ok((d(c('net'))->'dinheiro'->>'pago')::numeric = 1000, 'à mão, uma vez só');
CREATE FUNCTION sicaf(fim date, v numeric, ligar jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$ SELECT ct_sicaf(jsonb_build_object('exercicio', 2026, 'fonte', '15000000', 'periodo_fim', fim, 'arquivo', 'rel.pdf', 'lidos', 40, 'ligar', ligar, 'pagamentos', jsonb_build_array(
  jsonb_build_object('nota', '0000000001/2026', 'data', hoje(-4), 'empenho', '7201000123/2026', 'valor', 1000, 'valor_anulado', 0), jsonb_build_object('nota', '0000000002/2026', 'data', hoje(-2), 'empenho', '7201000123/2026', 'valor', v, 'valor_anulado', 100),
  jsonb_build_object('nota', '0000000003/2026', 'data', hoje(-2), 'empenho', '7201000999/2026', 'valor', 50, 'valor_anulado', 0)))) $$;
SELECT ok(sicaf(hoje(-1), 900) @> '{"pagamentos": 2, "novos": 2, "mudaram": 0, "contratos": 1}' AND (SELECT count(*) FROM ct_pagamentos WHERE empenho = '7201000999/2026') = 0, 'guarda só o que é de empenho ligado a contrato');
SELECT ok((d(c('net'))->'dinheiro'->>'pago')::numeric = 2800 AND (SELECT (x->>'repetido')::boolean FROM jsonb_array_elements(d(c('net'))->'pagamentos') x WHERE x->>'origem' = 'mao'), 'soma o líquido e marca o pagamento à mão que parece repetido');
SELECT ok((SELECT valor FROM ct_importacoes m, LATERAL (SELECT lidos AS valor) z ORDER BY m.criado_em DESC LIMIT 1) = 40 AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ct_pagamentos' AND column_name ~ 'credor|historico'), 'o nome do credor não tem onde ser guardado');
SELECT ct_pagamento_anular(c('pg'), 'veio no SICAF'); SELECT ok((d(c('net'))->'dinheiro'->>'pago')::numeric = 1800, 'anulado sai da conta');
SELECT ok(sicaf(hoje(-1), 950) @> '{"novos": 0, "mudaram": 1}' AND (d(c('net'))->'dinheiro'->>'pago')::numeric = 1850, 'ler de novo corrige e não duplica');
SELECT recusa($q$ SELECT sicaf(hoje(-20), 900) $q$, 'mais novo', 'relatório velho não passa por cima');
SELECT ok(sicaf(hoje(), 950, jsonb_build_object('7201000999/2026', c('nv'))) @> '{"pagamentos": 3, "novos": 1, "contratos": 2}' AND (d(c('nv'))->'dinheiro'->>'pago')::numeric = 50, 'ligar o empenho na hora da leitura já traz o pagamento');
SELECT ok(d(c('net'))->>'sicaf_ate' = hoje()::text, 'a ficha diz até quando o SICAF foi lido');
INSERT INTO fa_empenhos (empenho) VALUES ('7201000777/2026') ON CONFLICT DO NOTHING;
INSERT INTO fa_pagamentos (nota, exercicio, data, credor, empenho, fonte, valor) VALUES ('0000000077/2026', 2026, hoje(-9), 'FORNECEDOR INVENTADO', '7201000777/2026', '17010000', 300) ON CONFLICT DO NOTHING;
SELECT ct_empenho(c('nv'), '{"empenho": "7201000777/2026"}'); SELECT ok((d(c('nv'))->'dinheiro'->>'pago')::numeric = 350 AND d(c('nv'))::text NOT LIKE '%INVENTADO%', 'o que o Fundo Amazônia já leu aparece pelo empenho, sem o credor');
SELECT ct_empenho_tirar((SELECT id FROM ct_empenhos WHERE empenho = '7201000999/2026'), 'é de outro contrato'); SELECT ok((d(c('nv'))->'dinheiro'->>'pago')::numeric = 300, 'sem o empenho, o pagamento sai do contrato');
SELECT ct_mes(c('net'), mes(4)::text, '{"situacao": "ok"}'), ct_mes(c('net'), mes(1)::text, '{"situacao": "ok"}');
SELECT ok(d(c('net'))->'dinheiro'->>'a_pagar' IS NULL, 'todos os meses conferidos, mas sem saber o pago de antes');
SELECT ct_salvar(c('net'), jsonb_build_object('pago_antes', 1000, 'pago_ate', hoje(-30))); SELECT ok((d(c('net'))->'dinheiro'->>'a_pagar')::numeric = 3900 - 2850, 'agora compara: recebido 3.900, pago 2.850');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"pago_antes": 500}') $q$, c('net')), 'Diga o motivo', 'pago antes, depois de informado, só com motivo');
SELECT ok((d(c('nv'))->'dinheiro'->>'recebido') IS NULL, 'item sem preço: o recebido em reais é desconhecido, não zero');
SELECT ct_salvar(c('net'), jsonb_build_object('pago_ate', hoje(-3), 'motivo', 'era até outro dia')); SELECT ok((d(c('net'))->'dinheiro'->>'pago')::numeric = 1850 AND (SELECT count(*) FROM jsonb_array_elements(d(c('net'))->'pagamentos') x WHERE (x->>'ja_contado')::boolean) = 1, 'pagamento de antes do dia informado aparece na lista e não soma de novo');
SELECT recusa(format($q$ SELECT ct_salvar(%L, jsonb_build_object('pago_ate', hoje(2), 'motivo', 'engano')) $q$, c('net')), 'não pode ser no futuro', 'pago até amanhã');
-- ── termo e limite ──
SELECT novo('papel2', jsonb_build_object('numero', '70/2026', 'empresa', 'Papel Dois', 'tipo', 'consumo', 'inicio', hoje(-100), 'fim', hoje(50), 'valor', 10000)); UPDATE ct_contratos SET criado_em = now() - interval '110 days' WHERE id = c('papel2');
SELECT ct_item_salvar(NULL, c('papel2'), '{"descricao": "Resma", "unidade": "resmas", "quantidade": 400, "preco": 25, "usado_antes": 100}');
SELECT ok(d(c('papel2'))->'limite' @> '{"pct": 25, "base": 10000, "pode": 2500, "suposto": false, "conferido": false, "anos": 10}' AND (SELECT value::numeric FROM jsonb_each_text(d(c('papel2'))->'cresce')) = 100, 'cabe 25%: R$ 2.500 ou 100 resmas; a regra ainda é referência');
CREATE FUNCTION termo(k_ text, x uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE v uuid := gen_random_uuid(); BEGIN PERFORM ct_termo(v, x, jsonb_build_object('numero', k_, 'data', hoje(-1)) || p); INSERT INTO t VALUES (k_, v) ON CONFLICT (k) DO UPDATE SET id = excluded.id; RETURN v; END $$;
SELECT recusa(format($q$ SELECT termo('T0', %L, '{}') $q$, c('papel2')), 'o que o termo muda', 'termo que não muda nada');
SELECT eu(11); SELECT recusa(format($q$ SELECT termo('T0', %L, '{"reajuste": 10}') $q$, c('net')), 'Só quem cuida', 'fiscal não registra termo'); SELECT eu(30);
SELECT recusa(format($q$ SELECT termo('T0', %L, jsonb_build_object('fim', hoje(10))) $q$, c('papel2')), 'vem depois de', 'prorrogar para trás');
SELECT termo('T1', c('papel2'), jsonb_build_object('itens', jsonb_build_object(iid(c('papel2'), 'Resma'), 60)));
SELECT ok((d(c('papel2'))->>'valor')::numeric = 11500 AND (i(c('papel2'), 'Resma')->>'quantidade')::numeric = 460 AND d(c('papel2'))->'limite' @> '{"base": 10000, "cresceu": 1500, "pode": 1000}' AND (SELECT value::numeric FROM jsonb_each_text(d(c('papel2'))->'cresce')) = 40, 'a quantidade e o valor mudam juntos, e a base continua a inicial');
SELECT recusa(format($q$ SELECT termo('T2', %L, jsonb_build_object('itens', jsonb_build_object(%L::text, 50))) $q$, c('papel2'), iid(c('papel2'), 'Resma')), 'passa de 25%', 'além do limite, sem justificativa, não entra');
SELECT ok((i(c('papel2'), 'Resma')->>'quantidade')::numeric = 460, 'e nada muda');
SELECT termo('T2', c('papel2'), jsonb_build_object('itens', jsonb_build_object(iid(c('papel2'), 'Resma'), 50), 'justificativa', 'Parecer jurídico nº 9/2026 autorizou o acréscimo.'));
SELECT ok(d(c('papel2'))->'termos'->0->'fora' = '["cresce"]' AND (d(c('papel2'))->'limite'->>'pode')::numeric = 0, 'com justificativa entra, marcado como fora da referência');
SELECT recusa(format($q$ SELECT ct_termo_anular(%L, 'errei este') $q$, c('T1')), 'Anule antes', 'só se desfaz o último');
SELECT ct_termo_anular(c('T2'), 'não foi publicado'); SELECT ok((d(c('papel2'))->>'valor')::numeric = 11500 AND (i(c('papel2'), 'Resma')->>'quantidade')::numeric = 460, 'desfazer volta ao que era');
-- redução não devolve espaço para acréscimo
SELECT termo('T3', c('papel2'), jsonb_build_object('sentido', 'diminui', 'itens', jsonb_build_object(iid(c('papel2'), 'Resma'), 40))); SELECT ok(d(c('papel2'))->'limite' @> '{"cresceu": 1500, "encolheu": 1000, "pode": 1000, "pode_menos": 1500}', 'acréscimo e redução ficam em contas separadas');
SELECT recusa(format($q$ SELECT termo('T4', %L, jsonb_build_object('sentido', 'diminui', 'itens', jsonb_build_object(%L::text, 350))) $q$, c('papel2'), iid(c('papel2'), 'Resma')), 'já foram usados', 'não diminui abaixo do já usado');
-- prazo novo com quantidade nova não conta no limite; reajuste sobe a base
SELECT termo('T5', c('papel2'), jsonb_build_object('fim', hoje(415), 'periodo_novo', true, 'itens', jsonb_build_object(iid(c('papel2'), 'Resma'), 400), 'reajuste', 500));
SELECT ok(d(c('papel2'))->>'fim' = hoje(415)::text AND (d(c('papel2'))->>'valor')::numeric = 21000 AND d(c('papel2'))->'limite' @> '{"base": 10500, "cresceu": 1500, "pode": 1125}' AND d(c('papel2'))->'termos'->0->'fora' = '[]', 'período novo não gasta o limite, e o reajuste aumenta a base');
SELECT recusa(format($q$ SELECT termo('T6', %L, jsonb_build_object('fim', (hoje(-100) + interval '11 years')::date)) $q$, c('papel2')), 'passa de 10 anos', 'prazo além do máximo pede justificativa');
SELECT ct_salvar(c('papel2'), '{"lei": "8666"}'); SELECT ok((d(c('papel2'))->'limite'->>'anos')::numeric = 5 AND (d(c('papel2'))->'limite'->>'fim_max')::date = (hoje(-100) + interval '5 years')::date - 1, 'na lei antiga, cinco anos');
SELECT ct_salvar(c('papel2'), '{"reforma": true, "valor_inicial": 20000}'); SELECT ok(d(c('papel2'))->'limite' @> '{"pct": 50, "base": 20500}', 'reforma vai a 50%, e o valor inicial informado vira a base');
SELECT novo('venc', jsonb_build_object('numero', '71/2025', 'empresa', 'Vencida', 'tipo', 'mensal', 'inicio', hoje(-400), 'fim', hoje(-10), 'valor', 1200, 'valor_mensal', 100));
SELECT recusa(format($q$ SELECT termo('T7', %L, jsonb_build_object('fim', hoje(300))) $q$, c('venc')), 'depois de o contrato vencer', 'contrato vencido não se prorroga sem justificativa');
SELECT termo('T7', c('venc'), jsonb_build_object('fim', hoje(355), 'data', hoje(-15), 'valor_prazo', 1260, 'valor_mensal', 105)); SELECT ok((d(c('venc'))->>'valor')::numeric = 2460 AND (d(c('venc'))->>'valor_mensal')::numeric = 105 AND (d(c('venc'))->'limite'->>'cresceu')::numeric = 0, 'termo assinado em tempo: prazo, valor do período e valor por mês');
SELECT ct_termo_anular(c('T7'), 'lançado no contrato errado'); SELECT ok(d(c('venc'))->>'fim' = hoje(-10)::text AND (d(c('venc'))->>'valor_mensal')::numeric = 100, 'desfeito, o prazo e o valor por mês voltam');
-- terceirização: o termo vale também no Quadro de pessoal
SELECT termo('T8', c('vigia'), jsonb_build_object('fim', hoje(700), 'data', hoje(-1), 'justificativa', 'Termo lançado depois, com parecer do processo.')) WHERE EXISTS (SELECT 1 FROM ct_contratos WHERE id = c('vigia') AND fim IS NOT NULL);
SELECT ok(NOT EXISTS (SELECT 1 FROM terc_contratos t JOIN ct_contratos z USING (id) WHERE t.fim IS DISTINCT FROM z.fim OR t.valor_global IS DISTINCT FROM z.valor), 'os contratos de terceirização continuam iguais nos dois lugares');
-- ── regras ──
SELECT recusa($q$ SELECT ct_regra_conferir('cresce', 25) $q$, 'Só a DAF', 'quem cuida não confere a lei'); SELECT eu(31); SELECT ct_regra_conferir(x, v) FROM (VALUES ('cresce', 25), ('encolhe', 25), ('anos', 10)) z(x, v);
SELECT ok((d(c('net'))->'limite'->>'conferido')::boolean AND (SELECT count(*) FROM jsonb_array_elements(ct_dados()->'regras') x WHERE x->>'conferido_em' IS NOT NULL) = 3, 'conferida pela DAF, deixa de ser só referência');
-- ── prorrogação ──
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_prorroga_passo(%L, 'edital', true) $q$, c('net')), 'não foi começada', 'passo antes de começar');
SELECT eu(12); SELECT ct_prorrogar(c('net'), 'prorrogar', NULL), ct_prorrogar(c('net'), 'prorrogar', NULL); SELECT ok(d(c('net'))->'prorroga' = '{"decisao": "prorrogar", "faltam": 6}', 'o gestor começa; são seis passos');
SELECT ct_prorroga_passo(c('net'), 'edital', true, 'Cláusula 5ª'), ct_prorroga_passo(c('net'), 'preco', true), ct_prorroga_passo(c('net'), 'preco', false); SELECT ok((d(c('net'))->'prorroga'->>'faltam')::int = 5 AND d(c('net'))->'prorrogacao'->'passos'->'edital'->>'nota' = 'Cláusula 5ª', 'marca com anotação e desmarca');
SELECT recusa(format($q$ SELECT ct_prorroga_passo(%L, 'inventado', true) $q$, c('net')), 'Passo não encontrado', 'passo que não existe');
SELECT recusa(format($q$ SELECT ct_prorrogar(%L, 'comprar', '') $q$, c('net')), 'por que a decisão mudou', 'mudar de ideia pede motivo');
SELECT ok(_ct_rumo(z) LIKE 'Para a prorrogação falta: aceite da empresa, preço vantajoso%', 'o aviso diz o que falta') FROM ct_contratos z WHERE id = c('net');
SELECT eu(30); SELECT termo('T9', c('net'), jsonb_build_object('fim', mes(-20) - 1, 'valor_prazo', 12000)); SELECT ok(d(c('net'))->'prorroga' = 'null' AND (SELECT count(*) FROM ct_prorrogacoes WHERE contrato_id = c('net')) = 1 AND avisos(12, 'ct_termo') = 1, 'com o termo, a prorrogação fecha, e o gestor é avisado');
-- ── quem só vê o resumo ──
SELECT eu(10); SELECT ok(d(c('net'))->>'papel' = 'resumo' AND NOT d(c('net')) ?| ARRAY['meses', 'ocorrencias', 'pagamentos', 'termos', 'dinheiro', 'limite', 'prorroga', 'problemas', 'meses_falta', 'empenhos', 'prorrogacao', 'avaliacao'], 'a equipe não recebe mês, problema, pagamento nem termo');
-- ── documentos ──
SELECT eu(11); INSERT INTO storage.objects (bucket_id, name) VALUES ('contratos', c('net') || '/' || md5('a')::uuid || '.jpg');
SELECT ct_arquivo_guardar(c('net'), c('net') || '/' || md5('a')::uuid || '.jpg', 'sinal.jpg', 'foto', c('prob')); SELECT ok(d(c('net'))->'arquivos'->0->>'entrega' = c('prob')::text, 'a foto fica no problema');
SELECT recusa(format($q$ SELECT ct_arquivo_guardar(%L, %L, 'x', 'foto', %L) $q$, c('net'), c('net') || '/' || md5('a')::uuid || '.jpg', gen_random_uuid()), 'não encontrada', 'não liga a registro de outro contrato');
-- ── avisos ──
UPDATE ct_ocorrencias SET prazo = hoje(-1) WHERE id = c('prob'); UPDATE ct_meses SET anulado_em = now() WHERE contrato_id = c('net') AND mes = mes(1);
SELECT eu(0); SELECT ct_rotina(); SELECT ok(avisos(11, 'ct_mes') = 1 AND avisos(11, 'ct_ocorrencia') = 1 AND avisos(12, 'ct_mes') = 1, 'mês por conferir e prazo vencido avisam gestor e fiscal'); SELECT ct_rotina(); SELECT ok(avisos(11, 'ct_mes') = 1, 'rodar de novo no mesmo dia não repete');
-- ── encerrar com avaliação ──
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_encerrar(%L, NULL, 'Acabou o prazo', 'ruim', '') $q$, c('venc')), 'o que não foi bem', 'avaliação ruim pede explicação');
SELECT ct_encerrar(c('venc'), hoje(-10)::text, 'Acabou o prazo', 'regular', 'Demorava a responder.'); SELECT ok(d(c('venc')) @> '{"avaliacao": "regular", "avaliacao_texto": "Demorava a responder."}' AND (d(c('venc'))->>'meses_falta')::int = 0, 'encerrado guarda a avaliação e para de cobrar o mês');
SELECT recusa(format($q$ SELECT termo('T10', %L, '{"reajuste": 5}') $q$, c('venc')), 'está encerrado', 'encerrado não recebe termo'); SELECT ct_reabrir(c('venc'), 'encerrado por engano'); SELECT ok(d(c('venc'))->>'avaliacao' IS NULL, 'reaberto, a avaliação sai');
-- ── planilha ──
SELECT ok(ct_importar('[{"numero": "80/2026", "empresa": "Da Planilha", "tipo": "mensal", "lei": "8666", "pago_antes": 500, "valor_inicial": 900, "empenhos": ["7201000555/2026", "7201000556/2026"]}]') @> '{"novos": 1}', 'a planilha entra com as colunas novas');
SELECT ok((SELECT lei = '8666' AND pago_antes = 500 AND pago_ate = hoje() AND valor_inicial = 900 FROM ct_contratos WHERE numero = '80/2026') AND (SELECT count(*) FROM ct_empenhos k JOIN ct_contratos z ON z.id = k.contrato_id WHERE z.numero = '80/2026') = 2, 'a planilha traz lei, pago antes, valor inicial e empenhos');
SELECT recusa($q$ SELECT ct_importar('[{"numero": "81/2026", "empresa": "Outra", "empenhos": ["7201000555/2026"]}]') $q$, 'já está no contrato 80/2026', 'empenho repetido na planilha diz onde está');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
