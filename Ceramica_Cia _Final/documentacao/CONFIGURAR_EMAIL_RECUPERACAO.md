# Configurar recuperação de senha por e-mail

O projeto envia um código de 6 dígitos com validade de 10 minutos. Para o Gmail, é necessário ativar a verificação em duas etapas e gerar uma **senha de app**. Não use a senha normal da conta Google.

1. Copie `backend/.env.example` para `backend/.env`.
2. Preencha `SMTP_USER` com o endereço que enviará os códigos.
3. Preencha `SMTP_PASS` com a senha de app gerada pelo Google (sem espaços).
4. Para Gmail, use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587` e `SMTP_SECURE=false`. Na porta 465, use `SMTP_SECURE=true`.
5. Reinicie o servidor Node.js e solicite um novo código.

Se falhar, verifique no terminal o código SMTP informado no erro:
- `EAUTH`: usuário ou senha de app incorretos.
- `ECONNECTION`, `ETIMEDOUT` ou `ESOCKET`: conexão/porta bloqueada ou host incorreto.
- `ENOTFOUND`: host SMTP digitado incorretamente.

A tabela `codigos_recuperacao_senha` também precisa existir. Execute `documentacao/migracao_pedidos_prazo.sql` no banco antes de testar a recuperação.

Nunca compartilhe o arquivo `backend/.env` ou a senha de app. Ele está ignorado pelo Git e não deve ser enviado no ZIP.
