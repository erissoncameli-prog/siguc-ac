-- Pedido de autorização aos autores (427). Nomes e e-mails inventados.
DO $$
DECLARE e uuid[]; a uuid; b uuid; d uuid; arq uuid; j jsonb; s text := repeat('d', 64); t int; m text;
BEGIN
  PERFORM set_config('role', 'postgres', false);
  SELECT array_agg(id) INTO e FROM (SELECT id FROM pesquisa_estudos x WHERE ativo AND licenca IS NULL AND NOT EXISTS (SELECT 1 FROM pesquisa_estudo_arquivos f WHERE f.estudo_id = x.id) ORDER BY id LIMIT 4) q;
  UPDATE pesquisa_acervo_config SET email = NULL;
  FOR i IN 1..4 LOOP INSERT INTO storage.objects VALUES ('pesquisa-acervo', e[i] || '/autorizacao-' || s || '-1.pdf', '{"size":10,"mimetype":"application/pdf"}'); END LOOP;
  INSERT INTO storage.objects VALUES ('pesquisa-acervo', e[1] || '/' || s || '.pdf', '{"size":1000,"mimetype":"application/pdf"}');
  -- quem pode
  PERFORM eu(8); PERFORM confere(pesq_autores_dados() IS NULL, 'fora do setor não vê contatos'); PERFORM recusa('SELECT pesq_autor_salvar(''{"nome":"Autora Um","email":"a@x.org"}'')', 'só a equipe');
  PERFORM recusa(format('SELECT pesq_autor_responder(''{"resposta":"recusado","itens":[{"estudo":"%s"}]}'')', e[1]), 'só a equipe');
  PERFORM eu(3); PERFORM recusa('SELECT pesq_autor_salvar(''{"nome":"Autora Um","email":"errado"}'')', 'confira o e-mail');
  a := pesq_autor_salvar(jsonb_build_object('nome', 'Autora Um', 'email', 'Autora@X.org', 'estudos', to_jsonb(e[1:3])));
  PERFORM recusa('SELECT pesq_autor_salvar(''{"nome":"Outra Pessoa","email":"autora@x.org"}'')', 'já está no contato de Autora Um');
  b := pesq_autor_salvar(jsonb_build_object('nome', 'Autor Dois', 'email', 'dois@x.org', 'estudos', to_jsonb(e[4:4])));
  -- rascunho: monta, mas não registra
  j := pesq_autor_pedido_texto(a, e[1:2]); t := (j->>'texto_id')::int;
  PERFORM confere(j->>'corpo' LIKE '%Autora Um%' AND j->>'corpo' LIKE '%1. %2. %' AND j->>'corpo' NOT LIKE '%{{%' AND j->>'para' = 'autora@x.org' AND NOT (j->>'validado')::boolean, 'e-mail montado com os dois estudos');
  PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[1:2], t), 'espera o parecer');
  PERFORM recusa(format('SELECT pesq_autor_texto_validar(%s, ''Parecer 1/2027 do Jurídico'')', t), 'só o administrador');
  PERFORM recusa('SELECT pesq_autor_texto_salvar(jsonb_build_object(''assunto'', ''Pedido de teste'', ''corpo'', repeat(''x'', 300), ''cobranca'', repeat(''x'', 60)))', 'precisa ter a marca');
  PERFORM eu(7); PERFORM pesq_autor_texto_validar(t, 'Parecer 1/2027 do Jurídico');
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[1:2], t), 'e-mail do setor');
  PERFORM eu(4); PERFORM pesq_acervo_email('setor@x.org');
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e, t), 'outro contato');
  PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, %L)', a, e[1:2], t, current_date + 5), 'confira a data');
  PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[1:2], t + 1), 'o texto mudou');
  d := pesq_autor_pedido_registrar(a, e[1:2], t, '');
  PERFORM confere(pesq_autores_dados()->'estudos'->e[1]::text->>'situacao' = 'pedido' AND NOT pesq_autores_dados()->'estudos' ? e[3]::text, 'pedido registrado, terceiro segue sem pedido');
  PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[1:1], t), 'menos de 30 dias');
  -- 30 dias: cobrar, lembrar uma vez
  PERFORM set_config('role', 'postgres', false); PERFORM confere(_pesq_aut_lembrar() = 0, 'cedo demais para lembrar');
  UPDATE pesquisa_autor_pedidos SET enviado_em = _pesq_hoje() - 30 WHERE id = d;
  PERFORM confere(_pesq_aut_situacao(e[1]) = 'cobrar' AND _pesq_aut_lembrar() = 1 AND _pesq_aut_lembrar() = 0, 'lembrete único');
  SELECT mensagem INTO m FROM notificacoes WHERE meta->>'subtipo' = 'pesquisa_autores'; PERFORM confere(m LIKE 'Um pedido%' AND m NOT LIKE '%Autora%', 'aviso sem o nome do autor');
  PERFORM eu(3); PERFORM confere(pesq_autor_pedido_texto(a, e[1:2], d)->>'assunto' LIKE 'Lembrete: %', 'texto da cobrança');
  PERFORM recusa(format('SELECT pesq_autor_cobrar(%L, %L)', d, current_date - 60), 'anterior ao último'); PERFORM pesq_autor_cobrar(d, '');
  PERFORM confere(pesq_autores_dados()->'estudos'->e[1]::text->>'situacao' = 'pedido' AND (pesq_autores_dados()->'estudos'->e[1]::text->>'cobrancas')::int = 1, 'cobrado, prazo recomeça');
  -- resposta: um autorizado, um recusado
  arq := pesq_arquivo_registrar(jsonb_build_object('estudo_id', e[1], 'caminho', e[1] || '/' || s || '.pdf', 'nome', 'x.pdf', 'sha256', s, 'motivo', 'pendente'));
  PERFORM recusa(format('SELECT pesq_autor_responder(''{"resposta":"autorizado","itens":[{"estudo":"%s"}]}'')', e[1]), 'anexe a resposta');
  PERFORM recusa(format('SELECT pesq_autor_responder(''{"resposta":"autorizado","itens":[{"estudo":"%s","arquivo":"%s/autorizacao-%s-1.pdf"}]}'')', e[1], e[2], s), 'não chegou');
  PERFORM pesq_autor_responder(jsonb_build_object('resposta', 'autorizado', 'itens', jsonb_build_array(jsonb_build_object('estudo', e[1], 'arquivo', e[1] || '/autorizacao-' || s || '-1.pdf'))));
  PERFORM confere(pesq_acervo_situacao()->'arquivos'->e[1]::text->>'motivo' = 'autor' AND NOT pdf_no_ar(e[1]), 'autorização virou o motivo do PDF, falta o DEBIO');
  PERFORM pesq_autor_responder(jsonb_build_object('resposta', 'recusado', 'itens', jsonb_build_array(jsonb_build_object('estudo', e[2]))));
  PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[2:2], t), 'já recusou'); PERFORM recusa(format('SELECT pesq_autor_pedido_registrar(%L, %L, %s, '''')', a, e[1:1], t), 'já autorizou');
  PERFORM recusa(format('SELECT pesq_autor_cobrar(%L, '''')', d), 'não espera mais');
  -- confirmado e no ar; o autor cancela: sai na hora
  PERFORM eu(4); PERFORM pesq_arquivo_confirmar(arq, s); PERFORM eu(7); PERFORM pesq_acervo_publicar(true, 'Parecer do Jurídico 1/2027'); PERFORM confere(pdf_no_ar(e[1]), 'autorizado e confirmado, no ar');
  PERFORM eu(3); PERFORM pesq_autor_responder(jsonb_build_object('resposta', 'recusado', 'itens', jsonb_build_array(jsonb_build_object('estudo', e[1])))); PERFORM confere(NOT pdf_no_ar(e[1]) AND pesq_autores_dados()->'estudos'->e[1]::text->>'situacao' = 'recusado', 'cancelou, saiu do ar');
  -- resposta sem pedido; novo texto volta a rascunho; remover contato
  PERFORM pesq_autor_responder(jsonb_build_object('resposta', 'recusado', 'itens', jsonb_build_array(jsonb_build_object('estudo', e[4])))); PERFORM confere(pesq_autores_dados()->'estudos'->e[4]::text->>'situacao' = 'recusado', 'recusa sem pedido');
  PERFORM pesq_autor_texto_salvar(jsonb_build_object('assunto', 'Pedido de teste', 'corpo', '{{autor}} {{estudos}} {{email}}' || repeat('x', 300), 'cobranca', '{{estudos}}' || repeat('x', 60)));
  PERFORM confere(pesq_autores_dados()->'texto'->>'validado_em' IS NULL, 'texto novo é rascunho'); PERFORM eu(7); PERFORM recusa(format('SELECT pesq_autor_texto_validar(%s, ''Parecer 1/2027 do Jurídico'')', t), 'o texto mudou');
  PERFORM eu(3); PERFORM pesq_autor_remover(a); PERFORM confere(jsonb_array_length(pesq_autores_dados()->'autores') = 1, 'contato removido da lista');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere(NOT EXISTS (SELECT 1 FROM pesquisa_autores WHERE email = 'autora@x.org') AND NOT EXISTS (SELECT 1 FROM pesquisa_autor_pedidos WHERE email = 'autora@x.org' OR corpo LIKE '%Autora Um%'), 'nome e e-mail saíram de verdade');
  PERFORM confere(pesquisa_banco_publico()::text NOT LIKE '%dois@x.org%', 'contato nunca vai ao público');
  PERFORM confere(NOT has_table_privilege('authenticated', 'pesquisa_autores', 'SELECT') AND NOT has_table_privilege('anon', 'pesquisa_autor_pedidos', 'SELECT') AND NOT has_function_privilege('anon', 'pesq_autores_dados()', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_pesq_aut_lembrar()', 'EXECUTE') AND has_function_privilege('authenticated', 'pesq_autor_responder(jsonb)', 'EXECUTE'), 'permissões dos autores');
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
