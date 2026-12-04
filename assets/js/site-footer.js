(function () {
    'use strict';

    if (document.querySelector('[data-site-footer]')) return;

    const script = document.currentScript;
    const root = script ? new URL('../../', script.src) : new URL('./', window.location.href);
    const homeUrl = new URL('index.html', root).href;
    const avatarUrl = new URL('assets/Image/Icon/avatar.png', root).href;

    // 样式由脚本注入，页面只需要引入本文件
    if (!document.querySelector('link[data-site-footer-css]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = new URL('assets/css/site-footer.css', root).href;
        link.setAttribute('data-site-footer-css', '');
        document.head.appendChild(link);
    }

    const footer = document.createElement('footer');
    footer.className = 'sf-footer';
    footer.setAttribute('data-site-footer', '');
    footer.innerHTML = [
        '<div class="sf-bar">',
        '  <a class="sf-brand" href="' + homeUrl + '">',
        '    <span class="sf-avatar"><img src="' + avatarUrl + '" alt="陈雨头像"></span>',
        '    <span>CHEN YU<span class="sf-dot">.</span></span>',
        '  </a>',
        '  <p class="sf-motto">生命不息，学习不止</p>',
        '  <p class="sf-copy">© <span class="sf-year">2026</span> 陈雨 · 个人网页</p>',
        '</div>'
    ].join('');

    document.body.appendChild(footer);

    const year = footer.querySelector('.sf-year');
    if (year) year.textContent = String(new Date().getFullYear());
})();