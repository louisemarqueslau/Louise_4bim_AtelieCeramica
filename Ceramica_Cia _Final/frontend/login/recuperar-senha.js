const $ = (id) => document.getElementById(id);
const emailInput = $('emailRecuperacao');
const mensagem = $('mensagem');
const statusEnvio = $('statusEnvio');
const emailDaUrl = new URLSearchParams(window.location.search).get('email');
if (emailDaUrl) emailInput.value = emailDaUrl;

function mostrarMensagem(texto, erro = false) {
  mensagem.textContent = texto;
  mensagem.style.color = erro ? '#a13e52' : '#844353';
}

$('enviarCodigo').addEventListener('click', async () => {
  const email = emailInput.value.trim().toLowerCase();
  if (!emailInput.checkValidity() || !email) {
    mostrarMensagem('Informe um endereço de e-mail válido.', true);
    return;
  }
  const botao = $('enviarCodigo');
  botao.disabled = true;
  botao.textContent = 'Enviando...';
  try {
    const resposta = await fetch('/login/solicitarCodigoRecuperacao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível enviar o código.');
    statusEnvio.textContent = dados.mensagem || 'Se o e-mail estiver cadastrado, enviaremos um código.';
    $('formRedefinicao').hidden = false;
    $('codigoRecuperacao').focus();
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  } finally {
    botao.disabled = false;
    botao.textContent = 'Enviar código novamente';
  }
});

$('salvarSenhaRecuperada').addEventListener('click', async () => {
  const email = emailInput.value.trim().toLowerCase();
  const codigo = $('codigoRecuperacao').value.trim();
  const nova_senha = $('senhaRecuperacao').value;
  const confirmar = $('confirmarSenha').value;
  if (!/^\d{6}$/.test(codigo)) return mostrarMensagem('Informe o código de 6 dígitos recebido.', true);
  if (nova_senha.length < 5) return mostrarMensagem('A senha precisa ter pelo menos 5 caracteres.', true);
  if (nova_senha !== confirmar) return mostrarMensagem('As senhas não coincidem.', true);

  const botao = $('salvarSenhaRecuperada');
  botao.disabled = true;
  try {
    const resposta = await fetch('/login/redefinirSenhaComCodigo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, codigo, nova_senha })
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível redefinir a senha.');
    mostrarMensagem('Senha alterada com sucesso! Você já pode entrar com a nova senha.');
    $('formRedefinicao').hidden = true;
    setTimeout(() => { window.location.href = '/login'; }, 1800);
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  } finally {
    botao.disabled = false;
  }
});
