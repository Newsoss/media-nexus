const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');
const { refreshExamples } = require('./examples');
const legacy = require('./legacy-examples.json');

test('обновление примеров сохраняет авторов, пользовательские записи и связи; повтор безопасен', () => {
  const { db } = createApp(':memory:', { seedExamples: false });
  try {
    db.prepare('INSERT INTO users (username,password_hash,salt) VALUES (?,?,?)').run('example_owner', 'test-hash', 'test-salt');
    const insert = db.prepare('INSERT INTO nodes (name,description,image,tags,user_id) VALUES (?,?,?,?,1)');
    for (const old of legacy.slice(4)) insert.run(old.name, old.description, old.image, old.tags);
    const userId = Number(insert.run(legacy[0].name, 'Мой вариант, его сохраняем', '', '[]').lastInsertRowid);
    db.prepare('INSERT INTO links (source_id,target_id) VALUES (1,?)').run(userId);
    const userBefore = db.prepare('SELECT * FROM nodes WHERE id=?').get(userId);
    const authors = db.prepare('SELECT id,user_id FROM nodes ORDER BY id').all();
    assert.equal(refreshExamples(db), 12);
    assert.deepEqual(db.prepare('SELECT * FROM nodes WHERE id=?').get(userId), userBefore);
    assert.deepEqual(db.prepare('SELECT id,user_id FROM nodes ORDER BY id').all(), authors);
    assert.ok(db.prepare('SELECT id FROM links WHERE source_id=1 AND target_id=?').get(userId));
    const links = db.prepare('SELECT * FROM links ORDER BY id').all();
    assert.equal(refreshExamples(db), 0);
    assert.deepEqual(db.prepare('SELECT * FROM links ORDER BY id').all(), links);
    assert.deepEqual(db.pragma('foreign_key_check'), []);
  } finally { db.close(); }
});
