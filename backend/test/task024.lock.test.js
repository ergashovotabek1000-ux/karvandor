/**
 * TASK-024: PGlite qulfi — SEC-R23-02 (eskirgan qulfni atomar egallash, bitta host cheklovi) va
 * SEC-R23-05 / QA-023-01 (`npm run reset` qulfni hurmat qiladi; boot'dan oldingi qulf eskirgan).
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { acquirePgliteLock, inspectLock, lockPath } = require('../src/db/pgliteLock');

const START = path.join(__dirname, '../scripts/start.js');
const RESET = path.join(__dirname, '../scripts/reset-data.js');
const LOCK_MODULE = path.join(__dirname, '../src/db/pgliteLock.js');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-lock24-'));
const writeLock = (dir, owner) => fs.writeFileSync(lockPath(dir), JSON.stringify(owner));
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const exited = (child) => new Promise((r) => (child.exitCode !== null || child.signalCode ? r() : child.once('exit', r)));
const deadPid = async () => {
  const c = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  await exited(c);
  return c.pid;
};
const hermetic = (dir) => ({
  PATH: process.env.PATH, HOME: dir,
  KARVANDOR_MODE: '', ALLOW_INSECURE_DEV_AUTH: '', SD_DEMO_TOOLS: '', DATABASE_URL: '', JWT_SECRET: '',
  KARVANDOR_DATA_DIR: dir, KARVANDOR_BOTS: 'off', KARVANDOR_NO_QR: '1', HOST: '127.0.0.1',
});
const reset = (dir, ...extra) => spawnSync(process.execPath, [RESET, '--yes', ...extra], { env: hermetic(dir), encoding: 'utf8', timeout: 60000 });
// TASK-026: reset o'qib bo'lmaydigan (bu yerdagi soxta) bazani production deb rad etadi — qulf sinovlarida aniq bayroq
const PROD_FLAG = '--i-understand-production';
const fakePglite = (dir) => {
  fs.mkdirSync(path.join(dir, 'pglite'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'pglite', 'PG_VERSION'), '17');
};

test('SEC-R23-05: npm run reset server ishlab turganda rad etadi (hech narsa o\'chirmaydi), to\'xtagach ishlaydi', async () => {
  const dir = tmpDir();
  const port = await freePort();
  const srv = spawn(process.execPath, [START], {
    env: { ...hermetic(dir), JWT_SECRET: crypto.randomBytes(32).toString('hex'), DRIVER_BOT_TOKEN: '7000000002:AAH' + 'm'.repeat(32), PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  srv.stdout.on('data', (d) => { out += d; });
  srv.stderr.on('data', (d) => { out += d; });
  try {
    let up = false;
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline && !up && srv.exitCode === null) {
      try { up = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* hali tinglamayapti */ }
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    assert.ok(up, `server ishga tushmadi:\n${out}`);

    const refused = reset(dir);
    assert.strictEqual(refused.status, 1, refused.stdout + refused.stderr);
    assert.match(refused.stderr, /Baza papkasi band/);
    assert.match(refused.stderr, /Baza o'chirilmadi/);
    assert.doesNotMatch(refused.stdout, /tozalandi/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')), 'server ishlab turganda baza o\'chirilmasligi kerak');
    assert.strictEqual(JSON.parse(fs.readFileSync(lockPath(dir), 'utf8')).pid, srv.pid, 'server qulfi joyida qolsin');
    assert.ok((await fetch(`http://127.0.0.1:${port}/health`)).ok, 'server ishlashda davom etsin');

    srv.kill('SIGTERM');
    await exited(srv);
    // TASK-026: bu production server bazasi (production belgisi) — bayroqsiz reset rad etadi, bayroq bilan ishlaydi
    const prod = reset(dir);
    assert.strictEqual(prod.status, 1, prod.stdout + prod.stderr);
    assert.match(prod.stderr, /PRODUCTION baza/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')));
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'rad etilganda qulf qolmasin');
    const ok = reset(dir, PROD_FLAG);
    assert.strictEqual(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /Baza tozalandi/);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false, 'reset tugaganda qulf qolmasin');
  } finally {
    if (srv.exitCode === null && !srv.signalCode) { srv.kill('SIGKILL'); await exited(srv); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R23-05: reset — qulf yo\'q, o\'lik pid va boot\'dan oldingi qulf bilan ishlaydi; boshqa host qulfida rad etadi', async () => {
  const dir = tmpDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    fakePglite(dir);
    let r = reset(dir, PROD_FLAG);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);

    fakePglite(dir);
    writeLock(dir, { pid: await deadPid(), host: os.hostname(), role: 'server', startedAt: 'x' });
    r = reset(dir, PROD_FLAG);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);
    assert.strictEqual(fs.existsSync(lockPath(dir)), false);

    // Tirik pid, lekin qulf oldingi boot'dan (pid qayta ishlatilgan holat) — eskirgan
    fakePglite(dir);
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootId: 'oldingi-boot', bootTime: 0 });
    r = reset(dir, PROD_FLAG);
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.strictEqual(fs.existsSync(path.join(dir, 'pglite')), false);

    // Boshqa host: reset xavfsiz tomonga — rad etadi, bitta host cheklovini aytadi
    fakePglite(dir);
    writeLock(dir, { pid: 1, host: 'boshqa-konteyner', role: 'server', startedAt: 'x' });
    r = reset(dir);
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /PGlite faqat bitta host va bitta jarayon uchun/);
    assert.match(r.stderr, /DATABASE_URL/);
    assert.ok(fs.existsSync(path.join(dir, 'pglite', 'PG_VERSION')));
  } finally {
    sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R23-05: boot\'dan oldingi qulf eskirgan (boot_id yoki boot vaqti); shu boot\'dagi tirik pid — rad, xato nima qilishni aytadi', async () => {
  const dir = tmpDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    const bootTime = Date.now() - os.uptime() * 1000;
    // Shu boot (boot vaqti mos) va tirik pid — band
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootTime });
    assert.strictEqual(inspectLock(dir).held, true);
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' }), (e) =>
      e.code === 'PGLITE_LOCKED' && e.message.includes(`ps -p ${sleeper.pid}`) && e.message.includes(lockPath(dir)));

    // boot_id yo'q (masalan macOS): TASK-026 / SEC-R24-03 dan beri devor soatidagi boot vaqti EMAS, monoton uptime
    // hal qiladi — qulfdagi uptimeAtStart hozirgidan katta bo'lsa (tizim qayta yuklangan) eskirgan
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootTime: bootTime - 3600 * 1000,
      uptimeAtStart: os.uptime() + 3600 });
    const st = inspectLock(dir);
    assert.strictEqual(st.held, false);
    assert.strictEqual(st.reason, 'boot');
    // boot_id farqli (Linux) — eskirgan
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootId: 'oldingi-boot', bootTime: bootTime - 3600 * 1000 });
    assert.strictEqual(inspectLock(dir).reason, 'boot');
    const got = acquirePgliteLock({ dataDir: dir, role: 'test' });
    const mine = JSON.parse(fs.readFileSync(got.file, 'utf8'));
    assert.strictEqual(mine.pid, process.pid);
    assert.ok(Number.isFinite(mine.bootTime), 'qulfga boot vaqti yozilsin');
    assert.ok(Number.isFinite(mine.uptimeAtStart), 'qulfga uptimeAtStart yozilsin (SEC-R24-03)');
    if (fs.existsSync('/proc/sys/kernel/random/boot_id')) assert.ok(mine.bootId, 'qulfga boot_id yozilsin');
    got.release();
    assert.deepStrictEqual(fs.readdirSync(dir), [], 'vaqtinchalik/marker fayllar qolmasin');
  } finally {
    sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Bola jarayon: belgilangan vaqtda (hammasi bir vaqtda) qulfni olishga urinadi, natijani chiqaradi va biroz ushlab turadi
const CHILD = `
const { acquirePgliteLock } = require(${JSON.stringify(LOCK_MODULE)});
const [dir, at, trust] = process.argv.slice(1);
while (Date.now() < Number(at)) { /* to'siq */ }
try {
  acquirePgliteLock({ dataDir: dir, role: 'server', trustForeignHost: trust === '1', warn: () => {} });
  process.stdout.write('OWNER');
  setTimeout(() => {}, 1500);
} catch (e) {
  process.stdout.write(e.code === 'PGLITE_LOCKED' ? 'LOCKED' : 'ERR ' + e.message);
}`;

async function race(dir, n, trust) {
  const at = Date.now() + 700;
  const kids = Array.from({ length: n }, () => {
    const c = spawn(process.execPath, ['-e', CHILD, dir, String(at), trust ? '1' : '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
    c.out = '';
    c.stdout.on('data', (d) => { c.out += d; });
    c.stderr.on('data', (d) => { c.out += d; });
    return c;
  });
  // Natija yozilguncha kutamiz (egasi hali ushlab turibdi — boshqalar uni ko'rib rad etishi kerak)
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && kids.some((k) => !/OWNER|LOCKED|ERR/.test(k.out) && k.exitCode === null)) {
    await new Promise((r) => setTimeout(r, 25));
  }
  const results = kids.map((k) => k.out.trim());
  const owner = kids.find((k) => k.out.includes('OWNER'));
  const lock = JSON.parse(fs.readFileSync(lockPath(dir), 'utf8'));
  await Promise.all(kids.map(exited));
  return { results, owner, lock };
}

test('SEC-R23-02: eskirgan qulfga N ta parallel da\'vogar — har raundda aynan bitta ega (o\'lik pid va boshqa host)', async () => {
  const N = 8;
  const ROUNDS = 6;
  for (let round = 0; round < ROUNDS; round++) {
    const dir = tmpDir();
    try {
      const foreign = round % 2 === 1;
      writeLock(dir, foreign
        ? { pid: 1, host: 'qayta-yaratilgan-konteyner', role: 'server', startedAt: 'x' }
        : { pid: await deadPid(), host: os.hostname(), role: 'server', startedAt: 'x' });
      const { results, owner, lock } = await race(dir, N, foreign);
      const owners = results.filter((r) => r === 'OWNER').length;
      assert.strictEqual(owners, 1, `raund ${round} (${foreign ? 'boshqa host' : 'o\'lik pid'}): ${JSON.stringify(results)}`);
      assert.strictEqual(results.filter((r) => r === 'LOCKED').length, N - 1, JSON.stringify(results));
      assert.strictEqual(lock.pid, owner.pid, 'qulf fayli egasiga tegishli');
      assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f !== 'pglite.lock' && !/^pglite\.lock\.takeover-/.test(f)), [],
        'vaqtinchalik fayllar qolmasin');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('SEC-R23-02: server boshqa host qulfini olganda bitta host cheklovini aytadi; to\'xtab qolgan egallash — aniq xato', async () => {
  const dir = tmpDir();
  try {
    writeLock(dir, { pid: 1, host: 'boshqa-konteyner', role: 'server', startedAt: 'x' });
    const warnings = [];
    const srv = acquirePgliteLock({ dataDir: dir, role: 'server', trustForeignHost: true, warn: (m) => warnings.push(m) });
    assert.strictEqual(warnings.length, 1);
    assert.match(warnings[0], /boshqa-konteyner/);
    assert.match(warnings[0], /PGlite faqat bitta host va bitta jarayon uchun/);
    assert.match(warnings[0], /DATABASE_URL/);
    srv.release();

    // Egallash o'rtasida o'lgan jarayon markeri: avtomatik o'chirilmaydi (xavfsiz tomon), xato nima qilishni aytadi
    const stale = JSON.stringify({ pid: await deadPid(), host: os.hostname(), role: 'server', startedAt: 'x' });
    fs.writeFileSync(lockPath(dir), stale);
    const marker = `${lockPath(dir)}.takeover-${crypto.createHash('sha256').update(stale).digest('hex').slice(0, 16)}`;
    fs.writeFileSync(marker, JSON.stringify({ pid: await deadPid(), host: os.hostname(), at: 'x' }));
    assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' }), (e) =>
      e.code === 'PGLITE_LOCKED' && e.message.includes(marker) && /to'xtab qolgan/.test(e.message));
    fs.rmSync(marker);
    const ok = acquirePgliteLock({ dataDir: dir, role: 'create-superadmin' });
    ok.release();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
