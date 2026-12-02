const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');
const { seedDemo } = require('./demo');

test('демонстрация добавляется один раз и сохраняет существующие материалы', () => {
  const { db } = createApp(':memory:', { seedExamples: false });
  try {
    const before = db.prepare('SELECT * FROM nodes ORDER BY id').all();
    const linksBefore = db.prepare('SELECT COUNT(*) AS n FROM links').get().n;
    assert.equal(seedDemo(db), true);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM nodes').get().n, before.length + 6);
    assert.deepEqual(db.prepare('SELECT * FROM nodes WHERE id <= ? ORDER BY id').all(before.at(-1).id), before);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM links').get().n, linksBefore + 4);
    const reference = db.prepare('SELECT id FROM nodes WHERE name=?').get('Обложка «Первокурсник, заходи»');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM node_boards WHERE node_id=?').get(reference.id).n, 3);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM nodes WHERE user_id IS NOT NULL').get().n, 0);
    assert.equal(seedDemo(db), false);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM nodes').get().n, before.length + 6);
    db.prepare('DELETE FROM nodes WHERE id=?').run(reference.id);
    assert.equal(seedDemo(db), false);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM nodes').get().n, before.length + 5);
  } finally { db.close(); }
});
