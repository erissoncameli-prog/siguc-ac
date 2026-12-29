-- Migration 450: campos do tipo, reuniões, resposta, remarcação, lembretes e atividade criada a partir de outra. Usa as peças do 10_tarefas.sql.
\set ON_ERROR_STOP 1
TRUNCATE notificacoes;
UPDATE usuario_lotacoes SET unidade_org_id = (SELECT id FROM unidades_organizacionais WHERE sigla = 'DUC') WHERE usuario_id = p(3);   -- o 10 terminou com ele no DAF
-- dia e hora no Acre, a tantas horas de agora
CREATE FUNCTION daqui(h numeric) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('dia', to_char(x, 'YYYY-MM-DD'), 'hora', to_char(x, 'HH24:MI')) FROM (SELECT (now() + h * interval '1 hour') AT TIME ZONE 'America/Rio_Branco' AS x) z $$;
CREATE FUNCTION reuniao(k text, dados jsonb, quem int[], mais jsonb DEFAULT '{}') RETURNS void LANGUAGE sql AS $$
  INSERT INTO t SELECT k, tarefa_criar(jsonb_build_object('titulo', 'Reunião ' || k, 'tipo', 'reuniao', 'dados', '{"formato": "Presencial", "local": "Sala 2"}'::jsonb || dados, 'observadores', (SELECT coalesce(jsonb_agg(p(x) ORDER BY o), '[]') FROM unnest(quem) WITH ORDINALITY z(x, o))) || mais) $$;
CREATE FUNCTION resp(k text, n int) RETURNS text LANGUAGE sql AS $$ SELECT coalesce(resposta, '-') FROM tarefa_pessoas WHERE tarefa_id = c(k) AND usuario_id = p(n) AND ativo $$;
-- muda o dia direto na tabela: o tempo não anda no teste
CREATE FUNCTION passou(k text, h numeric) RETURNS void LANGUAGE sql AS $$ UPDATE tarefas SET dados = dados - 'ate' || daqui(h), prazo = (daqui(h)->>'dia')::date WHERE id = c(k) $$;
CREATE FUNCTION v(k text) RETURNS int LANGUAGE sql AS $$ SELECT versao FROM tarefas WHERE id = c(k) $$;

-- ── campos de cada tipo ──
SELECT eu(3);
SELECT recusa($$SELECT nova('x', '{3}', '{"tipo": "diligencia"}')$$, 'Preencha "Para quem vai o pedido"', 'diligência pede para quem vai');
SELECT recusa($$SELECT nova('x', '{3}', '{"tipo": "diligencia", "dados": {"destinatario": "IMAC", "respondida_em": "2027-02-31"}}')$$, 'Confira a data', 'data que não existe é recusada');
SELECT nova('dil', '{4}', '{"tipo": "diligencia", "dados": {"destinatario": "  IMAC   Acre ", "documento": "", "senha": "x"}}');
SELECT ok(d('dil')->'dados' = '{"destinatario": "IMAC Acre"}', 'guarda só o que o tipo pede, limpo'), ok(jsonb_array_length(d('dil')->'campos') = 3, 'a ficha recebe os campos do tipo');
SELECT tarefa_editar(c('dil'), '{"dados": {"destinatario": "IMAC Acre", "documento": "Ofício 12/2027"}}', NULL, v('dil'));
SELECT ok(d('dil')->'historico'->0->>'texto' = 'mudou ofício, processo ou protocolo: Ofício 12/2027', 'histórico diz o campo que mudou');
SELECT tarefa_editar(c('dil'), '{"titulo": "Diligência ao IMAC"}', NULL, v('dil')), ok(d('dil')->'dados'->>'documento' = 'Ofício 12/2027', 'mudar o título não perde os campos');
SELECT tarefa_editar(c('dil'), '{"tipo": "geral"}', NULL, v('dil')), ok(d('dil')->'dados' = '{}', 'trocou de tipo: os campos do antigo saem');
SELECT recusa($$SELECT tarefa_editar(c('dil'), '{"tipo": "reuniao", "dados": {"dia": "2030-01-01", "hora": "09:00", "formato": "Presencial", "local": "Sala"}}', NULL, NULL)$$, 'não vira reunião', 'tarefa não vira reunião');

-- ── marcar ──
SELECT recusa($$SELECT reuniao('x', daqui(48) || '{"hora": "25:00"}', '{4}')$$, 'Confira a hora', 'hora inválida'),
  recusa($$SELECT reuniao('x', daqui(48) || '{"local": ""}', '{4}')$$, 'onde vai ser', 'presencial pede o local'),
  recusa($$SELECT reuniao('x', daqui(48) || '{"formato": "Pela internet"}', '{4}')$$, 'link da chamada', 'pela internet pede o link'),
  recusa($$SELECT reuniao('x', daqui(48) || '{"formato": "Dos dois jeitos", "link": "javascript:alert(1)"}', '{4}')$$, 'https://', 'link só http ou https'),
  recusa($$SELECT reuniao('x', daqui(48) || '{"formato": "Por telefone"}', '{4}')$$, 'na lista', 'formato fora da lista'),
  recusa($$SELECT reuniao('x', daqui(48) || '{"hora": "10:00", "ate": "09:00"}', '{4}')$$, 'terminar depois', 'não termina antes de começar'),
  recusa($$SELECT reuniao('x', daqui(-48), '{4}')$$, 'já passou', 'não marca em dia que passou'),
  recusa($$SELECT reuniao('x', daqui(48), '{}')$$, 'quem participa', 'precisa de alguém'),
  recusa($$SELECT reuniao('x', daqui(48), '{8}')$$, 'não tem acesso', 'participante precisa abrir o painel');
SELECT reuniao('fora', daqui(48) || '{"de_fora": "Ana, Ufac"}', '{}'), ok(d('fora')->>'vez' = 'marcada', 'só com gente de fora, vale');
SELECT reuniao('r1', daqui(48) || '{"pauta": "1. Fogo\n2. Trilhas"}', '{4,6,11,3}', '{"responsaveis": ["00000000-0000-0000-0000-000000000006"], "subtarefas": ["Nada disso"], "prazo": "2030-01-01"}');
SELECT ok((SELECT array_agg(x->>'nome') FROM jsonb_array_elements(d('r1')->'observadores') x) = ARRAY['Gilda Rocha', 'Bia Castro', 'Davi Alves'], 'técnico chama gente de qualquer setor; ele mesmo não entra na lista');
SELECT ok(d('r1')->'responsaveis'->0->>'nome' = 'Tiago Melo' AND jsonb_array_length(d('r1')->'responsaveis') = 1, 'quem marca organiza, venha o que vier da tela'),
  ok(d('r1')->>'prazo' = daqui(48)->>'dia' AND (d('r1')->>'itens')::int = 0, 'o prazo é o dia; sem subtarefas');
SELECT ok(avisos(4, 'reuniao_nova') = 1 AND avisos(6, 'reuniao_nova') = 1 AND avisos(11, 'reuniao_nova') = 1 AND avisos(3, 'reuniao_nova') = 0 AND avisos(4, 'tarefa_observador') = 0, 'cada participante é avisado uma vez');
SELECT ok((SELECT mensagem FROM notificacoes WHERE destinatario_id = p(6) AND meta->>'subtipo' = 'reuniao_nova') LIKE 'Tiago Melo chamou você. __/__/____, às %h%. Local: Sala 2. Abra e diga se você vai.', 'o aviso traz dia, hora e local');
SELECT ok(d('r1')->'reuniao' @> '{"participantes": 3, "vao": 0, "participa": false, "local": "Sala 2"}' AND NOT d('r1')->'reuniao' ? 'pauta', 'a lista leva o resumo, sem a pauta');

-- ── quem vê, quem responde ──
SELECT eu(6), ok(vez('r1') = 'sua' AND d('r1')->>'papel' = 'observador', 'participante de outro setor vê e deve a resposta');
SELECT recusa($$SELECT tarefa_responder(c('r1'), 'talvez')$$, 'se você vai', 'resposta é vou ou não vou');
SELECT tarefa_responder(c('r1'), 'vou'), ok(resp('r1', 6) = 'vou' AND vez('r1') = 'marcada' AND avisos(3, 'reuniao_resposta') = 0, 'quem vai não gera aviso');
SELECT tarefa_responder(c('r1'), 'nao_vou'), ok(vez('r1') = 'acompanha' AND avisos(3, 'reuniao_resposta') = 1, 'quem não vai avisa quem organiza');
SELECT tarefa_responder(c('r1'), 'nao_vou'), ok(avisos(3, 'reuniao_resposta') = 1, 'repetir a resposta não avisa de novo');
SELECT tarefa_responder(c('r1'), 'vou'), ok(avisos(3, 'reuniao_resposta') = 2, 'voltou a ir: avisa');
SELECT recusa($$SELECT tarefa_editar(c('r1'), '{"titulo": "Outra"}', NULL, NULL)$$, 'Quem muda', 'participante não muda a reunião');
SELECT eu(5), recusa($$SELECT tarefa_responder(c('r1'), 'vou')$$, 'fora do seu acesso', 'chefe de outro setor nem vê');
SELECT eu(2), ok(vez('r1') = 'geral', 'a chefia do setor vê'), recusa($$SELECT tarefa_responder(c('r1'), 'vou')$$, 'não está na lista', 'mas não responde por ninguém');
SELECT eu(3), recusa($$SELECT tarefa_responder(c('r1'), 'vou')$$, 'não está na lista', 'quem organiza já vai');
SELECT ok(vez('r1') = 'marcada' AND d('r1')->'reuniao' @> '{"vao": 1, "nao_vao": 0}' AND d('r1')->'observadores'->1->>'resposta' = 'vou', 'quem organiza vê as respostas');

-- ── o que não vale para reunião ──
SELECT recusa($$SELECT tarefa_situacao(c('r1'), 'entregar', 'Feito tudo')$$, 'não vale para reunião', 'reunião não se entrega'), recusa($$SELECT tarefa_situacao(c('r1'), 'comecar')$$, 'não vale para reunião', 'nem se começa'),
  recusa($$SELECT tarefa_situacao(c('r1'), 'concluir', 'Decidimos')$$, 'ainda não começou', 'não encerra antes da hora'), recusa($$SELECT tarefa_item_salvar(c('r1'), NULL, 'Levar café', NULL, NULL)$$, 'não tem subtarefa', 'sem subtarefa');
SELECT eu(7), recusa($$SELECT tarefa_tipo_salvar(x.codigo, x.nome, false) FROM tarefa_tipos x WHERE codigo <> 'reuniao' ORDER BY ordem$$, 'Pelo menos um tipo', 'não dá para ficar só com reunião');

-- ── mudar ──
SELECT eu(3), recusa($$SELECT tarefa_editar(c('r1'), jsonb_build_object('dados', d('r1')->'dados' || daqui(72)), NULL, NULL)$$, 'por que a reunião mudou', 'remarcar pede o motivo');
SELECT recusa($$SELECT tarefa_editar(c('r1'), jsonb_build_object('dados', d('r1')->'dados' || '{"hora": "07:07"}'), NULL, NULL)$$, 'por que a reunião mudou', 'só a hora, também');
SELECT tarefa_editar(c('r1'), jsonb_build_object('dados', d('r1')->'dados' || daqui(72)), 'O auditório ficou ocupado', v('r1'));
SELECT ok(resp('r1', 6) = '-' AND avisos(6, 'reuniao_mudou') = 1 AND avisos(4, 'reuniao_mudou') = 1 AND avisos(3, 'reuniao_mudou') = 0, 'remarcou: todos avisados e perguntados de novo');
SELECT ok(d('r1')->'historico'->0->>'texto' LIKE 'remarcou a reunião de % para %' AND d('r1')->'historico'->0->>'motivo' = 'O auditório ficou ocupado', 'histórico com motivo');
SELECT eu(6), tarefa_responder(c('r1'), 'vou'), eu(3);
SELECT tarefa_editar(c('r1'), jsonb_build_object('dados', d('r1')->'dados' || '{"local": "Auditório"}'), NULL, v('r1')), ok(resp('r1', 6) = 'vou' AND avisos(6, 'reuniao_mudou') = 2, 'mudou o local: avisa e mantém a resposta');
SELECT tarefa_editar(c('r1'), jsonb_build_object('dados', d('r1')->'dados' || '{"pauta": "1. Fogo"}'), NULL, v('r1')), ok(avisos(6, 'reuniao_mudou') = 2, 'mudou a pauta: não incomoda');
SELECT tarefa_editar(c('r1'), jsonb_build_object('observadores', jsonb_build_array(p(6), p(5))), NULL, v('r1'));
SELECT ok(avisos(5, 'reuniao_nova') = 1 AND avisos(6, 'reuniao_nova') = 1 AND avisos(4, 'reuniao_fora') = 1 AND avisos(11, 'reuniao_fora') = 1 AND resp('r1', 6) = 'vou', 'quem entra é chamado, quem sai fica sabendo, quem fica mantém a resposta');
SELECT eu(11), ok(d('r1') IS NULL, 'quem saiu deixa de ver'), eu(3);
SELECT recusa($$SELECT tarefa_editar(c('r1'), '{"observadores": []}', NULL, NULL)$$, 'quem participa', 'não fica sem ninguém');
SELECT tarefa_comentar(c('r1'), 'Tragam os mapas'), ok(avisos(6, 'tarefa_comentario') = 1 AND avisos(5, 'tarefa_comentario') = 1, 'o recado de quem organiza chega a quem vai');
SELECT eu(6), tarefa_comentar(c('r1'), 'Levo o mapa'), ok(avisos(3, 'tarefa_comentario') = 1 AND avisos(5, 'tarefa_comentario') = 1, 'o comentário de quem participa vai só para quem organiza');

-- ── lembretes ──
TRUNCATE notificacoes;
SELECT ok(_tarefa_lembrar() = 0, 'longe da hora, nada');
SELECT eu(5), tarefa_responder(c('r1'), 'nao_vou'), eu(0);
TRUNCATE notificacoes;
SELECT passou('r1', 23.5), ok(_tarefa_lembrar() = 1, 'faltando um dia, lembra'), ok(avisos(3, 'reuniao_lembrete') = 1 AND avisos(6, 'reuniao_lembrete') = 1 AND avisos(5, 'reuniao_lembrete') = 0, 'quem organiza e quem vai; quem disse não, não');
SELECT ok(_tarefa_lembrar() = 0, 'não repete');
SELECT passou('r1', 0.5), ok(_tarefa_lembrar() = 1 AND avisos(6, 'reuniao_lembrete') = 2, 'meia hora antes, o segundo lembrete');
SELECT ok((SELECT titulo FROM notificacoes WHERE destinatario_id = p(6) AND titulo LIKE 'Reunião daqui%') = 'Reunião daqui a pouco: Reunião r1', 'diz que é daqui a pouco');
SELECT passou('r1', -0.5), ok(_tarefa_lembrar() = 0, 'depois da hora, não lembra');
SELECT eu(3), reuniao('hoje', daqui(0.7), '{6}') WHERE (daqui(0.7)->>'dia') = _tarefa_hoje()::text;
SELECT ok(_tarefa_lembrar() = 0, 'marcada em cima da hora: o convite já é o lembrete');

-- ── encerrar e gerar ──
SELECT ok(vez('r1') = 'marcada', 'durante a reunião, segue marcada'), passou('r1', -3), ok(vez('r1') = 'sua', 'terminou: falta registrar o que foi decidido');
SELECT eu(6), recusa($$SELECT tarefa_responder(c('r1'), 'vou')$$, 'já terminou', 'não responde depois'), recusa($$SELECT tarefa_situacao(c('r1'), 'concluir', 'Decidimos')$$, 'Só quem criou', 'quem participa não encerra');
SELECT eu(3), recusa($$SELECT tarefa_situacao(c('r1'), 'concluir', '')$$, 'o que foi decidido', 'encerrar pede o que foi decidido');
TRUNCATE notificacoes;
SELECT tarefa_situacao(c('r1'), 'concluir', 'Fazer a trilha nova até março.'), ok(sit('r1') = 'concluida' AND avisos(6, 'tarefa_concluida') = 1, 'encerrou e avisou quem participou');
SELECT ok((SELECT titulo || ' ' || mensagem FROM notificacoes WHERE destinatario_id = p(6)) = 'O que foi decidido: Reunião r1 Tiago Melo encerrou a reunião. Fazer a trilha nova até março.', 'com o texto do que foi decidido');
SELECT eu(6), nova('filha', '{6}', jsonb_build_object('origem', c('r1'), 'restrita', true)), ok(d('filha')->'origem'->>'titulo' = 'Reunião r1', 'da reunião encerrada nasce tarefa, por quem participou');
SELECT ok(d('r1')->'geradas'->0->>'titulo' = 'Tarefa filha' AND d('r1')->'historico'->0->>'texto' LIKE 'criou a T-____ a partir desta', 'aparece na reunião'), ok(d('r1')::text NOT LIKE '%"texto": "criou%Tarefa filha%', 'o histórico não conta o título');
SELECT eu(3), ok(d('r1')->'geradas' = '[]', 'a restrita só aparece para quem está nela');
SELECT reuniao('volta', daqui(100), '{4}', jsonb_build_object('origem', c('dil'))), ok(d('dil')->'geradas'->0->>'tipo' = 'reuniao', 'da tarefa também nasce reunião');
SELECT eu(11), recusa($$SELECT nova('x', '{11}', jsonb_build_object('origem', c('r1')))$$, 'fora do seu acesso', 'não se liga ao que não se vê');
SELECT eu(3), tarefa_situacao(c('r1'), 'reabrir', 'Faltou um ponto'), ok(sit('r1') = 'a_fazer' AND avisos(6, 'tarefa_reaberta') = 1, 'reabrir volta a marcada e avisa');
TRUNCATE notificacoes;
SELECT tarefa_situacao(c('volta'), 'cancelar', 'Sem quórum');
SELECT ok((SELECT titulo FROM notificacoes WHERE destinatario_id = p(4)) = 'Reunião cancelada: Reunião volta', 'cancelar avisa quem ia');
SELECT ok(jsonb_array_length(tarefa_apoio()->'tipos'->0->'campos') = 0 AND EXISTS (SELECT 1 FROM jsonb_array_elements(tarefa_apoio()->'tipos') x WHERE x->>'codigo' = 'reuniao' AND jsonb_array_length(x->'campos') = 8), 'a tela recebe os campos de cada tipo');
SELECT ok((SELECT count(*) FROM jsonb_array_elements(tarefas_lista()) x WHERE x ? 'reuniao') >= 2, 'a lista traz as reuniões');
SELECT 'TUDO CERTO';
