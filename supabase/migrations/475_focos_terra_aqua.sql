-- 475_focos_terra_aqua.sql (30/12/2026)
-- Focos de calor: Terra e Aqua acompanhados cada um por si.
--
-- A NASA encerrou o Terra em 01/12/2026 (último foco dele na América do Sul: 01/12/2026, 13h10 UTC) e o Aqua segue. Os dois vêm no
-- mesmo produto do FIRMS (MODIS), e a situação era guardada por PRODUTO: "Terra e Aqua" continuava "Em dia" com metade parada.
-- Agora a linha é do satélite (`codigo` = o que vem na coluna satellite) e o produto é um dado dela. A coleta diz até que dia viu
-- cada um. O fim do Aqua está previsto pela NASA para setembro de 2027 (o do Terra estava para fevereiro de 2027 e foi antecipado).

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'focos_satelites' AND column_name = 'codigo') THEN
    ALTER TABLE public.focos_satelites RENAME COLUMN produto TO codigo;      -- a chave da tabela acompanha
    ALTER TABLE public.focos_satelites ADD COLUMN produto text;
    UPDATE public.focos_satelites SET produto = codigo,
           codigo = CASE codigo WHEN 'VIIRS_NOAA20' THEN 'N20' WHEN 'VIIRS_SNPP' THEN 'N' WHEN 'MODIS' THEN 'Aqua' ELSE codigo END,
           nome   = CASE codigo WHEN 'MODIS' THEN 'Aqua' ELSE nome END,
           nota   = CASE codigo WHEN 'MODIS' THEN 'A NASA prevê o fim dele para setembro de 2027, e a data pode mudar.' ELSE nota END
     WHERE true;
    ALTER TABLE public.focos_satelites ALTER COLUMN produto SET NOT NULL;
    INSERT INTO public.focos_satelites (codigo, produto, nome, encerrado_em, nota, ultimo_dia, definitivo_ate)
    SELECT 'Terra', 'MODIS', 'Terra', '2026-12-01', 'Encerrado pela NASA. O Aqua, do mesmo sensor, continua.', '2026-12-01', definitivo_ate
      FROM public.focos_satelites WHERE codigo = 'Aqua';
  END IF;
END $$;
COMMENT ON COLUMN public.focos_satelites.codigo IS 'O satélite, como vem na coluna satellite do FIRMS e em focos_calor.satelite';
COMMENT ON COLUMN public.focos_satelites.produto IS 'Nome no FIRMS, sem _NRT/_SP. Um produto pode trazer mais de um satélite (MODIS = Terra e Aqua)';

-- p = um item por satélite coletado {codigo, produto, ultimo_dia, coletou, erro} e um por produto {produto, definitivo_ate}.
-- O arquivo definitivo sai meses depois: vale também para o satélite aposentado, senão a recarga pediria o diário, que a NASA já
-- apagou. Item sem `codigo` = coleta anterior a esta migration: vale para os satélites em uso daquele produto.
CREATE OR REPLACE FUNCTION public.focos_satelites_registrar(p jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s focos_satelites; n int := 0;
BEGIN
  UPDATE focos_satelites t SET definitivo_ate = greatest(t.definitivo_ate, x.definitivo_ate)
    FROM jsonb_to_recordset(p) x(produto text, definitivo_ate date) WHERE x.produto = t.produto AND x.definitivo_ate IS NOT NULL;
  UPDATE focos_satelites t SET ultimo_dia = greatest(t.ultimo_dia, x.ultimo_dia),
         coletado_em = CASE WHEN x.coletou THEN now() ELSE t.coletado_em END, erro = left(x.erro, 300)
    FROM jsonb_to_recordset(p) x(codigo text, produto text, ultimo_dia date, coletou boolean, erro text)
   WHERE t.encerrado_em IS NULL AND x.coletou IS NOT NULL AND (x.codigo = t.codigo OR (x.codigo IS NULL AND x.produto = t.produto));
  UPDATE focos_satelites t SET avisado_em = NULL WHERE avisado_em IS NOT NULL AND NOT _focos_satelite_parado(t);
  FOR s IN SELECT * FROM focos_satelites t WHERE avisado_em IS NULL AND _focos_satelite_parado(t) LOOP
    INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, meta)
    SELECT 'sistema', 'Satélite sem focos de calor: ' || s.nome,
           'Os focos do satélite ' || s.nome || ' pararam de chegar' || coalesce(' em ' || to_char(least(s.ultimo_dia, s.coletado_em::date), 'DD/MM/YYYY'), '')
             || '. Enquanto ele não voltar, o Painel de Fogo, o mapa e o Boletim do Tempo mostram menos focos do que houve. Veja em Saúde do Sistema.',
           u.id, jsonb_build_object('modulo', 'focos', 'subtipo', 'focos_satelite', 'produto', s.produto, 'satelite', s.codigo)
      FROM usuarios u WHERE u.ativo AND u.perfil = 'super_admin';
    UPDATE focos_satelites SET avisado_em = now() WHERE codigo = s.codigo;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Recarga: o pedido é por produto, e só para quando todos os satélites dele acabaram
CREATE OR REPLACE FUNCTION public.focos_recarga_pedir(p_de date, p_ate date) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; d date; f date; def boolean; n int := 0;
BEGIN
  IF p_ate < p_de OR p_ate > current_date THEN RAISE EXCEPTION 'focos: período inválido'; END IF;
  FOR s IN SELECT t.produto, max(t.definitivo_ate) AS definitivo_ate, CASE WHEN bool_and(t.encerrado_em IS NOT NULL) THEN max(t.encerrado_em) END AS encerrado_em
             FROM focos_satelites t GROUP BY t.produto ORDER BY t.produto LOOP
    d := p_de;
    WHILE d <= least(p_ate, coalesce(s.encerrado_em, p_ate)) LOOP
      def := d <= s.definitivo_ate;
      f := least(d + 4, p_ate, CASE WHEN def THEN s.definitivo_ate END, s.encerrado_em);
      INSERT INTO focos_recarga_pedidos (request_id, produto, inicio, dias, definitivo)
      VALUES (_focos_firms_pedir(s.produto || CASE WHEN def THEN '_SP' ELSE '_NRT' END, d, f - d + 1, '-74.05,-11.25,-66.55,-7.05'), s.produto, d, f - d + 1, def);
      n := n + 1; d := f + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
