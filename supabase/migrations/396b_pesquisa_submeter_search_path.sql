-- 396b: o envio pelo portal falhava em toda chamada ("function gen_random_bytes(integer) does not exist"): a função
-- roda só com o schema public e o pgcrypto está em extensions. Achado pelo teste 10_controle_de_acesso.sql.
ALTER FUNCTION public.submeter_pesquisa_autenticada(text, text, tipo_pesquisa, uuid, date, date, numeric, text, text, boolean, boolean)
  SET search_path = public, extensions, pg_temp;
