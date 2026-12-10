/* Conexão com a planilha Google (via Apps Script publicado como Web App).
   O painel continua funcionando sem conexão: nesse caso os dados ficam só no navegador. */
const Planilha = (() => {
  const CHAVE = 'dashboard-processos:conexao';
  let conexao = { url: '', token: '', versao: '', planilhaUrl: '' };
  let estado = 'local';          // local | carregando | salvo | salvando | pendente | erro
  let mensagem = '';
  let ultimoSalvo = null;
  let timer = null;
  let salvandoAgora = false;
  let pendente = false;
  const ouvintes = [];

  try { conexao = { ...conexao, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch (e) { /* ignora */ }

  function guardar() { localStorage.setItem(CHAVE, JSON.stringify(conexao)); }
  function mudar(novo, msg = '') {
    estado = novo; mensagem = msg;
    ouvintes.forEach(fn => fn(estado, mensagem));
  }

  async function chamar(acao, extra = {}) {
    if (!conexao.url) throw new Error('Planilha não configurada.');
    let resp;
    try {
      // "text/plain" evita a verificação CORS prévia, que o Apps Script não suporta.
      resp = await fetch(conexao.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: conexao.token, acao, ...extra }),
        redirect: 'follow',
      });
    } catch (e) {
      throw new Error('Sem conexão com o Google. Verifique a internet e a URL do script.');
    }
    let json;
    try { json = await resp.json(); } catch (e) {
      throw new Error('Resposta inesperada do script. Confira se a URL termina em /exec e se o acesso é "Qualquer pessoa".');
    }
    if (!json.ok && !json.conflito) {
      const err = new Error(json.erro || 'Erro no script.');
      err.senha = !!json.senha;
      throw err;
    }
    return json;
  }

  /* Prazos pendentes, gravados na aba "Prazos pendentes" e usados nos e-mails. */
  function listaPrazos() {
    const cfg = Store.config;
    const prazos = [];
    Store.termos.filter(t => t.status !== 'concluido').forEach(t => {
      Prazos.pendentes(t, cfg).forEach(p => {
        const longo = TIPOS_PRAZO[p.tipo].longo;
        prazos.push({
          data: p.data, tipo: TIPOS_PRAZO[p.tipo].nome, descricao: p.label,
          termo: t.numeroTermo, processo: t.numeroProcesso, titulo: t.titulo, entidade: t.entidade,
          vermelho: longo ? cfg.longoVermelho : cfg.curtoVermelho,
          amarelo: longo ? cfg.longoAmarelo : cfg.curtoAmarelo,
        });
      });
    });
    return prazos.sort((a, b) => a.data.localeCompare(b.data));
  }

  async function carregar() {
    mudar('carregando', 'Carregando da planilha…');
    try {
      const r = await chamar('carregar');
      conexao.versao = r.versao;
      conexao.planilhaUrl = r.planilhaUrl || conexao.planilhaUrl;
      guardar();
      ultimoSalvo = new Date();
      mudar('salvo');
      return r.dados;
    } catch (e) {
      mudar('erro', e.message);
      throw e;
    }
  }

  /* Atualiza a aba de prazos (sem mudar a versão), para os e-mails ficarem em dia. */
  function atualizarPrazos() {
    if (!conectado()) return Promise.resolve();
    return chamar('prazos', { prazos: listaPrazos() }).catch(e => console.warn('Falha ao atualizar prazos', e));
  }

  async function salvarAgora(forcar = false) {
    if (!conectado()) return;
    if (salvandoAgora) { pendente = true; return; }
    salvandoAgora = true; pendente = false;
    mudar('salvando', 'Salvando na planilha…');
    try {
      const r = await chamar('salvar', {
        base: forcar ? '' : conexao.versao,
        dados: { termos: Store.termos, config: Store.regras() },
        prazos: listaPrazos(),
      });
      if (r.conflito) {
        salvandoAgora = false;
        mudar('erro', 'A planilha foi alterada em outro lugar.');
        ouvintes.forEach(fn => fn('conflito'));
        return;
      }
      conexao.versao = r.versao; guardar();
      ultimoSalvo = new Date();
      mudar('salvo');
    } catch (e) {
      mudar('erro', e.message);
    }
    salvandoAgora = false;
    if (pendente) salvarAgora();
  }

  function agendarSalvar() {
    if (!conectado()) return;
    clearTimeout(timer);
    mudar('pendente', 'Alterações a salvar…');
    timer = setTimeout(() => salvarAgora(), 1200);
  }

  function conectado() { return !!(conexao.url && conexao.token); }

  return {
    get conexao() { return conexao; },
    get estado() { return estado; },
    get mensagem() { return mensagem; },
    get ultimoSalvo() { return ultimoSalvo; },
    conectado,
    temPendencias() { return estado === 'pendente' || estado === 'salvando' || (estado === 'erro' && conectado()); },
    configurar(url, token) {
      conexao = { ...conexao, url: url.trim(), token: token.trim(), versao: '' };
      guardar();
    },
    desconectar() {
      conexao = { url: conexao.url, token: '', versao: '', planilhaUrl: '' };
      guardar();
      mudar('local');
    },
    aoMudar(fn) { ouvintes.push(fn); },
    carregar, salvarAgora, agendarSalvar, atualizarPrazos, listaPrazos,
    teste() { return chamar('teste', { prazos: listaPrazos() }); },
  };
})();
