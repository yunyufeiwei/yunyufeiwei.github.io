(function () {
    'use strict';

    const DB_NAME = 'blogWriterDb';
    const STORE_NAME = 'handles';
    const ROOT_KEY = 'projectRoot';

    const $back = document.getElementById('writerBack');
    const $topicLabel = document.getElementById('writerTopicLabel');
    const $connect = document.getElementById('writerConnect');
    const $save = document.getElementById('writerSave');
    const $status = document.getElementById('writerStatus');
    const $loadError = document.getElementById('writerLoadError');
    const $form = document.getElementById('writerForm');
    const $title = document.getElementById('writerTitle');
    const $slug = document.getElementById('writerSlug');
    const $tags = document.getElementById('writerTags');
    const $summary = document.getElementById('writerSummary');
    const $coverInput = document.getElementById('writerCover');
    const $coverPreview = document.getElementById('writerCoverPreview');
    const $coverImage = document.getElementById('writerCoverImage');
    const $coverClear = document.getElementById('writerCoverClear');
    const $body = document.getElementById('writerBody');
    const $toolbar = document.querySelector('.writer-toolbar');
    const $imageInput = document.getElementById('writerImageInput');
    const $insertImage = document.getElementById('writerInsertImage');

    const topicKey = new URLSearchParams(window.location.search).get('topic');

    let category = null;
    let projectRoot = null;
    let coverFile = null;
    let coverObjectUrl = '';
    let imageFiles = new Map();
    let imageCounter = 0;
    let savedRange = null;
    let saving = false;

    function setStatus(message, isError) {
        $status.textContent = message || '';
        $status.classList.toggle('is-error', Boolean(isError));
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function todayIso() {
        const now = new Date();
        const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
        return local.toISOString().slice(0, 10);
    }

    function slugify(value) {
        return String(value || '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64);
    }

    function buildSlug() {
        const typed = slugify($slug.value);
        if (typed) return typed;
        const fromTitle = slugify($title.value);
        if (fromTitle) return todayIso() + '-' + fromTitle;
        return todayIso() + '-' + Date.now().toString(36);
    }

    function openDb() {
        return new Promise(function (resolve, reject) {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = function () {
                if (!request.result.objectStoreNames.contains(STORE_NAME)) {
                    request.result.createObjectStore(STORE_NAME);
                }
            };
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
        });
    }

    async function readStoredHandle() {
        try {
            const db = await openDb();
            return await new Promise(function (resolve, reject) {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const request = tx.objectStore(STORE_NAME).get(ROOT_KEY);
                request.onsuccess = function () { resolve(request.result || null); };
                request.onerror = function () { reject(request.error); };
            });
        } catch (error) {
            return null;
        }
    }

    async function storeHandle(handle) {
        const db = await openDb();
        await new Promise(function (resolve, reject) {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(handle, ROOT_KEY);
            tx.oncomplete = resolve;
            tx.onerror = function () { reject(tx.error); };
        });
    }

    async function getDirectory(root, path, create) {
        let dir = root;
        const parts = String(path).split('/').filter(Boolean);
        for (const part of parts) {
            dir = await dir.getDirectoryHandle(part, { create: create !== false });
        }
        return dir;
    }

    async function writeFile(dir, name, data) {
        const handle = await dir.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(data);
        await writable.close();
    }

    async function ensurePermission(handle) {
        const options = { mode: 'readwrite' };
        if ((await handle.queryPermission(options)) === 'granted') return true;
        return (await handle.requestPermission(options)) === 'granted';
    }

    async function validateProjectRoot(root) {
        const dataDir = await getDirectory(root, 'assets/data', false);
        await dataDir.getFileHandle('blog.json', { create: false });
    }

    async function pickProjectRoot() {
        if (!window.showDirectoryPicker) {
            throw new Error('当前浏览器不支持写入本地目录，请使用 Chrome 或 Edge。');
        }
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        await validateProjectRoot(handle);
        if (!(await ensurePermission(handle))) {
            throw new Error('未获得目录读写权限，请重试。');
        }
        projectRoot = handle;
        await storeHandle(handle);
        return handle;
    }

    async function connectDirectory() {
        setStatus('');
        try {
            const handle = await pickProjectRoot();
            setStatus('已连接项目目录：' + handle.name);
        } catch (error) {
            if (error && error.name === 'AbortError') return;
            setStatus(error && error.message ? error.message : '连接目录失败', true);
        }
    }

    function rememberSelection() {
        const selection = window.getSelection();
        if (selection && selection.rangeCount) {
            const range = selection.getRangeAt(0);
            if ($body.contains(range.commonAncestorContainer)) savedRange = range.cloneRange();
        }
    }

    function restoreSelection() {
        if (!savedRange) return;
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(savedRange);
    }

    function insertImageFile(file) {
        const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
        const name = 'img-' + Date.now() + '-' + (++imageCounter) + '.' + ext;
        imageFiles.set(name, file);
        const url = URL.createObjectURL(file);
        $body.focus();
        restoreSelection();
        document.execCommand('insertHTML', false, '<p><img src="' + url + '" data-file-name="' + name + '" alt=""></p>');
        rememberSelection();
    }

    function chooseImages(files) {
        const images = Array.from(files || []).filter(function (file) {
            return file && file.type && file.type.indexOf('image/') === 0;
        });
        images.forEach(insertImageFile);
    }

    function setupCover() {
        $coverInput.addEventListener('change', function () {
            const file = $coverInput.files && $coverInput.files[0];
            if (!file) return;
            coverFile = file;
            if (coverObjectUrl) URL.revokeObjectURL(coverObjectUrl);
            coverObjectUrl = URL.createObjectURL(file);
            $coverImage.src = coverObjectUrl;
            $coverPreview.hidden = false;
        });

        $coverClear.addEventListener('click', function () {
            coverFile = null;
            $coverInput.value = '';
            $coverPreview.hidden = true;
            $coverImage.removeAttribute('src');
            if (coverObjectUrl) URL.revokeObjectURL(coverObjectUrl);
            coverObjectUrl = '';
        });
    }

    function setupEditor() {
        document.addEventListener('selectionchange', rememberSelection);

        $toolbar.addEventListener('mousedown', function (event) {
            if (event.target.closest('button')) event.preventDefault();
        });

        $toolbar.addEventListener('click', function (event) {
            const button = event.target.closest('button[data-cmd]');
            if (!button) return;
            $body.focus();
            restoreSelection();
            const command = button.dataset.cmd;
            if (command === 'createLink') {
                const url = window.prompt('输入链接地址（https://…）');
                if (!url) return;
                document.execCommand('createLink', false, url);
            } else if (command === 'formatBlock') {
                document.execCommand('formatBlock', false, button.dataset.value);
            } else {
                document.execCommand(command, false, null);
            }
            rememberSelection();
        });

        $insertImage.addEventListener('click', function () {
            $imageInput.click();
        });

        $imageInput.addEventListener('change', function () {
            chooseImages($imageInput.files);
            $imageInput.value = '';
        });

        $body.addEventListener('paste', function (event) {
            const items = event.clipboardData && event.clipboardData.files;
            if (!items || !items.length) return;
            const images = Array.from(items).filter(function (file) {
                return file.type && file.type.indexOf('image/') === 0;
            });
            if (!images.length) return;
            event.preventDefault();
            images.forEach(insertImageFile);
        });

        $body.addEventListener('dragover', function (event) { event.preventDefault(); });

        $body.addEventListener('drop', function (event) {
            const files = event.dataTransfer && event.dataTransfer.files;
            if (!files || !files.length) return;
            const images = Array.from(files).filter(function (file) {
                return file.type && file.type.indexOf('image/') === 0;
            });
            if (!images.length) return;
            event.preventDefault();
            images.forEach(insertImageFile);
        });
    }

    function serializeBody() {
        const clone = $body.cloneNode(true);
        clone.querySelectorAll('script,style,iframe,object,embed,form,input,button,textarea,link,meta').forEach(function (node) {
            node.remove();
        });
        clone.querySelectorAll('*').forEach(function (element) {
            Array.from(element.attributes).forEach(function (attribute) {
                const name = attribute.name.toLowerCase();
                if (name.indexOf('on') === 0 || name === 'style' || name === 'contenteditable') {
                    element.removeAttribute(attribute.name);
                } else if ((name === 'href' || name === 'src') && /^javascript:/i.test(attribute.value)) {
                    element.removeAttribute(attribute.name);
                }
            });
        });
        clone.querySelectorAll('img').forEach(function (image) {
            const fileName = image.getAttribute('data-file-name');
            image.removeAttribute('data-file-name');
            if (fileName && imageFiles.has(fileName)) {
                image.setAttribute('src', 'images/' + fileName);
            } else if (/^blob:/i.test(image.getAttribute('src') || '')) {
                image.remove();
            }
        });
        return clone.innerHTML.trim();
    }

    function buildArticleHtml(data) {
        const title = escapeHtml(data.title);
        const description = escapeHtml(data.summary);
        const tags = data.tags.map(function (tag) { return '<span>' + escapeHtml(tag) + '</span>'; }).join('');
        const metaDate = '<span>' + escapeHtml(data.date) + '</span>';
        const metaTags = data.tags.length ? '<span>' + escapeHtml(data.tags.join(' · ')) + '</span>' : '';
        const cover = data.coverName
            ? '<img class="article-cover" src="./' + encodeURI(data.coverName) + '" alt="' + escapeHtml(data.title) + '">'
            : '';
        const summary = data.summary ? '<p class="article-summary">' + description + '</p>' : '';

        return [
            '<!DOCTYPE html>',
            '<html lang="zh-CN">',
            '<head>',
            '    <meta charset="UTF-8">',
            '    <meta name="viewport" content="width=device-width, initial-scale=1.0">',
            '    <title>' + title + ' · ' + escapeHtml(data.categoryLabel) + '</title>',
            '    <meta name="description" content="' + description + '">',
            '    <link rel="icon" href="../../../../../assets/Image/192.png">',
            '    <link rel="stylesheet" href="../../../../../assets/css/SubPageStyle.css">',
            '    <link rel="stylesheet" href="../../../../../assets/css/TechBlog.css">',
            '</head>',
            '<body>',
            '    <main class="blog-article-page">',
            '        <div class="article-shell">',
            '            <nav class="article-nav">',
            '                <a class="article-back" href="../../index.html">← 返回' + escapeHtml(data.categoryLabel) + '</a>',
            '            </nav>',
            '            <header class="article-head">',
            '                <p class="article-kicker">' + (data.tags[0] ? escapeHtml(data.tags[0]) : 'ARTICLE') + '</p>',
            '                <h1 class="article-title">' + title + '</h1>',
            '                <div class="article-meta">' + metaDate + metaTags + '</div>',
            '                ' + summary,
            '                ' + cover,
            '            </header>',
            '            <div class="article-body">' + data.content + '</div>',
            '            <div class="article-tags">' + tags + '</div>',
            '        </div>',
            '    </main>',
            '    <script src="../../../../../assets/js/site-footer.js"></script>',
            '</body>',
            '</html>',
            ''
        ].join('\n');
    }

    async function readCardsManifest(topicDir) {
        try {
            const handle = await topicDir.getFileHandle('cards.json', { create: false });
            const file = await handle.getFile();
            const text = await file.text();
            const manifest = JSON.parse(text);
            return manifest && Array.isArray(manifest.cards) ? manifest : { schemaVersion: 1, cards: [] };
        } catch (error) {
            return { schemaVersion: 1, cards: [] };
        }
    }

    async function saveArticle() {
        if (saving) return;
        if (!category) return;
        if (!window.showDirectoryPicker) {
            setStatus('当前浏览器不支持写入本地目录，请使用 Chrome 或 Edge。', true);
            return;
        }

        const title = $title.value.trim();
        if (!title) {
            setStatus('请先填写文章标题。', true);
            $title.focus();
            return;
        }
        if (!$body.textContent.trim() && !$body.querySelector('img')) {
            setStatus('正文还是空的，请先写一点内容。', true);
            $body.focus();
            return;
        }

        saving = true;
        $save.disabled = true;
        setStatus('正在保存…');

        try {
            // 首次保存或权限失效时，必须在用户点击的同一手势内呼起目录选择
            if (!projectRoot) {
                projectRoot = await window.showDirectoryPicker({ mode: 'readwrite' });
                await validateProjectRoot(projectRoot);
                await storeHandle(projectRoot);
            }
            if (!(await ensurePermission(projectRoot))) {
                throw new Error('目录权限已失效，请重新点击“连接项目目录”。');
            }

            const slug = buildSlug();
            $slug.value = slug;
            const tags = $tags.value.split(/[,，]/).map(function (tag) {
                return tag.trim();
            }).filter(Boolean);
            const summary = $summary.value.trim();
            const date = todayIso();

            const topicDir = await getDirectory(projectRoot, category.dir, true);
            const cardsDir = await getDirectory(topicDir, 'cards', true);
            const cardDir = await getDirectory(cardsDir, slug, true);
            const imagesDir = await getDirectory(cardDir, 'images', true);

            try {
                await cardDir.getFileHandle('index.html', { create: false });
                if (!window.confirm('目录 ' + slug + ' 已存在，继续保存会覆盖原文章，是否继续？')) {
                    setStatus('已取消保存。');
                    return;
                }
            } catch (error) {
                // 新目录，正常继续
            }

            let coverName = '';
            if (coverFile) {
                const ext = (coverFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
                coverName = 'cover.' + ext;
                await writeFile(cardDir, coverName, coverFile);
            }

            for (const entry of imageFiles.entries()) {
                const name = entry[0];
                const file = entry[1];
                await writeFile(imagesDir, name, file);
            }

            const content = serializeBody();
            const html = buildArticleHtml({
                title: title,
                summary: summary,
                date: date,
                tags: tags,
                coverName: coverName,
                content: content,
                categoryLabel: category.label
            });
            await writeFile(cardDir, 'index.html', html);

            const manifest = await readCardsManifest(topicDir);
            manifest.schemaVersion = manifest.schemaVersion || 1;
            manifest.cards = manifest.cards.filter(function (card) { return card && card.slug !== slug; });
            manifest.cards.unshift({
                id: slug,
                slug: slug,
                title: title,
                summary: summary,
                date: date,
                tags: tags,
                cover: coverName ? 'cards/' + slug + '/' + coverName : '',
                url: 'cards/' + slug + '/index.html',
                source: 'local'
            });
            await writeFile(topicDir, 'cards.json', JSON.stringify(manifest, null, 2) + '\n');

            const articleUrl = new URL(category.dir + '/cards/' + slug + '/index.html', document.baseURI).href;
            const topicUrl = new URL(category.dir + '/index.html', document.baseURI).href;
            $status.innerHTML = '已保存：<a href="' + articleUrl + '" target="_blank" rel="noopener">打开文章</a> · <a href="' + topicUrl + '">返回主题页</a>';
        } catch (error) {
            if (error && error.name === 'AbortError') {
                setStatus('已取消保存。');
            } else {
                console.error('[ArticleWriter] 保存失败:', error);
                setStatus('保存失败：' + (error && error.message ? error.message : '未知错误'), true);
            }
        } finally {
            saving = false;
            $save.disabled = false;
        }
    }

    function initCategory() {
        if (!topicKey) {
            $loadError.hidden = false;
            $loadError.textContent = '缺少主题参数，请从主题页面的“写文章”进入。';
            return;
        }

        fetch('assets/data/blog.json', { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (manifest) {
                const entries = manifest && Array.isArray(manifest.categories) ? manifest.categories : [];
                const entry = entries.find(function (item) { return item.key === topicKey; });
                if (!entry || !entry.config) throw new Error('未找到可写文章的主题：' + topicKey);
                return fetch(entry.config, { cache: 'no-cache' })
                    .then(function (response) {
                        if (!response.ok) throw new Error('HTTP ' + response.status);
                        return response.json();
                    });
            })
            .then(function (config) {
                category = config;
                if (!category || !category.dir) throw new Error('未找到可写文章的主题：' + topicKey);

                document.title = '写文章 · ' + category.label;
                $topicLabel.textContent = '写文章 · ' + category.label;
                $back.href = category.page || (category.dir + '/index.html');
                $save.disabled = false;

                return readStoredHandle().then(function (handle) {
                    if (handle) {
                        projectRoot = handle;
                        setStatus('已记住项目目录：' + handle.name + '（首次保存时会确认权限）');
                    }
                });
            })
            .catch(function (error) {
                console.error('[ArticleWriter] 加载主题失败:', error);
                category = null;
                $loadError.hidden = false;
                $loadError.textContent = error && error.message ? error.message : '加载主题失败。';
                $save.disabled = true;
            });
    }

    $save.disabled = true;
    setupCover();
    setupEditor();
    $connect.addEventListener('click', connectDirectory);
    $save.addEventListener('click', saveArticle);
    initCategory();
})();