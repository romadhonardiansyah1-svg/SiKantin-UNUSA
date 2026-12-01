import { api } from '../api.js';
import { grafik, id, isi, tabel, tautan } from '../admin-ui/pratinjau.js';
import { aspek, jamOperasional, skor } from '../publik/katalog.js';
import { admin, jalankan, pesanDi, pilih, tanggal, unduh, val } from '../admin/kontrol.js';

const nilai = x => x == null ? '—' : skor(x);
const daftarJam = Array.from({ length: 24 }, (_, jam) => String(jam).padStart(2, '0') + ':00');
const periode = { '3_months': 3, '6_months': 6, '1_year': 12 };

function tandaiKpiSkor(idElemen, angka) {
  const el = id(idElemen);
  const kartu = el?.closest('.stat-card') || el?.parentElement?.parentElement;
  if (!kartu) return;
  kartu.classList.remove('is-kpi-danger', 'is-kpi-warning', 'is-kpi-good');
  if (angka == null || !Number.isFinite(angka)) return;
  if (angka < 3.5) kartu.classList.add('is-kpi-danger');
  else if (angka < 4.2) kartu.classList.add('is-kpi-warning');
  else if (angka >= 4.5) kartu.classList.add('is-kpi-good');
}

function grafikLaporan(a, b, laporan) {
  grafik(a, 'Skor per aspek', 'bar', aspek, laporan.statistik.aspek);
  grafik(b, 'Waktu pengisian ulasan (WIB)', 'line', daftarJam, laporan.jam);
  const bagianJam = id(b).parentElement.parentElement;
  bagianJam.querySelector('h3,h4').textContent = 'Waktu pengisian ulasan (WIB)';
  const p = bagianJam.querySelector('p');
  const puncak = Math.max(...laporan.jam);
  if (p) p.textContent = puncak ? 'Paling banyak pada ' + daftarJam[laporan.jam.indexOf(puncak)] + ' WIB.' : 'Belum ada ulasan pada periode ini.';
}

function komentar(key, rows) {
  const list = id(key);
  list.replaceChildren();
  const tampil = rows.filter(u => u.komentar);
  if (!tampil.length) { list.textContent = 'Belum ada komentar pada periode ini.'; return; }
  for (const u of tampil) {
    const item = document.createElement('article');
    item.className = 'review-card';
    const label = document.createElement('strong');
    label.textContent = [u.nama_pengulas || 'Pelanggan', u.status, u.tenant, tanggal.format(new Date(u.waktu)) + ' WIB']
      .filter(Boolean).join(' · ');
    const isiTeks = document.createElement('p');
    isiTeks.textContent = u.komentar;
    item.append(label, isiTeks);
    list.append(item);
  }
}

function pastikanKartuMenu(wadahInduk, idTabel, tampilkanTenant) {
  let kartu = wadahInduk.querySelector('[data-rekap-menu]');
  if (kartu) return kartu;
  kartu = document.createElement('div');
  kartu.dataset.rekapMenu = '';
  kartu.className = 'menu-analytics-card';
  kartu.innerHTML = `
    <h3 class="menu-analytics-title">Rekapitulasi Penilaian per Menu</h3>
    <p class="menu-analytics-sub">Berdasarkan menu yang dipilih pelanggan saat mengisi ulasan tayang pada periode ini.</p>
    <div class="data-table-wrapper" tabindex="0">
      <table class="data-table">
        <thead>
          <tr>
            <th>No</th>
            <th>Nama Menu</th>
            ${tampilkanTenant ? '<th>Tenant</th>' : ''}
            <th>Jumlah Diulas</th>
            <th>Skor Rerata Ulasan</th>
          </tr>
        </thead>
        <tbody id="${idTabel}"></tbody>
      </table>
    </div>`;
  return kartu;
}

function isiTabelMenu(idTabel, daftarMenu, tampilkanTenant) {
  const body = id(idTabel);
  if (!body) return;
  if (!daftarMenu?.length) {
    body.replaceChildren();
    const cell = body.insertRow().insertCell();
    cell.colSpan = tampilkanTenant ? 5 : 4;
    cell.textContent = 'Belum ada menu yang dipilih pelanggan pada ulasan periode ini.';
    return;
  }
  tabel(idTabel, daftarMenu.map((m, i) => {
    const baris = [i + 1, m.nama];
    if (tampilkanTenant) baris.push(m.tenant || '—');
    baris.push(m.jumlah + ' ulasan', m.nilai != null ? '★ ' + nilai(m.nilai) + ' / 5,0' : '—');
    return baris;
  }));
}

const lihatLaporan = params => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
  return api('/laporan' + (query.size ? '?' + query : ''));
};

export async function dasbor({ panel, signal }) {
  const [kampus, laporan] = await Promise.all([admin('kampus'), lihatLaporan({})]);
  if (signal.aborted) return;
  pilih('adminDashboardCampusFilter', kampus, k => k.nama, 'Semua kampus');
  isi('adminSumberUlasan', 'Ringkasan ulasan yang tayang.');
  const filter = id('adminDashboardCampusFilter');
  const status = pesanDi(panel.querySelector('#screen-admin-dashboard'));
  const kartuPerhatian = id('adminAttentionCard');
  const daftarPerhatian = id('adminAttentionList');

  function gambar(data) {
    isi('adminStatTenants', data.per_tenant.length);
    isi('adminStatMenus', data.jumlah_menu);
    isi('adminStatReviews', data.statistik.jumlah);
    isi('adminStatAvgRating', nilai(data.statistik.nilai));
    tandaiKpiSkor('adminStatAvgRating', data.statistik.nilai);
    grafikLaporan('aspectChart', 'peakHoursChart', data);
    tabel('adminDashboardLatestReviewsBody', data.ulasan.slice(0, 5).map(u =>
      [tanggal.format(new Date(u.waktu)) + ' WIB', u.tenant, u.status, nilai(u.nilai), u.komentar || '—']));
    const list = id('adminDashboardTopTenantsList');
    const top = data.per_tenant.filter(t => t.statistik.nilai != null)
      .sort((a, b) => b.statistik.nilai - a.statistik.nilai).slice(0, 5);
    list.replaceChildren(...top.map(t => tautan('/admin/laporan?tenant=' + t.id, t.nama + ' · ' + nilai(t.statistik.nilai))));
    if (!top.length) list.textContent = 'Belum ada penilaian.';

    const perhatian = data.per_tenant.filter(t =>
      (t.statistik.nilai != null && t.statistik.nilai < 4.2) ||
      ['akan_habis', 'berakhir'].includes(t.status_kontrak)
    );
    if (kartuPerhatian && daftarPerhatian) {
      kartuPerhatian.hidden = !perhatian.length;
      if (perhatian.length) {
        const sub = kartuPerhatian.querySelector('.attention-header strong');
        if (sub) sub.textContent = 'Tenant Perlu Perhatian (Skor < 4,2 atau Kontrak Berakhir)';
        daftarPerhatian.replaceChildren(...perhatian.map(t => {
          const alasan = [];
          if (t.statistik.nilai != null && t.statistik.nilai < 4.2) alasan.push('Skor ' + nilai(t.statistik.nilai));
          if (t.status_kontrak === 'berakhir') alasan.push('Kontrak berakhir');
          else if (t.status_kontrak === 'akan_habis') alasan.push('Kontrak akan habis');
          return tautan('/admin/laporan?tenant=' + t.id, `${t.nama} (Kampus ${t.kampus}) · ${alasan.join(' · ')}`);
        }));
      }
    }
  }
  gambar(laporan);
  filter.addEventListener('change', async () => {
    const dipilih = filter.value;
    status('');
    try {
      const data = await lihatLaporan({ kampus: dipilih });
      if (!signal.aborted && filter.value === dipilih) gambar(data);
    } catch (error) { status(error.message); }
  }, { signal });
}

export async function laporanAdmin({ panel, signal }) {
  const [kampus, tenant] = await Promise.all([admin('kampus'), admin('tenant')]);
  if (signal.aborted) return;
  pilih('reportFilterCampus', kampus, k => k.nama, 'Semua kampus');
  const kopKampus = panel.querySelector('.report-paper small');
  if (kopKampus && kampus.length) {
    kopKampus.textContent = kampus.filter(k => k.aktif).map(k => k.nama).join(' • ') + ' | Dokumen Pertimbangan Kontrak Sewa';
  }
  isi('reportSumber', 'Skor dihitung dari jawaban aspek inti pada ulasan yang tayang.');
  isi('reportTanda', 'Pengelola kantin');

  function perbaruiOpsiTenant() {
    const idKampus = val('reportFilterCampus');
    const sebelumnya = val('reportFilterTenant');
    const sesuai = idKampus ? tenant.filter(t => t.kampus_id === idKampus) : tenant;
    pilih('reportFilterTenant', sesuai, t => t.nama, 'Semua tenant');
    if (sesuai.some(t => t.id === sebelumnya)) id('reportFilterTenant').value = sebelumnya;
  }
  perbaruiOpsiTenant();

  const kueriAwal = new URLSearchParams(location.search);
  const kampusAwal = kueriAwal.get('kampus');
  const tenantAwal = kueriAwal.get('tenant');
  const periodeAwal = kueriAwal.get('periode');
  if (kampus.some(k => k.id === kampusAwal)) {
    id('reportFilterCampus').value = kampusAwal;
    perbaruiOpsiTenant();
  }
  if (tenant.some(t => t.id === tenantAwal)) id('reportFilterTenant').value = tenantAwal;
  if (periodeAwal && [...id('reportFilterPeriod').options].some(o => o.value === periodeAwal)) {
    id('reportFilterPeriod').value = periodeAwal;
  }

  const tabelEvaluasi = id('evaluationReportTable')?.closest('.data-table-wrapper')?.parentElement;
  if (tabelEvaluasi) {
    const kartuMenu = pastikanKartuMenu(panel.querySelector('.report-paper'), 'reportMenuRatingsBody', true);
    tabelEvaluasi.after(kartuMenu);
  }

  const status = pesanDi(panel.querySelector('#screen-admin-report'));
  const terapkan = panel.querySelector('[data-filter]');
  const xlsx = panel.querySelector('button[disabled]');
  const print = panel.querySelector('[data-print]');
  xlsx.removeAttribute('title');
  let hasil, judulPeriode, waktu, urutanMuat = 0;

  function simpanUrlFilter() {
    const url = new URL(location.href);
    const k = val('reportFilterCampus');
    const t = val('reportFilterTenant');
    const p = val('reportFilterPeriod');
    if (k) url.searchParams.set('kampus', k); else url.searchParams.delete('kampus');
    if (t) url.searchParams.set('tenant', t); else url.searchParams.delete('tenant');
    if (p && p !== 'all') url.searchParams.set('periode', p); else url.searchParams.delete('periode');
    history.replaceState(history.state, '', url.pathname + url.search);
  }

  async function muat() {
    const giliran = ++urutanMuat;
    simpanUrlFilter();
    xlsx.disabled = print.disabled = true;
    const pilihan = id('reportFilterPeriod').selectedOptions[0];
    const data = await lihatLaporan({
      tenant: val('reportFilterTenant'),
      kampus: val('reportFilterCampus'),
      bulan: periode[pilihan.value]
    });
    if (signal.aborted || giliran !== urutanMuat) return;
    hasil = data;
    judulPeriode = pilihan.textContent;
    waktu = tanggal.format(new Date()) + ' WIB';
    isi('periodeContoh', judulPeriode);
    isi('waktuLaporan', waktu);
    isi('reportKpiReviews', data.statistik.jumlah);
    isi('reportKpiAvg', nilai(data.statistik.nilai));
    tandaiKpiSkor('reportKpiAvg', data.statistik.nilai);
    isi('reportKpiStatus', 'Kriteria belum ditetapkan');
    tabel('evaluationReportTableBody', data.per_tenant.map((t, i) => [
      i + 1,
      [t.kode_stand ? (/^\d+$/.test(t.kode_stand) ? 'Stand ' + t.kode_stand : t.kode_stand) : '', t.nama].filter(Boolean).join(' · '),
      t.kampus,
      t.pemilik || '—',
      ...t.statistik.aspek.map(nilai),
      nilai(data.per_tenant[i].statistik.nilai),
      t.statistik.jumlah,
      '—'
    ]));
    isiTabelMenu('reportMenuRatingsBody', data.menu, true);
    komentar('reportCommentsList', data.ulasan);
    grafikLaporan('reportAspectChart', 'reportPeakChart', data);
    xlsx.disabled = print.disabled = false;
  }

  id('reportFilterCampus').addEventListener('change', () => {
    perbaruiOpsiTenant();
    status('');
    muat().catch(err => status(err.message));
  }, { signal });
  for (const key of ['reportFilterTenant', 'reportFilterPeriod']) {
    id(key).addEventListener('change', () => {
      status('');
      muat().catch(err => status(err.message));
    }, { signal });
  }
  terapkan.addEventListener('click', () => jalankan(terapkan, status, muat), { signal });
  xlsx.addEventListener('click', () => jalankan(xlsx, status, async () => {
    const { buatXlsx } = await import('./ekspor.js');
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    unduh(new Blob([buatXlsx(hasil, judulPeriode, waktu)], { type: mime }), 'laporan-sikantin.xlsx');
  }), { signal });
  print.disabled = true;
  await muat();
}

export async function laporanPemilik({ panel, signal }) {
  const kueriAwal = new URLSearchParams(location.search);
  const periodeAwal = kueriAwal.get('periode') || 'all';
  const bulanAwal = periode[periodeAwal];
  const dataAwal = await lihatLaporan({ bulan: bulanAwal });
  if (signal.aborted) return;

  const judul = panel.querySelector('h1');
  judul.textContent = 'Portal Evaluasi · ' + dataAwal.tenant;
  const jam = jamOperasional(dataAwal);
  judul.nextElementSibling.textContent = jam ? 'Jam buka ' + jam : 'Jam operasional belum dicatat.';
  const stand = panel.querySelector('.badge-stall');
  stand.textContent = dataAwal.kode_stand || '';
  stand.hidden = !dataAwal.kode_stand;
  panel.querySelector('.badge-campus').textContent = dataAwal.kampus_nama;
  panel.querySelector('.badge').textContent = 'Pemilik tenant';
  panel.querySelector('a[href^="/admin/qr"]')?.remove();

  const penyebutAvg = id('tenantKpiAvg')?.nextElementSibling;
  if (penyebutAvg) penyebutAvg.textContent = '/ 5,0';

  const tautanPublik = panel.querySelector('a[href^="/tenant/"]');
  tautanPublik.href = '/tenant/' + dataAwal.slug;
  tautanPublik.hidden = dataAwal.katalog_aktif === false;

  const barAksi = tautanPublik.parentElement;
  const selectPeriode = document.createElement('select');
  selectPeriode.id = 'tenantFilterPeriod';
  selectPeriode.className = 'form-control';
  selectPeriode.style.width = 'auto';
  selectPeriode.style.fontSize = '0.85rem';
  selectPeriode.setAttribute('aria-label', 'Periode laporan evaluasi');
  for (const [valKey, labelTeks] of [
    ['all', 'Semua Periode'],
    ['3_months', '3 Bulan Terakhir'],
    ['6_months', '6 Bulan Terakhir'],
    ['1_year', '12 Bulan Terakhir']
  ]) {
    selectPeriode.append(new Option(labelTeks, valKey, false, valKey === periodeAwal));
  }
  barAksi.prepend(selectPeriode);

  const kartuKomentar = id('tenantPortalReviewsList').closest('div[style*="background: white"]');
  if (kartuKomentar) {
    const kartuMenu = pastikanKartuMenu(panel, 'tenantMenuRatingsBody', false);
    kartuKomentar.before(kartuMenu);
  }
  id('tenantPortalReviewsList').previousElementSibling.textContent = 'Komentar pelanggan untuk tenant ini (mode baca saja).';

  const status = pesanDi(panel.querySelector('#screen-tenant-dashboard .container'));
  let urutan = 0;

  function renderData(data) {
    isi('tenantKpiAvg', nilai(data.statistik.nilai));
    tandaiKpiSkor('tenantKpiAvg', data.statistik.nilai);
    isi('tenantKpiReviews', data.statistik.jumlah);
    isi('tenantKpiMenus', data.jumlah_menu);
    const angkaAspek = data.statistik.aspek.map(v => v ?? 0);
    const terbaik = Math.max(0, ...angkaAspek);
    isi('tenantKpiBestAspect', terbaik ? aspek[angkaAspek.indexOf(terbaik)] : '—');
    isi('tenantKpiBestScore', terbaik ? 'Aspek terbaik · ' + nilai(terbaik) + ' / 5' : 'Belum ada penilaian');
    isiTabelMenu('tenantMenuRatingsBody', data.menu, false);
    komentar('tenantPortalReviewsList', data.ulasan);
    grafikLaporan('tenantAspectChart', 'tenantPeakChart', data);
  }

  renderData(dataAwal);

  selectPeriode.addEventListener('change', async () => {
    const giliran = ++urutan;
    const kode = selectPeriode.value;
    const url = new URL(location.href);
    if (kode && kode !== 'all') url.searchParams.set('periode', kode);
    else url.searchParams.delete('periode');
    history.replaceState(history.state, '', url.pathname + url.search);
    status('');
    try {
      const terbaru = await lihatLaporan({ bulan: periode[kode] });
      if (!signal.aborted && giliran === urutan) renderData(terbaru);
    } catch (error) {
      status(error.message);
    }
  }, { signal });
}
