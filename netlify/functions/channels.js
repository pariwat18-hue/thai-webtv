const { StreamManager } = require('../../src/streamManager');

const manager = new StreamManager();

exports.handler = async () => {
  try {
    await manager.sync();
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300'
      },
      body: JSON.stringify({
        channels: manager.getChannels(),
        lastSyncAt: manager.lastSyncAt,
        syncError: manager.syncError
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: err.message })
    };
  }
};
