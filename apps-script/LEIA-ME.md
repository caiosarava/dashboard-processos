# Planilha Google: configuração (uma única vez, cerca de 10 minutos)

Os dados do painel ficam numa **planilha do seu Google Drive**. Um Apps Script dentro
da planilha faz duas coisas:

1. **Guarda e devolve os dados** do painel, em abas legíveis: Termos, Aditamentos,
   Alterações no plano, Repasses, Relatórios de monitoramento, Prestações de contas,
   Configurações e Prazos pendentes.
2. **Envia os avisos por e-mail** uma vez por dia, mesmo com o painel fechado.

O acesso é protegido por uma **senha** que você define no script e digita no painel.

## Passo a passo

1. Abra a planilha que vai guardar os dados (ou crie uma nova, em branco, no Google Drive).
2. Menu **Extensões → Apps Script**.
3. Apague o conteúdo do editor e cole todo o conteúdo do arquivo [`Code.gs`](Code.gs).
4. Em `TOKEN: '...'`, troque o texto por uma **senha longa** (por exemplo, quatro palavras
   aleatórias). Se quiser receber os avisos em outro e-mail, preencha `EMAIL`. Ajuste
   `HORA` e `FREQUENCIA` se desejar. Clique no ícone de disquete para salvar.
5. No menu de funções (ao lado de "Depurar"), selecione **instalar** e clique em **Executar**.
   - O Google vai pedir autorização: escolha sua conta, clique em *Avançado → Acessar
     (não seguro)* e depois em *Permitir*. O aviso aparece porque o script é seu e não foi
     verificado pelo Google.
   - Essa função cria as abas da planilha e agenda o envio diário de e-mails.
6. Clique em **Implantar → Nova implantação**:
   - Engrenagem ⚙ → **App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa** (necessário para o painel conseguir chamar o
     script; os dados continuam protegidos pela senha)
   - Clique em **Implantar** e copie a **URL do app da Web** (termina em `/exec`).
7. Abra o painel, clique em **"Só neste navegador · conectar planilha"** no topo e
   informe a URL e a senha.
   - Se a planilha estiver vazia e o navegador já tiver termos cadastrados, o painel
     oferece enviá-los para a planilha.
   - Se o painel estiver na Vercel com a variável `APPS_SCRIPT_URL` configurada, só a
     senha é pedida.
8. Em ⚙ Configurações, clique em **Enviar e-mail de teste**.

## Como funciona no dia a dia

- Toda alteração feita no painel é **salva automaticamente** na planilha. O indicador no
  topo mostra "Salvo na planilha", "Salvando…" ou "Erro ao salvar".
- Você pode abrir o painel em **vários computadores**: todos leem a mesma planilha.
- Dá para **editar direto na planilha** (corrigir um valor, incluir uma linha). Mantenha
  os títulos das colunas. Nas abas de detalhes, basta preencher o "Nº do Termo" que a linha
  é ligada ao termo certo. As colunas de ID ficam ocultas e podem ficar vazias em linhas novas.
- Se a planilha mudou depois que o painel foi aberto, o painel avisa antes de salvar e
  pergunta se você quer carregar a versão da planilha ou sobrescrevê-la.
- A aba **Prazos pendentes** é gerada pelo painel e serve de base para os e-mails. Não
  precisa editá-la.

## Quando chegam os avisos

- **Atrasados:** todo dia, até o prazo ser marcado como cumprido no painel.
- **Faixa vermelha** (padrão: 30 dias para prazos longos, 3 dias para prazos curtos): todo dia.
- **Faixa amarela** (padrão: 60 dias / 10 dias): um aviso no dia em que o prazo entra na faixa.
- Se nada se encaixar, nenhum e-mail é enviado.
- Com `FREQUENCIA: 'semanal'`, chega um resumo às segundas-feiras com tudo que está nas
  faixas vermelha e amarela.

A planilha também ganha um menu **Painel**, com "Enviar e-mail de teste" e
"Instalar/atualizar envio diário".

## Ao atualizar o código do script

Depois de colar uma versão nova do `Code.gs`, vá em **Implantar → Gerenciar implantações →
✏️ Editar → Versão: Nova versão → Implantar**. Assim a URL continua a mesma.
