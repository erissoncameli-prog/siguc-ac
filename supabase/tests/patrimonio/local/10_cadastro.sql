-- Patrimônio, cadastro: portas fechadas, entrada pela nota, ligação com projetos, quem vê o quê, correções.
\set ON_ERROR_STOP 1
-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE (relname ~ '^pat_' OR relname = 'projetos_institucionais') AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?pat_' AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE (proname LIKE '\_pat\_%' OR proname = 'pat_lembretes') AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas e a rotina fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?pat_' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT count(*) FROM fa_itens WHERE gera_bem) = 5 AND NOT (SELECT gera_bem FROM fa_itens WHERE codigo = '1.4'), 'itens que geram bem marcados pela rubrica');
  PERFORM ok((SELECT count(*) FROM projetos_institucionais WHERE itens IS NOT NULL) = 2 AND (SELECT count(*) FROM pat_categorias) = 7 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-031') = 1, 'rodar duas vezes não duplica');
END $$;
-- ── o que os projetos compraram, antes de qualquer ficha ──
SELECT eu(15);
SELECT ok((plano('11.13')->>'pago')::numeric = 30500 AND (plano('11.13')->>'com_ficha')::int = 0 AND (plano('11.13')->>'comprado')::boolean, 'item concluído e pago aparece sem ficha');
SELECT ok((plano('11.14')->>'comprado')::boolean AND (plano('11.14')->>'pago')::numeric = 0, 'item concluído sem pagamento também');
SELECT ok((plano('11.16')->>'comprado')::boolean, 'item com pagamento, ainda não concluído, também');
SELECT ok(NOT (plano('1.14')->>'comprado')::boolean AND plano('1.4') IS NULL, 'em contratação não conta como comprado; serviço não aparece');
SELECT ok((plano('0007')->>'pago')::numeric = 14000.5 AND plano('0007')->>'quantidade' IS NULL AND plano('0007')->>'nome' = 'Combate a incêndios' AND plano('0010') IS NULL AND plano('0099') IS NULL, 'ASL: só demanda da planilha em uso com equipamento finalizado');
-- ── quem abre ──
SELECT eu(3); SELECT ok(pat_dados()->'plano' = '[]' AND NOT (pat_dados()->'eu'->>'gere')::boolean, 'colega de outro setor não vê o plano');
SELECT eu(16); SELECT ok(jsonb_array_length(pat_dados()->'plano') = 5, 'quem cuida do Fundo Amazônia vê só o plano dele');
SELECT eu(13); SELECT recusa('SELECT pat_dados()', 'não inclui', 'brigadista não abre');
SELECT eu(9); SELECT recusa('SELECT pat_dados()', 'não inclui', 'conta desativada não abre');
SELECT eu(0); SELECT recusa('SELECT pat_dados()', 'não inclui', 'sem login não abre');
SELECT eu(3); SELECT recusa('SELECT pat_entrada(''{}'')', 'Só o gestor', 'quem não é gestor não cadastra');
SELECT recusa('SELECT pat_local_salvar(NULL, ''Sala 1'', NULL)', 'Só o gestor', 'nem cria lugar');
-- ── lugares e projetos ──
SELECT eu(15);
INSERT INTO t SELECT 'sala', pat_local_salvar(NULL, '  Sala 3,   sede ', NULL); INSERT INTO t SELECT 'dep', pat_local_salvar(NULL, 'Depósito', (SELECT id FROM unidades_conservacao LIMIT 1));
SELECT ok((SELECT nome FROM pat_locais WHERE id = c('sala')) = 'Sala 3, sede', 'espaço a mais some do nome');
SELECT recusa('SELECT pat_local_salvar(NULL, ''sala 3, SEDE'', NULL)', 'Já existe', 'lugar repetido');
SELECT ok(pat_projeto_salvar(NULL, '{"nome": "Projeto Sem Tela", "titularidade": "sema"}') = 'projeto-6', 'projeto novo');
SELECT recusa('SELECT pat_projeto_salvar(NULL, ''{"nome": "asl fase 2", "titularidade": "sema"}'')', 'Já existe', 'projeto repetido');
SELECT recusa('SELECT pat_projeto_salvar(''asl-fase-2'', ''{"nome": "ASL Fase 2"}'')', 'de quem', 'titularidade obrigatória');
-- ── entrada pela nota: uma nota, dois itens do plano ──
INSERT INTO t VALUES ('e1', md5('e1')::uuid), ('e2', md5('e2')::uuid), ('e3', md5('e3')::uuid);
CREATE FUNCTION e1(mais jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('id', c('e1'), 'origem', 'projeto', 'adquirido_em', '2026-05-10', 'uso_desde', '2026-05-20', 'local_id', c('sala'), 'fornecedor', 'Loja Exemplo', 'empenho', '100/2026',
    'nota', jsonb_build_object('numero', '777', 'data', '2026-05-04', 'chave', repeat('1', 44), 'caminho', arq(c('e1'), 9, 'pdf'), 'nome', 'nota.pdf'),
    'linhas', jsonb_build_array(linha(c('e1'), 'Notebook 15 polegadas', 'informatica', 3, 10000, 'fundo-amazonia', '11.13', '{"series": ["AA1", "AA2", ""], "marca": "Exemplo"}'), linha(c('e1'), 'Notebook 14 polegadas', 'informatica', 2, 20500, 'fundo-amazonia', '11.14'))) || mais $$;
CREATE FUNCTION e1l(mais jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT e1(jsonb_build_object('linhas', jsonb_build_array(linha(c('e1'), 'Notebook', 'informatica', 3, 10, 'fundo-amazonia', '11.13') || mais))) $$;
SELECT recusa($q$ SELECT pat_entrada(e1('{"origem": ""}')) $q$, 'de onde vieram', 'origem obrigatória');
SELECT recusa($q$ SELECT pat_entrada(e1('{"origem": "doacao"}')) $q$, 'quem doou', 'doação diz de quem');
SELECT recusa($q$ SELECT pat_entrada(e1('{"adquirido_em": "2099-01-01"}')) $q$, 'data em que', 'chegada no futuro');
SELECT recusa($q$ SELECT pat_entrada(e1('{"uso_desde": "2026-05-01"}')) $q$, 'Em uso desde', 'uso antes da chegada');
SELECT recusa($q$ SELECT pat_entrada(e1('{"local_id": ""}')) $q$, 'onde os bens', 'lugar obrigatório');
SELECT recusa($q$ SELECT pat_entrada(e1('{"linhas": []}')) $q$, '1 a 60', 'sem linha');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"quantidade": 0}')) $q$, 'Linha 1: a quantidade', 'quantidade zero');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"valor": null}')) $q$, 'valor total', 'sem valor');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"categoria": "x"}')) $q$, 'categoria', 'categoria que não existe');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"item": "99.9"}')) $q$, 'Escolha o item', 'item que não é do plano');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"item": null}')) $q$, 'Escolha o item', 'projeto com plano exige o item');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"projeto": "asl-fase-2", "item": "0099"}')) $q$, 'Escolha o item', 'demanda da planilha antiga não vale');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"fotos": {}}')) $q$, 'foto de frente', 'foto de frente obrigatória');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"fotos": {"frente": "../segredo.jpg"}}')) $q$, 'foto de frente', 'foto de outra pasta não vale');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"series": ["a1", "A1"]}')) $q$, 'repetido', 'série repetida na mesma nota');
SELECT recusa($q$ SELECT pat_entrada(e1l('{"series": ["1", "2", "3", "4"]}')) $q$, 'mais números de série', 'série a mais');
SELECT ok((SELECT last_value FROM pat_bens_numero_seq) = 1 AND (SELECT count(*) FROM pat_bens) = 0, 'recusa não gasta número nem deixa resto');
SELECT ok(pat_entrada(e1())->>'faixa' = 'SEMA-000001 a SEMA-000005', 'cinco fichas em sequência');
SELECT ok(pat_entrada(e1())->>'faixa' = 'SEMA-000001 a SEMA-000005' AND (SELECT count(*) FROM pat_bens) = 5, 'enviar de novo não duplica');
SELECT ok((SELECT string_agg(valor::text, ' ' ORDER BY codigo) FROM pat_bens) = '3333.33 3333.33 3333.34 10250.00 10250.00' AND (SELECT valor_total FROM pat_entradas) = 30500, 'a última unidade fecha o centavo');
SELECT ok(f(1)->>'serie' = 'AA1' AND f(2)->>'serie' = 'AA2' AND f(3)->>'serie' IS NULL, 'séries na ordem; a que falta fica vazia');
SELECT ok(f(1)->'compra'->>'item' = '11.13' AND f(4)->'compra'->>'item' = '11.14' AND f(4)->>'item_nome' = 'Notebook avançado' AND f(1)->'entrada'->>'junto' = '4', 'a mesma nota paga dois itens');
SELECT ok((plano('11.13')->>'com_ficha')::int = 3 AND (plano('11.14')->>'com_ficha')::int = 2, 'o plano conta as fichas');
SELECT ok(pat_nota_usada(repeat('1', 44)) = 'SEMA-000001 a SEMA-000005', 'nota já usada é reconhecida');
SELECT recusa($q$ SELECT pat_entrada(jsonb_build_object('id', c('e2'), 'origem', 'projeto', 'adquirido_em', '2026-05-10', 'local_id', c('sala'), 'nota', jsonb_build_object('chave', repeat('1', 44)), 'linhas', jsonb_build_array(linha(c('e2'), 'Outro', 'maquinas', 1, 1, 'fundo-amazonia', '11.13')))) $q$, 'já foi cadastrada: SEMA-000001', 'mesma nota não entra duas vezes');
-- ── ASL, projeto sem plano, doação e nota que falta ──
SELECT ok(pat_entrada(jsonb_build_object('id', c('e2'), 'origem', 'projeto', 'adquirido_em', '2026-06-01', 'local_id', c('dep'), 'linhas', jsonb_build_array(linha(c('e2'), 'Soprador', 'maquinas', 2, 5000.5, 'asl-fase-2', '0007'), linha(c('e2'), 'Mesa', 'mobiliario', 1, 300, 'projeto-6', NULL))))->>'faixa' = 'SEMA-000006 a SEMA-000008', 'ASL e projeto sem plano na mesma entrada');
SELECT ok(pat_entrada(jsonb_build_object('id', c('e3'), 'origem', 'doacao', 'origem_detalhe', 'Órgão X, termo 5', 'adquirido_em', '2026-06-01', 'local_id', c('dep'), 'linhas', jsonb_build_array(linha(c('e3'), 'Barco', 'veiculos', 1, 0, NULL, NULL))))->>'faixa' = 'SEMA-000009', 'doação, sem projeto e com valor zero');
SELECT ok((f(6)->>'nota_pendente')::boolean AND NOT (f(9)->>'nota_pendente')::boolean AND f(9)->'compra' = 'null', 'nota pendente só em compra');
SELECT recusa($q$ SELECT pat_entrada_nota(bem(6), jsonb_build_object('numero', '9', 'chave', repeat('1', 44), 'caminho', arq(c('e2'), 8, 'pdf'))) $q$, 'outra entrada', 'nota de outra entrada não serve');
SELECT pat_entrada_nota(bem(6), jsonb_build_object('numero', '88', 'caminho', arq(c('e2'), 8, 'pdf'), 'nome', 'n.pdf')); SELECT ok(NOT (f(8)->>'nota_pendente')::boolean AND f(8)->'entrada'->>'nf_numero' = '88', 'a nota vale para toda a entrada');
SELECT recusa($q$ SELECT pat_entrada_nota(bem(7), jsonb_build_object('numero', '89', 'caminho', arq(c('e2'), 7, 'pdf'))) $q$, 'já tem a nota', 'nota não se troca');
-- ── quem vê o quê ──
SELECT eu(16); SELECT ok(jsonb_array_length(pat_dados()->'bens') = 5 AND (f(1)->>'valor')::numeric = 3333.33 AND f(1)->'entrada'->>'nf_numero' = '777' AND f(6) IS NULL, 'quem cuida do projeto vê os bens dele, com valor e nota');
SELECT ok(NOT (f(1)->'pode'->>'editar')::boolean AND f(1)->'termos' = '[]', 'mas não muda nada');
SELECT recusa('SELECT pat_relacao(''asl-fase-2'')', 'não abre este projeto', 'nem baixa a relação de outro projeto');
SELECT ok(jsonb_array_length(pat_relacao('fundo-amazonia')->'bens') = 5 AND jsonb_array_length(pat_relacao('fundo-amazonia')->'plano') = 5, 'relação do projeto');
SELECT eu(3); SELECT ok(pat_dados()->'bens' = '[]' AND f(1) IS NULL, 'colega de outro setor não vê bem guardado');
SELECT eu(14); SELECT ok((pat_dados()->'eu'->>'chefia')::boolean AND (pat_dados()->'eu'->>'gere')::boolean AND jsonb_array_length(pat_dados()->'bens') = 9, 'a chefia da DAF vê e cuida de todos');
SELECT eu(7); SELECT ok((pat_dados()->'eu'->>'chefia')::boolean AND jsonb_array_length(pat_dados()->'bens') = 9, 'o Super Admin também');
SELECT eu(11); SELECT ok(NOT (pat_dados()->'eu'->>'gere')::boolean, 'estar na DAF, sem ser chefe nem credenciado, não dá a gestão');
-- ── depreciação ──
SELECT ok(_pat_valor_em(b, '2026-05-31') = 3333.33 AND _pat_valor_em(b, '2026-06-30') = 3283.33 AND _pat_valor_em(b, '2026-06-29') = 3333.33 AND _pat_valor_em(b, '2027-05-31') = 2733.33 AND _pat_valor_em(b, '2040-01-01') = 333.33, 'linha reta, por mês fechado, até o residual') FROM pat_bens b WHERE codigo = 'SEMA-000001';
SELECT ok(_pat_valor_em(b, '2030-01-01') = 300, 'sem uso, não deprecia') FROM pat_bens b WHERE codigo = 'SEMA-000008';
-- ── mudar a ficha ──
SELECT eu(15);
SELECT recusa('SELECT pat_bem_editar(bem(1), ''{"marca": "X"}'', NULL, 99)', 'Alguém mudou', 'versão antiga não grava');
SELECT pat_bem_editar(bem(1), '{"marca": "Marca Y", "tombamento": "E-100", "serie": "AA1", "local_id": "" }', NULL, 1) WHERE false;
SELECT recusa('SELECT pat_bem_editar(bem(1), ''{"local_id": ""}'', NULL, 1)', 'lugar', 'lugar não fica vazio');
SELECT pat_bem_editar(bem(1), '{"marca": "Marca Y", "tombamento": "E-100"}', NULL, 1); SELECT ok(f(1)->>'marca' = 'Marca Y' AND f(1)->>'versao' = '2' AND f(1)->'historico'->0->>'texto' = 'mudou marca; tombamento do Estado: E-100', 'histórico diz o que mudou');
SELECT recusa('SELECT pat_bem_editar(bem(2), ''{"tombamento": "e-100"}'', NULL, NULL)', 'já está em outro', 'tombamento repetido');
SELECT recusa('SELECT pat_bem_editar(bem(2), ''{"serie": "aa1"}'', NULL, NULL)', 'já está em outro', 'série repetida');
SELECT recusa('SELECT pat_bem_editar(bem(2), ''{"valor": "10"}'', ''motivo bem comprido'', NULL)', 'só a chefia', 'gestor não muda valor');
SELECT eu(14); SELECT recusa('SELECT pat_bem_editar(bem(2), ''{"valor": "10"}'', ''curto'', NULL)', 'por que', 'chefia muda valor com motivo');
SELECT pat_bem_editar(bem(2), '{"valor": "3000", "categoria": "comunicacao"}', 'Valor lido errado na nota', NULL); SELECT ok((f(2)->>'valor')::numeric = 3000 AND f(2)->'contas'->>'vida_util_meses' = '120' AND f(2)->'historico'->0->>'texto' LIKE '%de R$ 3.333,33 para R$ 3.000,00%', 'categoria nova leva a vida útil dela');
SELECT pat_categoria_salvar('informatica', 48, 10, true); SELECT ok(f(1)->'contas'->>'vida_util_meses' = '48' AND (f(1)->'contas'->>'conferida')::boolean, 'a primeira conferência acerta os já cadastrados');
SELECT pat_categoria_salvar('informatica', 36, 10, true); SELECT ok(f(1)->'contas'->>'vida_util_meses' = '48', 'depois de conferida, bem antigo não muda');
-- ── projetos do bem ──
SELECT eu(15);
SELECT pat_projeto_ligar(bem(1), 'asl-fase-2', '0010', '2026-07-01'); SELECT ok(f(1)->'usos'->0->>'item' = '0010' AND f(1)->'compra'->>'item' = '11.13', 'serve a outro projeto sem mudar quem pagou');
SELECT recusa('SELECT pat_projeto_ligar(bem(1), ''asl-fase-2'', ''0010'', NULL)', 'já está ligado', 'não liga duas vezes');
SELECT recusa('SELECT pat_projeto_ligar(bem(1), ''fundo-amazonia'', ''11.13'', NULL)', 'já está ligado', 'nem ao projeto que pagou');
SELECT recusa('SELECT pat_projeto_ligar(bem(2), ''asl-fase-2'', ''0010'', ''2020-01-01'')', 'O início fica', 'uso antes da chegada');
SELECT pat_projeto_desligar((f(1)->'usos'->0->>'id')::uuid, NULL); SELECT ok(f(1)->'usos' = '[]' AND (SELECT count(*) FROM pat_vinculos WHERE bem_id = bem(1)) = 2, 'desligar guarda o histórico');
SELECT pat_projeto_ligar(bem(9), 'fundo-amazonia', '11.13', NULL); SELECT ok((plano('11.13')->>'com_ficha')::int = 3, 'bem emprestado ao projeto não conta como comprado por ele');
SELECT recusa('SELECT pat_projeto_corrigir(bem(3), ''fundo-amazonia'', ''11.14'', ''motivo bem comprido'')', 'Só a chefia', 'gestor não troca quem pagou');
SELECT eu(14); SELECT pat_projeto_corrigir(bem(3), 'fundo-amazonia', '11.14', 'Linha da nota trocada'); SELECT ok((plano('11.13')->>'com_ficha')::int = 2 AND (plano('11.14')->>'com_ficha')::int = 3 AND (SELECT count(*) FROM pat_vinculos WHERE bem_id = bem(3) AND papel = 'comprado') = 2, 'correção muda a conta e guarda a antiga');
-- ── item sem mais nada a cadastrar ──
SELECT eu(15); SELECT recusa('SELECT pat_item_fechar(''fundo-amazonia'', ''11.13'', ''sim'')', 'por que', 'fechar item pede motivo');
SELECT pat_item_fechar('fundo-amazonia', '11.13', 'Veio uma unidade a menos'); SELECT ok(plano('11.13')->>'fechado' = 'Veio uma unidade a menos', 'item fechado');
SELECT pat_item_fechar('fundo-amazonia', '11.13', NULL); SELECT ok(plano('11.13')->>'fechado' IS NULL, 'item reaberto');
-- ── guardar e anular ──
SELECT pat_bem_guardar(bem(5), c('dep')); SELECT ok(f(5)->>'situacao' = 'guardado' AND f(5)->>'uc' IS NOT NULL, 'guardado, na unidade do lugar');
SELECT recusa('SELECT pat_bem_guardar(bem(5), c(''dep''))', 'sem responsável', 'não guarda duas vezes');
SELECT recusa('SELECT pat_bem_anular(bem(8), ''cadastrado por engano'')', 'Só a chefia', 'gestor não anula');
SELECT eu(7); SELECT pat_bem_anular(bem(8), 'Cadastrado por engano'); SELECT ok(f(8)->>'situacao' = 'anulado' AND NOT (f(8)->'pode'->>'editar')::boolean AND f(8)->'compra' = 'null', 'anulado sai do projeto e não muda mais');
SELECT recusa('SELECT pat_bem_editar(bem(8), ''{"marca": "x"}'', NULL, NULL)', 'foi anulado', 'cadastro anulado não se edita');
-- ── arquivos ──
SELECT eu(16); SELECT ok(pat_arquivo_pode(arq(c('e1'), 1), 'ler') AND pat_arquivo_pode(arq(c('e1'), 9, 'pdf'), 'ler') AND NOT pat_arquivo_pode(arq(c('e2'), 1), 'ler') AND NOT pat_arquivo_pode(arq(c('e1'), 5), 'enviar'), 'projeto: lê foto e nota dele, não envia');
SELECT eu(3); SELECT ok(NOT pat_arquivo_pode(arq(c('e1'), 1), 'ler') AND NOT pat_arquivo_pode(arq(c('e1'), 9, 'pdf'), 'ler') AND NOT pat_arquivo_pode('x/y.jpg', 'ler'), 'colega de outro setor não lê foto nem nota');
SELECT eu(15); SELECT pat_bem_foto(bem(1), 'frente', arq(bem(1), 1)); SELECT ok(f(1)->'fotos'->>'frente' = arq(bem(1), 1) AND f(2)->'fotos'->>'frente' = arq(c('e1'), 1) AND (SELECT count(*) FROM pat_arquivos WHERE bem_id = bem(1)) = 2, 'trocar a foto de um não mexe nos outros da linha');
SELECT ok((SELECT count(*) FROM trilha WHERE tabela = 'pat_bens' AND op = 'INSERT') = 9, 'trilha de auditoria ligada');
