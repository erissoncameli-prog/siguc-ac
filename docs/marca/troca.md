# Troca de SIGUC para Sigabio

**Na `main` desde 28/12/2026, com o "sim" do dono.** No banco também, no mesmo dia (migration 439); faltam os textos do item 2 abaixo.

Decisão do dono (27/12/2026): **mudar só o nome e as logos.** Cores, menu, botões, letras e desenho das telas ficam como estão.
A versão com o visual inteiro da Xilogravura foi feita, vista por ele em imagens e recusada.

## O que mudou

| O quê | Como |
|---|---|
| Nome nas telas, e-mails, relatórios e aplicativos | `node scripts/marca/trocar-nome.mjs` |
| Frase por extenso | "Gestão Ambiental e Biodiversidade do Acre", no lugar de "Sistema de Gestão de Unidades de Conservação" |
| Logo do menu, da entrada e do portal | o mapa com o nome, `pwa/marca/mapa-nome.svg`, e a frase embaixo, `descricao*.svg` (menu e entrada), pintados pelo CSS na cor que o nome já tinha |
| Logos e ícones dos aplicativos | `node scripts/marca/copiar-arquivos.mjs`: troca o conteúdo da imagem, no mesmo lugar e tamanho |
| Arquivo do aplicativo | `sigabio-<app>.apk`; o link de baixar ainda aceita o nome antigo até sair o primeiro novo |

Ficam: o mascote das Brigadas (é personagem, não logo), as logos do Governo e da SEMA, e os nomes internos (`siguc_*`, `sigucConfirmar`,
identificação dos aplicativos no Android, endereço `siguc-ac.vercel.app`). Trocar esses quebraria o que já está instalado ou gravado.

## Ramo antigo que juntar a `main`

Rodar `trocar-nome.mjs` de novo. `tests/marca.test.js` reprova texto visível com o nome antigo e logo que falte.

## Do dono

- [ ] Consultar o INPI sobre "Sigabio".
- [ ] Ouvir o Jurídico sobre o nome e os textos da LGPD.
- [x] Autorizar a ida para a `main` (28/12/2026).
- [x] Autorizar a mudança no banco (28/12/2026), menos os textos da LGPD.

## O que fica para depois da `main`

1. **Aplicativos** (feito: a `main` publica o site e gera os quatro). O ícone e o nome no celular só mudam quando a pessoa instala o aplicativo novo;
   até lá o antigo continua funcionando. O Frota também pede o aplicativo novo: ícone e nome mudam a parte nativa, e o pacote de telas só serve nela.
2. **Banco** (feito: migration 439, 17 funções e o formato em Configurações). Os protocolos novos saem `SIGABIO-ANO-NÚMERO`, na mesma
   numeração; os já emitidos não mudam. O assunto dos e-mails de pesquisa começa com `[Sigabio]`. Continuam com o nome antigo:
   - LGPD, versão nova de cada texto: política de privacidade, termo de uso, política da pesquisa, aviso de campo da Água e RIPD do CAR.
     Texto novo pede a ciência de todos outra vez: esperar o Jurídico e juntar com outra revisão, se houver.
   - A nota de `fn_apix_resumo_anual`, que o DIMA lê: combinar antes.
   - Os motivos de "Possível redeclaração" já gravados: a rotina diária do CAR os reescreve sozinha.
   - Endereços e códigos internos (`siguc-ac.vercel.app`, `_siguc_pid`, `siguc-ac:coleta:`): não trocar.
3. **E-mails**: o remetente segue `alertas@siguc.sema.ac.gov.br` até existir outro domínio.
4. **Endereço do site**: decidir se muda. Se mudar, o antigo precisa redirecionar, porque há QR impresso, favoritos e aplicativos apontando para ele.
