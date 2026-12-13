/*
 * "Sign in with Google" for a desktop app: OAuth 2.0 authorization code flow
 * with PKCE and a loopback redirect (the method Google recommends for
 * installed apps). The browser opens Google's page, Google redirects back to
 * http://127.0.0.1:<random port>, and we swap the code for an ID token.
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { shell, app } = require('electron');

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function loadConfig() {
  const cfg = {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  };
  const candidates = [
    path.join(app.getPath('userData'), 'config.json'),
    path.join(app.getAppPath(), 'config.json'),
    path.join(process.resourcesPath || '', 'config.json'),
  ];
  for (const file of candidates) {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!cfg.clientId && j.googleClientId) cfg.clientId = j.googleClientId;
      if (!cfg.clientSecret && j.googleClientSecret) cfg.clientSecret = j.googleClientSecret;
    } catch (_) { /* not there */ }
  }
  return cfg;
}

function isConfigured() {
  return !!loadConfig().clientId;
}

const DONE_PAGE = (ok) => `<!doctype html><html dir="rtl"><meta charset="utf-8"><title>CloudPet</title>
<body style="font-family:Segoe UI,Arial;background:#0f1430;color:#fff;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><div style="font-size:64px">${ok ? '☁️' : '😕'}</div>
<h2>${ok ? 'התחברת בהצלחה!' : 'ההתחברות נכשלה'}</h2><p>אפשר לסגור את החלון ולחזור לאפליקציה.</p></div></body></html>`;

function signIn() {
  const { clientId, clientSecret } = loadConfig();
  if (!clientId) return Promise.reject(new Error('NOT_CONFIGURED'));

  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));

  return new Promise((resolve, reject) => {
    let finished = false;
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/') { res.writeHead(404); res.end(); return; }
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      const ok = !!code && url.searchParams.get('state') === state;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(DONE_PAGE(ok));
      if (finished) return;
      finished = true;
      server.close();
      clearTimeout(timer);
      if (!ok) { reject(new Error(err || 'STATE_MISMATCH')); return; }
      try {
        const port = server.address() ? server.address().port : redirectPort;
        const body = new URLSearchParams({
          code, client_id: clientId, code_verifier: verifier,
          grant_type: 'authorization_code', redirect_uri: `http://127.0.0.1:${port}`,
        });
        if (clientSecret) body.set('client_secret', clientSecret);
        const r = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
        });
        const tok = await r.json();
        if (!r.ok || !tok.id_token) throw new Error(tok.error_description || tok.error || 'TOKEN_FAILED');
        const payload = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64').toString('utf8'));
        resolve({ sub: payload.sub, email: payload.email, name: payload.name || payload.email, picture: payload.picture || '' });
      } catch (e) { reject(e); }
    });

    let redirectPort = 0;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true; server.close(); reject(new Error('TIMEOUT'));
    }, 5 * 60 * 1000);

    server.listen(0, '127.0.0.1', () => {
      redirectPort = server.address().port;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `http://127.0.0.1:${redirectPort}`,
        response_type: 'code',
        scope: 'openid email profile',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        prompt: 'select_account',
      });
      shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
    });
  });
}

module.exports = { signIn, isConfigured };
