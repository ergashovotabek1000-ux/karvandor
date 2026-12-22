// Tiny API client.
// Demo: identity comes from ?as=<userId> (X-Demo-User header).
// Live (inside Telegram): the Mini App's signed initData is exchanged once per
// session for a JWT at /api/dl/auth/telegram; requests carry it as Bearer.
const QS = new URLSearchParams(location.search);
const AS = QS.get('as');
const BOT = QS.get('bot') || '';
const TG = window.Telegram?.WebApp;
const LIVE = !AS && Boolean(TG?.initData);
if (LIVE) { try { TG.ready(); TG.expand(); } catch {} }

let tokenPending = null;
function liveToken() {
  const saved = sessionStorage.getItem('kvToken');
  if (saved) return Promise.resolve(saved);
  tokenPending ||= (async () => {
    const inviteCode = TG.initDataUnsafe?.start_param || new URLSearchParams(TG.initData).get('start_param') || QS.get('startapp') || undefined;
    const res = await fetch('/api/dl/auth/telegram', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initData: TG.initData, botType: BOT, inviteCode }),
    });
    const data = await res.json().catch(() => ({}));
    tokenPending = null;
    if (!res.ok) throw { status: res.status, error: data.error, message: data.message || 'Kirish amalga oshmadi' };
    sessionStorage.setItem('kvToken', data.token);
    return data.token;
  })();
  return tokenPending;
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (AS) headers['x-demo-user'] = AS;
  else if (LIVE) headers.authorization = `Bearer ${await liveToken()}`;
  const res = await fetch('/api/dl' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && LIVE) sessionStorage.removeItem('kvToken'); // expired: log in again next time
  if (!res.ok) throw { status: res.status, error: data.error, message: data.message || 'Xatolik' };
  return data;
}

// Links between pages keep the identity: ?as= in the demo, ?bot= in live mode.
const asLink = (page, extra = '') => (AS ? `${page}?as=${encodeURIComponent(AS)}${extra}` : `${page}?bot=${encodeURIComponent(BOT)}${extra}`);
const HOME = AS ? '/' : asLink('index.html');
