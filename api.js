/* 01 | EXPRESS И ОБЩАЯ ПРОВЕРКА ДАННЫХ */

const express = require('express');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const notFound = { error: 'Публикация не найдена.' };

function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    app.use(express.json({ limit: '35kb' }));
    app.use(express.static(path.join(__dirname, 'public')));
    app.param('id', (req, res, next, id) => {
        if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)) {
            return res.status(400).json({ error: 'Недопустимый ID публикации.' });
        }
        next();
    });
    return app;
}

function localDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
}

function parsePost(body, minText) {
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (title.length < 5 || text.length < minText) {
        return { error: 'Минимум 5 символов для заголовка и ' + minText + ' для текста.' };
    }
    if (title.length > 160 || text.length > 5000) {
        return { error: 'Максимум 160 символов для заголовка и 5000 для текста.' };
    }
    const incoming = body.tags ?? '';
    if (typeof incoming !== 'string' || incoming.length > 180) {
        return { error: 'Теги должны быть строкой до 180 символов.' };
    }
    const tags = [...new Set(incoming.split(',').map(tag => tag.trim()).filter(Boolean))].slice(0, 12);
    const chars = Array.from(text.replace(/\s+/g, ' '));
    const summary = chars.length > 144 ? chars.slice(0, 144).join('') + '…' : chars.join('');
    return {
        id: 'user-' + randomUUID(),
        title, text, tags, summary,
        date: localDate(),
        category: 'Сообщество',
        image: '',
        sources: [],
    };
}

/* 02 | ОТВЕТЫ ПРИ ОШИБКЕ И ЛОКАЛЬНЫЙ ЗАПУСК */

function listen(app) {
    app.use('/api', (req, res) => res.status(404).json({ error: 'Маршрут API не найден.' }));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error.status === 400) return res.status(400).json({ error: 'Некорректное тело запроса.' });
        if (error.status === 413) return res.status(413).json({ error: 'Тело запроса слишком большое.' });
        if (error.status === 415) return res.status(415).json({ error: 'Формат тела запроса не поддерживается.' });
        console.error('Ошибка обработки запроса:', error.message);
        res.status(500).json({ error: 'Внутренняя ошибка сервера.' });
    });

    return app.listen(3000, '127.0.0.1', () => {
        console.log('RTS | Strategy Hub: http://127.0.0.1:3000');
    });
}

module.exports = { createApp, listen, notFound, parsePost };
