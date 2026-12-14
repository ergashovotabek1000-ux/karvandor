/**
 * O'rnatilgan PGlite bazasi uchun jarayon qulfi (TASK-023 QA-022-01; TASK-024 SEC-R23-02, SEC-R23-05).
 *
 * PGlite bitta jarayon ichida ishlaydi va diskdagi papkani boshqa jarayon bilan bo'lisha olmaydi: ikkinchi jarayon
 * papkani "muvaffaqiyatli" ochadi, lekin yozganlari birinchi jarayon yopilganda yo'qoladi. PGlite'ning o'z
 * `postmaster.pid` fayli qulf emas (pid doim -42, ikkinchi ochilish rad etilmaydi), shuning uchun o'z qulfimiz:
 *
 *   <KARVANDOR_DATA_DIR>/pglite.lock  — JSON { pid, host, role, startedAt, bootId, bootTime, uptimeAtStart, nonce }
 *
 * CHEKLOV: PGlite faqat BITTA HOST va BITTA JARAYON uchun. Bir nechta konteyner/host bitta papkani (umumiy Docker
 * volume, NFS) ochishi kerak bo'lsa — Postgres (DATABASE_URL) ishlating. Qulf boshqa hostdagi jarayon tirikligini
 * tekshira olmaydi.
 *
 *  - `npm start` / `npm run demo` (role=server) va operator skriptlari (create-superadmin, reset) ochishdan oldin
 *    qulfni oladi, jarayon tugaganda (`exit`) o'chiradi.
 *  - Qulf fayli to'liq mazmuni bilan atomar paydo bo'ladi (vaqtinchalik fayl + `link`): boshqa jarayon hech qachon
 *    bo'sh/yarim yozilgan qulfni ko'rmaydi.
 *  - Fayl bor bo'lsa, shu hostda: qulf hozirgi tizim yuklanishidan (boot) OLDIN yozilgan bo'lsa — eskirgan (pid qayta
 *    ishlatilgan bo'lishi mumkin, SEC-R23-05); aks holda jarayon tirikmi — `process.kill(pid, 0)`. O'lik bo'lsa
 *    (SIGKILL, elektr o'chishi) — eskirgan.
 *    "Oldingi boot" qarori: Linux'da `boot_id`; u bo'lmasa (macOS/Windows) — MONOTON belgi (TASK-026, SEC-R24-03):
 *    qulfga `uptimeAtStart = os.uptime()` yoziladi, hozirgi `os.uptime()` undan KICHIK bo'lsa — tizim qayta yuklangan.
 *    Bitta boot ichida uptime faqat o'sadi, devor soati (qo'lda o'zgartirish, NTP, VM tiklanishi) ta'sir qilmaydi.
 *    Bu maydoni yo'q eski qulf (faqat `bootTime`) — xavfsiz tomon: oldingi boot deb hisoblanmaydi, pid tirik bo'lsa rad.
 *    `bootTime` faqat ma'lumot uchun yoziladi (qarorda ishlatilmaydi).
 *  - Boshqa host yozgan qulfni tekshirib bo'lmaydi: server uni eskirgan deb oladi (konteyner qayta yaratilganda
 *    hostname o'zgaradi) va ogohlantirish chiqaradi; operator skripti esa xavfsiz tomonga — rad etadi.
 *  - Eskirgan qulfni egallash atomar (SEC-R23-02): eskirgan qulf mazmuniga bog'langan `pglite.lock.takeover-<hash>`
 *    fayli `wx` bilan yaratiladi — bitta eskirgan qulfni faqat bitta jarayon olib tashlaydi; u qulf mazmuni hali ham
 *    o'sha eskirgan ega ekanini qayta tekshiradi, shundan keyingina o'chiradi va o'z qulfini yaratadi.
 *  - DATABASE_URL (oddiy Postgres) bilan ishlatilmaydi: u yerda bir vaqtda bir nechta ulanish normal.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LOCK_NAME = 'pglite.lock';

const SINGLE_HOST_NOTE =
  "   PGlite faqat bitta host va bitta jarayon uchun: bir nechta konteyner/host (umumiy Docker volume, NFS) bitta\n" +
  "   papkani ochishi kerak bo'lsa — Postgres (DATABASE_URL) ishlating (docs/SETUP.md).";

const lockPath = (dataDir) => path.join(dataDir, LOCK_NAME);

function currentBootId() {
  try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() || null; } catch { return null; }
}
const currentBootTime = () => Math.round(Date.now() - os.uptime() * 1000);

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function readRaw(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return null; }
}
function parse(raw) {
  try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : null; } catch { return null; }
}

/**
 * Qulf shu tizim yuklanishidan oldin yozilganmi: boot_id bo'yicha, u bo'lmasa monoton uptime bo'yicha (SEC-R24-03).
 * Devor soatiga bog'liq emas. Aniqlab bo'lmasa — false (pid tirikligi tekshiriladi: xavfsiz tomon).
 */
function fromPreviousBoot(owner) {
  const bootId = currentBootId();
  if (owner.bootId && bootId) return owner.bootId !== bootId;
  if (typeof owner.uptimeAtStart === 'number' && Number.isFinite(owner.uptimeAtStart)) return os.uptime() < owner.uptimeAtStart;
  return false;
}

/**
 * Qulf holati: { held: false } yoki { held: true, owner, verifiable }.
 * O'z jarayonimiz, shu hostdagi o'lik pid yoki boot'dan oldingi qulf — held:false (stale bilan).
 */
function inspectLock(dataDir) {
  const file = lockPath(dataDir);
  const raw = readRaw(file);
  if (raw === null) return { held: false };
  const owner = parse(raw);
  if (!owner) return { held: true, owner: null, verifiable: false, file, raw };
  if (owner.host !== os.hostname()) return { held: true, owner, verifiable: false, file, raw };
  if (fromPreviousBoot(owner)) return { held: false, stale: owner, reason: 'boot', file, raw };
  if (owner.pid === process.pid) return { held: false, stale: owner, reason: 'self', file, raw };
  if (!pidAlive(owner.pid)) return { held: false, stale: owner, reason: 'dead', file, raw };
  return { held: true, owner, verifiable: true, file, raw };
}

function describe(owner) {
  if (!owner) return "o'qib bo'lmaydigan qulf fayli";
  const who = owner.role === 'server' ? 'Karvandor serveri (npm start / npm run demo)' : (owner.role || 'boshqa jarayon');
  return `${who}, pid ${owner.pid}, host ${owner.host}, ${owner.startedAt || '?'} dan beri`;
}

function lockedError(state, file) {
  const lines = [
    `Baza papkasi band: ${describe(state.owner)}.`,
    "   O'rnatilgan PGlite bazasini bir vaqtda faqat bitta jarayon ochishi mumkin (aks holda yozilgan ma'lumot yo'qoladi).",
    "   Avval shu papkadagi serverni to'xtating (Ctrl+C), keyin qayta urinib ko'ring.",
  ];
  if (state.verifiable) {
    lines.push(
      `   Agar pid ${state.owner.pid} Karvandor emasligiga ishonchingiz komil bo'lsa (masalan, qulf qolgan, pid boshqa`,
      `   dasturga o'tgan — tekshiring: ps -p ${state.owner.pid} -o pid,args): ${file} faylini o'chiring.`);
  } else {
    lines.push(
      `   Qulf boshqa host (${state.owner ? state.owner.host : '?'}) yoki o'qib bo'lmaydigan fayl — uni tekshirib bo'lmaydi.`,
      SINGLE_HOST_NOTE,
      `   Hech qanday host/konteynerda server ishlamayotganiga ishonchingiz komil bo'lsa: ${file} faylini o'chiring.`);
  }
  lines.push("   Tashqi Postgres (DATABASE_URL) bilan bu cheklov yo'q.");
  const err = new Error(lines.join('\n'));
  err.code = 'PGLITE_LOCKED';
  err.owner = state.owner;
  return err;
}

/** Qulf faylini to'liq mazmuni bilan atomar yaratadi; bor bo'lsa false. */
function createLockFile(file, content) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, { mode: 0o600, flag: 'wx' });
  try {
    fs.linkSync(tmp, file);
    return true;
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS'].includes(e.code)) throw e;
    // Hard link'ni qo'llamaydigan fayl tizimi: oddiy wx (yozish oralig'ida bo'sh fayl ko'rinishi mumkin)
    try {
      const fd = fs.openSync(file, 'wx', 0o600);
      try { fs.writeSync(fd, content); } finally { fs.closeSync(fd); }
      return true;
    } catch (e2) {
      if (e2.code === 'EEXIST') return false;
      throw e2;
    }
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Eskirgan qulfni atomar olib tashlaydi. true — olib tashlandi (yoki allaqachon yo'q), false — boshqa jarayon
 * shu eskirgan qulfni egallayapti yoki qulf o'zgargan (qayta urinish kerak).
 */
function removeStaleLock(file, staleRaw) {
  const marker = `${file}.takeover-${crypto.createHash('sha256').update(staleRaw).digest('hex').slice(0, 16)}`;
  let fd;
  try {
    fd = fs.openSync(marker, 'wx', 0o600);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    return { removed: false, marker, busy: true };
  }
  try {
    fs.writeSync(fd, JSON.stringify({ pid: process.pid, host: os.hostname(), at: new Date().toISOString() }));
    fs.closeSync(fd);
    fd = null;
    // Marker ostida: qulf hali ham aynan o'sha eskirgan ega bo'lsagina o'chiramiz. Bu mazmun bilan qulfni
    // faqat shu marker egasi o'chira oladi, shuning uchun tekshiruv va o'chirish orasida u o'zgarmaydi.
    const deleted = readRaw(file) === staleRaw;
    if (deleted) fs.rmSync(file, { force: true });
    return { removed: true, deleted, marker };
  } finally {
    if (fd != null) fs.closeSync(fd);
  }
}

/**
 * Qulfni oladi yoki Error tashlaydi (err.code = 'PGLITE_LOCKED').
 * @param {object} o
 * @param {string} o.dataDir     KARVANDOR_DATA_DIR (pglite papkasining ota-papkasi)
 * @param {string} o.role        'server' | skript nomi
 * @param {boolean} [o.trustForeignHost] boshqa host yozgan qulfni eskirgan deb olish (server uchun true)
 * @param {(msg: string) => void} [o.warn] ogohlantirishlar uchun (standart console.warn)
 * @returns {{ file: string, release: () => void }}
 */
function acquirePgliteLock({ dataDir, role, trustForeignHost = false, warn = (m) => console.warn(m) }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = lockPath(dataDir);
  const me = {
    pid: process.pid, host: os.hostname(), role, startedAt: new Date().toISOString(),
    bootId: currentBootId(), bootTime: currentBootTime(), uptimeAtStart: os.uptime(), nonce: crypto.randomBytes(8).toString('hex'),
  };
  const content = JSON.stringify(me);
  const markers = [];
  const cleanupMarkers = () => { for (const m of markers.splice(0)) fs.rmSync(m, { force: true }); };
  for (let attempt = 0; attempt < 20; attempt++) {
    if (createLockFile(file, content)) {
      cleanupMarkers();
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        const cur = parse(readRaw(file));
        if (cur && cur.pid === me.pid && cur.host === me.host && cur.nonce === me.nonce) fs.rmSync(file, { force: true });
        process.removeListener('exit', release);
      };
      process.on('exit', release);
      return { file, release };
    }
    const state = inspectLock(dataDir);
    if (!state.raw && !state.held) continue; // fayl hozirgina yo'qoldi — qayta urinamiz
    const foreignTakeover = state.held && trustForeignHost && !state.verifiable;
    if (state.held && !foreignTakeover) { cleanupMarkers(); throw lockedError(state, file); }

    const r = removeStaleLock(file, state.raw);
    if (r.removed) {
      markers.push(r.marker);
      if (foreignTakeover && r.deleted) {
        warn(`⚠️  ${state.owner ? `Boshqa host (${state.owner.host}) qulfi` : "O'qib bo'lmaydigan qulf fayli"} eskirgan deb olindi: ${file}\n${SINGLE_HOST_NOTE}`);
      }
      continue;
    }
    // Boshqa jarayon shu eskirgan qulfni egallayapti: biroz kutib qayta qaraymiz
    const owner = parse(readRaw(r.marker));
    if (attempt >= 10 || (owner && owner.host === os.hostname() && !pidAlive(owner.pid))) {
      cleanupMarkers();
      const err = new Error(
        `Baza qulfini olib bo'lmadi: ${file} eskirgan, lekin uni egallash to'xtab qolgan (${r.marker}).\n` +
        "   Odatda boshqa jarayon hozir ishga tushmoqda — bir necha soniyadan keyin qayta urinib ko'ring.\n" +
        `   Hech qanday server ishlamayotganiga ishonchingiz komil bo'lsa: ${file} va ${r.marker} fayllarini o'chiring.\n` +
        SINGLE_HOST_NOTE);
      err.code = 'PGLITE_LOCKED';
      throw err;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 + Math.floor(Math.random() * 30));
  }
  cleanupMarkers();
  const err = new Error(`Baza qulfini olib bo'lmadi: ${file}. Bir necha soniyadan keyin qayta urinib ko'ring.\n${SINGLE_HOST_NOTE}`);
  err.code = 'PGLITE_LOCKED';
  throw err;
}

module.exports = { acquirePgliteLock, inspectLock, lockPath, LOCK_NAME, SINGLE_HOST_NOTE };
