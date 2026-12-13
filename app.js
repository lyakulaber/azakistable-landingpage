(() => {
  const cfg = window.AZAKI_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  // ---------- Navigation: transparent über dem Hero, danach weiß ----------
  const nav = $('#nav');
  const hero = $('.hero');
  // Seiten ohne Menü (z. B. Coming-Soon) überspringen den Navigationsteil
  if (nav) {
  const onScroll = () => nav.classList.toggle('solid', !hero || window.scrollY > hero.offsetHeight - 80);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const burger = $('#burger');
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
  $$('#navLinks a').forEach((a) => a.addEventListener('click', () => { nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }));
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) nav.classList.remove('open'); });

  // aktiven Menüpunkt markieren
  const links = $$('#navLinks a');
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['about', 'events', 'community'].forEach((id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
  }

  // ---------- Einblenden beim Scrollen ----------
  const rv = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); rv.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  // Geschwister nacheinander einblenden (Staffelung über --i)
  $$('.reveal').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    el.style.setProperty('--i', Math.min(sibs.indexOf(el), 6));
    rv.observe(el);
  });
  $$('.reveal-kids').forEach((el) => {
    [...el.children].forEach((c, i) => c.style.setProperty('--i', i));
    rv.observe(el);
  });

  // ---------- Parallaxe & Hero-Ausblenden ----------
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    const heroBg = $('.hero-bg');
    const heroLogo = $('.hero-logo');
    const navLogoImg = $('.nav-logo img');
    const heroRest = hero ? $$('.hero-rest') : [];
    const para = $$('[data-parallax] > img');
    let ticking = false;
    // Startposition des Hero-Logos (Dokument-Koordinaten, ohne Transform)
    let logoStart = null;
    const measureLogo = () => {
      if (!heroLogo) return;
      const t = heroLogo.style.transform;
      heroLogo.style.transform = 'none';
      const r = heroLogo.getBoundingClientRect();
      logoStart = { cx: r.left + r.width / 2, cy: r.top + scrollY + r.height / 2, h: r.height };
      heroLogo.style.transform = t;
    };
    const ease = (t) => t * t * (3 - 2 * t);
    const frame = () => {
      ticking = false;
      if (hero) {
        const h = hero.offsetHeight;
        const y = Math.min(Math.max(window.scrollY, 0), h);
        const p = y / h;
        heroBg.style.transform = `translateY(${y * 0.12}px)`;
        heroRest.forEach((el) => {
          el.style.transform = `translateY(${y * 0.18}px)`;
          el.style.opacity = String(Math.max(0, 1 - p * 3.2));
        });
        // Logo wird beim Scrollen kleiner und wandert ins Menü
        if (heroLogo && navLogoImg && logoStart) {
          const k = Math.min(1, Math.max(0, window.scrollY / (h * 0.5)));
          const e = ease(k);
          const tr = navLogoImg.getBoundingClientRect();
          const tCx = tr.left + tr.width / 2, tCy = tr.top + tr.height / 2;
          const s = 1 + (tr.height / logoStart.h - 1) * e;
          const cx = logoStart.cx + (tCx - logoStart.cx) * e;
          const cy = logoStart.cy + (tCy - logoStart.cy) * e; // Ziel in Viewport-Koordinaten
          const nowCy = logoStart.cy - window.scrollY; // natürliche Lage beim aktuellen Scroll
          heroLogo.style.transform = `translate(${cx - logoStart.cx}px, ${cy - nowCy}px) scale(${s})`;
          const docked = k >= 1;
          heroLogo.style.opacity = docked ? '0' : '1';
          nav.classList.toggle('logo-docked', docked);
        }
      }
      para.forEach((img) => {
        const r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const prog = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; // -1 … 1
        img.style.setProperty('--py', `${(prog * -6).toFixed(2)}%`);
      });
    };
    const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
    window.addEventListener('scroll', req, { passive: true });
    window.addEventListener('resize', () => { measureLogo(); req(); });
    // Logo-Position nach Intro-Animation & Schriftladen messen
    measureLogo();
    window.addEventListener('load', () => { measureLogo(); req(); });
    const logoImg = heroLogo && $('img', heroLogo);
    if (logoImg) logoImg.addEventListener('animationend', () => { measureLogo(); req(); });
    // erst nach dem Intro-Zoom die Parallaxe übernehmen lassen
    if (heroBg) heroBg.addEventListener('animationend', () => { heroBg.style.animation = 'none'; req(); }, { once: true });
    frame();
  }

  // ---------- Formulare ----------
  const tpl = $('#formTpl');
  $$('.signup-form').forEach((form, i) => {
    form.appendChild(tpl.content.cloneNode(true));
    // eindeutige IDs nicht nötig (Labels umschließen Inputs)
  form.addEventListener('submit', (e) => {
    if (form.dataset.step !== '2') { e.preventDefault(); return next(form); } // Enter in Schritt 1 = Weiter
    submit(e, form);
  });
  $('.wiz-next', form).addEventListener('click', () => next(form));
  $('.wiz-back', form).addEventListener('click', () => go(form, 1));
  form.dataset.step = '1';
    form.addEventListener('input', (e) => { if (e.target.name === 'email') e.target.removeAttribute('aria-invalid'); if (e.target.name === 'consent') $('.consent', form).classList.remove('invalid'); });
  });

  // ---------- Wizard: 1 Über dich → 2 Interessen ----------
  function go(form, n) {
    form.dataset.step = String(n);
    $$('.wiz-step', form).forEach((st) => { st.hidden = st.dataset.step !== String(n); });
    const msg = $('.form-msg', form); msg.className = 'form-msg'; msg.textContent = '';
    const step = $(`.wiz-step[data-step="${n}"]`, form);
    step.classList.remove('wiz-in'); void step.offsetWidth; step.classList.add('wiz-in');
    const first = n === 1 ? form.elements.name : $('.format-opt input', form);
    if (first) first.focus({ preventScroll: true });
  }
  function next(form) {
    const email = form.elements.email;
    if (!isEmail(email.value.trim())) {
      email.setAttribute('aria-invalid', 'true');
      email.focus();
      return error($('.form-msg', form), 'Bitte gib eine gültige E-Mail-Adresse ein.');
    }
    go(form, 2);
  }

  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  async function submit(e, form) {
    e.preventDefault();
    const msg = $('.form-msg', form);
    const email = form.elements.email;
    const consent = form.elements.consent;
    msg.className = 'form-msg';
    msg.textContent = '';

    if (form.elements._gotcha.value) return; // Bot
    if (!isEmail(email.value.trim())) {
      email.setAttribute('aria-invalid', 'true');
      email.focus();
      return error(msg, 'Bitte gib eine gültige E-Mail-Adresse ein.');
    }
    if (!consent.checked) {
      $('.consent', form).classList.add('invalid');
      return error(msg, 'Bitte bestätige die Einwilligung, damit wir dir schreiben dürfen.');
    }
    if (!cfg.endpoint) {
      return error(msg, 'Die Anmeldung ist noch nicht verbunden. Bitte versuche es bald noch einmal.');
    }

    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Wird gesendet …';

    const data = new FormData(form);
    data.set('interests', data.getAll('interests').join(', '));
    data.set('field', data.getAll('field').join(', '));
    data.delete('_gotcha');
    data.set('source', document.body.dataset.source || 'landingpage');
    data.set('signed_up_at', new Date().toISOString());

    try {
      if (cfg.mode === 'no-cors') {
        await fetch(cfg.endpoint, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(data) });
      } else {
        const res = await fetch(cfg.endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(res.status);
      }
      const name = (form.elements.name.value || '').trim();
      form.classList.add('done');

      msg.textContent = `Danke${name ? ', ' + name : ''}! Du stehst auf der Liste. Wir sehen uns am Tisch!`;
    } catch (err) {
      error(msg, 'Das hat leider nicht geklappt. Bitte versuche es noch einmal.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Anmelden';
    }
  }

  function error(msg, text) { msg.className = 'form-msg error'; msg.textContent = text; }

  // ---------- FAQ: immer nur eine Frage offen ----------
  const faqs = $$('.faq-item');
  faqs.forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) faqs.forEach((o) => { if (o !== d && o.open) o.open = false; });
  }));

  // ---------- Dialog ----------
  const dlg = $('#signupDialog');
  if (dlg) {
  $$('[data-open-signup]').forEach((b) => b.addEventListener('click', () => {
    // "Ich bin interessiert" an einem Event: dieses Event im Schritt 2 vorauswählen
    const pick = b.dataset.interest;
    if (pick) $$('input[name="interests"]', dlg).forEach((i) => { if (i.value === pick) i.checked = true; });
    if (typeof dlg.showModal === 'function') { dlg.showModal(); setTimeout(() => $('input[name="name"]', dlg).focus(), 50); }
    else location.hash = '#newsletter';
  }));
  $('[data-close]', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { // Klick auf den abgedunkelten Hintergrund schließt
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  }
})();
