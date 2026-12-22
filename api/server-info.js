module.exports = (req, res) => {
  const host = req.headers?.host || '';
  const proto = req.headers?.['x-forwarded-proto'] || 'https';
  res.status(200).json({
    port: 443,
    lanIp: null,
    remoteBaseUrl: host ? `${proto}://${host}` : null
  });
};
