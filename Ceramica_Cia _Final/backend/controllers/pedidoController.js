//import { query } from '../database.js';
const { query } = require('../database');
// Funções do controller

const path = require('path');

exports.abrirCrudPedido = (req, res) => {
  // console.log('pedidoController - Rota /abrirCrudPedido - abrir o crudPedido');
  
  const usuario = req.cookies.usuarioLogado; // O cookie deve conter o nome/ID do usuário
  
  // Se o cookie 'usuario' existe (o valor é uma string/nome do usuário)
  if (usuario) {
   res.sendFile(path.join(__dirname, '../../frontend/pedido/pedido.html'));   
  } else {
    // Cookie não existe. Usuário NÃO está logado.
    res.redirect('/login');
  }
  
}

exports.listarPedidos = async (req, res) => {
  try {
    const result = await query('SELECT * FROM pedido ORDER BY id_pedido');
    //  console.log('Resultado do SELECT:', result.rows);//verifica se está retornando algo
    res.json(result.rows);
  } catch (error) {
    console.error('Erro ao listar pedidos:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}


exports.criarPedido = async (req, res) => {
    console.log('Criando pedido visao gerente com dados:', req.body);
  try {
    const { id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa } = req.body;

    const result = await query(
      'INSERT INTO pedido (id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa) VALUES ($1, $2, $3,$4) RETURNING *',
      [id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao criar pedido:', error);



    // Verifica se é erro de violação de constraint NOT NULL
    if (error.code === '23502') {
      return res.status(400).json({
        error: 'Dados obrigatórios não fornecidos'
      });
    }

    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

// FUNÇÃO 2: CRIAR PEDIDO ONLINE (E-COMMERCE - Utiliza CPF de Funcionário Padrão)
exports.criarPedidoOnline = async (req, res) => {
  const cookie = req.cookies && req.cookies.usuarioLogado;
  let usuarioLogado;
  try {
    usuarioLogado = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
  } catch {
    usuarioLogado = null;
  }
  const cliente_pessoa_cpf_pessoa = usuarioLogado && usuarioLogado.cpf_pessoa;
  const { data_pedido, itens } = req.body;
  if (!cliente_pessoa_cpf_pessoa) {
    return res.status(401).json({ error: 'Faça login para realizar um pedido.' });
  }
  if (!Array.isArray(itens) || !itens.length) {
    return res.status(400).json({ error: 'Adicione pelo menos um produto ao pedido.' });
  }
  // A loja não calcula frete nesta versão: o pedido considera somente os produtos.
  const frete = 0;
  try {
    const resultado = await require('../database').transaction(async client => {
      let totalProdutos = 0;
      const itensValidados = [];
      for (const item of itens) {
        const produtoId = Number(item.id_produto);
        const quantidade = Number(item.quantidade);
        if (!Number.isInteger(produtoId) || !Number.isInteger(quantidade) || quantidade < 1) {
          throw new Error('Um dos itens do pedido possui quantidade ou produto inválido.');
        }
        const consulta = await client.query(
          'SELECT id_produto, preco_produto, estoque_produto FROM public.produtos WHERE id_produto = $1 FOR UPDATE',
          [produtoId]
        );
        if (!consulta.rowCount) throw new Error(`Produto ${produtoId} não encontrado.`);
        const produto = consulta.rows[0];
        if (Number(produto.estoque_produto) < quantidade) throw new Error(`Estoque insuficiente para o produto ${produtoId}.`);
        const preco = Number(produto.preco_produto);
        totalProdutos += preco * quantidade;
        itensValidados.push({ produtoId, quantidade, preco });
      }
      const pedido = await client.query(
        `INSERT INTO public.pedidos
         (cliente_cpf_pessoa, data_pedido, status_pedido, valor_total_pedido, endereco_entrega_pedido, expira_pagamento_em)
         VALUES ($1, COALESCE($2::timestamp, CURRENT_TIMESTAMP), 'Aguardando pagamento', $3, $4, CURRENT_TIMESTAMP + INTERVAL '24 hours')
         RETURNING id_pedido, valor_total_pedido, expira_pagamento_em`,
        [String(cliente_pessoa_cpf_pessoa).trim(), data_pedido || null, totalProdutos + frete, null]
      );
      const id = pedido.rows[0].id_pedido;
      for (const item of itensValidados) {
        await client.query(
          `INSERT INTO public.pedido_has_produto (pedido_id, produto_id, quantidade_produto, preco_unitario)
           VALUES ($1, $2, $3, $4)`,
          [id, item.produtoId, item.quantidade, item.preco]
        );
        await client.query('UPDATE public.produtos SET estoque_produto = estoque_produto - $1 WHERE id_produto = $2', [item.quantidade, item.produtoId]);
      }
      return { ...pedido.rows[0], valor_produtos: totalProdutos, valor_frete: frete };
    });
    return res.status(201).json(resultado);
  } catch (error) {
    console.error('Erro ao criar pedido online:', error);
    if (error.code === '23503') return res.status(400).json({ error: 'Cliente ou produto não encontrado nas tabelas originais do banco.' });
    return res.status(400).json({ error: error.message || 'Não foi possível criar o pedido.' });
  }
};


// Lista de pedidos da loja para a administração.
// O acesso é validado no servidor: apenas funcionários podem consultar todos os pedidos.
exports.listarPedidosAdministracao = async (req, res) => {
  try {
    const cookie = req.cookies && req.cookies.usuarioLogado;
    const usuario = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
    if (!usuario?.cpf_pessoa) return res.status(401).json({ error: 'Faça login para continuar.' });

    const funcionario = await query(
      'SELECT 1 FROM public.funcionarios WHERE pessoa_cpf_pessoa = $1',
      [usuario.cpf_pessoa]
    );
    if (!funcionario.rowCount) return res.status(403).json({ error: 'Acesso permitido somente à administração.' });

    const resultado = await query(`
      SELECT p.id_pedido, p.data_pedido, p.status_pedido, p.valor_total_pedido, p.expira_pagamento_em,
             p.endereco_entrega_pedido, pe.nome_pessoa AS nome_cliente,
             pe.email_pessoa AS email_cliente,
             pg.forma_pagamento, pg.status_pagamento, pg.data_pagamento,
             COALESCE((
               SELECT json_agg(json_build_object(
                 'id_produto', pr.id_produto,
                 'nome_produto', pr.nome_produto,
                 'quantidade', it.quantidade_produto,
                 'preco_unitario', it.preco_unitario,
                 'subtotal', it.quantidade_produto * it.preco_unitario
               ) ORDER BY pr.nome_produto)
               FROM public.pedido_has_produto it
               JOIN public.produtos pr ON pr.id_produto = it.produto_id
               WHERE it.pedido_id = p.id_pedido
             ), '[]'::json) AS itens
      FROM public.pedidos p
      JOIN public.clientes c ON c.pessoa_cpf_pessoa = p.cliente_cpf_pessoa
      JOIN public.pessoas pe ON pe.cpf_pessoa = c.pessoa_cpf_pessoa
      LEFT JOIN public.pagamentos pg ON pg.pedido_id = p.id_pedido
      ORDER BY p.data_pedido DESC, p.id_pedido DESC
    `);
    return res.json(resultado.rows);
  } catch (error) {
    console.error('Erro ao listar pedidos para administração:', error);
    return res.status(500).json({ error: 'Não foi possível carregar os pedidos.' });
  }
};

// Histórico de compras do cliente autenticado. O CPF vem exclusivamente do cookie.
exports.listarMeusPedidos = async (req, res) => {
  try {
    const cookie = req.cookies && req.cookies.usuarioLogado;
    const usuario = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
    if (!usuario?.cpf_pessoa) return res.status(401).json({ error: 'Faça login para consultar seus pedidos.' });

    const cliente = await query(
      'SELECT 1 FROM public.clientes WHERE pessoa_cpf_pessoa = $1',
      [usuario.cpf_pessoa]
    );
    if (!cliente.rowCount) return res.status(403).json({ error: 'Esta conta não possui cadastro de cliente.' });

    const resultado = await query(`
      SELECT p.id_pedido, p.data_pedido, p.status_pedido, p.valor_total_pedido, p.expira_pagamento_em,
             p.endereco_entrega_pedido, pg.forma_pagamento, pg.status_pagamento,
             COALESCE((
               SELECT json_agg(json_build_object(
                 'id_produto', pr.id_produto,
                 'nome_produto', pr.nome_produto,
                 'quantidade', it.quantidade_produto,
                 'preco_unitario', it.preco_unitario,
                 'subtotal', it.quantidade_produto * it.preco_unitario
               ) ORDER BY pr.nome_produto)
               FROM public.pedido_has_produto it
               JOIN public.produtos pr ON pr.id_produto = it.produto_id
               WHERE it.pedido_id = p.id_pedido
             ), '[]'::json) AS itens
      FROM public.pedidos p
      LEFT JOIN public.pagamentos pg ON pg.pedido_id = p.id_pedido
      WHERE p.cliente_cpf_pessoa = $1
      ORDER BY p.data_pedido DESC, p.id_pedido DESC
    `, [usuario.cpf_pessoa]);
    return res.json(resultado.rows);
  } catch (error) {
    console.error('Erro ao carregar histórico do cliente:', error);
    return res.status(500).json({ error: 'Não foi possível carregar seus pedidos.' });
  }
};

exports.obterPedido = async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    // console.log("estou no obter pedido id="+ id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID deve ser um número válido' });
    }

    const result = await query(
      'SELECT * FROM pedido WHERE id_pedido = $1',
      [id]
    );

    //console.log(result)

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Erro ao obter pedido:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

exports.atualizarPedido = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

    const { data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa } = req.body;

    // Verifica se o pedido existe
    const existing = await query('SELECT * FROM pedido WHERE id_pedido = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado' });
    }
    // Atualiza o pedido
    const sql = `
      UPDATE pedido
      SET data_pedido = $1,
          cliente_pessoa_cpf_pessoa = $2,
          funcionario_pessoa_cpf_pessoa = $3
      WHERE id_pedido = $4
      RETURNING *
    `;
    const values = [data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa, id];

    const updateResult = await query(sql, values);
    return res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Erro ao atualizar pedido:', error);
    return res.status(500).json({ error: 'Erro interno do servidor' });
  }
};


exports.deletarPedido = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    // Verifica se a pedido existe
    const existingPersonResult = await query(
      'SELECT * FROM pedido WHERE id_pedido = $1',
      [id]
    );

    if (existingPersonResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido não encontrada' });
    }

    // Deleta a pedido (as constraints CASCADE cuidarão das dependências)
    await query(
      'DELETE FROM pedido WHERE id_pedido = $1',
      [id]
    );

    res.status(204).send();
  } catch (error) {
    console.error('Erro ao deletar pedido:', error);

    // Verifica se é erro de violação de foreign key (dependências)
    if (error.code === '23503') {
      return res.status(400).json({
        error: 'Não é possível deletar pedido com dependências associadas'
      });
    }

    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}




// Alterações de status administrativas: os itens e valores do pedido são imutáveis.
exports.atualizarStatusAdministracao = async (req, res) => {
  try {
    const cookie = req.cookies?.usuarioLogado;
    const usuario = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
    if (!usuario?.cpf_pessoa) return res.status(401).json({ error: 'Faça login para continuar.' });
    const funcionario = await query('SELECT 1 FROM public.funcionarios WHERE pessoa_cpf_pessoa = $1', [usuario.cpf_pessoa]);
    if (!funcionario.rowCount) return res.status(403).json({ error: 'Acesso permitido somente à administração.' });

    const id = Number(req.params.id);
    const status = String(req.body.status_pedido || '').trim();
    const permitidos = ['Pago', 'Em preparação', 'Concluído', 'Cancelado'];
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Pedido inválido.' });
    if (!permitidos.includes(status)) return res.status(400).json({ error: 'Status não permitido.' });

    const resultado = await require('../database').transaction(async client => {
      const pedido = await client.query(
        `SELECT id_pedido, status_pedido, valor_total_pedido, expira_pagamento_em
         FROM public.pedidos WHERE id_pedido = $1 FOR UPDATE`, [id]
      );
      if (!pedido.rowCount) throw Object.assign(new Error('Pedido não encontrado.'), { code: 'P0002' });
      const atual = pedido.rows[0];
      if (atual.status_pedido === 'Cancelado') throw Object.assign(new Error('Este pedido já foi cancelado.'), { code: 'P0001' });
      if (status === 'Cancelado' && atual.status_pedido !== 'Aguardando pagamento') {
        throw Object.assign(new Error('Somente pedidos aguardando pagamento podem ser cancelados por esta tela.'), { code: 'P0001' });
      }
      if (status === 'Pago' && !['Aguardando pagamento', 'Pago'].includes(atual.status_pedido)) {
        throw Object.assign(new Error('Este pedido não pode voltar para o status Pago.'), { code: 'P0001' });
      }
      if (status === 'Em preparação' && !['Pago', 'Em preparação'].includes(atual.status_pedido)) {
        throw Object.assign(new Error('O pedido precisa estar pago antes de entrar em preparação.'), { code: 'P0001' });
      }
      if (status === 'Concluído' && !['Em preparação', 'Concluído'].includes(atual.status_pedido)) {
        throw Object.assign(new Error('O pedido precisa estar em preparação antes de ser concluído.'), { code: 'P0001' });
      }
      if (atual.status_pedido === 'Aguardando pagamento' && atual.expira_pagamento_em && new Date(atual.expira_pagamento_em) <= new Date()) {
        await client.query("UPDATE public.pedidos SET status_pedido = 'Cancelado' WHERE id_pedido = $1", [id]);
        throw Object.assign(new Error('O prazo de pagamento terminou e o pedido foi cancelado.'), { code: 'P0001' });
      }
      if (status === 'Cancelado' && atual.status_pedido === 'Aguardando pagamento') {
        await client.query(`
          UPDATE public.produtos pr
          SET estoque_produto = pr.estoque_produto + itens.quantidade
          FROM (
            SELECT produto_id, SUM(quantidade_produto)::integer AS quantidade
            FROM public.pedido_has_produto
            WHERE pedido_id = $1
            GROUP BY produto_id
          ) itens
          WHERE pr.id_produto = itens.produto_id
        `, [id]);
      }
      if (status === 'Pago') {
        await client.query(
          `INSERT INTO public.pagamentos (pedido_id, forma_pagamento, status_pagamento, valor_pagamento, data_pagamento)
           VALUES ($1, 'Confirmado pela administração', 'Aprovado', $2, CURRENT_TIMESTAMP)
           ON CONFLICT (pedido_id) DO UPDATE SET status_pagamento = 'Aprovado', data_pagamento = CURRENT_TIMESTAMP`,
          [id, atual.valor_total_pedido]
        );
      }
      const atualizado = await client.query(
        'UPDATE public.pedidos SET status_pedido = $1 WHERE id_pedido = $2 RETURNING id_pedido, status_pedido',
        [status, id]
      );
      return atualizado.rows[0];
    });
    return res.json(resultado);
  } catch (error) {
    if (['P0001','P0002'].includes(error.code)) return res.status(error.code === 'P0002' ? 404 : 409).json({ error: error.message });
    console.error('Erro ao atualizar status do pedido:', error);
    return res.status(500).json({ error: 'Não foi possível atualizar o pedido.' });
  }
};

// Prepara o pagamento de um pedido pendente pertencente ao cliente autenticado.
exports.prepararPagamentoCliente = async (req, res) => {
  try {
    const cookie = req.cookies?.usuarioLogado;
    const usuario = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
    if (!usuario?.cpf_pessoa) return res.status(401).json({ error: 'Faça login para continuar.' });
    const id = Number(req.params.id);
    const pedido = await query(
      `SELECT id_pedido, valor_total_pedido, expira_pagamento_em
       FROM public.pedidos
       WHERE id_pedido = $1 AND cliente_cpf_pessoa = $2
         AND status_pedido = 'Aguardando pagamento'`,
      [id, usuario.cpf_pessoa]
    );
    if (!pedido.rowCount) return res.status(404).json({ error: 'Pedido não encontrado ou não está disponível para pagamento.' });
    if (pedido.rows[0].expira_pagamento_em && new Date(pedido.rows[0].expira_pagamento_em) <= new Date()) {
      return res.status(410).json({ error: 'O prazo para pagamento terminou. Este pedido será cancelado automaticamente.' });
    }
    return res.json(pedido.rows[0]);
  } catch (error) {
    console.error('Erro ao preparar pagamento do pedido:', error);
    return res.status(500).json({ error: 'Não foi possível abrir o pagamento.' });
  }
};
