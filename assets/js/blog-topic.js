(function () {
    'use strict';

    const CONFIG_URL = new URL('blog.json', window.location.href).href;
    const PAGE_SIZE = 12;
    const $list = document.getElementById('blogTopicList');
    const $empty = document.getElementById('blogTopicEmpty');
    const $filters = document.getElementById('blogTopicFilters');
    const $search = document.getElementById('blogTopicSearch');
    const $more = document.getElementById('blogTopicMore');
    // 工具卡片与文章卡片共用同一个 4 列网格，横向排满 4 个后才换行
    const toolCards = Array.prototype.slice.call(
        document.querySelectorAll('.blog-tool-section .blog-tool-card')
    );
    // 工具卡片插入到第几张文章卡片之后，默认 0 表示排在最前
    const toolInsertIndex = Number.isFinite(window.BLOG_TOOL_INDEX)
        ? Math.max(0, Math.floor(window.BLOG_TOOL_INDEX))
        : 0;

    let allArticles = [];
    let activeFilter = '';
    let visibleCount = PAGE_SIZE;

    function safeExternalUrl(value) {
        if (!value) return '';
        try {
            const url = new URL(value);
            return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
        } catch (error) {
            return '';
        }
    }

    function createTag(text, className) {
        const tag = document.createElement('span');
        tag.className = className;
        tag.textContent = text;
        return tag;
    }

    function renderArticle(article) {
        const url = article.url || '';
        const card = document.createElement(url ? 'a' : 'article');
        card.className = 'blog-card blog-topic-card' + (article.local ? ' is-local' : '');
        if (url) {
            card.href = url;
            if (!article.local) {
                card.target = '_blank';
                card.rel = 'noopener noreferrer';
            }
        }

        if (article.cover) {
            const cover = document.createElement('span');
            cover.className = 'blog-card-cover';
            const image = document.createElement('img');
            image.src = article.cover;
            image.alt = article.title || '';
            image.loading = 'lazy';
            cover.append(image);
            card.append(cover);
        }

        const meta = document.createElement('div');
        meta.className = 'blog-card-meta';
        const tags = Array.isArray(article.tags) ? article.tags.filter(Boolean) : [];
        meta.append(createTag(tags[0] || '笔记', 'blog-card-tag'));
        if (article.date) {
            meta.append(createTag(article.date, 'blog-card-date'));
        }
        card.append(meta);

        const title = document.createElement('h2');
        title.className = 'blog-card-title';
        title.textContent = article.title || '未命名笔记';
        card.append(title);

        if (article.summary) {
            const summary = document.createElement('p');
            summary.className = 'blog-card-desc';
            summary.textContent = article.summary;
            card.append(summary);
        }

        const footer = document.createElement('div');
        footer.className = 'blog-card-footer';
        const tagList = document.createElement('span');
        tagList.className = 'blog-card-tags';
        tags.forEach(function (tag) {
            tagList.append(createTag(tag, 'blog-card-tag-item'));
        });
        const link = document.createElement('span');
        link.className = 'blog-card-link';
        link.textContent = url ? (article.local ? '阅读全文 →' : '打开笔记 ↗') : '内容待补充';
        footer.append(tagList, link);
        card.append(footer);
        return card;
    }

    function showEmpty(message) {
        if ($list) $list.replaceChildren();
        if ($empty) {
            $empty.hidden = false;
            const text = $empty.querySelector('p');
            if (text && message) text.textContent = message;
        }
        if ($more) $more.hidden = true;
    }

    function applyCategory(category) {
        document.title = (category.label || '技术博客') + ' · 技术博客';
    }

    // 分类项 = blog.json 配置的分类 + 所有卡片标签
    function collectFilters(category) {
        const seen = [];
        const configured = Array.isArray(category.filters) ? category.filters : [];
        configured.forEach(function (tag) {
            if (tag && seen.indexOf(tag) === -1) seen.push(tag);
        });
        allArticles.forEach(function (article) {
            const tags = Array.isArray(article.tags) ? article.tags : [];
            tags.forEach(function (tag) {
                if (tag && seen.indexOf(tag) === -1) seen.push(tag);
            });
        });
        return seen;
    }

    function renderFilters(filters) {
        if (!$filters) return;
        $filters.replaceChildren();
        ['全部'].concat(filters).forEach(function (label, index) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'blog-topic-filter' + (index === 0 ? ' is-active' : '');
            chip.textContent = label;
            chip.dataset.filter = index === 0 ? '' : label;
            $filters.appendChild(chip);
        });
    }

    function matchFilter(article) {
        if (!activeFilter) return true;
        const tags = Array.isArray(article.tags) ? article.tags : [];
        return tags.indexOf(activeFilter) !== -1 || article.title === activeFilter;
    }

    function matchKeyword(article) {
        const keyword = $search ? $search.value.trim().toLowerCase() : '';
        if (!keyword) return true;
        const tags = Array.isArray(article.tags) ? article.tags : [];
        const text = [article.title, article.summary, tags.join(' ')].filter(Boolean).join(' ').toLowerCase();
        return text.indexOf(keyword) !== -1;
    }

    function updateMoreButton(total) {
        if (!$more) return;
        $more.hidden = total <= visibleCount;
    }

    function renderVisible() {
        const filtered = allArticles.filter(function (article) {
            return matchFilter(article) && matchKeyword(article);
        });
        if (!filtered.length) {
            showEmpty('没有找到匹配的卡片。');
            return;
        }
        if ($empty) $empty.hidden = true;
        const cards = filtered.slice(0, visibleCount).map(renderArticle);
        const ordered = toolInsertIndex > 0
            ? cards.slice(0, toolInsertIndex).concat(toolCards, cards.slice(toolInsertIndex))
            : toolCards.concat(cards);
        if ($list) $list.replaceChildren.apply($list, ordered);
        updateMoreButton(filtered.length);
    }

    function resetAndRender() {
        visibleCount = PAGE_SIZE;
        renderVisible();
    }

    if ($filters) {
        $filters.addEventListener('click', function (event) {
            const chip = event.target.closest('.blog-topic-filter');
            if (!chip) return;
            activeFilter = chip.dataset.filter || '';
            $filters.querySelectorAll('.blog-topic-filter').forEach(function (item) {
                item.classList.toggle('is-active', item === chip);
            });
            resetAndRender();
        });
    }

    if ($search) {
        $search.addEventListener('input', resetAndRender);
    }

    if ($more) {
        $more.addEventListener('click', function () {
            visibleCount += PAGE_SIZE;
            renderVisible();
        });
    }

    function loadLocalCards() {
        const url = new URL('cards.json', window.location.href);
        return fetch(url, { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (manifest) {
                const cards = manifest && Array.isArray(manifest.cards) ? manifest.cards : [];
                return cards
                    .filter(function (card) { return card && card.url; })
                    .map(function (card) {
                        return {
                            title: card.title || '未命名笔记',
                            summary: card.summary || '',
                            date: card.date || '',
                            tags: Array.isArray(card.tags) ? card.tags : [],
                            cover: card.cover ? new URL(card.cover, window.location.href).href : '',
                            url: new URL(card.url, window.location.href).href,
                            local: true
                        };
                    });
            })
            .catch(function (error) {
                // 本地清单不存在时静默降级为只显示飞书卡片
                console.warn('[BlogTopic] 未加载本地卡片清单:', error);
                return [];
            });
    }

    fetch(CONFIG_URL, { cache: 'no-cache' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(function (category) {
            if (!category || !category.key) {
                throw new Error('主题配置缺少 key');
            }
            applyCategory(category);

            const externalArticles = Array.isArray(category.articles) ? category.articles.slice() : [];
            // 兼容只有外链、尚无文章列表的分类
            if (!externalArticles.length && category.externalUrl) {
                externalArticles.push({
                    title: category.label + '知识库',
                    summary: category.description || '',
                    date: '持续更新',
                    tags: [category.label],
                    url: category.externalUrl
                });
            }

            return loadLocalCards().then(function (localArticles) {
                allArticles = localArticles.concat(externalArticles.map(function (article) {
                    return {
                        title: article.title || '未命名笔记',
                        summary: article.summary || '',
                        date: article.date || '',
                        tags: Array.isArray(article.tags) ? article.tags : [],
                        cover: article.cover || '',
                        url: safeExternalUrl(article.url),
                        local: false
                    };
                }));

                // 本地文章按日期在前，外链“持续更新”等无法解析的日期排后
                allArticles.sort(function (a, b) {
                    const timeA = Date.parse(a.date);
                    const timeB = Date.parse(b.date);
                    return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
                });

                renderFilters(collectFilters(category));

                if (!allArticles.length) {
                    showEmpty('该主题的文章正在整理中。');
                    return;
                }

                resetAndRender();
            });
        })
        .catch(function (error) {
            console.error('[BlogTopic] 加载主题失败:', error);
            showEmpty('主题内容加载失败，请稍后重试。');
        });
})();