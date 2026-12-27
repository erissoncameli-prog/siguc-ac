-- 434 · Continuação da 433: alerta do DETER que voltou na recarga com outra chave (27/12/2026)
--
-- Parte das linhas antigas com desenho guardava outro ponto como centro (ou o arredondamento da última casa caía para o outro lado): a chave
-- calculada no banco não era a da função, e o alerta entrou de novo na recarga. Mesmo dia e mesmo desenho = mesmo alerta: fica a linha
-- antiga (com a data em que o sistema a recebeu e o que aponta para ela), que passa a ter o ponto e a chave da recarregada.
CREATE OR REPLACE FUNCTION _deter_juntar_mesmo_desenho() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_n integer := 0;
BEGIN
  FOR r IN
    WITH n AS (SELECT id, data_referencia, poligono, geom, fonte_id FROM alertas_ambientais
                WHERE fonte = 'DETER' AND poligono IS NOT NULL AND notificado_em IS NOT NULL AND criado_em = data_referencia + time '12:00' AT TIME ZONE 'UTC')
    SELECT DISTINCT ON (n.id) n.id AS nova, n.geom, n.fonte_id, v.id AS velha FROM n
      JOIN alertas_ambientais v ON v.fonte = 'DETER' AND v.poligono IS NOT NULL AND v.data_referencia = n.data_referencia AND v.id <> n.id
       AND v.poligono && n.poligono AND abs(ST_Area(v.poligono) - ST_Area(n.poligono)) < 1e-9 AND ST_DWithin(ST_Centroid(v.poligono), ST_Centroid(n.poligono), 1e-6)
       AND NOT EXISTS (SELECT 1 FROM n x WHERE x.id = v.id)
     ORDER BY n.id, v.criado_em
  LOOP
    DELETE FROM alertas_ambientais WHERE id = r.nova;
    UPDATE alertas_ambientais SET fonte_id = r.fonte_id, geom = r.geom WHERE id = r.velha;
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION _deter_juntar_mesmo_desenho() FROM PUBLIC, anon, authenticated;
