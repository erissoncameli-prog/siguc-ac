-- Consultar imóvel do CAR (Mapa das UCs): a busca por nome passa a ignorar acento e ordem das palavras.
-- Antes "joao" achava 301 imóveis e "joão", 726; "maria silva" não achava "Maria da Silva".
-- Mesma assinatura e mesmas colunas da migration 221: a tela antiga segue funcionando.
-- Continua SEM devolver CPF/CNPJ: quem mostra o documento é car_consultar_local, que registra o acesso (LGPD).
CREATE OR REPLACE FUNCTION public.car_buscar_local(p_tipo text, p_termo text)
RETURNS TABLE (cod_imovel text, nom_imovel text, nome_compl text, nom_munici text, num_area_i numeric, condicao_i text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c_de   CONSTANT text := 'áàâãäéèêëíìîïóòôõöúùûüçñ';
  c_para CONSTANT text := 'aaaaaeeeeiiiiooooouuuucn';
  v_doc text; v_partes text[];
BEGIN
  IF NOT pode_ver('mapa') THEN
    RAISE EXCEPTION 'Sem permissão para consultar dados do CAR';
  END IF;

  IF p_tipo IN ('cpf', 'cnpj') THEN
    -- um imóvel pode ter vários donos, separados por vírgula: compara o documento inteiro, nunca um pedaço
    v_doc := regexp_replace(coalesce(p_termo, ''), '\D', '', 'g');
    IF length(v_doc) NOT IN (11, 14) THEN RETURN; END IF;
    RETURN QUERY
      SELECT c.cod_imovel, c.nom_imovel, c.nome_compl, c.nom_munici, c.num_area_i, c.condicao_i
        FROM car_dados_locais c
       WHERE v_doc = ANY (string_to_array(regexp_replace(c.cpf_cnpj, '[^0-9,]', '', 'g'), ','))
       ORDER BY c.nom_imovel, c.cod_imovel
       LIMIT 500;
    RETURN;
  END IF;

  -- nome do imóvel ou do titular: todas as palavras, em qualquer ordem. O que a pessoa digita é sempre texto (\ % _ escapados).
  SELECT array_agg('%' || replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    INTO v_partes
    FROM (SELECT p FROM unnest(regexp_split_to_array(translate(lower(btrim(coalesce(p_termo, ''))), c_de, c_para), '\s+')) p WHERE p <> '' LIMIT 8) x;
  IF v_partes IS NULL OR length(btrim(p_termo)) < 3 THEN RETURN; END IF;
  RETURN QUERY
    SELECT c.cod_imovel, c.nom_imovel, c.nome_compl, c.nom_munici, c.num_area_i, c.condicao_i
      FROM car_dados_locais c
     WHERE translate(lower(coalesce(c.nom_imovel, '') || ' ' || coalesce(c.nome_compl, '')), c_de, c_para) LIKE ALL (v_partes)
     ORDER BY c.nom_imovel, c.cod_imovel
     LIMIT 500;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.car_buscar_local(text, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.car_buscar_local(text, text) TO authenticated;
