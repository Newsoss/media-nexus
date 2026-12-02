const { cards, images, relations, assignTopics, connect } = require('./examples');

function seedDemo(db) {
  return db.transaction(() => {
    if (db.prepare('SELECT name FROM app_migrations WHERE name=?').get('festival-demo-v1')) return false;
    const owner = db.prepare('SELECT id FROM users WHERE is_admin=1 ORDER BY id LIMIT 1').get()?.id ?? null;
    const insert = db.prepare('INSERT INTO nodes (name,description,image,tags,user_id) VALUES (?,?,?,?,?)');
    cards.slice(6).forEach(card => {
      const id = Number(insert.run(card.name, card.desc, images[card.image] || '', JSON.stringify(card.tags), owner).lastInsertRowid);
      assignTopics(db, id, card.topics);
    });
    const ids = cards.map(card => db.prepare('SELECT id FROM nodes WHERE name=? AND description=? ORDER BY id LIMIT 1').get(card.name, card.desc)?.id);
    relations.forEach(([a,b]) => connect(db, ids[a], ids[b]));
    db.prepare('INSERT INTO app_migrations (name) VALUES (?)').run('festival-demo-v1');
    return true;
  })();
}

if (require.main === module) {
  const { createApp } = require('./server');
  const { db } = createApp(process.env.DATABASE_PATH);
  try {
    console.log(seedDemo(db) ? 'Добавлены 6 идей для студсовета с общими темами и связями.' : 'Подборка уже добавлена. Прежние неизменённые примеры обновлены при запуске.');
  } finally { db.close(); }
}
module.exports = { seedDemo };
