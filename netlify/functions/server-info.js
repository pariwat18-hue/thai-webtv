exports.handler = async (event) => {
  const host = event.headers?.host || '';
  const proto = event.headers?.['x-forwarded-proto'] || 'https';
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      port: 443,
      lanIp: null,
      remoteBaseUrl: host ? `${proto}://${host}` : null
    })
  };
};
