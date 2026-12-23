(() => {
  const video = document.getElementById('park-preview');
  const toggle = document.getElementById('park-preview-toggle');
  const visual = video?.closest('.park-visual');
  if (!video || !toggle || !visual || !('IntersectionObserver' in window)) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let userPaused = motion.matches;
  let visible = false;
  function update() {
    const playing = !video.paused;
    toggle.textContent = playing ? 'Ⅱ Pause' : '▶ Preview';
    toggle.setAttribute('aria-label', playing ? 'Pause reconstruction preview' : 'Play reconstruction preview');
  }
  async function start() {
    if (userPaused || !visible || document.hidden) return;
    if (!video.hasAttribute('src')) {
      video.src = video.dataset.src;
      video.muted = true;
    }
    try {
      await video.play();
      if (userPaused || !visible || document.hidden) video.pause();
    } catch {
      update();
    }
  }
  video.addEventListener('playing', () => {
    visual.classList.add('has-preview');
    update();
  });
  video.addEventListener('pause', update);
  video.addEventListener('error', () => {
    visual.classList.remove('has-preview');
    toggle.hidden = true;
  });
  toggle.addEventListener('click', () => {
    userPaused = !video.paused;
    if (userPaused) video.pause();
    else start();
    update();
  });
  toggle.hidden = false;
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) start();
    else video.pause();
  }, {threshold: .25});
  observer.observe(visual);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else start();
  });
  motion.addEventListener('change', event => {
    if (event.matches) {
      userPaused = true;
      video.pause();
      visual.classList.remove('has-preview');
      update();
    }
  });
})();
