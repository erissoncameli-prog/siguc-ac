// Conta nova de pesquisador (pages/cadastro-pesquisador.html)
$('c-tit').innerHTML = ptOpcoes(PT_TITULACAO); $('c-area').innerHTML = ptOpcoes(PT_AREA)
$('form-cad').addEventListener('submit', async ev => {
  ev.preventDefault(); ptCaixa('erro-msg', '')
  const v = Object.fromEntries(['nome', 'cpf', 'rg', 'tel', 'inst', 'tit', 'area', 'esp', 'lattes', 'email'].map(c => [c, $('c-' + c).value.trim()])), senha = $('c-senha').value, falta = ptSenhaFalta(senha)
  if (!ptErros([
    v.nome.split(/\s+/).length < 2 && ['c-nome', 'Escreva o nome e o sobrenome.'], !validarCPF(v.cpf) && ['c-cpf', 'Este CPF não existe. Confira os números.'],
    !v.rg && ['c-rg', 'Escreva o RG.'], v.tel.replace(/\D/g, '').length < 8 && ['c-tel', 'Escreva o telefone com o DDD.'],
    !v.inst && ['c-inst', 'Escreva a sua instituição.'], !v.tit && ['c-tit', 'Escolha a titulação.'], !v.area && ['c-area', 'Escolha a área.'],
    !ptEmailOk(v.email) && ['c-email', 'Escreva um e-mail válido.'], falta.length && ['c-senha', 'Falta ' + falta.join(', ') + '.'], !falta.length && senha !== $('c-senha2').value && ['c-senha2', 'As senhas estão diferentes.'],
  ])) return
  const volta = ptEspera($('btn-cad'), 'Criando a conta…')
  try {
    await ptPronto
    const dup = (await db.rpc('verificar_pesquisador_duplicado', { p_email: v.email, p_cpf: v.cpf.replace(/\D/g, '') })).data
    if (dup?.existe) { ptErros([[dup.motivo === 'cpf' ? 'c-cpf' : 'c-email', `Já existe uma conta com este ${dup.motivo === 'cpf' ? 'CPF' : 'e-mail'}. Entre com ela ou peça uma senha nova.`]]); return volta() }
    const dados = { nome_completo: v.nome, cpf: v.cpf, rg: v.rg, telefone: v.tel, instituicao: v.inst, titulacao: v.tit, area_formacao: v.area, especialidade: v.esp || null, lattes: v.lattes || null }
    const { data, error } = await db.auth.signUp({ email: v.email, password: senha, options: { data: dados } })
    if (error) { ptCaixa('erro-msg', /already registered/i.test(error.message) ? 'Este e-mail já tem conta. Entre com ela ou peça uma senha nova.' : 'Não foi possível criar a conta: ' + error.message); return volta() }
    if (data.session && data.user) {   // sem confirmação de e-mail: entra na hora
      await db.from('pesquisadores').insert({ user_id: data.user.id, email: v.email, ...dados })
      return location.replace('portal-pesquisador.html')
    }
    $('form-panel').hidden = true; $('sucesso-panel').hidden = false; scrollTo(0, 0)
    $('sucesso-txt').textContent = `Enviamos um link para ${v.email}. Abra o link e depois entre com a sua senha. Se não chegar, veja a pasta de spam.`
  } catch (_) { ptCaixa('erro-msg', 'Não foi possível criar a conta agora. Tente de novo.'); volta() }
})
