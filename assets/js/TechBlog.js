(function () {
    'use strict';

    const MANIFEST_URL = 'assets/data/blog.json';
    const $blogList = document.getElementById('blogList');
    const $empty = document.getElementById('blogEmpty');
    const $search = document.getElementById('blogCategorySearch');

    // 分类搜索：按卡片文字内容过滤
    function applyCategorySearch() {
        if (!$blogList || !$search) return;
        const keyword = $search.value.trim().toLowerCase();
        $blogList.querySelectorAll('.blog-card').forEach(function (card) {
            const matched = !keyword || card.textContent.toLowerCase().indexOf(keyword) !== -1;
            card.style.display = matched ? '' : 'none';
        });
    }

    if ($search) {
        $search.addEventListener('input', applyCategorySearch);
    }

    function safeExternalUrl(value) {
        if (!value) return '';
        try {
            const url = new URL(value);
            return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
        } catch (error) {
            return '';
        }
    }

    function createVisual(category, className) {
        const visual = document.createElement('span');
        visual.className = className;
        const icon = document.createElement('i');
        icon.className = 'uil ' + (category.icon || 'uil-bookmark');
        icon.setAttribute('aria-hidden', 'true');
        visual.appendChild(icon);
        return visual;
    }

    function linkCategoryCard(card, category) {
        // 有本地主题页时优先跳转主题页，否则回退到外部链接
        if (category.page) {
            card.href = category.page;
            return '查看主题笔记 →';
        }
        const url = safeExternalUrl(category.externalUrl);
        if (url) {
            card.href = url;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            return '打开外部链接 ↗';
        }
        return '外部链接待添加';
    }

    function renderBlogCard(category) {
        const card = document.createElement(category.page || safeExternalUrl(category.externalUrl) ? 'a' : 'article');
        card.className = 'blog-card blog-category-card';
        const actionText = linkCategoryCard(card, category);
        card.appendChild(createVisual(category, 'blog-category-visual'));
        const name = document.createElement('span');
        name.className = 'blog-category-name';
        name.textContent = category.label || '';
        card.appendChild(name);
        const action = document.createElement('span');
        action.className = 'blog-category-action';
        action.textContent = actionText;
        card.appendChild(action);
        return card;
    }

    function appendCards(container, categories, renderCard) {
        container.replaceChildren();
        categories.forEach(function (category) {
            container.appendChild(renderCard(category));
        });
    }

    function showLoadError() {
        if ($empty) $empty.style.display = 'block';
        if ($blogList) $blogList.replaceChildren();
    }

    function loadCategory(entry) {
        return fetch(entry.config, { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            });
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
                throw new Error('博客分类索引为空');
            }
            // 各分类配置独立存放，逐个加载；单个失败不影响其他分类
            return Promise.all(entries.map(function (entry) {
                return loadCategory(entry).catch(function (error) {
                    console.warn('[BlogCategories] 分类配置加载失败:', entry.config, error);
                    return null;
                });
            }));
        })
        .then(function (categories) {
            const visible = categories.filter(Boolean);
            if ($blogList) {
                // 博客页：展示全部分类
                appendCards($blogList, visible, renderBlogCard);
                applyCategorySearch();
            }
            if ($empty) $empty.style.display = visible.length ? 'none' : 'block';
        })
        .catch(function (error) {
            console.error('[BlogCategories] 加载分类失败:', error);
            showLoadError();
        });
})();
