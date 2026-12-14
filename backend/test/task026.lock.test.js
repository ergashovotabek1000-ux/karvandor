/**
 * TASK-026, SEC-R24-03: boot_id bo'lmagan tizimda "oldingi boot" qarori devor soatiga emas, monoton uptime'ga
 * bog'liq. Qulfda boot_id yo'q (macOS/Windows holati) — Linux'da ham shu yo'l ishlaydi, chunki qaror faqat ikkala
 * tomonda boot_id bo'lganda boot_id bo'yicha qilinadi.
 */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { acquirePgliteLock, inspectLock, lockPath } = require('../src/db/pgliteLock');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'karvandor-lock26-'));
const writeLock = (dir, owner) => fs.writeFileSync(lockPath(dir), JSON.stringify(owner));
const exited = (c) => new Promise((r) => (c.exitCode !== null || c.signalCode ? r() : c.once('exit', r)));

/** Date.now ni vaqtincha siljitadi (devor soati sakrashi simulyatsiyasi). */
function withClockShift(ms, fn) {
  const real = Date.now;
  Date.now = () => real() + ms;
  try { return fn(); } finally { Date.now = real; }
}

test('SEC-R24-03: boot_id yo\'q, devor soati ±10 daqiqa siljigan, uptime monoton — tirik qulf OLINMAYDI', async () => {
  const dir = tmpDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    for (const shift of [10 * 60 * 1000, -10 * 60 * 1000]) {
      // Server shu boot'da, hozirdan biroz oldin ishga tushgan: uptimeAtStart < hozirgi uptime
      const lock = withClockShift(-shift, () => ({
        pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: new Date().toISOString(),
        bootTime: Math.round(Date.now() - os.uptime() * 1000), uptimeAtStart: Math.max(0, os.uptime() - 5),
      }));
      writeLock(dir, lock);
      withClockShift(shift, () => {
        const st = inspectLock(dir);
        assert.strictEqual(st.held, true, `soat ${shift / 60000} daq: ${JSON.stringify(st)}`);
        assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'reset' }), (e) => e.code === 'PGLITE_LOCKED');
        assert.throws(() => acquirePgliteLock({ dataDir: dir, role: 'server', trustForeignHost: true }), /Baza papkasi band/);
      });
      assert.strictEqual(JSON.parse(fs.readFileSync(lockPath(dir), 'utf8')).pid, sleeper.pid, 'qulf joyida qolsin');
    }

    // TASK-024 ko'rib chiqishidagi qayta ishlab chiqarish (B: bootTime 6 daqiqa oldin, tirik pid) — endi rad
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x',
      bootTime: Math.round(Date.now() - os.uptime() * 1000) - 6 * 60 * 1000, uptimeAtStart: Math.max(0, os.uptime() - 1) });
    assert.strictEqual(inspectLock(dir).held, true);

    // Eski formatdagi qulf (uptimeAtStart yo'q, faqat bootTime): xavfsiz tomon — pid tirik bo'lsa rad (soat sakrasa ham)
    for (const bootTime of [0, Date.now() - 3600 * 1000, Date.now() + 3600 * 1000]) {
      writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootTime });
      assert.strictEqual(inspectLock(dir).held, true, `eski qulf, bootTime=${bootTime}`);
    }
    // ...va pid o'lik bo'lsa — eskirgan (oldingi xatti-harakat saqlangan)
    sleeper.kill('SIGKILL');
    await exited(sleeper);
    writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x', bootTime: 0 });
    assert.strictEqual(inspectLock(dir).reason, 'dead');
  } finally {
    if (sleeper.exitCode === null && !sleeper.signalCode) sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEC-R24-03: boot_id yo\'q, uptime qayta boshlangan (reboot simulyatsiyasi) — eskirgan, olinadi (pid tirik bo\'lsa ham)', async () => {
  const dir = tmpDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  try {
    // Qulf oldingi boot'da uzoq ishlagan jarayondan: uptimeAtStart hozirgi uptime'dan katta. Pid hozir boshqa
    // tirik dasturga tegishli (qayta ishlatilgan) — baribir eskirgan. Devor soati siljishi qarorga ta'sir qilmaydi.
    for (const shift of [0, 10 * 60 * 1000, -10 * 60 * 1000]) {
      writeLock(dir, { pid: sleeper.pid, host: os.hostname(), role: 'server', startedAt: 'x',
        bootTime: Date.now(), uptimeAtStart: os.uptime() + 3600 });
      withClockShift(shift, () => {
        const st = inspectLock(dir);
        assert.strictEqual(st.held, false, JSON.stringify(st));
        assert.strictEqual(st.reason, 'boot');
        const got = acquirePgliteLock({ dataDir: dir, role: 'reset' });
        const mine = JSON.parse(fs.readFileSync(got.file, 'utf8'));
        assert.strictEqual(mine.pid, process.pid);
        assert.ok(Number.isFinite(mine.uptimeAtStart));
        got.release();
      });
      assert.deepStrictEqual(fs.readdirSync(dir), [], 'qulf/marker fayllar qolmasin');
    }
    assert.strictEqual(sleeper.exitCode, null, 'begona tirik jarayonga tegilmasin');
  } finally {
    sleeper.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
