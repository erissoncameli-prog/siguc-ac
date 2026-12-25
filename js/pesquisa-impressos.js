// Pesquisa: credencial (Anexo 3), Termo de Compromisso (Anexo 2) e Termo de Assunção de Riscos (Anexo 4) da IN SEMAPI nº 1/2021.
// Usado pela mesa e pelo portal (e a credencial, pelo app de campo). Precisa de esc(), js/pesquisa-regras.js e js/qrcode-generator.js.
const PSQ_SIT_CRED = { valida: 'Válida', suspensa: 'Suspensa', cancelada: 'Cancelada', expirada: 'Vencida' }
const psqUrlCredencial = token => `${location.origin}/pages/validar-aap.html?c=${encodeURIComponent(token)}`
function psqQrSvg(texto) { const q = qrcode(0, 'M'); q.addData(texto); q.make(); return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }) }
// p = { titulo, responsavel, instituicao, uc, numero, validade, coleta, sisbio }
function psqCredencialHTML(p, c) {
  const l = (r, v) => v ? `<div class="cr-l"><span>${r}</span><b>${esc(v)}</b></div>` : ''
  return `<article class="cr"><header><b>SEMA/AC · DEUC</b><span>Credencial de pesquisador</span></header>
    <div class="cr-corpo"><div class="cr-dados"><p class="cr-nome">${esc(c.nome)}</p><p class="cr-func">${esc(c.funcao === 'responsavel' ? 'Pesquisador(a) responsável' : PSQ_FUNCOES[c.funcao] || c.funcao)}</p>
      ${c.funcao === 'responsavel' ? '' : l('Responsável', p.responsavel)}${l('Pesquisa', p.titulo)}${l('Instituição', p.instituicao)}${l('UC', p.uc)}${l('Cadastro', p.numero)}${l('Validade', psqData(p.validade))}
      ${l('Coleta', p.coleta ? 'Conforme a licença SISBIO' + (p.sisbio ? ' ' + p.sisbio : '') : 'Não autorizada')}</div>
      <div class="cr-qr">${psqQrSvg(psqUrlCredencial(c.token))}<small>${esc(c.numero)}</small></div></div>
    <footer>Vale com documento de identidade. Não substitui a licença do SISBIO.</footer></article>`
}
const PSQ_CSS_IMPRESSO = `*{box-sizing:border-box}body{font:14px/1.55 'DM Sans',Arial,sans-serif;color:#111;margin:0 auto;padding:24px;max-width:800px}
  h1{font-size:17px;text-align:center;margin:18px 0}h2{font-size:14px;margin:20px 0 6px}ol,ul{padding-left:20px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #777;padding:9px 8px;text-align:left}
  .topo{text-align:center;font-size:12px}.ass{margin-top:46px;border-top:1px solid #111;width:62%;padding-top:4px}
  .cr{border:1.5px solid #1F4E2C;border-radius:10px;width:125mm;margin:0 auto 10mm;page-break-inside:avoid;overflow:hidden;font-size:12px}.cr header{background:#1F4E2C;color:#fff;padding:6px 12px;display:flex;justify-content:space-between;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .cr-corpo{display:flex;gap:10px;padding:10px 12px}.cr-dados{flex:1}.cr-nome{font-size:16px;font-weight:700;margin:0}.cr-func{margin:0 0 6px}.cr-l{margin:2px 0}.cr-l span{color:#555;margin-right:5px}.cr-qr{width:34mm;text-align:center}.cr-qr svg{width:100%;height:auto}.cr-qr small{font-size:9px;overflow-wrap:anywhere}
  .cr footer{font-size:10px;padding:5px 12px;border-top:1px solid #ccc}@page{size:A4;margin:14mm}@media print{body{padding:0}.nao{display:none}}`
// a janela abre ANTES de qualquer espera; devolve false se o navegador bloqueou
function psqImprimir(titulo, corpo) {
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${PSQ_CSS_IMPRESSO}</style></head><body><p class="nao"><button onclick="print()">Imprimir ou salvar em PDF</button></p>${corpo}</body></html>`)
  w.document.close()
  return true
}
const psqDadosCred = d => ({ titulo: d.pesquisa.titulo, responsavel: d.pesquisa.pesquisador_nome, instituicao: d.pesquisa.pesquisador_instituicao, uc: d.uc?.nome, numero: d.pesquisa.aap_numero, validade: d.pesquisa.aap_validade, coleta: d.pesquisa.coleta_biologica, sisbio: d.pesquisa.sisbio_numero })
const psqImprimirCredenciais = (d, lista) => psqImprimir('Credenciais ' + d.pesquisa.aap_numero, lista.filter(c => c.token && c.situacao !== 'cancelada').map(c => psqCredencialHTML(psqDadosCred(d), c)).join(''))

const _psqTopo = '<div class="topo">GOVERNO DO ESTADO DO ACRE<br>SECRETARIA DE ESTADO DO MEIO AMBIENTE</div>'
const _psqAss = (nome, papel) => `<div class="ass">${esc(nome)}<br><small>${esc(papel)}</small></div>`
// Texto do Anexo 2 (redação do Word da SEMA). Uma folha para o responsável, uma para cada pessoa e a da instituição.
function psqTermoHTML(d) {
  const p = d.pesquisa, vazio = '______________________________', onde = `intitulado “${esc(p.titulo)}”, na Unidade de Conservação ${esc(d.uc?.nome || vazio)}`
  const boas = `<h2>Termo de Boas Práticas</h2><p>Assumo a responsabilidade solidária entre os pesquisadores que compõem a equipe e a instituição a que o projeto está vinculado sobre eventuais danos causados à Unidade de Conservação.</p>
    <p>Estou ciente de que o não cumprimento das obrigações da Instrução Normativa SEMAPI nº 1/2021 suspende a autorização de outros projetos em Unidades de Conservação estaduais solicitadas por mim ou pela instituição à qual estou vinculado, que fica obrigada a cumprir as obrigações firmadas.</p>
    <h2>Devo</h2><ul><li>Agendar cada visita com pelo menos 5 dias úteis (15 dias, se usar alojamento), com os nomes de quem vai.</li><li>Coletar somente a quantidade e o tipo de material autorizados e registrar data, local e coordenadas.</li>
    <li>Retirar marcações, armadilhas e outros objetos ao terminar a pesquisa.</li><li>Comunicar à gestão da UC qualquer problema, e na hora sinais de incêndio ou acidente grave.</li><li>Respeitar as normas da UC e cuidar dos equipamentos cedidos.</li></ul>
    <h2>Não devo</h2><ul><li>Levar pessoas que não estejam na equipe.</li><li>Coletar, capturar ou manter em cativeiro animal ou planta que não conste no projeto autorizado.</li><li>Expor fauna silvestre ao público ou por brincadeira.</li><li>Dirigir na UC acima do limite ou de forma imprudente.</li></ul>`
  const quebra = '<div style="page-break-before:always"></div>', data = '<p>Local e data: ______________________________</p>'
  return `${_psqTopo}<h1>Termo de Compromisso</h1><p>Eu, <b>${esc(p.pesquisador_nome)}</b>, portador do RG nº ${esc(p.pesquisador_rg || '______________')} e CPF nº ${esc(p.pesquisador_cpf || '______________')}, pesquisador responsável pela execução do projeto ${onde}, vinculado à instituição ${esc(p.pesquisador_instituicao || vazio)}, assumo com a Secretaria de Estado do Meio Ambiente o compromisso de:</p>
    <ol><li>Repassar informações sobre o projeto, na forma de tese, dissertação, monografia, artigo, relatório parcial, relatório final e registro fotográfico, conforme o compromisso assumido no ato da solicitação.</li>
    <li>Entregar os relatórios parciais e o relatório final, com os resultados da pesquisa, no prazo de 60 (sessenta) dias após a conclusão do projeto.</li><li>Encaminhar a declaração do responsável pela coleção científica na qual foi depositado o material coletado.</li>
    <li>Garantir que todos os membros da equipe assinem o termo de boas práticas.</li></ol>${data}${_psqAss(p.pesquisador_nome, 'Pesquisador responsável')}
    <p style="margin-top:28px">Pela instituição, ciente das obrigações acima:</p>${_psqAss(vazio, 'Responsável pela instituição: nome, cargo e assinatura')}
    ${[{ nome: p.pesquisador_nome, funcao: 'responsavel' }, ...(d.equipe || [])].map(e => `${quebra}${_psqTopo}<h1>Termo de Boas Práticas</h1><p>Eu, <b>${esc(e.nome)}</b>, CPF nº ${esc((e.funcao === 'responsavel' ? p.pesquisador_cpf : e.cpf) || '______________')}, integro a equipe do projeto ${onde}.</p>${boas.replace('<h2>Termo de Boas Práticas</h2>', '')}${data}${_psqAss(e.nome, e.funcao === 'responsavel' ? 'Pesquisador responsável' : PSQ_FUNCOES[e.funcao] || e.funcao)}`).join('')}`
}
function psqRiscosHTML(d, ida) {
  const p = d.pesquisa
  return `${_psqTopo}<h1>Termo de Assunção de Riscos</h1><p>Eu, <b>${esc(p.pesquisador_nome)}</b>, portador do RG nº ${esc(p.pesquisador_rg || '______________')} e CPF nº ${esc(p.pesquisador_cpf || '______________')}, pesquisador responsável pelo projeto intitulado “${esc(p.titulo)}”, vinculado à instituição ${esc(p.pesquisador_instituicao || '')}, a ser realizado na Unidade de Conservação ${esc(d.uc?.nome || '')}, de ${psqData(ida.inicio)} a ${psqData(ida.fim)},
    declaro estar ciente dos riscos envolvidos ao ingressar no interior da Unidade de Conservação sem acompanhamento de servidores da SEMA/AC e me responsabilizo por eventuais incidentes, inclusive pelos integrantes da equipe abaixo relacionados, isentando a SEMA/AC de qualquer responsabilidade em caso de acidente.</p>
    <p>Declaro, ainda, estar ciente de que áreas naturais oferecem risco de acidentes, relacionados a quedas de barreiras, cabeças d’água, choque térmico, afogamento, pedras escorregadias e animais peçonhentos, entre outros, sendo cada integrante da equipe o maior responsável pela própria segurança.</p>
    <table><tr><th>Nome</th><th>RG</th><th>Assinatura</th></tr>${(ida.quem || []).map(n => `<tr><td>${esc(n)}</td><td></td><td></td></tr>`).join('')}</table><p style="margin-top:24px">Local e data: ______________________________</p>${_psqAss(p.pesquisador_nome, 'Pesquisador responsável')}`
}
// Relatório de coleta do art. 17, § 1º, em planilha. Texto que começa com = + - @ vira fórmula no Excel: leva apóstrofo.
function psqColetasCSV(coletas) {
  const cel = v => { let t = v == null ? '' : String(v); if (/^[=+\-@]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"` }
  const cab = ['Tombamento', 'Nome comum', 'Nome científico', 'Táxon', 'Material', 'Quantidade', 'Unidade', 'Latitude (SIRGAS 2000)', 'Longitude (SIRGAS 2000)', 'Precisão (m)', 'Data e hora', 'Coletor', 'Ameaçada', 'Conferida pela UC', 'Observação']
  const n = v => v == null ? '' : String(v).replace('.', ',')
  return '\ufeff' + [cab, ...coletas.map(c => [c.tombamento, c.nome_comum, c.nome_cientifico, c.taxon, PSQ_MATERIAL[c.material], n(c.quantidade), c.unidade, n(c.lat), n(c.lng), n(c.precisao_m), psqDataHora(c.coletado_em), c.coletor, c.ameacada ? 'Sim' : 'Não', c.conferida == null ? 'Não conferida' : c.conferida ? 'Confere' : 'Não confere', c.observacao])].map(l => l.map(cel).join(';')).join('\r\n')
}
function psqBaixar(nome, conteudo, tipo) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
