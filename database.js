/* 01 | ПОДКЛЮЧЕНИЕ SQLITE */

const sqlite3 = require('sqlite3');
const path = require('node:path');
const { promisify } = require('node:util');
const starterPosts = require('./seed-posts');

const storePost = `
    INSERT INTO posts (id, title, date, category, summary, text, tags, image, caption, alt, sources)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

const selectPost = `
    SELECT p.id, p.title, p.date, p.category, p.summary, p.text,
           p.tags, p.image, p.caption, p.alt, p.sources,
           (SELECT COUNT(*) FROM post_likes AS totals WHERE totals.post_id = p.id) AS likes,
           EXISTS (
               SELECT 1 FROM post_likes AS own
               WHERE own.post_id = p.id AND own.visitor_id = ?
           ) AS liked
    FROM posts AS p
`;

function toPost(row) {
    return { ...row, tags: JSON.parse(row.tags), sources: JSON.parse(row.sources), liked: Boolean(row.liked) };
}

async function openDatabase() {
    const file = path.join(__dirname, 'blog.db');
    const db = await new Promise((resolve, reject) => {
        const connection = new sqlite3.Database(file, error => error ? reject(error) : resolve(connection));
    });
    db.configure('busyTimeout', 5000);
    const exec = promisify(db.exec.bind(db));
    const run = promisify(db.run.bind(db));
    const get = promisify(db.get.bind(db));
    const all = promisify(db.all.bind(db));
    const close = promisify(db.close.bind(db));

    async function insert(post) {
        await run(storePost, [
            post.id, post.title, post.date, post.category, post.summary, post.text,
            JSON.stringify(post.tags), post.image, post.caption ?? '', post.alt ?? '',
            JSON.stringify(post.sources),
        ]);
    }

    /* 02 | СОЗДАНИЕ ТАБЛИЦ И ИСХОДНЫЕ СТАТЬИ */

    try {
        await exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
        const version = (await get('PRAGMA user_version')).user_version;
        if (version === 0) {
            await exec(`
                CREATE TABLE posts (
                    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
                    id TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    date TEXT NOT NULL,
                    category TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    text TEXT NOT NULL,
                    tags TEXT NOT NULL,
                    image TEXT NOT NULL DEFAULT '',
                    caption TEXT NOT NULL DEFAULT '',
                    alt TEXT NOT NULL DEFAULT '',
                    sources TEXT NOT NULL
                );
                CREATE TABLE post_likes (
                    post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
                    visitor_id TEXT NOT NULL,
                    PRIMARY KEY (post_id, visitor_id)
                );
            `);
            // Хронология редакционных статей совпадает со статической версией.
            for (const post of [...starterPosts].reverse()) await insert(post);
            await exec('PRAGMA user_version = 1;');
        }
        await exec('COMMIT;');
    } catch (error) {
        await close().catch(() => {});
        throw error;
    }

    /* 03 | ЗАПРОСЫ К ТАБЛИЦАМ */

    async function list(visitor) {
        return (await all(selectPost + ' ORDER BY p.sequence DESC', [visitor])).map(toPost);
    }

    async function getPost(id, visitor) {
        const row = await get(selectPost + ' WHERE p.id = ?', [visitor, id]);
        return row ? toPost(row) : null;
    }

    async function add(post, visitor) {
        await insert(post);
        return getPost(post.id, visitor);
    }

    async function remove(id) {
        return get('DELETE FROM posts WHERE id = ? RETURNING id', [id]);
    }

    async function setLike(id, visitor, liked) {
        if (liked) {
            // Повторная установка лайка с тем же ключом оставляет одну строку.
            await run(`
                INSERT INTO post_likes (post_id, visitor_id)
                SELECT id, ? FROM posts WHERE id = ?
                ON CONFLICT (post_id, visitor_id) DO NOTHING
            `, [visitor, id]);
        } else {
            await run('DELETE FROM post_likes WHERE post_id = ? AND visitor_id = ?', [id, visitor]);
        }
        const post = await getPost(id, visitor);
        return post && { likes: post.likes, liked: post.liked };
    }

    return { list, getPost, add, remove, setLike, close };
}

module.exports = { openDatabase };
