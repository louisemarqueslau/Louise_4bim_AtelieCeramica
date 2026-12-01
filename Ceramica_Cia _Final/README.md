# Cerâmica & Cia

Sistema web de um ateliê de cerâmica: **loja virtual** para os clientes e **área administrativa** para a equipe, com **um único servidor Node.js/Express** e **um único banco PostgreSQL**.

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Tecnologias](#tecnologias)
3. [Estrutura do projeto](#estrutura-do-projeto)
4. [Banco de dados](#banco-de-dados)
5. [Como executar](#como-executar)
6. [Endereços da aplicação](#endereços-da-aplicação)
7. [Regras de negócio](#regras-de-negócio)
8. [Observações importantes](#observações-importantes)

## Funcionalidades

**Loja (visão do cliente)**
- Vitrine de produtos com busca, filtro por categoria e banner rotativo.
- Detalhe do produto, carrinho (salvo no navegador) e finalização do pedido.
- Login em duas etapas: o cliente informa o e-mail e o sistema pede a senha ou abre o cadastro.
- Pagamento do pedido e histórico em **Minha conta → Meus pedidos**.
- Troca de senha e edição de dados dentro de **Minha conta**.

**Administração**
- Cadastro de produtos (com imagem), categorias, pessoas, cargos e formas de pagamento.
- Lista de **Pedidos realizados** de todos os clientes, com itens, valores e situação do pagamento.
- Atualização do status dos pedidos.
- Quem tem acesso às duas áreas escolhe em qual quer entrar.

## Tecnologias

- **Backend:** Node.js, Express 5, `pg` (PostgreSQL), `multer` (upload de imagens), `cookie-parser`, `cors`.
- **Frontend:** HTML, CSS e JavaScript puro (sem framework), servido pelo próprio Express.
- **Banco:** PostgreSQL.

## Estrutura do projeto

```
Ceramica_Cia/
├── backend/
│   ├── controllers/     # regras de cada módulo (pedidos, produtos, login...)
│   ├── routes/          # rotas da API
│   ├── middlewares/
│   ├── services/
│   ├── utils/           # hash de senha (scrypt)
│   ├── database.js      # conexão com o PostgreSQL
│   ├── server.js        # servidor Express
│   └── .env.example     # modelo das variáveis de ambiente
├── frontend/
│   ├── administrador/   # produtos, categorias, pessoas, cargos, pedidos, menu
│   ├── visaoCliente/    # início, produto, carrinho, finalizar, pagamento, conta
│   ├── login/           # telas de login e cadastro
│   ├── imagens/
│   └── testes/          # páginas de teste usadas no desenvolvimento
├── documentacao/        # scripts SQL e diagrama do banco
├── imagens/produto/     # fotos dos produtos (rota /imagens-produtos)
├── wireframes/          # protótipos das telas
├── index.html           # redireciona para /loja
└── package.json
```

## Banco de dados

O banco usado por padrão se chama `projeto2_dw`. O diagrama abaixo mostra as tabelas e como elas se relacionam:

![Diagrama do banco de dados](documentacao/diagrama-banco.png)

| Tabela | Para que serve |
| --- | --- |
| `categorias` | Categorias dos produtos (canecas, vasos, pratos...). |
| `produtos` | Peças à venda, com preço, estoque e imagem. Cada produto pertence a uma categoria. |
| `pessoas` | Cadastro geral de pessoas (CPF, nome, e-mail único, senha, endereço). |
| `clientes` | Pessoas que compram na loja. Uma pessoa pode ser cliente. |
| `funcionarios` | Pessoas que trabalham no ateliê, com salário e comissão. Uma pessoa pode ser funcionária. |
| `cargo` | Cargos dos funcionários. |
| `pedidos` | Compras feitas pelos clientes, com status, valor total, endereço e prazo de pagamento. |
| `pedido_has_produto` | Itens de cada pedido (relação N:N entre pedidos e produtos), com quantidade e preço unitário. |
| `pagamentos` | Pagamento de cada pedido (relação 1:1). |
| `codigos_recuperacao_senha` | Códigos temporários da antiga recuperação de senha. Não é mais usada pela interface. |

**Relacionamentos**

- Uma **categoria** tem vários **produtos**.
- Um **cargo** tem vários **funcionários**.
- Uma **pessoa** pode ser **cliente**, **funcionária** ou as duas coisas.
- Um **cliente** faz vários **pedidos**.
- Um **pedido** tem vários itens em `pedido_has_produto`, e um **produto** pode estar em vários pedidos.
- Um **pedido** tem um único **pagamento**.

**Criação do banco**

Os scripts ficam em `documentacao/`:

- `projetodw1.sql`: cria todas as tabelas e insere dados de teste. **Atenção:** ele apaga e recria as tabelas de cadastro (`categorias`, `produtos`, `cargo`, `pessoas`, `funcionarios`, `clientes`) no início. Use somente em um banco novo ou de testes.
- `migracao_pedidos_prazo.sql`: para bancos que já existem, adiciona o prazo de 24 horas nos pedidos. Execute uma única vez.

## Como executar

1. Instale o **Node.js** e o **PostgreSQL**.
2. Crie o banco `projeto2_dw` e execute o script `documentacao/projetodw1.sql` nele.
3. Na pasta principal do projeto, instale as dependências:

   ```bash
   npm install
   ```

4. Copie `backend/.env.example` para `backend/.env` e preencha `DB_PASSWORD` (e `DB_NAME`, se o seu banco tiver outro nome).
5. Inicie o servidor:

   ```bash
   npm start
   ```

6. Abra `http://localhost:3001` no navegador.

## Endereços da aplicação

| Endereço | O que abre |
| --- | --- |
| `http://localhost:3001/` ou `/loja` | Loja (visão do cliente) |
| `http://localhost:3001/administrador` | Área administrativa |
| `http://localhost:3001/login` | Login e cadastro |
| `http://localhost:3001/minha-conta` | Conta do cliente |
| `http://localhost:3001/health` | Verificação do servidor e do banco |

## Regras de negócio

- **Prazo de pagamento:** todo pedido nasce como *Aguardando pagamento* e tem 24 horas para ser pago.
- **Cancelamento automático:** o servidor confere os pedidos pendentes a cada minuto e cancela os que passaram do prazo. O estoque reservado volta para o produto.
- **Status do pedido:** Aguardando pagamento → Pago → Em preparação → Concluído. O pedido pode ser Cancelado enquanto aguarda pagamento.
- **Frete:** a loja não calcula frete. O total do pedido é a soma dos produtos.
- **Histórico:** o cliente vê apenas os próprios pedidos. O CPF é obtido da sessão no servidor, e não é enviado pelo navegador.

## Observações importantes

- O arquivo `backend/.env` guarda a senha do banco e **não deve ser enviado ao Git nem compartilhado**. Ele já está no `.gitignore`.
- O Node.js carrega o `.env` automaticamente (`backend/database.js`). Reinicie o servidor depois de alterar o arquivo.
- A pasta `node_modules/` não vai junto do projeto. Ela é recriada com `npm install`.
- Senhas novas são guardadas com hash (scrypt). Cadastros antigos com senha em texto continuam funcionando.
- A recuperação de senha por e-mail foi removida da interface. A troca de senha continua disponível dentro de **Minha conta**.
- O aviso de cookies guarda a escolha do visitante no navegador. Adapte o texto e a política de privacidade antes de publicar o site.
