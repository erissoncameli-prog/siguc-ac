-- 405: ROPA (TRAT-012) passa a listar as tabelas do fluxo novo e do campo.
UPDATE lgpd_tratamentos SET
  tabelas = (SELECT array_agg(DISTINCT t ORDER BY t) FROM unnest(tabelas || ARRAY['pesquisa_pareceres','pesquisa_decisoes','pesquisa_senha_tentativas','pesquisa_credenciais','pesquisa_idas','pesquisa_coletas','pesquisa_abordagens']) t),
  observacoes = concat_ws(E'\n', observacoes, 'Campo (403): a posição só é lida no registro de entrada, saída, coleta ou conferência. A credencial pública mostra nome, pesquisa, instituição e validade, sem documento. Na consulta pública (404) não saem nome do pesquisador nem ponto de coleta; espécie ameaçada é exportada com o ponto arredondado para 0,1 grau.'),
  atualizado_em = now()
WHERE codigo = 'TRAT-012' AND NOT 'pesquisa_coletas' = ANY (tabelas);
