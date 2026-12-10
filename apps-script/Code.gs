/**
 * Avisos por e-mail do Painel de Termos de Fomento.
 *
 * Este script recebe do app a lista de prazos pendentes e, uma vez por dia,
 * envia um e-mail com o que está atrasado ou perto de vencer.
 * Veja o passo a passo em LEIA-ME.md.
 */

// ====== CONFIGURE AQUI ======
const CONFIG = {
  // Token secreto: cole aqui o mesmo token gerado nas configurações do app.
  TOKEN: 'COLE-AQUI-O-TOKEN-DO-APP',
  // E-mail que recebe os avisos (vazio = o e-mail da conta Google dona do script).
  EMAIL: '',
  // Hora aproximada do envio diário (0–23, fuso da conta Google).
  HORA: 7,
  // 'diario' = todo dia que houver algo a avisar; 'semanal' = só às segundas-feiras.
  FREQUENCIA: 'diario',
};
// ============================

const CHAVE = 'prazos';
const TAM_PEDACO = 8000; // limite de 9 KB por propriedade

function doPost(e) {
  try {
    const dados = JSON.parse(e.postData.contents);
    if (!CONFIG.TOKEN || dados.token !== CONFIG.TOKEN) {
      return resposta({ ok: false, erro: 'token inválido' });
    }
    salvarPrazos(dados.prazos || [], dados.geradoEm);
    if (dados.acao === 'teste') enviarResumo(true);
    return resposta({ ok: true, recebidos: (dados.prazos || []).length });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  }
}

function doGet() {
  const d = lerPrazos();
  return resposta({ ok: true, prazos: d.prazos.length, atualizadoEm: d.geradoEm || null });
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- armazenamento (dividido em pedaços) ---------- */
function salvarPrazos(prazos, geradoEm) {
  const props = PropertiesService.getScriptProperties();
  const texto = JSON.stringify({ prazos, geradoEm });
  const antigos = Number(props.getProperty(CHAVE + '_n') || 0);
  const n = Math.ceil(texto.length / TAM_PEDACO) || 1;
  const novos = {};
  for (let i = 0; i < n; i++) novos[CHAVE + '_' + i] = texto.slice(i * TAM_PEDACO, (i + 1) * TAM_PEDACO);
  novos[CHAVE + '_n'] = String(n);
  props.setProperties(novos);
  for (let i = n; i < antigos; i++) props.deleteProperty(CHAVE + '_' + i);
}

function lerPrazos() {
  const props = PropertiesService.getScriptProperties();
  const n = Number(props.getProperty(CHAVE + '_n') || 0);
  if (!n) return { prazos: [] };
  let texto = '';
  for (let i = 0; i < n; i++) texto += props.getProperty(CHAVE + '_' + i) || '';
  try { return JSON.parse(texto); } catch (e) { return { prazos: [] }; }
}

/* ---------- datas ---------- */
function hojeLocal() {
  const tz = Session.getScriptTimeZone();
  const s = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  return s;
}
function diasEntre(deIso, ateIso) {
  const a = deIso.split('-').map(Number), b = ateIso.split('-').map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}
function br(iso) {
  const p = iso.split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
}
function relativo(d) {
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d < 0) return 'atrasado há ' + (-d) + ' dia' + (d === -1 ? '' : 's');
  return 'em ' + d + ' dias';
}

/* ---------- envio diário ---------- */
function verificacaoDiaria() {
  if (CONFIG.FREQUENCIA === 'semanal' && new Date().getDay() !== 1) return;
  enviarResumo(false);
}

function enviarResumo(teste) {
  const dados = lerPrazos();
  const hoje = hojeLocal();
  const itens = dados.prazos.map(function (p) {
    const d = diasEntre(hoje, p.data);
    return Object.assign({}, p, { dias: d });
  });

  const atrasados = itens.filter(function (p) { return p.dias < 0; });
  // Avisa: dentro da faixa vermelha; ou no dia exato em que entra na faixa amarela;
  // ou, no modo semanal, tudo que estiver na faixa amarela.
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
    html = '<p style="font-family:sans-serif">E-mail de teste: a ligação entre o painel e o script está funcionando. ' +
      dados.prazos.length + ' prazos pendentes recebidos.</p>' + html;
  }
  html += '<p style="font-family:sans-serif;color:#64748b;font-size:12px">Lista atualizada pelo painel em ' +
    (dados.geradoEm ? Utilities.formatDate(new Date(dados.geradoEm), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') : '—') +
    '. Marque os prazos cumpridos no painel para que deixem de ser avisados.</p>';

  MailApp.sendEmail({ to: destino, subject: assunto, htmlBody: html });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

/* ---------- instalação ---------- */
/** Execute esta função UMA vez pelo editor para criar o envio diário. */
function instalarGatilho() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'verificacaoDiaria'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('verificacaoDiaria').timeBased().everyDays(1).atHour(CONFIG.HORA).create();
  Logger.log('Gatilho diário criado para as ' + CONFIG.HORA + 'h.');
}
