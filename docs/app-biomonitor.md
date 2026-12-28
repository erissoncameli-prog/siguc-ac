# SIGUC Biomonitor — App nativo (Capacitor)

App Android do monitoramento de quelônios, gerado a partir **dos mesmos
arquivos** da versão web (`pages/biomonitor.html` + `js/biomonitor-*.js` +
`css/biomonitor.css`). Nenhuma lógica é duplicada: o projeto em
`app-biomonitor/` apenas empacota o código web num shell nativo — o mesmo
padrão do app Brigadas (`app/`), porém com `appId` próprio
(`br.gov.ac.sema.siguc.biomonitor`), então os dois apps convivem no mesmo
aparelho.

## Por que app nativo em vez de só PWA

| Problema da PWA | Como o app resolve |
|---|---|
| Navegador pode apagar o IndexedDB (limpeza de dados, falta de espaço) | Dados ficam no sandbox do aplicativo |
| Service worker preso em versão velha / cache incompleto | Arquivos embarcados no APK — sempre completos e da versão certa |
| Instalação confusa ("adicionar à tela inicial") | Ícone normal de app, instalado uma vez |
| Depende de CDN (supabase-js, Google Fonts) no primeiro acesso | Tudo embarcado: funciona offline desde a primeira abertura |

## Estrutura

```
app-biomonitor/
├── capacitor.config.json   # appId br.gov.ac.sema.siguc.biomonitor
├── package.json            # Capacitor 8 + deps embarcadas (supabase-js, fontes, camera)
├── package-lock.json       # deps idênticas ao app Brigadas
├── scripts/
│   ├── build-www.mjs       # monta www/ a partir de pages/ js/ css/ do repo
│   └── gerar-icones.mjs    # gera mipmaps + splash a partir de icon-biomonitor-512.png
├── android/                # projeto nativo (commitado)
└── www/                    # gerado — NÃO editar (gitignored)
```

O `build-www.mjs` copia `biomonitor.html` → `index.html` aplicando rewrites:
supabase-js do CDN → bundle local, Google Fonts → woff2 locais, remove o
manifest PWA. O registro do service worker é pulado dentro do app
(guard `!window.Capacitor` no próprio `biomonitor.html`). A versão do APK é
carimbada em `window.BIO_BUILD` e lida por `bioVersaoBuild()`.

**Regra de ouro: toda alteração no app é feita nos arquivos web
(`pages/biomonitor.html`, `js/biomonitor-*.js`, `css/biomonitor.css`). O app
herda automaticamente no próximo build.**

## Como gerar o APK

### Pelo GitHub Actions (recomendado — não precisa de Android Studio)

Workflow **Biomonitor APK** (`.github/workflows/biomonitor-apk.yml`). **Sempre
publica um Release** com o `.apk` anexado (link direto, sem ZIP e sem login),
tanto no disparo manual quanto por tag. O `.apk` também fica como *artifact*.

- **Conferir sem publicar:** `biomonitor-apk-conferir.yml` compila sozinho no ramo `claude/**` quando muda `app-biomonitor/`.
- **Disparo manual:** aba *Actions* → **Biomonitor APK** → *Run workflow*.
  - Informe a **versão** (ex.: `1.1.0`) → publica `biomonitor-v1.1.0`.
  - Deixe **vazio** → auto-incrementa o patch do último Release.
- **Por tag:**

  ```bash
  git tag biomonitor-v1.0.0 && git push origin biomonitor-v1.0.0
  ```

O link fixo
`https://github.com/erissoncameli-prog/siguc-ac/releases/latest/download/siguc-biomonitor.apk`
sempre aponta para a versão mais nova — é o link usado pela página
`/pages/instalar-biomonitor.html` e pelo updater dentro do app.

> ⚠️ Todo disparo gera um Release. Para um build descartável, baixe o `.apk`
> pelo *artifact* do run (mas a versão também terá sido publicada).

### Localmente (precisa de Android Studio / SDK)

```bash
cd app-biomonitor
npm install
npm run apk:debug      # APK em app-biomonitor/android/app/build/outputs/apk/debug/
```

## Assinatura

O workflow **reutiliza os secrets do Brigadas** (`ANDROID_KEYSTORE_B64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
Como o `applicationId` é diferente, não há conflito com o app Brigadas e cada
build atualiza o anterior sem precisar desinstalar. Sem os secrets, o APK sai
com chave de debug (instala, mas a assinatura muda a cada build).

**A chave foi trocada em setembro de 2026** (conferido em 28/12/2026 no certificado de cada Release). O Android recusa instalar por
cima quando a chave muda: quem tem versão anterior precisa desinstalar, e isso apaga o que não foi enviado. Primeira versão com a chave
atual: Biomonitor 1.1.47 (14/09), Brigadas 1.18.13 (08/09), Frota 0.0.18 (18/09), Água 0.0.19 (19/09).
Antes de desinstalar, o número em cima do botão **Fila** precisa ter sumido: ele conta todos os tipos de registro. Os números de dentro da
tela Fila contam só ninhos. O passo a passo para as equipes está em `pages/instalar-<app>.html`. **Nunca trocar a chave de novo.**

**Envio interrompido (corrigido em 28/12/2026, telas biomonitor 92 e brigadas 289)**: aplicativo fechado no meio de um envio deixava o registro em
`enviando` para sempre, fora do número da Fila. Agora ele conta no número e, na sincronização seguinte, o aplicativo pergunta ao servidor se chegou: se
chegou, confirma; se não, reenvia. Nunca reenviar sem perguntar: desfaria a validação do que a gestão já conferiu. Os aparelhos com a chave antiga não
recebem o conserto; por isso as páginas de instalar pedem para confirmar no sistema antes de desinstalar.

## Compatibilidade / offline

- **minSdk 24** (Android 7.0+) — cobre praticamente todos os aparelhos em uso.
- **APK universal** (uma ABI única) — o mesmo `.apk` instala em qualquer
  arquitetura (arm64/arm32/x86).
- **Offline total:** supabase-js, fontes e ícones embarcados; nada de CDN. O
  IndexedDB (`siguc_biomonitor_v1`) fica no sandbox do app. Câmera e GPS usam
  o plugin nativo (`@capacitor/camera` + permissões no `AndroidManifest.xml`).

## Atualizações do app instalado

Cada release tem `versionCode` maior (número do run do GitHub Actions).

- **No APK (Capacitor):** ao tocar em *Config → "Verificar atualização"*, o app
  checa a *GitHub Releases API* por um `biomonitor-vX.Y.Z` maior que a versão
  instalada e oferece o download direto do `.apk`.
- **Na web/PWA (inclui iPhone):** a atualização vem pelo ciclo do service
  worker.

O monitor instala o `.apk` novo por cima do atual — os dados locais e a fila
de envio são preservados, **desde que a assinatura seja a mesma** (ver abaixo). Para a detecção funcionar, **publique sempre como
Release** (o link `/releases/latest/download` ignora *artifacts* avulsos).
