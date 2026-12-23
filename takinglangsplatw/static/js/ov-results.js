document.addEventListener('DOMContentLoaded', () => {
  const cards = [...document.querySelectorAll('[data-ov-example]')];
  for (const card of cards) {
    const box = card.querySelector('.ov-compare');
    const slider = card.querySelector('.ov-slider');
    const feature = card.querySelector('.ov-feature');
    const result = card.querySelector('.ov-result');
    const pair = [feature, result];
    let visible = false;
    let started = false;
    let ready = null;
    slider.addEventListener('input', () => box.style.setProperty('--ov-split', slider.value + '%'));
    function prepare() {
      if (ready) return ready;
      ready = Promise.all(pair.map(video => new Promise((resolve, reject) => {
        video.addEventListener('canplay', resolve, {once: true});
        video.addEventListener('error', reject, {once: true});
        video.muted = true;
        video.src = video.dataset.src;
        video.load();
      })));
      return ready;
    }
    async function playPair() {
      try {
        await prepare();
        if (!visible) return;
        if (started && Math.abs(feature.currentTime - result.currentTime) > .08)
          feature.currentTime = result.currentTime;
        started = true;
        await Promise.all(pair.map(video => video.play()));
        if (!visible) pair.forEach(video => video.pause());
      } catch (error) {
        pair.forEach(video => video.pause());
        if (visible) console.warn('Comparison playback unavailable', error);
      }
    }
    result.addEventListener('timeupdate', () => {
      if (!started || result.paused || feature.paused) return;
      const duration = result.duration;
      const delta = Math.abs(feature.currentTime - result.currentTime);
      if (Number.isFinite(duration) && Math.min(delta, Math.abs(duration - delta)) > .12)
        feature.currentTime = result.currentTime;
    });
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        visible = entry.isIntersecting;
        if (visible) playPair();
        else pair.forEach(video => video.pause());
      }
    }, {threshold: .15});
    observer.observe(box);
  }
});
