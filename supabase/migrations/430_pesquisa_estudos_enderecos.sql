-- 430: endereço de 10 estudos do acervo que estavam sem localização (busca de 27/12/2026).
-- Sete tiveram a página ou o texto lido, com o mesmo título e autor. Três (Bessa Neto, zooplâncton e essências madeireiras) foram
-- confirmados pelo catálogo OpenAlex, sem abrir a página: o repositório do INPA respondia "não encontrado" nesse dia.
-- Essências madeireiras fica sem a situação de acesso, porque não se viu se o texto completo está lá.
-- Referência só onde estava vazia. Nada aqui está confirmado: quem confirma é o DEBIO, na tela de Pesquisas.
-- Chave = 8 primeiros caracteres de md5(titulo|autores|ano) do registro atual. Só mexe em estudo ainda sem endereço; se não achar os 10, não grava nada.
DO $$
DECLARE n int;
BEGIN
  WITH v(k, link, acesso, referencia) AS (VALUES
  ('0b1a6fe1','https://www.infoteca.cnptia.embrapa.br/handle/doc/1078373','aberto',NULL),
  ('070f0863','https://www.abq.org.br/cbq/2006/trabalhos2006/4/758-949-4-T2.htm','aberto',NULL),
  ('0a47a32d','https://www.ibeas.org.br/congresso/Trabalhos2016/VI-027.pdf','aberto',NULL),
  ('af1f213e','https://www.ibeas.org.br/congresso/Trabalhos2019/VI-053.pdf','aberto','Anais do X Congresso Brasileiro de Gestão Ambiental, Fortaleza, CE, novembro de 2019'),
  ('521e424e','https://sseditora.com.br/ebooks/biodiversidade-e-biotecnologia-no-brasil-1/','aberto',NULL),
  ('282ceec3','https://sema.ac.gov.br/wp-content/uploads/2020/11/Pe%C3%A7a-Cria%C3%A7%C3%A3o-APA-S%C3%A3o-Fco-01-06-05.pdf','aberto','Secretaria de Estado de Meio Ambiente e Recursos Naturais. Rio Branco, AC, maio de 2005'),
  ('8301a88e','https://anais.abrhidro.org.br/job.php?Job=2367','aberto','Anais do XXII Simpósio Brasileiro de Recursos Hídricos, Florianópolis, SC, 2017'),
  ('69ada8af','https://repositorio.inpa.gov.br/handle/1/12913','aberto',NULL),
  ('04ed01d1','https://www.redalyc.org/articulo.oa?id=26019017006','aberto',NULL),
  ('45e4d437','https://repositorio.inpa.gov.br/handle/1/25828',NULL,NULL)
  )
  UPDATE pesquisa_estudos e SET link = v.link, acesso = v.acesso, referencia = coalesce(e.referencia, v.referencia), conferido_por = NULL, conferido_em = NULL, atualizado_em = now()
  FROM v WHERE left(md5(e.titulo || '|' || e.autores || '|' || e.ano), 8) = v.k AND e.ativo AND e.link IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 10 THEN RAISE EXCEPTION '430: esperava 10 estudos, achei %', n; END IF;
END $$;
