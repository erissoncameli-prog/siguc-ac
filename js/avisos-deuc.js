// js/avisos-deuc.js — quais avisos (`notificacoes`) são do DEUC. Fonte única do Painel do Gestor e do
// "SLA Vencidos" do Dashboard Executivo.
//
// Lista do que ENTRA, nunca do que sai: aviso novo de outro departamento (quelônios, equipamentos, frota, cotas de
// rio, LGPD, credenciamento, socioeconômico…) nasce fora sozinho e chega ao destinatário pelo sino.
// Entram: os tipos do DEUC; e, do tipo genérico 'sistema', só demandas ao IMAC, projetos do Mapa, pesquisas e o que
// alguém escreveu à mão em "Nova Notificação" (tem remetente e nenhum módulo).
// Uso: db.from('notificacoes').select(…).or(AVISOS_DEUC) — no servidor, por causa do limite de linhas.
const AVISOS_DEUC = [
  'tipo.in.(alerta_ambiental,ocorrencia,documento_pendente,sla_vencendo,escalamento,car)',
  'and(tipo.eq.sistema,or(meta->>modulo.in.(imac,car_imac,mapa),meta->>pesquisa_id.not.is.null,and(remetente_id.not.is.null,meta->>modulo.is.null)))',
].join(',');
