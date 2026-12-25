-- Fluxo inteiro pela norma, do envio ao encerramento, com as recusas de cada passo.
CREATE TABLE t_ok (n int); INSERT INTO t_ok VALUES (0); GRANT ALL ON t_ok TO authenticated;
CREATE FUNCTION eu(n int) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('role', 'postgres', false); PERFORM set_config('t.uid', '00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'), false); PERFORM set_config('role', 'authenticated', false); END $$;
CREATE FUNCTION recusa(q text, trecho text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT ILIKE '%' || trecho || '%' THEN RAISE EXCEPTION 'erro errado em %: %', q, SQLERRM; END IF; UPDATE t_ok SET n = n + 1; RETURN; END;
  RAISE EXCEPTION 'DEVERIA RECUSAR: %', q;
END $$;
CREATE FUNCTION confere(c boolean, o_que text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', o_que; END IF; UPDATE t_ok SET n = n + 1; END $$;
CREATE FUNCTION manda(p uuid, tp text, k text DEFAULT 'a') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r text := current_setting('role'); c text := p || '/' || tp || '_' || k || '.pdf'; v uuid;
BEGIN
  PERFORM set_config('role', 'postgres', false); INSERT INTO storage.objects VALUES ('pesquisa-documentos', c, '{"size":10,"mimetype":"application/pdf"}'); PERFORM set_config('role', r, false);
  RETURN pesq_documento_registrar(jsonb_build_object('pesquisa_id', p, 'tipo', tp, 'caminho', c, 'nome', tp || '.pdf', 'sha256', encode(sha256((tp || k)::bytea), 'hex')));
END $$;
CREATE FUNCTION sh(t text) RETURNS text LANGUAGE sql AS $$ SELECT encode(sha256(t::bytea), 'hex') $$;
CREATE FUNCTION crit() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_object_agg(k, 'adequado') FROM unnest(ARRAY['oportunidade','exequibilidade','originalidade','metodos','categoria_uc','plano_manejo','impactos']) k $$;
CREATE FUNCTION par(st text, conc text DEFAULT 'favoravel') RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('setor', st, 'conclusao', conc, 'criterios', crit(), 'texto', repeat('Texto do parecer. ', 5), 'condicionantes', 'Condição') $$;

DO $$
DECLARE p uuid; d1 uuid; d2 uuid; d3 uuid; d4 uuid; r uuid; j jsonb; uca text := '00000000-0000-0000-0001-000000000001'; base jsonb;
BEGIN
  base := jsonb_build_object('titulo', 'Aves da várzea', 'resumo', repeat('resumo do projeto ', 5), 'tipo', 'fauna', 'uc_id', uca, 'inicio', current_date + 60, 'fim', current_date + 200, 'coleta', true);
  PERFORM eu(1);
  PERFORM recusa(format('SELECT pesq_submeter(%L)', base - 'uc_id'), 'escolha a UC');
  p := (pesq_submeter(base)->>'id')::uuid;
  d1 := manda(p, 'oficio'); d2 := manda(p, 'formulario'); d3 := manda(p, 'proposta');
  PERFORM recusa(format('SELECT manda(%L, %L)', p, 'termo_compromisso'), 'nesta etapa');
  PERFORM recusa(format('SELECT manda(%L, %L)', p, 'oficio'), 'já foi registrado');
  j := pesq_detalhe(p);
  PERFORM confere((SELECT count(*) = 4 FROM jsonb_array_elements(j->'exigidos')), 'quatro exigidos com coleta');
  PERFORM confere(j->'posso' = '{}', 'pesquisador sem poderes');
  PERFORM recusa(format('SELECT pesq_documento_avaliar(%L, true, null, %L)', d1, sh('oficioa')), 'não é sua');
  PERFORM recusa(format('SELECT _pesq_mudar(%L, ''em_campo'', ''x'', null)', p), 'permission denied');
  PERFORM recusa('SELECT * FROM pesquisa_pareceres', 'permission denied');
  PERFORM recusa('SELECT * FROM pesquisa_senha_tentativas', 'permission denied');

  -- quem vê: brigadista não; técnico vê sem dado pessoal
  PERFORM eu(9); PERFORM confere(pesq_detalhe(p) IS NULL, 'brigadista não vê'); PERFORM confere(pesq_painel() = '[]', 'painel vazio');
  PERFORM eu(8); j := pesq_detalhe(p);
  PERFORM confere(j->'pesquisa'->>'pesquisador_cpf' IS NULL AND (SELECT bool_and(x->>'caminho' IS NULL) FROM jsonb_array_elements(j->'documentos') x WHERE x->>'tipo' = 'formulario'), 'técnico sem dado pessoal');
  PERFORM confere(NOT pesquisa_arquivo_pode(p || '/formulario_a.pdf', 'ver') AND pesquisa_arquivo_pode(p || '/proposta_a.pdf', 'ver'), 'arquivo pessoal fechado');
  PERFORM recusa(format('SELECT pesq_conferencia_concluir(%L, null)', p), 'não é sua');

  -- conferência pelo gestor da UC
  PERFORM eu(2);
  PERFORM confere(jsonb_array_length(pesq_painel()) = 1 AND pesq_painel()->0->'vez'->0->>'tarefa' = 'Conferir os documentos', 'é a minha vez');
  PERFORM recusa(format('SELECT pesq_documento_avaliar(%L, true, null, %L)', d1, sh('outro')), 'diferente');
  PERFORM recusa(format('SELECT pesq_documento_avaliar(%L, false, ''x'', %L)', d1, sh('oficioa')), 'motivo');
  PERFORM pesq_documento_avaliar(d1, true, null, sh('oficioa')); PERFORM pesq_documento_avaliar(d2, true, null, sh('formularioa'));
  PERFORM pesq_documento_avaliar(d3, false, 'Falta o cronograma', sh('propostaa'));
  PERFORM recusa(format('SELECT pesq_conferencia_concluir(%L, null)', p), 'ainda não dá');
  PERFORM pesq_pedir_complemento(p, null);
  PERFORM confere((pesq_detalhe(p)->'pesquisa'->>'complementacao_motivo') ILIKE '%Projeto de pesquisa (recusado)%SISBIO (falta%', 'lista da pendência');
  PERFORM confere(pesq_painel()->0->'vez' = 'null', 'a vez é do pesquisador');
  PERFORM eu(1);
  PERFORM recusa(format('SELECT pesq_responder_complemento(%L, null)', p), 'ainda falta');
  d3 := manda(p, 'proposta', 'b'); d4 := manda(p, 'sisbio');
  PERFORM confere((SELECT count(*) = 2 AND max((x->>'versao')::int) = 2 FROM jsonb_array_elements(pesq_detalhe(p)->'documentos') x WHERE x->>'tipo' = 'proposta'), 'duas versões guardadas');
  PERFORM pesq_responder_complemento(p, 'Pronto');
  PERFORM eu(2);
  PERFORM recusa(format('SELECT pesq_conferencia_concluir(%L, null)', p), 'sem conferir');
  PERFORM pesq_documento_avaliar(d3, true, null, sh('propostab')); PERFORM pesq_documento_avaliar(d4, true, null, sh('sisbioa'));
  PERFORM pesq_conferencia_concluir(p, 'Tudo certo');

  -- pareceres
  PERFORM recusa(format('SELECT pesq_parecer(%L, %L, ''certa2'')', p, par('biodiversidade')), 'não é sua');
  PERFORM recusa(format('SELECT pesq_parecer(%L, %L, ''certa2'')', p, par('uc') - 'criterios'), 'critérios');
  PERFORM confere((pesq_parecer(p, par('uc'), 'errada')->>'ok')::boolean = false, 'senha errada');
  PERFORM confere((pesq_parecer(p, par('uc'), 'certa2')->>'ok')::boolean, 'parecer da UC');
  PERFORM recusa(format('SELECT pesq_parecer(%L, %L, ''certa2'')', p, par('uc')), 'pessoa diferente');
  PERFORM eu(4); j := pesq_detalhe(p);
  PERFORM confere((j->'pareceres'->0->>'aberto')::boolean = false AND NOT j->'pareceres'->0 ? 'texto', 'um não vê o do outro');
  -- a chefia designa outra pessoa; depois disso o titular deixa de ser o parecerista
  PERFORM recusa(format('SELECT pesq_designar(%L, ''uc'', %L)', p, '00000000-0000-0000-0000-000000000008'), 'não é sua');
  PERFORM pesq_designar(p, 'biodiversidade', '00000000-0000-0000-0000-000000000008');
  PERFORM recusa(format('SELECT pesq_parecer(%L, %L, ''certa4'')', p, par('biodiversidade')), 'não é sua');
  -- projeto trocado no meio dos pareceres anula o que já foi dado
  PERFORM eu(8); PERFORM pesq_pedir_complemento(p, 'Trocar a metodologia');
  PERFORM eu(1); d3 := manda(p, 'proposta', 'c'); PERFORM pesq_responder_complemento(p, null);
  PERFORM eu(8); PERFORM recusa(format('SELECT pesq_parecer(%L, %L, ''certa8'')', p, par('biodiversidade')), 'sem conferir');
  PERFORM eu(3); PERFORM pesq_documento_avaliar(d3, true, null, sh('propostac'));
  PERFORM eu(8); PERFORM confere((pesq_parecer(p, par('biodiversidade', 'contrario'), 'certa8')->>'concluido')::boolean = false, 'o da UC precisa ser refeito');
  PERFORM eu(2); PERFORM confere((pesq_parecer(p, par('uc'), 'certa2')->>'concluido')::boolean, 'dois pareceres');
  PERFORM confere(pesq_detalhe(p)->'pesquisa'->>'etapa' = 'decisao', 'foi para a decisão');

  -- decisão: só a Diretoria, nem o super_admin; o Secretário só é informado
  PERFORM eu(7); PERFORM recusa(format('SELECT pesq_decidir(%L, ''{"autoriza":true}'', ''certa7'')', p), 'não é sua');
  PERFORM eu(6); PERFORM recusa(format('SELECT pesq_decidir(%L, ''{"autoriza":true}'', ''certa6'')', p), 'não é sua');
  PERFORM eu(1); PERFORM confere(NOT (pesq_detalhe(p)->'pareceres'->0 ? 'texto'), 'pesquisador só lê o parecer depois da decisão');
  PERFORM eu(5); PERFORM recusa(format('SELECT pesq_decidir(%L, ''{"autoriza":true,"texto":"Autorizo a pesquisa proposta","validade":"2020-01-01"}'', ''certa5'')', p), 'validade');
  PERFORM confere((pesq_decidir(p, '{"autoriza":false,"texto":"Negada pelos impactos apontados"}', 'certa5')->>'ok')::boolean, 'negou');
  PERFORM eu(1); PERFORM confere(pesq_detalhe(p)->'pareceres'->0 ? 'texto', 'agora lê');
  PERFORM recusa(format('SELECT pesq_manifestar(%L, ''curto'')', p), 'manifestação');
  PERFORM pesq_manifestar(p, repeat('Explico os cuidados tomados. ', 3));
  PERFORM eu(2); PERFORM pesq_parecer(p, par('uc'), 'certa2'); PERFORM eu(8); PERFORM pesq_parecer(p, par('biodiversidade'), 'certa8');
  PERFORM eu(5); PERFORM pesq_decidir(p, jsonb_build_object('autoriza', true, 'texto', 'Autorizo após a manifestação', 'validade', current_date + 365), 'certa5');

  -- termo e emissão
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_emitir(%L)', p), 'Termo de Compromisso');
  PERFORM eu(1); d1 := manda(p, 'termo_compromisso');
  PERFORM eu(3); PERFORM pesq_documento_avaliar(d1, true, null, sh('termo_compromissoa'));
  PERFORM eu(2); PERFORM recusa(format('SELECT pesq_emitir(%L)', p), 'não é sua');
  PERFORM eu(3); PERFORM pesq_emitir(p);
  PERFORM confere((SELECT count(*) = 2 FROM jsonb_array_elements(pesq_detalhe(p)->'relatorios')), 'relatório final e de coleta');
  PERFORM pesq_suspender(p, 'suspender', 'Equipe mudou sem aviso prévio');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere((SELECT buscar_aap_por_token(aap_qr_token)->>'status_validade' = 'suspensa' FROM pesquisas WHERE id = p), 'QR mostra suspensa');
  PERFORM eu(3); PERFORM pesq_suspender(p, 'reativar', 'Nova equipe informada e aceita');

  -- relatórios
  PERFORM eu(1); PERFORM pesq_campo_concluir(p, current_date, 'Tudo retirado da UC');
  SELECT (x->>'id')::uuid INTO r FROM jsonb_array_elements(pesq_detalhe(p)->'relatorios') x WHERE x->>'tipo' = 'final';
  d1 := manda(p, 'relatorio_final');
  PERFORM recusa(format('SELECT pesq_relatorio_entregar(%L, %L)', r, d1), 'coleção');
  PERFORM manda(p, 'declaracao_colecao'); PERFORM pesq_relatorio_entregar(r, d1);
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_encerrar(%L, ''Encerrada a pesquisa'')', p), 'sem aprovação');
  PERFORM pesq_relatorio_avaliar(r, true, null);
  -- relatório vencido vira inadimplência e barra pedido novo
  PERFORM set_config('role', 'postgres', false); UPDATE pesquisa_relatorios SET prazo = current_date - 1 WHERE pesquisa_id = p AND tipo = 'coleta';
  PERFORM confere((verificar_prazos_pesquisa()->>'inadimplentes')::int = 1 AND (verificar_prazos_pesquisa()->>'inadimplentes')::int = 0, 'rotina marca uma vez');
  PERFORM eu(1); PERFORM recusa(format('SELECT pesq_submeter(%L)', base), 'relatório vencido');
  SELECT (x->>'id')::uuid INTO r FROM jsonb_array_elements(pesq_detalhe(p)->'relatorios') x WHERE x->>'tipo' = 'coleta';
  PERFORM pesq_relatorio_entregar(r, manda(p, 'relatorio_coleta'));
  PERFORM eu(3); PERFORM pesq_relatorio_avaliar(r, true, null);
  PERFORM confere((pesq_detalhe(p)->'pesquisa'->>'inadimplente')::boolean = false, 'regularizou');
  PERFORM recusa(format('SELECT pesq_sei(%L, ''abc'', null)', p), 'processo'); PERFORM pesq_sei(p, '0820.012345.00001/2026-10', '1234567');
  PERFORM pesq_encerrar(p, 'Pesquisa concluída'); PERFORM pesq_dossie_registrar(p, 9, sh('x'));
  PERFORM recusa(format('SELECT manda(%L, ''outro'')', p), 'fechado');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere(NOT EXISTS (SELECT 1 FROM notificacoes WHERE meta->>'subtipo' = 'pesquisa_vez' AND status <> 'resolvida'), 'nenhum aviso de vez sobrou');
  PERFORM confere((SELECT count(*) = 2 FROM notificacoes WHERE meta->>'subtipo' = 'pesquisa_ciencia' AND destinatario_id::text LIKE '%06'), 'Secretário informado');

  -- gestor da UC B é o próprio pesquisador: o parecer cai para a DEUC, e ele não confere nada
  PERFORM eu(10); p := (pesq_submeter(base || '{"uc_id":"00000000-0000-0000-0001-000000000002","coleta":false}')->>'id')::uuid;
  d1 := manda(p, 'oficio'); PERFORM recusa(format('SELECT pesq_documento_avaliar(%L, true, null, %L)', d1, sh('oficioa')), 'não é sua');
  PERFORM confere(pesq_detalhe(p)->'pareceristas'->>'uc' = 'Pessoa 03', 'parecer cai para a DEUC');
  PERFORM recusa(format('SELECT pesq_arquivar(%L, ''sem_resposta'', ''nao respondeu'')', p), 'motivo inválido');
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_arquivar(%L, ''sem_resposta'', ''nao respondeu'')', p), 'não terminou');
  PERFORM eu(10); PERFORM pesq_arquivar(p, 'desistencia', 'Projeto adiado');

  -- cinco senhas erradas travam até a certa
  p := (pesq_submeter(base || '{"uc_id":"00000000-0000-0000-0001-000000000001","coleta":false}')->>'id')::uuid;
  PERFORM set_config('role', 'postgres', false); UPDATE pesquisas SET etapa = 'decisao' WHERE id = p;
  PERFORM eu(5);
  FOR i IN 1..5 LOOP PERFORM confere(pesq_decidir(p, '{"autoriza":false,"texto":"Texto da decisão tomada"}', 'x')->>'erro' = 'Senha incorreta.', 'errada'); END LOOP;
  PERFORM confere(pesq_decidir(p, '{"autoriza":false,"texto":"Texto da decisão tomada"}', 'certa5')->>'erro' LIKE 'Muitas%', 'bloqueou');
  PERFORM set_config('role', 'postgres', false);
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
