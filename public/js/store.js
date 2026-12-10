/* Armazenamento local (localStorage) dos termos e das configurações. */
const STATUS = [
  { id: 'celebracao', nome: 'Celebração / Assinatura' },
  { id: 'execucao', nome: 'Em execução' },
  { id: 'aditamento', nome: 'Aditamento em análise' },
  { id: 'prestacao', nome: 'Prestação de contas' },
  { id: 'analise', nome: 'Análise da prestação' },
  { id: 'concluido', nome: 'Concluído / Arquivado' },
];

const TIPOS_INSTRUMENTO = ['Termo de Fomento', 'Termo de Colaboração', 'Acordo de Cooperação', 'Convênio'];
const FONTES_RECURSO = ['Recurso próprio municipal', 'Fundo Municipal', 'Emenda parlamentar estadual',
  'Emenda parlamentar federal', 'Transferência estadual', 'Transferência federal'];
const TIPOS_ADITAMENTO = ['Prazo', 'Valor', 'Prazo e valor', 'Objeto / metas', 'Outro'];
const SITUACOES_PLANO = ['Solicitada', 'Em análise', 'Aprovada', 'Indeferida'];

const CONFIG_PADRAO = {
  // Prazos longos: fim da vigência, solicitação de aditivo, prestação de contas final
  longoAmarelo: 60,
  longoVermelho: 30,
  // Prazos curtos: prestação parcial mensal, repasses, relatórios
  curtoAmarelo: 10,
  curtoVermelho: 3,
  diasAntesAditivo: 30,     // Lei 13.019/2014, art. 55: pedido com no mínimo 30 dias de antecedência
  diasPrestacaoFinal: 90,   // Lei 13.019/2014, art. 69: até 90 dias após o término da vigência
  diaPrestacaoParcial: 10,  // dia do mês seguinte em que vence a prestação parcial
  ultimoBackup: null,       // só deste navegador (não vai para a planilha)
};
/* Configurações compartilhadas pela planilha. */
const CHAVES_REGRAS = ['longoAmarelo', 'longoVermelho', 'curtoAmarelo', 'curtoVermelho',
  'diasAntesAditivo', 'diasPrestacaoFinal', 'diaPrestacaoParcial'];

const Store = (() => {
  const CHAVE = 'dashboard-processos:v1';
  let state = { termos: [], config: { ...CONFIG_PADRAO } };
  const ouvintes = [];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function normalizarTermo(t) {
    return {
      id: t.id || uid(),
      numeroProcesso: '', titulo: '', numeroTermo: '', entidade: '',
      tipoInstrumento: 'Termo de Fomento', fonteRecurso: '',
      dataInicio: '', dataTermino: '', status: 'celebracao',
      valorGlobal: 0, observacoes: '',
      aditamentos: [], alteracoesPlano: [], repasses: [], relatorios: [], feitos: {},
      atualizadoEm: new Date().toISOString(),
      ...t,
    };
  }

  function carregar() {
    try {
      const bruto = localStorage.getItem(CHAVE);
      if (bruto) {
        const dados = JSON.parse(bruto);
        state = {
          termos: (dados.termos || []).map(normalizarTermo),
          config: { ...CONFIG_PADRAO, ...(dados.config || {}) },
        };
      }
    } catch (e) {
      console.error('Falha ao ler dados salvos', e);
    }
  }

  /* origem: 'usuario' (alteração feita no painel, deve ir para a planilha)
             ou 'planilha' (dados que acabaram de chegar da planilha). */
  function salvar(origem = 'usuario') {
    localStorage.setItem(CHAVE, JSON.stringify(state));
    ouvintes.forEach(fn => fn(origem));
  }

  return {
    uid,
    normalizarTermo,
    carregar,
    get termos() { return state.termos; },
    get config() { return state.config; },
    aoMudar(fn) { ouvintes.push(fn); },
    regras() {
      const r = {};
      CHAVES_REGRAS.forEach(k => { r[k] = state.config[k]; });
      return r;
    },
    /* Substitui os dados locais pelos que vieram da planilha. */
    substituir(dados) {
      const regras = {};
      CHAVES_REGRAS.forEach(k => {
        const v = dados.config && dados.config[k];
        if (typeof v === 'number' && !Number.isNaN(v)) regras[k] = v;
      });
      state = {
        termos: (dados.termos || []).map(normalizarTermo),
        config: { ...state.config, ...regras },
      };
      salvar('planilha');
    },
    termo(id) { return state.termos.find(t => t.id === id); },
    salvarTermo(t) {
      t.atualizadoEm = new Date().toISOString();
      const i = state.termos.findIndex(x => x.id === t.id);
      if (i >= 0) state.termos[i] = t; else state.termos.push(t);
      salvar();
    },
    excluirTermo(id) {
      state.termos = state.termos.filter(t => t.id !== id);
      salvar();
    },
    mudarStatus(id, status) {
      const t = this.termo(id);
      if (t && t.status !== status) { t.status = status; t.atualizadoEm = new Date().toISOString(); salvar(); }
    },
    salvarConfig(c) {
      state.config = { ...state.config, ...c };
      salvar();
    },
    /* Grava a configuração sem disparar re-render/sincronização. */
    marcarConfig(c) {
      state.config = { ...state.config, ...c };
      localStorage.setItem(CHAVE, JSON.stringify(state));
    },
    exportar() {
      return JSON.stringify({ app: 'dashboard-processos', versao: 1, exportadoEm: new Date().toISOString(),
        termos: state.termos, config: this.regras() }, null, 2);
    },
    importar(texto) {
      const dados = JSON.parse(texto);
      if (!Array.isArray(dados.termos)) throw new Error('Arquivo não contém a lista de termos.');
      const regras = {};
      CHAVES_REGRAS.forEach(k => { if (dados.config && dados.config[k] !== undefined) regras[k] = dados.config[k]; });
      state = {
        termos: dados.termos.map(normalizarTermo),
        config: { ...state.config, ...regras },
      };
      salvar();
    },
    carregarExemplo() {
      const h = D.hoje();
      const rel = (meses, dias = 0) => {
        const d = new Date(h.getFullYear(), h.getMonth() + meses, h.getDate() + dias);
        return D.iso(d);
      };
      const ex = [
        {
          numeroProcesso: '12345/2026', numeroTermo: 'TF 001/2026', titulo: 'Oficinas culturais para jovens',
          entidade: 'Associação Exemplo de Cultura', fonteRecurso: 'Recurso próprio municipal',
          dataInicio: rel(-8), dataTermino: rel(1, 10), status: 'execucao', valorGlobal: 120000,
          repasses: [
            { id: uid(), parcela: 1, dataPrevista: rel(-8), valor: 40000, dataEfetiva: rel(-8, 3) },
            { id: uid(), parcela: 2, dataPrevista: rel(-4), valor: 40000, dataEfetiva: rel(-4, 5) },
            { id: uid(), parcela: 3, dataPrevista: rel(0, 6), valor: 40000, dataEfetiva: '' },
          ],
          relatorios: [{ id: uid(), descricao: 'Relatório de monitoramento 2º trimestre', dataPrevista: rel(0, -2), dataEntrega: '' }],
        },
        {
          numeroProcesso: '23456/2025', numeroTermo: 'TF 014/2025', titulo: 'Atendimento socioassistencial a idosos',
          entidade: 'Instituto Exemplo de Assistência', fonteRecurso: 'Fundo Municipal',
          dataInicio: rel(-14), dataTermino: rel(-2), status: 'aditamento', valorGlobal: 250000,
          aditamentos: [{ id: uid(), numero: '1º', data: rel(-3), tipo: 'Prazo e valor', novaDataTermino: rel(10), valorAcrescimo: 60000, descricao: 'Prorrogação por 12 meses' }],
          alteracoesPlano: [{ id: uid(), data: rel(-5), descricao: 'Remanejamento entre rubricas de material e serviços', situacao: 'Aprovada' }],
        },
        {
          numeroProcesso: '34567/2025', numeroTermo: 'TF 008/2025', titulo: 'Escolinha de esportes no bairro',
          entidade: 'Clube Exemplo Esportivo', fonteRecurso: 'Emenda parlamentar estadual',
          dataInicio: rel(-12), dataTermino: rel(-1, -5), status: 'prestacao', valorGlobal: 80000,
        },
      ];
      ex.forEach(t => {
        const n = normalizarTermo(t);
        // marca como entregues as prestações parciais vencidas há mais de 20 dias
        Prazos.gerar(n, state.config)
          .filter(p => p.tipo === 'parcial' && p.dias < -20)
          .forEach(p => { n.feitos[p.id] = { data: D.addDias(p.data, -2), valor: Math.round(n.valorGlobal / 12) }; });
        state.termos.push(n);
      });
      salvar();
    },
  };
})();
