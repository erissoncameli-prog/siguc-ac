-- Contratos: portas fechadas, quem vê o quê, cadastro, itens, entregas, contas do saldo, gestor e fiscal, arquivos, planilha, terceirização nos dois lugares e avisos.
\set ON_ERROR_STOP 1
CREATE FUNCTION d(x uuid) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN ct_detalhe(x); END $$;
CREATE FUNCTION l(x uuid) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT z FROM jsonb_array_elements(ct_dados()->'contratos') z WHERE z->>'id' = x::text); END $$;
CREATE FUNCTION hoje(n int DEFAULT 0) RETURNS date LANGUAGE sql AS $$ SELECT _tarefa_hoje() + n $$;
CREATE FUNCTION i(x uuid, nome text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT z FROM jsonb_array_elements(ct_detalhe(x)->'lista') z WHERE z->>'descricao' = nome); END $$;
CREATE FUNCTION iid(x uuid, nome text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ct_itens WHERE contrato_id = x AND descricao = nome AND ativo $$;
CREATE FUNCTION novo(k_ text, p jsonb) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE v uuid := ct_salvar(NULL, p); BEGIN INSERT INTO t VALUES (k_, v) ON CONFLICT (k) DO UPDATE SET id = excluded.id; RETURN v; END $$;
CREATE FUNCTION chega(x uuid, nome text, n numeric, dia date DEFAULT _tarefa_hoje(), e uuid DEFAULT gen_random_uuid(), nota text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql AS $$ BEGIN RETURN ct_entregar(e, x, jsonb_build_object('data', dia, 'nota', nota, 'itens', jsonb_build_object(iid(x, nome), n))); END $$;
-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^ct_' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok((SELECT count(*) FROM pg_class WHERE relname ~ '^ct_' AND relkind = 'r') = 21, 'vinte e uma tabelas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE (proname ~ '^_?ct_' OR proname LIKE '\_terc\_%') AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE (proname LIKE '\_ct\_%' OR proname IN ('ct_rotina', '_terc_antes', '_terc_para_contratos', '_pes_renova', '_frota_gasto', '_frota_contrato_antes', '_frota_para_contratos', '_pat_entregas')) AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas e a rotina fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?ct_' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT count(*) FROM modulos WHERE chave = 'contratos') = 1 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-036') = 1 AND (SELECT count(*) FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'contratos') = 1, 'rodar duas vezes não duplica');
END $$;
SELECT eu(0); SELECT recusa('SELECT ct_dados()', 'não inclui', 'sem login não abre');
SELECT eu(9); SELECT recusa('SELECT ct_dados()', 'não inclui', 'conta desativada não abre');
SELECT eu(13); SELECT recusa('SELECT ct_dados()', 'não inclui', 'brigadista não abre');
SELECT eu(28); SELECT recusa('SELECT ct_dados()', 'não inclui', 'pesquisador de fora não abre');
-- ── quem cuida: até duas pessoas, escolhidas pelo Super Admin ──
SELECT eu(30); SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026", "empresa": "Empresa A"}') $q$, 'Só quem cuida', 'antes de ser escolhida, não cadastra');
SELECT recusa($q$ SELECT ct_cuidador(p(30), true) $q$, 'Só quem cuida', 'ninguém se escolhe');
SELECT eu(7); SELECT ct_cuidador(p(30), true), ct_cuidador(p(30), true), ct_cuidador(p(10), true);
SELECT ok(jsonb_array_length(ct_dados()->'cuidadores') = 2 AND avisos(30, 'ct_cuida') = 1, 'duas pessoas; repetir não duplica nem avisa de novo');
SELECT recusa($q$ SELECT ct_cuidador(p(11), true) $q$, 'Já são duas', 'a terceira é recusada');
SELECT recusa($q$ SELECT ct_cuidador(p(28), true) $q$, 'conta ativa', 'nem conta que não abre o módulo');
SELECT ct_cuidador(p(10), false);
SELECT eu(30); SELECT ok((ct_dados()->'eu'->>'gere')::boolean AND NOT (ct_dados()->'eu'->>'chefe')::boolean AND ct_dados()->>'cuidadores' IS NULL, 'escolhida, cuida; não corrige dinheiro com entrega nem escolhe os outros');
SELECT recusa($q$ SELECT ct_cuidador(p(11), true) $q$, 'Só o Super Admin', 'quem cuida não escolhe');
-- ── cadastro ──
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"empresa": "Empresa A"}') $q$, 'número do contrato', 'sem número não entra');
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026"}') $q$, 'nome da empresa', 'nem sem empresa');
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026", "empresa": "Empresa A", "cnpj": "123"}') $q$, '14 números', 'CNPJ incompleto');
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026", "empresa": "Empresa A", "quem_paga": ["nao-existe"]}') $q$, 'quem paga', 'projeto que não existe não paga');
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026", "empresa": "Empresa A", "inicio": "2026-05-01", "fim": "2026-04-01"}') $q$, 'depois do início', 'fim antes do início');
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "1/2026", "empresa": "Empresa A", "valor": "abc"}') $q$, 'Confira o número', 'valor que não é número');
SELECT novo('agua', jsonb_build_object('numero', '010/2026', 'empresa', 'Águas do Exemplo', 'cnpj', '11.222.333/0001-44', 'objeto', 'Água mineral em galões', 'tipo', 'consumo', 'inicio', hoje(-184), 'fim', hoje(180), 'valor', 12000, 'quem_paga', '["sema"]'::jsonb));
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "Nº 10/2026", "empresa": "aguas  do exemplo"}') $q$, 'já está cadastrado', 'o mesmo contrato escrito de outro jeito é o mesmo');
SELECT ok(d(c('agua'))->>'cnpj' = '11222333000144' AND d(c('agua'))->'faltas' = '["fiscal", "gestor", "itens"]', 'guarda só os números do CNPJ e diz o que falta');
-- ── itens e o que já tinha sido usado ──
SELECT recusa(format($q$ SELECT ct_item_salvar(NULL, %L, '{"descricao": "Galão"}') $q$, c('agua')), 'quantidade contratada', 'item sem quantidade');
SELECT ct_item_salvar(NULL, c('agua'), '{"descricao": "Galão de 20 litros", "unidade": "galões", "quantidade": 1200, "preco": 10}');
SELECT ok(i(c('agua'), 'Galão de 20 litros')->>'usado_antes' IS NULL AND (d(c('agua'))->>'sem_usado')::int = 1 AND d(c('agua'))->'faltas' ? 'usado', 'contrato em andamento: o já usado fica por informar, e a tela cobra');
SELECT ok(i(c('agua'), 'Galão de 20 litros')->>'acaba_em' IS NULL, 'sem saber o passado, não há previsão');
SELECT novo('novo', jsonb_build_object('numero', '90/2026', 'empresa', 'Papel do Exemplo', 'tipo', 'consumo', 'inicio', hoje(), 'fim', hoje(365)));
SELECT ct_itens_varios(c('novo'), '[{"descricao": "Resma A4", "unidade": "resmas", "quantidade": 500, "preco": 25.5}, {"descricao": "Envelope", "quantidade": 1000}, {"descricao": "resma a4", "quantidade": 3}]');
SELECT ok((SELECT count(*) FROM ct_itens WHERE contrato_id = c('novo')) = 2 AND (i(c('novo'), 'Resma A4')->>'usado_antes')::numeric = 0 AND i(c('novo'), 'Envelope')->>'unidade' = 'unidades', 'vários de uma vez, sem repetir; contrato que começa hoje começa do zero');
SELECT recusa(format($q$ SELECT ct_usado_antes(%L, jsonb_build_object(%L, 1300)) $q$, c('agua'), iid(c('agua'), 'Galão de 20 litros')), 'passa do contratado', 'já usado maior que o contratado');
SELECT ct_usado_antes(c('agua'), jsonb_build_object(iid(c('agua'), 'Galão de 20 litros'), 920));
SELECT ok((i(c('agua'), 'Galão de 20 litros')->>'saldo')::numeric = 280 AND (i(c('agua'), 'Galão de 20 litros')->>'acaba_em')::date = hoje(56), 'saldo 280; 920 em 184 dias são 5 por dia: acaba em 56 dias');
SELECT ok((d(c('agua'))->>'pct')::numeric = 76.7 AND d(c('agua'))->'acaba'->>'item' = 'Galão de 20 litros' AND d(c('agua'))->'um' @> '{"saldo": 280, "unidade": "galões"}', 'a lista leva o resumo das contas');
SELECT recusa(format($q$ SELECT ct_usado_antes(%L, jsonb_build_object(%L, 1)) $q$, c('agua'), iid(c('agua'), 'Galão de 20 litros')), 'informado por outra pessoa', 'depois de informado, não se troca por aí');
SELECT recusa(format($q$ SELECT ct_item_salvar(%L, NULL, '{"usado_antes": 900}') $q$, iid(c('agua'), 'Galão de 20 litros')), 'Diga o motivo', 'quem cuida corrige, com motivo');
SELECT ct_item_salvar(iid(c('agua'), 'Galão de 20 litros'), NULL, '{"usado_antes": 920, "descricao": "Galão de 20 L"}');
SELECT ok((SELECT texto FROM ct_eventos WHERE contrato_id = c('agua') ORDER BY criado_em DESC LIMIT 1) = 'mudou no item Galão de 20 L: o nome, antes Galão de 20 litros', 'o histórico diz o que mudou');
SELECT recusa(format($q$ SELECT ct_item_salvar(%L, NULL, '{"quantidade": 100, "motivo": "errei a conta"}') $q$, iid(c('agua'), 'Galão de 20 L')), 'não pode ser menor', 'contratado menor do que o já usado');
SELECT recusa(format($q$ SELECT ct_item_salvar(%L, NULL, '{"descricao": "X1"}', 1) $q$, iid(c('agua'), 'Galão de 20 L')), 'Alguém mudou este item', 'duas pessoas no mesmo item');
-- controlado em reais
SELECT novo('passagem', jsonb_build_object('numero', '33/2026', 'empresa', 'Viagens Exemplo', 'tipo', 'consumo', 'inicio', hoje(-10), 'fim', hoje(300), 'valor', 200000, 'quem_paga', '["rem"]'::jsonb));
SELECT ct_item_salvar(NULL, c('passagem'), '{"descricao": "Passagens aéreas", "por_valor": true, "quantidade": 200000, "usado_antes": 50000}');
SELECT ok(i(c('passagem'), 'Passagens aéreas') @> '{"unidade": "R$", "preco": 1, "saldo": 150000}' AND i(c('passagem'), 'Passagens aéreas')->>'acaba_em' IS NULL, 'item em reais; com 10 dias de contrato ainda não há ritmo');
-- ── gestor e fiscal ──
SELECT recusa(format($q$ SELECT ct_pessoa_incluir(%L, '{"papel": "fiscal"}') $q$, c('agua')), 'Escolha a pessoa', 'fiscal sem nome');
SELECT recusa(format($q$ SELECT ct_pessoa_incluir(%L, jsonb_build_object('papel', 'fiscal', 'usuario_id', p(28))) $q$, c('agua')), 'não abre os contratos', 'conta de fora não é fiscal');
SELECT ct_pessoa_incluir(c('agua'), jsonb_build_object('papel', 'fiscal', 'usuario_id', p(11), 'portaria', 'Portaria nº 5/2026', 'desde', hoje(-60))), ct_pessoa_incluir(c('agua'), '{"papel": "gestor", "nome": "Gilda Sem Conta"}');
SELECT recusa(format($q$ SELECT ct_pessoa_incluir(%L, '{"papel": "gestor", "nome": "gilda  sem conta"}') $q$, c('agua')), 'já está nesse papel', 'a mesma pessoa duas vezes');
SELECT ok(d(c('agua'))->'faltas' = '[]' AND l(c('agua'))->'fiscais'->>0 = (SELECT nome_completo FROM usuarios WHERE id = p(11)) AND l(c('agua'))->'gestores' = '["Gilda Sem Conta"]', 'com fiscal e gestor, nada falta');
SELECT ok(avisos(11, 'ct_pessoa') = 1 AND (SELECT (x->>'conta')::boolean FROM jsonb_array_elements(d(c('agua'))->'pessoas') x WHERE x->>'papel' = 'gestor') = false, 'o fiscal é avisado; a ficha diz quem não tem conta');
-- ── quem vê o quê ──
SELECT eu(3);
SELECT ok(l(c('agua'))->>'papel' = 'resumo' AND (l(c('agua'))->'um'->>'saldo')::numeric = 280 AND l(c('agua')) ?& ARRAY['fim', 'entrega_ate'] AND NOT l(c('agua')) ? 'faltas' AND NOT l(c('agua')) ? 'quem_paga', 'técnico de outro setor: lista, vigência e saldo');
SELECT ok(NOT d(c('agua')) ?| ARRAY['valor', 'entregas', 'arquivos', 'historico', 'cnpj', 'pessoas'] AND NOT i(c('agua'), 'Galão de 20 L') ? 'preco' AND (i(c('agua'), 'Galão de 20 L')->>'saldo')::numeric = 280, 'na ficha, o saldo sim; valor, preço, entregas, documentos e histórico não');
SELECT ok(NOT i(c('passagem'), 'Passagens aéreas') ?| ARRAY['saldo', 'quantidade', 'usado', 'preco'] AND (i(c('passagem'), 'Passagens aéreas')->>'pct')::numeric = 25 AND l(c('passagem'))->'um' = '{"por_valor": true}', 'item em reais vai só em porcentagem');
SELECT recusa('SELECT ct_contas()', 'Só quem cuida', 'nem a lista de pessoas');
SELECT recusa(format($q$ SELECT chega(%L, 'Galão de 20 L', 1) $q$, c('agua')), 'Só o gestor, o fiscal', 'nem registra entrega');
SELECT ok(NOT ct_arquivo_pode(c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'ler') AND NOT ct_arquivo_pode(c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'enviar'), 'nem abre arquivo');
SELECT eu(31); SELECT ok(l(c('agua'))->>'papel' = 'ler' AND d(c('agua')) ? 'valor' AND NOT (d(c('agua'))->'pode'->>'gerir')::boolean, 'o diretor da DAF lê tudo');
SELECT eu(27); SELECT ok(l(c('agua'))->>'papel' = 'ler', 'o secretário também');
SELECT eu(1); SELECT ok(l(c('agua'))->>'papel' = 'resumo', 'a diretora de outra área, o resumo');
SELECT eu(7); SELECT prj_salvar('rem', jsonb_build_object('responsavel_id', p(6)));
SELECT eu(6); SELECT ok(l(c('passagem'))->>'papel' = 'ler' AND l(c('agua'))->>'papel' = 'resumo' AND (prj_detalhe('rem')->>'contratos')::int = 1, 'quem responde pelo projeto lê os contratos que ele paga, e a ficha do projeto diz quantos são');
SELECT eu(30); SELECT ct_salvar(c('agua'), jsonb_build_object('setor_id', (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC')));
SELECT eu(3); SELECT ok(l(c('agua'))->>'papel' = 'ler', 'o setor do contrato lê');
-- ── entregas: o fiscal registra e o saldo cai ──
SELECT eu(11);
SELECT ok(l(c('agua'))->>'papel' = 'cuida' AND (l(c('agua'))->>'meu')::boolean AND (d(c('agua'))->'pode'->>'registrar')::boolean AND NOT (d(c('agua'))->'pode'->>'gerir')::boolean, 'o fiscal registra, não muda o cadastro');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"objeto": "x"}') $q$, c('agua')), 'Só quem cuida', 'fiscal não muda o contrato');
SELECT recusa(format($q$ SELECT chega(%L, 'Galão de 20 L', 281) $q$, c('agua')), 'resta só 280 galões', 'mais do que resta');
SELECT recusa(format($q$ SELECT chega(%L, 'Galão de 20 L', 1, hoje(1)) $q$, c('agua')), 'futuro', 'entrega de amanhã');
SELECT recusa(format($q$ SELECT chega(%L, 'Galão de 20 L', 1, hoje(-400)) $q$, c('agua')), 'começou em', 'entrega antes do contrato');
SELECT recusa(format($q$ SELECT ct_entregar(gen_random_uuid(), %L, jsonb_build_object('data', hoje(), 'itens', '{}'::jsonb)) $q$, c('agua')), 'quanto chegou', 'entrega sem nada');
SELECT ok(NOT EXISTS (SELECT 1 FROM ct_entregas WHERE contrato_id = c('agua')), 'recusada, não fica entrega pela metade');
SELECT chega(c('agua'), 'Galão de 20 L', 40, hoje(-1), p(77), '4512'), chega(c('agua'), 'Galão de 20 L', 40, hoje(-1), p(77), '4512');
SELECT ok((i(c('agua'), 'Galão de 20 L')->>'saldo')::numeric = 240 AND jsonb_array_length(d(c('agua'))->'entregas') = 1 AND (d(c('agua'))->>'ultima')::date = hoje(-1), 'saldo cai para 240; o envio repetido não conta de novo');
SELECT ok((SELECT texto FROM ct_eventos WHERE contrato_id = c('agua') ORDER BY criado_em DESC LIMIT 1) = 'registrou a entrega de ' || to_char(hoje(-1), 'DD/MM/YYYY') || ', nota 4512: 40 galões de Galão de 20 L', 'o histórico diz o que chegou');
SELECT chega(c('agua'), 'Galão de 20 L', 2.5, hoje(), p(78));
SELECT recusa($q$ SELECT ct_entrega_anular(p(78), 'x') $q$, 'por que', 'anular sem motivo');
SELECT ct_entrega_anular(p(78), 'Contei duas vezes');
SELECT recusa($q$ SELECT ct_entrega_anular(p(78), 'Contei duas vezes') $q$, 'já foi anulada', 'anular de novo');
SELECT ok((i(c('agua'), 'Galão de 20 L')->>'saldo')::numeric = 240 AND jsonb_array_length(d(c('agua'))->'entregas') = 2, 'anulada volta ao saldo e continua na lista');
SELECT eu(3); SELECT recusa($q$ SELECT ct_entrega_anular(p(77), 'porque quero') $q$, 'Só o gestor, o fiscal', 'quem só lê não anula');
-- ── dinheiro e vigência: com motivo; com entrega, só a chefia ──
SELECT eu(30);
SELECT recusa(format($q$ SELECT ct_salvar(%L, jsonb_build_object('fim', hoje(400))) $q$, c('agua')), 'Diga o motivo: a vigência', 'mudar o fim sem dizer por quê');
SELECT ct_salvar(c('agua'), jsonb_build_object('fim', hoje(181), 'motivo', '1º termo aditivo'));
SELECT ok((SELECT motivo FROM ct_eventos WHERE contrato_id = c('agua') ORDER BY criado_em DESC LIMIT 1) = '1º termo aditivo' AND d(c('agua'))->>'fim' = hoje(181)::text, 'com o motivo, muda e fica no histórico');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"valor": 13000, "motivo": "valor errado"}') $q$, c('agua')), 'só a DAF', 'valor, com entrega registrada, quem cuida não corrige');
SELECT recusa(format($q$ SELECT ct_item_salvar(%L, NULL, '{"quantidade": 1300, "motivo": "acréscimo"}') $q$, iid(c('agua'), 'Galão de 20 L')), 'só a DAF', 'nem a quantidade do item');
SELECT recusa(format($q$ SELECT ct_item_salvar(NULL, %L, '{"descricao": "Copo", "quantidade": 3}') $q$, c('agua')), 'só a DAF', 'nem inclui item');
SELECT ok(NOT (d(c('agua'))->'pode'->>'corrigir')::boolean AND (d(c('passagem'))->'pode'->>'corrigir')::boolean, 'a ficha já diz o que pode');
SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"valor": 210000}') $q$, c('passagem')), 'Diga o motivo', 'sem entrega, corrige com motivo');
SELECT ct_salvar(c('passagem'), '{"valor": 210000, "motivo": "digitei errado"}'), ct_salvar(c('novo'), '{"valor": 5000}');
SELECT ok((d(c('novo'))->>'valor')::numeric = 5000, 'o que estava vazio entra sem motivo');
SELECT eu(7); SELECT ct_item_salvar(iid(c('agua'), 'Galão de 20 L'), NULL, '{"quantidade": 1500, "motivo": "1º aditivo, 25%"}');
SELECT ok((i(c('agua'), 'Galão de 20 L')->>'saldo')::numeric = 540, 'o Super Admin registra o acréscimo e o saldo sobe');
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"objeto": "y"}', 1) $q$, c('agua')), 'Alguém mudou este contrato', 'duas pessoas no mesmo contrato');
-- ── tirar, encerrar e reabrir ──
SELECT recusa(format($q$ SELECT ct_item_tirar(%L, 'cadastro errado') $q$, iid(c('agua'), 'Galão de 20 L')), 'já tem entrega', 'item com entrega não sai');
SELECT ct_item_tirar(iid(c('novo'), 'Envelope'), 'não é deste contrato');
SELECT recusa(format($q$ SELECT ct_anular(%L, 'cadastro errado') $q$, c('agua')), 'já tem entrega', 'contrato com entrega não é engano');
SELECT ct_anular(c('novo'), 'cadastrado por engano'); SELECT ok(l(c('novo')) IS NULL AND d(c('novo')) IS NULL, 'o engano sai da lista');
SELECT novo('novo2', '{"numero": "90/2026", "empresa": "Papel do Exemplo"}');
SELECT recusa(format($q$ SELECT ct_encerrar(%L, hoje(2)::text, 'acabou o prazo') $q$, c('agua')), 'futuro', 'encerrar amanhã');
SELECT recusa(format($q$ SELECT ct_encerrar(%L, NULL, '') $q$, c('agua')), 'por que', 'encerrar sem motivo');
SELECT ct_encerrar(c('agua'), NULL, 'Saldo usado'); SELECT eu(11);
SELECT recusa(format($q$ SELECT chega(%L, 'Galão de 20 L', 1) $q$, c('agua')), 'encerrado', 'encerrado não recebe entrega');
SELECT eu(30); SELECT ct_reabrir(c('agua'), 'Ainda há saldo'); SELECT ok(d(c('agua'))->>'encerrado_em' IS NULL, 'reabre, com motivo');
-- ── arquivos ──
SELECT eu(11);
INSERT INTO storage.objects (bucket_id, name) VALUES ('contratos', c('agua') || '/11111111-1111-1111-1111-111111111111.pdf');
SELECT recusa(format($q$ SELECT ct_arquivo_guardar(%L, %L, 'nota.pdf', 'nota') $q$, c('agua'), c('agua') || '/22222222-2222-2222-2222-222222222222.pdf'), 'não chegou', 'arquivo que não subiu');
SELECT recusa(format($q$ SELECT ct_arquivo_guardar(%L, %L, 'nota.pdf', 'nota') $q$, c('agua'), c('passagem') || '/11111111-1111-1111-1111-111111111111.pdf'), 'não chegou', 'nem de outra pasta');
SELECT ct_arquivo_guardar(c('agua'), c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'nota.pdf', 'nota', p(77));
SELECT ok(d(c('agua'))->'arquivos'->0->>'entrega' = p(77)::text AND ct_arquivo_pode(c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'ler'), 'a nota fica na entrega, e o fiscal abre');
SELECT eu(10); SELECT ok(NOT ct_arquivo_pode(c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'ler'), 'quem só vê o resumo não abre');
SELECT eu(11); SELECT ct_arquivo_tirar((SELECT id FROM ct_arquivos LIMIT 1), 'nota errada'); SELECT ok(NOT ct_arquivo_pode(c('agua') || '/11111111-1111-1111-1111-111111111111.pdf', 'ler'), 'tirado, ninguém mais abre');
-- ── planilha ──
SELECT eu(30);
SELECT recusa($q$ SELECT ct_importar('[{"numero": "50/2026", "empresa": "Empresa Cinco"}, {"numero": "51/2026", "empresa": "Empresa Seis", "inicio": "2026-10-10", "fim": "2026-01-01"}]') $q$, '51/2026, Empresa Seis: O fim vem depois', 'uma linha errada diz qual é');
SELECT ok(NOT EXISTS (SELECT 1 FROM ct_contratos WHERE numero = '50/2026'), 'e nada entra');
SELECT ok(ct_importar(jsonb_build_array(jsonb_build_object('numero', '50/2026', 'empresa', 'Empresa Cinco', 'tipo', 'unica', 'valor', 90000, 'fiscal_id', p(11), 'gestor', 'Gestor Escrito', 'inicio', hoje(-5), 'fim', hoje(100), 'entrega_ate', hoje(20), 'itens', '[{"descricao": "Notebook", "quantidade": 10, "preco": 9000, "usado_antes": 0}]'::jsonb),
  jsonb_build_object('numero', '010/2026', 'empresa', 'Águas do Exemplo', 'valor', 1, 'sei', '0000.1/2026', 'fiscal', 'Outro Fiscal', 'objeto', 'Outro objeto'))) = '{"contratos": 2, "novos": 1, "itens": 1}', 'dois contratos, um novo');
INSERT INTO t SELECT 'note', id FROM ct_contratos WHERE numero = '50/2026';
SELECT ok(d(c('agua'))->>'sei' = '0000.1/2026' AND (d(c('agua'))->>'valor')::numeric = 12000 AND d(c('agua'))->>'objeto' = 'Água mineral em galões' AND jsonb_array_length(l(c('agua'))->'fiscais') = 1, 'no que já existia, só o vazio foi preenchido');
SELECT ok(d(c('note'))->'faltas' = '["objeto", "quem_paga"]' AND l(c('note'))->'gestores' = '["Gestor Escrito"]', 'a planilha traz fiscal, gestor e itens; o resto fica cobrado');
SELECT eu(11); SELECT recusa($q$ SELECT ct_importar('[{"numero": "1", "empresa": "AA"}]') $q$, 'Só quem cuida', 'fiscal não traz planilha');
-- ── terceirização: um contrato, dois lugares ──
SELECT eu(7); SELECT pessoal_cadastrador(p(32), true);
SELECT eu(32); INSERT INTO t SELECT 'limpeza', pessoal_contrato(jsonb_build_object('empresa', 'Limpa Exemplo', 'numero', '7/2025', 'valor_global', 100000, 'inicio', hoje(-300), 'fim', hoje(40)));
SELECT ok(l(c('limpeza'))->>'papel' = 'ler' AND d(c('limpeza'))->>'terceirizado' = 'true' AND d(c('limpeza'))->>'tipo' = 'mensal' AND (d(c('limpeza'))->>'valor')::numeric = 100000, 'cadastrado no Quadro de pessoal, aparece em Contratos com o mesmo id');
SELECT eu(30); SELECT ct_salvar(c('limpeza'), jsonb_build_object('fim', hoje(405), 'motivo', '2º termo aditivo', 'objeto', 'Limpeza da sede'));
SELECT ok((SELECT fim = hoje(405) AND objeto = 'Limpeza da sede' FROM terc_contratos WHERE id = c('limpeza')), 'mudou em Contratos, mudou no Quadro de pessoal');
SELECT eu(32); SELECT pessoal_contrato(jsonb_build_object('id', c('limpeza'), 'fim', hoje(40)::text, 'processo', '0000.9/2025'));
SELECT ok(d(c('limpeza'))->>'fim' = hoje(40)::text AND d(c('limpeza'))->>'sei' = '0000.9/2025' AND (SELECT count(*) FROM ct_eventos WHERE contrato_id = c('limpeza') AND texto LIKE 'mudou pelo Quadro de pessoal: o processo no SEI; o fim%') = 1, 'e o contrário, com o histórico dizendo de onde veio');
SELECT eu(30); SELECT novo('vigia', jsonb_build_object('numero', '8/2025', 'empresa', 'Vigia Exemplo', 'tipo', 'mensal', 'objeto', 'Vigilância', 'inicio', hoje(-30), 'fim', hoje(300)));
SELECT eu(32); SELECT ok(pessoal_contrato('{"empresa": "VIGIA EXEMPLO", "numero": "008/2025"}') = c('vigia') AND (d(c('vigia'))->>'terceirizado')::boolean AND d(c('vigia'))->>'objeto' = 'Vigilância' AND (SELECT count(*) FROM ct_contratos WHERE _servidor_chave(empresa) = 'vigia exemplo') = 1, 'o que já estava em Contratos é reconhecido, sem duplicar nem perder o que se sabia');
SELECT pessoal_posto(jsonb_build_object('contrato', c('vigia'), 'nome', 'Vigia', 'quantidade', 2));
SELECT eu(30); SELECT recusa(format($q$ SELECT ct_salvar(%L, '{"terceirizado": false}') $q$, c('vigia')), 'postos no Quadro', 'com posto, continua de terceirização');
SELECT recusa(format($q$ SELECT ct_anular(%L, 'engano meu') $q$, c('vigia')), 'postos no Quadro', 'nem sai da lista');
SELECT novo('copa', '{"numero": "9/2025", "empresa": "Copa Exemplo", "tipo": "mensal", "terceirizado": true}');
SELECT ok(EXISTS (SELECT 1 FROM terc_contratos WHERE id = c('copa')), 'marcado em Contratos, abre no Quadro de pessoal');
SELECT ct_salvar(c('copa'), '{"terceirizado": false}'); SELECT ok(NOT EXISTS (SELECT 1 FROM terc_contratos WHERE id = c('copa')), 'desmarcado sem postos, sai de lá');
SELECT ct_encerrar(c('limpeza'), NULL, 'Empresa desistiu'); SELECT ok((SELECT encerrado_em = hoje() FROM terc_contratos WHERE id = c('limpeza')), 'encerrar vale nos dois'); SELECT ct_reabrir(c('limpeza'), 'Foi engano');
SELECT ok(d(c('vigia'))->'equipe' = '{"pessoas": 0, "abre": false}', 'a ficha diz quantas pessoas, sem salário nem custo');
-- ── avisos ──
SELECT eu(0); SELECT ok(ct_rotina() = 3, 'a primeira rodada avisa: dois que vencem e uma entrega');
SELECT ok(ct_rotina() = 0, 'a segunda não repete');
SELECT ok(avisos(32, 'ct_fim') = 1 AND avisos(30, 'ct_fim') >= 1 AND (SELECT titulo FROM notificacoes WHERE destinatario_id = p(32) AND meta->>'subtipo' = 'ct_fim') = 'Faltam 40 dias para vencer: contrato 7/2025, Limpa Exemplo', 'terceirização avisa quem cuida do pessoal e dos contratos, uma vez cada');
SELECT ok((SELECT count(*) FROM notificacoes WHERE meta->>'subtipo' = 'ct_fim' AND meta->>'contrato_id' = c('limpeza')::text AND destinatario_id = p(30)) = 1, 'com o contrato no aviso');
SELECT ok(avisos(11, 'ct_entrega') = 1 AND avisos(30, 'ct_entrega') = 0, 'prazo da entrega única vai ao fiscal');
SELECT eu(30); SELECT ct_salvar(c('limpeza'), jsonb_build_object('fim', hoje(25), 'motivo', 'data corrigida')); SELECT eu(0); SELECT ok(ct_rotina() = 1, 'data nova avisa de novo');
UPDATE ct_contratos SET fim = hoje(-1) WHERE id = c('limpeza'); SELECT eu(0); SELECT ct_rotina(); SELECT ok((SELECT count(*) FROM notificacoes WHERE destinatario_id = p(30) AND titulo = 'Contrato vencido: contrato 7/2025, Limpa Exemplo') = 1, 'vencido avisa');
SELECT eu(7); SELECT ct_item_salvar(iid(c('agua'), 'Galão de 20 L'), NULL, '{"quantidade": 1100, "motivo": "aditivo desfeito"}'); SELECT eu(0); SELECT ct_rotina();
SELECT ok(avisos(11, 'ct_saldo') = 1 AND (SELECT mensagem FROM notificacoes WHERE destinatario_id = p(11) AND meta->>'subtipo' = 'ct_saldo') LIKE '%neste ritmo ele acaba por volta de%', 'saldo que acaba antes do contrato avisa o fiscal');
SELECT eu(11); SELECT chega(c('agua'), 'Galão de 20 L', 140); SELECT eu(0); SELECT ct_rotina(); SELECT ok(avisos(11, 'ct_saldo') = 2, 'e avisa quando zera');
SELECT eu(7); SELECT ct_cuidador(p(30), false); SELECT eu(30);
SELECT recusa($q$ SELECT ct_salvar(NULL, '{"numero": "2", "empresa": "BB"}') $q$, 'Só quem cuida', 'tirada, deixa de cuidar');
SELECT ok(p(7) = ANY (_ct_gente(c('passagem'), false)), 'sem ninguém, o aviso vai ao Super Admin');
SELECT ok((SELECT count(*) FROM _pes_renova(hoje()) WHERE item = 'contrato-terceirizado') = 0, 'o Quadro de pessoal não avisa o mesmo contrato de novo');
SELECT eu(11); SELECT ok((SELECT jsonb_agg(to_jsonb(x))::text FROM sino_resumo(20) x) LIKE '%"contrato_id": "' || c('agua') || '"%', 'o sino leva ao contrato');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
