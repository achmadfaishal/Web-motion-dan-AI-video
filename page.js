const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_TILT = 11; // degrees at the edge of a card

/* Lift, tilt toward the pointer, and preview the video */
document.querySelectorAll('.card').forEach((card) => {
  const media = card.querySelector('.card__media');
  let video = null;
  let settle = 0;

  const up = () => {
    card.classList.add('is-up');
    if (calm || !card.dataset.video) return;
    if (!video) {
      video = document.createElement('video');
      Object.assign(video, { src: card.dataset.video, muted: true, loop: true, playsInline: true });
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
      video.addEventListener('playing', () => { if (card.classList.contains('is-up')) video.classList.add('is-on'); });
      media.append(video);
    }
    video.play().catch(() => {});
  };

  const down = () => {
    clearTimeout(settle);
    card.classList.remove('is-up', 'is-tracking');
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
    if (video) { video.classList.remove('is-on'); video.pause(); }
  };

  card.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    up();
    settle = setTimeout(() => card.classList.add('is-tracking'), 420);
  });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', `${(x - 0.5) * 2 * MAX_TILT}deg`);
    card.style.setProperty('--rx', `${(0.5 - y) * 2 * MAX_TILT}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
  });
  card.addEventListener('pointerleave', down);
  card.addEventListener('focus', () => { if (card.matches(':focus-visible')) up(); });
  card.addEventListener('blur', down);
});

/* Player: plays local files, or a YouTube Short when the button has data-yt */
const player = document.getElementById('player');
const film = document.getElementById('player-video');
const tube = document.getElementById('player-yt');

document.querySelectorAll('button[data-video], button[data-yt]').forEach((b) => b.addEventListener('click', () => {
  const yt = b.dataset.yt;
  document.getElementById('player-title').textContent = b.dataset.title;
  document.getElementById('player-note').textContent = b.dataset.note;
  player.classList.toggle('is-wide', 'wide' in b.dataset);
  film.hidden = Boolean(yt);
  tube.hidden = !yt;
  if (yt) tube.src = `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`;
  else film.src = b.dataset.video;
  player.showModal();
  document.body.style.overflow = 'hidden';
  if (!yt) film.play().catch(() => {});
}));
document.getElementById('player-close')?.addEventListener('click', () => player.close());
player?.addEventListener('click', (e) => { if (e.target === player) player.close(); });
player?.addEventListener('close', () => {
  film.pause();
  film.removeAttribute('src');
  film.load();
  tube.removeAttribute('src');
  document.body.style.overflow = '';
});

/* Menu on small screens */
const menu = document.getElementById('menu');
const toggle = document.getElementById('menu-toggle');
const setMenu = (open) => {
  menu.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? 'Close' : 'Menu';
};
toggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); toggle.focus(); } });

/* Mark the section in view (links that point to a section of this page) */
const links = [...menu.querySelectorAll('a[href^="#"]')];
const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
  const link = links.find((a) => a.hash === `#${e.target.id}`);
  if (e.isIntersecting) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
}), { rootMargin: '-45% 0px -50% 0px' });
links.forEach((a) => spy.observe(document.querySelector(a.hash)));

/* Pixels in the light behind the contact section, kept clear of the text */
const pixels = document.getElementById('pixels');
const contact = document.getElementById('contact');
function paintPixels() {
  const r = contact.getBoundingClientRect(), W = r.width, H = r.height, dpr = Math.min(devicePixelRatio, 2);
  const cell = W > 820 ? 12 : 8, g = pixels.getContext('2d');
  pixels.width = W * dpr; pixels.height = H * dpr;
  g.scale(dpr, dpr);
  const text = [...contact.querySelectorAll('h2, a')].map((n) => n.getBoundingClientRect());
  const colors = ['#ff4d2e', '#ffb04a', '#f7ffc9', '#ff7a3c'];
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) {
    if (text.some((q) => x + cell > q.left - r.left - 20 && x < q.right - r.left + 20 && y + cell > q.top - r.top - 16 && y < q.bottom - r.top + 16)) continue;
    const d = Math.hypot((x - W / 2) / (W * 0.5), (y - H * 1.03) / (H * 0.5));
    if (rnd() > Math.exp(-(((d - 0.9) * 4.6) ** 2)) * 0.5) continue;
    g.fillStyle = colors[Math.floor(rnd() * 4)];
    g.globalAlpha = 0.5 + rnd() * 0.4;
    g.fillRect(x, y, cell - 2, cell - 2);
  }
}
if (contact) {
  new ResizeObserver(paintPixels).observe(contact);
  document.fonts?.ready.then(paintPixels);
}
