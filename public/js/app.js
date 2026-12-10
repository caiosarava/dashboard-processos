/* Interface: quadro Kanban, calendário, lista de prazos e formulários. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const URG_NOME = { atrasado: 'Atrasado', critico: 'Urgente', atencao: 'Atenção', ok: 'Em dia', feito: 'Concluído' };

  let viewAtual = 'quadro';
  let mesCal = new Date(D.hoje().getFullYear(), D.hoje().getMonth(), 1);
  let rascunho = null;   // cópia do termo em edição
  let abaModal = 'gerais';

  /* ---------- utilidades ---------- */
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { el.hidden = true; }, 3500);
  }

  function termosFiltrados() {
    const q = $('#busca').value.trim().toLowerCase();
    const ent = $('#filtroEntidade').value;
    const fonte = $('#filtroFonte').value;
    return Store.termos.filter(t => {
      if (ent && t.entidade !== ent) return false;
      if (fonte && t.fonteRecurso !== fonte) return false;
      if (!q) return true;
      return [t.titulo, t.numeroTermo, t.numeroProcesso, t.entidade].join(' ').toLowerCase().includes(q);
    });
  }

  function atualizarFiltros() {
    const preencher = (sel, valores, rotulo) => {
      const atual = sel.value;
      const unicos = [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      sel.innerHTML = `<option value="">${rotulo}</option>` +
        unicos.map(v => `<option ${v === atual ? 'selected' : ''}>${esc(v)}</option>`).join('');
    };
    preencher($('#filtroEntidade'), Store.termos.map(t => t.entidade), 'Todas as entidades');
    preencher($('#filtroFonte'), Store.termos.map(t => t.fonteRecurso), 'Todas as fontes');
  }

  /* ---------- resumo ---------- */
  function renderResumo() {
    const cfg = Store.config;
    const ativos = Store.termos.filter(t => t.status !== 'concluido');
    let atrasados = 0, proximos30 = 0, global = 0, repassado = 0;
    ativos.forEach(t => {
      Prazos.pendentes(t, cfg).forEach(p => {
        if (p.dias < 0) atrasados++;
        else if (p.dias <= 30) proximos30++;
      });
      const f = Prazos.financeiro(t);
      global += f.global; repassado += f.repassado;
    });
    const pct = global ? Math.round(repassado / global * 100) : 0;
    $('#resumo').innerHTML = `
      <div class="card-resumo"><span class="num">${ativos.length}</span><span>termos ativos</span></div>
      <div class="card-resumo ${atrasados ? 'r-atrasado' : ''}" data-ir="prazos"><span class="num">${atrasados}</span><span>prazos atrasados</span></div>
      <div class="card-resumo ${proximos30 ? 'r-atencao' : ''}" data-ir="prazos"><span class="num">${proximos30}</span><span>prazos nos próximos 30 dias</span></div>
      <div class="card-resumo"><span class="num num-moeda">${D.moeda(global)}</span><span>valor global (ativos)</span></div>
      <div class="card-resumo"><span class="num num-moeda">${D.moeda(repassado)}</span><span>repassado (${pct}%)</span></div>`;
    $$('[data-ir]', $('#resumo')).forEach(el => el.onclick = () => trocarView(el.dataset.ir));
  }

  /* ---------- Kanban ---------- */
  function cardHTML(t) {
    const cfg = Store.config;
    const termino = Prazos.terminoVigente(t);
    const pend = Prazos.pendentes(t, cfg);
    const urg = t.status === 'concluido' ? 'feito' : Prazos.pior(pend);
    const prox = Prazos.proximo(t, cfg);
    const fin = Prazos.financeiro(t);
    const pctFin = fin.global ? Math.min(100, Math.round(fin.repassado / fin.global * 100)) : 0;

    let pctTempo = 0, txtVig = '';
    if (t.dataInicio && termino) {
      const total = D.diff(t.dataInicio, termino) || 1;
      pctTempo = Math.max(0, Math.min(100, Math.round(D.diff(t.dataInicio, D.hoje()) / total * 100)));
      const r = D.diasAte(termino);
      txtVig = r >= 0 ? `termina ${D.relativo(r)}` : `encerrada ${D.relativo(r)}`;
    }
    const atrasados = pend.filter(p => p.urgencia === 'atrasado').length;
    const chips = [];
    if (atrasados) chips.push(`<span class="chip chip-atrasado">${atrasados} atrasado${atrasados > 1 ? 's' : ''}</span>`);
    if (t.aditamentos.length) chips.push(`<span class="chip">${t.aditamentos.length} aditamento${t.aditamentos.length > 1 ? 's' : ''}</span>`);
    if (t.alteracoesPlano.length) chips.push(`<span class="chip">${t.alteracoesPlano.length} alt. plano</span>`);
    if (t.fonteRecurso) chips.push(`<span class="chip chip-fonte">${esc(t.fonteRecurso)}</span>`);

    return `
      <article class="card urg-${urg}" draggable="true" data-id="${t.id}" tabindex="0">
        <div class="card-topo">
          <span class="card-num">${esc(t.numeroTermo || 'Sem nº')}</span>
          <span class="badge badge-${urg}">${URG_NOME[urg]}</span>
        </div>
        <h3>${esc(t.titulo || '(sem título)')}</h3>
        <p class="card-ent">${esc(t.entidade)}</p>
        ${t.numeroProcesso ? `<p class="card-proc">Processo ${esc(t.numeroProcesso)}</p>` : ''}
        ${termino ? `
        <div class="barra-rotulo"><span>${D.br(t.dataInicio)} → ${D.br(termino)}</span><span>${txtVig}</span></div>
        <div class="barra"><div style="width:${pctTempo}%"></div></div>` : ''}
        ${fin.global ? `
        <div class="barra-rotulo"><span>Repassado ${D.moeda(fin.repassado)}</span><span>${pctFin}% de ${D.moeda(fin.global)}</span></div>
        <div class="barra barra-fin"><div style="width:${pctFin}%"></div></div>` : ''}
        ${prox && t.status !== 'concluido' ? `
        <div class="card-prox urg-txt-${prox.urgencia}">
          <span class="ponto" style="background:${TIPOS_PRAZO[prox.tipo].cor}"></span>
          <span>${esc(prox.label)}</span>
          <strong>${D.br(prox.data)} · ${D.relativo(prox.dias)}</strong>
        </div>` : ''}
        ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      </article>`;
  }

  function renderKanban() {
    const cfg = Store.config;
    const termos = termosFiltrados();
    const ordenar = (a, b) => {
      const pa = Prazos.proximo(a, cfg), pb = Prazos.proximo(b, cfg);
      return (pa ? pa.data : '9999').localeCompare(pb ? pb.data : '9999');
    };
    $('#kanban').innerHTML = STATUS.map(s => {
      const lista = termos.filter(t => t.status === s.id).sort(ordenar);
      return `
        <div class="coluna" data-status="${s.id}">
          <header><h2>${s.nome}</h2><span class="contador">${lista.length}</span></header>
          <div class="coluna-corpo">${lista.map(cardHTML).join('') ||
            (Store.termos.length === 0 && s.id === 'celebracao'
              ? `<div class="vazio">Nenhum termo cadastrado.<br><button class="btn btn-primario" data-novo>+ Novo termo</button><button class="btn" data-exemplo>Carregar exemplos</button></div>`
              : '<div class="vazio-col">Arraste cartões para cá</div>')}</div>
        </div>`;
    }).join('');

    $$('.card', $('#kanban')).forEach(c => {
      c.onclick = () => abrirTermo(c.dataset.id);
      c.onkeydown = e => { if (e.key === 'Enter') abrirTermo(c.dataset.id); };
      c.ondragstart = e => { e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('arrastando'); };
      c.ondragend = () => c.classList.remove('arrastando');
    });
    $$('.coluna', $('#kanban')).forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add('sobre'); };
      col.ondragleave = () => col.classList.remove('sobre');
      col.ondrop = e => {
        e.preventDefault();
        col.classList.remove('sobre');
        const id = e.dataTransfer.getData('text/plain');
        if (id) Store.mudarStatus(id, col.dataset.status);
      };
    });
    const bn = $('[data-novo]', $('#kanban'));
    if (bn) bn.onclick = () => abrirTermo(null);
    const be = $('[data-exemplo]', $('#kanban'));
    if (be) be.onclick = () => { Store.carregarExemplo(); toast('Exemplos carregados. Exclua-os quando quiser.'); };
  }

  /* ---------- Calendário ---------- */
  function todosPrazos(incluirConcluidos) {
    const cfg = Store.config;
    const lista = [];
    termosFiltrados().forEach(t => {
      Prazos.gerar(t, cfg).forEach(p => {
        if (incluirConcluidos || !p.concluido) lista.push({ ...p, termo: t });
      });
    });
    return lista.sort((a, b) => a.data.localeCompare(b.data));
  }

  function renderCalendario() {
    const ano = mesCal.getFullYear(), mes = mesCal.getMonth();
    $('#calTitulo').textContent = `${D.MESES[mes][0].toUpperCase()}${D.MESES[mes].slice(1)} de ${ano}`;
    $('#legenda').innerHTML = Object.values(TIPOS_PRAZO)
      .map(tp => `<span><i style="background:${tp.cor}"></i>${tp.nome}</span>`).join('');

    const inicio = new Date(ano, mes, 1);
    inicio.setDate(1 - inicio.getDay()); // começa no domingo
    const porDia = {};
    todosPrazos(true).forEach(p => { (porDia[p.data] = porDia[p.data] || []).push(p); });
    const hojeIso = D.iso(D.hoje());

    let html = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<div class="cal-cab">${d}</div>`).join('');
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
      const iso = D.iso(d);
      const eventos = porDia[iso] || [];
      html += `
        <div class="cal-dia ${d.getMonth() !== mes ? 'fora' : ''} ${iso === hojeIso ? 'hoje' : ''}">
          <span class="cal-n">${d.getDate()}</span>
          ${eventos.map(p => `
            <button class="evento ${p.concluido ? 'concluido' : ''} ev-${p.urgencia}" data-id="${p.termo.id}"
              style="--cor:${TIPOS_PRAZO[p.tipo].cor}"
              title="${esc(p.label)} — ${esc(p.termo.numeroTermo)} ${esc(p.termo.titulo)} (${URG_NOME[p.urgencia]})">
              ${esc(p.termo.numeroTermo || p.termo.titulo)} · ${esc(TIPOS_PRAZO[p.tipo].nome)}
            </button>`).join('')}
        </div>`;
      if (i === 34 && d.getMonth() !== mes) break; // 5 semanas bastam
    }
    $('#calendario').innerHTML = html;
    $$('.evento', $('#calendario')).forEach(b => b.onclick = () => abrirTermo(b.dataset.id));
  }

  /* ---------- Lista de prazos ---------- */
  function renderPrazos() {
    const lista = todosPrazos(false).filter(p => !p.informativo || p.dias >= 0);
    const grupos = [
      { nome: 'Atrasados', cls: 'atrasado', itens: lista.filter(p => p.dias < 0) },
      { nome: 'Próximos 30 dias', cls: 'critico', itens: lista.filter(p => p.dias >= 0 && p.dias <= 30) },
      { nome: 'De 31 a 90 dias', cls: 'atencao', itens: lista.filter(p => p.dias > 30 && p.dias <= 90) },
      { nome: 'Mais adiante', cls: 'ok', itens: lista.filter(p => p.dias > 90) },
    ];
    $('#listaPrazos').innerHTML = grupos.map(g => `
      <section class="grupo-prazos">
        <h2 class="g-${g.cls}">${g.nome} <span class="contador">${g.itens.length}</span></h2>
        ${g.itens.length ? `<table class="tabela-prazos">
          <thead><tr><th>Data</th><th>Prazo</th><th>Termo</th><th>Entidade</th><th></th></tr></thead>
          <tbody>${g.itens.map(p => `
            <tr data-id="${p.termo.id}">
              <td class="nowrap"><strong>${D.br(p.data)}</strong><br><small class="urg-txt-${p.urgencia}">${D.relativo(p.dias)}</small></td>
              <td><span class="ponto" style="background:${TIPOS_PRAZO[p.tipo].cor}"></span>${esc(p.label)}</td>
              <td>${esc(p.termo.numeroTermo)}<br><small>${esc(p.termo.titulo)}</small></td>
              <td>${esc(p.termo.entidade)}</td>
              <td class="nowrap">${p.marcavel ? `<button class="btn btn-peq" data-feito="${p.id}" data-termo="${p.termo.id}">Marcar como feito</button>` : ''}</td>
            </tr>`).join('')}</tbody></table>` : '<p class="vazio-col">Nada aqui.</p>'}
      </section>`).join('');

    $$('tr[data-id]', $('#listaPrazos')).forEach(tr => tr.onclick = e => {
      if (e.target.closest('[data-feito]')) return;
      abrirTermo(tr.dataset.id);
    });
    $$('[data-feito]', $('#listaPrazos')).forEach(b => b.onclick = () => {
      const t = Store.termo(b.dataset.termo);
      t.feitos = { ...t.feitos, [b.dataset.feito]: { ...(t.feitos[b.dataset.feito] || {}), data: D.iso(D.hoje()) } };
      Store.salvarTermo(t);
      toast('Prazo marcado como cumprido.');
    });
  }

  /* ---------- Aviso de backup ---------- */
  function renderAvisoBackup() {
    const el = $('#avisoBackup');
    const ult = Store.config.ultimoBackup;
    const dias = ult ? D.diff(ult.slice(0, 10), D.hoje()) : null;
    if (!Planilha.conectado() && Store.termos.length && (dias === null || dias > 30)) {
      el.innerHTML = `Os dados ficam salvos só neste navegador. ${ult ? `Último backup há ${dias} dias.` : 'Você ainda não fez backup.'}
        <button class="btn btn-peq" id="btnBackupRapido">Baixar backup agora</button>
        <button class="btn btn-peq" id="btnConectarRapido">Conectar à planilha Google</button>`;
      el.hidden = false;
      $('#btnBackupRapido').onclick = baixarBackup;
      $('#btnConectarRapido').onclick = abrirConexao;
    } else el.hidden = true;
  }

  function render() {
    atualizarFiltros();
    renderResumo();
    renderAvisoBackup();
    if (viewAtual === 'quadro') renderKanban();
    if (viewAtual === 'calendario') renderCalendario();
    if (viewAtual === 'prazos') renderPrazos();
  }

  function trocarView(v) {
    viewAtual = v;
    $$('.aba').forEach(b => b.classList.toggle('ativa', b.dataset.view === v));
    $$('.view').forEach(s => { s.hidden = s.id !== 'view-' + v; });
    render();
  }

  /* ---------- Modal do termo ---------- */
  function abrirTermo(id) {
    const t = id ? Store.termo(id) : Store.normalizarTermo({});
    rascunho = JSON.parse(JSON.stringify(t));
    rascunho._novo = !id;
    abaModal = 'gerais';
    $('#modalTitulo').textContent = id ? `${t.numeroTermo || 'Termo'} — ${t.titulo || ''}` : 'Novo termo';
    $('#btnExcluir').hidden = !id;
    renderModal();
    $('#modalTermo').showModal();
  }

  const campo = (rot, nome, valor, tipo = 'text', extra = '') =>
    `<label class="campo"><span>${rot}</span><input type="${tipo}" name="${nome}" value="${esc(valor)}" ${extra}></label>`;
  const select = (rot, nome, opcoes, valor, extra = '') =>
    `<label class="campo"><span>${rot}</span><select name="${nome}" ${extra}>${opcoes.map(o => {
      const [v, txt] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(v)}" ${v === valor ? 'selected' : ''}>${esc(txt)}</option>`;
    }).join('')}</select></label>`;

  /* Lê os campos visíveis do formulário para o rascunho. */
  function coletar() {
    const corpo = $('#modalCorpo');
    $$('[name]', corpo).forEach(el => {
      const n = el.name;
      if (n.startsWith('x-')) return; // campos auxiliares, não fazem parte do termo
      if (n.includes('.')) {
        // listas: lista.indice.campo
        const [lista, i, c] = n.split('.');
        if (rascunho[lista] && rascunho[lista][i]) rascunho[lista][i][c] = el.type === 'number' ? Number(el.value) : el.value;
      } else if (n.startsWith('feito:')) {
        const id = n.slice(6);
        const [, campoF] = id.split('|');
        const chave = id.split('|')[0];
        const atual = rascunho.feitos[chave] || {};
        if (campoF === 'ok') {
          if (el.checked) rascunho.feitos[chave] = { ...atual, data: atual.data || D.iso(D.hoje()) };
          else delete rascunho.feitos[chave];
        } else if (rascunho.feitos[chave]) {
          rascunho.feitos[chave][campoF] = el.type === 'number' ? Number(el.value) : el.value;
        }
      } else {
        rascunho[n] = el.type === 'number' ? Number(el.value) : el.value;
      }
    });
  }

  function linhaTabela(lista, i, colunas) {
    return `<tr>${colunas.map(c => {
      const v = rascunho[lista][i][c.campo] ?? '';
      if (c.opcoes) return `<td><select name="${lista}.${i}.${c.campo}">${c.opcoes.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></td>`;
      return `<td><input type="${c.tipo || 'text'}" name="${lista}.${i}.${c.campo}" value="${esc(v)}" ${c.tipo === 'number' ? 'step="0.01"' : ''} placeholder="${esc(c.ph || '')}"></td>`;
    }).join('')}<td><button type="button" class="btn btn-icone btn-peq" data-remover="${lista}.${i}" title="Remover">🗑</button></td></tr>`;
  }

  function tabelaEditavel(lista, colunas, rotuloAdd) {
    const itens = rascunho[lista];
    return `
      <table class="tabela-edit">
        <thead><tr>${colunas.map(c => `<th>${c.rot}</th>`).join('')}<th></th></tr></thead>
        <tbody>${itens.map((_, i) => linhaTabela(lista, i, colunas)).join('') ||
          `<tr><td colspan="${colunas.length + 1}" class="vazio-col">Nenhum registro.</td></tr>`}</tbody>
      </table>
      <button type="button" class="btn" data-adicionar="${lista}">+ ${rotuloAdd}</button>`;
  }

  function renderModal() {
    const t = rascunho;
    const cfg = Store.config;
    const corpo = $('#modalCorpo');
    $$('#modalAbas button').forEach(b => b.classList.toggle('ativa', b.dataset.tab === abaModal));
    const termino = Prazos.terminoVigente(t);
    const prazos = Prazos.gerar(t, cfg);
    let html = '';

    if (abaModal === 'gerais') {
      html = `
        <div class="grade">
          ${campo('Número do processo', 'numeroProcesso', t.numeroProcesso, 'text', 'placeholder="ex.: 12345/2026"')}
          ${campo('Número do termo *', 'numeroTermo', t.numeroTermo, 'text', 'placeholder="ex.: TF 001/2026"')}
          <label class="campo largo"><span>Título / objeto *</span><input name="titulo" value="${esc(t.titulo)}"></label>
          <label class="campo largo"><span>Entidade (OSC)</span><input name="entidade" value="${esc(t.entidade)}" list="listaEntidades"></label>
          <datalist id="listaEntidades">${[...new Set(Store.termos.map(x => x.entidade).filter(Boolean))].map(e => `<option value="${esc(e)}">`).join('')}</datalist>
          ${select('Tipo de instrumento', 'tipoInstrumento', TIPOS_INSTRUMENTO, t.tipoInstrumento)}
          <label class="campo"><span>Fonte do recurso</span><input name="fonteRecurso" value="${esc(t.fonteRecurso)}" list="listaFontes" placeholder="selecione ou digite"></label>
          <datalist id="listaFontes">${[...new Set([...FONTES_RECURSO, ...Store.termos.map(x => x.fonteRecurso).filter(Boolean)])].map(e => `<option value="${esc(e)}">`).join('')}</datalist>
          ${campo('Data de início', 'dataInicio', t.dataInicio, 'date')}
          ${campo('Data de término (original)', 'dataTermino', t.dataTermino, 'date')}
          ${select('Status', 'status', STATUS.map(s => [s.id, s.nome]), t.status)}
          <div class="campo info">
            <span>Término vigente</span>
            <strong>${D.br(termino)}</strong>
            ${termino !== t.dataTermino && termino ? '<small>alterado por aditivo</small>' : ''}
          </div>
          <label class="campo largo"><span>Observações</span><textarea name="observacoes" rows="3">${esc(t.observacoes)}</textarea></label>
        </div>
        <h3>Próximos prazos deste termo</h3>
        ${listaPrazosTermo(prazos.filter(p => !p.concluido).slice(0, 6))}`;
    }

    if (abaModal === 'financeiro') {
      const f = Prazos.financeiro(t);
      html = `
        <div class="grade">
          ${campo('Valor global original (R$)', 'valorGlobal', t.valorGlobal || '', 'number', 'step="0.01" min="0"')}
          <div class="campo info"><span>Valor global vigente</span><strong>${D.moeda(f.global)}</strong><small>original + aditivos de valor</small></div>
        </div>
        <div class="kpis">
          <div><span>Repassado</span><strong>${D.moeda(f.repassado)}</strong></div>
          <div><span>A repassar</span><strong>${D.moeda(f.aRepassar)}</strong></div>
          <div><span>Executado (prest. parciais)</span><strong>${D.moeda(f.executado)}</strong></div>
          <div><span>Soma das parcelas previstas</span><strong class="${Math.abs(f.previsto - f.global) > 0.009 && t.repasses.length ? 'alerta-txt' : ''}">${D.moeda(f.previsto)}</strong></div>
        </div>
        <h3>Cronograma de repasses</h3>
        <p class="ajuda">Preencha a data efetiva quando o repasse for creditado: ele sai da lista de alertas.</p>
        ${tabelaEditavel('repasses', [
          { rot: 'Parcela', campo: 'parcela', tipo: 'number' },
          { rot: 'Data prevista', campo: 'dataPrevista', tipo: 'date' },
          { rot: 'Valor (R$)', campo: 'valor', tipo: 'number' },
          { rot: 'Data efetiva', campo: 'dataEfetiva', tipo: 'date' },
        ], 'Adicionar parcela')}
        <details class="gerador">
          <summary>Gerar parcelas automaticamente</summary>
          <div class="grade">
            <label class="campo"><span>Nº de parcelas</span><input type="number" id="gerNum" min="1" value="${t.repasses.length || 12}"></label>
            <label class="campo"><span>A cada (meses)</span><input type="number" id="gerIntervalo" min="1" value="1"></label>
            <label class="campo"><span>1ª parcela em</span><input type="date" id="gerInicio" value="${esc(t.dataInicio)}"></label>
            <div class="campo"><span>&nbsp;</span><button type="button" class="btn" id="btnGerarRepasses">Gerar (divide o valor global)</button></div>
          </div>
        </details>`;
    }

    if (abaModal === 'aditamentos') {
      const pAdt = prazos.find(p => p.tipo === 'aditivo');
      html = `
        ${pAdt ? `
        <div class="destaque urg-${pAdt.urgencia}">
          <div><strong>Prazo limite para solicitar aditivo:</strong> ${D.br(pAdt.data)}
            ${!pAdt.concluido ? `<span class="urg-txt-${pAdt.urgencia}">(${D.relativo(pAdt.dias)})</span>` : ''}
            <br><small>${cfg.diasAntesAditivo} dias antes do término vigente (${D.br(termino)}).</small></div>
          <label class="check"><input type="checkbox" name="feito:${pAdt.id}|ok" ${t.feitos[pAdt.id] ? 'checked' : ''}> Resolvido (aditivo já solicitado ou não será necessário)</label>
        </div>` : '<p class="ajuda">Informe as datas de início e término para calcular o prazo de aditivo.</p>'}
        <p class="ajuda">Aditivos com <em>nova data de término</em> atualizam automaticamente a vigência e todos os prazos do termo. Use valores negativos para supressão.</p>
        ${tabelaEditavel('aditamentos', [
          { rot: 'Nº', campo: 'numero', ph: '1º' },
          { rot: 'Data', campo: 'data', tipo: 'date' },
          { rot: 'Tipo', campo: 'tipo', opcoes: TIPOS_ADITAMENTO },
          { rot: 'Nova data de término', campo: 'novaDataTermino', tipo: 'date' },
          { rot: 'Acréscimo de valor (R$)', campo: 'valorAcrescimo', tipo: 'number' },
          { rot: 'Descrição', campo: 'descricao' },
        ], 'Adicionar aditamento')}`;
    }

    if (abaModal === 'plano') {
      html = `
        <p class="ajuda">Registre as alterações no plano de trabalho (remanejamentos, mudança de metas, cronograma etc.).</p>
        ${tabelaEditavel('alteracoesPlano', [
          { rot: 'Data', campo: 'data', tipo: 'date' },
          { rot: 'Descrição', campo: 'descricao' },
          { rot: 'Situação', campo: 'situacao', opcoes: SITUACOES_PLANO },
          { rot: 'Data da decisão', campo: 'dataDecisao', tipo: 'date' },
        ], 'Adicionar alteração')}`;
    }

    if (abaModal === 'contas') {
      const parciais = prazos.filter(p => p.tipo === 'parcial');
      const final = prazos.find(p => p.tipo === 'final');
      html = `
        ${final ? `
        <div class="destaque urg-${final.urgencia}">
          <div><strong>Prestação de contas final:</strong> até ${D.br(final.data)}
            ${!final.concluido ? `<span class="urg-txt-${final.urgencia}">(${D.relativo(final.dias)})</span>` : ''}
            <br><small>${cfg.diasPrestacaoFinal} dias após o término vigente.</small></div>
          <label class="check"><input type="checkbox" name="feito:pcf|ok" ${t.feitos.pcf ? 'checked' : ''}> Entregue</label>
          ${t.feitos.pcf ? `<label class="campo campo-inline"><span>em</span><input type="date" name="feito:pcf|data" value="${esc(t.feitos.pcf.data)}"></label>` : ''}
        </div>` : ''}
        <h3>Prestações de contas parciais (mensais)</h3>
        <p class="ajuda">Vencimento: dia ${cfg.diaPrestacaoParcial} do mês seguinte à competência (ajustável nas configurações).</p>
        ${parciais.length ? `<table class="tabela-edit">
          <thead><tr><th>Competência</th><th>Vencimento</th><th>Situação</th><th>Entregue</th><th>Data de entrega</th><th>Valor executado (R$)</th></tr></thead>
          <tbody>${parciais.map(p => {
            const f = t.feitos[p.id];
            return `<tr class="${p.concluido ? 'linha-ok' : ''}">
              <td>${D.mesAno(p.competencia)}</td>
              <td>${D.br(p.data)}</td>
              <td><span class="badge badge-${p.urgencia}">${URG_NOME[p.urgencia]}</span></td>
              <td><input type="checkbox" name="feito:${p.id}|ok" ${f ? 'checked' : ''}></td>
              <td>${f ? `<input type="date" name="feito:${p.id}|data" value="${esc(f.data)}">` : ''}</td>
              <td>${f ? `<input type="number" step="0.01" name="feito:${p.id}|valor" value="${esc(f.valor ?? '')}">` : ''}</td>
            </tr>`;
          }).join('')}</tbody></table>` : '<p class="vazio-col">Informe as datas de início e término na aba "Dados gerais".</p>'}`;
    }

    if (abaModal === 'relatorios') {
      html = `
        <p class="ajuda">Relatórios de monitoramento e avaliação. Preencha a data de entrega quando o relatório for concluído.</p>
        ${tabelaEditavel('relatorios', [
          { rot: 'Descrição', campo: 'descricao', ph: 'Relatório de monitoramento e avaliação' },
          { rot: 'Data prevista', campo: 'dataPrevista', tipo: 'date' },
          { rot: 'Data de entrega', campo: 'dataEntrega', tipo: 'date' },
        ], 'Adicionar relatório')}
        <details class="gerador">
          <summary>Gerar relatórios periódicos</summary>
          <div class="grade">
            ${select('Periodicidade', 'x-periodo', [['1', 'Mensal'], ['2', 'Bimestral'], ['3', 'Trimestral'], ['4', 'Quadrimestral'], ['6', 'Semestral'], ['12', 'Anual']], '3', 'id="gerPeriodo"')}
            <div class="campo"><span>&nbsp;</span><button type="button" class="btn" id="btnGerarRelatorios">Gerar até o fim da vigência</button></div>
          </div>
        </details>`;
    }

    corpo.innerHTML = html;
    ligarEventosModal();
  }

  function listaPrazosTermo(lista) {
    if (!lista.length) return '<p class="vazio-col">Nenhum prazo pendente.</p>';
    return `<ul class="mini-prazos">${lista.map(p => `
      <li><span class="ponto" style="background:${TIPOS_PRAZO[p.tipo].cor}"></span>
        <span>${esc(p.label)}</span>
        <strong class="urg-txt-${p.urgencia}">${D.br(p.data)} · ${D.relativo(p.dias)}</strong></li>`).join('')}</ul>`;
  }

  function ligarEventosModal() {
    const corpo = $('#modalCorpo');
    // re-render quando mudam campos que afetam cálculos
    $$('input[type=checkbox], input[type=date], select[name=status], input[name=valorGlobal], input[name*="valor"]', corpo)
      .forEach(el => el.addEventListener('change', () => { coletar(); renderModal(); }));
    $$('select[name*="."]', corpo).forEach(el => el.addEventListener('change', () => coletar()));

    $$('[data-adicionar]', corpo).forEach(b => b.onclick = () => {
      coletar();
      const lista = b.dataset.adicionar;
      const novo = { id: Store.uid() };
      if (lista === 'repasses') novo.parcela = rascunho.repasses.length + 1;
      if (lista === 'aditamentos') { novo.numero = `${rascunho.aditamentos.length + 1}º`; novo.tipo = 'Prazo'; novo.data = D.iso(D.hoje()); }
      if (lista === 'alteracoesPlano') { novo.situacao = 'Solicitada'; novo.data = D.iso(D.hoje()); }
      rascunho[lista].push(novo);
      renderModal();
    });
    $$('[data-remover]', corpo).forEach(b => b.onclick = () => {
      coletar();
      const [lista, i] = b.dataset.remover.split('.');
      rascunho[lista].splice(Number(i), 1);
      renderModal();
    });

    const gr = $('#btnGerarRepasses');
    if (gr) gr.onclick = () => {
      coletar();
      const n = Number($('#gerNum').value), intervalo = Number($('#gerIntervalo').value), ini = $('#gerInicio').value;
      if (!n || !intervalo || !ini) return toast('Preencha nº de parcelas, intervalo e data da 1ª parcela.');
      if (rascunho.repasses.length && !confirm('Substituir as parcelas existentes?')) return;
      const total = Prazos.valorVigente(rascunho);
      const base = Math.floor(total / n * 100) / 100;
      rascunho.repasses = Array.from({ length: n }, (_, i) => ({
        id: Store.uid(), parcela: i + 1, dataPrevista: D.addMeses(ini, i * intervalo),
        valor: i === n - 1 ? Math.round((total - base * (n - 1)) * 100) / 100 : base, dataEfetiva: '',
      }));
      renderModal();
    };

    const grl = $('#btnGerarRelatorios');
    if (grl) grl.onclick = () => {
      coletar();
      const periodo = Number($('#gerPeriodo').value);
      const termino = Prazos.terminoVigente(rascunho);
      if (!rascunho.dataInicio || !termino) return toast('Informe início e término na aba "Dados gerais".');
      const datas = [];
      for (let i = 1; ; i++) {
        const d = D.addMeses(rascunho.dataInicio, i * periodo);
        if (d > termino) break;
        datas.push(d);
      }
      if (!datas.length || datas[datas.length - 1] !== termino) datas.push(termino);
      rascunho.relatorios.push(...datas.map((d, i) => ({
        id: Store.uid(), descricao: `Relatório de monitoramento e avaliação ${i + 1}/${datas.length}`, dataPrevista: d, dataEntrega: '',
      })));
      renderModal();
    };
  }

  function salvarModal() {
    coletar();
    const t = rascunho;
    if (!t.titulo.trim() && !t.numeroTermo.trim()) {
      abaModal = 'gerais'; renderModal();
      return toast('Informe ao menos o número do termo ou o título.');
    }
    if (t.dataInicio && t.dataTermino && t.dataTermino < t.dataInicio) {
      abaModal = 'gerais'; renderModal();
      return toast('A data de término é anterior à data de início.');
    }
    delete t._novo;
    // limpa linhas vazias
    t.aditamentos = t.aditamentos.filter(a => a.data || a.descricao || a.novaDataTermino || a.valorAcrescimo);
    t.alteracoesPlano = t.alteracoesPlano.filter(a => a.descricao || a.data);
    t.repasses = t.repasses.filter(r => r.dataPrevista || r.valor);
    t.relatorios = t.relatorios.filter(r => r.dataPrevista || r.descricao);
    Store.salvarTermo(t);
    $('#modalTermo').close();
    toast('Termo salvo.');
  }

  /* ---------- Configurações ---------- */
  function abrirConfig() {
    const c = Store.config;
    const num = (rot, nome, ajuda) => `<label class="campo"><span>${rot}</span><input type="number" min="0" name="${nome}" value="${c[nome]}"><small>${ajuda || ''}</small></label>`;
    $('#configCorpo').innerHTML = `
      <h3>Regras de prazo</h3>
      <div class="grade">
        ${num('Solicitar aditivo (dias antes do término)', 'diasAntesAditivo', 'Lei 13.019/2014, art. 55: mínimo 30')}
        ${num('Prestação final (dias após o término)', 'diasPrestacaoFinal', 'Lei 13.019/2014, art. 69: até 90')}
        ${num('Prestação parcial: dia do mês seguinte', 'diaPrestacaoParcial')}
      </div>
      <h3>Cores de alerta</h3>
      <div class="grade">
        ${num('Prazos longos: amarelo a partir de (dias)', 'longoAmarelo', 'vigência, aditivo, prestação final')}
        ${num('Prazos longos: vermelho a partir de (dias)', 'longoVermelho')}
        ${num('Prazos curtos: amarelo a partir de (dias)', 'curtoAmarelo', 'prestação parcial, repasses, relatórios')}
        ${num('Prazos curtos: vermelho a partir de (dias)', 'curtoVermelho')}
      </div>
      <h3>Planilha Google</h3>
      ${Planilha.conectado() ? `
        <p class="ajuda">Conectado. ${esc(textoStatus().titulo)}</p>
        <div class="linha">
          ${Planilha.conexao.planilhaUrl ? `<a class="btn" href="${esc(Planilha.conexao.planilhaUrl)}" target="_blank" rel="noopener">Abrir planilha ↗</a>` : ''}
          <button type="button" class="btn" id="btnRecarregar">Recarregar da planilha</button>
          <button type="button" class="btn" id="btnTesteEmail">Enviar e-mail de teste</button>
          <button type="button" class="btn" id="btnAlterarConexao">Alterar conexão…</button>
          <button type="button" class="btn btn-perigo" id="btnDesconectar">Desconectar</button>
        </div>
        <p class="ajuda">Os avisos por e-mail são enviados pela própria planilha, uma vez por dia (veja <code>apps-script/LEIA-ME.md</code>).</p>` : `
        <p class="ajuda">Não conectado: os dados estão só neste navegador.</p>
        <button type="button" class="btn btn-primario" id="btnAlterarConexao">Conectar à planilha…</button>`}
      <h3>Backup dos dados</h3>
      <p class="ajuda">${Planilha.conectado() ? 'Os dados estão na planilha; o backup em arquivo é uma cópia extra.' : 'Os dados ficam no armazenamento deste navegador. Baixe um backup regularmente.'}
        ${c.ultimoBackup ? `Último: ${new Date(c.ultimoBackup).toLocaleString('pt-BR')}.` : ''}</p>
      <div class="linha">
        <button type="button" class="btn" id="btnExportar">Baixar backup (.json)</button>
        <button type="button" class="btn" id="btnImportar">Restaurar backup…</button>
      </div>`;

    $('#btnAlterarConexao').onclick = () => { $('#modalConfig').close(); abrirConexao(); };
    if (Planilha.conectado()) {
      $('#btnRecarregar').onclick = async () => {
        if (Planilha.temPendencias() && !confirm('Há alterações ainda não salvas. Descartá-las e recarregar?')) return;
        $('#modalConfig').close();
        await recarregarDaPlanilha();
      };
      $('#btnTesteEmail').onclick = async () => {
        try { await Planilha.teste(); toast('E-mail de teste enviado. Confira sua caixa de entrada.'); }
        catch (e) { toast(e.message); }
      };
      $('#btnDesconectar').onclick = () => {
        if (!confirm('Desconectar este navegador da planilha? Os dados da planilha não serão apagados.')) return;
        Planilha.desconectar();
        $('#modalConfig').close();
        render();
      };
    }
    $('#btnExportar').onclick = baixarBackup;
    $('#btnImportar').onclick = () => $('#arquivoImport').click();
    $('#modalConfig').showModal();
  }

  function salvarConfig() {
    const f = $('#formConfig');
    const c = {};
    $$('[name]', f).forEach(el => {
      if (el.type === 'number') c[el.name] = Math.max(0, Number(el.value) || 0);
    });
    c.diaPrestacaoParcial = Math.min(31, Math.max(1, c.diaPrestacaoParcial));
    Store.salvarConfig(c);
    $('#modalConfig').close();
    toast('Configurações salvas.');
  }

  function baixarBackup() {
    const blob = new Blob([Store.exportar()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `termos-fomento-backup-${D.iso(D.hoje())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    Store.marcarConfig({ ultimoBackup: new Date().toISOString() });
    renderAvisoBackup();
  }

  /* ---------- Planilha: status e conexão ---------- */
  function textoStatus() {
    const e = Planilha.estado;
    const hora = Planilha.ultimoSalvo ? Planilha.ultimoSalvo.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    if (!Planilha.conectado()) return { cls: 'st-local', txt: 'Só neste navegador · conectar planilha', titulo: 'Clique para conectar à planilha Google' };
    if (e === 'carregando') return { cls: 'st-andamento', txt: 'Carregando da planilha…', titulo: '' };
    if (e === 'pendente' || e === 'salvando') return { cls: 'st-andamento', txt: 'Salvando…', titulo: '' };
    if (e === 'erro') return { cls: 'st-erro', txt: 'Erro ao salvar · tentar de novo', titulo: Planilha.mensagem };
    return { cls: 'st-ok', txt: 'Salvo na planilha', titulo: hora ? `Última sincronização às ${hora}` : '' };
  }

  function renderStatus() {
    const st = textoStatus();
    const el = $('#statusPlanilha');
    el.className = 'status-planilha ' + st.cls;
    el.textContent = st.txt;
    el.title = st.titulo;
  }

  async function recarregarDaPlanilha() {
    try {
      const dados = await Planilha.carregar();
      Store.substituir(dados);
      Planilha.atualizarPrazos();
      return true;
    } catch (e) {
      if (e.senha) abrirConexao(e.message);
      else toast(e.message);
      return false;
    }
  }

  function abrirConexao(erro) {
    const c = Planilha.conexao;
    $('#conexaoCorpo').innerHTML = `
      <p class="ajuda">Os dados ficam numa planilha do seu Google Drive, gravada por um Apps Script.
        Siga o passo a passo em <code>apps-script/LEIA-ME.md</code> para obter a URL e definir a senha.</p>
      ${typeof erro === 'string' ? `<p class="erro-msg">${esc(erro)}</p>` : ''}
      <label class="campo"><span>URL do Apps Script (termina em /exec)</span>
        <input name="url" value="${esc(c.url)}" placeholder="https://script.google.com/macros/s/…/exec" required></label>
      <label class="campo"><span>Senha de acesso (a mesma definida no script)</span>
        <input name="senha" type="password" value="${esc(c.token)}" autocomplete="current-password" required></label>`;
    $('#modalConexao').showModal();
    $('[name=' + (c.url ? 'senha' : 'url') + ']', $('#conexaoCorpo')).focus();
  }

  async function conectar() {
    const url = $('#conexaoCorpo [name=url]').value.trim();
    const senha = $('#conexaoCorpo [name=senha]').value.trim();
    if (!/^(https:\/\/|http:\/\/localhost)/.test(url)) return toast('Informe a URL do Apps Script (https://script.google.com/…/exec).');
    if (!senha) return toast('Informe a senha.');
    const btn = $('#btnConectar');
    btn.disabled = true; btn.textContent = 'Conectando…';
    const locais = Store.termos.length;
    Planilha.configurar(url, senha);
    try {
      const dados = await Planilha.carregar();
      $('#modalConexao').close();
      if (!dados.termos.length && locais) {
        if (confirm(`A planilha está vazia. Enviar para ela os ${locais} termo(s) deste navegador?`)) {
          await Planilha.salvarAgora(true);
          toast('Dados enviados para a planilha.');
        } else {
          Planilha.desconectar();
          toast('Conexão cancelada. Os dados deste navegador foram mantidos.');
        }
        return;
      } else if (dados.termos.length && locais &&
        !confirm(`A planilha já tem ${dados.termos.length} termo(s). Eles vão substituir os dados deste navegador. Continuar?`)) {
        Planilha.desconectar();
        return;
      }
      Store.substituir(dados);
      Planilha.atualizarPrazos();
      toast('Conectado à planilha.');
    } catch (e) {
      Planilha.desconectar();
      $('#conexaoCorpo .erro-msg')?.remove();
      $('#conexaoCorpo').insertAdjacentHTML('afterbegin', `<p class="erro-msg">${esc(e.message)}</p>`);
    } finally {
      btn.disabled = false; btn.textContent = 'Conectar';
    }
  }

  /* Na Vercel, /api/config informa a URL do script definida nas variáveis de ambiente. */
  async function urlPadrao() {
    if (location.protocol === 'file:') return '';
    try {
      const r = await fetch('/api/config', { cache: 'no-store' });
      if (!r.ok) return '';
      return (await r.json()).appsScriptUrl || '';
    } catch (e) { return ''; }
  }

  /* ---------- inicialização ---------- */
  function init() {
    Store.carregar();
    Store.aoMudar(origem => { render(); if (origem === 'usuario') Planilha.agendarSalvar(); });
    Planilha.aoMudar(estado => {
      if (estado === 'conflito') {
        const recarregar = confirm('A planilha foi alterada em outro lugar (outro computador ou edição direta na planilha).\n\n' +
          'OK: carregar a versão da planilha (sua última alteração será descartada).\n' +
          'Cancelar: sobrescrever a planilha com os dados deste navegador.');
        if (recarregar) recarregarDaPlanilha(); else Planilha.salvarAgora(true);
        return;
      }
      renderStatus();
      renderAvisoBackup();
    });
    $('#statusPlanilha').onclick = () => {
      if (!Planilha.conectado()) abrirConexao();
      else if (Planilha.estado === 'erro') Planilha.salvarAgora();
      else abrirConfig();
    };
    $('#formConexao').onsubmit = e => { e.preventDefault(); conectar(); };
    window.addEventListener('beforeunload', e => {
      if (Planilha.temPendencias()) { e.preventDefault(); e.returnValue = ''; }
    });

    $$('.aba').forEach(b => b.onclick = () => trocarView(b.dataset.view));
    $('#btnNovo').onclick = () => abrirTermo(null);
    $('#btnConfig').onclick = abrirConfig;
    ['busca', 'filtroEntidade', 'filtroFonte'].forEach(id => $('#' + id).addEventListener('input', render));

    $('#calAnt').onclick = () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() - 1, 1); renderCalendario(); };
    $('#calProx').onclick = () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() + 1, 1); renderCalendario(); };
    $('#calHoje').onclick = () => { mesCal = new Date(D.hoje().getFullYear(), D.hoje().getMonth(), 1); renderCalendario(); };

    $('#modalAbas').onclick = e => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      coletar(); abaModal = b.dataset.tab; renderModal();
    };
    $('#formTermo').onsubmit = e => { e.preventDefault(); salvarModal(); };
    $('#btnExcluir').onclick = () => {
      if (confirm(`Excluir o termo "${rascunho.numeroTermo || rascunho.titulo}"? Esta ação não pode ser desfeita.`)) {
        Store.excluirTermo(rascunho.id);
        $('#modalTermo').close();
        toast('Termo excluído.');
      }
    };
    $('#formConfig').onsubmit = e => { e.preventDefault(); salvarConfig(); };
    $$('[data-fechar]').forEach(b => b.onclick = () => b.closest('dialog').close());

    $('#arquivoImport').onchange = async e => {
      const arq = e.target.files[0];
      e.target.value = '';
      if (!arq) return;
      if (!confirm('Restaurar este backup? Os dados atuais deste navegador serão substituídos.')) return;
      try {
        Store.importar(await arq.text());
        $('#modalConfig').close();
        toast('Backup restaurado.');
      } catch (err) { toast('Arquivo inválido: ' + err.message); }
    };

    render();
    renderStatus();
    if (Planilha.conectado()) {
      recarregarDaPlanilha();
    } else {
      urlPadrao().then(url => {
        if (url && !Planilha.conexao.url) {
          Planilha.configurar(url, '');
          abrirConexao();
        }
      });
    }
  }

  init();
})();
