(function () {
    var HIDE_AFTER = 1400;
    var players = [];
    var open = null;
    var observer = null;

    function svgPlay() {
        return '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
    }

    function svgPause() {
        return '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/></svg>';
    }

    function buildPlayer(card, index) {
        var wrap = document.createElement('div');
        wrap.className = 'rl-player';
        wrap.hidden = true;

        var video = document.createElement('video');
        video.className = 'rl-video';
        video.src = card.dataset.src;
        video.poster = card.dataset.poster;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        // First card buffers immediately; the rest start with metadata only and
        // upgrade to full buffering once they are near the screen.
        video.preload = index === 0 ? 'auto' : 'metadata';
        video.setAttribute('preload', video.preload);
        video.setAttribute('x-webkit-airplay', 'allow');

        var ui = document.createElement('div');
        ui.className = 'rl-player-ui';
        ui.setAttribute('data-visible', 'true');
        ui.innerHTML = '<span class="rl-glyph">' + svgPlay() + '</span>';

        var spinner = document.createElement('div');
        spinner.className = 'rl-spinner';
        spinner.hidden = true;
        spinner.innerHTML = '<span></span>';

        var sound = document.createElement('button');
        sound.type = 'button';
        sound.className = 'rl-sound';
        sound.hidden = true;
        sound.textContent = 'Tap for sound';

        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'rl-close';
        close.setAttribute('aria-label', 'Close ' + (card.dataset.title || 'video'));
        close.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

        var bar = document.createElement('div');
        bar.className = 'rl-progress';
        var fill = document.createElement('span');
        fill.className = 'rl-progress-fill';
        fill.style.width = '0%';
        bar.appendChild(fill);

        wrap.appendChild(video);
        wrap.appendChild(spinner);
        wrap.appendChild(ui);
        wrap.appendChild(sound);
        wrap.appendChild(close);
        wrap.appendChild(bar);

        // Keep the "turn your phone" hint visible while the clip plays, not only on the poster.
        var hint = card.querySelector('.rl-rotate-hint');
        if (hint) wrap.appendChild(hint.cloneNode(true));

        var timer = null;
        var wantsPlay = false;

        function glyph(isPaused) {
            ui.firstChild.innerHTML = isPaused ? svgPlay() : svgPause();
        }

        function setShown(shown) {
            var value = shown ? 'true' : 'false';
            ui.setAttribute('data-visible', value);
            close.setAttribute('data-visible', value);
            bar.setAttribute('data-visible', value);
            if (sound.hidden === false) sound.setAttribute('data-visible', value);
        }

        function poke() {
            setShown(true);
            clearTimeout(timer);
            timer = setTimeout(function () {
                if (!video.paused) setShown(false);
            }, HIDE_AFTER);
        }

        function refreshSpinner() {
            spinner.hidden = !(wantsPlay && video.paused && video.readyState < 3);
        }

        // Start playback. Called straight from the tap handler so the gesture is still live.
        function start() {
            wantsPlay = true;
            refreshSpinner();
            var played = video.play();
            if (played && played.catch) {
                played.catch(function (error) {
                    var name = error && error.name;
                    if (name === 'NotAllowedError' || name === 'SecurityError') {
                        // The browser refused sound on this element. Play silently so the tap always
                        // does something, and offer sound with one more tap.
                        video.muted = true;
                        sound.hidden = false;
                        sound.setAttribute('data-visible', 'true');
                        video.play().catch(function () {});
                    }
                    // Any other rejection means the media is not ready yet; the listeners below retry.
                });
            }
        }

        function resumeWhenReady() {
            if (!wantsPlay || !video.paused) return;
            refreshSpinner();
            video.play().catch(function () {});
        }

        video.addEventListener('loadeddata', resumeWhenReady);
        video.addEventListener('canplay', resumeWhenReady);
        video.addEventListener('canplaythrough', resumeWhenReady);

        video.addEventListener('click', function () {
            if (video.muted) {
                video.muted = false;
                sound.hidden = true;
            }
            if (video.paused) {
                start();
            } else {
                wantsPlay = false;
                video.pause();
            }
            poke();
        });

        sound.addEventListener('click', function (event) {
            event.stopPropagation();
            video.muted = false;
            sound.hidden = true;
            if (video.paused) start();
            poke();
        });

        video.addEventListener('play', function () {
            glyph(false);
            refreshSpinner();
            poke();
        });
        video.addEventListener('playing', function () {
            glyph(false);
            refreshSpinner();
        });
        video.addEventListener('pause', function () {
            glyph(true);
            setShown(true);
            refreshSpinner();
        });
        video.addEventListener('waiting', refreshSpinner);
        video.addEventListener('ended', function () {
            wantsPlay = false;
            glyph(true);
            setShown(true);
            refreshSpinner();
        });
        video.addEventListener('timeupdate', function () {
            var pct = video.duration ? (video.currentTime / video.duration) * 100 : 0;
            fill.style.width = pct.toFixed(1) + '%';
        });
        close.addEventListener('click', function (event) {
            event.stopPropagation();
            stop();
        });

        function stop() {
            clearTimeout(timer);
            wantsPlay = false;
            try { video.pause(); } catch (error) {}
            try { video.currentTime = 0; } catch (error) {}
            wrap.hidden = true;
            sound.hidden = true;
            spinner.hidden = true;
            setShown(true);
            glyph(true);
            fill.style.width = '0%';
            var button = card.querySelector('.rl-play');
            if (button) button.hidden = false;
            if (open && open.wrap === wrap) open = null;
        }

        return {
            card: card,
            wrap: wrap,
            video: video,
            start: start,
            stop: stop
        };
    }

    function openCard(player) {
        if (open && open !== player) open.stop();
        open = player;
        var button = player.card.querySelector('.rl-play');
        if (button) button.hidden = true;
        player.wrap.hidden = false;
        player.start();
    }

    function addCard(card, index, lazy) {
        var button = card.querySelector('.rl-play');
        if (lazy) {
            // Nothing is created here, so nothing is downloaded: the clip starts loading on tap.
            if (!button) return null;
            button.addEventListener('click', function () {
                var built = buildPlayer(card, index);
                card.insertBefore(built.wrap, button.nextSibling);
                players.push(built);
                openCard(built);
            });
            return null;
        }
        var player = buildPlayer(card, index);
        if (button) {
            card.insertBefore(player.wrap, button.nextSibling);
            button.addEventListener('click', function () { openCard(player); });
        } else {
            card.insertBefore(player.wrap, card.firstChild);
        }
        players.push(player);
        return player;
    }

    // Build every player up front so the video file is already loading before the first tap.
    Array.prototype.forEach.call(document.querySelectorAll('.rl-card'), function (card, index) {
        card.dataset.rlWired = '1';
        addCard(card, index);
    });

    // Buffer a card's video ahead of a tap, one card at a time: the page paints fast,
    // then each card near the screen pulls its file before anyone taps it.
    var warmQueue = [];
    var warming = false;

    function pumpWarm() {
        if (warming) return;
        var next = warmQueue.shift();
        if (!next) return;
        var video = next.video;
        if (next.warmed || !video.paused) { pumpWarm(); return; }
        warming = true;
        next.warmed = true;
        video.preload = 'auto';
        video.setAttribute('preload', 'auto');
        if (video.readyState < 2) {
            try { video.load(); } catch (error) {}
        }
        var done = false;
        function finish() {
            if (done) return;
            done = true;
            warming = false;
            pumpWarm();
        }
        video.addEventListener('canplaythrough', finish, { once: true });
        video.addEventListener('loadeddata', finish, { once: true });
        setTimeout(finish, 4000);
    }

    function warm(player) {
        if (player.warmed || player.queued) return;
        player.queued = true;
        warmQueue.push(player);
        pumpWarm();
    }

    function startWarming() {
        if (!('IntersectionObserver' in window)) {
            players.forEach(warm);
            return;
        }
        observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var match = players.filter(function (item) { return item.card === entry.target; })[0];
                if (match) warm(match);
            });
        }, { rootMargin: '200px 0px' });
        players.forEach(function (player) { observer.observe(player.card); });
    }

    function afterLoad() {
        setTimeout(startWarming, 300);
    }
    if (document.readyState === 'complete') {
        afterLoad();
    } else {
        window.addEventListener('load', afterLoad);
    }

    // Cards inserted after load (a category opened in the overlay) get their player here,
    // and only then, so a category's clips are not fetched until it is opened.
    window.rlPlayers = {
        // Cards inside a category sheet are wired but not built: no video element exists until
        // the card is tapped, so opening a category downloads nothing. Measured: with a video
        // element in the DOM the browser pulls the whole clip whether preload is "metadata" or
        // "none", so deferring the element is the only thing that actually saves bytes.
        add: function (root) {
            Array.prototype.forEach.call(root.querySelectorAll('.rl-card'), function (card, index) {
                if (card.dataset.rlWired) return;
                card.dataset.rlWired = '1';
                addCard(card, index, true);
            });
        },
        stopOpen: function () {
            if (open) open.stop();
        }
    };
})();

// Category cards open a full-screen sheet. A category with sub-groups opens to its
// sub-cards first, and a sub-card opens to its clips: back steps one level, close leaves.
// Closing returns the page to exactly where it was, because nothing navigates.
(function () {
    var sheet = document.getElementById('rl-sheet');
    if (!sheet) return;

    var grid = sheet.querySelector('.rl-sheet-grid');
    var body = sheet.querySelector('.rl-sheet-body');
    var titleEl = sheet.querySelector('.rl-sheet-title');
    var closeBtn = sheet.querySelector('.rl-sheet-close');
    var backBtn = sheet.querySelector('.rl-sheet-back');
    var isOpen = false;
    var lastFocus = null;
    var savedY = 0;
    var pushed = false;
    var currentCat = null;
    var currentGroup = null;

    function lock() {
        var b = document.body;
        b.style.position = 'fixed';
        b.style.top = -savedY + 'px';
        b.style.left = '0';
        b.style.right = '0';
        b.style.width = '100%';
    }

    function unlock() {
        var b = document.body;
        b.style.position = '';
        b.style.top = '';
        b.style.left = '';
        b.style.right = '';
        b.style.width = '';
        var y = savedY;
        window.scrollTo(0, y);
        // The browser's own scroll restoration can land after the history entry pops,
        // so put the page back once more after layout and once after that settles.
        requestAnimationFrame(function () { window.scrollTo(0, y); });
        setTimeout(function () { if (!isOpen) window.scrollTo(0, y); }, 140);
    }

    function setTitle(text, dir) {
        titleEl.textContent = text;
        titleEl.setAttribute('dir', dir || 'ltr');
    }

    function render(tpl) {
        grid.innerHTML = '';
        grid.appendChild(tpl.content.cloneNode(true));
        body.scrollTop = 0;
        if (window.rlPlayers) window.rlPlayers.add(grid);
    }

    function showCategory(catId) {
        var tpl = document.querySelector('.rl-cat-tpl[data-cat="' + catId + '"]');
        if (!tpl) return;
        currentCat = catId;
        currentGroup = null;
        render(tpl);
        setTitle(tpl.getAttribute('data-title') || '', tpl.getAttribute('data-dir') || 'ltr');
        if (backBtn) backBtn.hidden = true;
    }

    function showGroup(catId, groupId) {
        var tpl = document.querySelector('.rl-group-tpl[data-group="' + groupId + '"]');
        if (!tpl) return;
        currentCat = catId;
        currentGroup = groupId;
        render(tpl);
        setTitle(tpl.getAttribute('data-title') || '', /[\u0600-\u06FF]/.test(tpl.getAttribute('data-title') || '') ? 'rtl' : 'ltr');
        if (backBtn) backBtn.hidden = false;
    }

    function openCat(btn) {
        var id = btn.getAttribute('data-cat');
        if (!document.querySelector('.rl-cat-tpl[data-cat="' + id + '"]')) return;
        savedY = window.scrollY || window.pageYOffset || 0;
        lastFocus = btn;
        sheet.hidden = false;
        sheet.setAttribute('aria-hidden', 'false');
        document.documentElement.classList.add('rl-sheet-open');
        lock();
        isOpen = true;
        showCategory(id);
        closeBtn.focus({ preventScroll: true });
        if (!pushed) {
            try { history.pushState({ rlCat: id }, ''); pushed = true; } catch (error) {}
        }
    }

    function closeCat(fromHistory) {
        if (!isOpen) return;
        isOpen = false;
        currentCat = null;
        currentGroup = null;
        if (window.rlPlayers) window.rlPlayers.stopOpen();
        sheet.hidden = true;
        sheet.setAttribute('aria-hidden', 'true');
        document.documentElement.classList.remove('rl-sheet-open');
        unlock();
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
        if (!fromHistory && pushed) {
            pushed = false;
            history.back();
        } else {
            pushed = false;
        }
    }

    function goBack() {
        if (currentGroup) showCategory(currentCat);
        else closeCat(false);
    }

    // A sub-card opens its group; the empty ones are disabled buttons and do nothing.
    grid.addEventListener('click', function (event) {
        var el = event.target;
        while (el && el !== grid && !(el.classList && el.classList.contains('rl-subcard'))) el = el.parentNode;
        if (!el || el === grid || el.disabled) return;
        var groupId = el.getAttribute('data-group');
        if (groupId) showGroup(currentCat, groupId);
    });

    Array.prototype.forEach.call(document.querySelectorAll('.rl-cat'), function (btn) {
        btn.addEventListener('click', function () { openCat(btn); });
    });
    closeBtn.addEventListener('click', function () { closeCat(false); });
    if (backBtn) backBtn.addEventListener('click', goBack);

    document.addEventListener('keydown', function (event) {
        if (!isOpen) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            goBack();
            return;
        }
        if (event.key === 'Tab') {
            var focusables = sheet.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
            if (!focusables.length) return;
            var first = focusables[0];
            var last = focusables[focusables.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    });

    window.addEventListener('popstate', function () {
        if (!isOpen) return;
        if (currentGroup) showCategory(currentCat);
        else closeCat(true);
    });
})();
