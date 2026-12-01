-- Cerâmica & Cia: prazo de pagamento dos pedidos
-- Execute uma única vez no banco PostgreSQL utilizado pelo projeto.
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS expira_pagamento_em TIMESTAMP;

-- Pedidos antigos aguardando pagamento recebem 24 horas a partir da migração.
UPDATE public.pedidos
SET expira_pagamento_em = COALESCE(expira_pagamento_em, data_pedido + INTERVAL '24 hours')
WHERE status_pedido = 'Aguardando pagamento';

-- Novos pedidos recebem o prazo automaticamente, inclusive se criados por outra rotina.
ALTER TABLE public.pedidos
  ALTER COLUMN expira_pagamento_em
  SET DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours');

CREATE INDEX IF NOT EXISTS idx_pedidos_pendentes_expiracao
  ON public.pedidos (expira_pagamento_em)
  WHERE status_pedido = 'Aguardando pagamento';

-- Tabela utilizada pelo fluxo de recuperação de senha por código.
CREATE TABLE IF NOT EXISTS public.codigos_recuperacao_senha (
  email_pessoa VARCHAR(150) PRIMARY KEY,
  cpf_pessoa VARCHAR(20) NOT NULL,
  codigo_hash CHAR(64) NOT NULL,
  expira_em TIMESTAMP NOT NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_codigo_recuperacao_pessoa
    FOREIGN KEY (cpf_pessoa) REFERENCES public.pessoas(cpf_pessoa) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_codigo_recuperacao_expira
  ON public.codigos_recuperacao_senha (expira_em);
