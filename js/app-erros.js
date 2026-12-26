// ── Erros do aplicativo, para a tela Saúde do Sistema (migration 411) ───────────────────────
// Guarda no próprio celular (vale antes do login e sem sinal) e envia quando dá. Vai o erro, o arquivo, a versão e o Android;
// não vai quem é a pessoa. E-mail, número e texto digitado são apagados pelo banco antes de gravar (_app_erro_limpar).
// Primeiro arquivo da página, para pegar erro nos outros. O app é o data-app da tag <script>. Nada daqui pode travar a tela.

const AE_APP = document.currentScript?.dataset.app
const AE_CHAVE = 'siguc_app_erros', AE_APARELHO = 'siguc_app_erros_aparelho'
const AE_NORMAL = /failed to fetch|load failed|network|abort|timeout|timed out|sem resposta|ResizeObserver|^Script error/i // sinal ruim não é defeito
const aeLer = () => { try { return JSON.parse(localStorage.getItem(AE_CHAVE)) || [] } catch (e) { return [] } }
const aeGravar = l => localStorage.setItem(AE_CHAVE, JSON.stringify(l))
const aeMesmo = (a, b) => a.mensagem === b.mensagem && a.onde === b.onde && a.versao === b.versao

function aeRegistrar(erro, onde) {
  try {
    const pilha = String(erro?.stack || '').slice(0, 1500), agora = new Date().toISOString()
    const e = { mensagem: String(erro?.message || erro || 'sem descrição').slice(0, 400), onde: onde || (pilha.match(/[\w-]+\.(?:js|html):\d+/) || [''])[0],
      versao: (String(window.FROTA_BUILD || '').match(/\d+\.\d+\.\d+/) || ['navegador'])[0] }
    if (AE_NORMAL.test(e.mensagem)) return
    const lista = aeLer(), igual = lista.find(x => aeMesmo(x, e))
    if (igual) { igual.vezes++; igual.ultima = agora } else if (lista.length < 20) lista.push({ ...e, pilha, vezes: 1, primeira: agora, ultima: agora })
    aeGravar(lista)
  } catch (x) { /* sem espaço: perde o recado, nunca a tela */ }
}

let _aeIndo = false
async function aeEnviar(banco) {
  const lista = aeLer()
  if (_aeIndo || !lista.length || !banco || !navigator.onLine) return
  _aeIndo = true
  try {
    let id = localStorage.getItem(AE_APARELHO)
    if (!id) localStorage.setItem(AE_APARELHO, id = crypto.randomUUID()) // sorteado: só para contar em quantos celulares
    const ua = navigator.userAgent, parte = r => (ua.match(r) || [''])[0].replace(/[/_]/g, m => m === '/' ? ' ' : '.')
    const sistema = [parte(/Android [\d.]+|iPhone OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+/), parte(/Chrome\/\d+|Version\/\d+/)].filter(Boolean).join(' · ')
    const { error } = await banco.rpc('app_erro_registrar', { p_app: AE_APP, p_aparelho: id, p_sistema: sistema, p_erros: lista })
    // Sai só o que foi: durante o envio pode ter entrado outro.
    if (!error) aeGravar(aeLer().map(x => { const foi = lista.find(y => aeMesmo(x, y)); return foi ? { ...x, vezes: x.vezes - foi.vezes } : x }).filter(x => x.vezes > 0))
  } catch (e) { /* tenta no próximo */ } finally { _aeIndo = false }
}

window.addEventListener('error', ev => {
  const alvo = ev.target
  if (alvo && alvo !== window) { if (alvo.tagName === 'SCRIPT' && alvo.src.startsWith(location.origin)) aeRegistrar('Arquivo do app não carregou', alvo.src.split('/').pop()); return }
  aeRegistrar(ev.error || ev.message, ev.filename ? ev.filename.split('/').pop().split('?')[0] + ':' + ev.lineno : '')
}, true)
window.addEventListener('unhandledrejection', ev => aeRegistrar(ev.reason))
