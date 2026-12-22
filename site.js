// Tabs: each page has a #name of its own, so a link can open it.
{
  const pages = [...document.querySelectorAll('.page')];
  const links = [...document.querySelectorAll('.tabs a')];
  function show(want, first) {
    const page = pages.find((p) => p.id === 'page-' + want) || pages[0];
    pages.forEach((p) => p.classList.toggle('on', p === page));
    links.forEach((a) => {
      const on = 'page-' + a.hash.slice(1) === page.id;
      if (on) {
        a.setAttribute('aria-current', 'page');
        const bar = a.parentElement;
        bar.scrollLeft = a.offsetLeft - bar.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2;
      } else a.removeAttribute('aria-current');
    });
    if (!first) scrollTo(0, 0);
  }
  const here = () => location.hash.slice(1);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.dataset.jump !== undefined || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const name = a.getAttribute('href').slice(1);
    if (!document.getElementById('page-' + name)) return;
    e.preventDefault();
    show(name, false);
    try { history.pushState(null, '', '#' + name); } catch { /* the tab still opened */ }
  });
  addEventListener('hashchange', () => show(here(), false));
  addEventListener('popstate', () => show(here(), false));
  show(here(), true);

  // "Show me how" on the landing page goes down to step 1 (its #name isn't a tab).
  document.querySelector('[data-jump]').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('step-1').closest('.step').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  /** One button of a group is pressed; the rest come up. */
  function press(btn) {
    btn.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === btn));
  }

  // Catching: pick a Pokémon, see each ball's chance (the same formula as the bot).
  const mult = [1, 1.5, 2];
  document.querySelectorAll('.icons button').forEach((b) => b.addEventListener('click', () => {
    press(b);
    document.getElementById('catch-name').textContent = b.title;
    mult.forEach((m, i) => {
      const a = (Number(b.dataset.rate) * m) / 3;
      const pct = a >= 255 ? 100 : Math.pow(a / 255, 0.75) * 100;
      const row = document.getElementById('ball-' + i);
      row.querySelector('i span').style.width = pct + '%';
      row.querySelector('em').textContent = pct.toFixed(0) + '%';
    });
  }));

  // Pokémon: the five pages of a Summary.
  document.querySelectorAll('#sum-picks button').forEach((b) => b.addEventListener('click', () => {
    press(b);
    const img = document.getElementById('sum-img');
    img.src = 'img/' + b.dataset.img + '.webp';
    img.alt = 'The ' + b.textContent.trim() + ' page of a Summary';
    document.getElementById('sum-text').textContent = b.dataset.text;
  }));

  // Cosmetics: dress up a card, and try the colors.
  const look = { border: 'choice1', textbox: 'speechhgss1', base: 'grass' };
  document.querySelectorAll('#dress button').forEach((b) => b.addEventListener('click', () => {
    press(b);
    look[b.dataset.part] = b.dataset.key;
    document.getElementById('dress-img').src = 'img/look_' + look.border + '_' + look.textbox + '_' + look.base + '.webp';
  }));
  document.querySelectorAll('#paint button').forEach((b) => b.addEventListener('click', () => {
    press(b);
    document.getElementById('paint-img').src = 'img/look_' + b.dataset.key + '.webp';
  }));

  // Sneak peeks: peeks/peeks.json lists the open ones, slot by slot (null = still locked). If it can't be read, every slot
  // stays locked. Its words are only ever put in as text.
  (async () => {
    let open;
    try {
      const got = await fetch('peeks/peeks.json', { cache: 'no-cache' });
      if (!got.ok) return;
      open = (await got.json()).slots;
    } catch { return; }
    if (!Array.isArray(open)) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const safe = (f) => typeof f === 'string' && /^[\w-]+\.(png|jpg|gif|webp|mp4|webm)$/.test(f);
    document.querySelectorAll('.slot').forEach((slot, i) => {
      const peek = open[i];
      if (!peek || !peek.title || !safe(peek.file)) return;
      const clip = /\.(mp4|webm)$/.test(peek.file);
      const pic = document.createElement(clip ? 'video' : 'img');
      if (peek.w && peek.h) { pic.width = peek.w; pic.height = peek.h; }
      if (clip) Object.assign(pic, { muted: true, loop: true, playsInline: true, autoplay: !still, controls: still });
      else pic.alt = peek.title;
      pic.addEventListener(clip ? 'loadeddata' : 'load', () => {
        const face = slot.querySelector('.face'), back = face.querySelector('.back'), words = slot.querySelector('.words');
        const small = document.createElement('small');
        small.textContent = words.querySelector('h2').textContent;
        words.querySelector('h2').textContent = peek.title;
        words.querySelector('p').textContent = peek.text || '';
        words.prepend(small);
        slot.classList.add('open');
        face.prepend(pic);
        const seen = 'peek-' + peek.file;
        let old = still;
        try { old = old || localStorage.getItem(seen); } catch { /* it just turns over again next time */ }
        if (old) { back.remove(); return; }
        // the first time someone sees it, the card turns over
        new IntersectionObserver((hit, watch) => {
          if (!hit[0].isIntersecting) return;
          watch.disconnect();
          setTimeout(() => turnOver(face, () => back.remove()), 500);
          try { localStorage.setItem(seen, '1'); } catch { /* same */ }
        }, { threshold: 0.6 }).observe(face);
      }, { once: true });
      pic.src = 'peeks/' + (still && safe(peek.still) ? peek.still : peek.file);
      if (clip) pic.load();
    });
  })();

  // The three cards on top of Start turn over to other Pokémon, one at a time. Now and then one is shiny.
  // img/deck_n0.webp holds the first five Pokémon side by side, deck_n1 the next five, and so on; deck_s… are the shinies.
  const deal = document.querySelector('.deal');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const POKEMON = 145, PER_SHEET = 5, SHINY = 1 / 20, EVERY = 2600;
  const showing = [3, 24, 6]; // Charmander, Pikachu, Squirtle
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const load = (src) => { const im = new Image(); im.src = src; return im.decode(); };
  const swing = (el, from, to, easing) => el.animate(
    [{ transform: `perspective(900px) rotateY(${from}deg)` }, { transform: `perspective(900px) rotateY(${to}deg)` }],
    { duration: 190, easing, fill: 'forwards' });
  /** Turn a card edge-on, change what's on it, and turn it the rest of the way. */
  async function turnOver(el, change) {
    const out = swing(el, 0, 90, 'ease-in');
    await out.finished;
    change();
    const back = swing(el, -90, 0, 'ease-out');
    await back.finished;
    out.cancel();
    back.cancel();
  }
  async function newCard(i) {
    let n;
    do n = Math.floor(Math.random() * POKEMON); while (showing.includes(n));
    const shiny = Math.random() < SHINY;
    const front = `img/deck_${shiny ? 's' : 'n'}${Math.floor(n / PER_SHEET)}.webp`, behind = `img/back_${shiny ? 'gold' : 'normal'}.webp`;
    await Promise.all([front, behind, ...(shiny ? ['img/shiny_fx.webp'] : [])].map(load)); // nothing turns until its pictures are here
    const el = deal.children[i].firstElementChild, face = el.querySelector('i');
    const put = (src, size, at) => { face.style.backgroundImage = `url(${src})`; face.style.backgroundSize = size; face.style.backgroundPosition = at; };
    await turnOver(el, () => { el.querySelectorAll('img').forEach((im) => im.remove()); put(behind, '100% 100%', '0 0'); });
    await wait(shiny ? 700 : 260);
    await turnOver(el, () => {
      put(front, `${PER_SHEET * 100}% 100%`, `${(n % PER_SHEET) * 100 / (PER_SHEET - 1)}% 0`);
      if (shiny) { const fx = new Image(); fx.alt = ''; fx.src = 'img/shiny_fx.webp'; el.append(fx); }
    });
    showing[i] = n;
  }
  (async () => {
    for (let turn = 0; ; ) {
      await wait(EVERY);
      // only while someone can see them, and never for someone who asked for less motion
      if (calm.matches || document.hidden || !deal.offsetParent || deal.getBoundingClientRect().bottom < 0) continue;
      try { await newCard(turn % 3); } catch { /* a picture didn't load: that card stays */ }
      turn++;
    }
  })();
}
