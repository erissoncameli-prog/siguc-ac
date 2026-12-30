-- Chamados de TI: quem vê, prazo no expediente, fases, aprovação, conversa, arquivos, avisos e rotina.
\set ON_ERROR_STOP 1
-- ── portas fechadas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^(chamado|ti_equip)' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^(_ch_|chamado)' AND proname !~ '^chamado_publico_' AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante só alcança as funções da página do QR');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE (proname LIKE '\_ch\_%' OR proname = 'chamados_rotina') AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas e rotina fechadas a quem entrou');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^(_ch_|chamado)' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT count(*) FROM modulos WHERE chave = 'chamados') = 1 AND (SELECT count(*) FROM lgpd_tratamentos WHERE codigo = 'TRAT-032') = 1 AND (SELECT count(*) FROM chamado_categorias) = 7 AND (SELECT count(*) FROM modulo_unidades x JOIN modulos m ON m.id = x.modulo_id WHERE m.chave = 'chamados') = 1, 'rodar duas vezes não duplica');
  PERFORM ok(pg_get_functiondef('sino_resumo(integer)'::regprocedure) LIKE '%chamado_id%', 'o sino leva ao chamado');
END $$;

-- ── expediente: 08–12 e 14–18, sem fim de semana nem feriado. 24/12/2026 é quinta; 25, Natal; 28, segunda ──
SELECT ok(_ch_dia_min() = 480, 'dia de 8 horas');
SELECT ok(_ch_somar(ac('2026-12-28 09:00'), 60) = ac('2026-12-28 10:00'), 'uma hora dentro da manhã');
SELECT ok(_ch_somar(ac('2026-12-28 11:30'), 60) = ac('2026-12-28 14:30'), 'atravessa o almoço');
SELECT ok(_ch_somar(ac('2026-12-24 17:00'), 120) = ac('2026-12-28 09:00'), 'pula Natal, sábado e domingo');
SELECT ok(_ch_somar(ac('2026-12-26 10:00'), 60) = ac('2026-12-28 09:00'), 'aberto no sábado começa a contar na segunda');
SELECT ok(_ch_somar(ac('2026-12-28 20:00'), 480) = ac('2026-12-29 18:00'), 'um dia útil, aberto à noite');
SELECT ok(_ch_uteis(ac('2026-12-28 11:00'), ac('2026-12-28 15:00')) = 120, 'tempo parado não conta o almoço');
SELECT ok(_ch_uteis(ac('2026-12-24 17:00'), ac('2026-12-28 09:00')) = 120 AND _ch_uteis(ac('2026-12-25 08:00'), ac('2026-12-27 18:00')) = 0, 'nem feriado e fim de semana');
SELECT ok(_ch_somar(ac('2026-12-28 10:00'), 60 + _ch_uteis(ac('2026-12-28 10:30'), ac('2026-12-28 16:00'))) = ac('2026-12-28 16:30'), 'o que faltava antes de parar é o que falta depois');
SELECT ok(array_agg(_ch_prioridade(i, a) ORDER BY i, a) = ARRAY['baixa', 'normal', 'alta', 'normal', 'alta', 'alta', 'alta', 'alta', 'critica'], 'prioridade sai das duas perguntas') FROM generate_series(0, 2) i, generate_series(0, 2) a;

-- daqui em diante todo dia é útil e o expediente é o dia inteiro, para o teste não depender da hora em que roda
CREATE OR REPLACE FUNCTION _tarefa_dia_util(p_dia date) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
UPDATE chamado_expediente SET manha_ini = '00:00', manha_fim = '12:00', tarde_ini = '12:00', tarde_fim = '23:59:59.999';

-- ── quem entra ──
SELECT eu(0), recusa('SELECT chamados_lista()', 'não inclui', 'sem entrar não lista');
SELECT eu(8), recusa('SELECT chamados_lista()', 'não inclui', 'sem acesso não lista'), recusa($$SELECT abre('x')$$, 'não inclui', 'nem abre');
SELECT eu(9), recusa('SELECT chamado_apoio()', 'não inclui', 'conta desativada não entra');
SELECT eu(21), recusa('SELECT chamados_lista()', 'não inclui', 'pesquisador de fora não entra');
BEGIN; SELECT eu(13), abre('brigada'), ok(d('brigada')->>'situacao' = 'recebido' AND NOT (chamados_lista()->'eu'->>'ti')::boolean, 'brigadista também pede'), eu(19), abre('cred'), ok(d('cred')->>'papel' = 'solicitante', 'e quem tem "editar" no módulo'); ROLLBACK; ALTER TABLE chamados ALTER numero RESTART;
SELECT ok(_ch_ti(p(15)) AND _ch_ti(p(16)) AND _ch_ti(p(17)) AND _ch_ti(p(7)), 'atendem: o responsável pela DITEC, o substituto, o adjunto e o Super Admin');
SELECT ok(NOT _ch_ti(p(14)) AND NOT _ch_ti(p(18)) AND NOT _ch_ti(p(3)) AND NOT _ch_ti(p(19)) AND NOT _ch_ti(p(20)) AND NOT _ch_ti(NULL), 'não atendem: a diretoria acima, quem é credenciado e quem só trabalha na DITEC');
BEGIN; UPDATE delegacoes_temporarias SET data_fim = _tarefa_hoje() - 1 WHERE delegado_id = p(15); SELECT ok(NOT _ch_ti(p(15)), 'o substituto deixa de atender quando o prazo acaba'); ROLLBACK;
SELECT ok(_ch_plantao() @> ARRAY[p(15), p(16), p(17)] AND NOT p(7) = ANY (_ch_plantao()), 'havendo TI, o Super Admin não recebe o aviso');

-- ── abrir ──
SELECT eu(3), abre('lento', '{"impede": 1, "afeta": 0, "descricao": "Demora para ligar.", "local": "Sala 4", "contato": "ramal 12"}');
SELECT ok(d('lento')->>'situacao' = 'recebido' AND d('lento')->>'prioridade' = 'normal' AND d('lento')->>'setor' = 'DEUC' AND d('lento')->>'vez' = 'ti' AND d('lento')->>'codigo' = 'TI-0001', 'aberto: com a TI, prioridade calculada, setor de quem pediu');
SELECT ok(avisos(15, 'chamado_novo') = 1 AND avisos(16, 'chamado_novo') = 1 AND avisos(17, 'chamado_novo') = 1 AND avisos(7, 'chamado_novo') = 0 AND avisos(3, 'chamado_novo') = 0, 'a TI é avisada');
SELECT ok(chamado_abrir(jsonb_build_object('id', c('lento'), 'titulo', 'De novo', 'categoria', 'rede', 'impede', 0, 'afeta', 0)) = c('lento') AND (SELECT count(*) FROM chamados) = 1, 'repetir o envio não abre outro');
SELECT recusa($$SELECT abre('x', '{"titulo": "  a "}')$$, 'o que está acontecendo', 'sem título não abre'), recusa($$SELECT abre('x', '{"categoria": "nada"}')$$, 'assunto', 'assunto inexistente'), recusa($$SELECT abre('x', '{"impede": null}')$$, 'impede', 'sem responder a pergunta'), recusa($$SELECT abre('x', '{"afeta": 5}')$$, 'afetado', 'resposta fora da lista');
SELECT recusa(format($$SELECT abre('x', '{"para": "%s"}')$$, p(6)), 'Só a TI abre', 'só a TI abre por outra pessoa');
SELECT recusa($$SELECT abre('x', '{"equipamentos": ["00000000-0000-0000-0000-0000000000aa"]}')$$, 'não está mais', 'equipamento que não existe');
SELECT ok((SELECT prazo_solucao = _ch_somar(inicio_em, 3 * _ch_dia_min()) AND prazo_resposta = _ch_somar(inicio_em, 240) FROM chamados WHERE id = c('lento')), 'os dois prazos da prioridade');

-- ── quem vê ──
SELECT eu(2), ok(d('lento')->>'papel' = 'chefia' AND d('lento')->>'vez' = 'setor' AND jsonb_array_length(chamados_lista()->'chamados') = 1, 'a chefia do setor vê');
SELECT ok(NOT EXISTS (SELECT 1 FROM jsonb_each(d('lento')->'pode') x WHERE x.value = 'true' AND x.key <> 'comentar'), 'e só comenta');
SELECT eu(1), ok(d('lento')->>'papel' = 'chefia', 'a diretoria acima também');
SELECT eu(4), ok(d('lento') IS NULL AND jsonb_array_length(chamados_lista()->'chamados') = 0, 'colega do setor não vê');
SELECT eu(5), ok(d('lento') IS NULL, 'chefe de outro setor não vê'), recusa($$SELECT faz('lento', 'cancelar', txt('não quero'))$$, 'fora do seu acesso', 'nem mexe');
SELECT ok(chamados_lista()->'equipe' = 'null', 'quem não é da TI não recebe a lista da equipe');
SELECT recusa('SELECT chamado_equipamentos()', 'Só a TI', 'cadastro de equipamentos é da TI');

-- ── atender ──
SELECT eu(15), ok(d('lento')->>'vez' = 'chegou' AND d('lento')->>'papel' = 'ti', 'na TI, chegou agora');
SELECT faz('lento', 'assumir'), ok(d('lento')->>'situacao' = 'analise' AND d('lento')->>'vez' = 'sua' AND d('lento')->'atendente'->>'nome' = 'Téo Técnico' AND avisos(3, 'chamado_andamento') = 1, 'assumiu; quem pediu sabe quem é');
SELECT eu(17), ok(d('lento')->>'vez' = 'colega', 'para o colega, está com outro'), recusa($$SELECT faz('lento', 'assumir')$$, 'Téo Técnico já assumiu', 'dois não assumem o mesmo');
SELECT eu(3), recusa($$SELECT faz('lento', 'comecar')$$, 'não vale', 'quem pediu não atende');
SELECT eu(15), faz('lento', 'comecar'), recusa($$SELECT faz('lento', 'comecar')$$, 'não vale', 'começar duas vezes');
SELECT recusa($$SELECT faz('lento', 'parar', '{"motivo": "pessoa", "texto": "oi"}')$$, 'o que está faltando', 'parar exige o texto'), recusa($$SELECT faz('lento', 'parar', '{"motivo": "preguica", "texto": "sem vontade"}')$$, 'esperando', 'e um motivo da lista');
SELECT faz('lento', 'parar', '{"motivo": "pessoa", "texto": "A luz da frente acende?"}');
SELECT ok(d('lento')->>'vez' = 'parado' AND d('lento')->>'parado' = 'pessoa' AND avisos(3, 'chamado_pergunta') = 1, 'parado: espera quem pediu');
SELECT eu(3), ok(d('lento')->>'vez' = 'sua', 'para quem pediu, é a vez dele');
-- parou há 100 minutos
UPDATE chamados SET parado_em = now() - interval '100 minutes', inicio_em = now() - interval '200 minutes' WHERE id = c('lento');
SELECT chamado_comentar(c('lento'), 'Acende, sim.');
SELECT ok(d('lento')->'parado' = 'null' AND (SELECT pausado_min FROM chamados WHERE id = c('lento')) BETWEEN 98 AND 100, 'respondeu: volta a contar sozinho, sem o tempo parado');
SELECT ok((SELECT prazo_solucao = _ch_somar(inicio_em, 3 * _ch_dia_min() + pausado_min) FROM chamados WHERE id = c('lento')), 'o prazo andou junto');
SELECT ok(avisos(15, 'chamado_mensagem') = 1, 'quem atende é avisado');
SELECT eu(15), ok((d('lento')->>'espera_resposta')::boolean, 'a última palavra foi de quem pediu');
SELECT chamado_comentar(c('lento'), 'Trocar a fonte: já é a terceira.', true), ok(jsonb_array_length(d('lento')->'mensagens') = 3 AND avisos(3, 'chamado_mensagem') = 0, 'anotação interna não avisa quem pediu');
SELECT eu(3), ok(jsonb_array_length(d('lento')->'mensagens') = 2 AND d('lento')::text NOT LIKE '%terceira%', 'nem aparece para ele'), recusa($$SELECT chamado_comentar(c('lento'), 'oi', true)$$, 'só da TI', 'e ele não escreve uma');
SELECT eu(2), ok(d('lento')::text NOT LIKE '%terceira%', 'nem para a chefia do setor');
SELECT eu(15), recusa($$SELECT faz('lento', 'resolver', txt('ok'))$$, 'o que foi feito', 'resolver exige dizer o que foi feito');
INSERT INTO t SELECT 'solucao', faz('lento', 'resolver', txt('Fonte trocada e disco limpo.'));
SELECT ok(c('solucao') = (SELECT id FROM chamado_mensagens WHERE tipo = 'solucao'), 'devolve a mensagem para as fotos entrarem nela');
SELECT ok(d('lento')->>'vez' = 'confirmar' AND avisos(3, 'chamado_resolvido') = 1, 'espera quem pediu confirmar');
SELECT recusa($$SELECT faz('lento', 'confirmar', '{"nota": 5}')$$, 'não vale', 'a TI não confirma por ele');
SELECT eu(3), ok(d('lento')->>'vez' = 'sua', 'a vez é de quem pediu'), recusa($$SELECT faz('lento', 'cancelar', txt('desisti dele'))$$, 'não vale', 'resolvido não se cancela'), recusa($$SELECT faz('lento', 'confirmar', '{"nota": 9}')$$, '1 a 5', 'nota fora da escala');
SELECT faz('lento', 'reabrir', txt('Voltou a travar.')), ok(d('lento')->>'situacao' = 'analise' AND d('lento')->'atendente'->>'nome' = 'Téo Técnico' AND (d('lento')->>'reaberturas')::int = 1 AND avisos(15, 'chamado_reaberto') = 1, 'reaberto volta para quem atendeu');
SELECT ok((SELECT pausado_min = 0 AND inicio_em > now() - interval '1 minute' AND resolvido_em IS NULL FROM chamados WHERE id = c('lento')), 'com prazo novo');
SELECT eu(15), faz('lento', 'resolver', txt('Disco trocado por um novo.')), eu(3), faz('lento', 'confirmar', '{"nota": 5, "texto": "Obrigado!"}');
SELECT ok(d('lento')->>'situacao' = 'encerrado' AND (d('lento')->>'nota')::int = 5 AND d('lento')->>'vez' = 'encerrada' AND avisos(15, 'chamado_encerrado') = 1, 'confirmado com nota');
SELECT recusa($$SELECT chamado_comentar(c('lento'), 'oi')$$, 'já foi encerrado', 'encerrado não recebe mensagem');
SELECT ok((d('lento')->'pode'->>'reabrir')::boolean, 'reabre em até 30 dias');
UPDATE chamados SET encerrado_em = now() - interval '31 days' WHERE id = c('lento');
SELECT recusa($$SELECT faz('lento', 'reabrir', txt('de novo não'))$$, 'não vale', 'depois disso, não');
SELECT ok((SELECT string_agg(x->>'texto', '|' ORDER BY x->>'criado_em') FROM jsonb_array_elements(d('lento')->'historico') x) = 'abriu o chamado|assumiu o chamado|começou o atendimento|fez uma pergunta a quem pediu; o prazo parou|respondeu; o prazo voltou a contar|resolveu o chamado|reabriu o chamado|resolveu o chamado|confirmou que está resolvido e deu nota 5', 'histórico inteiro, na ordem');

-- ── distribuir, ajustar, cancelar ──
SELECT eu(6), abre('rede', '{"categoria": "rede", "impede": 2, "afeta": 2}'), ok(d('rede')->>'prioridade' = 'critica', 'prédio sem rede: crítica');
SELECT eu(16), faz('rede', 'passar', jsonb_build_object('para', p(17))), ok(d('rede')->>'situacao' = 'analise' AND d('rede')->'atendente'->>'id' = p(17)::text AND avisos(17, 'chamado_passado') = 1 AND avisos(6, 'chamado_andamento') = 1, 'a chefe da TI distribui sem assumir antes');
SELECT recusa(format($$SELECT faz('rede', 'passar', '{"para": "%s"}')$$, p(3)), 'alguém da TI', 'só passa para a TI'), recusa(format($$SELECT faz('rede', 'passar', '{"para": "%s"}')$$, p(17)), 'já está com', 'nem para quem já está');
SELECT recusa($$SELECT faz('rede', 'ajustar', '{"prioridade": "baixa", "texto": "x"}')$$, 'motivo', 'mudar a prioridade pede motivo'), recusa($$SELECT faz('rede', 'ajustar', '{"prioridade": "critica", "texto": "igual a antes"}')$$, 'Nada mudou', 'igual não grava');
SELECT faz('rede', 'ajustar', '{"prioridade": "alta", "categoria": "programa", "texto": "Era só o navegador"}');
SELECT ok((SELECT prazo_solucao = _ch_somar(inicio_em, _ch_dia_min()) FROM chamados WHERE id = c('rede')) AND d('rede')->'historico'->0->>'texto' = 'mudou o assunto para Programa e a prioridade de crítica para alta', 'o prazo segue a prioridade nova');
SELECT eu(6), recusa($$SELECT faz('rede', 'cancelar')$$, 'motivo', 'cancelar pede motivo'), faz('rede', 'cancelar', txt('Voltou sozinha.')), ok(d('rede')->>'situacao' = 'cancelado' AND avisos(17, 'chamado_cancelado') = 1, 'quem pediu cancela');

-- a TI abre por outra pessoa
SELECT eu(15), abre('telefone', jsonb_build_object('para', p(6), 'titulo', 'Ligou pedindo toner')), ok(d('telefone')->'solicitante'->>'nome' = 'Bia Castro' AND d('telefone')->>'setor' = 'DEBIO' AND d('telefone')->'aberto_por'->>'nome' = 'Téo Técnico' AND avisos(6, 'chamado_andamento') = 2 AND avisos(15, 'chamado_novo') = 2, 'em nome dela, avisada, sem aviso para quem abriu');
SELECT eu(6), ok(d('telefone')->>'vez' = 'ti', 'e ela acompanha');

-- ── equipamento novo passa pela chefia ──
SELECT eu(3), abre('novo', '{"categoria": "novo", "titulo": "Notebook para campo"}');
SELECT ok(d('novo')->>'situacao' = 'aprovacao' AND d('novo')->>'vez' = 'aprovacao' AND d('novo')->'aprovam' = '["Carlos Lima"]' AND d('novo')->'prazo_solucao' = 'null' AND avisos(2, 'chamado_aprovar') = 1, 'espera a chefia, sem contar prazo');
SELECT eu(15), ok(d('novo') IS NULL, 'a TI ainda não vê'), eu(7), ok(d('novo')->>'vez' = 'aprovar', 'o Super Admin pode decidir, para setor sem chefe');
SELECT eu(3), recusa($$SELECT faz('novo', 'aprovar')$$, 'não vale', 'ninguém aprova o próprio pedido');
SELECT eu(2), ok(d('novo')->>'vez' = 'aprovar', 'a chefia decide'), recusa($$SELECT faz('novo', 'recusar')$$, 'motivo', 'recusar pede motivo');
SELECT faz('novo', 'aprovar', txt('Vai para a próxima campanha.')), ok(d('novo')->>'situacao' = 'recebido' AND avisos(3, 'chamado_andamento') = 2 AND avisos(16, 'chamado_novo') = 4, 'aprovado chega à TI');
SELECT ok((SELECT prazo_solucao IS NOT NULL AND inicio_em > criado_em FROM chamados WHERE id = c('novo')), 'e só então o prazo conta');
SELECT eu(3), abre('novo2', '{"categoria": "novo"}'), eu(2), faz('novo2', 'recusar', txt('Sem verba neste ano.')), eu(3), ok(d('novo2')->>'situacao' = 'cancelado' AND avisos(3, 'chamado_cancelado') = 1, 'recusado encerra e avisa');
SELECT eu(15), ok(d('novo2') IS NULL, 'o recusado nunca chega à TI');
SELECT eu(2), abre('novo3', '{"categoria": "novo"}'), ok(d('novo3')->>'situacao' = 'recebido', 'o pedido da própria chefia já entra aprovado');
SELECT eu(10), abre('novo4', '{"categoria": "novo"}'), ok(d('novo4')->>'situacao' = 'aprovacao' AND avisos(7, 'chamado_aprovar') = 1, 'sem setor, quem decide é o Super Admin');
SELECT eu(4), abre('novo5', '{"categoria": "novo"}'), ok(d('novo5')->'aprovam' = '["Carlos Lima"]', 'gestor de UC: aprova o chefe do departamento');

-- ── arquivos ──
SELECT eu(3), abre('foto');
CREATE FUNCTION cam(k text, n int) RETURNS text LANGUAGE sql AS $$ SELECT c(k) || '/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg' $$;
SELECT ok(chamado_arquivo_pode(cam('foto', 1), 'enviar'), 'quem pediu envia'), recusa($$SELECT chamado_anexar(c('foto'), cam('foto', 1), 'tela.jpg')$$, 'não chegou', 'arquivo que não subiu não entra');
INSERT INTO storage.objects (bucket_id, name) SELECT 'chamados', cam('foto', n) FROM generate_series(1, 2) n;
SELECT ok(chamado_anexar(c('foto'), cam('foto', 1), 'tela.jpg') IS NOT NULL AND jsonb_array_length(d('foto')->'anexos') = 1, 'entrou');
SELECT recusa($$SELECT chamado_anexar(c('foto'), cam('novo', 1), 'x.jpg')$$, 'não chegou', 'arquivo de outra pasta não entra');
SELECT eu(4), ok(NOT chamado_arquivo_pode(cam('foto', 1), 'ler') AND NOT chamado_arquivo_pode(cam('foto', 9), 'enviar'), 'quem não vê o chamado não lê nem envia');
SELECT eu(15), chamado_anexar(c('foto'), cam('foto', 2), 'placa.jpg', chamado_comentar(c('foto'), 'Placa-mãe queimada', true));
SELECT ok(chamado_arquivo_pode(cam('foto', 2), 'ler') AND jsonb_array_length(d('foto')->'anexos') = 2, 'a TI lê a foto da anotação interna');
SELECT eu(3), ok(NOT chamado_arquivo_pode(cam('foto', 2), 'ler') AND chamado_arquivo_pode(cam('foto', 1), 'ler') AND jsonb_array_length(d('foto')->'anexos') = 1, 'quem pediu, não');
SELECT eu(8), ok(NOT chamado_arquivo_pode(cam('foto', 1), 'ler'), 'sem acesso ao módulo, nega sem erro');
SELECT eu(0), ok(NOT chamado_arquivo_pode(cam('foto', 1), 'ler'), 'visitante, também');

-- ── expediente ──
SELECT eu(20), recusa($$SELECT chamado_expediente_salvar('{"manha_ini": "07:00", "manha_fim": "13:00"}')$$, 'Só a TI', 'quem só trabalha na DITEC não muda o expediente');
SELECT eu(16), recusa($$SELECT chamado_expediente_salvar('{"manha_ini": "13:00", "manha_fim": "07:00"}')$$, 'Confira', 'horário ao contrário');
BEGIN; SELECT chamado_expediente_salvar('{"manha_ini": "07:00", "manha_fim": "13:00", "tarde_ini": "", "tarde_fim": ""}');
SELECT ok(chamados_lista()->'expediente' = '{"manha_ini": "07:00", "manha_fim": "13:00", "tarde_ini": null, "tarde_fim": null, "conferido": true}' AND _ch_dia_min() = 360, 'um período só, conferido');
SELECT ok((SELECT prazo_solucao = _ch_somar(inicio_em, 7 * 360) FROM chamados WHERE id = c('foto')), 'o prazo dos abertos segue o horário novo'); ROLLBACK;

-- ── rotina ──
SELECT chamados_rotina(); DELETE FROM notificacoes;
SELECT eu(0), ok(chamados_rotina() = 0, 'nada a avisar');
UPDATE chamados SET prazo_resposta = now() - interval '1 minute' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1 AND avisos(15, 'chamado_prazo') = 1 AND avisos(16, 'chamado_prazo') = 1 AND chamados_rotina() = 0, 'ninguém assumiu: avisa uma vez, a cada um uma vez');
SELECT eu(15), faz('foto', 'assumir'), eu(0);
UPDATE chamados SET prazo_solucao = now() + interval '30 minutes' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1 AND avisos(15, 'chamado_prazo') = 2 AND avisos(16, 'chamado_prazo') = 1, 'falta menos de uma hora: só quem atende');
UPDATE chamados SET prazo_solucao = now() - interval '1 minute' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1 AND avisos(15, 'chamado_prazo') = 3 AND avisos(16, 'chamado_prazo') = 2 AND chamados_rotina() = 0, 'venceu: quem atende e a chefia da TI');
SELECT eu(15), faz('foto', 'parar', '{"motivo": "pessoa", "texto": "Qual é a sala?"}'), eu(0);
SELECT ok(chamados_rotina() = 0, 'parado não vence');
UPDATE chamados SET parado_em = now() - interval '3 days' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1 AND avisos(3, 'chamado_pergunta') = 2 AND chamados_rotina() = 0, 'três dias sem resposta: lembra quem pediu');
SELECT eu(15), faz('foto', 'resolver', txt('Tela trocada na sala 4.')), eu(0);
UPDATE chamados SET resolvido_em = now() - interval '3 days' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1 AND avisos(3, 'chamado_resolvido') = 2 AND chamados_rotina() = 0, 'três dias sem confirmar: lembra');
UPDATE chamados SET resolvido_em = now() - interval '5 days' WHERE id = c('foto');
SELECT ok(chamados_rotina() = 1, 'cinco dias sem confirmar');
SELECT ok((SELECT situacao = 'encerrado' AND nota IS NULL FROM chamados WHERE id = c('foto')), 'cinco dias: encerra sozinho, sem inventar nota');
SELECT eu(3), ok(d('foto')->'historico'->0->>'autor' = 'Sistema' AND (d('foto')->'pode'->>'reabrir')::boolean, 'dito no histórico, e dá para reabrir');
UPDATE chamados SET criado_em = now() - interval '4 days' WHERE id IN (c('novo4'), c('novo5')); DELETE FROM notificacoes;
SELECT eu(0), ok(chamados_rotina() = 2 AND avisos(2, 'chamado_aprovar') = 1 AND avisos(7, 'chamado_aprovar') = 1, 'pedido parado na chefia: lembra quem decide');
-- fora do expediente
BEGIN; UPDATE chamado_expediente SET manha_ini = ((now() AT TIME ZONE 'America/Rio_Branco') + interval '1 hour')::time, manha_fim = '23:59:59', tarde_ini = NULL, tarde_fim = NULL WHERE extract(hour FROM now() AT TIME ZONE 'America/Rio_Branco') < 22;
UPDATE chamados SET prazo_resposta = now() - interval '1 hour', avisos = '{}' WHERE situacao = 'recebido';
SELECT ok(chamados_rotina() = 0 OR extract(hour FROM now() AT TIME ZONE 'America/Rio_Branco') >= 22, 'fora do expediente não avisa ninguém'); ROLLBACK;

-- quem atendia saiu da TI
SELECT eu(3), abre('saiu'), eu(17), faz('saiu', 'assumir'), faz('saiu', 'resolver', txt('Programa instalado de novo.'));
UPDATE cargo_ocupacoes SET data_fim = _tarefa_hoje() - 1 WHERE usuario_id = p(17);
SELECT eu(17), ok(d('saiu') IS NULL, 'quem deixou a TI deixa de ver'), eu(3), faz('saiu', 'reabrir', txt('O programa sumiu.'));
SELECT ok(d('saiu')->>'situacao' = 'recebido' AND d('saiu')->'atendente' = 'null' AND (SELECT prazo_resposta > now() FROM chamados WHERE id = c('saiu')), 'e o reaberto volta para a fila, com prazo de resposta');
UPDATE cargo_ocupacoes SET data_fim = NULL WHERE usuario_id = p(17);
SELECT eu(3), ok(jsonb_array_length(sino_resumo()->'itens') > 0 AND sino_resumo()->'itens'->0 ? 'chamado_id', 'o aviso traz o código do chamado');
