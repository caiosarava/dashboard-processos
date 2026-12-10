/* Envio da lista de prazos pendentes para o Google Apps Script,
   que guarda os dados e dispara os e-mails de aviso diariamente. */
const Email = (() => {
  let timer = null;

  function montarPayload(acao) {
    const cfg = Store.config;
    const prazos = [];
    Store.termos.filter(t => t.status !== 'concluido').forEach(t => {
      Prazos.pendentes(t, cfg).forEach(p => {
        const longo = TIPOS_PRAZO[p.tipo].longo;
        prazos.push({
          data: p.data,
          tipo: TIPOS_PRAZO[p.tipo].nome,
          descricao: p.label,
          termo: t.numeroTermo,
          processo: t.numeroProcesso,
          titulo: t.titulo,
          entidade: t.entidade,
          vermelho: longo ? cfg.longoVermelho : cfg.curtoVermelho,
          amarelo: longo ? cfg.longoAmarelo : cfg.curtoAmarelo,
        });
      });
    });
    return { token: cfg.emailToken, acao, geradoEm: new Date().toISOString(), prazos };
  }

  async function enviar(acao = 'sincronizar') {
    const cfg = Store.config;
    if (!cfg.emailUrl) throw new Error('Informe a URL do Apps Script nas configurações.');
    // "text/plain" evita a verificação CORS prévia; a resposta é opaca (no-cors).
    await fetch(cfg.emailUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(montarPayload(acao)),
    });
    Store.marcarConfig({ ultimoEnvio: new Date().toISOString() });
  }

  /* Sincroniza automaticamente alguns segundos após cada alteração. */
  function agendar() {
    const cfg = Store.config;
    if (!cfg.emailUrl || !cfg.emailAuto) return;
    clearTimeout(timer);
    timer = setTimeout(() => enviar().catch(e => console.warn('Falha ao sincronizar alertas', e)), 3000);
  }

  return { enviar, agendar, montarPayload };
})();
