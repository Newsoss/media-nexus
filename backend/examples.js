const images = require('./demo-images.json');
const legacy = require('./legacy-examples.json');

const cards = [
  { name: 'Афиша с крупной датой', desc: 'Дату видно первой. Для анонса в коридоре это удобно: человек может пройти мимо, но хотя бы запомнит день. Название вечера пока оставили небольшим.', image: 'date', tags: ['Афиша', 'Типографика'], topics: ['Студсовет', 'Афиши', 'Оформление'] },
  { name: 'Обмен книгами у студсовета', desc: 'Поставить полку рядом с кабинетом. Принёс книгу - взял другую. На обложку можно приклеить записку от прошлого читателя: кому советует и почему.', tags: ['Книги', 'Обмен'], topics: ['Студсовет', 'Активности'] },
  { name: 'Афиша на цветных плашках', desc: 'Ещё один вариант для того же вечера. Без фотографий, только три строки на цветном фоне. Можно быстро переделывать под другие встречи.', image: 'blocks', tags: ['Афиша', 'Цвет'], topics: ['Студсовет', 'Афиши', 'Оформление'] },
  { name: 'Как собрать ленту анонсов', desc: 'Набросок для группы студсовета. На обложках - только событие и самое важное. Программу, запись и прочие подробности лучше оставлять под постом.', image: 'feed', tags: ['Анонсы', 'Группа'], topics: ['Студсовет', 'Оформление'] },
  { name: 'Фотозона из больших рамок', desc: 'Вырезать из картона рамки, похожие на окна переписки. Внутри написать фразы, которые все слышали на первой неделе: «А где эта аудитория?» и «Пару перенесли?». Для начала хватит двух.', tags: ['Фотозона', 'Первокурсники'], topics: ['Студсовет', 'Оформление'] },
  { name: 'Карточки для знакомства', desc: 'На входе раздать карточки с простыми вопросами. Найди человека с таким же любимым фильмом или того, кто тоже ездит на учёбу час. Так проще заговорить, чем просто представляться по кругу.', tags: ['Знакомство', 'Первокурсники'], topics: ['Студсовет', 'Активности'] },
  { name: 'Обложка «Первокурсник, заходи»', desc: 'Собрал ещё одну обложку по двум вариантам афиши. Оставил крупный заголовок и тёплый круг на тёмном фоне. Место и время добавим, когда договоримся с аудиторией.', image: 'evening', tags: ['Обложка', 'Первокурсники'], topics: ['Студсовет', 'Афиши', 'Оформление'] },
  { name: 'Вечер первокурсника без сцены', desc: 'Не хочется снова делать концерт, где все сидят и смотрят. Можно поставить несколько столов: знакомство, короткий квиз, настолки. Люди сами выбирают, куда подойти. Афишу и пару занятий связал с этой записью.', tags: ['Вечер', 'Первокурсники'], topics: ['Студсовет', 'Активности'] },
  { name: 'Тёмно-синий и тёплый оранжевый', desc: 'Эти два цвета попробовали на обложке вечера. Оранжевым выделить дату или короткую фразу, остальное оставить спокойным. Не красить им весь текст.', tags: ['Палитра', 'Афиша'], topics: ['Студсовет', 'Оформление'] },
  { name: 'Обложка для музыкального квиза', desc: '«Угадай с трёх нот». Название помещается в три строки, снизу останется место для времени. Подойдёт и для отдельного квиза, и для одной из точек на вечере.', image: 'quiz', tags: ['Квиз', 'Обложка'], topics: ['Студсовет', 'Афиши'] },
  { name: 'Музыкальный квиз на большой перемене', desc: 'Минут на двадцать. Сначала знакомые заставки, потом песни из школьных дискотек. Команды по четыре человека, ответы на бумаге - приложение ради одного раза делать не надо.', tags: ['Квиз', 'Музыка'], topics: ['Студсовет', 'Активности'] },
  { name: 'Что студенты предлагают сами', desc: 'Повесить у кабинета лист с вопросом «Чего не хватает в универе?». Рядом оставить стикеры и ручку. Идею с обменом книгами можно взять первой, а после вечера собрать остальные предложения.', tags: ['Предложения', 'Обратная связь'], topics: ['Студсовет', 'Активности'] }
];

// Номера элементов в подборке, не идентификаторы базы.
const relations = [[0, 2], [0, 6], [2, 6], [6, 7], [7, 9], [9, 10], [7, 5], [7, 4], [1, 11], [3, 6], [8, 0], [8, 2], [11, 7]];
function topic(db, name) {
  return db.prepare('SELECT id,name FROM boards').all().find(board => board.name.trim().toLowerCase() === name.toLowerCase())?.id ??
    Number(db.prepare('INSERT INTO boards (name) VALUES (?)').run(name).lastInsertRowid);
}
function assignTopics(db, id, names) {
  const ids = names.map(name => topic(db, name));
  db.prepare('DELETE FROM node_boards WHERE node_id=?').run(id);
  for (const boardId of ids) db.prepare('INSERT INTO node_boards (node_id,board_id) VALUES (?,?)').run(id, boardId);
  db.prepare('UPDATE nodes SET board_id=? WHERE id=?').run(ids[0] ?? null, id);
}
function connect(db, a, b) {
  if (!a || !b) return;
  const source = Math.min(a, b), target = Math.max(a, b);
  if (!db.prepare('SELECT id FROM links WHERE (source_id=? AND target_id=?) OR (source_id=? AND target_id=?)').get(source, target, target, source)) {
    db.prepare('INSERT INTO links (source_id,target_id) VALUES (?,?)').run(source, target);
  }
}
function refreshExamples(db) {
  return db.transaction(() => {
    let updated = 0;
    const ids = [];
    cards.forEach((card, index) => {
      const old = legacy[index];
      const rows = db.prepare('SELECT * FROM nodes WHERE name=?').all(old.name);
      const row = rows.find(row => row.description === old.description && (row.image || '') === old.image && row.tags === old.tags);
      if (row) {
        db.prepare('UPDATE nodes SET name=?,description=?,image=?,tags=? WHERE id=?')
          .run(card.name, card.desc, images[card.image] || '', JSON.stringify(card.tags), row.id);
        assignTopics(db, row.id, card.topics);
        ids[index] = row.id;
        updated++;
      } else {
        ids[index] = db.prepare('SELECT id FROM nodes WHERE name=? AND description=? ORDER BY id LIMIT 1').get(card.name, card.desc)?.id;
      }
    });
    if (updated) {
      relations.forEach(([a, b]) => connect(db, ids[a], ids[b]));
      // Убираем только опустевшие темы прежней демонстрации.
      for (const name of ['Веб-дизайн', 'Разработка', 'Студенческий фестиваль', 'Визуальный стиль']) {
        db.prepare('DELETE FROM boards WHERE name=? AND NOT EXISTS (SELECT 1 FROM node_boards WHERE board_id=boards.id)').run(name);
      }
    }
    return updated;
  })();
}

module.exports = { cards, images, relations, assignTopics, connect, refreshExamples };
