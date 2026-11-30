// Recebe o formulário do site e envia por e-mail pela conta da Link Telecom (Titan/HostGator).
// Configurar na Vercel (Settings → Environment Variables):
//   SMTP_USER = contato@linktelecom.tec.br
//   SMTP_PASS = senha dessa caixa de e-mail
// Opcionais: SMTP_HOST (padrão smtp.titan.email), MAIL_TO (padrão = SMTP_USER)
const nodemailer = require('nodemailer');

const CAMPOS = [
  ['n', 'Nome'], ['t', 'Telefone'], ['p', 'Provedor'], ['c', 'Cidade'],
  ['os', 'O.S. por mês'], ['g', 'Maior gargalo'], ['m', 'Mensagem'],
];

function esc(s) {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ ok: false }); return; }

  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) { res.status(503).json({ ok: false, error: 'not_configured' }); return; }

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};

  // Campo invisível: só robôs preenchem.
  if (b.website) { res.status(200).json({ ok: true }); return; }

  const v = (k, max) => String(b[k] == null ? '' : b[k]).slice(0, max || 200).trim();
  const nome = v('n', 80).replace(/[\r\n]+/g, ' ');
  const tel = v('t', 20);
  if (!nome || tel.replace(/\D/g, '').length < 8) { res.status(400).json({ ok: false, error: 'invalid' }); return; }

  const linhas = CAMPOS.map(([k, rot]) => [rot, v(k, k === 'm' ? 800 : 120)]);
  const text = linhas.map(([r, x]) => `${r}: ${x || '-'}`).join('\n');
  const html = '<table cellpadding="8" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">'
    + linhas.map(([r, x]) => `<tr><td style="border:1px solid #ddd;background:#f6f4f2"><b>${esc(r)}</b></td><td style="border:1px solid #ddd">${esc(x || '-').replace(/\n/g, '<br>')}</td></tr>`).join('')
    + '</table>';

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.titan.email',
      port: 465,
      secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from: `"Site Link Telecom" <${SMTP_USER}>`,
      to: process.env.MAIL_TO || SMTP_USER,
      subject: `Novo contato pelo site — ${nome}`,
      text,
      html,
    });
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Falha ao enviar e-mail do formulário:', e && e.message);
    res.status(502).json({ ok: false, error: 'send_failed', code: (e && (e.code || e.responseCode)) || null, detail: e && e.response ? String(e.response).replace(/[A-Za-z0-9+\/=]{16,}/g, '…').slice(0, 160) : null });
  }
};
