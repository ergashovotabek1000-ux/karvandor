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

// Real time for the live app: tick(0) means "move everything to now".
function createRealClock() {
  return {
    now: () => new Date(),
    iso: () => new Date().toISOString(),
    advance() {},
    set() {},
  };
}

module.exports = { createClock, createRealClock };
