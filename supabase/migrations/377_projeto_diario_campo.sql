-- 377 · Projetos do Mapa das UCs — anotação feita em campo, sem sinal (WebGIS, etapa 7d)
--
-- (Numerada 377 ao juntar com a main: outra sessão usou 376 para a foto do SICAR no mesmo dia. Os comentários
--  gravados no banco ainda dizem "Migration 376".)
-- O app de campo dos projetos (pages/projeto-campo.html) leva o projeto para o celular e
-- guarda as anotações no aparelho; quando há internet, a fila envia cada uma por
-- projeto_diario_campo, idempotente por uuid_cliente (mandar de novo nunca duplica).
-- A anotação de campo pode levar o ponto onde foi feita (só se a pessoa deixar marcado) e a
-- hora do aparelho em que foi escrita. Nada é rastreado: é um ponto por anotação.
-- O diário continua só de inclusão. A regra de quem anota é a mesma da mesa (quem vê o projeto).

ALTER TABLE public.projeto_diario
  ADD COLUMN IF NOT EXISTS origem        text NOT NULL DEFAULT 'mesa' CHECK (origem IN ('mesa', 'campo')),
  ADD COLUMN IF NOT EXISTS uuid_cliente  uuid,
  ADD COLUMN IF NOT EXISTS registrado_em timestamptz,
  ADD COLUMN IF NOT EXISTS lat           double precision CHECK (lat BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS lng           double precision CHECK (lng BETWEEN -180 AND 180),
  ADD COLUMN IF NOT EXISTS precisao_m    numeric CHECK (precisao_m >= 0);
CREATE UNIQUE INDEX IF NOT EXISTS projeto_diario_uuid_cliente_uk ON public.projeto_diario(uuid_cliente) WHERE uuid_cliente IS NOT NULL;
COMMENT ON COLUMN public.projeto_diario.origem IS 'mesa = escrita no Mapa das UCs; campo = escrita no app de campo (pode ter sido sem sinal). Migration 376.';
COMMENT ON COLUMN public.projeto_diario.registrado_em IS 'Hora do aparelho em que a anotação de campo foi escrita (criado_em = quando chegou ao servidor).';

CREATE OR REPLACE FUNCTION public.projeto_diario_campo(
  p_projeto uuid, p_item uuid, p_texto text, p_lat double precision, p_lng double precision,
  p_precisao numeric, p_registrado_em timestamptz, p_uuid uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_txt text := btrim(coalesce(p_texto, '')); v_nome text; v_quando timestamptz;
BEGIN
  IF p_uuid IS NULL THEN RAISE EXCEPTION 'projeto: anotação sem identificador do aparelho'; END IF;
  -- reenvio da mesma anotação: devolve a que já chegou
  SELECT id INTO v_id FROM projeto_diario WHERE uuid_cliente = p_uuid;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  IF NOT projeto_pode(p_projeto, 'ver') THEN RAISE EXCEPTION 'projeto: sem acesso a este projeto' USING ERRCODE = '42501'; END IF;
  IF length(v_txt) < 3 OR length(v_txt) > 4000 THEN RAISE EXCEPTION 'projeto: a anotação precisa ter de 3 a 4.000 letras'; END IF;
  IF p_item IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projeto_itens WHERE id = p_item AND projeto_id = p_projeto) THEN
    RAISE EXCEPTION 'projeto: item de outro projeto';
  END IF;
  IF (p_lat IS NULL) <> (p_lng IS NULL) THEN RAISE EXCEPTION 'projeto: ponto incompleto'; END IF;
  -- hora do aparelho: nunca no futuro nem antes de um ano (relógio errado vira a hora de chegada)
  v_quando := CASE WHEN p_registrado_em IS NULL OR p_registrado_em > now() + interval '1 hour' OR p_registrado_em < now() - interval '1 year'
                   THEN now() ELSE p_registrado_em END;
  INSERT INTO projeto_diario (projeto_id, item_id, texto, autor_id, origem, uuid_cliente, registrado_em, lat, lng, precisao_m)
  VALUES (p_projeto, p_item, v_txt, auth.uid(), 'campo', p_uuid, v_quando, p_lat, p_lng, round(p_precisao, 1))
  RETURNING id INTO v_id;
  UPDATE projetos_analise SET atualizado_em = now() WHERE id = p_projeto;
  SELECT nome_completo INTO v_nome FROM usuarios WHERE id = auth.uid();
  PERFORM _projeto_avisar(p_projeto, 'diario', coalesce(v_nome, 'Alguém') || ' (em campo): ' || left(v_txt, 400), auth.uid());
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.projeto_diario_campo(uuid, uuid, text, double precision, double precision, numeric, timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_diario_campo(uuid, uuid, text, double precision, double precision, numeric, timestamptz, uuid) TO authenticated;
COMMENT ON FUNCTION public.projeto_diario_campo(uuid, uuid, text, double precision, double precision, numeric, timestamptz, uuid) IS
  'Anotação do app de campo dos projetos (pode ter sido escrita sem sinal), idempotente por uuid_cliente. Migration 376.';

-- projeto_detalhe: o diário traz a origem, a hora do aparelho e o ponto (troca pontual no corpo atual)
DO $$
DECLARE def text; antes text := $a$SELECT jsonb_build_object('id', d.id, 'item_id', d.item_id, 'texto', d.texto,
                        'autor_nome', ud.nome_completo, 'criado_em', d.criado_em) x$a$;
        depois text := $b$SELECT jsonb_build_object('id', d.id, 'item_id', d.item_id, 'texto', d.texto,
                        'autor_nome', ud.nome_completo, 'criado_em', d.criado_em, 'origem', d.origem,
                        'registrado_em', d.registrado_em, 'lat', d.lat, 'lng', d.lng, 'precisao_m', d.precisao_m) x$b$;
BEGIN
  def := pg_get_functiondef('public.projeto_detalhe(uuid)'::regprocedure);
  IF (length(def) - length(replace(def, antes, ''))) / length(antes) <> 1 THEN
    RAISE EXCEPTION '376: trecho do diário não encontrado exatamente uma vez em projeto_detalhe';
  END IF;
  EXECUTE replace(def, antes, depois);
END $$;

-- ROPA: o tratamento dos projetos (TRAT-023) passa a dizer que a anotação de campo pode levar o ponto
UPDATE public.lgpd_tratamentos
   SET observacoes = coalesce(observacoes || ' ', '') || 'Anotações feitas no app de campo dos projetos (inclusive sem sinal) podem levar o ponto onde foram escritas, só quando a pessoa deixa marcado — um ponto por anotação, sem rastreamento (migration 376).',
       categorias_dados = categorias_dados || ARRAY['ponto da anotação de campo (opcional)']
 WHERE codigo = 'TRAT-023' AND coalesce(observacoes, '') NOT LIKE '%app de campo dos projetos%';
