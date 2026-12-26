-- 424: aviso do portal do pesquisador, v2.0. APLICAR SÓ DEPOIS DE pages/privacidade-pesquisador.html ESTAR NO AR (o texto aponta para ela).
-- A v1.1 dizia que nada usa posição nem câmera (o aplicativo de campo usa) e que o QR mostra só número, validade e situação (mostra o nome).
-- Versão nova pede a ciência de novo, uma vez, na próxima entrada no portal.
INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
SELECT d.id, '2.0', CURRENT_DATE, 'Corrige o que é dito sobre posição, câmera e QR, inclui o aplicativo de campo e aponta para a política própria.', $md$
A **SEMA-AC** usa seus dados para analisar o pedido de pesquisa, emitir a autorização e acompanhar o trabalho na Unidade de Conservação. Isso é dever previsto em lei. Por isso pedimos só a sua ciência, e não o seu consentimento.

## O que guardamos

- **Cadastro**: nome, CPF, RG, e-mail, telefone, instituição, formação e, se você quiser, endereço.
- **Pedido**: projeto, equipe, documentos, pareceres e histórico.
- **Acesso**: data, hora, endereço IP e navegador.

Antes de incluir alguém na equipe, avise a pessoa e mostre a política a ela.

## No aplicativo de campo

- Sua posição é lida quando você registra a entrada ou a saída e enquanto a tela de coleta está aberta. Com o aplicativo fechado, nada é lido.
- A câmera só é usada pelo gestor da UC, para ler o QR da credencial. A imagem não é guardada.

## O que outras pessoas podem ver

- O QR da autorização e o da credencial mostram seu nome, sua instituição, o título, a validade e a situação.
- Se a SEMA enviar as coletas ao SiBBr, que é público, o nome de quem coletou vai junto.
- CPF, RG, e-mail, telefone e endereço nunca aparecem em página pública.

## Seus direitos

Você pode ver, corrigir ou pedir a exclusão dos seus dados em **Meus dados**, na parte **Privacidade**. A resposta sai em até 15 dias.

O texto completo está na [Política de Privacidade da Área do Pesquisador](/pages/privacidade-pesquisador.html).
$md$
FROM lgpd_documentos d
WHERE d.tipo = 'aviso_pesquisa' AND d.app = 'pesquisa' AND NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes v WHERE v.documento_id = d.id AND v.versao = '2.0');
