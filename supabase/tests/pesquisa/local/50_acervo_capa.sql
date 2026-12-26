-- Capa e PDF guardado sem autorização (420).
DO $$
DECLARE e uuid; a uuid; s text := repeat('c', 64); j jsonb;
BEGIN
  PERFORM set_config('role', 'postgres', false);
  SELECT id INTO e FROM pesquisa_estudos WHERE ativo AND doi = '10.3390/f12040481';
  INSERT INTO storage.objects VALUES ('pesquisa-acervo', e || '/' || s || '.pdf', '{"size":1000,"mimetype":"application/pdf"}'), ('pesquisa-acervo', e || '/capa-' || s || '.jpg', '{"size":10,"mimetype":"image/jpeg"}'), ('pesquisa-acervo', e || '/autorizacao-' || s || '.pdf', '{"size":10,"mimetype":"application/pdf"}');
  j := jsonb_build_object('estudo_id', e, 'caminho', e || '/' || s || '.pdf', 'nome', 'x.pdf', 'sha256', s, 'motivo', 'pendente', 'capa', e || '/capa-' || s || '.jpg');
  PERFORM eu(3); PERFORM confere(pesquisa_acervo_arquivo_pode(e || '/capa-' || s || '.jpg'), 'equipe lê a capa'); a := pesq_arquivo_registrar(j);
  PERFORM confere(pesq_acervo_situacao()->'arquivos'->e::text->>'motivo' = 'pendente' AND pesq_acervo_situacao()->'arquivos'->e::text->>'capa' LIKE '%capa-%', 'guardado sem autorização, com capa');
  PERFORM eu(4); PERFORM recusa(format('SELECT pesq_arquivo_confirmar(%L, %L)', a, s), 'falta a autorização'); PERFORM pesq_estudo_confirmar(e);
  PERFORM eu(7); PERFORM pesq_acervo_publicar(true, 'Parecer do Jurídico 1/2027'); PERFORM confere(NOT pdf_no_ar(e), 'sem autorização nunca aparece');
  PERFORM set_config('role', 'postgres', false); PERFORM recusa(format('UPDATE pesquisa_estudo_arquivos SET conferido_em = now() WHERE id = %L', a), 'motivo_check'); PERFORM confere(NOT EXISTS (SELECT 1 FROM pesquisa_estudo_publico_capas(ARRAY[e])), 'nem a capa');
  PERFORM eu(8); PERFORM recusa(format('SELECT pesq_arquivo_motivo(%L, ''{"motivo":"sema"}'')', a), 'só a equipe');
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_arquivo_motivo(%L, ''{"motivo":"autor"}'')', a), 'anexe'); PERFORM pesq_arquivo_motivo(a, jsonb_build_object('motivo', 'autor', 'autorizacao', e || '/autorizacao-' || s || '.pdf')); PERFORM confere(NOT pdf_no_ar(e), 'com o motivo, espera o DEBIO');
  PERFORM eu(4); PERFORM pesq_arquivo_confirmar(a, s); PERFORM confere(pdf_no_ar(e), 'confirmado, no ar');
  PERFORM confere((SELECT (x->'pdf'->>'capa')::boolean FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text), 'público sabe que há capa');
  PERFORM set_config('role', 'postgres', false); PERFORM confere((SELECT count(*) FROM pesquisa_estudo_publico_capas(ARRAY[e])) = 1, 'capa do que está no ar');
  PERFORM eu(3); PERFORM pesq_arquivo_motivo(a, '{"motivo":"pendente"}'); PERFORM confere(NOT pdf_no_ar(e), 'voltou a faltar autorização, sai do ar');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere(NOT has_function_privilege('anon', 'pesquisa_estudo_publico_capas(uuid[])', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'pesquisa_estudo_publico_capas(uuid[])', 'EXECUTE') AND NOT has_function_privilege('authenticated', '_pesq_arquivo_motivo(jsonb, uuid)', 'EXECUTE') AND has_function_privilege('authenticated', 'pesq_arquivo_motivo(uuid, jsonb)', 'EXECUTE'), 'permissões da capa');
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
