// Afé — animations du site (sans bibliothèque). Respecte « réduire les animations ».
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // En-tête : opaque après le héros, se cache en descendant
  const hdr = $('.hdr');
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY;
    if (hdr && !hdr.classList.contains('light')) hdr.classList.toggle('solid', y > innerHeight * 0.6);
    if (hdr) hdr.classList.toggle('hide', y > 400 && y > lastY + 4);
    if (hdr && y < lastY - 4) hdr.classList.remove('hide');
    lastY = y;
    const mbar = $('.mbar');
    if (mbar) mbar.classList.toggle('on', y > innerHeight * 0.8);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Menu mobile
  const mnav = $('.mnav');
  $$('[data-menu]').forEach((b) => b.addEventListener('click', () => { mnav.classList.toggle('open'); document.body.style.overflow = mnav.classList.contains('open') ? 'hidden' : ''; }));
  $$('.mnav a').forEach((a) => a.addEventListener('click', () => { mnav.classList.remove('open'); document.body.style.overflow = ''; }));

  // Titre du héros : mots qui montent un par un
  const h = $('[data-split]');
  if (h) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) return frag.appendChild(document.createTextNode(t));
            const w = document.createElement('span'); w.className = 'w';
            const inner = document.createElement('span'); inner.textContent = t; inner.style.animationDelay = `${0.08 * i++ + 0.15}s`;
            w.appendChild(inner); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    walk(h);
  }

  // Apparition au défilement
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
  $$('[data-r]').forEach((el) => {
    const d = el.dataset.d; if (d) el.style.transitionDelay = `${d}s`;
    io.observe(el);
  });

  // Compteurs
  const cio = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    cio.unobserve(e.target);
    const el = e.target, to = Number(el.dataset.count), t0 = performance.now(), dur = 1600;
    if (reduce) { el.textContent = to.toLocaleString('fr-FR'); return; }
    const tick = (t) => { const k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 4))); el.textContent = v.toLocaleString('fr-FR'); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach((el) => cio.observe(el));

  // Parallaxe douce
  const pars = $$('[data-par]');
  if (pars.length && !reduce) {
    const run = () => {
      pars.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const k = Number(el.dataset.par) || 0.12;
        el.style.transform = `translate3d(0,${((r.top + r.height / 2 - innerHeight / 2) * -k).toFixed(1)}px,0)`;
      });
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }

  // Manifeste : les mots s'allument en défilant
  const man = $('[data-manifest]');
  if (man) {
    man.innerHTML = man.textContent.trim().split(/\s+/).map((w) => `<span class="word">${w}</span>`).join(' ');
    const words = $$('.word', man);
    const lit = () => {
      const r = man.getBoundingClientRect();
      const k = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
      const n = Math.round(k * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < n));
    };
    if (reduce) words.forEach((w) => w.classList.add('on')); else { addEventListener('scroll', lit, { passive: true }); lit(); }
  }

  // Étapes collantes : l'écran du téléphone suit l'étape visible
  const steps = $$('.step');
  if (steps.length) {
    const imgs = $$('.phone-sticky .screen img');
    const sio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const i = steps.indexOf(e.target);
      steps.forEach((s, j) => s.classList.toggle('on', j === i));
      imgs.forEach((im, j) => im.classList.toggle('on', j === i));
    }), { threshold: 0.55 });
    steps.forEach((s) => sio.observe(s));
  }

  // Barre de recherche : exemples qui s'écrivent tout seuls
  const inp = $('[data-type]');
  if (inp && !reduce) {
    const ex = JSON.parse(inp.dataset.type); let i = 0, j = 0, del = false;
    const step = () => {
      if (document.activeElement === inp || inp.value) return setTimeout(step, 1200);
      const s = ex[i];
      inp.placeholder = s.slice(0, j);
      if (!del && j < s.length) j++; else if (!del) { del = true; return setTimeout(step, 1800); } else if (j > 0) j -= 2; else { del = false; i = (i + 1) % ex.length; }
      setTimeout(step, del ? 18 : 42);
    };
    step();
  }

  // Démonstration de la recherche vocale
  const demo = $('[data-voice-demo]');
  if (demo) {
    const phrases = JSON.parse(demo.dataset.voiceDemo);
    const bubble = $('.bubble', demo), chips = $('.chips', demo);
    let k = 0, running = false;
    const play = async () => {
      if (running) return; running = true;
      for (;;) {
        const { t, c } = phrases[k % phrases.length]; k++;
        chips.innerHTML = '';
        for (let i = 0; i <= t.length; i++) { bubble.innerHTML = `« ${t.slice(0, i)}<span class="caret"></span>`; await new Promise((r) => setTimeout(r, reduce ? 0 : 38)); }
        bubble.innerHTML = `« ${t} »`;
        c.forEach((x, i) => { const s = document.createElement('span'); s.textContent = x; chips.appendChild(s); setTimeout(() => s.classList.add('on'), 120 * i + 200); });
        await new Promise((r) => setTimeout(r, 3600));
      }
    };
    new IntersectionObserver((es) => es[0].isIntersecting && play(), { threshold: 0.4 }).observe(demo);
  }

  // Boutons « magnétiques » (souris uniquement)
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce) {
    $$('.btn[data-mag]').forEach((b) => {
      b.addEventListener('mousemove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.3}px)`; });
      b.addEventListener('mouseleave', () => (b.style.transform = ''));
    });
  }

  // Formulaires : envoi à l'API sans recharger la page
  $$('form[data-api]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('.msg', f), btn = $('button[type=submit]', f), label = btn.textContent;
    const data = Object.fromEntries(new FormData(f).entries());
    for (const k of Object.keys(data)) if (data[k] === '') delete data[k];
    if (f.dataset.extra) Object.assign(data, JSON.parse(f.dataset.extra));
    btn.disabled = true; btn.textContent = 'Envoi…'; msg.className = 'msg';
    try {
      const r = await fetch(f.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Envoi impossible, réessaie.');
      msg.textContent = f.dataset.ok || 'Merci, c’est envoyé !'; msg.className = 'msg ok';
      if (j.teamWhatsappLink) msg.innerHTML += ` <a href="${j.teamWhatsappLink}" style="text-decoration:underline">Écrire à l’équipe sur WhatsApp</a>`;
      f.reset();
    } catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
    finally { btn.disabled = false; btn.textContent = label; }
  }));
})();
