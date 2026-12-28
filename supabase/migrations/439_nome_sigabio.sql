-- 439 — O nome do sistema no banco: SIGUC vira Sigabio (28/12/2026, com o "sim" do dono).
--
-- Muda só texto que alguém lê: formato do protocolo dos relatórios, assunto dos e-mails de pesquisa e três mensagens.
-- O corpo das funções vem do que está NO BANCO (pg_get_functiondef), nunca de arquivo antigo: assinatura, dono e
-- permissões ficam iguais. Rodar de novo não muda nada.
--
-- Não muda, de propósito:
--   • protocolos já emitidos (a numeração continua de onde está);
--   • os cinco textos da LGPD (esperam o Jurídico: texto novo pede a ciência de todos outra vez);
--   • fn_apix_resumo_anual, que o DIMA lê (combinar antes);
--   • endereços siguc-ac.vercel.app e códigos internos (_siguc_pid, siguc-ac:coleta:…), que quebrariam o que já existe.

DO $mig$
DECLARE
  f record;
  v_def text;
  v_novo text;
BEGIN
  FOR f IN
    SELECT p.oid, p.oid::regprocedure::text AS nome
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.proname IN ('gerar_protocolo_relatorio', '_pesq_email', 'car_sicar_comparar', 'socio_app_pacote',
         'despachar_autorizacao_secretario', 'despachar_avaliar_relatorio', 'despachar_emissao_aap', 'despachar_encerramento',
         'despachar_homologar_relatorio', 'despachar_parecer_dima', 'despachar_triagem', 'solicitar_complementacao',
         'submeter_pesquisa_autenticada', 'submeter_pesquisa_publica')
  LOOP
    v_def := pg_get_functiondef(f.oid);
    v_novo := replace(v_def,  '''[SIGUC] ', '''[Sigabio] ');
    v_novo := replace(v_novo, '''SIGUC-{ANO}-{SEQ}''', '''SIGABIO-{ANO}-{SEQ}''');
    v_novo := replace(v_novo, 'Cancelamento visto pelo SIGUC entre', 'Cancelamento visto pelo Sigabio entre');
    v_novo := replace(v_novo, 'antes da 1ª foto do SIGUC;', 'antes da 1ª foto do Sigabio;');
    v_novo := replace(v_novo, 'entre com a sua conta do SIGUC', 'entre com a sua conta do Sigabio');

    IF v_novo ~* 'siguc' THEN
      RAISE EXCEPTION '439: sobrou o nome antigo em %, num trecho que esta migration não conhece', f.nome;
    END IF;
    IF v_novo <> v_def THEN
      EXECUTE v_novo;
    END IF;
  END LOOP;
END
$mig$;

-- O formato gravado em Configurações. Se alguém já tiver escolhido outro, fica o da pessoa.
UPDATE public.config_sistema
   SET dados = jsonb_set(dados, '{protocolo_formato}', to_jsonb('SIGABIO-{ANO}-{SEQ}'::text))
 WHERE dados->>'protocolo_formato' = 'SIGUC-{ANO}-{SEQ}';
