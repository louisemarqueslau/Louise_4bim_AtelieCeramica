const express = require('express');
const app = express();
const path = require('path');

const cookieParser = require('cookie-parser');

// Importar a configuração do banco PostgreSQL
const db = require('./database'); // Ajuste o caminho conforme necessário

// Configurações do servidor - quando em produção, você deve substituir o IP e a porta pelo do seu servidor remoto
//const HOST = '192.168.1.100'; // Substitua pelo IP do seu servidor remoto
const HOST = 'localhost'; // Para desenvolvimento local
const PORT_FIXA = 3001; // Porta fixa

// Cookie precisa ser lido antes da proteção das páginas administrativas e dos arquivos estáticos.
app.use(cookieParser());

// Protege também o acesso direto às páginas administrativas (não apenas o botão do menu).
app.use('/administrador', async (req, res, next) => {
  try {
    const cookie = req.cookies.usuarioLogado;
    if (!cookie) return res.redirect('/login');
    const usuario = typeof cookie === 'string' ? JSON.parse(cookie) : cookie;
    if (!usuario?.cpf_pessoa) return res.redirect('/login');
    const acesso = await db.query('SELECT 1 FROM funcionarios WHERE pessoa_cpf_pessoa = $1', [usuario.cpf_pessoa]);
    if (!acesso.rows.length) return res.status(403).send('Acesso restrito a funcionários cadastrados.');
    next();
  } catch (error) {
    console.error('Falha ao validar acesso administrativo:', error);
    return res.redirect('/login');
  }
});

// serve a pasta frontend como arquivos estáticos

const caminhoFrontend = path.join(__dirname, '../frontend');
console.log('Caminho frontend:', caminhoFrontend);

app.use(express.static(caminhoFrontend));

// >>>>>>>>>>> SERVINDO PASTA DE IMAGENS <<<<<<<<<<

const caminhoImagensProduto = path.join(__dirname, '../imagens', 'produto');
console.log('Caminho Imagens Produto:', caminhoImagensProduto);

// Mapeamos a pasta real para a rota virtual '/imagens-produtos'
// A URL para acessar as imagens será: http://localhost:3001/imagens-produtos/nome_da_imagem.jpeg
app.use('/imagens-produtos', express.static(caminhoImagensProduto));

// >>>>>>>>>>> FIM DO AJUSTE <<<<<<<<<<

// Middlewares
app.use(express.json());

// Middleware para permitir CORS (Cross-Origin Resource Sharing)
// Isso é útil se você estiver fazendo requisições de um frontend que está rodando em um domínio diferente
// ou porta do backend.
// Em produção, você deve restringir isso para domínios específicos por segurança.
// Aqui, estamos permitindo qualquer origem, o que é útil para desenvolvimento, mas deve ser ajustado em produção.
app.use((req, res, next) => {
  const allowedOrigins = ['http://127.0.0.1:5500', 'http://localhost:5500', 'http://localhost:5501', 'http://127.0.0.1:5501', 'http://localhost:3000', 'http://localhost:5432', 'http://localhost:3001/loja'];
  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  res.header('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200); // <-- responde ao preflight
  }

  next();
});



// Middleware para adicionar a instância do banco de dados às requisições
app.use((req, res, next) => {
  req.db = db;
  next();
});



// Middleware de tratamento de erros JSON malformado
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'JSON malformado',
      message: 'Verifique a sintaxe do JSON enviado'
    });
  }
  next(err);
});

// só mexa nessa parte
/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// Importando as rotas
// const loginRoutes = require('./routes/loginRoutes');
// app.use('/login', loginRoutes);

const menuRoutes = require('./routes/menuRoutes');
app.use('/menu', menuRoutes);

const imageRoutes = require('./routes/imageRoutes');
app.use('/', imageRoutes); // Rota /upload-image

const cargoRoutes = require('./routes/cargoRoutes');
app.use('/cargo', cargoRoutes);

const forma_pagamentoRoutes = require('./routes/forma_pagamentoRoutes');
app.use('/forma_pagamento', forma_pagamentoRoutes);

const produtoRoutes = require('./routes/produtoRoutes');
app.use('/produto', produtoRoutes);

const categoriaRoutes = require('./routes/categoriaRoutes');
app.use('/categoria', categoriaRoutes);

const pedidoRoutes = require('./routes/pedidoRoutes');
app.use('/pedido', pedidoRoutes);



const pedido_has_produtoRoutes = require('./routes/pedido_has_produtoRoutes');
app.use('/pedido_has_produto', pedido_has_produtoRoutes);

//clienteRoutes tem que vir antes de pessoaRoutes
const clienteRoutes = require('./routes/clienteRoutes');
app.use('/cliente', clienteRoutes);

//funcionarioRoutes tem que vir antes de pessoaRoutes
const funcionarioRoutes = require('./routes/funcionarioRoutes');
app.use('/funcionario', funcionarioRoutes);

const pessoaRoutes = require('./routes/pessoaRoutes');
app.use('/pessoa', pessoaRoutes);


const loginRoutes = require('./routes/loginRoutes');
app.use('/login', loginRoutes);

const pagamentoRoutes = require('./routes/pagamentoRoutes');
app.use('/pagamento', pagamentoRoutes);


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

// Atalho para a visão administrativa (usa o mesmo frontend e backend da loja).
app.get('/administrador', (req, res) => {
  res.redirect('/administrador/menu/menu.html');
});

// Página inicial da loja (visão do cliente)
app.get('/', (req, res) => res.redirect('/loja'));

app.get('/recuperar-senha', (req, res) => {
  res.sendFile(path.join(caminhoFrontend, 'login', 'recuperar-senha.html'));
});

app.get('/minha-conta', (req, res) => {
  res.sendFile(path.join(caminhoFrontend, 'visaoCliente', 'conta', 'conta.html'));
});

app.get('/loja', (req, res) => {
  res.sendFile(path.join(caminhoFrontend, 'visaoCliente', 'inicio', 'inicio.html'));
});

// Atalhos públicos para login e carrinho. O carrinho pode ser consultado
// sem autenticação; a autenticação é exigida somente ao finalizar a compra.
app.get('/entrar', (req, res) => res.redirect('/login'));
app.get('/carrinho', (req, res) => {
  res.sendFile(path.join(caminhoFrontend, 'visaoCliente', 'carrinho', 'carrinho.html'));
});


// Rota para testar a conexão com o banco
app.get('/health', async (req, res) => {
  try {
    const connectionTest = await db.testConnection();

    if (connectionTest) {
      res.status(200).json({
        status: 'OK',
        message: 'Servidor e banco de dados funcionando',
        database: 'PostgreSQL',
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(500).json({
        status: 'ERROR',
        message: 'Problema na conexão com o banco de dados',
        database: 'PostgreSQL',
        timestamp: new Date().toISOString()
      });
    }
  } catch (error) {
    console.error('Erro no health check:', error);
    res.status(500).json({
      status: 'ERROR',
      message: 'Erro interno do servidor',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Middleware global de tratamento de erros
app.use((err, req, res, next) => {
  console.error('Erro não tratado:', err);

  res.status(500).json({
    error: 'Erro interno do servidor',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Algo deu errado',
    timestamp: new Date().toISOString()
  });
});


// Middleware para rotas não encontradas (404)
app.use((req, res) => {
  res.status(404).json({
    error: 'Rota não encontrada',
    message: `A rota ${req.originalUrl} não existe`,
    timestamp: new Date().toISOString()
  });
});



// Inicialização do servidor
// Cancela pedidos não pagos após 24 horas e devolve ao estoque os itens reservados.
async function cancelarPedidosExpirados() {
  try {
    await db.transaction(async client => {
      const expirados = await client.query(`
        WITH cancelados AS (
          UPDATE public.pedidos
          SET status_pedido = 'Cancelado'
          WHERE status_pedido = 'Aguardando pagamento'
            AND expira_pagamento_em IS NOT NULL
            AND expira_pagamento_em <= CURRENT_TIMESTAMP
          RETURNING id_pedido
        ), itens AS (
          SELECT it.produto_id, SUM(it.quantidade_produto)::integer AS quantidade
          FROM public.pedido_has_produto it
          JOIN cancelados c ON c.id_pedido = it.pedido_id
          GROUP BY it.produto_id
        )
        UPDATE public.produtos pr
        SET estoque_produto = pr.estoque_produto + itens.quantidade
        FROM itens
        WHERE pr.id_produto = itens.produto_id
        RETURNING pr.id_produto
      `);
      if (expirados.rowCount) {
        console.log(`Pedidos expirados processados; ${expirados.rowCount} produto(s) tiveram estoque recomposto.`);
      }
    });
  } catch (error) {
    console.error('Erro ao cancelar pedidos expirados:', error.message);
  }
}

const startServer = async () => {
  try {
    // Testar conexão com o banco antes de iniciar o servidor
    console.log(caminhoFrontend);
    console.log('Testando conexão com PostgreSQL...');
    const connectionTest = await db.testConnection();

    if (!connectionTest) {
      console.error('❌ Falha na conexão com PostgreSQL');
      process.exit(1);
    }

    console.log('✅ PostgreSQL conectado com sucesso');
    await cancelarPedidosExpirados();
    setInterval(cancelarPedidosExpirados, 60 * 1000);

    const PORT = process.env.PORT || PORT_FIXA;

    app.listen(PORT, () => {
      console.log(`🚀 Servidor rodando em http://${HOST}:${PORT}`);
      console.log(`📊 Health check disponível em http://${HOST}:${PORT}/health`);
      console.log("");
      console.log(`Iniciar por esse link http://${HOST}:${PORT}/menu`);
      console.log("");

      //obter o nome do banco de dados atual
      const nomeDoBancoDeDados = db.pool.options.database;
      console.log(`🗄️ Banco de dados: PostgreSQL =>` + nomeDoBancoDeDados);
      console.log(`🌍 Ambiente: ${process.env.NODE_ENV || 'development'}`);
    });

  } catch (error) {
    console.error('❌ Erro ao iniciar o servidor:', error);
    process.exit(1);
  }
};

// Tratamento de sinais para encerramento graceful
process.on('SIGINT', async () => {
  console.log('\n🔄 Encerrando servidor...');

  try {
    await db.pool.end();
    console.log('✅ Conexões com PostgreSQL encerradas');
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao encerrar conexões:', error);
    process.exit(1);
  }
});

process.on('SIGTERM', async () => {
  console.log('\n🔄 SIGTERM recebido, encerrando servidor...');

  try {
    await db.pool.end();
    console.log('✅ Conexões com PostgreSQL encerradas');
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao encerrar conexões:', error);
    process.exit(1);
  }
});

// Iniciar o servidor
startServer();
