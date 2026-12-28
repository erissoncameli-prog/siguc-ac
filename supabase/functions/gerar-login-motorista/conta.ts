// Quando o e-mail pedido já tem conta, diz se o acesso do motorista pode usá-la. Usar = trocar a senha dela, por isso só vale para
// conta sem dono. Devolve o motivo da recusa, ou null. Separado do index.ts para ter teste (tests/acesso-motorista.test.js).

// Onde uma conta pode ter dono: tabela e a coluna que aponta para ela. Cadastro novo com acesso próprio entra aqui.
const DONOS: [string, string][] = [
  ["usuarios", "id"], ["brigadistas", "usuario_id"], ["monitores_biodiversidade", "usuario_id"], ["pesquisadores", "user_id"],
]

// deno-lint-ignore no-explicit-any
export async function recusaDaConta(admin: any, contaId: string, motoristaId: string, loginDoProprioCpf: boolean): Promise<string | null> {
  // Consulta que falha recusa: na dúvida, não mexe na conta de ninguém
  const tem = async (tabela: string, coluna: string, fora?: string) => {
    let q = admin.from(tabela).select(coluna).eq(coluna, contaId)
    if (fora) q = q.neq("id", fora)
    const { data, error } = await q.limit(1)
    if (error) throw new Error("não foi possível conferir se a conta já é de alguém. Tente de novo.")
    return data.length > 0
  }
  if (await tem("frota_motoristas", "usuario_id", motoristaId)) return "já é a conta de outro motorista."
  for (const [tabela, coluna] of DONOS) {
    // O login feito com o CPF desta mesma ficha é dela: sobra de uma tentativa que parou no meio
    if (tabela === "usuarios" && loginDoProprioCpf) continue
    if (await tem(tabela, coluna)) return "já é a conta de alguém no SIGUC. Use outro e-mail ou ligue o motorista à conta que já existe."
  }
  return null
}
