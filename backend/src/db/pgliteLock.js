/**
 * O'rnatilgan PGlite bazasi uchun jarayon qulfi (TASK-023, QA-022-01).
 *
 * PGlite bitta jarayon ichida ishlaydi va diskdagi papkani boshqa jarayon bilan bo'lisha olmaydi: ikkinchi jarayon
 * papkani "muvaffaqiyatli" ochadi, lekin yozganlari birinchi jarayon yopilganda yo'qoladi. PGlite'ning o'z
 * `postmaster.pid` fayli qulf emas (pid doim -42, ikkinchi ochilish rad etilmaydi), shuning uchun o'z qulfimiz:
 *
 *   <KARVANDOR_DATA_DIR>/pglite.lock  — JSON { pid, host, role, startedAt }
 *
 *  - `npm start` / `npm run demo` (role=server) va operator skriptlari (masalan create-superadmin) ochishdan oldin
 *    qulfni oladi, jarayon tugaganda (`exit`) o'chiradi.
 *  - Fayl bor bo'lsa: shu kompyuterda (host bir xil) jarayon tirikmi — `process.kill(pid, 0)`. O'lik bo'lsa
 *    (SIGKILL, elektr o'chishi) — eskirgan qulf, o'chirib qayta olinadi.
 *  - Boshqa host yozgan qulfni (masalan boshqa Docker konteyner) tekshirib bo'lmaydi: server uni eskirgan deb
 *    oladi (konteyner qayta yaratilganda server ishga tushishi kerak), operator skripti esa xavfsiz tomonga —
 *    rad etadi va faylni qo'lda o'chirish yo'lini aytadi.
 *  - DATABASE_URL (oddiy Postgres) bilan ishlatilmaydi: u yerda bir vaqtda bir nechta ulanish normal.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const LOCK_NAME = 'pglite.lock';

const lockPath = (dataDir) => path.join(dataDir, LOCK_NAME);

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function readLock(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/**
 * Qulf holati: { held: false } yoki { held: true, owner, verifiable }.
 * O'z jarayonimiz (pid bir xil, host bir xil) yoki shu hostdagi o'lik pid — held:false.
 */
function inspectLock(dataDir) {
  const file = lockPath(dataDir);
  if (!fs.existsSync(file)) return { held: false };
  const owner = readLock(file);
  if (!owner) return { held: true, owner: null, verifiable: false, file };
  if (owner.host !== os.hostname()) return { held: true, owner, verifiable: false, file };
  if (owner.pid === process.pid || !pidAlive(owner.pid)) return { held: false, stale: owner, file };
  return { held: true, owner, verifiable: true, file };
}

function describe(owner) {
  if (!owner) return "o'qib bo'lmaydigan qulf fayli";
  const who = owner.role === 'server' ? 'Karvandor serveri (npm start / npm run demo)' : (owner.role || 'boshqa jarayon');
  return `${who}, pid ${owner.pid}, host ${owner.host}, ${owner.startedAt || '?'} dan beri`;
}

/**
 * Qulfni oladi yoki Error tashlaydi (err.code = 'PGLITE_LOCKED').
 * @param {object} o
 * @param {string} o.dataDir     KARVANDOR_DATA_DIR (pglite papkasining ota-papkasi)
 * @param {string} o.role        'server' | skript nomi
 * @param {boolean} [o.trustForeignHost] boshqa host yozgan qulfni eskirgan deb olish (server uchun true)
 * @returns {{ file: string, release: () => void }}
 */
function acquirePgliteLock({ dataDir, role, trustForeignHost = false }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = lockPath(dataDir);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx', 0o600);
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, host: os.hostname(), role, startedAt: new Date().toISOString() }));
      fs.closeSync(fd);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        const cur = readLock(file);
        if (cur && cur.pid === process.pid && cur.host === os.hostname()) fs.rmSync(file, { force: true });
        process.removeListener('exit', release);
      };
      process.on('exit', release);
      return { file, release };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const state = inspectLock(dataDir);
    if (state.held && !(trustForeignHost && !state.verifiable)) {
      const err = new Error(
        `Baza papkasi band: ${describe(state.owner)}.\n` +
        `   O'rnatilgan PGlite bazasini bir vaqtda faqat bitta jarayon ochishi mumkin (aks holda yozilgan ma'lumot yo'qoladi).\n` +
        `   Avval shu papkadagi serverni to'xtating (Ctrl+C), keyin qayta urinib ko'ring.\n` +
        (state.verifiable ? '' : `   Agar hech qanday server ishlamayotganiga ishonchingiz komil bo'lsa: ${file} faylini o'chiring.\n`) +
        `   Tashqi Postgres (DATABASE_URL) bilan bu cheklov yo'q.`);
      err.code = 'PGLITE_LOCKED';
      err.owner = state.owner;
      throw err;
    }
    // Eskirgan (o'lik jarayon) yoki server uchun boshqa host qulfi — o'chirib qayta urinamiz
    fs.rmSync(file, { force: true });
  }
  const err = new Error(`Baza qulfini olib bo'lmadi: ${file}`);
  err.code = 'PGLITE_LOCKED';
  throw err;
}

module.exports = { acquirePgliteLock, inspectLock, lockPath, LOCK_NAME };
