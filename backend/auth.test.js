const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');

test('аккаунты, общая коллекция, права автора и администратора, сессии', async () => {
  const { app, db } = createApp(':memory:', { seedExamples: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const call = async (path, method = 'GET', body, cookie = '', status = 200, origin) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(origin && { Origin: origin }) },
      ...(body && { body: JSON.stringify(body) })
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return { result, cookie: response.headers.get('set-cookie')?.split(';')[0], headers: response.headers };
  };
  try {
    const before = (await call('/data')).result;
    await call('/nodes', 'POST', { name: 'Чужой запрос' }, '', 401);
    const first = await call('/auth/register', 'POST', { username: 'owner', password: 'password-123' }, '', 201);
    assert.equal(first.result.user.isAdmin, true);
    assert.match(first.headers.get('set-cookie'), /HttpOnly/i);
    assert.match(first.headers.get('set-cookie'), /SameSite=Lax/i);
    const owner = first.cookie;
    assert.equal((await call('/data')).result.nodes.length, before.nodes.length);
    assert.ok((await call('/data')).result.nodes.every(card => card.authorId === first.result.user.id));
    const second = await call('/auth/register', 'POST', { username: 'reader', password: 'password-456', isAdmin: true }, '', 201);
    const reader = second.cookie;
    assert.equal(second.result.user.isAdmin, false);
    assert.deepEqual((await call('/auth/me')).result, { user: null });
    assert.equal((await call('/auth/me', 'GET', null, reader)).result.user.username, 'reader');
    await call('/auth/register', 'POST', { username: 'OWNER', password: 'password-789' }, '', 409);
    await call('/auth/register', 'POST', { username: 'short', password: '123' }, '', 400);
    await call('/auth/login', 'POST', { username: 'reader', password: 'wrong-password' }, '', 401);
    await call('/boards', 'POST', { name: 'Дизайн' }, '', 401);
    const boardData = (await call('/boards', 'POST', { name: 'Дизайн' }, reader, 201)).result;
    const boardId = boardData.boards.at(-1).id;
    await call('/boards', 'POST', { name: ' дизайн ' }, reader, 409);
    await call(`/boards/${boardId}`, 'PUT', { name: 'Другое' }, reader, 403);
    await call(`/boards/${boardId}`, 'DELETE', null, reader, 403);
    const source = before.nodes[0].id;
    let data = (await call('/nodes', 'POST', { name: 'Моя идея', boardIds: [boardId], linkedNodeIds: [source], authorId: first.result.user.id }, reader, 201)).result;
    const card = data.nodes.at(-1);
    assert.equal(card.authorId, second.result.user.id);
    assert.equal(card.authorName, 'reader');
    assert.ok(data.links.some(link => link.source === source && link.target === card.id));
    await call(`/nodes/${source}`, 'PUT', { name: 'Подмена' }, reader, 403);
    await call(`/nodes/${source}`, 'DELETE', null, reader, 403);
    await call(`/nodes/${source}/position`, 'PATCH', { x: 1, y: 1 }, reader, 403);
    await call(`/nodes/${card.id}`, 'PUT', { name: 'Подмена' }, owner, 403);
    await call(`/nodes/${card.id}`, 'PUT', { name: 'Исправлено', linkedNodeIds: [source] }, reader);
    data = (await call('/data')).result;
    assert.equal(data.nodes.at(-1).name, 'Исправлено');
    assert.ok(!JSON.stringify(data).includes('password_hash'));
    await call('/nodes', 'POST', { name: 'CSRF' }, reader, 403, 'https://other.example');
    await call('/auth/logout', 'POST', null, reader);
    await call(`/nodes/${card.id}`, 'DELETE', null, reader, 401);
    const login = await call('/auth/login', 'POST', { username: 'READER', password: 'password-456' });
    await call(`/nodes/${card.id}`, 'DELETE', null, login.cookie);
    db.prepare('UPDATE sessions SET expires_at=0').run();
    assert.equal((await call('/auth/me', 'GET', null, owner)).result.user, null);
    assert.equal((await call('/auth/me', 'GET', null, 'media_nexus_session=fake')).result.user, null);
    assert.equal(db.prepare('SELECT password_hash FROM users WHERE username=?').get('reader').password_hash.length, 128);
    assert.deepEqual(db.pragma('foreign_key_check'), []);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
