-- Pesquisa em campo (403) e banco público (404): credencial, equipe, ida, coleta, conferência, relatório liberado.
DO $$
DECLARE p uuid; j jsonb; k jsonb; i uuid; c uuid; e uuid; u uuid := gen_random_uuid(); tk text; d uuid; r uuid; ini date := _pesq_prazo('ida_campo'); uca text := '00000000-0000-0000-0001-000000000001'; ida jsonb; col jsonb;
BEGIN
  -- leva um pedido até a autorização, com uma pessoa na equipe
  PERFORM eu(1); p := (pesq_submeter(jsonb_build_object('titulo', 'Peixes do igarapé', 'resumo', repeat('resumo do projeto ', 5), 'tipo', 'fauna', 'uc_id', uca, 'inicio', current_date + 60, 'fim', current_date + 200, 'coleta', true))->>'id')::uuid;
  PERFORM set_config('role', 'postgres', false);
  INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, funcao) VALUES (p, 'Bolsista Um', '11111111111', 'bolsista');
  UPDATE pesquisas SET etapa = 'termos', validade_autorizada = current_date + 300, pesquisador_nome = 'Pessoa Um', resultado = 'autorizada', sisbio_numero = '1-1' WHERE id = p;
  PERFORM eu(1); d := manda(p, 'termo_compromisso'); PERFORM eu(3); PERFORM pesq_documento_avaliar(d, true, null, sh('termo_compromissoa')); PERFORM pesq_emitir(p);
  k := pesq_campo(p);
  PERFORM confere(jsonb_array_length(k->'credenciais') = 2 AND k->'equipe_pendente' = 'null', 'uma credencial por pessoa');
  tk := k->'credenciais'->0->>'token'; j := buscar_credencial_por_token(tk);
  PERFORM confere(j->>'situacao' = 'valida' AND j->>'responsavel' = 'Pessoa Um' AND j::text NOT ILIKE '%11111111111%', 'QR público sem CPF');
  PERFORM eu(8); PERFORM confere(pesq_campo(p)->'credenciais'->0->>'token' IS NULL, 'quem só vê não recebe o código');
  PERFORM eu(9); PERFORM confere(pesq_campo(p) IS NULL, 'brigadista não vê');
  PERFORM recusa('SELECT * FROM pesquisa_coletas', 'permission denied'); PERFORM recusa('SELECT * FROM pesquisa_credenciais', 'permission denied');

  -- ida a campo
  ida := jsonb_build_object('pesquisa_id', p, 'inicio', ini, 'fim', ini + 3, 'local', 'Trilha norte', 'atividades', 'Coleta de peixes', 'participantes', jsonb_build_array(k->'credenciais'->0->>'id'));
  PERFORM eu(2); PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', ida), 'só o pesquisador');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', ida || jsonb_build_object('inicio', current_date + 1)), 'a partir de');
  PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', ida || '{"alojamento":true}'), '15 dias');
  PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', ida || '{"participantes":["x"]}'), 'quem vai');
  PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', ida), 'seguro de vida');
  d := manda(p, 'seguro_vida'); i := pesq_ida_pedir(ida);
  PERFORM eu(2); PERFORM confere(pesq_painel()::text ILIKE '%Responder a ida a campo%', 'a vez é do gestor da UC');
  PERFORM recusa(format('SELECT pesq_ida_responder(%L, ''confirmada'', null)', i), 'seguro de vida'); PERFORM pesq_documento_avaliar(d, true, null, sh('seguro_vidaa'));
  PERFORM recusa(format('SELECT pesq_ida_responder(%L, ''falta_termo'', '''')', i), 'motivo'); PERFORM pesq_ida_responder(i, 'falta_termo', 'Trecho com corredeira');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_ida_termo(%L)', i), 'Termo de Assunção'); PERFORM manda(p, 'termo_riscos'); PERFORM pesq_ida_termo(i);
  PERFORM eu(2); PERFORM pesq_ida_responder(i, 'confirmada', null); PERFORM recusa(format('SELECT pesq_ida_responder(%L, ''recusada'', ''mudei de ideia agora'')', i), 'mudou de situação');
  PERFORM set_config('role', 'postgres', false); PERFORM confere((SELECT count(*) = 2 FROM notificacoes n WHERE n.meta->>'ref' LIKE 'ida:%' AND n.destinatario_id::text LIKE '%02'), 'um aviso por pedido e outro com o termo');
  PERFORM confere(NOT EXISTS (SELECT 1 FROM notificacoes WHERE titulo = 'Responder a ida a campo' AND status <> 'resolvida'), 'aviso fechado');

  -- equipe: inclusão só vale depois do termo aceito
  PERFORM eu(1); e := pesq_equipe_incluir(p, '{"nome":"Estagiário Dois","cpf":"222.222.222-22","funcao":"estagiario"}');
  -- tudo aqui roda na mesma transação: o termo antigo precisa ser mesmo anterior
  PERFORM set_config('role', 'postgres', false); UPDATE pesquisa_documentos SET criado_em = now() - interval '1 hour' WHERE pesquisa_id = p AND tipo = 'termo_compromisso';
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_equipe_aceitar(%L)', e), 'Termo de Compromisso');
  PERFORM eu(1); d := manda(p, 'termo_compromisso', 'b'); PERFORM eu(3); PERFORM pesq_documento_avaliar(d, true, null, sh('termo_compromissob')); PERFORM pesq_equipe_aceitar(e);
  PERFORM confere(jsonb_array_length(pesq_campo(p)->'credenciais') = 3, 'credencial nova');
  PERFORM eu(1); PERFORM pesq_equipe_retirar(e); PERFORM confere((SELECT bool_or(x->>'situacao' = 'cancelada') FROM jsonb_array_elements(pesq_campo(p)->'credenciais') x), 'credencial cancelada na saída');

  -- pacote do app
  j := pesq_app_pacote(); PERFORM confere(jsonb_array_length(j->'minhas') = 1 AND j->'confiro' = 'null', 'pacote do pesquisador');
  PERFORM eu(2); j := pesq_app_pacote();
  PERFORM confere((SELECT bool_or(x->>'resumo' = sh(tk)) FROM jsonb_array_elements(j->'confiro') q, jsonb_array_elements(q->'credenciais') x) AND j::text NOT LIKE '%' || tk || '%', 'gestor recebe o resumo, nunca o código');

  -- entrada, coleta, reenvio, conferência
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_ida_marcar(%L, ''saida'', now(), null)', i), 'entrada');
  PERFORM pesq_ida_marcar(i, 'entrada', now(), '{"lat":-9.9,"lng":-67.8,"precisao":8}'); PERFORM pesq_ida_marcar(i, 'entrada', now() + interval '1 minute', null);
  col := jsonb_build_object('uuid', u, 'pesquisa_id', p, 'ida_id', i, 'material', 'animal', 'nome_cientifico', 'Astyanax sp.', 'coletor', 'Pessoa Um', 'coletado_em', now() + interval '1 second', 'lat', -9.87654321, 'lng', -67.81234, 'ameacada', true);
  PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col - 'nome_cientifico'), 'nome comum'); PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col - 'lat'), 'ponto');
  PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || '{"coletado_em":"2020-01-01"}'), 'data da coleta');
  c := pesq_coleta_salvar(col); PERFORM confere(pesq_coleta_salvar(col || '{"tombamento":"MZ-1"}') = c, 'reenvio não duplica');
  PERFORM eu(8); PERFORM confere(NOT (pesq_campo(p)->'coletas'->0 ? 'lat'), 'ponto de ameaçada fechado para quem só vê'); PERFORM recusa(format('SELECT pesq_coleta_conferir(%L, true, null)', c), 'não é sua');
  PERFORM eu(2); PERFORM recusa(format('SELECT pesq_coleta_conferir(%L, false, '''')', c), 'diferente'); PERFORM pesq_coleta_conferir(c, true, null);
  PERFORM eu(1); PERFORM pesq_coleta_salvar(col || '{"quantidade":99}'); PERFORM confere((pesq_campo(p)->'coletas'->0->>'quantidade')::int = 1, 'conferida não muda');
  PERFORM recusa('SELECT pesq_ocorrencias()', 'só a equipe');
  PERFORM eu(3); j := pesq_ocorrencias(); PERFORM confere((j->0->>'decimalLatitude')::numeric = -9.9 AND j->0->>'dataGeneralizations' IS NOT NULL AND j->0->>'catalogNumber' = 'MZ-1', 'ponto arredondado para o SiBBr');
  PERFORM eu(2); j := jsonb_build_object('uuid', gen_random_uuid(), 'credencial_id', k->'credenciais'->0->>'id', 'regular', false, 'em', now(), 'observacao', 'Sem a licença do SISBIO');
  PERFORM confere(pesq_abordagem(j) = pesq_abordagem(j), 'conferência em campo não duplica');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_abordagem(%L)', j), 'não é sua'); PERFORM confere(pesq_campo(p)->'abordagens' = 'null', 'pesquisador não vê a anotação do gestor');

  -- público
  PERFORM recusa(format('SELECT pesq_relatorio_liberar(%L, true)', p), 'ainda não foi aprovado');
  PERFORM set_config('role', 'postgres', false);
  j := pesquisa_banco_publico();
  PERFORM confere(j::text ILIKE '%Peixes do igarapé%' AND j::text NOT ILIKE '%Pessoa Um%' AND j::text NOT LIKE '%67.8%', 'público sem nome nem ponto');
  UPDATE pesquisa_relatorios SET status = 'aprovado', documento_id = d WHERE pesquisa_id = p AND tipo = 'final';
  PERFORM confere(pesquisa_relatorio_publico_caminho(p) IS NULL, 'relatório fechado por padrão');
  PERFORM eu(1); PERFORM pesq_relatorio_liberar(p, true); PERFORM recusa(format('SELECT pesquisa_relatorio_publico_caminho(%L)', p), 'permission denied');
  PERFORM set_config('role', 'postgres', false); PERFORM confere(pesquisa_relatorio_publico_caminho(p) IS NOT NULL, 'liberado');
  PERFORM eu(1); PERFORM pesq_relatorio_liberar(p, false); PERFORM recusa('SELECT pesq_estudo_salvar(''{}'')', 'só a equipe');
  PERFORM eu(3); PERFORM recusa('SELECT pesq_estudo_salvar(''{"titulo":"Estudo novo","autores":"Fulano","link":"javascript:1"}'')', 'http');
  PERFORM pesq_estudo_salvar(jsonb_build_object('titulo', 'Estudo novo', 'autores', 'Fulano', 'ano', 2020, 'ucs', jsonb_build_array(uca)));
  -- suspensa: credencial cai na hora
  PERFORM pesq_suspender(p, 'suspender', 'Irregularidade encontrada em campo'); PERFORM confere(buscar_credencial_por_token(tk)->>'situacao' = 'suspensa', 'QR suspenso');
  PERFORM set_config('role', 'postgres', false);
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
