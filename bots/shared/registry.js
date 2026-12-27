// The four Karvandor bots in one place: the server runner (bots/server.js),
// the backend webhook mount (/tg/:type) and set-webhooks.js all read this list.
const path = require('path');

const BOT_DEFS = [
  { type: 'admin', tokenVar: 'ADMIN_BOT_TOKEN', module: path.join(__dirname, '..', 'admin-bot', 'src', 'index.js') },
  { type: 'driver', tokenVar: 'DRIVER_BOT_TOKEN', module: path.join(__dirname, '..', 'driver-bot', 'src', 'index.js') },
  { type: 'cargo', tokenVar: 'CARGO_BOT_TOKEN', module: path.join(__dirname, '..', 'cargo-bot', 'src', 'index.js') },
  { type: 'shop', tokenVar: 'SHOP_BOT_TOKEN', module: path.join(__dirname, '..', 'shop-bot', 'src', 'index.js') },
];

// .env.example placeholder token: never start a bot with it.
const PLACEHOLDER = '1234567890:ABCdefGHIjklMNOpqrSTUvwxYZ-abcdefgh';
const realToken = t => typeof t === 'string' && /^\d+:[\w-]{5,}$/.test(t.trim()) && t.trim() !== PLACEHOLDER;

function enabledBots(env = process.env) {
  return BOT_DEFS.filter(d => realToken(env[d.tokenVar])).map(d => ({ ...d, token: env[d.tokenVar].trim() }));
}

function createBots(env = process.env, { load = require } = {}) {
  return enabledBots(env).map(d => ({ type: d.type, bot: load(d.module).createBot(d.token) }));
}

module.exports = { BOT_DEFS, enabledBots, createBots, realToken };
