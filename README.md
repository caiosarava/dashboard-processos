# Painel de Termos de Fomento – São Carlos

Painel visual para acompanhar a execução de parcerias (Termos de Fomento, Termos de
Colaboração e Acordos de Cooperação) entre a Prefeitura de São Carlos e entidades (OSCs),
com foco em **não perder prazos**.

É feito em HTML, CSS e JavaScript puro: não precisa de instalação nem de build.

## Funcionalidades

- **Quadro Kanban** com 6 etapas (Celebração → Em execução → Aditamento em análise →
  Prestação de contas → Análise da prestação → Concluído). Os cartões mudam de etapa
  arrastando e soltando.
- **Cartões coloridos por urgência:** vermelho (atrasado ou urgente), amarelo (atenção),
  verde (em dia). Cada cartão mostra o andamento da vigência, o percentual repassado e o
  próximo prazo.
- **Prazos calculados automaticamente** para cada termo:
  - fim da vigência (considerando aditivos de prazo);
  - limite para solicitar aditivo (padrão: 30 dias antes, Lei 13.019/2014, art. 55);
  - prestações de contas parciais mensais;
  - prestação de contas final (padrão: 90 dias após o término, art. 69);
  - repasses (cronograma de parcelas);
  - relatórios de monitoramento e avaliação.
- **Calendário** mensal com todos os prazos, com cores por tipo.
- **Lista de prazos** agrupada em atrasados, próximos 30 dias, 31 a 90 dias e mais adiante,
  com o botão "Marcar como feito".
- **Aditamentos** com tipo, nova data de término e acréscimo de valor. A vigência e os
  prazos se recalculam sozinhos.
- **Alterações no plano de trabalho** com situação (solicitada, em análise, aprovada,
  indeferida).
- **Financeiro:** valor global (original + aditivos), cronograma de repasses, valor
  repassado, valor a repassar e valor executado.
- **Avisos por e-mail** diários via Google Apps Script. Veja [`apps-script/LEIA-ME.md`](apps-script/LEIA-ME.md).
- **Backup:** exportação e importação em JSON, com lembrete quando o último backup tiver
  mais de 30 dias.

## Como usar

**No computador:** baixe o repositório e abra o `index.html` no navegador.

**Pelo GitHub Pages (recomendado):** no repositório, vá em *Settings → Pages → Branch:
main / (root) → Save*. O painel fica disponível em
`https://<seu-usuario>.github.io/dashboard-processos/`.

> Os dados ficam salvos **no navegador** (localStorage) do computador em que você usa o
> painel. Eles não vão para o GitHub. Faça backups periódicos em ⚙ Configurações.

## Estrutura

```
index.html            página principal
css/style.css         estilos
js/datas.js           utilitários de data e moeda
js/store.js           armazenamento, configurações e dados de exemplo
js/prazos.js          regras de cálculo dos prazos
js/email.js           sincronização com o Apps Script
js/app.js             interface (quadro, calendário, prazos, formulários)
apps-script/Code.gs   script do Google que envia os e-mails
```

## Ajustes

Em ⚙ **Configurações** é possível alterar:
- quantos dias antes do término vence o pedido de aditivo;
- quantos dias depois do término vence a prestação final;
- o dia do mês em que vence a prestação parcial;
- as faixas de dias que definem as cores amarela e vermelha.
