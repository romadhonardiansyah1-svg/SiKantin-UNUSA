import { aspek, harga, skor, statistik } from '../publik/katalog.js';
import { mulaiMuat } from '../muat.js';
import { profilAktif } from '../api.js';

export const rute = {
  '/pratinjau/admin': ['admin-dashboard', 'Dasbor analitik pengelola kantin'],
  '/pratinjau/admin/kampus': ['admin-campuses', 'Manajemen kampus'],
  '/pratinjau/admin/tenant': ['admin-tenants', 'Tenant & kode QR'],
  '/pratinjau/admin/tenant/baru': ['admin-tenant-form', 'Tambah tenant'],
  '/pratinjau/admin/menu': ['admin-menus', 'Katalog menu'],
  '/pratinjau/admin/pertanyaan': ['admin-questions', 'Butir pertanyaan'],
  '/pratinjau/admin/ulasan': ['admin-reviews', 'Moderasi ulasan'],
  '/pratinjau/admin/laporan': ['admin-report', 'Laporan evaluasi'],
  '/pratinjau/admin/qr': ['admin-qr-print', 'Kartu QR meja'],
  '/pratinjau/pemilik': ['tenant-dashboard', 'Portal evaluasi pemilik']
};
export const id = key => document.getElementById(key);
export const isi = (key, value) => { const el = id(key); if (el) el.textContent = value; };
const val = key => id(key)?.value || '';
const tanggal = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium' });
const jam = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' });
const nilai = data => data.jumlah ? skor(data.nilai) : '—';
const charts = [];
let sumber;
let events;

const labelFilterOtomatis = {
  adminDashboardCampusFilter: 'Filter kampus dasbor',
  adminTenantsFilterCampus: 'Filter kampus tenant',
  adminMenusFilterTenant: 'Filter tenant menu',
  adminMenusFilterCategory: 'Filter kategori menu',
  adminReviewsFilterTenant: 'Filter tenant ulasan',
  adminReviewsFilterStatus: 'Filter status ulasan',
  reportFilterCampus: 'Filter kampus laporan',
  reportFilterTenant: 'Filter tenant laporan',
  reportFilterPeriod: 'Filter periode laporan',
  qrPrintTenantSelect: 'Pilih tenant kartu QR'
};

export function tutupInternal() {
  events?.abort();
  document.body.classList.remove('qr-print-open');
  for (const chart of charts.splice(0)) chart.destroy();
  id('screen-internal').replaceChildren();
}

async function templates() {
  if (!sumber) {
    mulaiMuat('/admin-ui/layar');
    sumber = fetch('/admin-ui/layar', { signal: AbortSignal.timeout?.(15000) }).then(async response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return new DOMParser().parseFromString(await response.text(), 'text/html');
    }).catch(error => {
      sumber = null;
      throw new Error('Tampilan dasbor belum dapat dimuat.', { cause: error });
    });
  }
  return sumber;
}

export function tabel(key, baris) {
  const body = id(key);
  body.replaceChildren();
  if (!baris.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = body.closest('table').tHead.rows[0].cells.length;
    cell.textContent = 'Tidak ada data untuk pilihan ini.';
    return;
  }
  for (const row of baris) {
    const tr = body.insertRow();
    for (const value of row) {
      const cell = tr.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value;
    }
  }
}
export function tautan(url, nama) {
  const a = document.createElement('a');
  a.href = url;
  a.textContent = nama;
  a.className = 'btn btn-outline preview-action';
  return a;
}
function pilihTenant(key, tenants, semua = true) {
  const el = id(key);
  if (!el) return;
  const options = tenants.map(t => new Option(t.nama, t.slug));
  el.replaceChildren(...(semua ? [new Option('Semua tenant', '')] : []), ...options);
}
const kampus = (key, t) => !Number(val(key)) || 'ABC'[Number(val(key)) - 1] === t.kampus;
const cocok = (key, t) => !val(key) || val(key) === t.slug;
const cari = (key, ...values) => values.join(' ').toLocaleLowerCase('id').includes(val(key).trim().toLocaleLowerCase('id'));
const tanggapan = tenants => tenants.flatMap(t => t.ulasan.map(u => ({ t, u }))).sort((a, b) => b.u.waktu.localeCompare(a.u.waktu));

export function grafik(key, judul, tipe, labels, data) {
  const canvas = id(key);
  const formatAngka = v => v == null ? '—' : (Number.isInteger(v) ? v : skor(v));
  canvas.setAttribute('aria-label', judul + '. ' + labels.map((l, i) => l + ' ' + formatAngka(data[i])).join(', '));
  const warnaSemantik = tipe === 'bar'
    ? data.map(v => v == null ? '#cbd5e1' : v < 3.5 ? '#dc2626' : v < 4.2 ? '#d97706' : '#059669')
    : 'rgba(5, 150, 105, 0.10)';
  const warnaGaris = tipe === 'bar'
    ? data.map(v => v == null ? '#94a3b8' : v < 3.5 ? '#b91c1c' : v < 4.2 ? '#b45309' : '#047857')
    : '#047857';
  const old = window.Chart.getChart(canvas);
  if (old) {
    old.data.labels = labels;
    old.data.datasets[0].data = data;
    old.data.datasets[0].backgroundColor = warnaSemantik;
    old.data.datasets[0].borderColor = warnaGaris;
    old.update('none');
    return;
  }
  const chart = new window.Chart(canvas, {
    type: tipe, data: { labels, datasets: [{ label: judul, data, borderColor: warnaGaris,
      backgroundColor: warnaSemantik,
      borderWidth: tipe === 'bar' ? 1 : 2, borderRadius: 6, fill: tipe === 'line', tension: .3 }] },
    options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, suggestedMax: tipe === 'bar' ? 5 : undefined, ticks: { precision: tipe === 'line' ? 0 : 1 } } } }
  });
  charts.push(chart);
}
function diagram(a, b, ulasan) {
  const s = statistik(ulasan);
  const daftarJam = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');
  const perJam = Array(24).fill(0);
  for (const u of ulasan) perJam[Number(jam.format(new Date(u.waktu)))]++;
  grafik(a, 'Rata-rata penilaian', 'bar', aspek, s.aspek.map(v => v ?? 0));
  grafik(b, 'Sebaran jam ulasan', 'line', daftarJam, perJam);
}
function komentar(key, daftar) {
  const list = id(key);
  list.replaceChildren();
  if (!daftar.length) { list.textContent = 'Belum ada ulasan.'; return; }
  for (const { t, u } of daftar) {
    const item = document.createElement('article');
    item.className = 'review-card';
    const strong = document.createElement('strong');
    strong.textContent = t.nama + ' · ' + u.status + ' · ' + tanggal.format(new Date(u.waktu));
    const p = document.createElement('p');
    p.textContent = u.komentar;
    item.append(strong, p);
    list.append(item);
  }
}
function tandaiSkorPratinjau(idElemen, angka) {
  const el = id(idElemen);
  const kartu = el?.closest('.stat-card') || el?.parentElement?.parentElement;
  if (!kartu) return;
  kartu.classList.remove('is-kpi-danger', 'is-kpi-warning', 'is-kpi-good');
  if (angka == null || !Number.isFinite(angka)) return;
  if (angka < 3.5) kartu.classList.add('is-kpi-danger');
  else if (angka < 4.2) kartu.classList.add('is-kpi-warning');
  else if (angka >= 4.5) kartu.classList.add('is-kpi-good');
}
function dasbor(daftar) {
  const ts = daftar.filter(t => kampus('adminDashboardCampusFilter', t));
  const ulasan = tanggapan(ts);
  const s = statistik(ulasan.map(x => x.u));
  isi('adminStatTenants', ts.length);
  isi('adminStatMenus', ts.reduce((n, t) => n + t.menu.length, 0));
  isi('adminStatReviews', s.jumlah);
  isi('adminStatAvgRating', nilai(s));
  tandaiSkorPratinjau('adminStatAvgRating', s.nilai);
  const rendah = ts.map(t => ({ t, s: statistik(t.ulasan) })).filter(x => x.s.jumlah && x.s.nilai < 4.2);
  id('adminAttentionCard').hidden = !rendah.length;
  id('adminAttentionList').replaceChildren(...rendah.map(({ t, s: st }) => tautan('/pratinjau/admin/laporan', t.nama + ' · ' + skor(st.nilai))));
  const top = ts.map(t => ({ t, s: statistik(t.ulasan) })).filter(x => x.s.jumlah).sort((a, b) => b.s.nilai - a.s.nilai).slice(0, 5);
  id('adminDashboardTopTenantsList').replaceChildren(...top.map(({ t, s: st }) => tautan('/pratinjau/admin/laporan', t.nama + ' · ' + skor(st.nilai))));
  tabel('adminDashboardLatestReviewsBody', ulasan.slice(0, 5).map(({ t, u }) => [tanggal.format(new Date(u.waktu)), t.nama, u.status, skor(statistik([u]).nilai), u.komentar]));
  diagram('aspectChart', 'peakHoursChart', ulasan.map(x => x.u));
}
function laporan(daftar) {
  const ts = daftar.filter(t => kampus('reportFilterCampus', t) && cocok('reportFilterTenant', t));
  const ulasan = tanggapan(ts);
  const s = statistik(ulasan.map(x => x.u));
  isi('periodeContoh', id('reportFilterPeriod').selectedOptions[0].textContent + ' · Data contoh');
  isi('waktuLaporan', 'Dicetak ' + tanggal.format(new Date()));
  isi('reportKpiReviews', s.jumlah);
  isi('reportKpiAvg', nilai(s));
  isi('reportKpiStatus', 'Kriteria belum ditetapkan');
  tabel('evaluationReportTableBody', ts.map((t, i) => {
    const st = statistik(t.ulasan);
    return [i + 1, t.nama, t.kampus, '—', ...st.aspek.map(v => v == null ? '—' : skor(v)), nilai(st), st.jumlah, '—'];
  }));
  komentar('reportCommentsList', ulasan);
  diagram('reportAspectChart', 'reportPeakChart', ulasan.map(x => x.u));
}
function proses(key, daftar) {
  if (key === 'admin-dashboard') return dasbor(daftar);
  if (key === 'admin-report') return laporan(daftar);
  if (key === 'admin-tenants') {
    const ts = daftar.filter(t => kampus('adminTenantsFilterCampus', t) && cari('adminTenantsSearch', t.nama, t.stand));
    isi('adminTenantsCountBadge', ts.length + ' tenant');
    tabel('adminTenantsTableBody', ts.map(t => [t.stand + ' · ' + t.nama, t.kampus, '—', '—', nilai(statistik(t.ulasan)) + ' / ' + t.ulasan.length + ' ulasan', 'Belum terbit', tautan('/pratinjau/admin/qr?tenant=' + t.slug, 'Kartu QR')]));
  } else if (key === 'admin-menus') {
    const menu = daftar.filter(t => cocok('adminMenusFilterTenant', t)).flatMap(t => t.menu.filter(m => (!val('adminMenusFilterCategory') || m.kategori.toLowerCase() === val('adminMenusFilterCategory')) && cari('adminMenusSearch', m.nama, t.nama)).map(m => [m.nama + ' · ' + m.kategori, t.nama, harga(m.harga), 'Tersedia', '—']));
    isi('adminMenusCountBadge', menu.length + ' menu');
    tabel('adminMenusTableBody', menu);
  } else if (key === 'admin-reviews') {
    const rows = tanggapan(daftar.filter(t => cocok('adminReviewsFilterTenant', t))).filter(({ t, u }) => ['', 'published'].includes(val('adminReviewsFilterStatus')) && cari('adminReviewsSearch', u.komentar, t.nama, u.status));
    isi('adminReviewsCountBadge', rows.length + ' ulasan');
    tabel('adminReviewsTableBody', rows.map(({ t, u }) => [tanggal.format(new Date(u.waktu)) + ' · ' + u.status, t.nama, nilai(statistik([u])) + ' · ' + u.komentar, 'Tayang', '—']));
  } else if (key === 'admin-qr-print') {
    const t = daftar.find(t => t.slug === val('qrPrintTenantSelect'));
    if (!t) return;
    isi('qrPrintStallCampusBadge', t.stand + ' · Kampus ' + t.kampus);
    isi('qrPrintTenantName', t.nama);
    isi('printQrContainer', 'QR belum diterbitkan.');
    isi('qrPrintFallbackUrl', '');
  } else if (key === 'tenant-dashboard') {
    const t = daftar.find(t => t.slug === 'warung-cak-min');
    id('screen-tenant-dashboard').querySelector('.badge-stall').textContent = t.stand;
    const penyebut = id('tenantKpiAvg')?.nextElementSibling;
    if (penyebut) penyebut.textContent = '/ 5,0';
    if (id('previewStatus')?.hidden) {
      const linkPub = id('screen-tenant-dashboard').querySelector('a[href^="/tenant/"]');
      if (linkPub) {
        linkPub.href = '/';
        linkPub.textContent = 'Buka Katalog Publik →';
      }
    }
    const s = statistik(t.ulasan);
    isi('tenantKpiAvg', nilai(s));
    tandaiSkorPratinjau('tenantKpiAvg', s.nilai);
    isi('tenantKpiMenus', t.menu.length);
    isi('tenantKpiReviews', s.jumlah);
    const idx = s.aspek.indexOf(Math.max(...s.aspek));
    isi('tenantKpiBestAspect', s.jumlah ? aspek[idx] : '—');
    isi('tenantKpiBestScore', s.jumlah ? skor(s.aspek[idx]) + ' / 5' : 'Belum ada penilaian');
    komentar('tenantPortalReviewsList', tanggapan([t]));
    diagram('tenantAspectChart', 'tenantPeakChart', t.ulasan);
  }
}

export async function pasangLayar(key, title, path, operasional = false) {
  const controller = new AbortController();
  events = controller;
  const { signal } = controller;
  const panel = id('screen-internal');
  const [doc] = await Promise.all([
    templates(),
    ['admin-dashboard', 'admin-report', 'tenant-dashboard'].includes(key) ? import('../vendor/chart-4.6.2.js') : null
  ]);
  if (signal.aborted) return null;
  const clone = nama => doc.getElementById(nama).content.cloneNode(true);
  const adminMode = key.startsWith('admin-') && key !== 'admin-qr-print';
  panel.classList.toggle('internal-admin', adminMode);
  document.body.classList.toggle('qr-print-open', key === 'admin-qr-print');
  panel.replaceChildren(clone(adminMode ? 'layout' : key));
  if (adminMode) {
    const mainDalam = panel.querySelector('main.admin-content');
    const divKonten = document.createElement('div');
    divKonten.className = 'admin-content';
    divKonten.setAttribute('role', 'region');
    divKonten.setAttribute('aria-label', title);
    divKonten.append(clone(key));
    mainDalam.replaceWith(divKonten);

    isi('adminTopbarTitle', title);
    isi('adminTopbarDate', operasional ? tanggal.format(new Date()) : 'Pratinjau · Data contoh');
    const avatar = panel.querySelector('.admin-topbar div[style*="border-radius:50%"]');
    if (avatar) avatar.textContent = 'P';
    if (operasional) {
      isi('adminTopbarRole', profilAktif?.identitas || 'Akun aktif');
    }
    const linkWebPublik = panel.querySelector('.admin-topbar a[href="/"]');
    if (linkWebPublik) linkWebPublik.setAttribute('aria-label', 'Buka Web Publik');

    const navQr = panel.querySelector('.admin-sidebar-nav a[href$="/admin/qr"]');
    if (navQr && !navQr.querySelector('svg')) {
      navQr.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"></path></svg><span>Kartu QR Meja</span>`;
    }
    if (!operasional) {
      const kembaliSidebar = panel.querySelector('.admin-sidebar a.btn-danger[href="/"]');
      if (kembaliSidebar) {
        kembaliSidebar.className = 'btn btn-outline btn-block sidebar-katalog-link';
        kembaliSidebar.textContent = '← Kembali ke Katalog';
      }
    }
  }
  if (operasional) {
    for (const link of panel.querySelectorAll('a[href^="/pratinjau/admin"]')) link.href = link.pathname.slice(10) + link.search;
  }
  for (const [idFilter, labelA11y] of Object.entries(labelFilterOtomatis)) {
    const kontrol = id(idFilter);
    if (kontrol && !kontrol.getAttribute('aria-label') && !panel.querySelector(`label[for="${idFilter}"]`)) {
      kontrol.setAttribute('aria-label', labelA11y);
    }
  }
  const kopPratinjau = !operasional && key === 'admin-report' ? panel.querySelector('.report-paper small') : null;
  if (kopPratinjau) {
    kopPratinjau.textContent = 'Kampus A UNUSA • Kampus B UNUSA • Kampus C UNUSA | Dokumen Pertimbangan Kontrak Sewa';
  }
  const klaimQrPratinjau = !operasional && key === 'admin-qr-print' ? panel.querySelector('.qr-print-card div[style*="color: #006837"]') : null;
  if (klaimQrPratinjau) {
    klaimQrPratinjau.textContent = 'Pindai langsung lewat kamera ponsel — tanpa perlu instal aplikasi.';
  }

  for (const a of panel.querySelectorAll('.admin-nav-item')) {
    const aktif = a.pathname === path || (key === 'admin-tenant-form' && a.pathname === (operasional ? '/admin/tenant' : '/pratinjau/admin/tenant'));
    a.classList.toggle('active', aktif);
    if (aktif) a.setAttribute('aria-current', 'page');
  }

  const mqLayarSempit = matchMedia('(max-width: 900px)');
  function sinkronInertSidebar() {
    const sb = id('adminSidebar');
    if (!sb) return;
    const terbuka = sb.classList.contains('open');
    sb.inert = mqLayarSempit.matches && !terbuka;
  }

  function panelSamping(buka) {
    const sb = id('adminSidebar');
    if (!sb) return;
    const terbuka = sb.classList.contains('open');
    sb.classList.toggle('open', buka);
    id('adminSidebarBackdrop')?.classList.toggle('open', buka);
    id('sidebarToggle')?.setAttribute('aria-expanded', buka);
    sinkronInertSidebar();
    if (buka) sb.querySelector('a, button')?.focus();
    if (!buka && terbuka) id('sidebarToggle')?.focus();
  }
  mqLayarSempit.addEventListener('change', () => {
    if (!mqLayarSempit.matches) panelSamping(false);
    sinkronInertSidebar();
  }, { signal });
  sinkronInertSidebar();

  let pemicu;
  const panelDrawer = panel.querySelector('.crud-drawer-panel');
  if (panelDrawer) {
    panelDrawer.setAttribute('role', 'dialog');
    panelDrawer.setAttribute('aria-modal', 'true');
  }
  function drawer(buka, tombolPemicu) {
    const box = panel.querySelector('.crud-drawer-panel');
    if (!box) return;
    box.classList.toggle('open', buka);
    id('crudDrawerBackdrop')?.classList.toggle('open', buka);
    box.inert = !buka;
    if (buka) {
      pemicu = tombolPemicu ?? pemicu;
      box.querySelector('[data-drawer="close"]')?.focus();
    } else pemicu?.focus?.();
  }
  drawer(false);
  panel.addEventListener('click', e => {
    const b = e.target.closest('button,[data-drawer],.crud-drawer-backdrop,.admin-sidebar-backdrop');
    if (!b) return;
    if (b.id === 'sidebarToggle') panelSamping(!id('adminSidebar').classList.contains('open'));
    if (b.id === 'adminSidebarBackdrop') panelSamping(false);
    if (b.dataset.drawer === 'open') drawer(true, b);
    if (b.dataset.drawer === 'close' || b.id === 'crudDrawerBackdrop') drawer(false);
    if (b.hasAttribute('data-print')) window.print();
  }, { signal });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      drawer(false);
      panelSamping(false);
      return;
    }
    if (e.key !== 'Tab') return;
    const box = panel.querySelector('.crud-drawer-panel.open');
    if (!box || box.inert) return;
    const fokusElemen = [...box.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')];
    if (!fokusElemen.length) return;
    const ujung = e.shiftKey ? fokusElemen[0] : fokusElemen.at(-1);
    if (document.activeElement === ujung) {
      e.preventDefault();
      (e.shiftKey ? fokusElemen.at(-1) : fokusElemen[0]).focus();
    }
  }, { signal });
  return { panel, signal, drawer };
}

export async function internal(path, katalogPublik) {
  const route = rute[path];
  if (!route) return false;
  const [key, title] = route;
  const context = await pasangLayar(key, title, path);
  if (!context) return false;
  const { panel, signal } = context;
  const perluStand = ['admin-tenants', 'admin-qr-print', 'tenant-dashboard'].includes(key);
  const standContoh = perluStand ? (await import('./stand-contoh.js')).kodeStand : null;
  if (signal.aborted) return false;
  const daftar = standContoh
    ? katalogPublik.map(t => ({ ...t, stand: standContoh[t.slug] ?? 'Belum ditetapkan' }))
    : katalogPublik;
  for (const k of ['adminMenusFilterTenant', 'adminReviewsFilterTenant', 'reportFilterTenant']) pilihTenant(k, daftar);
  pilihTenant('qrPrintTenantSelect', daftar, false);
  if (key === 'admin-qr-print') {
    const tujuan = new URLSearchParams(location.search).get('tenant');
    if (daftar.some(t => t.slug === tujuan)) id('qrPrintTenantSelect').value = tujuan;
  }
  panel.addEventListener('click', e => { if (e.target.closest('[data-filter]')) proses(key, daftar); }, { signal });
  panel.addEventListener('change', () => proses(key, daftar), { signal });
  panel.addEventListener('input', e => { if (e.target.matches('input[type="text"],input[type="search"]')) proses(key, daftar); }, { signal });
  panel.addEventListener('submit', e => e.preventDefault(), { signal });
  proses(key, daftar);
  return true;
}
