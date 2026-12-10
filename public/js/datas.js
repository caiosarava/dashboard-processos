/* Utilitários de data e formatação.
   Datas são guardadas como texto "AAAA-MM-DD" e tratadas no fuso local,
   para evitar o deslocamento de um dia que ocorre com new Date("AAAA-MM-DD"). */
const D = (() => {
  function parse(s) {
    if (!s) return null;
    const [y, m, d] = String(s).split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }
  function iso(d) {
    if (!d) return '';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function hoje() {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function addDias(s, n) {
    const d = parse(s);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  /* Soma meses mantendo o dia, limitado ao último dia do mês de destino. */
  function addMeses(s, n, dia) {
    const d = parse(s);
    if (!d) return '';
    const alvoDia = dia || d.getDate();
    const base = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(alvoDia, ultimo));
    return iso(base);
  }
  /* Dias de "de" até "ate" (positivo se "ate" é depois). */
  function diff(de, ate) {
    const a = typeof de === 'string' ? parse(de) : de;
    const b = typeof ate === 'string' ? parse(ate) : ate;
    if (!a || !b) return null;
    const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  }
  function diasAte(s) { return diff(hoje(), s); }
  function br(s) {
    const d = parse(s);
    if (!d) return '—';
    return d.toLocaleDateString('pt-BR');
  }
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
    'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function mesAno(s) {
    const d = parse(s);
    return d ? `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : '';
  }
  function relativo(dias) {
    if (dias === null || dias === undefined) return '';
    if (dias === 0) return 'hoje';
    if (dias === 1) return 'amanhã';
    if (dias === -1) return 'ontem';
    if (dias > 0) return `em ${dias} dias`;
    return `há ${-dias} dias`;
  }
  const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function moeda(v) { return fmtMoeda.format(Number(v) || 0); }

  return { parse, iso, hoje, addDias, addMeses, diff, diasAte, br, mesAno, relativo, moeda, MESES };
})();
