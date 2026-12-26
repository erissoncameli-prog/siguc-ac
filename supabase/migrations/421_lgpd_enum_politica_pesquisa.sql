-- 421: tipo novo de documento LGPD, a política de privacidade da Área do Pesquisador.
-- Tipo próprio, e não uma segunda 'politica_privacidade' com app = 'pesquisa': js/lgpd.js lê a política pelo tipo e espera uma linha só.
-- Com duas, pages/privacidade.html e os APKs já instalados parariam de abrir a política geral.
-- Arquivo separado: valor de enum só pode ser usado depois de gravado (mesma regra da 226).
ALTER TYPE lgpd_tipo_documento ADD VALUE IF NOT EXISTS 'politica_pesquisa';
