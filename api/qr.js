const QRCode = require('qrcode');

module.exports = async (req, res) => {
  const text = String(req.query?.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Missing text parameter' });
  }
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      width: 280,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    return res.status(200).json({ dataUrl });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
