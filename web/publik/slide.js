import { api } from '../api.js';

const track = document.getElementById('heroPosterTrack');
export const fotoSlide = [...document.querySelectorAll('#heroPosterTrack .hero-poster-slide img')];

for (const gambar of fotoSlide) {
  const { src, alt } = gambar;
  gambar.addEventListener('error', () => {
    if (gambar.src === src) return;
    gambar.alt = alt;
    gambar.src = src;
  });
}

if (track && fotoSlide.length > 1) {
  const dotsWrap = document.createElement('div');
  dotsWrap.className = 'poster-dots';
  dotsWrap.setAttribute('role', 'group');
  dotsWrap.setAttribute('aria-label', 'Pilih slide poster');
  const dots = fotoSlide.map((_, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'poster-dot' + (idx === 0 ? ' active' : '');
    btn.setAttribute('aria-label', 'Slide ' + (idx + 1));
    btn.setAttribute('aria-current', idx === 0 ? 'true' : 'false');
    btn.addEventListener('click', () => {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollTo({ left: idx * track.clientWidth, behavior: reduce ? 'instant' : 'smooth' });
    });
    dotsWrap.append(btn);
    return btn;
  });
  track.after(dotsWrap);
  track.addEventListener('scroll', () => {
    if (!track.clientWidth) return;
    const aktif = Math.round(track.scrollLeft / track.clientWidth);
    dots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === aktif);
      dot.setAttribute('aria-current', idx === aktif ? 'true' : 'false');
    });
  }, { passive: true });
}

export function ubahSlide({ posisi, foto, alt }) {
  const gambar = fotoSlide[posisi - 1];
  if (!gambar || typeof foto !== 'string' || !/^\/foto\/[0-9a-f-]+\.(jpg|png|webp)$/.test(foto)) return;
  gambar.alt = alt;
  gambar.src = foto;
}

let permintaan;
export function muatSlide() {
  permintaan ??= api('/slide', { sesi: false }).then(daftar => daftar.forEach(ubahSlide)).catch(error => {
    permintaan = undefined;
    throw error;
  });
  return permintaan;
}
