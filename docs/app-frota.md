# SIGUC Frota — App nativo (Capacitor)

App Android do módulo Frota (Setor de Transporte), gerado a partir **dos
mesmos arquivos** da versão web (`pages/frota-app.html` +
`js/frota-*.js` + `css/frota-app.css` + `css/frota-motorista.css` + `css/global.css`). Nenhuma
lógica é duplicada: o projeto em `app-frota/` apenas empacota o código web
num shell nativo — o mesmo padrão dos apps Brigadas (`app/`) e Biomonitor
(`app-biomonitor/`), porém com `appId` próprio
(`br.gov.ac.sema.siguc.frota`), então os três apps convivem no mesmo
aparelho.

O app cobre os três modos do `frota-app.html`: **solicitante** (pedir
viagem), **motorista** (check-out/check-in, abastecimento, checklist de
inspeção/DVIR) e **gestor** (aprovar/recusar viagem).

## Por que app nativo em vez de só PWA

| Problema da PWA | Como o app resolve |
|---|---|
| Navegador pode apagar o IndexedDB (limpeza de dados, falta de espaço) | Dados ficam no sandbox do aplicativo |
| Service worker preso em versão velha / cache incompleto | Arquivos embarcados no APK — sempre completos e da versão certa |
| Instalação confusa ("adicionar à tela inicial") | Ícone normal de app, instalado uma vez |
| Depende de CDN (supabase-js, Google Fonts) no primeiro acesso | Tudo embarcado: funciona offline desde a primeira abertura |

## Estrutura

```
app-frota/
├── capacitor.config.json   # appId br.gov.ac.sema.siguc.frota
├── package.json            # Capacitor 8 + deps embarcadas (supabase-js, fontes)
├── package-lock.json       # gerado por `npm install`
├── scripts/
│   ├── build-www.mjs       # monta www/ a partir de pages/ js/ css/ do repo
│   └── gerar-icones.mjs    # gera os ícones a partir de pwa/icons/icon-frota-*.png
├── android/                # projeto nativo (commitado)
└── www/                    # gerado — NÃO editar (gitignored)
```

O `build-www.mjs` copia `frota-app.html` → `index.html` aplicando rewrites:
supabase-js do CDN → bundle local, Google Fonts (DM Sans, DM Mono e Fraunces)
→ woff2 locais, remove o
manifest PWA, e reescreve os caminhos relativos (`../css/`, `../js/`) para
absolutos (`/css/`, `/js/`), já que `index.html` passa a viver na raiz do
`www/` em vez de `pages/`. A versão do build fica em `window.FROTA_BUILD`
(mostrada em Perfil › Procurar atualização).

## Atualização sem baixar APK

O app baixa por trás o pacote de telas da versão nova e passa a usá-lo na abertura seguinte. APK novo só quando muda a parte do Android.

- **No celular** (`js/frota-atualiza.js` + plugin `@capawesome/capacitor-live-update`, que não fala com servidor nenhum por conta própria):
  pergunta a `/api/apk-latest?app=frota&info=1`, no máximo uma vez por hora e nunca com viagem em andamento. Se a versão nova não abrir em
  30 segundos, o app volta sozinho para a última que abriu bem e não tenta aquela de novo.
- **Na publicação** (`frota-apk.yml` + `scripts/pacote-web.mjs`): o Release leva `siguc-frota.apk` e `siguc-frota-web.zip`, assinado com a
  mesma chave do APK. Nas notas vai a linha `<!-- web {…} -->`, com a assinatura e o `nativo_min` (o APK mais antigo que aceita o pacote).
  Quem decide o `nativo_min` é o script: mudou `android/`, a configuração ou a versão de um plugin, só o APK novo serve.
- **A chave pública não fica no repositório**: `capacitor.config.json` tem `SEM-CHAVE`, e o workflow põe a verdadeira antes de compilar. Um
  APK compilado sem ela recusa qualquer pacote.
- **A pessoa é avisada**: faixa verde no alto ("Versão nova pronta. Toque para usar." ou "Toque para baixar."), em `fmMostrarNova` (`js/frota-perfil.js`). A
  que precisa de APK abre a pergunta uma vez só, mas a faixa continua até a pessoa instalar.
- **No navegador e no iPhone** quem instala é o service worker, por trás: a tela aberta continua a antiga até recarregar. Por isso a versão mostrada no Perfil é a da
  TELA (lida na abertura), e "Procurar atualização" abre a nova quando ela já está instalada. Teste: `tests/frota-versao-nova.test.js`.
- **Teste num Android de verdade**: `frota-apk-conferir.yml`, job `atualizar` (emulador; `scripts/conferir-atualizacao.mjs`).
- Celular com a versão 0.0.44 ou anterior precisa instalar o APK mais uma vez: a 0.0.45 mudou o nome e o ícone, e o `nativo_min` subiu com ela.

**Regra de ouro: toda alteração no app é feita nos arquivos web
(`pages/frota-app.html`, `js/frota-*.js`, `css/frota-app.css`,
`css/frota-motorista.css`, `css/global.css`). O app herda automaticamente no próximo build.**

### Sem câmera nativa

Diferente do Brigadas e do Biomonitor, o Frota **não usa o plugin
`@capacitor/camera`**: as fotos (cupom/hodômetro do abastecimento, defeito
do checklist) usam `<input type="file" capture="environment">`, que aciona
o app de câmera do sistema via intent — funciona igual dentro da WebView do
shell nativo, sem precisar de plugin nem da permissão `CAMERA` no
`AndroidManifest.xml`. GPS usa `navigator.geolocation` (Web API padrão), só
com as permissões `ACCESS_FINE_LOCATION`/`ACCESS_COARSE_LOCATION`.

## Leitor de fotos (QR do cupom e número do painel)

`js/leitor-foto.js` lê a foto já tirada, no próprio aparelho. Não há câmera ao vivo nem permissão nova.

| Peça | Origem | Tamanho | Onde fica |
|---|---|---|---|
| ZXing 3.1.9 | MIT | 414 KB | baixada uma vez |
| ONNX Runtime Web 1.18.0 | MIT | 2,8 MB | baixada uma vez |
| PP-OCRv3 mobile (2 modelos) | Apache-2.0 | 2,3 MB | baixada uma vez |
| Partes em JavaScript das duas primeiras | | 100 KB | no pacote do app |

O download acontece com o app aberto e com internet, cinco segundos depois de atualizar a lista de viagens. Falhou, tenta de novo meia hora depois.
Com a economia de dados do celular ligada, não baixa. Aparelho que não dá conta (WebView antiga) fica sem a leitura, e nada mais muda.

**Como foi medido (26/12/2026)**

- Painel: 37 fotos reais de painéis do Open Images (Google), a maioria tirada sem pensar em leitura. O valor certo de cada uma foi conferido no
  olho. Tesseract: 2 certas. PP-OCRv3 encolhido: 33 certas, 4 sem sugestão, nenhuma errada, com a última leitura de 0 a 2.500 km atrás. Os
  ajustes foram feitos nessas mesmas fotos, então em campo o acerto pode ser menor.
- Painel de outro veículo: sugeriu algum número em 45 de 1.200 combinações. Por isso a pessoa sempre confere.
- Cupom: 48 fotos simuladas de cupom inteiro (papel apagado, torto, tremido, escuro). ZXing leu 46; a jsQR, 40. Falta medir em cupons de
  verdade dos postos.
- Android 14 no emulador: cupom em 0,9 s; painel de 3 a 5 s na primeira vez e de 1 a 2 s nas seguintes. Celular simples deve levar mais.

Os modelos são refeitos por `scripts/leitor_foto_modelos.py`.

## Como gerar o APK

### Pelo GitHub Actions (recomendado — não precisa de Android Studio)

Workflow **Frota APK** (`.github/workflows/frota-apk.yml`). **Sempre
publica um Release** com o `.apk` anexado (link direto, sem ZIP e sem login),
tanto no disparo manual quanto por tag. O `.apk` também fica como *artifact*.

- **Conferir sem publicar:** `frota-apk-conferir.yml` compila sozinho no ramo `claude/**` quando muda `app-frota/`.
- **Disparo manual:** aba *Actions* → **Frota APK** → *Run workflow*.
  - Informe a **versão** (ex.: `1.1.0`) → publica `frota-v1.1.0`.
  - Deixe **vazio** → auto-incrementa o patch do último Release.
- **Por tag:**

  ```bash
  git tag frota-v1.0.0 && git push origin frota-v1.0.0
  ```

> ⚠️ Todo disparo gera um Release. Para um build descartável, baixe o `.apk`
> pelo *artifact* do run (mas a versão também terá sido publicada).

### Localmente (precisa de Android Studio / SDK)

```bash
cd app-frota
npm install
npm run apk:debug      # APK em app-frota/android/app/build/outputs/apk/debug/
```

## Assinatura

O workflow **reutiliza os secrets do Brigadas** (`ANDROID_KEYSTORE_B64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
Como o `applicationId` é diferente, não há conflito com os apps Brigadas e
Biomonitor, e cada build atualiza o anterior sem precisar desinstalar. Sem
os secrets, o APK sai com chave de debug (instala, mas a assinatura muda a
cada build).

## Compatibilidade / offline

- **minSdk 24** (Android 7.0+) — cobre praticamente todos os aparelhos em uso.
- **APK universal** (uma ABI única) — o mesmo `.apk` instala em qualquer
  arquitetura (arm64/arm32/x86).
- **Offline total:** supabase-js, fontes e ícones embarcados; nada de CDN. A
  fila offline (IndexedDB, `js/frota-offline.js`) fica no sandbox do app.

## Ícones e arte

Diferente do Biomonitor (que recorta um emblema circular de uma arte fonte
em `resources/`), o Frota já tinha ícones PWA prontos e opacos em
`pwa/icons/` (`icon-frota-512.png`, `icon-frota-maskable-512.png`,
`logo-frota.png`, `apple-touch-icon-frota.png`) — `gerar-icones.mjs` só
reamostra essas duas primeiras artes para os tamanhos do Android (mipmaps), sem detecção de círculo nem composição.

## Botão voltar, barras do aparelho e vibração

- **Voltar**: `@capacitor/app` entrega o evento a `fmVoltar()` (`js/frota-casca.js`): fecha a folha, volta a etapa, vai ao Início e,
  no Início, manda o app para segundo plano. Sem ouvinte registrado, o plugin faz o botão não fazer nada; por isso ele é ligado
  logo na abertura.
- **Barras do aparelho**: `SystemBars` (já vem no Capacitor 8) informa a altura delas em `--safe-area-inset-*`; o app pinta atrás e
  troca a cor dos ícones (`fmCorTopo`). Em WebView antiga quem pinta é o Android, em verde (`res/values/styles.xml`).
- **Vibração**: `navigator.vibrate`, com a permissão `VIBRATE` no manifesto.
- **`allowBackup=false`**: a fila e os dados guardados não vão para a cópia de segurança do Google.

## Lacunas conhecidas

- Aviso com o app fechado só para lembrete de viagem (agendado no aparelho). Os outros dependem da conta do Firebase, que ainda será criada.
