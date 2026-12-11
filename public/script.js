/* 01 | ТЕМА И НАСТРОЙКИ БРАУЗЕРА */

function readSetting(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
        return fallback;
    }
}

function writeSetting(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

const themeButton = document.querySelector('#theme');
function setTheme(theme) {
    const dark = theme !== 'light';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeButton.setAttribute('aria-pressed', String(dark));
    themeButton.querySelector('[data-theme-label]').textContent = dark ? 'Светлая тема' : 'Тёмная тема';
}
setTheme(readSetting('rts:theme', 'dark'));
themeButton.addEventListener('click', () => {
    const choice = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(choice);
    writeSetting('rts:theme', choice);
});

/* 02 | СОЗДАНИЕ КАРТОЧКИ */

const feed = document.querySelector('#posts');
const search = document.querySelector('#search');
const feedStatus = document.querySelector('#feed-status');
const topicButtons = document.querySelectorAll('[data-topic]');
const expandedPosts = new Set();
const pendingLikes = new Set();
const images = new Set(['desert.webp', 'arena.webp', 'frontier.webp']);
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' });
let posts = [];
let selectedTopic = '';

function element(tag, className = '', text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
}

function showStatus(target, text = '') {
    target.textContent = text;
    target.hidden = !text;
}

function buildFigure(post) {
    const figure = element('figure', 'post-figure');
    const image = element('img');
    image.src = 'assets/images/' + post.image;
    image.alt = post.alt;
    image.width = 640;
    image.height = 420;
    figure.append(image, element('figcaption', '', post.caption));
    return figure;
}

function updateLike(button, post) {
    button.setAttribute('aria-pressed', String(post.liked));
    button.querySelector('span').textContent = post.liked ? '♥' : '♡';
    button.querySelector('[data-count]').textContent = post.likes;
    button.disabled = pendingLikes.has(post.id);
}

function updateExpanded(button, body, expanded) {
    body.hidden = !expanded;
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Свернуть −' : 'Читать ↗';
}

function buildBody(post) {
    const body = element('div', 'post-body');
    body.id = 'body-' + post.id;
    for (const paragraph of post.text.split(/\n\s*\n/)) body.append(element('p', '', paragraph));
    if (post.sources.length > 0) {
        const sources = element('ul', 'sources');
        for (const [label, url] of post.sources) {
            const item = element('li');
            const link = element('a', '', label);
            link.href = url;
            item.append(link);
            sources.append(item);
        }
        body.append(element('h4', '', 'Источники'), sources);
    }
    return body;
}

function createCard(post) {
    const article = element('article', 'post');
    article.id = 'post-' + post.id;
    article.dataset.id = post.id;
    const overview = element('div', 'post-overview');
    if (images.has(post.image)) overview.append(buildFigure(post));

    const copy = element('div', 'post-copy');
    const meta = element('p', 'post-meta', post.category + ' · ');
    const date = element('time', '', dateFormat.format(new Date(post.date + 'T12:00:00Z')));
    date.dateTime = post.date;
    meta.append(date);
    const tags = element('ul', 'tag-list');
    tags.setAttribute('aria-label', 'Теги');
    for (const tag of post.tags) tags.append(element('li', '', tag));
    const body = buildBody(post);
    const actions = element('div', 'post-actions');

    const more = element('button', 'button-quiet');
    more.type = 'button';
    more.dataset.action = 'expand';
    more.setAttribute('aria-controls', body.id);
    updateExpanded(more, body, expandedPosts.has(post.id));
    more.addEventListener('click', () => {
        const expanded = body.hidden;
        if (expanded) expandedPosts.add(post.id);
        else expandedPosts.delete(post.id);
        updateExpanded(more, body, expanded);
    });

    const like = element('button', 'button-quiet like-button');
    like.type = 'button';
    like.dataset.action = 'like';
    like.setAttribute('aria-label', 'Лайк: ' + post.title);
    const heart = element('span', '');
    heart.setAttribute('aria-hidden', 'true');
    const count = element('span', '');
    count.dataset.count = '';
    like.append(heart, ' ', count);
    updateLike(like, post);
    like.addEventListener('click', () => changeLike(post, like));

    actions.append(more, like);
    copy.append(meta, element('h3', '', post.title), element('p', 'post-summary', post.summary), tags, actions);
    overview.append(copy);
    article.append(overview, body);
    return article;
}

/* 03 | ЖИВОЙ ПОИСК И РУБРИКИ */

function renderPosts() {
    const query = search.value.trim().toLowerCase();
    const matches = posts.filter(post => {
        const fields = [post.title, post.summary, post.text, ...post.tags];
        const includesQuery = fields.some(field => field.toLowerCase().includes(query));
        return includesQuery && (!selectedTopic || post.tags.includes(selectedTopic));
    });
    const cards = matches.map(createCard);
    feed.replaceChildren(...(cards.length ? cards : [element('p', 'empty', 'Ничего не найдено. Измените запрос или рубрику.')]));
}

function resetSearch() {
    search.value = '';
    selectedTopic = '';
    for (const button of topicButtons) button.setAttribute('aria-pressed', 'false');
}

search.addEventListener('input', renderPosts);
for (const button of topicButtons) {
    button.addEventListener('click', () => {
        const topic = button.dataset.topic;
        selectedTopic = topic === selectedTopic ? '' : topic;
        for (const control of topicButtons) {
            control.setAttribute('aria-pressed', String(control.dataset.topic === selectedTopic));
        }
        renderPosts();
    });
}


/* 04 | ЛОКАЛЬНЫЕ ЛАЙКИ И ИСХОДНЫЕ СТАТЬИ */

const storedLikes = readSetting('rts:local-likes', []);
const likedPosts = new Set(Array.isArray(storedLikes) ? storedLikes.filter(id => typeof id === 'string') : []);
function withLocalLike(post) {
    const liked = likedPosts.has(post.id);
    return { ...post, liked, likes: liked ? 1 : 0 };
}

function changeLike(post, button) {
    if (likedPosts.has(post.id)) likedPosts.delete(post.id);
    else likedPosts.add(post.id);
    post.liked = likedPosts.has(post.id);
    post.likes = post.liked ? 1 : 0;
    writeSetting('rts:local-likes', [...likedPosts]);
    updateLike(button, post);
}

posts = starterPosts.map(withLocalLike);
renderPosts();

/* 05 | ФОРМА И LOCALSTORAGE */

const postForm = document.querySelector('#post-form');
const formStatus = document.querySelector('#form-status');
const storageKey = 'rts:posts';

function readUserPosts() {
    const saved = readSetting(storageKey, []);
    if (!Array.isArray(saved)) return [];
    const ids = new Set();
    const result = [];
    for (const post of saved) {
        if (typeof post?.id !== 'string' || !/^user-[\da-f-]{36}$/.test(post.id)
            || ids.has(post.id) || typeof post.title !== 'string' || typeof post.text !== 'string'
            || post.title.length < 5 || post.title.length > 160 || post.text.length < 20 || post.text.length > 5000
            || typeof post.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(post.date)
            || Number.isNaN(Date.parse(post.date)) || !Array.isArray(post.tags)
            || post.tags.length > 12 || post.tags.some(tag => typeof tag !== 'string' || tag.length > 180)) continue;
        ids.add(post.id);
        result.push(makeUserPost(post));
    }
    return result;
}

function makeUserPost({ id, title, text, date, tags }) {
    const summary = Array.from(text.replace(/\s+/g, ' '));
    const excerpt = summary.length > 144 ? summary.slice(0, 144).join('') + '…' : summary.join('');
    return { id, title, text, date, tags, category: 'Сообщество', summary: excerpt, image: '', sources: [] };
}

function localDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
}

let userPosts = readUserPosts();
posts.unshift(...userPosts.map(withLocalLike));
renderPosts();

postForm.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(postForm);
    const title = data.get('title').trim();
    const text = data.get('text').trim();
    const rawTags = data.get('tags').trim();
    if (title.length < 5 || text.length < 20) {
        showStatus(formStatus, 'Минимум 5 символов для заголовка и 20 для текста.');
        return;
    }
    if (title.length > 160 || text.length > 5000 || rawTags.length > 180) {
        showStatus(formStatus, 'Сократите заголовок, текст или теги.');
        return;
    }
    const tags = [...new Set(rawTags.split(',').map(tag => tag.trim()).filter(Boolean))].slice(0, 12);
    const post = makeUserPost({ id: 'user-' + crypto.randomUUID(), title, text, date: localDate(), tags });
    const next = [post, ...userPosts];
    if (!writeSetting(storageKey, next)) {
        showStatus(formStatus, 'Браузер не смог сохранить публикацию в LocalStorage.');
        return;
    }
    userPosts = next;
    posts.unshift(withLocalLike(post));
    resetSearch();
    expandedPosts.add(post.id);
    renderPosts();
    postForm.reset();
    showStatus(formStatus, 'Публикация добавлена.');
});
