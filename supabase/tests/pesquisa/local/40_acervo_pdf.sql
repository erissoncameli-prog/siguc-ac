-- PDF dos estudos no site (417): só aparece com motivo, confirmação do DEBIO e publicação ligada.
CREATE OR REPLACE FUNCTION pdf_no_ar(e uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT pesquisa_estudo_publico_arquivo(e) IS NOT NULL AND (SELECT x->>'pdf' IS NOT NULL FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text) $$;
DO $$
DECLARE e uuid; e2 uuid; a uuid; b uuid; s text := repeat('a', 64); s2 text := repeat('b', 64); j jsonb;
BEGIN
  PERFORM set_config('role', 'postgres', false);
  SELECT id INTO e FROM pesquisa_estudos WHERE ativo AND doi = '10.15560/12.1.1826'; SELECT id INTO e2 FROM pesquisa_estudos WHERE ativo AND doi = '10.3390/rs12111754';
  PERFORM confere((SELECT count(*) FROM pesquisa_estudos WHERE licenca IS NOT NULL) = 37 AND (SELECT licenca FROM pesquisa_estudos WHERE id = e) = 'cc-by', 'licença declarada pela fonte');
  INSERT INTO storage.objects VALUES ('pesquisa-acervo', e || '/' || s || '.pdf', '{"size":1000,"mimetype":"application/pdf"}'), ('pesquisa-acervo', e || '/' || s2 || '.pdf', '{"size":2000,"mimetype":"application/pdf"}'),
    ('pesquisa-acervo', e2 || '/' || s || '.pdf', '{"size":1000,"mimetype":"application/pdf"}'), ('pesquisa-acervo', e2 || '/' || s2 || '.pdf', '{"size":9,"mimetype":"image/png"}');
  j := jsonb_build_object('estudo_id', e, 'caminho', e || '/' || s || '.pdf', 'nome', 'artigo.pdf', 'sha256', s, 'motivo', 'licenca', 'licenca', 'cc-by', 'prova', 'https://x.org/artigo');
  PERFORM eu(8); PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j), 'só a equipe'); PERFORM confere(NOT pesquisa_acervo_arquivo_pode(e || '/' || s || '.pdf'), 'de fora não lê nem envia');
  PERFORM eu(3); PERFORM confere(pesquisa_acervo_arquivo_pode(e || '/' || s || '.pdf') AND NOT pesquisa_acervo_arquivo_pode('x/' || s || '.pdf') AND NOT pesquisa_acervo_arquivo_pode(gen_random_uuid() || '/' || s || '.pdf'), 'pasta do estudo');
  PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j - 'motivo'), 'por que'); PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j - 'licenca'), 'escolha a licença'); PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j - 'prova'), 'onde a licença');
  PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j || '{"motivo":"autor"}'), 'anexe a autorização'); PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j || jsonb_build_object('sha256', s2)), 'caminho');
  PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j || jsonb_build_object('estudo_id', e2)), 'caminho'); PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j || jsonb_build_object('estudo_id', e2, 'sha256', s2, 'caminho', e2 || '/' || s2 || '.pdf')), 'precisa ser um PDF');
  a := pesq_arquivo_registrar(j);
  PERFORM recusa(format('SELECT pesq_arquivo_registrar(%L)', j || jsonb_build_object('estudo_id', e2, 'caminho', e2 || '/' || s || '.pdf')), 'já está em outro estudo');
  PERFORM recusa(format('SELECT pesq_arquivo_confirmar(%L, %L)', a, s), 'DEBIO');
  PERFORM eu(4); PERFORM recusa(format('SELECT pesq_arquivo_confirmar(%L, %L)', a, s2), 'diferente'); PERFORM pesq_arquivo_confirmar(a, s);
  PERFORM confere(NOT pdf_no_ar(e), 'desligada, nada aparece'); PERFORM recusa('SELECT pesq_acervo_publicar(true, ''Parecer do Jurídico 1/2027'')', 'só o administrador');
  PERFORM eu(7); PERFORM recusa('SELECT pesq_acervo_publicar(true, '''')', 'parecer'); PERFORM pesq_acervo_publicar(true, 'Parecer do Jurídico 1/2027');
  PERFORM confere(pdf_no_ar(e) AND (pesq_acervo_situacao()->'arquivos'->e::text->>'publico')::boolean, 'ligada e confirmada, aparece'); PERFORM confere(pesquisa_banco_publico()::text NOT LIKE '%' || s || '%', 'público não recebe o caminho');
  PERFORM recusa(format('SELECT pesquisa_estudo_publico_arquivo(%L)', e), 'permission denied');
  -- editar o estudo tira do ar até o DEBIO confirmar de novo
  PERFORM eu(3); PERFORM pesq_estudo_salvar((SELECT x - 'pdf' || '{"ano":2015}' FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text));
  PERFORM confere(NOT pdf_no_ar(e), 'mudou o estudo, sai do ar'); PERFORM eu(4); PERFORM pesq_estudo_confirmar(e); PERFORM confere(pdf_no_ar(e), 'confirmado, volta');
  -- trocar o arquivo idem
  PERFORM eu(3); b := pesq_arquivo_registrar(j || jsonb_build_object('sha256', s2, 'caminho', e || '/' || s2 || '.pdf')); PERFORM confere(NOT pdf_no_ar(e), 'arquivo novo espera confirmação');
  PERFORM eu(4); PERFORM recusa(format('SELECT pesq_arquivo_confirmar(%L, %L)', a, s), 'trocado'); PERFORM pesq_arquivo_confirmar(b, s2); PERFORM confere(pdf_no_ar(e), 'arquivo novo no ar');
  PERFORM eu(3); PERFORM recusa(format('SELECT pesq_arquivo_retirar(%L, '''')', b), 'motivo'); PERFORM pesq_arquivo_retirar(b, 'O autor pediu'); PERFORM confere(NOT pdf_no_ar(e), 'retirado sai na hora');
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere(NOT has_table_privilege('authenticated', 'pesquisa_estudo_arquivos', 'SELECT') AND NOT has_function_privilege('anon', 'pesq_arquivo_registrar(jsonb)', 'EXECUTE') AND NOT has_function_privilege('anon', 'pesquisa_acervo_arquivo_pode(text)', 'EXECUTE') AND has_function_privilege('service_role', 'pesquisa_estudo_publico_arquivo(uuid)', 'EXECUTE'), 'permissões');
  PERFORM confere((SELECT 'pesquisa_estudo_arquivos' = ANY (tabelas) FROM lgpd_tratamentos WHERE codigo = 'TRAT-012'), 'registro LGPD');
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
