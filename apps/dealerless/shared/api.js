// Tiny API client: identity comes from ?as=<userId> (demo); phase 2 uses JWT.
const AS = new URLSearchParams(location.search).get('as');

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api/dl' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(AS ? { 'x-demo-user': AS } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, error: data.error, message: data.message || 'Xatolik' };
  return data;
}

const asLink = (page, extra = '') => `${page}?as=${encodeURIComponent(AS || '')}${extra}`;
