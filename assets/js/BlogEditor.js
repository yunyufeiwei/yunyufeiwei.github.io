(function () {
    'use strict';

    const MANIFEST_URL = 'assets/data/blog.json';
    const form = document.getElementById('categoryLinksForm');
    const status = document.getElementById('linkEditorStatus');
    const saveButton = document.getElementById('btnSaveLinks');
    let items = [];

    form.addEventListener('submit', function (event) {
        event.preventDefault();
    });

    function setStatus(message, isError) {
        status.textContent = message;
        status.classList.toggle('error', Boolean(isError));
    }

    function renderCategories() {
        form.replaceChildren();
        items.forEach(function (item, index) {
            const row = document.createElement('div');
            row.className = 'meta-row';

            const field = document.createElement('div');
            field.className = 'meta-field';

            const label = document.createElement('label');
            label.htmlFor = 'categoryUrl' + index;
            label.textContent = item.data.label;

            const input = document.createElement('input');
            input.type = 'url';
            input.id = label.htmlFor;
            input.name = item.data.key;
            input.placeholder = 'https://example.com';
            input.value = item.data.externalUrl || '';
            input.autocomplete = 'url';

            field.append(label, input);
            row.appendChild(field);
            form.appendChild(row);
        });
    }

    function validateUrl(value) {
        if (!value) return true;
        try {
            const url = new URL(value);
            return url.protocol === 'http:' || url.protocol === 'https:';
        } catch (error) {
            return false;
        }
    }

    function loadConfig(entry) {
        return fetch(entry.config, { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (data) {
                return { entry: entry, data: data };
            });
    }

    async function getDirectory(root, path, create) {
        let dir = root;
        const parts = String(path).split('/').filter(Boolean);
        for (const part of parts) {
            dir = await dir.getDirectoryHandle(part, { create: Boolean(create) });
        }
        return dir;
    }

    async function saveConfigs() {
        for (let index = 0; index < items.length; index++) {
            const input = form.elements[index];
            const value = input.value.trim();
            if (!validateUrl(value)) {
                setStatus('“' + items[index].data.label + '”的链接无效，请填写有效的 HTTP 或 HTTPS 地址。', true);
                input.focus();
                return;
            }
        }

        if (!window.showDirectoryPicker) {
            setStatus('当前浏览器不支持写入本地目录，请使用 Chrome 或 Edge。', true);
            return;
        }

        try {
            const root = await window.showDirectoryPicker({ mode: 'readwrite' });
            // 校验选择的是项目根目录
            const dataDir = await getDirectory(root, 'assets/data', false);
            await dataDir.getFileHandle('blog.json', { create: false });

            for (let index = 0; index < items.length; index++) {
                const item = items[index];
                item.data.externalUrl = form.elements[index].value.trim();
                const parts = item.entry.config.split('/');
                const fileName = parts.pop();
                const dir = await getDirectory(root, parts.join('/'), true);
                const fileHandle = await dir.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(JSON.stringify(item.data, null, 2) + '\n');
                await writable.close();
            }

            setStatus('已写入 ' + items.length + ' 个分类配置。');
        } catch (error) {
            if (error && error.name === 'AbortError') return;
            console.error('[BlogLinkEditor] 保存失败:', error);
            setStatus('保存失败：' + (error && error.message ? error.message : '未知错误'), true);
        }
    }

    fetch(MANIFEST_URL, { cache: 'no-cache' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(function (manifest) {
            const entries = manifest && Array.isArray(manifest.categories)
                ? manifest.categories.filter(function (entry) { return entry && entry.config; })
                : [];
            if (!entries.length) {
                throw new Error('分类索引为空，请检查 assets/data/blog.json');
            }
            return Promise.all(entries.map(loadConfig));
        })
        .then(function (loaded) {
            items = loaded;
            renderCategories();
            saveButton.addEventListener('click', saveConfigs);
        })
        .catch(function (error) {
            console.error('[BlogLinkEditor] 加载分类配置失败:', error);
            setStatus('加载分类配置失败，请检查 assets/data/blog.json。', true);
            saveButton.disabled = true;
        });
})();