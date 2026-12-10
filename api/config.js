/**
 * GET /api/config
 * Informa ao painel a URL do Apps Script definida na variável de ambiente
 * APPS_SCRIPT_URL da Vercel. Assim cada navegador só precisa digitar a senha.
 * A URL não é secreta: o acesso aos dados é protegido pela senha do script.
 */
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ appsScriptUrl: process.env.APPS_SCRIPT_URL || '' });
};
