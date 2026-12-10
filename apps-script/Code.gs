/**
 * Painel de Termos de Fomento: servidor na planilha Google.
 *
 * Este script fica DENTRO da planilha (Extensões → Apps Script) e:
 *   1. guarda e devolve os dados do painel em abas legíveis da planilha;
 *   2. envia, uma vez por dia, um e-mail com prazos atrasados ou perto de vencer.
 *
 * Veja o passo a passo em apps-script/LEIA-ME.md.
 */

// ====== CONFIGURE AQUI ======
const CONFIG = {
  // Senha de acesso: a mesma que você vai digitar no painel. Use algo longo e difícil.
  TOKEN: 'COLE-AQUI-A-SENHA-DO-PAINEL',
  // E-mail que recebe os avisos (vazio = o e-mail da conta Google dona da planilha).
  EMAIL: '',
  // Hora aproximada do envio diário (0–23, fuso da planilha).
  HORA: 7,
  // 'diario' = todo dia que houver algo a avisar; 'semanal' = só às segundas-feiras.
  FREQUENCIA: 'diario',
};
// ============================

const STATUS = [
  ['celebracao', 'Celebração / Assinatura'],
  ['execucao', 'Em execução'],
  ['aditamento', 'Aditamento em análise'],
  ['prestacao', 'Prestação de contas'],
  ['analise', 'Análise da prestação'],
  ['concluido', 'Concluído / Arquivado'],
];

/* Estrutura das abas: [chave interna, título da coluna, tipo]. Tipos: texto (padrão), data, num.
   Colunas que começam com "_" são só informativas (escritas, mas ignoradas na leitura). */
const ABAS = {
  termos: { nome: 'Termos', ocultas: 1, cols: [
    ['id', 'ID'], ['numeroTermo', 'Nº do Termo'], ['numeroProcesso', 'Nº do Processo'],
    ['titulo', 'Título / Objeto'], ['entidade', 'Entidade'], ['tipoInstrumento', 'Tipo de instrumento'],
    ['fonteRecurso', 'Fonte do recurso'], ['dataInicio', 'Data de início', 'data'],
    ['dataTermino', 'Data de término (original)', 'data'], ['status', 'Status'],
    ['valorGlobal', 'Valor global original (R$)', 'num'], ['observacoes', 'Observações'],
    ['atualizadoEm', 'Atualizado em'],
  ] },
  aditamentos: { nome: 'Aditamentos', ocultas: 2, filho: true, cols: [
    ['id', 'ID'], ['termoId', 'ID do termo'], ['_termo', 'Nº do Termo'], ['numero', 'Nº do aditamento'],
    ['data', 'Data', 'data'], ['tipo', 'Tipo'], ['novaDataTermino', 'Nova data de término', 'data'],
    ['valorAcrescimo', 'Acréscimo de valor (R$)', 'num'], ['descricao', 'Descrição'],
  ] },
  alteracoesPlano: { nome: 'Alterações no plano', ocultas: 2, filho: true, cols: [
    ['id', 'ID'], ['termoId', 'ID do termo'], ['_termo', 'Nº do Termo'], ['data', 'Data', 'data'],
    ['descricao', 'Descrição'], ['situacao', 'Situação'], ['dataDecisao', 'Data da decisão', 'data'],
  ] },
  repasses: { nome: 'Repasses', ocultas: 2, filho: true, cols: [
    ['id', 'ID'], ['termoId', 'ID do termo'], ['_termo', 'Nº do Termo'], ['parcela', 'Parcela', 'num'],
    ['dataPrevista', 'Data prevista', 'data'], ['valor', 'Valor (R$)', 'num'], ['dataEfetiva', 'Data efetiva', 'data'],
  ] },
  relatorios: { nome: 'Relatórios de monitoramento', ocultas: 2, filho: true, cols: [
    ['id', 'ID'], ['termoId', 'ID do termo'], ['_termo', 'Nº do Termo'], ['descricao', 'Descrição'],
    ['dataPrevista', 'Data prevista', 'data'], ['dataEntrega', 'Data de entrega', 'data'],
  ] },
  feitos: { nome: 'Prestações de contas', ocultas: 1, cols: [
    ['termoId', 'ID do termo'], ['_termo', 'Nº do Termo'], ['chave', 'Código do prazo'],
    ['_descricao', 'Descrição'], ['data', 'Data de entrega', 'data'], ['valor', 'Valor executado (R$)', 'num'],
  ] },
  prazos: { nome: 'Prazos pendentes', ocultas: 0, cols: [
    ['data', 'Data', 'data'], ['tipo', 'Tipo'], ['descricao', 'Prazo'], ['termo', 'Nº do Termo'],
    ['processo', 'Nº do Processo'], ['titulo', 'Título'], ['entidade', 'Entidade'],
    ['vermelho', 'Alerta vermelho (dias)', 'num'], ['amarelo', 'Alerta amarelo (dias)', 'num'],
  ] },
  config: { nome: 'Configurações', ocultas: 0, cols: [['chave', 'Configuração'], ['valor', 'Valor', 'num']] },
};
const FILHOS = ['aditamentos', 'alteracoesPlano', 'repasses', 'relatorios'];

/* ===================== API (Web App) ===================== */
function doPost(e) {
  let pedido;
  try { pedido = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, erro: 'Pedido inválido.' }); }
  if (!CONFIG.TOKEN || CONFIG.TOKEN.indexOf('COLE-AQUI') === 0 || pedido.token !== CONFIG.TOKEN) {
    return json({ ok: false, erro: 'Senha incorreta.', senha: true });
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    switch (pedido.acao) {
      case 'carregar': return json(Object.assign({ ok: true }, carregar()));
      case 'salvar': return json(salvar(pedido));
      case 'prazos': escreverAba(ABAS.prazos, pedido.prazos || []); return json({ ok: true });
      case 'teste': escreverAba(ABAS.prazos, pedido.prazos || []); enviarResumo(true); return json({ ok: true });
      default: return json({ ok: false, erro: 'Ação desconhecida.' });
    }
  } catch (err) {
    return json({ ok: false, erro: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json({ ok: true, app: 'dashboard-processos', mensagem: 'Servidor do painel ativo.' });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== versão (controle de conflito) ===================== */
function versaoAtual() {
  return PropertiesService.getScriptProperties().getProperty('versao') || '0';
}
function novaVersao() {
  const v = new Date().toISOString();
  PropertiesService.getScriptProperties().setProperty('versao', v);
  return v;
}
/* Edições feitas direto na planilha também mudam a versão. */
function onEdit(e) {
  const nome = e && e.range && e.range.getSheet().getName();
  if (nome && nome !== ABAS.prazos.nome) novaVersao();
}

/* ===================== leitura ===================== */
function carregar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const statusPorNome = {};
  STATUS.forEach(function (s) { statusPorNome[s[1].toLowerCase()] = s[0]; statusPorNome[s[0]] = s[0]; });

  const termos = lerAba(ABAS.termos).filter(function (t) { return t.titulo || t.numeroTermo; });
  const porId = {}, porNumero = {};
  termos.forEach(function (t) {
    if (!t.id) t.id = Utilities.getUuid().slice(0, 12);
    t.status = statusPorNome[String(t.status).trim().toLowerCase()] || 'celebracao';
    t.valorGlobal = Number(t.valorGlobal) || 0;
    FILHOS.forEach(function (f) { t[f] = []; });
    t.feitos = {};
    porId[t.id] = t;
    if (t.numeroTermo) porNumero[String(t.numeroTermo).trim()] = t;
  });
  const dono = function (linha) {
    return porId[linha.termoId] || porNumero[String(linha._termo || '').trim()] || null;
  };

  FILHOS.forEach(function (f) {
    lerAba(ABAS[f]).forEach(function (l) {
      const t = dono(l);
      if (!t) return;
      if (!l.id) l.id = Utilities.getUuid().slice(0, 12);
      delete l.termoId; delete l._termo;
      t[f].push(l);
    });
  });
  lerAba(ABAS.feitos).forEach(function (l) {
    const t = dono(l);
    if (!t || !l.chave) return;
    t.feitos[l.chave] = { data: l.data, valor: l.valor === '' ? undefined : Number(l.valor) };
  });

  const config = {};
  lerAba(ABAS.config).forEach(function (l) { if (l.chave) config[l.chave] = Number(l.valor); });

  return { dados: { termos: termos, config: config }, versao: versaoAtual(), planilhaUrl: ss.getUrl() };
}

function lerAba(def) {
  const sh = garantirAba(def);
  const ultima = sh.getLastRow();
  if (ultima < 2) return [];
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const largura = Math.max(sh.getLastColumn(), def.cols.length);
  const valores = sh.getRange(1, 1, ultima, largura).getValues();
  // localiza colunas pelo título (tolera colunas reordenadas)
  const titulos = valores[0].map(function (h) { return String(h).trim(); });
  const mapa = def.cols.map(function (c) { return { chave: c[0], tipo: c[2], idx: titulos.indexOf(c[1]) }; });
  const linhas = [];
  for (let r = 1; r < valores.length; r++) {
    const linha = valores[r];
    if (linha.every(function (v) { return v === '' || v === null; })) continue;
    const obj = {};
    mapa.forEach(function (m) {
      let v = m.idx >= 0 ? linha[m.idx] : '';
      if (v instanceof Date) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
      else if (m.tipo === 'data' && typeof v === 'string') v = normalizarDataTexto(v);
      else if (m.tipo === 'num') v = v === '' ? '' : Number(v);
      else v = v === null ? '' : String(v);
      obj[m.chave] = v;
    });
    linhas.push(obj);
  }
  return linhas;
}

/* Aceita "2026-01-31" ou "31/01/2026". */
function normalizarDataTexto(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

/* ===================== gravação ===================== */
function salvar(pedido) {
  const atual = versaoAtual();
  if (pedido.base && pedido.base !== atual) {
    return { ok: false, conflito: true, versao: atual, erro: 'A planilha foi alterada em outro lugar.' };
  }
  const dados = pedido.dados || {};
  const termos = dados.termos || [];
  const nomeStatus = {};
  STATUS.forEach(function (s) { nomeStatus[s[0]] = s[1]; });

  escreverAba(ABAS.termos, termos.map(function (t) {
    return Object.assign({}, t, { status: nomeStatus[t.status] || t.status });
  }));
  FILHOS.forEach(function (f) {
    const linhas = [];
    termos.forEach(function (t) {
      (t[f] || []).forEach(function (item) {
        linhas.push(Object.assign({}, item, { termoId: t.id, _termo: t.numeroTermo }));
      });
    });
    escreverAba(ABAS[f], linhas);
  });
  const feitos = [];
  termos.forEach(function (t) {
    Object.keys(t.feitos || {}).sort().forEach(function (chave) {
      const f = t.feitos[chave] || {};
      feitos.push({ termoId: t.id, _termo: t.numeroTermo, chave: chave, _descricao: descreverFeito(chave),
        data: f.data || '', valor: f.valor === undefined || f.valor === null ? '' : f.valor });
    });
  });
  escreverAba(ABAS.feitos, feitos);
  const cfg = dados.config || {};
  escreverAba(ABAS.config, Object.keys(cfg).map(function (k) { return { chave: k, valor: cfg[k] }; }));
  if (pedido.prazos) escreverAba(ABAS.prazos, pedido.prazos);
  return { ok: true, versao: novaVersao() };
}

function descreverFeito(chave) {
  if (chave === 'pcf') return 'Prestação de contas final';
  let m = chave.match(/^pc-(\d{4})-(\d{2})$/);
  if (m) return 'Prestação de contas parcial ' + m[2] + '/' + m[1];
  m = chave.match(/^adt-(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return 'Prazo de aditivo resolvido (término ' + m[3] + '/' + m[2] + '/' + m[1] + ')';
  return chave;
}

function escreverAba(def, objetos) {
  const sh = garantirAba(def);
  const n = def.cols.length;
  const ultima = sh.getLastRow();
  if (ultima > 1) sh.getRange(2, 1, ultima - 1, Math.max(n, sh.getLastColumn())).clearContent();
  if (!objetos.length) return;
  const linhas = objetos.map(function (o) {
    return def.cols.map(function (c) {
      const v = o[c[0]];
      if (v === undefined || v === null) return '';
      if (c[2] === 'num') return v === '' ? '' : Number(v);
      return v;
    });
  });
  const faixa = sh.getRange(2, 1, linhas.length, n);
  faixa.setNumberFormats(linhas.map(function () {
    return def.cols.map(function (c) { return c[2] === 'data' ? 'dd/mm/yyyy' : c[2] === 'num' ? '#,##0.00' : '@'; });
  }));
  // datas: grava como data de verdade (a planilha exibe dd/mm/aaaa)
  linhas.forEach(function (l) {
    def.cols.forEach(function (c, i) {
      if (c[2] === 'data' && l[i]) {
        const p = String(l[i]).split('-').map(Number);
        l[i] = p.length === 3 ? new Date(p[0], p[1] - 1, p[2], 12) : '';
      }
    });
  });
  faixa.setValues(linhas);
}

function garantirAba(def) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(def.nome);
  if (!sh) {
    const vazia = ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0 &&
      ['Página1', 'Sheet1', 'Planilha1'].indexOf(ss.getSheets()[0].getName()) >= 0;
    sh = vazia ? ss.getSheets()[0].setName(def.nome) : ss.insertSheet(def.nome);
    const cab = sh.getRange(1, 1, 1, def.cols.length);
    cab.setValues([def.cols.map(function (c) { return c[1]; })]);
    cab.setFontWeight('bold').setBackground('#e8eefc');
    sh.setFrozenRows(1);
    if (def.ocultas) sh.hideColumns(1, def.ocultas);
  }
  return sh;
}

/* ===================== e-mail diário ===================== */
function verificacaoDiaria() {
  if (CONFIG.FREQUENCIA === 'semanal' && new Date().getDay() !== 1) return;
  enviarResumo(false);
}

function enviarResumo(teste) {
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const hoje = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const itens = lerAba(ABAS.prazos).filter(function (p) { return p.data; }).map(function (p) {
    return Object.assign({}, p, { dias: diasEntre(hoje, p.data),
      vermelho: Number(p.vermelho) || 0, amarelo: Number(p.amarelo) || 0 });
  });

  const atrasados = itens.filter(function (p) { return p.dias < 0; });
  // Avisa: dentro da faixa vermelha; no dia exato em que entra na faixa amarela;
  // no modo semanal, tudo que estiver na faixa amarela.
  const proximos = itens.filter(function (p) {
    if (p.dias < 0) return false;
    if (p.dias <= p.vermelho) return true;
    if (CONFIG.FREQUENCIA === 'semanal') return p.dias <= p.amarelo;
    return p.dias === p.amarelo;
  });

  if (!teste && !atrasados.length && !proximos.length) return;

  const destino = CONFIG.EMAIL || Session.getEffectiveUser().getEmail();
  const partes = [];
  if (atrasados.length) partes.push(atrasados.length + ' atrasado' + (atrasados.length > 1 ? 's' : ''));
  if (proximos.length) partes.push(proximos.length + ' a vencer');
  const assunto = (teste ? '[TESTE] ' : '') + '[Termos de Fomento] ' + (partes.join(', ') || 'nenhum prazo crítico');

  const tabela = function (titulo, cor, lista) {
    if (!lista.length) return '';
    lista.sort(function (a, b) { return a.data < b.data ? -1 : 1; });
    return '<h3 style="color:' + cor + ';font-family:sans-serif">' + titulo + '</h3>' +
      '<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">' +
      '<tr style="background:#f1f5f9;text-align:left"><th>Data</th><th>Prazo</th><th>Termo</th><th>Entidade</th></tr>' +
      lista.map(function (p) {
        return '<tr style="border-top:1px solid #e2e8f0">' +
          '<td><b>' + br(p.data) + '</b><br><span style="color:' + cor + '">' + relativo(p.dias) + '</span></td>' +
          '<td>' + esc(p.descricao) + '</td>' +
          '<td>' + esc(p.termo) + '<br><small>' + esc(p.titulo) + (p.processo ? ' · Proc. ' + esc(p.processo) : '') + '</small></td>' +
          '<td>' + esc(p.entidade) + '</td></tr>';
      }).join('') + '</table>';
  };

  let html = tabela('Atrasados', '#b91c1c', atrasados) + tabela('Próximos prazos', '#b45309', proximos);
  if (teste) {
    html = '<p style="font-family:sans-serif">E-mail de teste: a ligação entre o painel e a planilha está funcionando. ' +
      itens.length + ' prazos pendentes registrados.</p>' + html;
  }
  html += '<p style="font-family:sans-serif;color:#64748b;font-size:12px">Marque os prazos cumpridos no painel ' +
    'para que deixem de ser avisados. <a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">Abrir planilha</a></p>';

  MailApp.sendEmail({ to: destino, subject: assunto, htmlBody: html });
}

function diasEntre(deIso, ateIso) {
  const a = deIso.split('-').map(Number), b = ateIso.split('-').map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}
function br(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function relativo(d) {
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d < 0) return 'atrasado há ' + (-d) + ' dia' + (d === -1 ? '' : 's');
  return 'em ' + d + ' dias';
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

/* ===================== instalação e menu ===================== */
/** Execute UMA vez pelo editor: cria as abas e o envio diário de e-mails. */
function instalar() {
  Object.keys(ABAS).forEach(function (k) { garantirAba(ABAS[k]); });
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'verificacaoDiaria'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('verificacaoDiaria').timeBased().everyDays(1).atHour(CONFIG.HORA).create();
  Logger.log('Abas criadas e envio diário agendado para as ' + CONFIG.HORA + 'h.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Painel')
    .addItem('Enviar e-mail de teste', 'menuTeste')
    .addItem('Instalar/atualizar envio diário', 'instalar')
    .addToUi();
}
function menuTeste() { enviarResumo(true); SpreadsheetApp.getActive().toast('E-mail de teste enviado.'); }
