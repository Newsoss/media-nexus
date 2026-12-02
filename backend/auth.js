const { randomBytes, scryptSync, timingSafeEqual, createHash } = require('node:crypto');

const COOKIE = 'media_nexus_session';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');

function attachAuth(app, db, fail) {
  db.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );`);
  if (!db.prepare('PRAGMA table_info(nodes)').all().some(column => column.name === 'user_id')) {
    db.exec('ALTER TABLE nodes ADD COLUMN user_id INTEGER REFERENCES users(id)');
  }
  const admin = db.prepare('SELECT id FROM users WHERE is_admin=1 ORDER BY id LIMIT 1').get();
  if (admin) db.prepare('UPDATE nodes SET user_id=? WHERE user_id IS NULL').run(admin.id);
  const publicUser = row => row ? { id: row.id, username: row.username, isAdmin: Boolean(row.is_admin) } : null;
  const cookieToken = req => (req.headers.cookie || '').split(';').map(x => x.trim())
    .find(x => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';
  const cookieOptions = req => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
  app.use('/api', (req, res, next) => {
    const token = cookieToken(req);
    const row = token && db.prepare(`SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id
      WHERE token_hash=? AND expires_at>?`).get(digest(token), Date.now());
    req.user = publicUser(row);
    res.set('Cache-Control', 'no-store');
    next();
  });
  const requireUser = (req, res, next) => {
    if (!req.user) fail('Войдите в аккаунт', 401);
    next();
  };
  const requireAdmin = (req, res, next) => {
    if (!req.user) fail('Войдите в аккаунт', 401);
    if (!req.user.isAdmin) fail('Переименовывать и удалять темы может администратор', 403);
    next();
  };
  const beginSession = (req, res, user) => {
    db.prepare('DELETE FROM sessions WHERE expires_at<=? OR token_hash=?').run(Date.now(), digest(cookieToken(req)));
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(digest(token), user.id, Date.now() + WEEK);
    res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: WEEK });
    return publicUser(user);
  };
  const credentials = body => {
    const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (!/^[a-z0-9_]{3,30}$/.test(username)) fail('Логин: от 3 до 30 латинских букв, цифр или знаков _');
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
      fail('Пароль: от 8 до 128 символов');
    }
    return { username, password: body.password };
  };
  // Ограничение повторных попыток действует до перезапуска локального сервера.
  const attempts = new Map();
  const limit = (req, res, next) => {
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
    const entry = attempts.get(req.ip) || { count: 0, until: now + 15 * 60 * 1000 };
    if (++entry.count > 30) fail('Слишком много попыток. Попробуйте через 15 минут', 429);
    attempts.set(req.ip, entry);
    next();
  };
  app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));
  app.post('/api/auth/register', limit, (req, res) => {
    const { username, password } = credentials(req.body);
    if (db.prepare('SELECT id FROM users WHERE username=?').get(username)) fail('Этот логин уже занят', 409);
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    const user = db.transaction(() => {
      const first = db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0;
      const id = Number(db.prepare('INSERT INTO users (username,password_hash,salt,is_admin) VALUES (?,?,?,?)')
        .run(username, hash, salt, first ? 1 : 0).lastInsertRowid);
      // Первый аккаунт получает существующие карточки при переходе со старой версии.
      if (first) db.prepare('UPDATE nodes SET user_id=? WHERE user_id IS NULL').run(id);
      return db.prepare('SELECT * FROM users WHERE id=?').get(id);
    })();
    res.status(201).json({ user: beginSession(req, res, user) });
  });
  app.post('/api/auth/login', limit, (req, res) => {
    const { username, password } = credentials(req.body);
    const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
    const hash = scryptSync(password, user?.salt || 'unknown-user', 64);
    if (!user || !timingSafeEqual(hash, Buffer.from(user.password_hash, 'hex'))) fail('Неверный логин или пароль', 401);
    res.json({ user: beginSession(req, res, user) });
  });
  app.post('/api/auth/logout', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(cookieToken(req)));
    res.clearCookie(COOKIE, cookieOptions(req));
    res.json({ user: null });
  });
  return { requireUser, requireAdmin };
}

module.exports = { attachAuth };
