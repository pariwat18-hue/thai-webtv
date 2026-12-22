const { StreamManager } = require('../../src/streamManager');

const manager = new StreamManager();

exports.handler = async (event) => {
  const q = String(event.queryStringParameters?.q || '').trim();
  const thq = String(event.queryStringParameters?.thq || '').trim();
  const liveOnly = event.queryStringParameters?.live === '1';

  if (!q && !thq) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Missing query parameter q' })
    };
  }

  const results = await manager.searchYouTube(q, liveOnly, thq);
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60'
    },
    body: JSON.stringify({ results })
  };
};
