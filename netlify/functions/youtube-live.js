const { StreamManager } = require('../../src/streamManager');

const manager = new StreamManager();

exports.handler = async (event) => {
  const handle = String(event.queryStringParameters?.handle || '').trim();
  if (!handle) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Missing handle' })
    };
  }

  const result = await manager.resolveYouTubeLive(handle);
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=120'
    },
    body: JSON.stringify(result)
  };
};
