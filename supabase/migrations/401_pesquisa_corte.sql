-- 401: corte do fluxo antigo de pesquisa. Aplicar JUNTO com a publicação das telas novas (a tela antiga usa o que fecha aqui).
-- 1. As funções dos 13 passos antigos deixam de ser executáveis (o corpo fica, por histórico).
-- 2. Os 3 pedidos de teste de junho/2026 saem do quadro, com registro no histórico.

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND (p.proname LIKE 'despachar\_%'
               OR p.proname IN ('solicitar_complementacao','marcar_inadimplencia','regularizar_pesquisador','anexar_documento_publico','submeter_pesquisa_autenticada')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;

WITH t AS (
  SELECT id, etapa FROM pesquisas WHERE numero_processo IN ('PESQ/SEMA-AC/2026/0003','PESQ/SEMA-AC/2026/0004','PESQ/SEMA-AC/2026/0005') AND etapa <> 'arquivada'
), h AS (
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, observacao)
  SELECT id, etapa, 'arquivada', 'Pedido de teste, arquivado na troca para o fluxo da IN SEMAPI nº 1/2021.' FROM t
)
UPDATE pesquisas p SET etapa = 'arquivada', resultado = 'teste', inadimplente = false, complementacao_solicitada = false, prazo_etapa = NULL, etapa_desde = now()
  FROM t WHERE p.id = t.id;
