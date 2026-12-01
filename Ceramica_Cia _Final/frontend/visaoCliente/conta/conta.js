const $=id=>document.getElementById(id);let usuario=null;
async function iniciar(){try{const r=await fetch('/login/perfil',{credentials:'include',cache:'no-store'});if(!r.ok)throw Error();const perfil=await r.json();usuario=perfil;$('saudacao').textContent=`Olá, ${perfil.nome_pessoa||'usuário'}!`;$('nome').value=perfil.nome_pessoa||'';$('email').value=perfil.email_pessoa||'';$('endereco').value=perfil.endereco_pessoa||'';$('nascimento').value=(perfil.data_nascimento_pessoa||'').slice(0,10);$('adminLink').hidden=!perfil.ehFuncionario;}catch(e){location.href='/login';}}
$('abrirDados').addEventListener('click',()=>{$('inicioConta').hidden=true;$('painelDados').hidden=false;});
$('voltarConta').addEventListener('click',()=>{$('painelDados').hidden=true;$('inicioConta').hidden=false;});
$('dadosForm').addEventListener('submit',async e=>{e.preventDefault();$('msgDados').textContent='Salvando...';try{const r=await fetch('/login/alterarDados',{method:'PUT',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({nome_pessoa:$('nome').value,email_pessoa:$('email').value,endereco_pessoa:$('endereco').value,data_nascimento_pessoa:$('nascimento').value||null})});const d=await r.json();if(!r.ok)throw Error(d.error||'Não foi possível salvar.');$('saudacao').textContent=`Olá, ${$('nome').value}!`;$('msgDados').textContent='Dados atualizados!';}catch(e){$('msgDados').textContent=e.message;}});
$('senhaForm').addEventListener('submit',async e=>{e.preventDefault();if($('novaSenha').value!==$('confirmaSenha').value){$('msgSenha').textContent='As senhas não coincidem.';return;}try{const r=await fetch('/login/alterarSenha',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({senha_atual:$('senhaAtual').value,nova_senha:$('novaSenha').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'Não foi possível alterar.');$('msgSenha').textContent='Senha alterada com sucesso.';$('senhaForm').reset();}catch(e){$('msgSenha').textContent=e.message;}});
$('sair').addEventListener('click',async()=>{await fetch('/login/logout',{credentials:'include'});location.href='/loja';});iniciar();


// Histórico de pedidos do cliente autenticado
const moedaPedido = valor => Number(valor || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const dataPedido = valor => valor ? new Date(valor).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'}) : 'Data não informada';
const prazoPedido = valor => valor ? new Date(valor).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'}) : '';

async function carregarMeusPedidos() {
  const lista = $('listaMeusPedidos');
  lista.replaceChildren();
  const carregando = document.createElement('p');
  carregando.textContent = 'Carregando seus pedidos...';
  lista.append(carregando);
  try {
    const resposta = await fetch('/pedido/meus', {credentials:'include', cache:'no-store'});
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível carregar seus pedidos.');
    lista.replaceChildren();
    if (!dados.length) {
      const vazio = document.createElement('div');
      vazio.className = 'pedidos-vazio';
      vazio.textContent = 'Você ainda não realizou nenhum pedido. Suas próximas peças favoritas aparecerão aqui!';
      lista.append(vazio);
      return;
    }
    dados.forEach(pedido => {
      const card = document.createElement('article');
      card.className = 'pedido-cliente-card';
      const topo = document.createElement('div');
      topo.className = 'pedido-cliente-topo';
      const titulo = document.createElement('h3');
      titulo.textContent = `Pedido #${pedido.id_pedido}`;
      const status = document.createElement('span');
      status.className = 'pedido-status';
      status.textContent = pedido.status_pedido || 'Em processamento';
      topo.append(titulo, status);
      const meta = document.createElement('p');
      meta.className = 'pedido-meta';
      meta.textContent = `Realizado em ${dataPedido(pedido.data_pedido)}`;
      const itens = document.createElement('ul');
      itens.className = 'pedido-itens';
      (pedido.itens || []).forEach(item => {
        const li = document.createElement('li');
        li.textContent = `${item.quantidade} × ${item.nome_produto} — ${moedaPedido(item.subtotal)}`;
        itens.append(li);
      });
      const rodape = document.createElement('div');
      rodape.className = 'pedido-cliente-rodape';
      const pagamento = document.createElement('span');
      pagamento.textContent = pedido.forma_pagamento ? `Pagamento: ${pedido.forma_pagamento}` : 'Pagamento: aguardando';
      const total = document.createElement('strong');
      total.textContent = moedaPedido(pedido.valor_total_pedido);
      rodape.append(pagamento, total);
      card.append(topo, meta, itens, rodape);
      if (pedido.status_pedido === 'Aguardando pagamento') {
        const prazo = document.createElement('p');
        prazo.className = 'pedido-prazo';
        prazo.textContent = pedido.expira_pagamento_em
          ? `Pague até ${prazoPedido(pedido.expira_pagamento_em)}. Após esse horário, o pedido será cancelado automaticamente.`
          : 'Este pedido aguarda pagamento.';
        const pagar = document.createElement('button');
        pagar.type = 'button';
        pagar.className = 'pedido-pagar';
        pagar.textContent = 'Pagar pedido';
        pagar.addEventListener('click', async () => {
          pagar.disabled = true;
          pagar.textContent = 'Abrindo pagamento...';
          try {
            const r = await fetch(`/pedido/${pedido.id_pedido}/preparar-pagamento`, {method:'POST', credentials:'include'});
            const dados = await r.json();
            if (!r.ok) throw new Error(dados.error || 'Não foi possível abrir o pagamento.');
            localStorage.setItem('dadosPagamento', JSON.stringify({
              id_pedido: dados.id_pedido,
              valor_produtos: Number(dados.valor_total_pedido),
              valor_total: Number(dados.valor_total_pedido)
            }));
            location.href = '/visaoCliente/pagamento/pagamento.html';
          } catch (erro) {
            alert(erro.message);
            carregarMeusPedidos();
          }
        });
        card.append(prazo, pagar);
      }
      lista.append(card);
    });
  } catch (erro) {
    lista.replaceChildren();
    const aviso = document.createElement('p');
    aviso.className = 'pedidos-erro';
    aviso.textContent = erro.message;
    lista.append(aviso);
  }
}

$('abrirPedidos')?.addEventListener('click', () => {
  $('inicioConta').hidden = true;
  $('painelDados').hidden = true;
  $('painelPedidos').hidden = false;
  carregarMeusPedidos();
});
$('voltarPedidos')?.addEventListener('click', () => {
  $('painelPedidos').hidden = true;
  $('inicioConta').hidden = false;
});
