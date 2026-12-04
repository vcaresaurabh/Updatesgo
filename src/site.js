/* UPDATESGO Network: scroll, pointer, menu, filter and form behaviour. No dependencies. */
(function () {
  'use strict';
  var root = document.querySelector('div.ug') || document.body;
  var header = document.querySelector('.ug-header');
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q) : null; };
  var hit = function (m) { return !!m && m.matches; };
  var reduce = hit(mq('(prefers-reduced-motion: reduce)'));
  var fine = hit(mq('(hover: hover) and (pointer: fine)'));

  /* ---- scroll: progress bar, frosted header, reveals, parallax ---- */
  var armed = false;
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight || 1;
    var y = window.scrollY || 0;
    var total = Math.max(1, document.documentElement.scrollHeight - vh);
    root.style.setProperty('--sp', Math.min(1, y / total).toFixed(4));
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (reduce) return;
    var i;
    if (armed) {
      var els = root.querySelectorAll('.ug-rv:not(.is-in), .ug-io:not(.is-in)');
      for (i = 0; i < els.length; i += 1) {
        var b = els[i].getBoundingClientRect();
        if (b.top < vh - 40 && b.height > 0) els[i].classList.add('is-in');
      }
    }
    var layers = root.querySelectorAll('.ug-px');
    for (i = 0; i < layers.length; i += 1) {
      var el = layers[i];
      var off = 0;
      if (el.parentElement) {
        var pb = el.parentElement.getBoundingClientRect();
        off = Math.max(-60, Math.min(60, (pb.top + pb.height / 2 - vh / 2) * -0.08));
      }
      el.style.setProperty('--py', off.toFixed(1) + 'px');
    }
  }
  function queue() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  update();
  if (!reduce) {
    root.classList.add('js');
    var arm = function () { armed = true; update(); };
    window.requestAnimationFrame(function () { window.requestAnimationFrame(arm); });
    window.addEventListener('load', arm);
    window.setTimeout(arm, 600);
  }

  /* ---- pointer: hero parallax, card tilt, magnetic buttons ---- */
  if (fine && !reduce) {
    var lastCard = null;
    var lastBtn = null;
    var clear = function (el, names) { if (el) names.forEach(function (n) { el.style.removeProperty(n); }); };
    document.addEventListener('pointermove', function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      var hero = root.querySelector('.ug-hero');
      var r;
      if (hero) {
        r = hero.getBoundingClientRect();
        if (e.clientY >= r.top && e.clientY <= r.bottom) {
          hero.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
          hero.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
          hero.style.setProperty('--gx', (e.clientX - r.left).toFixed(0) + 'px');
          hero.style.setProperty('--gy', (e.clientY - r.top).toFixed(0) + 'px');
        }
      }
      var card = t ? t.closest('.ug-card') : null;
      if (card !== lastCard) clear(lastCard, ['--rx', '--ry']);
      if (card) {
        r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width;
        var py = (e.clientY - r.top) / r.height;
        card.style.setProperty('--cx', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--cy', (py * 100).toFixed(1) + '%');
        card.style.setProperty('--ry', ((0.5 - px) * 5).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((py - 0.5) * 5).toFixed(2) + 'deg');
      }
      lastCard = card;
      var btn = t ? t.closest('.ug-mag') : null;
      if (btn !== lastBtn) clear(lastBtn, ['--bx', '--by']);
      if (btn) {
        r = btn.getBoundingClientRect();
        btn.style.setProperty('--bx', (((e.clientX - r.left) / r.width - 0.5) * 8).toFixed(1) + 'px');
        btn.style.setProperty('--by', (((e.clientY - r.top) / r.height - 0.5) * 6).toFixed(1) + 'px');
      }
      lastBtn = btn;
    }, { passive: true });
  }

  /* ---- header menus ---- */
  function setOpen(cls, act, open) {
    if (!header) return;
    header.classList.toggle(cls, open);
    var b = header.querySelector('[data-act="' + act + '"]');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function closeMenus() { setOpen('mega-open', 'toggleMega', false); setOpen('menu-open', 'toggleMenu', false); }

  /* ---- filter chips ---- */
  function pick(chip) {
    var group = chip.parentElement;
    var label = chip.textContent.trim();
    var chips = group.querySelectorAll('[data-act="pick"]');
    for (var i = 0; i < chips.length; i += 1) {
      var on = chips[i] === chip;
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      chips[i].style.background = on ? '#14161F' : '#FFFFFF';
      chips[i].style.borderColor = on ? '#14161F' : '#CFC9BE';
      chips[i].style.color = on ? '#FFFFFF' : '#14161F';
    }
    var items = document.querySelectorAll('[data-filter]');
    for (var j = 0; j < items.length; j += 1) {
      var tokens = items[j].getAttribute('data-filter').split(/\s+/);
      items[j].hidden = !(label === 'All' || tokens.indexOf(label) !== -1);
    }
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) {
      if (header && !header.contains(e.target)) closeMenus();
      return;
    }
    var act = el.getAttribute('data-act');
    if (act === 'toggleMega') setOpen('mega-open', act, !header.classList.contains('mega-open'));
    else if (act === 'toggleMenu') setOpen('menu-open', act, !header.classList.contains('menu-open'));
    else if (act === 'pick') pick(el);
    else if (act === 'slidePrev' || act === 'slideNext') {
      var track = document.querySelector('.ug-track');
      if (track) track.scrollBy({ left: (act === 'slideNext' ? 1 : -1) * Math.min(380, track.clientWidth * 0.8), behavior: reduce ? 'auto' : 'smooth' });
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(); });

  /* ---- contact forms: open the visitor's email app with the details filled in ---- */
  var forms = document.querySelectorAll('form[data-mailto]');
  Array.prototype.forEach.call(forms, function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var lines = [];
      Array.prototype.forEach.call(form.elements, function (f) {
        if (!f.name || !f.value) return;
        var label = form.querySelector('label[for="' + f.id + '"]');
        var value = f.tagName === 'SELECT' ? f.options[f.selectedIndex].text : f.value;
        lines.push((label ? label.textContent.trim() : f.name) + ': ' + value);
      });
      var url = 'mailto:' + form.getAttribute('data-mailto') +
        '?subject=' + encodeURIComponent('Website enquiry: UPDATESGO Network') +
        '&body=' + encodeURIComponent(lines.join('\n'));
      window.location.href = url;
      var note = form.querySelector('.ug-form-note');
      if (note) note.hidden = false;
    });
  });
})();
