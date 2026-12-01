const $ = id => document.getElementById(id);
const moeda = v => Number(v || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data = v => v ? new Date(v).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) : 'Data não informada';
let pedidos = [];

function elemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function renderizar() {
  const termo = $('filtroPedidos').value.trim().toLocaleLowerCase('pt-BR');
  const filtrados = pedidos.filter(p => [
    p.id_pedido, p.nome_cliente, p.email_cliente, p.status_pedido
  ].join(' ').toLocaleLowerCase('pt-BR').includes(termo));
  const lista = $('listaPedidos');
  lista.replaceChildren();
  if (!filtrados.length) {
    lista.append(elemento('p','estado', pedidos.length ? 'Nenhum pedido corresponde à busca.' : 'Ainda não há pedidos registrados.'));
    return;
  }
  filtrados.forEach(p => {
    const card = elemento('article','pedido-card');
    const cab = elemento('div','pedido-cabecalho');
    cab.append(elemento('h2','',`Pedido #${p.id_pedido}`), elemento('span','status',p.status_pedido || 'Em processamento'));
    const cliente = elemento('p','cliente',`Cliente: ${p.nome_cliente || 'Não identificado'}`);
    const contato = elemento('p','contato',p.email_cliente || '');
    const quando = elemento('p','data',`Realizado em ${data(p.data_pedido)}`);
    const prazo = p.status_pedido === 'Aguardando pagamento' && p.expira_pagamento_em
      ? elemento('p','data',`Prazo para pagamento: ${data(p.expira_pagamento_em)}`)
      : null;
    const tituloItens = elemento('h3','', 'Produtos do pedido');
    const itens = elemento('ul','itens');
    (p.itens || []).forEach(i => itens.append(elemento('li','',`${i.quantidade} × ${i.nome_produto} — ${moeda(i.subtotal)}`)));
    if (!(p.itens || []).length) itens.append(elemento('li','','Nenhum item detalhado.'));
    const pagamento = elemento('div','dados-pagamento',
      `Pagamento: ${p.forma_pagamento || 'Não informado'} · Situação: ${p.status_pagamento || 'Pendente'}`);
    const rodape = elemento('div','pedido-rodape');
    rodape.append(elemento('span','',`Entrega: ${p.endereco_entrega_pedido || 'Endereço não informado'}`),
      elemento('strong','',moeda(p.valor_total_pedido)));
    const controles = elemento('div','pedido-acoes');
    const seletor = document.createElement('select');
    seletor.setAttribute('aria-label', `Alterar status do pedido ${p.id_pedido}`);
    ['Pago','Em preparação','Concluído','Cancelado'].forEach(status => {
      const op = document.createElement('option');
      op.value = status; op.textContent = status;
      seletor.append(op);
    });
    seletor.value = ['Pago','Em preparação','Concluído','Cancelado'].includes(p.status_pedido) ? p.status_pedido : 'Pago';
    const salvar = elemento('button','', 'Atualizar status');
    salvar.type = 'button';
    salvar.addEventListener('click', () => atualizarStatus(p.id_pedido, seletor.value, salvar));
    controles.append(seletor, salvar);
    card.append(cab,cliente,contato,quando);
    if (prazo) card.append(prazo);
    card.append(tituloItens,itens,pagamento,rodape,controles);
    lista.append(card);
  });
}

async function atualizarStatus(id, status, botao) {
  botao.disabled = true;
  botao.textContent = 'Salvando...';
  try {
    const resposta = await fetch(`/pedido/administracao/${id}/status`, {
      method: 'PATCH', credentials: 'include',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({status_pedido: status})
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível atualizar o status.');
    await carregarPedidos();
  } catch (erro) {
    alert(erro.message);
    botao.disabled = false;
    botao.textContent = 'Atualizar status';
  }
}

async function carregarPedidos() {
  $('listaPedidos').replaceChildren(elemento('p','estado','Carregando pedidos...'));
  try {
    const resposta = await fetch('/pedido/administracao/listar',{credentials:'include',cache:'no-store'});
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível carregar os pedidos.');
    pedidos = dados;
    $('totalPedidos').textContent = String(pedidos.length);
    $('valorPedidos').textContent = moeda(pedidos.reduce((s,p)=>s+Number(p.valor_total_pedido||0),0));
    renderizar();
  } catch (erro) {
    $('listaPedidos').replaceChildren(elemento('p','estado',erro.message));
  }
}
$('filtroPedidos').addEventListener('input',renderizar);
$('atualizarPedidos').addEventListener('click',carregarPedidos);
carregarPedidos();
