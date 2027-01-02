// ── Sigabio — PRADA: tela (prefixo `prt`) ───────────────────────────────
// Cinco passos à esquerda; mapa, números e conferência à direita. As contas vêm de prada-regras.js.
// Texto digitado ou lido de arquivo só entra na página por prtE(): nunca como marcação.
// O formulário só é refeito quando a ESTRUTURA muda (outro passo, outra área, outro método); ao digitar, mudam só os
// resultados (`[data-d]`), para o campo não perder o cursor nem o botão sumir debaixo do clique.
{
const VENDOR = document.documentElement.dataset.vendor || 'lib/'   // bibliotecas que o Sigabio já tem em js/vendor
const $ = s => document.querySelector(s), prtE = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const CTX = [['mata', 'Vegetação nativa'], ['consolidada', 'Área consolidada'], ['rio', 'Cursos d\'água (linhas)'], ['agua', 'Lagos e açudes'], ['rl', 'Reserva Legal existente']]
const PASSOS = [['imovel', 'Imóvel'], ['areas', 'Áreas'], ['cronograma', 'Cronograma'], ['insumos', 'Insumos'], ['mapas', 'Mapas'], ['conferir', 'Conferir']]
const NIVEL = { erro: 'Corrigir', falta: 'Falta', atencao: 'Conferir', ok: 'Certo' }
let P = null, passo = 'imovel', bases = null, destaque = null, base = 'atual', confMapa = [], downloads

const vazio = () => ({ versao: 2, demo: false, imagens: {}, escala: 0, fonteMapa: '', rt: { nome: '', registro: '', art: '', cpf: '', formacao: '', endereco: '', fone: '', ctf: '', email: '' }, param: { replantio: PRD_PARAMETROS.replantio }, imovel: { nome: '', titular: '', doc: '', endTitular: '', bairro: '', munTitular: '', fone: '', celular: '', email: '', endImovel: '', car: '', municipio: '', area: '', mf: '', familiar: false, assentamento: '', zona: '', uc: '', pctRL: 80, vegAtual: '', veg2008: '', dataTca: '', levantamento: '' }, geo: { limite: null, contexto: [] }, areas: [] })
const novaArea = (o = {}) => ({ id: 'a' + Math.random().toString(36).slice(2, 9), nome: '', tipo: 'APP_CURSO', periodo: 'AA', ha: '', sit: 'limpo', terreno: 'firme', metodo: 'plantio', saf: '02', esp: [3, 2], justificativa: '', cercar: true, ...o })
const ver = v => typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 4, useGrouping: false }) : v ?? ''
function avisar(t, erro) { const a = $('#aviso'); a.textContent = t; a.className = erro ? 'erro' : ''; a.hidden = !t; clearTimeout(avisar.t); if (t && !erro) avisar.t = setTimeout(() => { a.hidden = true }, 6000) }

// ── peças ───────────────────────────────────────────────────────────────
// c = caminho no projeto: 'imovel.nome', 'areas.0.ha'
const pega = c => c.split('.').reduce((o, k) => o?.[k], P)
const poe = (c, v) => { const k = c.split('.'), u = k.pop(); k.reduce((o, x) => o[x], P)[u] = v }
const campo = (c, rot, o = {}) => `<label class="cp ${o.larg ? 'larg' : ''}" for="${c}">${rot}<input id="${c}" data-c="${c}" ${o.num ? 'inputmode="decimal" data-num' : ''} type="${o.tipo || 'text'}" value="${prtE(ver(pega(c)))}" ${o.ph ? `placeholder="${prtE(o.ph)}"` : ''} autocomplete="off">${o.nota ? `<small>${o.nota}</small>` : ''}</label>`
const lista = (c, rot, ops, o = {}) => `<label class="cp ${o.larg ? 'larg' : ''}" for="${c}">${rot}<select id="${c}" data-c="${c}" data-refaz>${ops.map(([v, t]) => `<option value="${prtE(v)}" ${String(pega(c)) === String(v) ? 'selected' : ''}>${prtE(t)}</option>`).join('')}</select>${o.nota ? `<small>${o.nota}</small>` : ''}</label>`
const marca = (c, rot) => `<label class="mc" for="${c}"><input type="checkbox" id="${c}" data-c="${c}" data-refaz ${pega(c) ? 'checked' : ''}><span>${rot}</span></label>`
const pe = () => { const i = PASSOS.findIndex(x => x[0] === passo); return `<div class="pe">${i ? `<button class="bt" data-ir="${PASSOS[i - 1][0]}">Voltar: ${PASSOS[i - 1][1]}</button>` : '<span></span>'}${i < PASSOS.length - 1 ? `<button class="bt pri" data-ir="${PASSOS[i + 1][0]}">Seguir: ${PASSOS[i + 1][1]}</button>` : ''}</div>` }

// ── passos ──────────────────────────────────────────────────────────────
const TELAS = {
  imovel: () => `<div class="cx"><h2>Imóvel</h2><p class="n">${P.demo ? 'O limite e as áreas deste exemplo são inventados. As imagens de satélite são reais.' : 'Envie o limite do imóvel no passo Áreas e o município e a zona se preenchem sozinhos.'}</p><div class="gr">
      ${campo('imovel.nome', 'Nome do imóvel')}${campo('imovel.titular', 'Titular')}${campo('imovel.car', 'Número do CAR', { larg: 1, ph: 'AC-1200000-...' })}
      ${lista('imovel.municipio', 'Município', [['', 'Escolha'], ...(bases?.mun.features.map(f => f.properties.nome).sort((a, b) => a.localeCompare(b, 'pt')) || (P.imovel.municipio ? [P.imovel.municipio] : [])).map(x => [x, x])])}
      ${lista('imovel.zona', 'Zona do ZEE', [['', 'Não informada'], ...[...new Set(['1', '2', '3', '4', ...(P.imovel.zona ? [P.imovel.zona] : [])])].map(z => [z, 'Zona ' + z])])}
      ${campo('imovel.area', 'Área do imóvel (ha)', { num: 1 })}${campo('imovel.mf', 'Módulos fiscais', { num: 1, nota: 'Como está no CAR' })}${campo('imovel.dataTca', 'Assinatura do TCA', { tipo: 'date', nota: 'Data prevista; os prazos contam daqui' })}
      <div class="larg">${marca('imovel.familiar', 'Pequena propriedade ou posse rural familiar')}</div>${campo('imovel.assentamento', 'Projeto de assentamento', { ph: 'Se houver' })}${campo('imovel.uc', 'Unidade de conservação', { ph: 'Se houver' })}
      ${lista('imovel.levantamento', 'Como o limite foi levantado', Object.entries(PRM_LEVANTAMENTO), { nota: 'Sai nas fontes dos mapas' })}${campo('imovel.endImovel', 'Endereço do imóvel', { larg: 1, ph: 'Rodovia ou ramal, quilômetro, ponto de referência' })}</div>
      <details><summary>Dados do titular para o formulário</summary><p class="n">São os campos do requerimento da SEMA. O que ficar vazio sai em branco no Word. Os dados não saem deste computador, mas vão junto no arquivo se você salvar o projeto.</p><div class="gr">${campo('imovel.doc', 'CPF ou CNPJ')}${campo('imovel.email', 'E-mail')}${campo('imovel.endTitular', 'Endereço', { larg: 1 })}${campo('imovel.bairro', 'Bairro')}${campo('imovel.munTitular', 'Município onde mora')}${campo('imovel.fone', 'Telefone fixo')}${campo('imovel.celular', 'Celular')}</div></details></div>
    <div class="cx"><h2>Reserva Legal</h2><div class="gr">${campo('imovel.vegAtual', 'Vegetação nativa hoje (ha)', { num: 1, nota: 'Com a mata das APPs' })}${campo('imovel.veg2008', 'Vegetação nativa em 22/07/2008 (ha)', { num: 1 })}
      ${lista('imovel.pctRL', 'Percentual exigido', [[80, '80%, floresta na Amazônia Legal'], [50, '50%, Zona 1 do ZEE (conferir)'], [35, '35%, cerrado'], [20, '20%, campos gerais']])}</div><div data-d="rl"></div></div>
    <div class="cx"><h2>Responsável técnico</h2><div class="gr">${campo('rt.nome', 'Nome')}${campo('rt.registro', 'Registro profissional', { ph: 'CREA, CRBio...' })}${campo('rt.art', 'Número da ART')}${campo('rt.formacao', 'Formação profissional')}</div>
      <details><summary>Contato e cadastro do técnico</summary><div class="gr">${campo('rt.cpf', 'CPF')}${campo('rt.ctf', 'CTF do Ibama')}${campo('rt.endereco', 'Endereço', { larg: 1 })}${campo('rt.fone', 'Telefone')}${campo('rt.email', 'E-mail')}</div></details></div>${pe()}`,
  areas: () => `<div class="cx"><h2>Áreas a recompor</h2><p class="n">Cadastre em separado cada pedaço com tipo, época ou situação diferente.</p>
      <div class="solta" id="solta"><div><b>Traga o desenho das áreas</b><p class="n">GeoJSON, KML ou shapefile em .zip, em graus (SIRGAS 2000)</p></div><div class="acoes"><label class="bt fino" for="f-limite">Limite do imóvel<input type="file" id="f-limite" accept=".json,.geojson,.kml,.zip" hidden></label><label class="bt fino" for="f-areas">Áreas a recompor<input type="file" id="f-areas" accept=".json,.geojson,.kml,.zip" hidden></label></div></div>
      <details ${P.geo.limite && !P.demo ? 'open' : ''}><summary>O que mais a planta precisa mostrar</summary><p class="n">A norma do CAR pede estas classes na planta. Envie um arquivo para cada uma.</p><div class="ctx">${CTX.map(([k, n]) => { const q = P.geo.contexto.filter(x => x.tipo === k).length; return `<div><span>${n}</span><span class="n">${q ? 'no mapa' : 'falta'}</span><span class="acoes"><label class="bt fino" for="c-${k}">${q ? 'Trocar' : 'Enviar'}<input type="file" id="c-${k}" data-ctx="${k}" accept=".json,.geojson,.kml,.zip" hidden></label>${q ? `<button class="bt fino" data-semctx="${k}">Tirar</button>` : ''}</span></div>` }).join('')}</div>
        <label class="cp" for="fonteMapa" style="margin-top:12px">De onde veio a cobertura do solo<input id="fonteMapa" data-c="fonteMapa" value="${prtE(P.fonteMapa)}" placeholder="Ex.: interpretação sobre CBERS-4A de 06/08/2025"></label></details>
      ${P.areas.map(cartaoArea).join('')}<p style="margin-top:16px"><button class="bt" id="b-area">Incluir área sem desenho</button></p>
      <details><summary>Qual é a largura da APP a recompor?</summary><div class="gr"><label class="cp" for="fx-tipo">Tipo<select id="fx-tipo" data-fx><option value="APP_CURSO">Curso d'água</option><option value="APP_NASCENTE">Nascente</option><option value="APP_LAGO">Lago ou lagoa</option></select></label>
        <label class="cp" for="fx-larg"><span id="fx-rot">Largura do rio (m)</span><input id="fx-larg" data-fx inputmode="decimal" value="5"></label><label class="cp" for="fx-per">Abertura<select id="fx-per" data-fx><option value="1">${PRD_PERIODO.AC}</option><option value="">${PRD_PERIODO.AA}</option></select></label></div><p id="fx-r" style="margin-top:12px"></p></details></div>${pe()}`,
  cronograma: () => `<div class="cx"><h2>Cronograma</h2><p class="n">Etapas de 2 anos, contadas da assinatura do TCA.</p><div data-d="crono"></div></div>
    <div class="cx"><h2>Em quantas etapas concluir</h2><p class="n">O máximo é o que a lei permite. Menos etapas é mais rápido e exige mais mudas por vez.</p><div class="gr">${P.areas.map((a, i) => `<label class="cp" for="areas.${i}.nEtapas">${prtE(a.nome || 'Área sem nome')}<select id="areas.${i}.nEtapas" data-c="areas.${i}.nEtapas" data-int>${Array.from({ length: prdMaxEtapas(a) }, (_, k) => k + 1).map(k => `<option value="${k}" ${prdNEtapas(a) === k ? 'selected' : ''}>${k} ${k === 1 ? 'etapa' : 'etapas'}${k === prdMaxEtapas(a) ? ', o máximo' : ''}</option>`).join('')}</select></label>`).join('')}</div></div>${pe()}`,
  insumos: () => `<div class="cx"><h2>Mudas</h2><div data-d="mudas"></div><div class="gr">${campo('param.replantio', 'Reserva para replantio (%)', { num: 1, nota: 'Parâmetro de trabalho, sem fonte oficial' })}</div></div><div class="cx"><h2>Outros insumos</h2><div data-d="outros"></div></div>${pe()}`,
  mapas: () => `<div class="cx"><h2>Imagens de satélite</h2><p class="n">Só entram imagens oficiais ou suas, com data, sensor e fonte. Mosaicos sem data, como os do Google Earth, não servem de prova.</p><div data-d="imgs"></div></div>
    <div class="cx"><h2>Folhas</h2><p class="n">São 4 folhas no tamanho real do papel. A escala escrita vale quando se imprime a 100%.</p><div class="gr">${lista('escala', 'Escala da planta', [[0, 'A maior que couber'], ...PRM_ESCALAS.slice(1).map(e => [e, '1:' + e.toLocaleString('pt-BR')])], { nota: 'Série da NBR 8196. O mínimo é 1:50.000' })}</div>
      <p class="acoes" style="margin-top:14px"><button class="bt forte" id="b-pdf">Baixar os mapas em PDF</button></p><div id="folhas" aria-live="polite"><p class="n" style="margin-top:14px">Desenhando as folhas.</p></div></div>${pe()}`,
  conferir: () => `<div class="cx"><h2>Conferência das regras</h2><div data-d="conf"></div></div><div class="cx"><h2>Baixar</h2><p class="n">O Word sai no padrão dos documentos da SEMA, com os campos do requerimento do CAR e do PRA. A última folha mostra o que falta: retire antes de protocolar.</p><p class="n" style="margin-top:8px">A SEMA não publica um modelo próprio de PRADA. Confira também a Instrução Normativa IMAC nº 7/2026, que mudou regras do projeto.</p><p class="acoes" style="margin-top:14px"><button class="bt forte" id="b-word2">Minuta em Word</button><button class="bt" id="b-pdf">Mapas em PDF</button><button class="bt" id="b-csv">Cronograma e mudas (CSV)</button><button class="bt" id="b-geo">Áreas por etapa (GeoJSON)</button></p></div>${pe()}`,
}

function cartaoArea(a, i) {
  const c = `areas.${i}.`, g = prdGrupo(a), s = prdSugerir(a, P.imovel), ind = prdSafsIndicados(a), saf = prdSaf(a.saf)
  const metodos = Object.entries(PRD_METODO).map(([k, m]) => [k, m.nome]), safs = PRD_SAFS.map(x => [x.id, prdSafNome(x) + (ind.includes(x) ? '' : ' (não indicado aqui)')]).sort((x, y) => x[1].endsWith(')') - y[1].endsWith(')'))
  return `<div class="area" data-id="${prtE(a.id)}"><div class="cab"><h3 data-d="nome-${i}"></h3><button class="bt fino" data-tira="${i}">Retirar</button></div><div class="gr">
    ${campo(c + 'nome', 'Nome da área')}${a.geom ? `<div class="cp">Área medida no desenho<span class="med">${prdF(a.ha, 4)} ha</span></div>` : campo(c + 'ha', 'Área (ha)', { num: 1 })}
    ${lista(c + 'tipo', 'Tipo', Object.entries(PRD_TIPOS).map(([k, t]) => [k, t.nome]))}${lista(c + 'periodo', 'Quando foi aberta', Object.entries(PRD_PERIODO))}
    ${lista(c + 'sit', 'Como está hoje', Object.entries(PRD_SITUACAO).map(([k, x]) => [k, x.nome]), { nota: PRD_SITUACAO[a.sit].nota })}${lista(c + 'terreno', 'Terreno', Object.entries(PRD_TERRENO))}
    ${lista(c + 'metodo', 'Como recompor', metodos, { larg: 1, nota: `Decreto 9.025/2018, ${g === 'APP' ? PRD_METODO[a.metodo].app : PRD_METODO[a.metodo].rl}` })}
    ${a.metodo === 'saf' ? lista(c + 'saf', 'Modelo do catálogo', safs, { larg: 1, nota: saf ? `${prdInt(saf.dens)} plantas por hectare, ${prdF(prdExoticas(saf), 0)}% de mudas exóticas` : '' }) : ''}
    ${a.metodo === 'plantio' || a.metodo === 'misto' ? campo(c + 'esp.0', 'Entre linhas (m)', { num: 1 }) + campo(c + 'esp.1', 'Entre plantas (m)', { num: 1, nota: `<span data-d="dens-${i}"></span>` }) : ''}
    ${a.metodo === 'regeneracao' || a.metodo === 'misto' ? `<label class="cp larg" for="${c}justificativa">Por que a regeneração é viável<textarea id="${c}justificativa" data-c="${c}justificativa">${prtE(a.justificativa)}</textarea></label>` : ''}</div>
    ${g === 'APP' ? marca(c + 'carencia', 'Observar a regeneração por 3 anos antes de plantar') : ''}${marca(c + 'cercar', 'Cercar esta área')}
    ${s.metodo !== a.metodo ? `<p class="sg">Sugestão: ${PRD_METODO[s.metodo].nome.toLowerCase()}, porque ${s.porque}.<button class="bt fino" data-sugere="${i}">Usar</button></p>` : ''}</div>`
}

// ── resultados, refeitos a cada mudança ─────────────────────────────────
const D = {
  rl() { const r = prdReservaLegal(P.imovel, P.areas); if (!r) return '<p class="n" style="margin-top:12px">Informe a área do imóvel para calcular.</p>'
    return `<div class="scroll" style="margin-top:14px"><table><tr><td>${r.art67 && !r.sem2008 ? 'Exigida: a vegetação de 2008, até o limite de ' + prdF(r.pct, 0) + '% (art. 67)' : `Exigida: ${prdF(r.pct, 0)}% do imóvel`}</td><td class="d">${prdF(r.exigida)} ha</td></tr><tr><td>Existe hoje</td><td class="d">${prdF(r.veg)} ha</td></tr><tr class="tt"><td>${r.deficit > 0 ? 'Falta' : 'Sobra'}</td><td class="d">${prdF(r.deficit > 0 ? r.deficit : r.excedente)} ha</td></tr></table></div>${r.deficit > 0 ? `<p class="n">As APPs em recomposição contam para a Reserva Legal. Fora delas, faltam ${prdF(r.foraApp)} ha.</p>` : ''}` },
  crono() { if (!P.areas.length) return '<p class="n" style="margin-top:12px">Inclua uma área para ver o cronograma.</p>'
    const n = Math.max(...P.areas.map(a => prdCronograma(a, P.imovel.dataTca).length)), ano = +String(P.imovel.dataTca).slice(0, 4) || 0
    return `<div class="eixo" style="margin-top:16px">${Array.from({ length: n }, (_, i) => `<span>${ano ? 'até ' + (ano + (i + 1) * 2) : `${(i + 1) * 2} anos`}</span>`).join('')}</div>` + P.areas.map(a => { const c = prdCronograma(a, P.imovel.dataTca), v = prdGrupo(a) === 'APP' ? '--app' : '--rl', pz = prdPrazo(a), f = c.at(-1)
      return `<div class="linha"><div class="topo"><b>${prtE(a.nome || 'Área sem nome')}</b><span class="n">${prdF(prdNum(a.ha))} ha, pronto em ${c.length * 2} anos${f.fim ? ` (${prdDataBR(f.fim)})` : ''}; o limite são ${pz.anos} anos</span></div><div class="et">${Array.from({ length: n }, (_, i) => { const e = c[i]; if (!e) return '<div class="fora" aria-hidden="true"></div>'; if (e.observa) return '<div class="obs">Só observar</div>'; const fo = Math.round(92 - 60 * i / Math.max(1, c.length - 1)); return `<div style="--c:var(${v});--f:${fo}%;--t:${fo > 70 ? 'var(--sup)' : 'var(--txt)'}"><b>${prdF(e.ha)}</b>ha</div>` }).join('')}</div></div>` }).join('') },
  mudas() { const x = prdInsumos(P); if (!x.total) return '<p class="n" style="margin-top:8px">Nenhuma área tem plantio.</p>'
    const o = { nativa: '', exotica: 'exótica', conferir: 'origem a conferir' }
    return `<p class="n">${prdInt(x.total)} mudas no total, ${prdInt(x.porEtapa[0])} na primeira etapa.</p><div class="scroll" style="margin-top:10px"><table><thead><tr><th>Espécie</th><th class="d">1ª etapa</th><th class="d">Total</th></tr></thead><tbody>${x.mudas.map(m => `<tr><td>${m.especie}<br><span class="n">${m.cientifico}${o[m.origem] ? ', ' + o[m.origem] : ''}</span></td><td class="d">${prdInt(m.etapas[0])}</td><td class="d">${prdInt(m.total)}</td></tr>`).join('')}<tr class="tt"><td>Total</td><td class="d">${prdInt(x.porEtapa[0])}</td><td class="d">${prdInt(x.total)}</td></tr></tbody></table></div>` },
  outros() { const x = prdInsumos(P), l = [...x.anuais.map(a => [a.especie, prdInt(a.total) + ' plantas ou covas']), ['Cerca', prdInt(x.cerca) + ' m'], [`Arame liso, ${PRD_PARAMETROS.fios} fios`, prdInt(x.arame) + ' m'], ['Análise de solo', x.amostras ? `${x.amostras} ${x.amostras === 1 ? 'composta' : 'compostas'}, de 5 pontos` : 'não se aplica'], ['Calcário, fósforo e NPK', 'conforme a análise do solo']]
    return `<div class="scroll" style="margin-top:8px"><table>${l.map(r => `<tr><td>${r[0]}</td><td class="d" style="white-space:normal">${r[1]}</td></tr>`).join('')}</table></div>${x.semDesenho ? `<p class="n" style="margin-top:8px">Área sem desenho: a cerca usa ${PRD_PARAMETROS.cercaMHa} m por hectare, como no edital de SAF de 2020.</p>` : ''}` },
  imgs() { return '<p class="n">Procurando as imagens que cobrem o imóvel.</p>' },
  conf() { const r = tudo(); return `<p class="n">${resumo(r)}</p><ul class="ck">${r.map(x => `<li class="${x.nivel}"><b>${NIVEL[x.nivel]}</b><span>${prtE(x.texto)}</span><small>${prtE(x.base)}</small></li>`).join('')}</ul>` },
}
const ORD = { erro: 0, falta: 1, atencao: 2, ok: 3 }, tudo = () => [...prdConferir(P), ...confMapa].map((x, i) => [x, i]).sort((a, b) => ORD[a[0].nivel] - ORD[b[0].nivel] || a[1] - b[1]).map(x => x[0])
const resumo = r => { const n = k => r.filter(x => x.nivel === k).length, t = [[n('erro'), 'para corrigir'], [n('falta'), n('falta') === 1 ? 'item faltando' : 'itens faltando'], [n('atencao'), 'para conferir']].filter(x => x[0]).map(x => `${x[0]} ${x[1]}`); return t.length ? t.join(', ') + '.' : 'Tudo certo nas regras conferidas.' }

function derivar() {
  document.querySelectorAll('#corpo [data-d]').forEach(e => { const [k, i] = e.dataset.d.split('-'); if (k === 'nome') e.textContent = P.areas[i].nome || 'Área sem nome'; else if (k === 'dens') { const x = prdPlantasHa(P.areas[i])[0]; e.textContent = x ? `${prdInt(x[1])} mudas por hectare; espaçamento do técnico` : '' } else e.innerHTML = D[k]() })
  faixa()
  const ins = prdInsumos(P), app = prdSoma(P.areas.filter(a => prdGrupo(a) === 'APP')), rl = prdSoma(P.areas.filter(a => prdGrupo(a) === 'RL')), fim = prdAutomonitoramento(P).at(-1)?.data
  $('#nums').innerHTML = `<div><b>${prdF(app)}</b><span>ha de APP</span></div><div><b>${prdF(rl)}</b><span>ha de Reserva Legal</span></div><div><b>${prdInt(ins.total)}</b><span>mudas</span></div><div><b>${fim ? fim.slice(0, 4) : '—'}</b><span>ano final</span></div>`
  situacao(); mapa(); conferirMapas()
}
function situacao() { const c = tudo(), pior = ['erro', 'falta', 'atencao', 'ok'].find(k => c.some(x => x.nivel === k)) || 'ok'; $('#res').innerHTML = `<p class="t-${pior}"><b>${resumo(c)}</b></p>${passo === 'conferir' ? '' : '<button class="bt fino" data-ir="conferir">Ver lista</button>'}` }

// ── mapas: desenhados à parte, porque esperam as imagens ────────────────
// `marca` diz o que mudou de verdade; digitar o nome do técnico não redesenha o mapa
const marcaMapa = () => JSON.stringify([P.geo.limite?.geometry.coordinates[0]?.[0], P.geo.contexto.map(x => [x.tipo, JSON.stringify(x.geometry).length]), P.areas.map(a => [a.id, a.nome, a.tipo, a.ha, a.nEtapas, a.carencia, !!a.geom]), P.imovel.dataTca, P.imagens, P.escala])
let ultimo = '', vez = 0, ultConf = '', vezConf = 0
async function mapa() {
  const m = marcaMapa() + base + destaque; if (m === ultimo) return; ultimo = m; const v = ++vez, cx = $('#mapa-vista')
  if (!P.geo.limite) { cx.innerHTML = '<div class="vazio">O mapa aparece quando você enviar o limite do imóvel, no passo Áreas.</div>'; $('#mapa-leg').innerHTML = ''; return }
  try { const q = await prmTela(P, base, destaque); if (v !== vez) return
    if (!q || (base !== 'planta' && !q.img)) { cx.innerHTML = q ? q.svg : ''; $('#mapa-leg').innerHTML = q ? `<p>Não há imagem ${base === '2008' ? 'de 2008' : 'atual'} para este lugar. Envie a sua no passo Mapas.</p>` : '<p>O imóvel não cabe na escala mínima.</p>'; return }
    const foto = base !== 'planta', i = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`, K = PRM_CLASSE
    cx.innerHTML = q.svg; $('#mapa-leg').innerHTML = `<div class="lg">${foto ? '' : ['mata', 'consolidada', 'rl'].filter(k => q.leg.has(k)).map(k => i(K[k].cor === 'none' ? K[k].traco : K[k].cor, K[k].nome)).join('') + (q.leg.has('rio') || q.leg.has('agua') ? i(K.rio.traco, 'Água') : '')}${['APP', 'RL'].filter(k => q.leg.has(k)).map(k => i(foto ? PRM_RECOMPOR[k].clara : PRM_RECOMPOR[k].cor, PRM_RECOMPOR[k].nome)).join('')}${q.leg.has('etapa') ? '<span>Os números são as etapas</span>' : ''}</div><p>${foto ? `${prtE(q.img.satelite)}, ${prdDataBR(q.img.data) || 'sem data'}, pixel de ${ver(q.img.resolucao)} m. ${q.img.credito || q.img.fonte ? prtE(q.img.credito || q.img.fonte) + '. ' : ''}` : ''}SIRGAS 2000, UTM ${q.cena.zona} S.</p>`
  } catch (e) { console.error('[prada] mapa', e); if (v === vez) { cx.innerHTML = '<div class="vazio">Não foi possível desenhar o mapa.</div>'; ultimo = '' } }
}
async function conferirMapas() {
  const m = marcaMapa() + P.imovel.levantamento + P.rt.art; if (m === ultConf) return; ultConf = m; const v = ++vezConf
  const c = await prmConferir(P).catch(e => { console.error('[prada] conferência', e); return [] }); if (v !== vezConf) return; confMapa = c; situacao(); const l = $('[data-d=conf]'); if (l) l.innerHTML = D.conf()
  if (passo === 'mapas') { imagens(); folhas() }
}
const META = [['satelite', 'Satélite ou equipamento', 'CBERS-4A, Planet, drone'], ['sensor', 'Sensor', 'WPM'], ['data', 'Data da imagem', '', 'date'], ['composicao', 'Composição', 'R3 G2 B1 (cor natural)'], ['fonte', 'Fonte', 'INPE']]
async function imagens() {
  const cx = $('[data-d=imgs]'); if (!cx) return; if (!P.geo.limite) { cx.innerHTML = '<p class="n" style="margin-top:10px">Envie antes o limite do imóvel.</p>'; return }
  const bl = await Promise.all([['2008', 'Marco legal, 22/07/2008'], ['atual', 'Situação atual']].map(async ([uso, nome]) => { const v = await prmDisponiveis(P, uso), e = await prmEscolhida(P, uso), n = v.indexOf(e)
    return `<div class="im"><h3>${nome}</h3>${v.length ? `<label class="cp" for="im-${uso}">Imagem<select id="im-${uso}" data-img="${uso}">${v.map(i => `<option value="${prtE(i.id)}" ${i === e ? 'selected' : ''}>${prtE(i.satelite || 'Imagem enviada')}, ${prdDataBR(i.data) || 'sem data'}, ${ver(i.resolucao)} m</option>`).join('')}</select></label>` : `<p class="n">Nenhuma imagem do acervo cobre este lugar. O acervo do protótipo vai da APA Igarapé São Francisco até o leste de Rio Branco.</p>`}
      ${e?.enviada ? `<div class="gr">${META.map(([k, r, ph, tp]) => `<label class="cp" for="me-${uso}-${k}">${r}<input id="me-${uso}-${k}" data-meta="${uso}:${k}" type="${tp || 'text'}" value="${prtE(e[k] || '')}" placeholder="${ph}"></label>`).join('')}</div>` : e ? `<p class="n">${prtE(e.composicao)}. ${prtE(e.cena[0].toUpperCase() + e.cena.slice(1))}. Fonte: ${prtE(e.fonte)}.</p>` : ''}
      <label class="bt fino" for="gt-${uso}">Enviar GeoTIFF<input type="file" id="gt-${uso}" data-gt="${uso}" accept=".tif,.tiff" hidden></label></div>` }))
  if ($('[data-d=imgs]') === cx && !cx.contains(document.activeElement?.matches?.('[data-meta]') ? document.activeElement : null)) cx.innerHTML = bl.join('')
}
let vezF = 0
async function folhas() { const cx = $('#folhas'); if (!cx) return; const v = ++vezF; if (!P.geo.limite) { cx.innerHTML = '<p class="n" style="margin-top:14px">As folhas aparecem quando você enviar o limite do imóvel.</p>'; return }
  const fs = await prmFolhas(P).catch(e => { console.error('[prada] folhas', e); return null }); if (v !== vezF) return
  cx.innerHTML = !fs ? '<p class="t-erro" style="margin-top:14px">Não foi possível desenhar as folhas.</p>' : fs.map(f => `<figure><button class="fol" data-folha="${f.qual}" aria-label="Ampliar: ${f.titulo}">${f.svg}</button><figcaption>${f.titulo}${f.denom ? `, 1:${prdInt(f.denom)}` : ''}</figcaption></figure>`).join('') + (fs.length < 4 ? '<p class="t-atencao">Falta imagem para uma das cartas-imagem.</p>' : '') }
async function ampliar(qual) { const f = await prmFolha(P, qual), d = document.createElement('dialog'); d.className = 'grande'; d.innerHTML = `<div class="pe"><h2>${f.titulo}</h2><button class="bt" value="n">Fechar</button></div><div class="scroll papel" tabindex="0">${f.svg}</div>`; d.addEventListener('close', () => d.remove()); d.querySelector('button').onclick = () => d.close(); document.body.append(d); d.showModal() }
async function baixarPdf(b) { if (!P.geo.limite) return avisar('Envie antes o limite do imóvel, no passo Áreas.', true); b.disabled = true; avisar('Montando o PDF.'); try { if (!window.jspdf) await carregar(VENDOR + 'jspdf-2.5.2.umd.min.js'); if (!window.svg2pdf) await carregar(VENDOR + 'svg2pdf-2.9.0.umd.min.js'); await entregar(`PRADA_${arq()}_mapas.pdf`, await prmPdf(P)) } catch (e) { console.error(e); avisar('Não foi possível montar o PDF.', true) } b.disabled = false }
async function lerGeotiff(f, uso) { avisar('Lendo a imagem.'); try { if (!window.GeoTIFF) await carregar('lib/geotiff-2.1.3.js'); const im = await prmLerGeotiff(f, P, { uso, satelite: '', sensor: '', data: '', composicao: '', fonte: '', cena: '' }); P.imagens = { ...P.imagens, [uso]: im.id }; base = uso; avisar('Imagem lida. Preencha a data, o satélite e a fonte.'); derivar(); bt() } catch (e) { console.warn('[prada] geotiff', e); avisar(/^(Envie|Este|A imagem)/.test(e.message) ? e.message : 'Não foi possível ler esta imagem.', true) } }
const bt = () => document.querySelectorAll('[data-base]').forEach(b => b.setAttribute('aria-pressed', b.dataset.base === base))
function faixa() { const r = $('#fx-r'); if (!r) return; const t = $('#fx-tipo').value, c = !!$('#fx-per').value, x = prdFaixaApp({ tipo: t, largura: $('#fx-larg').value, mf: P.imovel.mf, consolidada: c }); $('#fx-rot').textContent = t === 'APP_LAGO' ? 'Tamanho do lago (ha)' : t === 'APP_NASCENTE' ? 'Não se aplica' : 'Largura do rio (m)'; $('#fx-larg').disabled = t === 'APP_NASCENTE'
  r.innerHTML = c && !prdNum(P.imovel.mf) ? 'Informe os módulos fiscais no passo Imóvel.' : `Recompor <b>${prdF(x.minima, 0)} m</b>${x.minima < x.cheia ? `, de uma APP de ${prdF(x.cheia, 0)} m` : ''}. <span class="n">${x.base}</span>` }
function desenhar() {
  $('#passos').innerHTML = PASSOS.map(([k, n]) => `<button data-ir="${k}" ${k === passo ? 'aria-current="step"' : ''}>${n}</button>`).join('')
  const foco = document.activeElement?.id; $('#corpo').innerHTML = TELAS[passo](); derivar(); if (passo === 'mapas') { imagens(); folhas() } if (foco) document.getElementById(foco)?.focus({ preventScroll: true })
}

// ── arquivos ────────────────────────────────────────────────────────────
async function entregar(nome, blob) {
  if (downloads) { try { await downloads.save({ filename: nome, data: blob }); avisar(nome + ' baixado.') } catch (e) { avisar('O arquivo não foi baixado.', true) } return }
  if (window.claude?.use && downloads === undefined) { avisar('O download ainda está sendo preparado. Tente de novo em alguns segundos.', true); return }
  if (window.claude) { avisar('Esta visualização não deixa baixar arquivos. Abra a página direto no claude.ai.', true); return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); avisar(nome + ' baixado.')
}
const arq = () => (P.imovel.nome || 'imovel').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').slice(0, 40)
const carregar = src => new Promise((ok, no) => { const s = document.createElement('script'), dentro = document.getElementById('lib:' + src.split('/').pop())
  if (dentro) { s.textContent = dentro.textContent; document.head.append(s); return ok() }   // arquivo único: a biblioteca já está na página
  s.src = src; s.onload = ok; s.onerror = () => no(new Error('biblioteca')); document.head.append(s) })
async function baixarWord(b) { b.disabled = true; avisar('Montando o Word.'); try { if (!window.docx) await carregar(VENDOR + 'docx-9.19.0.min.js'); await entregar(`PRADA_${arq()}.docx`, await prwWord(P, { conf: tudo() })) } catch (e) { console.error(e); avisar('Não foi possível montar o Word.', true) } b.disabled = false }
async function localizar() { if (!P.geo.limite) return; try { const o = await prgOnde(P.geo.limite); if (!P.imovel.municipio) P.imovel.municipio = o.municipio; if (!P.imovel.zona) P.imovel.zona = o.zona } catch (e) { console.warn('[prada] bases', e) } }
function abrirProjeto(j) {
  if (!j?.imovel || !Array.isArray(j.areas)) throw new Error('Este arquivo não é um projeto do PRADA.')
  const v = vazio(); P = { ...v, ...j, imovel: { ...v.imovel, ...j.imovel }, rt: { ...v.rt, ...j.rt }, param: { ...v.param, ...j.param }, imagens: j.imagens || {}, geo: { limite: j.geo?.limite || null, contexto: (j.geo?.contexto || []).filter(x => PRM_CLASSE[x.tipo]) }, areas: j.areas.map(a => novaArea(a)).filter(a => PRD_TIPOS[a.tipo] && PRD_METODO[a.metodo] && PRD_SITUACAO[a.sit] && PRD_TERRENO[a.terreno] && PRD_PERIODO[a.periodo]) }
  destaque = null; desenhar()
}
async function lerDesenho(f, oque) {
  try { const fs = await prgLer(f)
    if (oque === 'limite') { if (P.demo) { const v = vazio(); P = v } const m = fs.length === 1 ? fs[0] : turf.multiPolygon(fs.flatMap(x => x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates)); P.geo.limite = turf.feature(m.geometry); P.geo.contexto = []; P.imovel.area = Math.round(prgHa(m) * 100) / 100; P.imovel.municipio = ''; P.imovel.zona = ''; await localizar(); avisar(`Limite lido: ${prdF(P.imovel.area)} ha${P.imovel.municipio ? ', em ' + P.imovel.municipio : ''}.`) }
    else { const novas = fs.map((x, i) => { const p = x.properties || {}, nome = String(p.nome || p.name || p.Name || p.NOME || `Área ${P.areas.length + i + 1}`).slice(0, 60); return novaArea({ nome, geom: x.geometry, ha: Math.round(prgHa(x) * 1e4) / 1e4, perimetro: Math.round(prgPerimetro(x)), tipo: /reserva|\brl\b/i.test(JSON.stringify(p)) ? 'RL' : 'APP_CURSO' }) }); P.areas.push(...novas); avisar(`${novas.length} ${novas.length === 1 ? 'área lida' : 'áreas lidas'}. Confira o tipo, a época e a situação de cada uma.`) }
    desenhar()
  } catch (e) { avisar(/^(Use|O arquivo)/.test(e.message) ? e.message : 'Não foi possível ler este arquivo.', true) }
}
async function lerContexto(f, tipo) {
  try { const fs = await prgLer(f, tipo === 'rio' ? 'LineString' : 'Polygon'); P.geo.contexto = [...P.geo.contexto.filter(x => x.tipo !== tipo), ...fs.map(x => ({ tipo, geometry: x.geometry }))]
    if (tipo === 'mata') { P.imovel.vegAtual = Math.round(fs.reduce((s, x) => s + prgHa(P.geo.limite ? turf.intersect(x, P.geo.limite) || turf.polygon([]) : x), 0) * 100) / 100; avisar(`Vegetação nativa dentro do imóvel: ${prdF(P.imovel.vegAtual)} ha.`) } else avisar('Desenho incluído na planta.')
    desenhar() } catch (e) { avisar(/^(Use|O arquivo)/.test(e.message) ? e.message : 'Não foi possível ler este arquivo.', true) }
}
function perguntar(t, sim) { const d = document.createElement('dialog'); d.innerHTML = `<h2>${t}</h2><p class="n">O que não foi salvo em arquivo se perde.</p><div class="pe"><button class="bt" value="n">Cancelar</button><button class="bt pri" value="s">Começar em branco</button></div>`; d.onclick = e => { const v = e.target.value; if (v) { d.close(); d.remove(); if (v === 's') sim() } }; document.body.append(d); d.showModal() }

// ── eventos ─────────────────────────────────────────────────────────────
document.addEventListener('input', e => { const t = e.target; if (t.dataset.meta) { const [u, k] = t.dataset.meta.split(':'); prmEscolhida(P, u).then(i => { if (i?.enviada) { i[k] = t.value; clearTimeout(lerGeotiff.t); lerGeotiff.t = setTimeout(() => { ultConf = ultimo = ''; derivar() }, 500) } }); return } if (t.dataset.fx !== undefined) return faixa(); const c = t.dataset.c; if (!c || t.tagName === 'SELECT' || t.type === 'checkbox') return; poe(c, t.value); derivar() })
document.addEventListener('change', e => { const t = e.target
  if (t.type === 'file') { const f = t.files[0]; t.value = ''; if (!f) return; if (t.id === 'f-projeto') f.text().then(x => { abrirProjeto(JSON.parse(x)); avisar('Projeto aberto.') }).catch(x => avisar(x.message.startsWith('Este') ? x.message : 'Não foi possível abrir este projeto.', true)); else if (t.dataset.ctx) lerContexto(f, t.dataset.ctx); else if (t.dataset.gt) lerGeotiff(f, t.dataset.gt); else lerDesenho(f, t.id === 'f-limite' ? 'limite' : 'areas'); return }
  if (t.dataset.img) { P.imagens = { ...P.imagens, [t.dataset.img]: t.value }; base = t.dataset.img; bt(); return derivar() }
  const c = t.dataset.c; if (!c || !(t.tagName === 'SELECT' || t.type === 'checkbox')) return
  poe(c, t.type === 'checkbox' ? t.checked : t.dataset.int !== undefined || c === 'imovel.pctRL' || c === 'escala' ? +t.value : t.value)
  const m = /^areas\.(\d+)\.(tipo|metodo)$/.exec(c); if (m) { const a = P.areas[m[1]]; if (m[2] === 'metodo') a.esp = a.metodo === 'misto' ? [...PRD_PARAMETROS.espMisto] : [...PRD_PARAMETROS.espPlantio]; if (a.metodo === 'saf' && !prdSafServe(prdSaf(a.saf), a)) a.saf = prdSafsIndicados(a)[0]?.id || a.saf; if (prdGrupo(a) !== 'APP') a.carencia = false }
  t.dataset.refaz !== undefined ? desenhar() : derivar() })
document.addEventListener('focusin', e => { const id = e.target.closest?.('.area')?.dataset.id || null; if (id !== destaque && passo === 'areas') { destaque = id; derivar() } })
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return
  if (b.dataset.ir) { passo = b.dataset.ir; destaque = null; desenhar(); if (matchMedia('(max-width:900px)').matches || b.closest('.pe')) $('#passos').scrollIntoView({ block: 'start' }) }
  else if (b.dataset.base) { base = b.dataset.base; bt(); mapa() }
  else if (b.dataset.folha) ampliar(b.dataset.folha)
  else if (b.dataset.semctx) { P.geo.contexto = P.geo.contexto.filter(x => x.tipo !== b.dataset.semctx); desenhar() }
  else if (b.id === 'b-pdf') baixarPdf(b)
  else if (b.dataset.tira) { P.areas.splice(+b.dataset.tira, 1); destaque = null; desenhar() }
  else if (b.dataset.sugere) { const a = P.areas[+b.dataset.sugere]; a.metodo = prdSugerir(a, P.imovel).metodo; a.esp = a.metodo === 'misto' ? [...PRD_PARAMETROS.espMisto] : [...PRD_PARAMETROS.espPlantio]; if (a.metodo === 'saf' && !prdSafServe(prdSaf(a.saf), a)) a.saf = prdSafsIndicados(a)[0]?.id || a.saf; desenhar() }
  else if (b.id === 'b-area') { P.areas.push(novaArea()); desenhar(); $(`[id="areas.${P.areas.length - 1}.nome"]`).focus() }
  else if (b.id === 'b-novo') perguntar('Começar um projeto em branco?', () => { P = vazio(); passo = 'imovel'; destaque = null; desenhar() })
  else if (b.id === 'b-salvar') entregar(`PRADA_${arq()}.json`, new Blob([JSON.stringify(P)], { type: 'application/json' }))
  else if (b.id === 'b-word' || b.id === 'b-word2') baixarWord(b)
  else if (b.id === 'b-csv') entregar(`PRADA_${arq()}_cronograma_mudas.csv`, new Blob([prwCsv(P)], { type: 'text/csv;charset=utf-8' }))
  else if (b.id === 'b-geo') { const g = prgGeojson(P); g.features.length ? entregar(`PRADA_${arq()}_areas.geojson`, new Blob([JSON.stringify(g)], { type: 'application/geo+json' })) : avisar('Nenhuma área tem desenho.', true) } })
for (const ev of ['dragover', 'dragleave', 'drop']) document.addEventListener(ev, e => { const s = e.target.closest?.('#solta'); if (!s) return; e.preventDefault(); s.classList.toggle('em', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files[0]) lerDesenho(e.dataTransfer.files[0], P.geo.limite && !P.demo ? 'areas' : 'limite') })

// Nome do titular e do técnico ficam fora do que a página guarda ao se atualizar
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ passo, P: { ...P, imovel: { ...P.imovel, titular: '' }, rt: { nome: '', registro: '', art: '', cpf: '', formacao: '', endereco: '', fone: '', ctf: '', email: '' } } }))
async function iniciar(d) {
  P = d?.P?.imovel && d.P.versao === 2 ? d.P : prdExemplo(); passo = TELAS[d?.passo] ? d.passo : 'imovel'; desenhar()
  window.claude?.use?.('downloads').then(x => { downloads = x }).catch(() => { downloads = null })
  try { bases = await prgBases(); await localizar(); desenhar() } catch (e) { avisar('Os limites dos municípios não carregaram: escolha o município e a zona à mão.', true); console.warn('[prada]', e) }
}
hot?.ready ? hot.ready(iniciar) : iniciar(hot?.data)
window.prtEstado = () => P   // para os testes
}
