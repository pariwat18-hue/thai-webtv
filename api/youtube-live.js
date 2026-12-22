const { StreamManager } = require('../src/streamManager');

const manager = new StreamManager();

module.exports = async (req, res) => {
  const handle = String(req.query?.handle || '').trim();
  if (!handle) {
    return res.status(400).json({ error: 'Missing handle' });
  }
  const result = await manager.resolveYouTubeLive(handle);
  res.setHeader('Cache-Control', 'public, s-maxage=120');
  return res.status(200).json(result);
};
