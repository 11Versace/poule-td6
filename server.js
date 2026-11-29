'use strict';
const http = require('http');
const fs = require('fs');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = __dirname + '/data';
const DATA_FILE = DATA_DIR + '/data.json';
const BAD_WORDS = ['putain', 'merde', 'connard', 'connasse', 'encule', 'enculé', 'salope', 'nique', 'fuck', 'shit', 'bitch', 'asshole', 'nigger', 'retard'];
let data = { pseudoByIp: {}, scores: {} };
try {
  const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (parsed && parsed.pseudoByIp && parsed.scores) data = parsed;
} catch (error) {
  if (error.code !== 'ENOENT') console.error('Impossible de lire data.json:', error.message);
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temporary = DATA_FILE + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, DATA_FILE);
}
function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' && forwarded.trim() ? forwarded.split(',')[0].trim() : req.socket.remoteAddress;
  return String(ip || 'unknown').slice(0, 100);
}
function json(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > 8192) { reject(new Error('Requête trop volumineuse')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch (_) { reject(new Error('JSON invalide')); }
    });
    req.on('error', reject);
  });
}
function normalized(value) { return value.toLocaleLowerCase('fr'); }
function pseudoError(value) {
  if (typeof value !== 'string') return 'Le pseudo doit être du texte.';
  const pseudo = value.trim();
  if (pseudo.length < 3 || pseudo.length > 16) return 'Le pseudo doit contenir entre 3 et 16 caractères.';
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _-]+$/.test(pseudo)) return 'Utilise seulement lettres, chiffres, espaces, _ et -.';
  const compact = normalized(pseudo).replace(/[ _-]/g, '');
  if (BAD_WORDS.some(word => compact.includes(normalized(word).replace(/[^a-z]/g, '')))) return 'Ce pseudo contient un terme interdit.';
  return null;
}
function validInt(n, min, max) { return Number.isSafeInteger(n) && n >= min && n <= max; }
function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/tower-defense.html')) {
    const file = __dirname + '/tower-defense.html';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).on('error', () => { if (!res.headersSent) res.writeHead(500); res.end('Fichier de jeu indisponible'); }).pipe(res);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/me') {
    return json(res, 200, { pseudo: data.pseudoByIp[clientIp(req)] || null });
  }
  if (req.method === 'GET' && url.pathname === '/api/scores') {
    const maps = Array.from({ length: 6 }, (_, i) => {
      const rows = Object.values(data.scores[String(i)] || {}).map(row => ({ ...row }));
      rows.sort((a, b) => b.score - a.score || b.coins - a.coins || b.time - a.time || a.pseudo.localeCompare(b.pseudo, 'fr'));
      return { map: i, scores: rows };
    });
    return json(res, 200, { maps });
  }
  if (req.method === 'POST' && url.pathname === '/api/pseudo') {
    readBody(req).then(body => {
      const problem = pseudoError(body.pseudo);
      if (problem) return json(res, 400, { error: problem });
      const ip = clientIp(req);
      if (data.pseudoByIp[ip]) return json(res, 409, { error: 'Un pseudo est déjà défini pour cette adresse IP : il est définitif.' });
      const pseudo = body.pseudo.trim();
      const key = normalized(pseudo);
      const existing = Object.values(data.pseudoByIp).find(p => normalized(p) === key);
      if (existing) return json(res, 409, { error: 'Ce pseudo est déjà utilisé. Choisis-en un autre.' });
      data.pseudoByIp[ip] = pseudo;
      save();
      return json(res, 201, { pseudo });
    }).catch(error => json(res, 400, { error: error.message }));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/score') {
    readBody(req).then(body => {
      const pseudo = data.pseudoByIp[clientIp(req)];
      if (!pseudo) return json(res, 403, { error: 'Choisis d’abord un pseudo.' });
      if (!validInt(body.map, 0, 5)) return json(res, 400, { error: 'Carte invalide (0 à 5 attendu).' });
      if (!validInt(body.score, 0, 10000000)) return json(res, 400, { error: 'Score invalide.' });
      if (!validInt(body.coins, 0, 1000000)) return json(res, 400, { error: 'Nombre de pièces invalide.' });
      if (!validInt(body.time, 0, 86400)) return json(res, 400, { error: 'Temps de jeu invalide (maximum 24 h).' });
      const mapKey = String(body.map);
      if (!data.scores[mapKey]) data.scores[mapKey] = {};
      const userKey = normalized(pseudo);
      const previous = data.scores[mapKey][userKey] || { pseudo, score: 0, coins: 0, time: 0 };
      data.scores[mapKey][userKey] = {
        pseudo,
        score: Math.max(previous.score, body.score),
        coins: Math.max(previous.coins, body.coins),
        time: Math.max(previous.time, body.time)
      };
      save();
      return json(res, 200, { ok: true, best: data.scores[mapKey][userKey] });
    }).catch(error => json(res, 400, { error: error.message }));
    return;
  }
  json(res, 404, { error: 'Introuvable' });
}
http.createServer((req, res) => {
  try { handle(req, res); } catch (error) { console.error(error); json(res, 500, { error: 'Erreur interne du serveur' }); }
}).listen(PORT, '0.0.0.0', () => console.log(`Poule TD6 disponible sur http://0.0.0.0:${PORT}`));
