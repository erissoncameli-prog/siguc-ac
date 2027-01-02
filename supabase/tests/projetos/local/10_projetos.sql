-- Todos os projetos: portas fechadas, quem vê o quê, cadastro, entregas, metas do ano, prazos, arquivos, avisos e as ligações com Patrimônio e Reuniões.
\set ON_ERROR_STOP 1
CREATE FUNCTION j(cod text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN (SELECT x FROM jsonb_array_elements(prj_dados()->'projetos') x WHERE x->>'id' = cod); END $$;
CREATE FUNCTION d(cod text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN prj_detalhe(cod); END $$;
CREATE FUNCTION hoje(n int DEFAULT 0) RETURNS date LANGUAGE sql AS $$ SELECT _tarefa_hoje() + n $$;
CREATE FUNCTION it(nome_ text) RETURNS prj_itens LANGUAGE sql AS $$ SELECT * FROM prj_itens WHERE nome = nome_ AND ativo ORDER BY criado_em DESC LIMIT 1 $$;
CREATE FUNCTION pz(t_ text) RETURNS prj_prazos LANGUAGE sql AS $$ SELECT * FROM prj_prazos WHERE titulo = t_ AND ativo AND concluido_em IS NULL $$;
-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^prj_' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?prj_' AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE (proname LIKE '\_prj\_%' OR proname = 'prj_rotina') AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas e a rotina fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?prj_' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT count(*) FROM projetos_institucionais) = 5 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-034') = 1, 'rodar duas vezes não duplica: cinco projetos');
  PERFORM ok((SELECT campos FROM tarefa_tipos WHERE codigo = 'reuniao') @> '[{"chave": "projeto", "opcoes": ["ASL Fase 2", "Fundo Amazônia", "Fundo Clima", "Progestão", "REM"]}]', 'a reunião já escolhe entre os cinco');
  PERFORM ok((SELECT count(*) FROM jsonb_array_elements((SELECT campos FROM tarefa_tipos WHERE codigo = 'reuniao')) c WHERE c->>'chave' = 'pauta') = 1, 'os outros campos da reunião continuam');
END $$;
-- ── quem abre ──
SELECT eu(0); SELECT recusa('SELECT prj_dados()', 'não inclui', 'sem login não abre');
SELECT eu(9); SELECT recusa('SELECT prj_dados()', 'não inclui', 'conta desativada não abre');
SELECT eu(13); SELECT recusa('SELECT prj_dados()', 'não inclui', 'brigadista não abre');
SELECT eu(28); SELECT recusa('SELECT prj_dados()', 'não inclui', 'pesquisador de fora não abre');
-- ── andamento lido das telas próprias ──
SELECT eu(7);
SELECT ok(j('fundo-amazonia')->'andamento' @> '{"feitos": 4, "total": 6}', 'Fundo Amazônia: itens concluídos, lido de lá');
SELECT ok((j('asl-fase-2')->'andamento'->>'total')::int = 2 AND j('asl-fase-2')->'andamento'->>'feitos' IS NULL, 'ASL: as demandas da planilha em uso, sem inventar concluídas');
SELECT ok(j('fundo-amazonia')->'proximo'->>'titulo' = 'Relatório ao financiador' AND (j('fundo-amazonia')->>'vencidos')::int = 0, 'o próximo prazo também vem de lá, sem o já cumprido');
SELECT ok((j('asl-fase-2')->>'vencidos')::int = 1, 'pendência do ASL vencida conta');
SELECT ok(j('fundo-amazonia')->>'tela' = 'fundo-amazonia' AND j('fundo-amazonia')->'faltas' = '[]' AND j('rem')->'faltas' = '["situacao", "responsavel", "fim", "itens"]', 'o que tem tela não cobra cadastro; o novo diz o que falta');
-- ── resumo: toda a equipe vê a lista, sem valor nem prazo ──
SELECT eu(3);
SELECT ok(jsonb_array_length(prj_dados()->'projetos') = 5 AND j('rem')->>'papel' = 'resumo' AND NOT j('rem') ? 'proximo' AND NOT j('rem') ? 'faltas', 'técnico vê os cinco, só o resumo');
SELECT ok(j('fundo-amazonia')->>'andamento' IS NULL AND j('fundo-amazonia')->>'tela' IS NULL AND prj_dados()->'prazos' = '[]', 'sem acesso ao Fundo Amazônia, nem o andamento dele');
SELECT ok(NOT d('rem') ? 'valor' AND NOT d('rem') ? 'itens' AND NOT d('rem') ? 'historico' AND NOT (d('rem')->'pode'->>'editar')::boolean, 'a ficha do resumo não traz valor, entregas nem histórico');
SELECT ok(prj_dados()->>'setores' IS NULL AND prj_contas() = '[]', 'nem a lista de pessoas');
SELECT recusa($q$ SELECT prj_salvar(NULL, '{"nome": "Meu projeto"}') $q$, 'Só quem gere', 'técnico não cria projeto');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"valor": 1}') $q$, 'Só quem cuida', 'nem muda');
SELECT recusa($q$ SELECT prj_itens_colar('rem', NULL, ARRAY['Entrega 1']) $q$, 'Só quem cuida', 'nem põe entrega');
SELECT eu(16); SELECT ok(j('fundo-amazonia')->>'papel' = 'ler' AND j('fundo-amazonia')->'andamento' @> '{"feitos": 4}' AND j('rem')->>'papel' = 'resumo', 'quem abre o Fundo Amazônia lê a ficha dele e só ela');
SELECT eu(27); SELECT ok(j('rem')->>'papel' = 'ler' AND NOT (prj_dados()->'eu'->>'gere')::boolean, 'quem está à frente da Secretaria lê todos, sem mudar');
SELECT eu(1); SELECT ok((prj_dados()->'eu'->>'gere')::boolean AND j('rem')->>'papel' = 'gere', 'a diretora gere');
-- ── cadastro ──
SELECT recusa($q$ SELECT prj_salvar(NULL, '{"nome": "RE"}') $q$, '3 a 80', 'nome curto');
SELECT recusa($q$ SELECT prj_salvar(NULL, '{"nome": "progestão"}') $q$, 'Já existe', 'nome repetido, sem ligar para maiúscula');
SELECT ok(prj_salvar(NULL, '{"nome": "  Água é Vida:  Ações no Juruá ", "medida": "entregas"}') = 'agua-e-vida-acoes-no-jurua', 'código sai do nome, sem acento');
SELECT ok((SELECT nome FROM projetos_institucionais WHERE codigo = 'agua-e-vida-acoes-no-jurua') = 'Água é Vida: Ações no Juruá', 'espaço a mais some');
SELECT ok((SELECT campos FROM tarefa_tipos WHERE codigo = 'reuniao')::text LIKE '%Ações no Juruá%', 'projeto novo já aparece na reunião');
SELECT ok(prj_salvar('rem', jsonb_build_object('situacao', 'execucao', 'financiador', 'Financiador Exemplo', 'contrato', 'C-1', 'valor', 1000.5, 'inicio', hoje(-400), 'fim', hoje(100), 'setor_id', (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'), 'responsavel_id', p(6)), 1) = 'rem', 'completa o REM');
SELECT ok(j('rem')->'faltas' = '["itens"]' AND j('rem')->>'setor' = 'DEUC' AND j('rem')->>'responsavel' = 'Bia Castro', 'só falta cadastrar as entregas');
SELECT ok(avisos(6, 'prj_pessoa') = 1, 'quem passa a responder é avisado');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"valor": 5}', 1) $q$, 'Alguém mudou', 'duas pessoas ao mesmo tempo: a segunda refaz');
SELECT recusa(format($q$ SELECT prj_salvar('rem', '{"fim": "%s"}') $q$, hoje(-500)), 'depois do início', 'fim antes do início');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"fim": "2027-02-31"}') $q$, 'Confira a data', 'dia que não existe');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"situacao": "voando"}') $q$, 'na lista', 'situação fora da lista');
SELECT recusa(format($q$ SELECT prj_salvar('rem', '{"responsavel_id": "%s"}') $q$, p(13)), 'não abre', 'brigadista não responde por projeto');
SELECT recusa(format($q$ SELECT prj_salvar('rem', '{"setor_id": "%s"}') $q$, (SELECT id FROM unidades_organizacionais WHERE sigla = 'DUC')), 'setor na lista', 'divisão não é setor');
-- ── quem cuida, quem é do setor ──
SELECT eu(6); SELECT ok(j('rem')->>'papel' = 'cuida' AND (d('rem')->>'valor')::numeric = 1000.5 AND (d('rem')->'pode'->>'editar')::boolean AND NOT (d('rem')->'pode'->>'gerir')::boolean, 'quem responde cuida, mesmo sendo de outro setor');
SELECT ok(prj_salvar('rem', '{"objetivo": "Linha 1\nLinha 2", "sei": "0000.1/2026"}') = 'rem' AND d('rem')->>'objetivo' = E'Linha 1\nLinha 2', 'quem cuida muda o cadastro');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"nome": "Outro nome"}') $q$, 'só quem gere', 'mas não o nome');
SELECT recusa($q$ SELECT prj_pessoas_salvar('rem', '{}', '{}') $q$, 'Só quem gere', 'nem a equipe');
SELECT ok(jsonb_array_length(prj_contas()) > 5 AND NOT prj_contas()::text LIKE '%Bruno Brigadista%' AND NOT prj_contas()::text LIKE '%Dario Saiu%', 'a lista de pessoas não traz brigadista nem quem saiu');
SELECT eu(3); SELECT ok(j('rem')->>'papel' = 'ler' AND (d('rem')->>'valor')::numeric = 1000.5, 'o setor do projeto lê a ficha toda');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"valor": 1}') $q$, 'Só quem cuida', 'mas não muda');
SELECT eu(11); SELECT ok(j('rem')->>'papel' = 'resumo', 'outro setor segue só com o resumo');
SELECT eu(1); SELECT prj_pessoas_salvar('rem', ARRAY[p(5)], ARRAY[p(11), p(5)]);
SELECT ok((SELECT papel FROM prj_pessoas WHERE projeto = 'rem' AND usuario_id = p(5)) = 'cuida' AND avisos(5, 'prj_pessoa') = 1 AND avisos(11, 'prj_pessoa') = 1, 'nas duas listas vale cuidar; cada um avisado uma vez');
SELECT eu(11); SELECT ok(j('rem')->>'papel' = 'ler' AND 'rem' = ANY ((_pat_escopo(p(11))).projetos), 'quem acompanha lê a ficha e vê os bens do projeto no Patrimônio');
SELECT ok(NOT 'rem' = ANY ((_pat_escopo(p(16))).projetos) AND 'fundo-amazonia' = ANY ((_pat_escopo(p(16))).projetos), 'quem abre só o Fundo Amazônia continua como antes');
SELECT eu(1); SELECT prj_pessoas_salvar('rem', ARRAY[p(5)], '{}');
SELECT eu(11); SELECT ok(j('rem')->>'papel' = 'resumo' AND (SELECT count(*) FROM prj_pessoas WHERE projeto = 'rem') = 2, 'saiu da equipe, perdeu a leitura; a linha fica');
SELECT eu(1); SELECT recusa(format($q$ SELECT prj_pessoas_salvar('rem', ARRAY['%s'::uuid], '{}') $q$, p(13)), 'não abre', 'brigadista não entra na equipe');
-- ── entregas ──
SELECT eu(6);
SELECT ok(prj_itens_colar('rem', NULL, ARRAY['1.1 Comprar drones', '1.2  Capacitar equipes ', '', '2 - Contratar estudo', '2 notebooks para o campo', '10-15 visitas técnicas', 'I.4 Relatório do ano']) = 6, 'cola seis, pula a linha vazia');
SELECT ok((it('Comprar drones')).codigo = '1.1' AND (it('Capacitar equipes')).codigo = '1.2' AND (it('Contratar estudo')).codigo = '2' AND (it('Relatório do ano')).codigo = 'I.4', 'separa o número do nome');
SELECT ok((it('2 notebooks para o campo')).codigo IS NULL AND (it('10-15 visitas técnicas')).codigo IS NULL, 'quantidade no começo do nome não vira número');
SELECT ok(prj_itens_colar('rem', 2026, ARRAY['1.1 comprar drones', 'Entrega nova']) = 1 AND (it('Entrega nova')).ano IS NULL, 'colar de novo não repete; entrega não tem ano');
SELECT recusa($q$ SELECT prj_itens_colar('rem', NULL, ARRAY['ab']) $q$, 'curta demais', 'linha curta');
SELECT ok(j('rem')->'andamento' @> '{"feitos": 0, "total": 7}' AND j('rem')->'faltas' = '[]', 'sete entregas, nenhuma pronta; cadastro completo');
INSERT INTO t SELECT 'drone', (it('Comprar drones')).id;
SELECT ok(prj_item_salvar(c('drone'), NULL, jsonb_build_object('valor', 500, 'prazo', hoje(6), 'responsavel_id', p(3), 'situacao', 'andamento'), 1) = c('drone'), 'muda uma entrega');
SELECT recusa(format($q$ SELECT prj_item_salvar('%s', NULL, '{"valor": 1}', 1) $q$, c('drone')), 'Alguém mudou', 'versão velha não passa');
SELECT recusa(format($q$ SELECT prj_item_salvar('%s', NULL, '{"situacao": "certificada"}') $q$, c('drone')), 'na lista', 'entrega não é certificada');
SELECT recusa(format($q$ SELECT prj_item_salvar('%s', NULL, '{"situacao": "concluida", "concluido_em": "%s"}') $q$, c('drone'), hoje(1)), 'no futuro', 'concluída amanhã, não');
SELECT prj_item_salvar(c('drone'), NULL, '{"situacao": "concluida"}');
SELECT ok((it('Comprar drones')).concluido_em = hoje() AND j('rem')->'andamento' @> '{"feitos": 1, "total": 7}', 'concluída sem data vale hoje');
SELECT prj_item_salvar(c('drone'), NULL, '{"situacao": "andamento"}');
SELECT ok((it('Comprar drones')).concluido_em IS NULL, 'voltou a andar: a data de conclusão sai');
SELECT prj_item_salvar((it('Entrega nova')).id, NULL, '{"situacao": "cancelada"}');
SELECT ok(j('rem')->'andamento' @> '{"total": 6}', 'cancelada não conta no total');
SELECT recusa(format($q$ SELECT prj_item_tirar('%s', 'x') $q$, (it('Entrega nova')).id), 'por que', 'tirar pede motivo');
SELECT prj_item_tirar((it('Entrega nova')).id, 'Cadastrada por engano');
SELECT ok(NOT d('rem')->'itens' @> '[{"nome": "Entrega nova"}]' AND (SELECT count(*) FROM prj_itens WHERE nome = 'Entrega nova') = 1 AND d('rem')->'historico'->0->>'motivo' = 'Cadastrada por engano', 'sai da lista, fica no banco e no histórico');
SELECT recusa($q$ SELECT prj_item_salvar(NULL, 'fundo-amazonia', '{"nome": "Item a mais"}') $q$, 'Só quem cuida', 'quem não cuida do Fundo Amazônia não mexe');
SELECT eu(7); SELECT recusa($q$ SELECT prj_item_salvar(NULL, 'fundo-amazonia', '{"nome": "Item a mais"}') $q$, 'na tela dele', 'nem quem gere: as entregas são de lá');
SELECT recusa($q$ SELECT prj_salvar('rem', '{"medida": "metas"}') $q$, 'já tem entregas', 'jeito de medir trava com entrega cadastrada');
-- ── metas do ano ──
SELECT prj_salvar('progestao', jsonb_build_object('responsavel_id', p(5), 'situacao', 'execucao', 'fim', hoje(700)));
SELECT eu(5);
SELECT recusa($q$ SELECT prj_itens_colar('progestao', NULL, ARRAY['I.1 Meta']) $q$, 'de que ano', 'meta pede o ano');
SELECT ok(prj_itens_colar('progestao', 2026, ARRAY['I.1 Integração de dados', 'I.2 Capacitação', 'I.3 Informações ao relatório']) = 3, 'três metas de 2026');
SELECT prj_item_salvar((it('Capacitação')).id, NULL, '{"prazo": "2026-11-30"}');
SELECT prj_item_salvar((it('Integração de dados')).id, NULL, '{"situacao": "certificada", "nota": 92.5, "concluido_em": "2026-12-01"}');
SELECT prj_item_salvar((it('Capacitação')).id, NULL, '{"situacao": "concluida", "concluido_em": "2026-12-01"}');
SELECT ok(j('progestao')->'andamento' @> '{"ano": 2026, "feitos": 1, "cumpridas": 1, "total": 3}', 'certificada conta; cumprida aparece à parte');
SELECT ok(d('progestao')->'historico'->1->>'texto' LIKE '%como certificada, 92,5%', 'a nota fica no histórico');
SELECT recusa(format($q$ SELECT prj_item_salvar('%s', NULL, '{"nota": 130}') $q$, (it('Integração de dados')).id), '0 a 100', 'nota fora da escala');
SELECT ok(prj_metas_copiar('progestao', 2026, 2027) = 3, 'copia as metas para 2027');
SELECT ok((SELECT count(*) FROM prj_itens WHERE projeto = 'progestao' AND ano = 2027 AND situacao = 'nao_iniciada' AND nota IS NULL) = 3 AND (SELECT prazo FROM prj_itens WHERE ano = 2027 AND nome = 'Capacitação') = DATE '2027-11-30', 'recomeçam do zero, com o prazo um ano depois');
SELECT ok((j('progestao')->'andamento'->>'ano')::int = 2026, 'com meta de 2026 em aberto, o painel segue em 2026');
SELECT recusa($q$ SELECT prj_metas_copiar('progestao', 2026, 2027) $q$, 'Já há metas', 'copiar duas vezes não duplica');
-- ── prazos ──
SELECT prj_prazo_salvar(NULL, 'progestao', jsonb_build_object('titulo', 'Relatório do ano à ANA', 'data', '2026-03-31', 'todo_ano', true));
SELECT ok(j('progestao')->'proximo'->>'titulo' = 'Relatório do ano à ANA' AND (j('progestao')->>'vencidos')::int >= 1, 'prazo vencido aparece primeiro');
SELECT recusa($q$ SELECT prj_prazo_salvar(NULL, 'progestao', '{"titulo": "Sem data"}') $q$, 'até quando', 'prazo sem data');
SELECT recusa(format($q$ SELECT prj_prazo_concluir('%s', '%s') $q$, (pz('Relatório do ano à ANA')).id, hoje(1)), 'no futuro', 'cumprido amanhã, não');
SELECT ok(prj_prazo_concluir((pz('Relatório do ano à ANA')).id, '2026-04-02') = DATE '2027-03-31', 'cumprir o que é todo ano já marca o de 2027');
SELECT ok((pz('Relatório do ano à ANA')).data = DATE '2027-03-31' AND d('progestao')->'historico'->0->>'texto' LIKE '%2 dias depois', 'e o histórico diz que foi com atraso');
SELECT recusa(format($q$ SELECT prj_prazo_concluir('%s', NULL) $q$, (SELECT id FROM prj_prazos WHERE concluido_em IS NOT NULL)), 'já foi cumprido', 'cumprir duas vezes');
SELECT eu(3); SELECT recusa(format($q$ SELECT prj_prazo_salvar('%s', NULL, '{"titulo": "Troca"}') $q$, (pz('Relatório do ano à ANA')).id), 'Só quem cuida', 'outro setor não muda o prazo');
-- ── avisos ──
SELECT eu(6); SELECT prj_prazo_salvar(NULL, 'rem', jsonb_build_object('titulo', 'Prestar contas', 'data', hoje(25), 'responsavel_id', p(3)));
DELETE FROM notificacoes; DELETE FROM prj_avisos; SELECT eu(0);
SELECT ok(prj_rotina() > 0, 'a rotina avisa');
SELECT ok((SELECT count(*) FROM notificacoes WHERE titulo = 'Faltam 25 dias: Prestar contas' AND destinatario_id IN (p(3), p(6))) = 2, 'prazo a 25 dias: quem responde por ele e pelo projeto');
SELECT ok((SELECT count(*) FROM notificacoes WHERE titulo = 'Faltam 6 dias: 1.1 Comprar drones') = 2, 'entrega com prazo também avisa');
SELECT ok(EXISTS (SELECT 1 FROM notificacoes WHERE titulo = 'Faltam 100 dias: fim do projeto REM' AND meta->>'subtipo' = 'prj_fim' AND meta->>'projeto_codigo' = 'rem'), 'fim do projeto a 100 dias');
SELECT ok(NOT EXISTS (SELECT 1 FROM notificacoes WHERE titulo LIKE '%Relatório ao financiador%' OR titulo LIKE '%FGV%'), 'prazo do Fundo Amazônia e do ASL não avisa por aqui');
SELECT ok(prj_rotina() = 0, 'no mesmo dia não repete');
UPDATE prj_prazos SET data = hoje(-1) WHERE titulo = 'Prestar contas'; SELECT prj_rotina();
SELECT ok((SELECT count(*) FROM notificacoes WHERE titulo = 'Prazo vencido: Prestar contas') = 2, 'vencido avisa de novo');
UPDATE prj_prazos SET data = hoje(-60) WHERE titulo = 'Prestar contas'; DELETE FROM notificacoes; SELECT prj_rotina();
SELECT ok(NOT EXISTS (SELECT 1 FROM notificacoes WHERE titulo LIKE '%Prestar contas'), 'depois de quatro semanas para de cobrar');
SELECT eu(3); SELECT ok((SELECT sino_resumo(50)::text) NOT LIKE '%erro%' AND pg_get_functiondef('public.sino_resumo(integer)'::regprocedure) LIKE '%projeto_codigo%' AND pg_get_functiondef('public.sino_resumo(integer)'::regprocedure) LIKE '%chamado_id%', 'o sino leva ao projeto e não perdeu os outros');
-- ── arquivos ──
CREATE FUNCTION arqp(cod text, n int) RETURNS text LANGUAGE plpgsql AS $$ DECLARE v text := cod || '/' || md5(cod || n)::uuid || '.pdf'; BEGIN IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE name = v) THEN INSERT INTO storage.objects (bucket_id, name) VALUES ('projetos', v); END IF; RETURN v; END $$;
SELECT eu(6); SELECT ok(prj_arquivo_pode(arqp('rem', 1), 'enviar') AND NOT prj_arquivo_pode('rem/../x.pdf', 'enviar') AND NOT prj_arquivo_pode('progestao/' || md5('a')::uuid || '.pdf', 'enviar'), 'envia só na pasta do projeto que cuida');
SELECT recusa($q$ SELECT prj_arquivo_guardar('rem', 'rem/00000000-0000-0000-0000-000000000000.pdf', 'x.pdf', 'plano') $q$, 'não chegou', 'arquivo que não subiu');
INSERT INTO t SELECT 'arq', prj_arquivo_guardar('rem', arqp('rem', 1), 'plano.pdf', 'plano');
SELECT ok(d('rem')->'arquivos'->0->>'nome' = 'plano.pdf', 'documento na ficha');
SELECT eu(3); SELECT ok(prj_arquivo_pode(arqp('rem', 1), 'ler'), 'o setor lê');
SELECT eu(11); SELECT ok(NOT prj_arquivo_pode(arqp('rem', 1), 'ler'), 'quem só vê o resumo não');
SELECT eu(28); SELECT ok(NOT prj_arquivo_pode(arqp('rem', 1), 'ler'), 'nem quem é de fora');
SELECT eu(6); SELECT prj_arquivo_tirar(c('arq'), 'Versão errada');
SELECT ok(d('rem')->'arquivos' = '[]' AND NOT prj_arquivo_pode(arqp('rem', 1), 'ler'), 'tirado, ninguém mais abre');
-- ── as ligações ──
SELECT eu(1); SELECT prj_salvar('rem', '{"situacao": "encerrado"}');
SELECT ok(NOT (SELECT ativo FROM projetos_institucionais WHERE codigo = 'rem') AND j('rem')->'faltas' = '[]' AND j('rem')->>'proximo' IS NULL AND (j('rem')->>'vencidos')::int = 0, 'encerrado sai das escolhas do Patrimônio e não cobra mais prazo');
SELECT eu(15); SELECT pat_projeto_salvar('rem', '{"nome": "REM", "titularidade": "sema", "ativo": true}');
SELECT ok((SELECT situacao FROM projetos_institucionais WHERE codigo = 'rem') = 'execucao', 'reaberto no Patrimônio, volta a andar aqui');
INSERT INTO tarefas (titulo, tipo, situacao, prioridade, criado_por, setor_id, dados) SELECT 'Reunião do REM', 'reuniao', 'a_fazer', 'normal', p(2), (SELECT id FROM unidades_organizacionais WHERE sigla = 'DEUC'), '{"projeto": "REM", "pauta": "x"}';
SELECT eu(1); SELECT ok((d('rem')->>'reunioes')::int = 1, 'conta a reunião do projeto');
SELECT prj_salvar('rem', '{"nome": "REM Acre"}');
SELECT ok((SELECT dados FROM tarefas WHERE titulo = 'Reunião do REM') = '{"projeto": "REM Acre", "pauta": "x"}' AND (d('rem')->>'reunioes')::int = 1 AND (SELECT campos FROM tarefa_tipos WHERE codigo = 'reuniao')::text NOT LIKE '%"REM"%', 'mudou o nome, a reunião acompanha');
SELECT ok(d('rem')->'historico'->0->>'texto' = 'mudou o cadastro: nome, antes REM', 'e o histórico guarda o nome de antes');
SELECT ok(d('nao-existe') IS NULL, 'projeto que não existe');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
