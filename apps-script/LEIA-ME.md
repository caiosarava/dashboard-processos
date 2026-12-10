# Avisos por e-mail: configuração (uma única vez, cerca de 10 minutos)

O painel roda só no navegador e não consegue enviar e-mails sozinho. Por isso, um
pequeno script na sua conta Google (gratuito) faz esse papel:

1. O painel envia a lista de prazos pendentes para o script sempre que você salva algo.
2. Todo dia, num horário fixo, o script confere as datas e manda um e-mail com o que
   estiver **atrasado** ou **perto de vencer**, mesmo com o painel fechado.

## Passo a passo

1. Acesse <https://script.google.com> e clique em **Novo projeto**.
2. Apague o conteúdo do editor e cole todo o conteúdo do arquivo `Code.gs` desta pasta.
3. No painel, abra **⚙ Configurações → Avisos por e-mail** e clique em **Gerar** para
   criar um token. Copie o token.
4. No script, cole o token em `TOKEN: '...'`. Se quiser receber em outro e-mail, preencha
   `EMAIL`. Ajuste `HORA` e `FREQUENCIA` se desejar. Salve o projeto (ícone de disquete).
5. No menu de funções, selecione **instalarGatilho** e clique em **Executar**.
   O Google vai pedir autorização: escolha sua conta, clique em *Avançado → Acessar
   (não seguro)*. O aviso aparece porque o script é seu e não foi verificado pelo Google.
   Depois clique em *Permitir*.
6. Clique em **Implantar → Nova implantação**:
   - Tipo: **App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - Clique em **Implantar** e copie a **URL do app da Web** (termina em `/exec`).
7. No painel, cole a URL em **URL do Apps Script**, confira o token e clique em **Salvar**.
8. Clique em **Enviar e-mail de teste**. Em até um minuto deve chegar um e-mail `[TESTE]`.

## Quando chegam os avisos

- **Atrasados:** todo dia, até você marcar o prazo como cumprido no painel.
- **Faixa vermelha** (padrão: 30 dias para prazos longos, 3 dias para prazos curtos): todo dia.
- **Faixa amarela** (padrão: 60 dias / 10 dias): um aviso no dia em que o prazo entra na faixa.
- Se nada se encaixar, nenhum e-mail é enviado.
- Com `FREQUENCIA: 'semanal'`, chega um resumo às segundas-feiras com tudo que está nas faixas
  vermelha e amarela.

As faixas são definidas nas configurações do painel e vão junto com cada prazo.

## Segurança

- A URL do script só aceita dados que tragam o token correto. Não compartilhe o token.
- O script guarda apenas a lista de prazos pendentes (data, descrição, nº do termo,
  título e entidade), nas propriedades do próprio projeto na sua conta Google.
- Se alterar o código depois, use **Implantar → Gerenciar implantações → Editar →
  Nova versão** para manter a mesma URL.
