-- 454: textos de privacidade com a foto da coleta e a correção (453). APLICAR SÓ DEPOIS DO APP NOVO ESTAR NO AR (VERSOES.pesquisa = 7).
-- O aviso do portal dizia que a câmera só é usada pelo gestor da UC. Versão nova pede a ciência de novo, uma vez.
-- O texto novo sai da versão que está valendo. Se um trecho não for achado, nada é gravado.
CREATE FUNCTION pg_temp.troca(t text, de text, para text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF position(de IN t) = 0 THEN RAISE EXCEPTION '454: trecho não encontrado: %', left(de, 80); END IF;
  RETURN replace(t, de, para);
END $$;

DO $$
DECLARE d uuid; t text;
BEGIN
  -- aviso do portal
  SELECT x.id, v.conteudo_md INTO d, t FROM lgpd_documentos x JOIN lgpd_documento_versoes v ON v.documento_id = x.id AND v.versao = '2.0' WHERE x.tipo = 'aviso_pesquisa' AND x.app = 'pesquisa';
  IF d IS NULL THEN RAISE EXCEPTION '454: aviso_pesquisa 2.0 não encontrado'; END IF;
  t := pg_temp.troca(t, '- A câmera só é usada pelo gestor da UC, para ler o QR da credencial. A imagem não é guardada.',
    '- A câmera é usada por você, se quiser fotografar a coleta, e pelo gestor da UC, para ler o QR da credencial. A imagem do QR não é guardada.' || E'\n' ||
    '- A foto da coleta vai para a SEMA junto com o registro. Mostre só o material coletado, sem pessoas.' || E'\n' ||
    '- Se você corrigir ou excluir uma coleta já enviada, a SEMA guarda também a versão anterior.');
  IF NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes WHERE documento_id = d AND versao = '2.1') THEN
    INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
    VALUES (d, '2.1', CURRENT_DATE, 'Inclui a foto da coleta e a correção de coleta já enviada no aplicativo de campo.', t);
  END IF;

  -- política da área do pesquisador
  SELECT x.id, v.conteudo_md INTO d, t FROM lgpd_documentos x JOIN lgpd_documento_versoes v ON v.documento_id = x.id AND v.versao = '1.0' WHERE x.tipo = 'politica_pesquisa';
  IF d IS NULL THEN RAISE EXCEPTION '454: politica_pesquisa 1.0 não encontrada'; END IF;
  t := pg_temp.troca(t, 'SIGUC', 'Sigabio');
  t := pg_temp.troca(t, 'nome de quem coletou, o que foi coletado e a conferência feita pelo gestor da UC.', 'nome de quem coletou, o que foi coletado, as fotos que você juntar e a conferência feita pelo gestor da UC.');
  t := pg_temp.troca(t, 'Você também pode digitar as coordenadas.', 'Você também pode digitar as coordenadas.' || E'\n' ||
    '- **Foto da coleta**: é opcional. Você tira na hora ou escolhe do celular, e só a foto escolhida é lida. Mostre só o material coletado, sem pessoas.' || E'\n' ||
    '- **Correção**: se você corrigir ou excluir uma coleta já enviada, a SEMA guarda também a versão anterior e as fotos dela.');
  t := pg_temp.troca(t, 'sem o seu nome e sem o ponto das coletas.', 'sem o seu nome, sem o ponto e sem as fotos das coletas.');
  t := pg_temp.troca(t, 'para não mostrar o lugar exato.', 'para não mostrar o lugar exato. As fotos não vão para o SiBBr.');
  t := pg_temp.troca(t, 'O formulário, os termos assinados e o seguro só abrem para quem confere, dá parecer ou decide.', 'O formulário, os termos assinados e o seguro só abrem para quem confere, dá parecer ou decide. As fotos de espécie ameaçada só abrem para você e para quem confere a coleta.');
  t := pg_temp.troca(t, 'Os que faltam enviar ficam até subir. |', 'Os que faltam enviar ficam até subir. A foto sai do celular assim que chega à SEMA. |' || E'\n' ||
    '| Coleta começada e não guardada, no aplicativo de campo | Fica só no celular. Passados 7 dias, é apagada na próxima vez que você abrir o aplicativo. |');
  IF NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes WHERE documento_id = d AND versao = '1.1') THEN
    INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
    VALUES (d, '1.1', CURRENT_DATE, 'Inclui a foto da coleta, a correção de coleta já enviada e o novo nome do sistema.', t);
  END IF;
END $$;

UPDATE lgpd_tratamentos SET
  tabelas = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(tabelas || ARRAY['pesquisa_coleta_fotos','pesquisa_coleta_correcoes']) x),
  categorias_dados = (SELECT array_agg(x ORDER BY n) FROM unnest(categorias_dados || ARRAY['fotos das coletas (a tela pede que não mostrem pessoas)']) WITH ORDINALITY u(x, n)),
  observacoes = concat_ws(E'\n', observacoes, 'Migrations 453 e 454: foto da coleta (bucket fechado pesquisa-documentos; a de espécie ameaçada só para o pesquisador e quem confere) e versão anterior de cada coleta corrigida ou excluída. Nenhuma foto é publicada nem enviada ao SiBBr.'),
  atualizado_em = now()
WHERE codigo = 'TRAT-012' AND coalesce(observacoes, '') NOT LIKE '%Migrations 453 e 454%';
