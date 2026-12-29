-- Migration 452: comunicados. Usa as peças do 10.  Pessoas: ver 05_pessoas.sql.
\set ON_ERROR_STOP 1
TRUNCATE notificacoes;
CREATE FUNCTION setor(s text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM unidades_organizacionais WHERE sigla = s $$;
CREATE FUNCTION com(k text, mais jsonb) RETURNS void LANGUAGE sql AS $$ INSERT INTO t SELECT k, comunicado_salvar(NULL, jsonb_build_object('titulo', 'Aviso ' || k, 'texto', 'Texto do aviso ' || k) || mais) $$;
CREATE FUNCTION a(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN comunicado_abrir(c(k)); END $$;
CREATE FUNCTION lista(k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(comunicados_lista()->'lista') x WHERE x->>'id' = c(k)::text $$;
CREATE FUNCTION recebeu(k text) RETURNS int[] LANGUAGE sql AS $$ SELECT coalesce(array_agg(right(usuario_id::text, 2)::int ORDER BY usuario_id), '{}') FROM comunicado_pessoas WHERE comunicado_id = c(k) $$;

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^comunicado' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?comunicado' AND has_function_privilege('anon', oid, 'EXECUTE')), 'visitante não executa nada');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '\_comunicado\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas fechadas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?comunicado' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
END $$;

-- ── quem envia, para quem ──
SELECT eu(3), ok(NOT (comunicados_lista()->>'envia')::boolean, 'técnico não envia'), recusa($$SELECT com('x', jsonb_build_object('setores', jsonb_build_array(setor('DEUC'))))$$, 'chefia do setor ou o Super Admin', 'nem pela porta dos fundos');
SELECT eu(4), ok(NOT (comunicados_lista()->>'envia')::boolean, 'gestor de UC não é chefia de setor');
SELECT eu(2), ok((SELECT array_agg(x->>'sigla') FROM jsonb_array_elements(comunicados_lista()->'setores') x) = ARRAY['DEUC'] AND NOT (comunicados_lista()->>'todos')::boolean, 'a chefe do DEUC envia ao DEUC');
SELECT recusa($$SELECT com('x', jsonb_build_object('setores', jsonb_build_array(setor('DEBIO'))))$$, 'só para o seu setor', 'não a outro departamento'), recusa($$SELECT com('x', jsonb_build_object('pessoas', jsonb_build_array(p(6))))$$, 'só para o seu setor', 'nem a uma pessoa de lá'),
  recusa($$SELECT com('x', '{"todos": true}')$$, 'Só o Super Admin', 'nem a todos'), recusa($$SELECT com('x', '{}')$$, 'para quem vai', 'precisa de alguém');
SELECT com('deuc', jsonb_build_object('setores', jsonb_build_array(setor('DEUC')))), ok(a('deuc') @> '{"situacao": "rascunho", "vai_para": 2}', 'rascunho diz para quantos vai');
SELECT eu(3), ok(a('deuc') IS NULL AND lista('deuc') IS NULL, 'rascunho só o autor vê'), eu(7), ok(a('deuc') IS NULL, 'nem o Super Admin');
SELECT eu(2), ok(comunicado_enviar(c('deuc')) = 2, 'enviado'), ok(recebeu('deuc') = '{3,4}', 'chega ao setor, núcleos juntos; sem a autora, sem quem não tem acesso, sem conta desativada');
SELECT ok(avisos(3, 'comunicado_novo') = 1 AND (SELECT meta->>'comunicado_id' FROM notificacoes WHERE destinatario_id = p(3)) = c('deuc')::text, 'aviso no sino, com o endereço');
SELECT recusa($$SELECT comunicado_salvar(c('deuc'), '{"titulo": "Outro", "texto": "Outro texto aqui"}')$$, 'não muda', 'enviado não muda'), recusa($$SELECT comunicado_mudar(c('deuc'), 'descartar')$$, 'não muda', 'nem se descarta');

-- ── ciência ──
SELECT eu(3), ok(lista('deuc') @> '{"recebi": true, "ciente_em": null}' AND NOT lista('deuc') ? 'cientes', 'quem recebe vê o dele, sem a conta dos outros');
SELECT ok(a('deuc')->>'texto' = 'Texto do aviso deuc' AND NOT a('deuc') ? 'pessoas', 'lê o texto, não a lista de quem leu');
SELECT eu(2), ok(a('deuc')->'pessoas'->1 @> '{"nome": "Tiago Melo", "ciente_em": null}' AND a('deuc')->'pessoas'->1->>'lido_em' IS NOT NULL, 'quem enviou vê que ele leu e não confirmou');
SELECT eu(3), comunicado_ciente(c('deuc')), comunicado_ciente(c('deuc')), eu(2), ok(lista('deuc') @> '{"n": 2, "cientes": 1}', 'ciente, uma vez só');
SELECT eu(6), ok(a('deuc') IS NULL, 'quem não recebeu não abre'), recusa($$SELECT comunicado_ciente(c('deuc'))$$, 'não é para você', 'nem confirma');
SELECT eu(3), recusa($$SELECT comunicado_lembrar(c('deuc'))$$, 'Só quem enviou', 'quem recebe não lembra os outros');
SELECT eu(2), ok(comunicado_lembrar(c('deuc')) = 1, 'lembra quem falta'), ok(avisos(4, 'comunicado_lembrete') = 1 AND avisos(3, 'comunicado_lembrete') = 0, 'só quem falta'), recusa($$SELECT comunicado_lembrar(c('deuc'))$$, 'menos de 1 hora', 'uma vez por hora');
SELECT eu(7), ok(lista('deuc') @> '{"recebi": false, "n": 2}' AND jsonb_array_length(a('deuc')->'pessoas') = 2, 'o Super Admin acompanha');
UPDATE comunicados SET lembrado_em = NULL; SELECT eu(4), comunicado_ciente(c('deuc')), eu(2), recusa($$SELECT comunicado_lembrar(c('deuc'))$$, 'já confirmaram', 'todos cientes: nada a lembrar');

-- ── diretora, todos, agendar ──
SELECT eu(1), com('dima', jsonb_build_object('setores', jsonb_build_array(setor('DEUC'), setor('DEBIO')), 'pessoas', jsonb_build_array(p(2)))), ok(comunicado_enviar(c('dima')) > 0 AND recebeu('dima') = '{2,3,4,5,6}', 'a diretora envia aos departamentos abaixo dela');
SELECT eu(7), com('todos', '{"todos": true}'), ok(comunicado_enviar(c('todos')) = 9 AND recebeu('todos') = '{1,2,3,4,5,6,10,11,12}', 'o Super Admin, a todos, até a quem não tem setor');
SELECT eu(2), com('ag', jsonb_build_object('setores', jsonb_build_array(setor('DEUC')))), recusa($$SELECT comunicado_enviar(c('ag'), now() + interval '1 minute')$$, '5 minutos', 'agendar em cima da hora'), recusa($$SELECT comunicado_enviar(c('ag'), now() + interval '100 days')$$, '90 dias', 'longe demais');
SELECT ok(comunicado_enviar(c('ag'), now() + interval '1 day') = 0 AND lista('ag')->>'situacao' = 'agendado', 'agendado'), ok(_comunicado_rotina() = 0, 'antes da hora, nada');
SELECT comunicado_salvar(c('ag'), jsonb_build_object('titulo', 'Aviso corrigido', 'texto', 'Texto corrigido', 'setores', jsonb_build_array(setor('DEUC')))), ok(lista('ag') @> '{"situacao": "agendado", "titulo": "Aviso corrigido"}', 'agendado ainda se corrige');
SELECT comunicado_mudar(c('ag'), 'voltar'), ok(lista('ag')->>'situacao' = 'rascunho', 'desagendar'), comunicado_enviar(c('ag'), now() + interval '1 day');
UPDATE comunicados SET enviar_em = now() - interval '1 minute' WHERE id = c('ag');
SELECT ok(_comunicado_rotina() = 1 AND _comunicado_rotina() = 0 AND recebeu('ag') = '{3,4}', 'na hora, sai uma vez');
SELECT com('perdeu', jsonb_build_object('setores', jsonb_build_array(setor('DEUC')))), comunicado_enviar(c('perdeu'), now() + interval '1 day');
UPDATE comunicados SET enviar_em = now() - interval '1 minute' WHERE id = c('perdeu'); UPDATE cargo_ocupacoes SET data_fim = _tarefa_hoje() - 1 WHERE usuario_id = p(2);
SELECT ok(_comunicado_rotina() = 0 AND recebeu('perdeu') = '{}' AND lista('perdeu')->>'situacao' = 'rascunho', 'deixou a chefia: o agendado não sai');
UPDATE cargo_ocupacoes SET data_fim = NULL WHERE usuario_id = p(2);
SELECT comunicado_mudar(c('perdeu'), 'descartar'), ok(lista('perdeu') IS NULL, 'descartar tira da lista');

-- ── retificar e arquivos ──
SELECT com('ret', jsonb_build_object('retifica', c('deuc'), 'setores', jsonb_build_array(setor('DEUC')))), ok(lista('deuc')->'retificado_por' = 'null', 'o rascunho da retificação não aparece ainda');
INSERT INTO storage.objects (bucket_id, name) VALUES ('tarefas-anexos', c('ret') || '/00000000-0000-0000-0000-00000000aaaa.pdf');
CREATE FUNCTION arq(ac text) RETURNS boolean LANGUAGE sql AS $$ SELECT tarefa_arquivo_pode(c('ret') || '/00000000-0000-0000-0000-00000000aaaa.pdf', ac) $$;
SELECT ok(arq('enviar') AND arq('ler'), 'o autor põe arquivo no rascunho'), comunicado_anexar(c('ret'), c('ret') || '/00000000-0000-0000-0000-00000000aaaa.pdf', 'Portaria.pdf');
SELECT eu(3), ok(NOT arq('ler') AND NOT arq('enviar'), 'quem ainda não recebeu não lê o arquivo'), eu(2), comunicado_enviar(c('ret'));
SELECT ok(NOT arq('enviar'), 'depois de enviado, ninguém acrescenta'), recusa($$SELECT comunicado_anexo_tirar((SELECT id FROM comunicado_anexos LIMIT 1))$$, 'não muda', 'nem tira');
SELECT eu(3), ok(arq('ler') AND a('ret')->'anexos'->0->>'nome' = 'Portaria.pdf', 'quem recebeu lê'), ok(lista('deuc')->'retificado_por'->>'titulo' = 'Aviso ret' AND lista('ret')->'retifica'->>'titulo' = 'Aviso deuc', 'um aponta para o outro');
SELECT ok((SELECT titulo FROM notificacoes WHERE destinatario_id = p(3) AND meta->>'comunicado_id' = c('ret')::text) = 'Retificação: Aviso ret', 'o aviso diz que é retificação');
SELECT eu(6), ok(NOT arq('ler'), 'quem não recebeu não lê o arquivo'), eu(1), recusa($$SELECT com('x', jsonb_build_object('retifica', c('deuc'), 'setores', jsonb_build_array(setor('DEUC'))))$$, 'Só quem enviou', 'só o autor retifica');
SELECT eu(3), ok(tarefa_arquivo_pode(c('eu') || '/00000000-0000-0000-0000-00000000bbbb.pdf', 'enviar'), 'os arquivos das tarefas seguem iguais');
SELECT 'TUDO CERTO';
