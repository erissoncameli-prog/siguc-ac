-- 387 — vw_car_sicar_redeclaracoes_uc com os dados que o PDF da lista precisa
--
-- O botão "PDF das redeclarações" do CAR na UC monta a ficha de cada CAR (situação,
-- tipo, município, área, parte na UC) e a do CAR cancelado (tipo e área). Tudo isso
-- está na foto diária (car_sicar_imoveis / car_sicar_imovel_uc); a view passa a
-- trazer junto, com as colunas novas AO FINAL (CREATE OR REPLACE VIEW não reordena).
-- Sem dado pessoal: só o que o WFS público do SICAR publica.

CREATE OR REPLACE VIEW public.vw_car_sicar_redeclaracoes_uc
WITH (security_invoker = true) AS
SELECT x.uc_id, r.*,
       i.situacao, i.tipo_imovel, i.municipio,
       round(i.area_ha::numeric, 2)               AS area_ha,
       round(x.area_na_uc_ha::numeric, 2)         AS area_na_uc_ha,
       round(x.pct_imovel_na_uc::numeric, 1)      AS pct_imovel_na_uc,
       c.tipo_imovel                              AS tipo_cancelado,
       round(c.area_ha::numeric, 2)               AS area_cancelado_ha
  FROM public.car_sicar_redeclaracoes r
  JOIN public.car_sicar_imovel_uc x ON x.cod_imovel = r.cod_imovel AND x.ativo
  LEFT JOIN public.car_sicar_imoveis i ON i.cod_imovel = r.cod_imovel
  LEFT JOIN public.car_sicar_imoveis c ON c.cod_imovel = r.cod_cancelado
 WHERE r.ativo;
REVOKE ALL ON public.vw_car_sicar_redeclaracoes_uc FROM anon;
GRANT SELECT ON public.vw_car_sicar_redeclaracoes_uc TO authenticated;
