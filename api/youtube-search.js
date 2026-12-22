const { StreamManager } = require('../src/streamManager');

const manager = new StreamManager();

module.exports = async (req, res) => {
  const q = String(req.query?.q || '').trim();
  const thq = String(req.query?.thq || '').trim();
  const liveOnly = req.query?.live === '1';

  if (!q && !thq) {
    return res.status(400).json({ error: 'Missing query parameter q' });
  }

  const results = await manager.searchYouTube(q, liveOnly, thq);
  res.setHeader('Cache-Control', 'public, s-maxage=60');
  return res.status(200).json({ results });
};
