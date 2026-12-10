/* Cálculo de prazos e obrigações de cada termo. */
const TIPOS_PRAZO = {
  vigencia: { nome: 'Fim da vigência', cor: '#7c3aed', longo: true },
  aditivo: { nome: 'Limite p/ solicitar aditivo', cor: '#ea580c', longo: true },
  parcial: { nome: 'Prestação de contas parcial', cor: '#0284c7', longo: false },
  final: { nome: 'Prestação de contas final', cor: '#dc2626', longo: true },
  repasse: { nome: 'Repasse', cor: '#16a34a', longo: false },
  relatorio: { nome: 'Relatório de monitoramento', cor: '#ca8a04', longo: false },
};

const URG_ORDEM = { atrasado: 4, critico: 3, atencao: 2, ok: 1, feito: 0 };

const Prazos = (() => {
  /* Data de término considerando aditivos de prazo (o mais recente prevalece). */
  function terminoVigente(t) {
    const comPrazo = (t.aditamentos || [])
      .filter(a => a.novaDataTermino)
      .sort((a, b) => (a.data || '').localeCompare(b.data || '') || (a.novaDataTermino).localeCompare(b.novaDataTermino));
    return comPrazo.length ? comPrazo[comPrazo.length - 1].novaDataTermino : t.dataTermino;
  }

  function valorVigente(t) {
    return (Number(t.valorGlobal) || 0) +
      (t.aditamentos || []).reduce((s, a) => s + (Number(a.valorAcrescimo) || 0), 0);
  }

  function financeiro(t) {
    const global = valorVigente(t);
    const repassado = (t.repasses || []).filter(r => r.dataEfetiva).reduce((s, r) => s + (Number(r.valor) || 0), 0);
    const previsto = (t.repasses || []).reduce((s, r) => s + (Number(r.valor) || 0), 0);
    const executado = Object.entries(t.feitos || {})
      .filter(([k]) => k.startsWith('pc-'))
      .reduce((s, [, v]) => s + (Number(v && v.valor) || 0), 0);
    return { global, repassado, aRepassar: Math.max(global - repassado, 0), previsto, executado };
  }

  /* Competências mensais (AAAA-MM-01) entre início e término. */
  function competencias(inicio, termino) {
    const a = D.parse(inicio), b = D.parse(termino);
    if (!a || !b || b < a) return [];
    const lista = [];
    let d = new Date(a.getFullYear(), a.getMonth(), 1);
    while (d <= b && lista.length < 240) {
      lista.push(D.iso(d));
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    return lista;
  }

  function urgencia(p, cfg) {
    if (p.concluido) return 'feito';
    const dias = D.diasAte(p.data);
    if (dias < 0) return 'atrasado';
    const longo = TIPOS_PRAZO[p.tipo].longo;
    const verm = longo ? cfg.longoVermelho : cfg.curtoVermelho;
    const amar = longo ? cfg.longoAmarelo : cfg.curtoAmarelo;
    if (dias <= verm) return 'critico';
    if (dias <= amar) return 'atencao';
    return 'ok';
  }

  /* Gera todos os prazos de um termo. */
  function gerar(t, cfg) {
    const lista = [];
    const arquivado = t.status === 'concluido';
    const termino = terminoVigente(t);
    const hojeIso = D.iso(D.hoje());
    const feitos = t.feitos || {};
    const add = (p) => {
      p.termoId = t.id;
      if (arquivado) p.concluido = true;
      p.urgencia = urgencia(p, cfg);
      p.dias = D.diasAte(p.data);
      lista.push(p);
    };

    if (termino) {
      add({ id: 'vig', tipo: 'vigencia', data: termino, label: 'Fim da vigência',
        concluido: termino < hojeIso, informativo: true });

      const idAdt = 'adt-' + termino;
      const dataAdt = D.addDias(termino, -cfg.diasAntesAditivo);
      add({ id: idAdt, tipo: 'aditivo', data: dataAdt, label: 'Prazo limite para solicitar aditivo',
        // após o fim da vigência (ou já em prestação de contas) não cabe mais pedir aditivo
        concluido: !!feitos[idAdt] || termino < hojeIso || ['prestacao', 'analise'].includes(t.status),
        marcavel: true });

      const dataFinal = D.addDias(termino, cfg.diasPrestacaoFinal);
      add({ id: 'pcf', tipo: 'final', data: dataFinal, label: 'Prestação de contas final',
        concluido: !!feitos.pcf, marcavel: true });

      if (t.dataInicio) {
        competencias(t.dataInicio, termino).forEach(c => {
          const id = 'pc-' + c.slice(0, 7);
          const venc = D.addMeses(c, 1, cfg.diaPrestacaoParcial);
          add({ id, tipo: 'parcial', data: venc, competencia: c,
            label: `Prestação de contas parcial – ${D.mesAno(c)}`,
            concluido: !!feitos[id], marcavel: true });
        });
      }
    }

    (t.repasses || []).forEach(r => {
      if (!r.dataPrevista) return;
      add({ id: 'rep-' + r.id, tipo: 'repasse', data: r.dataPrevista,
        label: `Repasse – parcela ${r.parcela || ''} (${D.moeda(r.valor)})`, concluido: !!r.dataEfetiva });
    });

    (t.relatorios || []).forEach(r => {
      if (!r.dataPrevista) return;
      add({ id: 'rel-' + r.id, tipo: 'relatorio', data: r.dataPrevista,
        label: r.descricao || 'Relatório de monitoramento e avaliação', concluido: !!r.dataEntrega });
    });

    return lista.sort((a, b) => a.data.localeCompare(b.data));
  }

  function pendentes(t, cfg) {
    return gerar(t, cfg).filter(p => !p.concluido);
  }

  function pior(lista) {
    return lista.reduce((m, p) => (URG_ORDEM[p.urgencia] > URG_ORDEM[m] ? p.urgencia : m), 'feito');
  }

  /* Próximo prazo relevante: o atrasado mais antigo ou o próximo a vencer. */
  function proximo(t, cfg) {
    const pend = pendentes(t, cfg);
    return pend.find(p => p.urgencia === 'atrasado') || pend[0] || null;
  }

  return { terminoVigente, valorVigente, financeiro, gerar, pendentes, pior, proximo, urgencia };
})();
