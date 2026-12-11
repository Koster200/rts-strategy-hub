/* 01 | EXPRESS, SQLITE И ПОСЕТИТЕЛЬ */

const { randomUUID } = require('node:crypto');
const { createApp, listen, notFound, parsePost } = require('./api');
const { openDatabase } = require('./database');

const app = createApp();
const visitorPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let db;

app.use('/api/posts', (req, res, next) => {
    const cookie = (req.headers.cookie ?? '').split(';').map(part => part.trim())
        .find(part => part.startsWith('rts_visitor='));
    const stored = cookie?.slice('rts_visitor='.length);
    if (stored && visitorPattern.test(stored)) {
        req.visitor = stored;
    } else {
        req.visitor = randomUUID();
        res.cookie('rts_visitor', req.visitor, {
            httpOnly: true, sameSite: 'strict', maxAge: 365 * 86400000, path: '/',
        });
    }
    next();
});

/* 02 | ПУБЛИКАЦИИ И ЛАЙКИ */

app.get('/api/posts', async (req, res) => res.json(await db.list(req.visitor)));

app.get('/api/posts/:id', async (req, res) => {
    const post = await db.getPost(req.params.id, req.visitor);
    if (!post) return res.status(404).json(notFound);
    res.json(post);
});

app.post('/api/posts', async (req, res) => {
    const post = parsePost(req.body, 10);
    if (post.error) return res.status(400).json(post);
    const saved = await db.add(post, req.visitor);
    res.location('/api/posts/' + saved.id).status(201).json(saved);
});

app.delete('/api/posts/:id', async (req, res) => {
    if (!await db.remove(req.params.id)) return res.status(404).json(notFound);
    res.json({ message: 'Публикация удалена.' });
});

app.patch('/api/posts/:id/like', async (req, res) => {
    if (typeof req.body?.liked !== 'boolean') {
        return res.status(400).json({ error: 'Поле liked должно быть true или false.' });
    }
    const result = await db.setLike(req.params.id, req.visitor, req.body.liked);
    if (!result) return res.status(404).json(notFound);
    res.json(result);
});

/* 03 | ЛОКАЛЬНЫЙ ЗАПУСК */

async function start() {
    db = await openDatabase();
    const server = listen(app);
    server.on('error', async error => {
        console.error('Сервер не запустился:', error.message);
        await db.close().catch(() => {});
        process.exitCode = 1;
    });
    process.once('SIGINT', () => {
        server.close(() => db.close().catch(error => {
            console.error('Не удалось закрыть базу:', error.message);
            process.exitCode = 1;
        }));
    });
}

start().catch(error => {
    console.error('Не удалось открыть базу:', error.message);
    process.exitCode = 1;
});
