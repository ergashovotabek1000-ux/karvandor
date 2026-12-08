// Simulated clock so the demo can jump forward in time.
function createClock(iso) {
  let ms = Date.parse(iso);
  return {
    now: () => new Date(ms),
    iso: () => new Date(ms).toISOString(),
    advance(min) { ms += min * 60000; },
    set(next) { ms = Date.parse(next); },
  };
}

module.exports = { createClock };
