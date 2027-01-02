-- 485 — Primeiros cadastros: um passo pode ficar pausado. Plano em docs/roteiro/agente.md.
-- Pausado = o dono mandou esperar. Ninguém é perguntado, o motivo aparece em Pausados, e o Super Admin volta a perguntar com um clique (roteiro_reabrir, 480).
-- Usa a mesma tabela do que já terminou, então roteiro_passos não muda. O sino também se cala: pausado não é cobrado por lugar nenhum.

ALTER TABLE roteiro_feitos DROP CONSTRAINT IF EXISTS roteiro_feitos_como_check;
ALTER TABLE roteiro_feitos ADD CONSTRAINT roteiro_feitos_como_check CHECK (como IN ('dado', 'nao_se_aplica', 'pausado'));

-- Decisão do dono em 02/01/2027: toda a gestão será nomeada de novo, então não cobrar chefia agora. Não mexe em quem já chefia nem nas perguntas do transporte e da TI.
INSERT INTO roteiro_feitos (passo, como, motivo) VALUES ('chefias', 'pausado', 'Toda a gestão será nomeada de novo. Volta quando saírem as portarias.') ON CONFLICT (passo) DO NOTHING;

-- A rotina do que vence (480) pula o passo pausado. Troca só o trecho, a partir do que está no banco.
DO $$ DECLARE d text := pg_get_functiondef('public.renovacoes_rotina()'::regprocedure); de text := 'WHERE f.passo = i.item)'; para text := 'WHERE f.passo = i.item AND f.como <> ''pausado'')'; BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  IF length(d) - length(replace(d, de, '')) <> length(de) THEN RAISE EXCEPTION '485: o trecho não aparece uma vez só em renovacoes_rotina'; END IF;
  EXECUTE replace(d, de, para);
END $$;
