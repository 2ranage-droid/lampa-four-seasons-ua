(function () {
    'use strict';

    if (window.ukr_four_seasons_ua_loaded) return;
    window.ukr_four_seasons_ua_loaded = true;

    var STORAGE_KEYS = {
        mode: 'ukr_four_seasons_ua_mode',
        motion: 'ukr_four_seasons_ua_motion',
        hideOnPlayer: 'ukr_four_seasons_ua_hide_player'
    };

    var BASE_URL = 'https://cdn.jsdelivr.net/gh/2ranage-droid/lampa-four-seasons-ua@main/';

    var CONFIG = {
        // 'auto' | 'winter' | 'spring' | 'summer' | 'autumn' | 'off'
        mode: 'auto',
        // true = рухомі елементи й частинки працюють, false = зупинені
        motionEnabled: true,
        // Ховати фон, частинки та обертовий елемент під час роботи плеєра
        hideOnPlayer: true,
        // Загальна прозорість фону (може перевизначатися в конкретному сезоні)
        bgOpacity: 0.38,
        // Кількість частинок на екрані
        particleCount: 50,
        // Тривалість одного повного оберту рухомого елемента (секунди)
        spinDurationSec: 36,
        // Іконка пункту меню (зберігаємо для сумісності/резерву, в меню використовуємо SVG як у UAFresh)
        menuIconUrl: BASE_URL + 'icon-4ua.png',
        menuIconSizePx: 28,
        seasons: {
            winter: {
                bgUrl: BASE_URL + 'bg-winter.webp',
                fallbackBgUrl: BASE_URL + 'bg-winter.jpg',
                spinUrl: BASE_URL + 'spin-winter.png',
                bgOpacity: 0.38,
                spinSizePx: 140
            },
            spring: {
                bgUrl: BASE_URL + 'bg-spring.webp',
                fallbackBgUrl: BASE_URL + 'bg-spring.jpg',
                spinUrl: BASE_URL + 'spin-spring.png',
                bgOpacity: 0.38,
                spinSizePx: 140
            },
            summer: {
                bgUrl: BASE_URL + 'bg-summer.webp',
                fallbackBgUrl: BASE_URL + 'bg-summer.jpg',
                spinUrl: BASE_URL + 'spin-summer.png',
                bgOpacity: 0.38,
                spinSizePx: 140
            },
            autumn: {
                bgUrl: BASE_URL + 'bg-autumn.webp',
                fallbackBgUrl: BASE_URL + 'bg-autumn.jpg',
                spinUrl: BASE_URL + 'spin-autumn.png',
                bgOpacity: 0.38,
                spinSizePx: 140
            }
        }
    };

    var STATE = {
        activeSeason: null,
        isPlayerActive: false,
        rafId: null,
        items: [],
        canvas: null,
        ctx: null,
        bgEl: null,
        spinWrap: null,
        spinImg: null,
        settingsRegistered: false,
        menuObserver: null,
        menuPollTimer: null
    };

    function storageGet(key, fallback) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                var val = Lampa.Storage.get(key);
                if (val !== undefined && val !== null && val !== '') return val;
            }
        } catch (e) {}
        return fallback;
    }

    function storageSet(key, val) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(key, val);
            }
        } catch (e) {}
    }

    function getMode() {
        return storageGet(STORAGE_KEYS.mode, CONFIG.mode);
    }

    function isMotionEnabled() {
        var stored = storageGet(STORAGE_KEYS.motion, CONFIG.motionEnabled ? 'on' : 'off');
        return stored === true || stored === 'on' || stored === 'true';
    }

    function shouldHideOnPlayer() {
        var stored = storageGet(STORAGE_KEYS.hideOnPlayer, CONFIG.hideOnPlayer ? 'true' : 'false');
        return stored === true || stored === 'true' || stored === 'on';
    }

    function setSeasonMode(newMode) {
        CONFIG.mode = newMode;
        storageSet(STORAGE_KEYS.mode, newMode);
        applySeasonState();
    }

    function setMotionEnabled(enabled) {
        var boolVal = Boolean(enabled);
        CONFIG.motionEnabled = boolVal;
        storageSet(STORAGE_KEYS.motion, boolVal ? 'on' : 'off');
        applySeasonState();
    }

    window.ukrSeasonsSetMode = setSeasonMode;
    window.ukrSeasonsSetMotion = setMotionEnabled;

    function detectSeasonByDate(date) {
        var m = date.getMonth() + 1;
        if (m === 12 || m === 1 || m === 2) return 'winter';
        if (m >= 3 && m <= 5) return 'spring';
        if (m >= 6 && m <= 8) return 'summer';
        return 'autumn';
    }

    function resolveActiveSeason() {
        var mode = getMode();
        if (mode === 'off') return null;
        if (CONFIG.seasons[mode]) return mode;
        return detectSeasonByDate(new Date());
    }

    function getMenuIconHtml() {
        return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/>' +
            '<path d="M12 3V21M3 12H21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
            '<circle cx="12" cy="12" r="2.5" fill="currentColor"/>' +
        '</svg>';
    }

    function createMenuBadgeEl() {
        var sz = CONFIG.menuIconSizePx || 24;
        var svgNS = 'http://www.w3.org/2000/svg';

        var wrap = document.createElement('span');
        wrap.className = 'ukr-seasons-menu-badge';
        wrap.style.display = 'inline-flex';
        wrap.style.alignItems = 'center';
        wrap.style.justifyContent = 'center';
        wrap.style.width = sz + 'px';
        wrap.style.height = sz + 'px';
        wrap.style.marginRight = '10px';
        wrap.style.flexShrink = '0';
        wrap.style.verticalAlign = 'middle';

        var svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('width', String(sz));
        svg.setAttribute('height', String(sz));
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.display = 'block';

        var circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', '12');
        circle.setAttribute('cy', '12');
        circle.setAttribute('r', '9');
        circle.setAttribute('stroke', 'currentColor');
        circle.setAttribute('stroke-width', '2');

        var cross = document.createElementNS(svgNS, 'path');
        cross.setAttribute('d', 'M12 3V21M3 12H21');
        cross.setAttribute('stroke', 'currentColor');
        cross.setAttribute('stroke-width', '1.6');
        cross.setAttribute('stroke-linecap', 'round');

        var dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', '12');
        dot.setAttribute('cy', '12');
        dot.setAttribute('r', '2.5');
        dot.setAttribute('fill', 'currentColor');

        svg.appendChild(circle);
        svg.appendChild(cross);
        svg.appendChild(dot);
        wrap.appendChild(svg);

        return wrap;
    }

    function cleanUndefinedNodes(root) {
        if (!root) return null;
        var targetNode = null;

        function walk(node) {
            if (!node) return;
            if (node.nodeType === 3) {
                if (node.nodeValue && node.nodeValue.indexOf('undefined') !== -1) {
                    node.nodeValue = node.nodeValue.replace(/undefined/g, '').trim();
                    if (!targetNode && node.parentNode) {
                        targetNode = node.parentNode;
                    }
                }
                return;
            }
            if (node.nodeType === 1) {
                var txt = (node.textContent || '').trim();
                if (txt === 'undefined') {
                    node.textContent = '';
                    if (!targetNode) {
                        targetNode = node;
                    }
                    return;
                }
                for (var i = 0; i < node.childNodes.length; i++) {
                    walk(node.childNodes[i]);
                }
            }
        }

        walk(root);
        return targetNode;
    }

    function fixMenuUndefinedIcon() {
        try {
            if (!document.body) return;
            var all = document.body.querySelectorAll('div, li, a, span');
            for (var i = 0; i < all.length; i++) {
                var el = all[i];
                var txt = (el.textContent || '').trim();
                if (txt.indexOf('Чотири сезони України') !== -1 && txt.length < 150) {
                    var row = el;
                    while (row.parentElement && row.parentElement !== document.body && (row.parentElement.textContent || '').trim().length < 220) {
                        row = row.parentElement;
                    }

                    var undefinedHost = cleanUndefinedNodes(row);

                    if (!row.querySelector('.ukr-seasons-menu-badge')) {
                        var badge = createMenuBadgeEl();
                        if (undefinedHost && undefinedHost !== row && undefinedHost.parentNode) {
                            undefinedHost.innerHTML = '';
                            undefinedHost.appendChild(badge);
                        } else if (el.parentNode) {
                            el.parentNode.insertBefore(badge, el);
                        }
                    }
                }
            }
        } catch (e) {}
    }

    function watchMenuForUndefined() {
        fixMenuUndefinedIcon();

        if (!STATE.menuObserver && typeof MutationObserver !== 'undefined' && document.body) {
            try {
                STATE.menuObserver = new MutationObserver(function () {
                    fixMenuUndefinedIcon();
                });
                STATE.menuObserver.observe(document.body, {
                    childList: true,
                    subtree: true,
                    characterData: true
                });
            } catch (e) {}
        }

        if (!STATE.menuPollTimer) {
            var ticks = 0;
            STATE.menuPollTimer = setInterval(function () {
                fixMenuUndefinedIcon();
                ticks++;
                if (ticks >= 30) {
                    clearInterval(STATE.menuPollTimer);
                    STATE.menuPollTimer = null;
                }
            }, 400);
        }

        document.addEventListener('keydown', function () {
            setTimeout(fixMenuUndefinedIcon, 60);
        });
        document.addEventListener('click', function () {
            setTimeout(fixMenuUndefinedIcon, 60);
        });

        if (window.Lampa && Lampa.Listener) {
            try {
                Lampa.Listener.follow('activity', function () {
                    setTimeout(fixMenuUndefinedIcon, 80);
                });
            } catch (e) {}
        }
    }

    function injectStyles() {
        var oldStyle = document.getElementById('ukr-four-seasons-ua-style');
        if (oldStyle && oldStyle.parentNode) {
            oldStyle.parentNode.removeChild(oldStyle);
        }

        var css = [
            '#ukr-season-bg{',
                'position:fixed;top:0;left:0;right:0;bottom:0;',
                'width:100%;height:100%;',
                'background-position:center center;',
                'background-size:cover;',
                'background-repeat:no-repeat;',
                'pointer-events:none;',
                'z-index:1;',
                'opacity:0;',
                'transition:opacity 0.45s ease;',
            '}',
            '#ukr-season-fx{',
                'position:fixed;top:0;left:0;right:0;bottom:0;',
                'width:100%;height:100%;',
                'pointer-events:none;',
                'z-index:2;',
            '}',
            '#ukr-season-spin-wrap{',
                'position:fixed;top:5%;right:5%;',
                'pointer-events:none;',
                'z-index:2;',
                'display:none;',
                'transform-origin:50% 50%;',
                'animation:ukrSpinRotate ' + CONFIG.spinDurationSec + 's linear infinite;',
            '}',
            '#ukr-season-spin-wrap.is-paused{',
                'animation-play-state:paused;',
            '}',
            '#ukr-season-spin-img{',
                'width:100%;height:100%;',
                'object-fit:contain;',
                'display:block;',
            '}',
            '@keyframes ukrSpinRotate{',
                '0%{transform:rotate(0deg);}',
                '100%{transform:rotate(360deg);}',
            '}'
        ].join('');

        var style = document.createElement('style');
        style.id = 'ukr-four-seasons-ua-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(css));
        (document.head || document.documentElement).appendChild(style);
    }

    function setBackgroundWithFallback(bgEl, primaryUrl, fallbackUrl, opacity) {
        if (!primaryUrl && !fallbackUrl) {
            bgEl.style.backgroundImage = 'none';
            bgEl.style.opacity = '0';
            return;
        }

        var urlToTry = primaryUrl || fallbackUrl;
        var img = new Image();
        img.onload = function () {
            bgEl.style.backgroundImage = 'url("' + urlToTry + '")';
            bgEl.style.opacity = String(opacity);
        };
        img.onerror = function () {
            if (fallbackUrl && urlToTry !== fallbackUrl) {
                var fbImg = new Image();
                fbImg.onload = function () {
                    bgEl.style.backgroundImage = 'url("' + fallbackUrl + '")';
                    bgEl.style.opacity = String(opacity);
                };
                fbImg.onerror = function () {
                    bgEl.style.backgroundImage = 'none';
                    bgEl.style.opacity = '0';
                };
                fbImg.src = fallbackUrl;
            } else {
                bgEl.style.backgroundImage = 'none';
                bgEl.style.opacity = '0';
            }
        };
        img.src = urlToTry;
    }

    function createParticle(season, w, h, randomY) {
        var r = Math.random();
        var scale = r < 0.35 ? 0.65 : (r < 0.75 ? 1.0 : 1.4);

        if (season === 'winter') {
            var isCrystal = scale >= 1.0;
            return {
                x: Math.random() * w,
                y: randomY ? Math.random() * h : -14,
                size: isCrystal ? (5.5 + Math.random() * 4.2) * (scale === 1.4 ? 1.25 : 1.0) : (1.8 + Math.random() * 1.6),
                vy: (0.55 + Math.random() * 0.72) * (1.14 - scale * 0.12),
                vx: -0.25 + Math.random() * 0.5,
                phase: Math.random() * Math.PI * 2,
                phaseSpeed: 0.016 + Math.random() * 0.014,
                swayAmp: isCrystal ? (0.75 + Math.random() * 0.65) : (0.55 + Math.random() * 0.5),
                angle: Math.random() * Math.PI * 2,
                vAngle: isCrystal ? (-0.016 + Math.random() * 0.032) : 0,
                flipPhase: Math.random() * Math.PI * 2,
                flipSpeed: 0,
                isCrystal: isCrystal,
                color: 'rgba(245, 250, 255, ' + (isCrystal ? (0.58 + Math.random() * 0.32) : (0.42 + Math.random() * 0.42)).toFixed(2) + ')'
            };
        }

        if (season === 'spring') {
            var springPalette = [
                'rgba(255, 214, 226, 0.86)',
                'rgba(255, 244, 248, 0.90)',
                'rgba(248, 187, 208, 0.82)'
            ];
            return {
                x: Math.random() * w,
                y: randomY ? Math.random() * h : -16,
                size: (4.8 + Math.random() * 3.0) * scale,
                vy: (0.5 + Math.random() * 0.52) * (1.12 - scale * 0.12),
                vx: 0.16 + Math.random() * 0.42,
                phase: Math.random() * Math.PI * 2,
                phaseSpeed: 0.015 + Math.random() * 0.013,
                swayAmp: 0.85 + Math.random() * 0.65,
                angle: Math.random() * Math.PI * 2,
                vAngle: (-0.016 + Math.random() * 0.032),
                flipPhase: Math.random() * Math.PI * 2,
                flipSpeed: 0.026 + Math.random() * 0.024,
                color: springPalette[Math.floor(Math.random() * springPalette.length)]
            };
        }

        if (season === 'summer') {
            var summerPalette = [
                'rgba(214, 36, 68, 0.86)',
                'rgba(244, 98, 128, 0.82)',
                'rgba(178, 22, 52, 0.88)'
            ];
            return {
                x: Math.random() * w,
                y: randomY ? Math.random() * h : -16,
                size: (5.2 + Math.random() * 3.6) * scale,
                vy: (0.55 + Math.random() * 0.58) * (1.12 - scale * 0.12),
                vx: -0.3 + Math.random() * 0.6,
                phase: Math.random() * Math.PI * 2,
                phaseSpeed: 0.016 + Math.random() * 0.014,
                swayAmp: 0.9 + Math.random() * 0.7,
                angle: Math.random() * Math.PI * 2,
                vAngle: (-0.018 + Math.random() * 0.036),
                flipPhase: Math.random() * Math.PI * 2,
                flipSpeed: 0.03 + Math.random() * 0.026,
                color: summerPalette[Math.floor(Math.random() * summerPalette.length)]
            };
        }

        var autumnPalette = [
            'rgba(235, 112, 24, 0.88)',
            'rgba(245, 176, 26, 0.88)',
            'rgba(196, 52, 26, 0.86)',
            'rgba(218, 132, 32, 0.84)'
        ];
        return {
            x: Math.random() * w,
            y: randomY ? Math.random() * h : -20,
            size: (6.2 + Math.random() * 4.2) * scale,
            vy: (0.58 + Math.random() * 0.68) * (1.1 - scale * 0.1),
            vx: 0.18 + Math.random() * 0.5,
            phase: Math.random() * Math.PI * 2,
            phaseSpeed: 0.015 + Math.random() * 0.014,
            swayAmp: 0.95 + Math.random() * 0.75,
            angle: Math.random() * Math.PI * 2,
            vAngle: (-0.02 + Math.random() * 0.04),
            flipPhase: Math.random() * Math.PI * 2,
            flipSpeed: 0.028 + Math.random() * 0.028,
            color: autumnPalette[Math.floor(Math.random() * autumnPalette.length)]
        };
    }

    function drawLeaf(ctx, p, flipScale, shine) {
        ctx.save();
        ctx.scale(1, flipScale);

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.bezierCurveTo(p.size * 0.95, -p.size * 0.45, p.size * 0.85, p.size * 0.55, 0, p.size);
        ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.55, -p.size * 0.95, -p.size * 0.45, 0, -p.size);
        ctx.closePath();
        ctx.fill();

        if (Math.abs(flipScale) > 0.25) {
            ctx.strokeStyle = shine > 0 ? 'rgba(255, 245, 210, 0.28)' : 'rgba(60, 20, 5, 0.22)';
            ctx.lineWidth = Math.max(0.7, p.size * 0.08);
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.8);
            ctx.lineTo(0, p.size * 0.85);
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawPetal(ctx, p, flipScale, shine) {
        ctx.save();
        ctx.scale(1, flipScale);

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.55, p.size * 0.75, p.size * 0.65, 0, p.size);
        ctx.bezierCurveTo(-p.size * 0.75, p.size * 0.65, -p.size * 0.85, -p.size * 0.55, 0, -p.size);
        ctx.closePath();
        ctx.fill();

        if (shine > 0.35 && Math.abs(flipScale) > 0.3) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.beginPath();
            ctx.ellipse(-p.size * 0.15, -p.size * 0.15, p.size * 0.22, p.size * 0.45, -0.3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    function drawSnowflake(ctx, p) {
        if (!p.isCrystal) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fill();
            return;
        }

        ctx.save();
        ctx.rotate(p.angle);
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(0.9, p.size * 0.14);

        var r = p.size;
        var branchDist = r * 0.58;
        var branchLen = r * 0.32;

        for (var i = 0; i < 6; i++) {
            ctx.save();
            ctx.rotate((Math.PI / 3) * i);

            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, -branchDist);
            ctx.lineTo(branchLen * 0.75, -branchDist - branchLen * 0.65);
            ctx.moveTo(0, -branchDist);
            ctx.lineTo(-branchLen * 0.75, -branchDist - branchLen * 0.65);
            ctx.stroke();

            ctx.restore();
        }

        ctx.restore();
    }

    function drawParticle(ctx, season, p) {
        ctx.save();
        ctx.translate(p.x, p.y);

        if (season === 'winter') {
            drawSnowflake(ctx, p);
            ctx.restore();
            return;
        }

        ctx.rotate(p.angle);

        var rawCos = Math.cos(p.flipPhase);
        var sign = rawCos >= 0 ? 1 : -1;
        var flipScale = sign * (0.18 + Math.abs(rawCos) * 0.82);
        var shine = Math.sin(p.flipPhase);

        if (season === 'autumn') {
            drawLeaf(ctx, p, flipScale, shine);
        } else {
            drawPetal(ctx, p, flipScale, shine);
        }

        ctx.restore();
    }

    function renderStaticParticles() {
        if (!STATE.ctx || !STATE.canvas || !STATE.activeSeason) return;
        var w = STATE.canvas.width;
        var h = STATE.canvas.height;
        STATE.ctx.clearRect(0, 0, w, h);
        for (var i = 0; i < STATE.items.length; i++) {
            drawParticle(STATE.ctx, STATE.activeSeason, STATE.items[i]);
        }
    }

    function resizeCanvas() {
        if (!STATE.canvas) return;
        STATE.canvas.width = window.innerWidth || document.documentElement.clientWidth || 1280;
        STATE.canvas.height = window.innerHeight || document.documentElement.clientHeight || 720;
        if (!isMotionEnabled() && STATE.activeSeason) {
            renderStaticParticles();
        }
    }

    function rebuildParticles(season) {
        STATE.items = [];
        if (!season || !STATE.canvas) return;
        for (var i = 0; i < CONFIG.particleCount; i++) {
            STATE.items.push(createParticle(season, STATE.canvas.width, STATE.canvas.height, true));
        }
        renderStaticParticles();
    }

    function stopLoop() {
        if (STATE.rafId) {
            cancelAnimationFrame(STATE.rafId);
            STATE.rafId = null;
        }
    }

    function canAnimate() {
        var hiddenByPlayer = Boolean(shouldHideOnPlayer() && STATE.isPlayerActive);
        return Boolean(STATE.activeSeason && !hiddenByPlayer && !document.hidden && isMotionEnabled());
    }

    function startLoop() {
        stopLoop();
        if (!canAnimate() || !STATE.ctx || !STATE.canvas) return;

        function loop() {
            if (!canAnimate()) {
                STATE.rafId = null;
                return;
            }

            var w = STATE.canvas.width;
            var h = STATE.canvas.height;
            STATE.ctx.clearRect(0, 0, w, h);

            for (var i = 0; i < STATE.items.length; i++) {
                var p = STATE.items[i];
                p.phase += p.phaseSpeed;
                p.flipPhase += p.flipSpeed;

                var leafWave = Math.sin(p.phase) * p.swayAmp + Math.sin(p.phase * 0.5) * (p.swayAmp * 0.35);
                var flutterBoost = 0;

                if (STATE.activeSeason === 'winter') {
                    flutterBoost = -Math.abs(Math.cos(p.phase)) * 0.14;
                    p.x += p.vx + leafWave;
                    p.y += Math.max(0.22, p.vy + flutterBoost);
                    p.angle += p.vAngle + Math.cos(p.phase) * 0.006;
                } else {
                    var turnSlowdown = -Math.abs(Math.cos(p.phase)) * 0.14;
                    var flipFlutter = Math.sin(p.flipPhase * 2) * 0.06;
                    flutterBoost = turnSlowdown + flipFlutter;

                    p.x += p.vx + leafWave;
                    p.y += Math.max(0.22, p.vy + flutterBoost);
                    p.angle += p.vAngle + Math.cos(p.phase) * 0.005;
                }

                drawParticle(STATE.ctx, STATE.activeSeason, p);

                if (p.y > h + 35 || p.x < -50 || p.x > w + 50) {
                    STATE.items[i] = createParticle(STATE.activeSeason, w, h, false);
                }
            }

            STATE.rafId = requestAnimationFrame(loop);
        }

        STATE.rafId = requestAnimationFrame(loop);
    }

    function applySeasonState() {
        if (!document.body) return;

        var season = resolveActiveSeason();
        var hiddenByPlayer = Boolean(shouldHideOnPlayer() && STATE.isPlayerActive);
        var motionActive = isMotionEnabled();

        if (!STATE.bgEl) {
            STATE.bgEl = document.getElementById('ukr-season-bg') || document.createElement('div');
            STATE.bgEl.id = 'ukr-season-bg';
            if (!STATE.bgEl.parentNode) {
                document.body.insertBefore(STATE.bgEl, document.body.firstChild);
            }
        }

        if (!STATE.spinWrap) {
            STATE.spinWrap = document.getElementById('ukr-season-spin-wrap') || document.createElement('div');
            STATE.spinWrap.id = 'ukr-season-spin-wrap';
            STATE.spinImg = document.getElementById('ukr-season-spin-img') || document.createElement('img');
            STATE.spinImg.id = 'ukr-season-spin-img';
            STATE.spinImg.alt = '';
            if (!STATE.spinImg.parentNode) {
                STATE.spinWrap.appendChild(STATE.spinImg);
            }
            if (!STATE.spinWrap.parentNode) {
                document.body.appendChild(STATE.spinWrap);
            }
        }

        if (!STATE.canvas) {
            STATE.canvas = document.getElementById('ukr-season-fx') || document.createElement('canvas');
            STATE.canvas.id = 'ukr-season-fx';
            if (!STATE.canvas.parentNode) {
                document.body.appendChild(STATE.canvas);
            }
            STATE.ctx = STATE.canvas.getContext('2d');
            resizeCanvas();
        }

        if (!season || hiddenByPlayer) {
            STATE.bgEl.style.opacity = '0';
            STATE.spinWrap.style.display = 'none';
            STATE.spinWrap.classList.add('is-paused');
            if (STATE.ctx && STATE.canvas) {
                STATE.ctx.clearRect(0, 0, STATE.canvas.width, STATE.canvas.height);
            }
            STATE.activeSeason = null;
            stopLoop();
            return;
        }

        var cfg = CONFIG.seasons[season];
        var opacity = typeof cfg.bgOpacity === 'number' ? cfg.bgOpacity : CONFIG.bgOpacity;
        var spinSize = cfg.spinSizePx || 140;

        setBackgroundWithFallback(STATE.bgEl, cfg.bgUrl, cfg.fallbackBgUrl, opacity);

        if (cfg.spinUrl) {
            STATE.spinWrap.style.width = spinSize + 'px';
            STATE.spinWrap.style.height = spinSize + 'px';
            STATE.spinImg.src = cfg.spinUrl;
            STATE.spinWrap.style.display = 'block';
            if (motionActive && !document.hidden) {
                STATE.spinWrap.classList.remove('is-paused');
            } else {
                STATE.spinWrap.classList.add('is-paused');
            }
        } else {
            STATE.spinWrap.style.display = 'none';
            STATE.spinWrap.classList.add('is-paused');
        }

        var seasonChanged = STATE.activeSeason !== season;
        STATE.activeSeason = season;

        if (seasonChanged) {
            rebuildParticles(season);
        } else if (!motionActive) {
            renderStaticParticles();
        }

        if (motionActive) {
            startLoop();
        } else {
            stopLoop();
        }
    }

    function setPlayerActive(active) {
        if (STATE.isPlayerActive === active) return;
        STATE.isPlayerActive = active;
        applySeasonState();
    }

    function registerLampaSettings() {
        if (STATE.settingsRegistered) return;
        if (!window.Lampa || !Lampa.SettingsApi || typeof Lampa.SettingsApi.addComponent !== 'function') return;

        STATE.settingsRegistered = true;

        try {
            Lampa.SettingsApi.addComponent({
                component: 'ukr_four_seasons_ua',
                name: 'Чотири сезони України — лампова тема',
                icon: getMenuIconHtml()
            });

            Lampa.SettingsApi.addParam({
                component: 'ukr_four_seasons_ua',
                param: {
                    name: STORAGE_KEYS.mode,
                    type: 'select',
                    values: {
                        auto: 'Авто (за календарем)',
                        spring: 'Весна',
                        summer: 'Літо',
                        autumn: 'Осінь',
                        winter: 'Зима',
                        off: 'Вимкнути тему'
                    },
                    default: getMode()
                },
                field: {
                    name: 'Сезон / режим',
                    description: 'Автовизначення за місяцем або примусовий вибір сезону'
                },
                onChange: function (value) {
                    setSeasonMode(value);
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'ukr_four_seasons_ua',
                param: {
                    name: STORAGE_KEYS.motion,
                    type: 'select',
                    values: {
                        on: 'Рухається',
                        off: 'Зупинити (пауза)'
                    },
                    default: isMotionEnabled() ? 'on' : 'off'
                },
                field: {
                    name: 'Рухомість (обертання і частинки)',
                    description: 'Ставить на паузу анімацію без приховування фону'
                },
                onChange: function (value) {
                    setMotionEnabled(value === 'on');
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'ukr_four_seasons_ua',
                param: {
                    name: STORAGE_KEYS.hideOnPlayer,
                    type: 'select',
                    values: {
                        true: 'Так',
                        false: 'Ні'
                    },
                    default: shouldHideOnPlayer() ? 'true' : 'false'
                },
                field: {
                    name: 'Ховати під час плеєра',
                    description: 'Приховує фон, частинки та зупиняє рух під час перегляду'
                },
                onChange: function (value) {
                    var boolVal = value === true || value === 'true';
                    CONFIG.hideOnPlayer = boolVal;
                    storageSet(STORAGE_KEYS.hideOnPlayer, boolVal ? 'true' : 'false');
                    applySeasonState();
                }
            });
        } catch (e) {}
    }

    function bindPlayerAndLifecycleEvents() {
        window.addEventListener('resize', resizeCanvas);

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                stopLoop();
                if (STATE.spinWrap) STATE.spinWrap.classList.add('is-paused');
            } else {
                applySeasonState();
            }
        });

        window.addEventListener('focus', function () {
            if (STATE.isPlayerActive) {
                setPlayerActive(false);
            } else {
                applySeasonState();
            }
        });

        if (window.Lampa && Lampa.Listener) {
            Lampa.Listener.follow('player', function (e) {
                if (!e || !e.type) return;
                if (e.type === 'start' || e.type === 'play' || e.type === 'create') {
                    setPlayerActive(true);
                } else if (e.type === 'destroy' || e.type === 'close' || e.type === 'back' || e.type === 'stop') {
                    setPlayerActive(false);
                }
            });
        }
    }

    function start() {
        if (!document.body) return;
        injectStyles();
        registerLampaSettings();
        watchMenuForUndefined();
        bindPlayerAndLifecycleEvents();
        applySeasonState();
    }

    if (window.appready) {
        start();
    } else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (e) {
            if (e && e.type === 'ready') start();
        });
    } else if (document.readyState === 'complete' || document.readyState === 'interactive') {
        start();
    } else {
        window.addEventListener('DOMContentLoaded', start);
    }
})();
