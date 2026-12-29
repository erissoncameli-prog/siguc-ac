-- 456: textos de privacidade com a equipe no aplicativo de campo (455). APLICAR SÓ DEPOIS DO APP NOVO ESTAR NO AR (VERSOES.pesquisa = 8).
-- Antes, só o responsável usava o app. Agora cada pessoa da equipe entra com a própria conta e vê os registros da pesquisa: é mais gente vendo nome, ponto e foto.
-- O texto novo sai da versão que está valendo. Se um trecho não for achado, nada é gravado.
CREATE FUNCTION pg_temp.troca(t text, de text, para text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF position(de IN t) = 0 THEN RAISE EXCEPTION '456: trecho não encontrado: %', left(de, 80); END IF;
  RETURN replace(t, de, para);
END $$;

DO $$
DECLARE d uuid; t text;
BEGIN
  -- aviso do portal
  SELECT x.id, v.conteudo_md INTO d, t FROM lgpd_documentos x JOIN lgpd_documento_versoes v ON v.documento_id = x.id AND v.versao = '2.1' WHERE x.tipo = 'aviso_pesquisa' AND x.app = 'pesquisa';
  IF d IS NULL THEN RAISE EXCEPTION '456: aviso_pesquisa 2.1 não encontrado'; END IF;
  t := pg_temp.troca(t, '## O que outras pessoas podem ver' || E'\n\n', '## O que outras pessoas podem ver' || E'\n\n' ||
    '- Quem é da equipe e entra no aplicativo de campo vê a situação da pesquisa, o nome e a função dos colegas, as idas a campo e as coletas, com quem registrou, o ponto e as fotos. Não vê documentos, pareceres, CPF nem contato.' || E'\n');
  IF NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes WHERE documento_id = d AND versao = '2.2') THEN
    INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
    VALUES (d, '2.2', CURRENT_DATE, 'Diz o que a equipe da pesquisa vê no aplicativo de campo, agora que cada pessoa entra com a própria conta.', t);
  END IF;

  -- política da área do pesquisador
  SELECT x.id, v.conteudo_md INTO d, t FROM lgpd_documentos x JOIN lgpd_documento_versoes v ON v.documento_id = x.id AND v.versao = '1.1' WHERE x.tipo = 'politica_pesquisa';
  IF d IS NULL THEN RAISE EXCEPTION '456: politica_pesquisa 1.1 não encontrada'; END IF;
  t := pg_temp.troca(t, 'Quem foi incluído tem os mesmos direitos que você e pode falar com a SEMA mesmo sem ter conta.', 'Quem foi incluído tem os mesmos direitos que você e pode falar com a SEMA mesmo sem ter conta.' || E'\n\n' ||
    '**A equipe no aplicativo de campo.** O pesquisador responsável pode convidar cada pessoa da equipe. Ela entra com a própria conta, e o convite só vale para o CPF que está no pedido. O responsável pode tirar esse acesso quando quiser.');
  t := pg_temp.troca(t, '| Código de acompanhamento | ', '| Aplicativo de campo, para quem é da equipe | Situação da pesquisa, nome e função dos colegas, idas a campo e coletas, com quem registrou, o ponto e as fotos. Documentos, pareceres e recados da SEMA ao responsável não aparecem. |' || E'\n' || '| Código de acompanhamento | ');
  t := pg_temp.troca(t, 'As fotos de espécie ameaçada só abrem para você e para quem confere a coleta.', 'O ponto e as fotos de espécie ameaçada só abrem para você, para a equipe da pesquisa no aplicativo de campo e para quem confere a coleta.');
  t := pg_temp.troca(t, '| Credenciais no aplicativo de campo | Até você sair da conta. |', '| Pesquisas e credenciais no aplicativo de campo | Até você sair da conta. |' || E'\n' ||
    '| Convite para a equipe usar o aplicativo | Vale por 7 dias. O código é guardado embaralhado, e nem a SEMA consegue ler. |');
  IF NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes WHERE documento_id = d AND versao = '1.2') THEN
    INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
    VALUES (d, '1.2', CURRENT_DATE, 'Explica o acesso da equipe da pesquisa ao aplicativo de campo.', t);
  END IF;
END $$;

UPDATE lgpd_tratamentos SET
  tabelas = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(tabelas || ARRAY['pesquisa_equipe_convites']) x),
  observacoes = concat_ws(E'\n', observacoes, 'Migrations 455 e 456: a equipe da pesquisa usa o aplicativo de campo com a própria conta, ligada pelo convite do responsável e pelo CPF do pedido. Vê a situação, os colegas (nome e função), as idas e as coletas daquela pesquisa, com ponto e fotos. Não vê documentos, pareceres, CPF nem contato. Do convite fica só o SHA-256 do código.'),
  atualizado_em = now()
WHERE codigo = 'TRAT-012' AND coalesce(observacoes, '') NOT LIKE '%Migrations 455 e 456%';
