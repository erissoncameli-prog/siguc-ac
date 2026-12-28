// Quando o e-mail pedido já tem conta, diz se o acesso novo (motorista, brigadista) pode usá-la. Usar = trocar a senha dela, por isso
// só vale para conta sem dono. Devolve o motivo da recusa, ou null. Teste: tests/acesso-conta.test.js.

// Quem pode ser dono de uma conta: tabela e a coluna que aponta para ela. Cadastro novo com acesso próprio entra aqui.
const DONOS: Record<string, string> = {
  frota_motoristas: "usuario_id", brigadistas: "usuario_id", monitores_biodiversidade: "usuario_id", pesquisadores: "user_id",
}

interface Pedido {
  tabela: string                                  // o cadastro que pede o acesso
  id: string                                      // a ficha dele
  aceitaUsuario: (perfil: string) => boolean      // conta de usuário que é sobra de uma tentativa que parou no meio
  saida: string                                   // o que a pessoa pode fazer
}

// deno-lint-ignore no-explicit-any
export async function recusaDaConta(admin: any, contaId: string, p: Pedido): Promise<string | null> {
  // Consulta que falha recusa: na dúvida, não mexe na conta de ninguém
  // deno-lint-ignore no-explicit-any
  const ler = async (q: any) => {
    const { data, error } = await q.limit(1)
    if (error) throw new Error("não foi possível conferir se a conta já é de alguém. Tente de novo.")
    return data[0]
  }
  for (const [tabela, coluna] of Object.entries(DONOS)) {
    const q = admin.from(tabela).select("id").eq(coluna, contaId)
    if (await ler(tabela === p.tabela ? q.neq("id", p.id) : q)) return `já é a conta de outra pessoa. ${p.saida}`
  }
  const usuario = await ler(admin.from("usuarios").select("id, perfil").eq("id", contaId))
  return usuario && !p.aceitaUsuario(usuario.perfil) ? `já é a conta de alguém no Sigabio. ${p.saida}` : null
}
