import {
  aspek, detailUrl, filterKatalog, harga, hargaMulai, jamOperasional,
  kunciKategori, labelKategori, skor, statistikTenant, statusBukaWib, surveiUrl
} from './katalog.js';
import { muatSlide } from './slide.js';

const id = nama => document.getElementById(nama);
const entitas = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const teks = nilai => String(nilai ?? '').replace(/[&<>"']/g, huruf => entitas[huruf]);
const foto = path => typeof path === 'string' && /^\/(?:assets|foto)\/[a-z0-9-]+\.(?:jpg|png|webp)$/i.test(path) ? path : '';
const placeholderSvg = tipe => `<span class="foto-placeholder" aria-hidden="true">${
  tipe === 'stand'
    ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M3 9l2-5h14l2 5"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M9 21v-6h6v6"/></svg>'
    : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>'
}</span>`;
const img = (path, alt, tipe = 'menu') => foto(path)
  ? `<img src="${teks(path)}" alt="${teks(alt)}" loading="lazy" decoding="async">`
  : placeholderSvg(tipe);

// Bersihkan kalimat dua-warna AI pada hero dan jadikan judul semantik ringkas
const judulHero = document.querySelector('#screen-public-index .hero-cafe-title');
if (judulHero) judulHero.textContent = 'Katalog Stand & Menu Kantin UNUSA';

const bintangHtml = nilai => {
  const penuh = Math.round(nilai);
  return `<span class="star-filled" aria-hidden="true">${'★'.repeat(penuh)}</span><span class="star-empty" aria-hidden="true">${'☆'.repeat(5 - penuh)}</span>`;
};

const formatWaktuUlasan = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(d);
};

function urutMenuKartu(daftarMenu, params) {
  const kata = (params?.get('q') || '').trim().toLocaleLowerCase('id');
  const kat = params?.get('kategori');
  if (!kata && !kat) return daftarMenu.slice(0, 6);
  return [...daftarMenu].sort((a, b) => {
    const cocokA = (kata && a.nama.toLocaleLowerCase('id').includes(kata) ? 2 : 0) + (kat && kunciKategori(a.kategori) === kunciKategori(kat) ? 1 : 0);
    const cocokB = (kata && b.nama.toLocaleLowerCase('id').includes(kata) ? 2 : 0) + (kat && kunciKategori(b.kategori) === kunciKategori(kat) ? 1 : 0);
    return cocokB - cocokA;
  }).slice(0, 6);
}

function badgeBuka(t) {
  const buka = statusBukaWib(t);
  if (buka === null) return '';
  return buka
    ? '<span class="gf-open-pill is-open">Buka</span>'
    : '<span class="gf-open-pill is-closed">Tutup</span>';
}

function kartu(t, params) {
  const ringkas = statistikTenant(t);
  const detail = detailUrl(t);
  const ulasan = t.ulasan.find(u => u.komentar);
  const jam = jamOperasional(t);
  const nilai = ringkas.nilai != null
    ? `<span class="gf-star" aria-hidden="true">★</span><span class="gf-rating-val">${skor(ringkas.nilai)}</span><span>(${ringkas.jumlah} ulasan)</span>`
    : 'Belum ada penilaian';
  const kategori = [...new Set(t.menu.map(m => labelKategori(m.kategori)).filter(Boolean))].join(', ');
  const tampilMenu = urutMenuKartu(t.menu, params);
  // Tanpa stiker kategori warna-warni di atas foto menu kecil agar visual makanan bersih
  const menu = tampilMenu.map(m => {
    const habis = m.tersedia === false;
    return `<a class="gf-menu-item${habis ? ' is-habis' : ''}" href="${detail}">
      <div class="gf-menu-img-box">${img(m.foto, '', 'menu')}${habis ? '<span class="gf-menu-sold-badge">Habis</span>' : ''}</div>
      <div class="gf-menu-price">${harga(m.harga)}</div>
      <div class="gf-menu-name">${teks(m.nama)}</div></a>`;
  }).join('');
  const mulai = hargaMulai(t.menu);
  const lihatLainnya = t.menu.length > tampilMenu.length
    ? `<a class="gf-see-more-slot" href="${detail}"><span class="gf-see-more-circle">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg></span><span class="gf-see-more-label">Lihat semua</span></a>`
    : '';
  const blokMenu = t.menu.length
    ? `<div class="gf-menu-carousel">${menu}${lihatLainnya}</div>`
    : `<div class="gf-empty-menu">Daftar menu sedang dalam proses pengisian pengelola.</div>`;
  const teksKunjungi = t.menu.length ? `Lihat ${t.menu.length} menu` : 'Lihat profil stand';
  return `<article class="tenant-card gf-card">
    <div class="gf-header"><a href="${detail}" class="gf-thumb-wrap" aria-label="Lihat ${teks(t.nama)}">${img(t.foto, '', 'stand')}</a>
    <div class="gf-info"><h3 class="gf-title"><a href="${detail}">${teks(t.nama)}</a></h3>
    <div class="gf-meta-row">${nilai}${kategori ? '<span class="gf-sep" aria-hidden="true">·</span><span>' + teks(kategori) + '</span>' : ''}</div>
    <div class="gf-campus-row"><span class="gf-campus-label">
      <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
      Kampus ${teks(t.kampus)} UNUSA</span><span class="gf-sep" aria-hidden="true">·</span><span class="gf-pay-label">Tunai &amp; QRIS</span></div>
    ${jam ? `<div class="gf-campus-row gf-hours-row">${badgeBuka(t)}<span>Jam buka ${teks(jam)}</span></div>` : ''}
    <div class="gf-tags-row">${ringkas.nilai >= 4.5 ? '<span class="gf-tag-pill is-emerald">Rating Tinggi</span>' : ''}<span class="gf-tag-pill">${teks(mulai)}</span></div></div></div>
    ${blokMenu}
    ${ulasan ? `<div class="gf-review-snippet"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" style="flex-shrink:0"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span class="gf-review-snippet-text">“${teks(ulasan.komentar)}”</span></div>` : ''}
    <div class="gf-footer"><a class="gf-footer-link" href="${detail}">${teksKunjungi}
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg></a>
    <a class="gf-footer-review-btn" href="${surveiUrl(t)}">Beri Ulasan</a></div></article>`;
}

export function katalog(daftar, params) {
  if (id('previewStatus').hidden) muatSlide().catch(() => {});
  const hasil = filterKatalog(daftar, params);
  const tanpaKampus = new URLSearchParams(params);
  tanpaKampus.delete('kampus');
  const basisHitung = filterKatalog(daftar, tanpaKampus);
  const kampus = params.get('kampus') ? 'KAMPUS_' + params.get('kampus') : 'ALL';
  id('searchTenantInput').value = params.get('q') || '';
  id('publicCategoryFilter').value = params.get('kategori') || 'ALL';
  id('publicSortSelect').value = params.get('urut') || 'default';
  for (const tombol of id('publicCampusFilterBar').querySelectorAll('[data-campus]')) {
    const kode = tombol.dataset.campus;
    const aktif = kode === kampus;
    tombol.classList.toggle('active', aktif);
    tombol.setAttribute('aria-pressed', aktif);
    tombol.querySelector('.badge').textContent = kode === 'ALL'
      ? basisHitung.length
      : basisHitung.filter(t => 'KAMPUS_' + t.kampus === kode).length;
  }
  for (const el of id('facilityGrid').children) {
    const aktif = (el.dataset.campus || 'ALL') === kampus;
    el.hidden = !aktif;
    if (aktif) el.style.display = el.dataset.campus ? 'block' : 'flex';
  }
  id('tenantGrid').innerHTML = hasil.map(t => kartu(t, params)).join('');
  id('noResultsMessage').style.display = hasil.length ? 'none' : 'block';
  id('jumlahHasil').textContent = hasil.length + ' stand ditemukan';
}

const awalTombol = id('publicCampusFilterBar').querySelector('button[data-campus="KAMPUS_A"]').cloneNode(true);
const awalFasilitas = id('facilityGrid').querySelector('.facility-card').cloneNode(true);

function tautanLokasi(kartuElemen, nama, alamat) {
  const halaman = new URL('https://www.google.com/maps/search/');
  halaman.search = new URLSearchParams({ api: '1', query: [nama, alamat].filter(Boolean).join(', ') });
  const kepala = kartuElemen.querySelector('.facility-card-header').cloneNode(true);
  const tautan = document.createElement('a');
  tautan.className = 'facility-card facility-map-card';
  tautan.dataset.campus = kartuElemen.dataset.campus;
  tautan.href = halaman.href;
  tautan.target = '_blank';
  tautan.rel = 'noopener noreferrer';
  kepala.querySelector('.facility-title').textContent = 'Lokasi ' + nama;
  const ikon = kepala.querySelector('svg');
  ikon.setAttribute('aria-hidden', 'true');
  ikon.innerHTML = '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>';
  const cta = document.createElement('span');
  cta.className = 'gf-footer-link';
  cta.textContent = 'Lihat lokasi kampus di Google Maps';
  tautan.setAttribute('aria-label', cta.textContent + ' · ' + nama);
  tautan.append(kepala, cta);
  kartuElemen.after(tautan);
}

for (const kartuElemen of id('facilityGrid').querySelectorAll('.facility-card')) {
  const nama = kartuElemen.querySelector('.facility-title').textContent.replace(/^Fasilitas Kantin:\s*/, '');
  const alamat = kartuElemen.querySelector('.facility-item').textContent.replace(/^Lokasi:\s*/, '');
  tautanLokasi(kartuElemen, nama, alamat);
}

export function kampusKatalog(daftar) {
  const bar = id('publicCampusFilterBar');
  const fasilitas = id('facilityGrid');
  bar.querySelectorAll('button:not([data-campus="ALL"])').forEach(button => button.remove());
  fasilitas.querySelectorAll('.facility-card').forEach(card => card.remove());
  for (const { kode, nama, alamat, fasilitas: info } of daftar) {
    const tombol = awalTombol.cloneNode(true);
    tombol.dataset.campus = 'KAMPUS_' + kode;
    tombol.firstElementChild.textContent = 'Kampus ' + kode;
    tombol.lastElementChild.removeAttribute('id');
    bar.append(tombol);
    const card = awalFasilitas.cloneNode(true);
    card.dataset.campus = tombol.dataset.campus;
    card.querySelector('.facility-title').textContent = 'Fasilitas Kantin: ' + nama;
    const [lokasi, rincian] = card.querySelectorAll('.facility-item');
    lokasi.replaceChildren(lokasi.firstElementChild, ' ' + (alamat || 'Alamat sedang dilengkapi.'));
    rincian.replaceChildren(rincian.firstElementChild, ' ' + (info || 'Informasi fasilitas kantin sedang dilengkapi.'));
    fasilitas.append(card);
    tautanLokasi(card, nama, alamat);
  }
}

let kategoriDetailAktif = 'ALL';
let kataMenuDetail = '';
const tabMenu = id('detailMenuCatTabs');
const bungkusCariMenu = document.createElement('div');
bungkusCariMenu.className = 'detail-menu-search-wrap';
bungkusCariMenu.hidden = true;
const inputCariMenu = document.createElement('input');
inputCariMenu.type = 'search';
inputCariMenu.id = 'detailMenuSearchInput';
inputCariMenu.className = 'form-control';
inputCariMenu.placeholder = 'Cari menu di stand ini…';
inputCariMenu.setAttribute('aria-label', 'Cari menu di stand ini');
bungkusCariMenu.append(inputCariMenu);
tabMenu.before(bungkusCariMenu);

let tenantAktifDetail = null;
inputCariMenu.addEventListener('input', () => {
  kataMenuDetail = inputCariMenu.value.trim().toLocaleLowerCase('id');
  if (tenantAktifDetail) menuDetail(tenantAktifDetail, kategoriDetailAktif);
});

function kartuMenuAndalan(m) {
  const habis = m.tersedia === false;
  const labelKat = labelKategori(m.kategori);
  return `<article class="menu-featured-card${habis ? ' is-habis' : ''}">
    <div class="menu-featured-img-wrap">
      ${img(m.foto, '', 'menu')}
      <span class="menu-featured-badge">★ Menu Andalan</span>
      ${habis ? '<span class="menu-sold-pill">Habis</span>' : ''}
    </div>
    <div class="menu-featured-body">
      <h3 class="menu-featured-title">${teks(m.nama)}</h3>
      ${m.deskripsi ? `<p class="menu-featured-desc">${teks(m.deskripsi)}</p>` : ''}
      <div class="menu-featured-footer">
        <span class="menu-featured-price">${harga(m.harga)}</span>
        <span class="menu-row-cat">${teks(labelKat)}</span>
      </div>
    </div>
  </article>`;
}

function barisMenuReguler(m) {
  const habis = m.tersedia === false;
  const labelKat = labelKategori(m.kategori);
  const urlFoto = foto(m.foto);
  return `<article class="menu-row-card${habis ? ' is-habis' : ''}${urlFoto ? '' : ' is-no-photo'}">
    <div class="menu-row-info">
      <div class="menu-row-head">
        <h3 class="menu-row-title">${teks(m.nama)}</h3>
        ${habis ? '<span class="menu-sold-inline">Habis</span>' : ''}
      </div>
      ${m.deskripsi ? `<p class="menu-row-desc">${teks(m.deskripsi)}</p>` : ''}
      <div class="menu-row-meta">
        <span class="menu-row-price">${harga(m.harga)}</span>
        <span class="menu-row-dot" aria-hidden="true">·</span>
        <span class="menu-row-cat">${teks(labelKat)}</span>
      </div>
    </div>
    ${urlFoto ? `<div class="menu-row-thumb"><img src="${teks(urlFoto)}" alt="" loading="lazy" decoding="async"></div>` : ''}
  </article>`;
}

export function menuDetail(t, kategori = 'ALL') {
  tenantAktifDetail = t;
  kategoriDetailAktif = kategori;
  const adaMenu = t.menu.length > 0;
  tabMenu.hidden = !adaMenu;
  bungkusCariMenu.hidden = t.menu.length <= 6;
  const daftar = t.menu.filter(m =>
    (kategori === 'ALL' || kunciKategori(m.kategori) === kunciKategori(kategori)) &&
    (!kataMenuDetail || [m.nama, m.deskripsi].join(' ').toLocaleLowerCase('id').includes(kataMenuDetail))
  );
  for (const btn of tabMenu.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.cat === kategori);
    btn.setAttribute('aria-pressed', btn.dataset.cat === kategori);
  }
  const tersedia = daftar.filter(m => m.tersedia !== false).length;
  const habis = daftar.length - tersedia;
  id('detailMenuCountBadge').textContent = !adaMenu
    ? 'Menu sedang disiapkan'
    : habis > 0 ? `${tersedia} tersedia · ${habis} habis` : `${tersedia} menu`;
  const pesanKosong = !adaMenu
    ? 'Daftar menu untuk stand ini sedang dalam proses pengisian oleh pengelola kantin.'
    : kataMenuDetail
      ? 'Tidak ada menu yang cocok dengan pencarian Anda.'
      : 'Belum ada menu pada kategori ini.';

  if (!daftar.length) {
    id('detailMenuGrid').innerHTML = `<p class="empty-note">${pesanKosong}</p>`;
    return;
  }

  const andalan = daftar.filter(m => m.andalan);
  const reguler = daftar.filter(m => !m.andalan);
  const duaTingkat = andalan.length > 0 && reguler.length > 0;

  let html = '';
  if (andalan.length) {
    html += `<div class="menu-tier-section">
      ${duaTingkat ? '<div class="menu-tier-label">Menu Andalan</div>' : ''}
      <div class="menu-tier-featured">${andalan.map(kartuMenuAndalan).join('')}</div>
    </div>`;
  }
  if (reguler.length) {
    html += `<div class="menu-tier-section">
      ${duaTingkat ? '<div class="menu-tier-label">Daftar Menu</div>' : ''}
      <div class="menu-tier-regular">${reguler.map(barisMenuReguler).join('')}</div>
    </div>`;
  }
  id('detailMenuGrid').innerHTML = html;
}

const deskripsiTenant = id('detailTenantDesc');
const jamTenant = document.createElement('div');
jamTenant.className = 'status-note detail-jam-bar';
deskripsiTenant.after(jamTenant);

const badgeBayarDetail = document.createElement('span');
badgeBayarDetail.className = 'gf-tag-pill';
badgeBayarDetail.textContent = 'Tunai & QRIS';
id('detailCampusBadge').after(badgeBayarDetail);

const judulAspek = id('detailAspectGrid')?.previousElementSibling;
if (judulAspek) judulAspek.textContent = 'Detail Kepuasan Pelanggan';

const subjudulUlasan = id('detailReviewsList')?.previousElementSibling?.querySelector('p');
if (subjudulUlasan) subjudulUlasan.textContent = 'Ulasan terverifikasi dari sivitas akademika dan pengunjung UNUSA';
const penyebutDetail = id('detailAvgScore')?.nextElementSibling;
if (penyebutDetail) penyebutDetail.textContent = '/ 5,0';

export function detail(t, kembali) {
  const nilai = statistikTenant(t);
  const labelKampus = 'Kampus ' + t.kampus + ' UNUSA';
  const remahKampus = id('detailBreadcrumbCampus');
  remahKampus.innerHTML = `<a href="/?kampus=${encodeURIComponent(t.kampus)}" style="color: inherit; text-decoration: underline;">${teks(labelKampus)}</a>`;
  id('detailCampusBadge').textContent = labelKampus;
  id('detailBreadcrumbName').textContent = id('detailTenantName').textContent = t.nama;
  deskripsiTenant.textContent = t.deskripsi || 'Stand kantin kampus UNUSA.';
  const jam = jamOperasional(t);
  jamTenant.innerHTML = jam
    ? `${badgeBuka(t)}<span>Jam buka ${teks(jam)}</span>`
    : '<span>Jam operasional sedang dilengkapi pengelola.</span>';
  const banner = id('detailTenantBannerImg');
  const path = foto(t.foto);
  banner.hidden = !path;
  banner.parentElement.classList.toggle('is-empty-banner', !path);
  if (path) banner.src = path;
  else banner.removeAttribute('src');
  banner.alt = 'Foto ' + t.nama;
  const skorEl = id('detailAvgScore');
  const belumDinilai = nilai.nilai == null;
  skorEl.textContent = belumDinilai ? 'Belum ada penilaian' : skor(nilai.nilai);
  skorEl.classList.toggle('is-empty-score', belumDinilai);
  skorEl.nextElementSibling.hidden = belumDinilai;
  id('detailStarContainer').innerHTML = belumDinilai ? '' : bintangHtml(nilai.nilai);
  id('detailReviewCount').textContent = nilai.jumlah + ' ulasan';
  id('detailAspectGrid').innerHTML = aspek.map((nama, i) => {
    const val = nilai.aspek[i];
    const persen = val != null ? Math.max(0, Math.min(100, Math.round((val / 5) * 100))) : 0;
    const rendah = val != null && val < 4.2;
    return `<div class="aspect-box aspect-box-bar${rendah ? ' is-low-aspect' : ''}">
      <div class="aspect-box-top"><span>${nama}</span><strong>${val != null ? skor(val) + ' / 5' : '—'}</strong></div>
      <div class="aspect-progress-track" aria-hidden="true"><div class="aspect-progress-fill" style="width:${persen}%"></div></div>
    </div>`;
  }).join('');
  id('detailReviewsList').innerHTML = t.ulasan.filter(u => u.komentar)
    .map(u => {
      const tgl = formatWaktuUlasan(u.waktu);
      const poin = Number.isFinite(u.nilai) ? u.nilai : (Array.isArray(u.aspek) && u.aspek.length ? u.aspek.reduce((a, b) => a + b, 0) / u.aspek.length : null);
      return `<article class="review-card">
        <div class="review-card-head">
          <div class="review-card-author">
            <strong>${teks(u.nama_pengulas || u.status || 'Pelanggan')}</strong>
            ${u.status && u.nama_pengulas ? `<span class="badge-role-subtle">${teks(u.status)}</span>` : ''}
          </div>
          <div class="review-card-meta">
            ${poin != null ? `<span class="review-card-score">★ ${skor(poin)}</span>` : ''}
            ${tgl ? `<time class="review-card-date">${teks(tgl)}</time>` : ''}
          </div>
        </div>
        <p>${teks(u.komentar)}</p>
      </article>`;
    })
    .join('') || '<p class="empty-note">Belum ada komentar ulasan untuk stand ini.</p>';

  const kataKatalog = new URL(kembali, location.origin).searchParams.get('q') || '';
  inputCariMenu.value = kataKatalog && t.menu.length > 6 && t.menu.some(m => m.nama.toLocaleLowerCase('id').includes(kataKatalog.toLocaleLowerCase('id')))
    ? kataKatalog
    : '';
  kataMenuDetail = inputCariMenu.value.trim().toLocaleLowerCase('id');

  for (const link of id('screen-public-tenant-detail').querySelectorAll('[data-survey-link]')) link.href = surveiUrl(t);
  for (const link of id('screen-public-tenant-detail').querySelectorAll('[data-katalog-link]')) link.href = kembali;
  menuDetail(t, 'ALL');
}
