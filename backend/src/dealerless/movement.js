// Where a vehicle is at `now`, following its schedule but never passing a
// stop whose action (handoff / delivery) is not done yet.
const { lerp } = require('./geo');
const { SHOP_STOP_MIN } = require('./constants');

const leaveOf = s => Date.parse(s.depart || new Date(Date.parse(s.eta) + SHOP_STOP_MIN * 60000).toISOString());

function positionAt(leg, stops, origin, now) {
  const t = now.getTime();
  const at = (p, seq = null) => ({ lat: p.lat, lng: p.lng, atStopSeq: seq });
  if (leg.start_ready === false || !leg.start_at || t < Date.parse(leg.start_at)) return at(origin);

  let prev = origin;
  let prevLeave = Date.parse(leg.start_at);
  const sorted = [...stops].sort((a, b) => a.seq - b.seq);
  for (const s of sorted) {
    const eta = Date.parse(s.eta);
    if (t < eta) {
      const f = Math.min(1, Math.max(0, (t - prevLeave) / Math.max(1, eta - prevLeave)));
      return at(lerp(prev, s, f));
    }
    if (s.status !== 'done' || t < leaveOf(s)) return at(s, s.seq);
    prev = s;
    prevLeave = leaveOf(s);
  }
  return at(prev, sorted.length ? sorted[sorted.length - 1].seq : null);
}

module.exports = { positionAt };
