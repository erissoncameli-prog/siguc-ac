-- App: cada um vê só as próprias pesquisas; a equipe entra com código e CPF (455).
-- 11 Davi e 12 Eva: contas de pesquisador que entram na equipe. 2: gestor da UC A, sem CPF guardado.
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-0000000000' || i)::uuid, i || '@t', 'x' FROM generate_series(11, 12) i;
INSERT INTO pesquisadores (user_id, nome_completo, email, cpf) VALUES ('00000000-0000-0000-0000-000000000011', 'Davi', 'davi@t', '333.333.333-33'), ('00000000-0000-0000-0000-000000000012', 'Eva', 'eva@t', '44444444444');
CREATE FUNCTION minha(p uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(CASE jsonb_typeof(pesq_app_dados()->'minhas') WHEN 'array' THEN pesq_app_dados()->'minhas' ELSE '[]' END) x WHERE x->>'id' = p::text $$;
DO $$
DECLARE p uuid; b uuid; d uuid; m1 uuid; m2 uuid; m3 uuid; m4 uuid; cod text; velho text; j jsonb; k jsonb; col jsonb; u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); i uuid; i2 uuid; f jsonb; ini date := _pesq_prazo('ida_campo');
  uca text := '00000000-0000-0000-0001-000000000001'; ped jsonb := jsonb_build_object('titulo', 'Morcegos da mata', 'resumo', repeat('resumo do projeto ', 5), 'tipo', 'fauna', 'uc_id', uca, 'inicio', current_date + 60, 'fim', current_date + 200, 'coleta', true);
BEGIN
  PERFORM eu(1); p := (pesq_submeter(ped)->>'id')::uuid; PERFORM eu(10); b := (pesq_submeter(ped || '{"titulo":"De outra pessoa"}')->>'id')::uuid;
  PERFORM set_config('role', 'postgres', false);
  INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, email, funcao) VALUES (p, 'Davi Souza', '33333333333', 'davi@t', 'bolsista') RETURNING id INTO m1;
  INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, email, funcao) VALUES (p, 'Eva Lima', '444.444.444-44', 'eva@t', 'mestrando') RETURNING id INTO m2;
  INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, email, funcao) VALUES (p, 'Servidor Dois', '55555555555', '2@t', 'auxiliar') RETURNING id INTO m3;

  -- o responsável vê desde o envio, só as dele
  PERFORM eu(1); j := minha(p);
  PERFORM confere(j->>'etapa' = 'submetida' AND j->>'papel' = 'responsavel' AND j->'campo' = 'null' AND j->>'acompanhar' IS NOT NULL AND jsonb_array_length(j->'equipe') = 3, 'aparece antes da autorização');
  PERFORM confere(j->'sema' = '["Conferir os documentos"]', 'diz o que a SEMA está fazendo');
  PERFORM confere(minha(b) IS NULL, 'pesquisa de outro não aparece');
  PERFORM confere(pesq_app_dados()::text !~ '33333333333|444\.444|davi@t', 'sem CPF nem e-mail da equipe');
  PERFORM eu(11); PERFORM confere(pesq_app_dados()->'minhas' = 'null' AND NOT (pesq_app_dados()->>'confere')::boolean, 'antes do convite não vê nada');

  -- convite: só o responsável chama; código de uma vez só, com o CPF certo
  PERFORM recusa(format('SELECT pesq_equipe_convidar(%L)', m1), 'só o pesquisador responsável'); PERFORM eu(3); PERFORM recusa(format('SELECT pesq_equipe_convidar(%L)', m1), 'só o pesquisador responsável');
  PERFORM eu(1); velho := pesq_equipe_convidar(m1)->>'codigo'; j := pesq_equipe_convidar(m1); cod := j->>'codigo';
  PERFORM confere(cod ~ '^[2-9A-HJ-NP-Z]{8}$' AND cod <> velho AND (j->>'expira_em')::timestamptz > now() + interval '6 days', 'código de 8 letras e números, vale 7 dias');
  PERFORM recusa('SELECT * FROM pesquisa_equipe_convites', 'permission denied');
  PERFORM set_config('role', 'postgres', false); PERFORM confere(NOT EXISTS (SELECT 1 FROM pesquisa_equipe_convites c WHERE c::text LIKE '%' || cod || '%'), 'o código não fica escrito no banco');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_equipe_entrar(%L)', cod), 'você é o responsável');
  PERFORM eu(11); PERFORM recusa(format('SELECT pesq_equipe_entrar(%L)', velho), 'errado, já usado ou vencido'); PERFORM recusa('SELECT pesq_equipe_entrar(null)', 'errado');
  PERFORM eu(12); PERFORM recusa(format('SELECT pesq_equipe_entrar(%L)', cod), 'não é o que está na equipe'); PERFORM recusa(format('SELECT pesq_equipe_entrar(%L, %L)', cod, '33333333333'), 'não é o que está na equipe');
  PERFORM eu(9); PERFORM recusa(format('SELECT pesq_equipe_entrar(%L)', cod), 'digite o seu CPF');
  PERFORM eu(11); j := pesq_equipe_entrar(lower(left(cod, 4)) || ' - ' || right(cod, 4)); PERFORM confere(j->>'pesquisa_id' = p::text, 'entra com espaço, traço e minúscula');
  PERFORM recusa(format('SELECT pesq_equipe_entrar(%L)', cod), 'já usado');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_equipe_convidar(%L)', m1), 'já entrou'); PERFORM confere(minha(p)->'equipe'->0->>'entrou' = 'true' AND minha(p)->'equipe'->1->>'entrou' = 'false', 'o responsável vê quem entrou');

  -- a equipe vê a situação, e não o que é só do responsável
  PERFORM eu(11); j := minha(p);
  PERFORM confere(j->>'papel' = 'equipe' AND j->>'etapa' = 'submetida' AND NOT j ? 'acompanhar' AND NOT j ? 'complementacao_motivo' AND (j->'equipe'->0->>'eu')::boolean, 'situação para a equipe');
  PERFORM confere(pesq_detalhe(p) IS NULL AND NOT pesquisa_pode(p, 'ver') AND NOT pesquisa_pode(p, 'enviar'), 'sem documentos nem pareceres');
  PERFORM confere(NOT pesquisa_arquivo_pode(p || '/proposta_a.pdf', 'ver') AND NOT pesquisa_arquivo_pode(p || '/proposta_a.pdf', 'enviar') AND NOT pesquisa_arquivo_pode(ft(p, u, 'x')->>'caminho', 'enviar'), 'nem arquivos, nem foto antes da autorização');
  PERFORM recusa(format('SELECT pesq_ida_pedir(%L)', jsonb_build_object('pesquisa_id', p)), 'pesquisa:'); PERFORM recusa(format('SELECT pesq_equipe_retirar(%L)', m2), 'pesquisa:');
  PERFORM confere(pesq_app_pacote()->'minhas' = 'null', 'app antigo não recebe o que não sabe mostrar');

  -- servidor da SEMA na equipe: deixa de conferir e de dar parecer nesta pesquisa
  PERFORM eu(3); PERFORM confere((SELECT bool_or(x->>'nome' = 'Pessoa 02') FROM jsonb_array_elements(pesq_detalhe(p)->'vez') x), 'antes a vez era do gestor da UC');
  PERFORM eu(1); cod := pesq_equipe_convidar(m3)->>'codigo'; PERFORM eu(2); PERFORM pesq_equipe_entrar(cod, '555.555.555-55');
  PERFORM confere(minha(p)->>'papel' = 'equipe' AND NOT (pesq_detalhe(p)->'posso'->>'conferir')::boolean AND NOT (pesq_detalhe(p)->'posso'->>'parecer_uc')::boolean, 'quem participa não confere nem dá parecer');
  PERFORM eu(3); PERFORM confere((pesq_detalhe(p)->'posso'->>'parecer_uc')::boolean AND NOT (SELECT bool_or(x->>'nome' = 'Pessoa 02') FROM jsonb_array_elements(pesq_detalhe(p)->'vez') x), 'o parecer passa para a chefia');
  PERFORM recusa(format('SELECT pesq_designar(%L, ''uc'', %L)', p, '00000000-0000-0000-0000-000000000002'), 'quem participa');
  PERFORM eu(1); PERFORM pesq_equipe_desligar(m3); PERFORM eu(2); PERFORM confere(minha(p) IS NULL AND (pesq_detalhe(p)->'posso'->>'conferir')::boolean, 'desligado, volta a conferir');

  -- autorização: cada um com a própria credencial
  PERFORM set_config('role', 'postgres', false);
  UPDATE pesquisas SET etapa = 'termos', validade_autorizada = current_date + 300, pesquisador_nome = 'Pessoa Um', resultado = 'autorizada', sisbio_numero = '1-1' WHERE id = p;
  PERFORM eu(1); PERFORM confere(minha(p)->'exigidos'->0->>'situacao' = 'falta', 'o termo que falta');
  d := manda(p, 'termo_compromisso'); PERFORM eu(3); PERFORM pesq_documento_avaliar(d, true, null, sh('termo_compromissoa')); PERFORM pesq_emitir(p);
  PERFORM eu(11); k := minha(p)->'campo'->'credenciais';
  PERFORM confere(jsonb_array_length(k) = 4 AND (SELECT count(*) = 1 AND bool_and(x->>'nome' = 'Davi Souza' AND (x->>'minha')::boolean) FROM jsonb_array_elements(k) x WHERE x->>'token' IS NOT NULL), 'só o QR da própria credencial');
  PERFORM confere(minha(p)->'campo'->'abordagens' = 'null', 'sem a conferência do gestor');
  PERFORM eu(1); PERFORM confere((SELECT count(*) = 4 FROM jsonb_array_elements(minha(p)->'campo'->'credenciais') x WHERE x->>'token' IS NOT NULL), 'o responsável tem as da equipe'); PERFORM confere((SELECT count(*) > 0 FROM jsonb_array_elements(pesq_app_pacote()->'minhas') x WHERE x->>'id' = p::text), 'app antigo segue funcionando');

  -- ida a campo: marca quem está nela
  PERFORM set_config('role', 'postgres', false);
  INSERT INTO pesquisa_idas (pesquisa_id, inicio, fim, local, atividades, participantes, situacao) SELECT p, current_date, current_date + 1, 'Trilha', 'Captura', array_agg(c.id), 'confirmada' FROM pesquisa_credenciais c WHERE c.equipe_id = m1 RETURNING id INTO i;
  INSERT INTO pesquisa_idas (pesquisa_id, inicio, fim, local, atividades, participantes, situacao) SELECT p, current_date, current_date + 1, 'Lago', 'Captura', array_agg(c.id), 'confirmada' FROM pesquisa_credenciais c WHERE c.equipe_id = m2 RETURNING id INTO i2;
  PERFORM eu(11); PERFORM pesq_ida_marcar(i, 'entrada', now(), null); PERFORM recusa(format('SELECT pesq_ida_marcar(%L, ''entrada'', now(), null)', i2), 'não está nesta ida'); PERFORM recusa(format('SELECT pesq_ida_cancelar(%L, ''mudou o tempo'')', i2), 'pesquisa:');
  PERFORM eu(1); PERFORM pesq_ida_marcar(i2, 'entrada', now(), null);

  -- coleta: a equipe registra, vê a dos colegas e corrige só a dela
  col := jsonb_build_object('pesquisa_id', p, 'material', 'animal', 'nome_comum', 'Morcego', 'coletor', 'Davi', 'coletado_em', now() + interval '1 second', 'lat', -9.9, 'lng', -67.8, 'quantidade', 1, 'ameacada', true);
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u2, 'coletor', 'Pessoa Um'));
  PERFORM eu(11); PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u)); PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u));
  k := minha(p)->'campo'->'coletas';
  PERFORM confere(jsonb_array_length(k) = 2 AND (SELECT bool_and(x ? 'lat') AND count(*) FILTER (WHERE (x->>'minha')::boolean) = 1 FROM jsonb_array_elements(k) x), 'vê as duas, com o ponto, e sabe qual é a dela');
  PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('uuid', u2, 'correcao', gen_random_uuid(), 'quantidade', 5)), 'só quem registrou'); PERFORM recusa(format('SELECT pesq_coleta_retirar(%L, ''repetida'')', u2), 'só quem registrou');
  PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u, 'correcao', gen_random_uuid(), 'quantidade', 2));
  f := ft(p, u, 'm1'); PERFORM confere(pesquisa_arquivo_pode(f->>'caminho', 'enviar') AND pesquisa_arquivo_pode(f->>'caminho', 'ver') AND NOT pesquisa_arquivo_pode(ft(b, u, 'm1')->>'caminho', 'ver'), 'foto: envia e abre as da própria pesquisa');
  PERFORM sobe(f->>'caminho'); PERFORM pesq_coleta_foto(f); f := ft(p, u2, 'm2'); PERFORM sobe(f->>'caminho'); PERFORM recusa(format('SELECT pesq_coleta_foto(%L)', f), 'só quem registrou');
  PERFORM recusa(format('SELECT pesq_coleta_conferir(%L, true, null)', k->0->>'id'), 'pesquisa:');
  PERFORM eu(1); PERFORM pesq_coleta_salvar(col || jsonb_build_object('uuid', u, 'correcao', gen_random_uuid(), 'quantidade', 3)); PERFORM confere(true, 'o responsável corrige a da equipe');
  PERFORM pesq_coleta_foto(f);

  -- quem entra depois: só registra quando a SEMA aceita
  m4 := pesq_equipe_incluir(p, '{"nome":"Eva Tardia","cpf":"444.444.444-44","funcao":"auxiliar"}'); PERFORM pesq_equipe_retirar(m2); cod := pesq_equipe_convidar(m4)->>'codigo';
  PERFORM recusa(format('SELECT pesq_equipe_convidar(%L)', m2), 'só o pesquisador'); PERFORM eu(12); PERFORM pesq_equipe_entrar(cod);
  PERFORM confere(minha(p)->'equipe' @> '[{"eu":true,"aceita":false}]', 'vê que falta a SEMA aceitar'); PERFORM recusa(format('SELECT pesq_coleta_salvar(%L)', col || jsonb_build_object('uuid', u3)), 'ainda não aceitou');
  PERFORM confere(NOT pesquisa_arquivo_pode(ft(p, u3, 'z')->>'caminho', 'enviar'), 'nem foto');

  -- conferir credencial em campo: gestor da UC e quem analisa; os outros do DEUC e o administrador, não
  PERFORM eu(2); PERFORM confere((SELECT bool_or(x->>'id' = p::text) FROM jsonb_array_elements(pesq_app_dados()->'confiro') x) AND (pesq_app_dados()->>'confere')::boolean, 'gestor da UC');
  PERFORM eu(3); PERFORM confere((SELECT bool_or(x->>'id' = p::text) FROM jsonb_array_elements(pesq_app_dados()->'confiro') x), 'sem analista, a chefia da DEUC analisa');
  PERFORM eu(7); PERFORM confere(pesq_app_dados()->'confiro' = 'null' AND NOT (pesq_app_dados()->>'confere')::boolean, 'administrador não vê no app');
  PERFORM set_config('role', 'postgres', false); col := jsonb_build_object('uuid', gen_random_uuid(), 'credencial_id', (SELECT id FROM pesquisa_credenciais WHERE equipe_id = m1), 'regular', true, 'em', now());
  PERFORM eu(7); PERFORM recusa(format('SELECT pesq_abordagem(%L)', col), 'não é sua'); PERFORM eu(2); PERFORM confere(pesq_abordagem(col) IS NOT NULL, 'o gestor registra');
  PERFORM eu(10); PERFORM confere((pesq_app_dados()->>'confere')::boolean AND pesq_app_dados()->'confiro' = 'null', 'gestor de outra UC: a parte de conferir aparece, vazia');

  -- saiu da equipe: some do app na hora
  PERFORM eu(1); PERFORM pesq_equipe_retirar(m1); PERFORM eu(11); PERFORM confere(minha(p) IS NULL AND pesq_campo(p) IS NULL, 'fora da equipe não vê mais'); PERFORM recusa(format('SELECT pesq_ida_marcar(%L, ''saida'', now(), null)', i), 'pesquisa:');
  -- encerrada: aparece por um ano, sem os dados de campo
  PERFORM set_config('role', 'postgres', false); UPDATE pesquisas SET etapa = 'encerrada', etapa_desde = now() WHERE id = p; PERFORM eu(12); PERFORM confere(minha(p)->'campo' = 'null', 'encerrada aparece'); PERFORM eu(1); PERFORM recusa(format('SELECT pesq_equipe_convidar(%L)', m4), 'fechado');
  PERFORM set_config('role', 'postgres', false); UPDATE pesquisas SET etapa_desde = now() - interval '2 years' WHERE id = p; PERFORM eu(1); PERFORM confere(minha(p) IS NULL, 'depois de um ano, sai do aparelho');
  PERFORM set_config('role', 'postgres', false);
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
