# Painel de Termos de Fomento – São Carlos

Painel visual para acompanhar a execução de parcerias (Termos de Fomento, Termos de
Colaboração e Acordos de Cooperação) entre a Prefeitura de São Carlos e entidades (OSCs),
com foco em **não perder prazos**.

- **Front-end:** HTML, CSS e JavaScript puro, sem build. Hospedado na **Vercel**.
- **Dados:** numa **planilha do Google Drive**, gravada por um Google Apps Script que também
  envia os avisos por e-mail.

## Funcionalidades

- **Quadro Kanban** com 6 etapas (Celebração → Em execução → Aditamento em análise →
  Prestação de contas → Análise da prestação → Concluído). Os cartões mudam de etapa
  arrastando e soltando.
- **Cartões coloridos por urgência:** vermelho, amarelo ou verde. Cada cartão mostra o
  andamento da vigência, o percentual repassado e o próximo prazo.
- **Prazos calculados automaticamente:**
  - fim da vigência;
  - limite para solicitar aditivo (Lei 13.019/2014, art. 55);
  - prestações de contas parciais mensais;
  - prestação de contas final (art. 69);
  - repasses;
  - relatórios de monitoramento e avaliação.
- **Calendário** mensal e **lista de prazos** agrupada por urgência.
- **Aditamentos** que recalculam a vigência e os prazos do termo, e registro de
  **alterações no plano de trabalho**.
- **Financeiro:** valor global, cronograma de repasses, repassado, a repassar e executado.
- **Salvamento automático na planilha Google**, com acesso de vários computadores e
  detecção de edições simultâneas.
- **Avisos diários por e-mail.**
- **Backup em JSON.** Sem planilha conectada, o painel funciona só no navegador.

## Implantação

### 1. Planilha e Apps Script

Siga o passo a passo em [`apps-script/LEIA-ME.md`](apps-script/LEIA-ME.md). Ao final você
terá a **URL do Apps Script** (termina em `/exec`) e a **senha** definida no script.

### 2. Vercel

1. Em <https://vercel.com/new>, importe este repositório do GitHub.
2. Framework Preset: **Other**. Não é preciso mudar nada: o `vercel.json` já define a
   pasta `public/` como saída e dispensa a etapa de build.
3. Opcional, mas recomendado: em *Environment Variables*, crie
   `APPS_SCRIPT_URL` com a URL do Apps Script. Assim cada navegador só precisa digitar a senha.
4. Clique em **Deploy**.

Cada push no branch `main` gera uma nova implantação automaticamente.

### Rodar localmente

```bash
npx serve public
```

Também dá para abrir `public/index.html` direto no navegador.

## Estrutura

```
public/                 site estático publicado pela Vercel
  index.html
  css/style.css
  js/datas.js           utilitários de data e moeda
  js/store.js           estado, configurações e dados de exemplo (cache no navegador)
  js/prazos.js          regras de cálculo dos prazos
  js/planilha.js        conexão com a planilha (Apps Script)
  js/app.js             interface: quadro, calendário, prazos, formulários
api/config.js           função da Vercel que informa a URL do Apps Script (APPS_SCRIPT_URL)
apps-script/Code.gs     servidor na planilha Google: dados e e-mails
vercel.json             configuração da Vercel
```

## Segurança

- A URL do Apps Script fica acessível na internet, mas o script **recusa qualquer pedido
  sem a senha correta**.
- A senha fica salva no navegador em que você a digitou. Use "Desconectar" em
  ⚙ Configurações num computador compartilhado.
- A planilha continua privada no seu Drive. Só o script, rodando com a sua conta, lê e
  grava nela.
