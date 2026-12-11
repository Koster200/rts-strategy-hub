/* 01 | EXPRESS И ХРАНИЛИЩЕ В ПАМЯТИ */

const starterPosts = require('./public/posts');
const { createApp, listen, notFound, parsePost } = require('./api');

const app = createApp();
const posts = [...starterPosts];

/* 02 | МАРШРУТЫ REST API */

app.get('/api/posts', (req, res) => res.json(posts));

app.get('/api/posts/:id', (req, res) => {
    const post = posts.find(item => item.id === req.params.id);
    if (!post) return res.status(404).json(notFound);
    res.json(post);
});

app.post('/api/posts', (req, res) => {
    const post = parsePost(req.body, 20);
    if (post.error) return res.status(400).json(post);
    posts.unshift(post);
    res.location('/api/posts/' + post.id).status(201).json(post);
});

app.delete('/api/posts/:id', (req, res) => {
    const index = posts.findIndex(item => item.id === req.params.id);
    if (index < 0) return res.status(404).json(notFound);
    posts.splice(index, 1);
    res.json({ message: 'Публикация удалена.' });
});

listen(app).on('error', error => {
    console.error('Сервер не запустился:', error.message);
    process.exitCode = 1;
});
