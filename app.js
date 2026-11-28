(() => {
  const cfg = window.AZAKI_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  $('#year').textContent = new Date().getFullYear();

  // ---------- Navigation: transparent über dem Hero, danach weiß ----------
  const nav = $('#nav');
  const hero = $('.hero');
  const onScroll = () => nav.classList.toggle('solid', window.scrollY > hero.offsetHeight - 80);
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
  ['about', 'events', 'community'].forEach((id) => spy.observe(document.getElementById(id)));

  // ---------- Einblenden beim Scrollen ----------
  const rv = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); rv.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => rv.observe(el));

  // ---------- Formulare ----------
  const tpl = $('#formTpl');
  $$('.signup-form').forEach((form, i) => {
    form.appendChild(tpl.content.cloneNode(true));
    // eindeutige IDs nicht nötig (Labels umschließen Inputs)
    form.addEventListener('submit', (e) => submit(e, form));
    form.addEventListener('input', (e) => { if (e.target.name === 'email') e.target.removeAttribute('aria-invalid'); if (e.target.name === 'consent') $('.consent', form).classList.remove('invalid'); });
  });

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
      return error(msg, 'Die Anmeldung ist noch nicht verbunden – bitte versuche es bald noch einmal.');
    }

    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Wird gesendet …';

    const data = new FormData(form);
    data.set('interests', data.getAll('interests').join(', '));
    data.delete('_gotcha');
    data.set('source', 'landingpage');
    data.set('signed_up_at', new Date().toISOString());

    try {
      if (cfg.mode === 'no-cors') {
        await fetch(cfg.endpoint, { method: 'POST', mode: 'no-cors', body: data });
      } else {
        const res = await fetch(cfg.endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(res.status);
      }
      const name = (form.elements.name.value || '').trim();
      form.classList.add('done');
      msg.textContent = `Danke${name ? ', ' + name : ''}! Du stehst auf der Liste – wir sehen uns am Tisch.`;
    } catch (err) {
      error(msg, 'Das hat leider nicht geklappt. Bitte versuche es noch einmal.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Anmelden';
    }
  }

  function error(msg, text) { msg.className = 'form-msg error'; msg.textContent = text; }

  // ---------- Dialog ----------
  const dlg = $('#signupDialog');
  $$('[data-open-signup]').forEach((b) => b.addEventListener('click', () => {
    if (typeof dlg.showModal === 'function') { dlg.showModal(); setTimeout(() => $('input[name="name"]', dlg).focus(), 50); }
    else location.hash = '#newsletter';
  }));
  $('[data-close]', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { // Klick auf den abgedunkelten Hintergrund schließt
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
})();
