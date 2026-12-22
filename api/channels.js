const { StreamManager } = require('../src/streamManager');

const manager = new StreamManager();

module.exports = async (_req, res) => {
  try {
    await manager.sync();
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    res.status(200).json({
      channels: manager.getChannels(),
      lastSyncAt: manager.lastSyncAt,
      syncError: manager.syncError
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
