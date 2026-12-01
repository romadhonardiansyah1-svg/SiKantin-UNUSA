import { detailUrl, kunciAspek, skor } from './katalog.js';
import { api, navigasi, profilAktif, segarkanKatalog } from '../api.js';
import { bukaDialogProfil } from '../auth/navigasi.js';

const id = nama => document.getElementById(nama);
const form = id('publicReviewForm');
const label = ['Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
const kartuBintang = form.querySelector('.rating-unified-card');
const acuan = kartuBintang.cloneNode(true);
const tambahan = id('customSurveyQuestionsContainer');
const tombol = form.querySelector('button[type="submit"]');
const notice = id('reviewNotice');
const pilihanStatus = form.querySelector('[name="customer_type"]').closest('label').parentElement;

const barisStatus = document.createElement('div');
barisStatus.className = 'status-note review-status-bar';
barisStatus.hidden = true;
const statusAkun = document.createElement('span');
statusAkun.id = 'reviewStatusAkun';
statusAkun.style.fontWeight = '700';
const ubahStatusBtn = document.createElement('button');
ubahStatusBtn.type = 'button';
ubahStatusBtn.className = 'btn btn-outline review-status-edit-btn';
ubahStatusBtn.textContent = 'Ubah status';
ubahStatusBtn.addEventListener('click', () => bukaDialogProfil(ubahStatusBtn));
barisStatus.append(statusAkun, ubahStatusBtn);
pilihanStatus.before(barisStatus);

document.addEventListener('sesi-berubah', () => {
  if (profilAktif?.status) statusAkun.textContent = profilAktif.status;
});

const jaminan = form.querySelector('.antispam-assurance');
if (jaminan && !jaminan.textContent.trim()) {
  const teksJaminan = document.createElement('span');
  teksJaminan.textContent = 'Ulasan terhubung ke akun terverifikasi UNUSA agar penilaian kantin tetap jujur dan akurat.';
  jaminan.append(teksJaminan);
}

const penyebutSukses = id('reviewSuccessScore')?.nextElementSibling;
if (penyebutSukses) penyebutSukses.textContent = '/ 5,0';

let stand = null;
let ringkasan = null;
let pertanyaan = null;
let kiriman;

function pesan(teks) {
  notice.textContent = teks;
  notice.hidden = !teks;
}
function gambarPertanyaan(daftar) {
  kartuBintang.replaceChildren();
  tambahan.replaceChildren();
  if (!daftar) {
    kartuBintang.append(...acuan.cloneNode(true).children);
    return;
  }
  for (const q of daftar) {
    const key = 'rating_' + q.kunci;
    if (q.tipe === 'rating') {
      const group = acuan.firstElementChild.cloneNode(true);
      group.querySelector('.rating-label').textContent = q.label + (q.wajib ? ' *' : '');
      group.querySelector('.rating-desc').textContent = q.teks;
      for (const input of group.querySelectorAll('input')) {
        input.name = key;
        input.id = key + '_' + input.value;
        input.required = q.wajib;
        input.nextElementSibling.htmlFor = input.id;
      }
      kartuBintang.append(group);
      continue;
    }
    const group = document.createElement('div');
    group.className = 'status-note custom-question-card';
    const labelEl = document.createElement('label');
    labelEl.className = 'form-label';
    labelEl.htmlFor = key;
    labelEl.textContent = (q.label ? q.label + ' — ' : '') + q.teks + (q.wajib ? ' *' : '');
    const kontrol = document.createElement(q.tipe === 'text' ? 'textarea' : 'select');
    kontrol.className = 'form-control';
    kontrol.id = kontrol.name = key;
    kontrol.required = q.wajib;
    if (q.tipe === 'text') {
      kontrol.maxLength = 1000;
      kontrol.rows = 3;
    } else {
      kontrol.append(new Option('Pilih jawaban', ''), new Option('Ya', 'ya'), new Option('Tidak', 'tidak'));
    }
    group.append(labelEl, kontrol);
    tambahan.append(group);
  }
}

export function bukaSurvei(t, daftar = null) {
  if (stand?.slug !== t.slug || daftar?.map(q => q.id).join() !== pertanyaan?.map(q => q.id).join() || !kiriman) {
    form.reset();
    gambarPertanyaan(daftar);
    kiriman = daftar ? crypto.randomUUID() : 'pratinjau';
    const tempat = id('reviewFormMenusCheckboxes');
    tempat.replaceChildren();
    for (const menu of t.menu) {
      const pembungkus = document.createElement('label');
      pembungkus.className = 'menu-chip-label menu-chip';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = 'menu';
      input.value = menu.id || menu.nama;
      const teksMenu = document.createElement('span');
      teksMenu.textContent = menu.nama + (menu.tersedia === false ? ' (Habis)' : '');
      pembungkus.append(input, teksMenu);
      tempat.append(pembungkus);
    }
    if (!t.menu.length) tempat.textContent = 'Daftar menu sedang disiapkan; Anda tetap dapat menilai layanan stand ini.';
  }
  pertanyaan = daftar;
  stand = t;
  pilihanStatus.hidden = Boolean(daftar);
  barisStatus.hidden = !daftar;
  statusAkun.textContent = profilAktif?.status ?? 'Pengunjung';
  tombol.textContent = daftar ? 'Kirim ulasan' : 'Lihat ringkasan pratinjau';
  pesan(daftar ? '' : 'Simulasi survei. Isian hanya tampil di perangkat ini.');
  const tombolBatal = id('screen-public-review').querySelector('[data-detail-link]');
  if (!daftar && id('previewStatus').hidden) {
    tombolBatal.href = '/';
    tombolBatal.textContent = '← Batalkan & Kembali ke Katalog';
  } else {
    tombolBatal.href = detailUrl(t);
    tombolBatal.textContent = '← Batalkan & Kembali ke Profil Tenant';
  }
  id('reviewFormCampusBadge').textContent = 'Kampus ' + t.kampus + ' UNUSA';
  id('reviewFormTenantName').textContent = t.nama;
}

form.addEventListener('change', event => {
  const input = event.target;
  if (input.type !== 'radio' || !input.closest('.rating-group')) return;
  input.closest('.rating-group').querySelector('.rating-feedback').textContent = input.value + ' / 5 · ' + label[Number(input.value) - 1];
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!stand || tombol.disabled || !form.reportValidity()) return;
  const values = new FormData(form);
  const tenant = stand;
  const tujuan = detailUrl(tenant) + '/ringkasan';
  if (!pertanyaan) {
    const nilai = kunciAspek.map(key => Number(values.get('rating_' + key)));
    ringkasan = { slug: tenant.slug, nilai: nilai.reduce((a, b) => a + b, 0) / nilai.length, pratinjau: true };
    navigasi('/pratinjau' + tujuan);
    return;
  }
  const jawaban = {};
  for (const q of pertanyaan) {
    const value = values.get('rating_' + q.kunci)?.trim();
    if (value) jawaban[q.id] = q.tipe === 'rating' ? Number(value) : q.tipe === 'boolean' ? value === 'ya' : value;
  }
  tombol.disabled = true;
  tombol.textContent = 'Mengirim ulasan…';
  pesan('');
  try {
    const hasil = await api(detailUrl(tenant) + '/ulasan', { method: 'POST', data: {
      kiriman, jawaban, menu: values.getAll('menu'), komentar: values.get('comment')
    } });
    ringkasan = { slug: tenant.slug, nilai: hasil.nilai, pratinjau: false };
    kiriman = null;
    navigasi(tujuan);
    segarkanKatalog();
  } catch (error) {
    pesan(error.message);
  } finally {
    tombol.disabled = false;
    tombol.textContent = 'Kirim ulasan';
  }
});

export function hasilSurvei(t, pratinjau) {
  if (ringkasan?.slug !== t.slug || ringkasan.pratinjau !== pratinjau) return false;
  id('reviewSuccessMessage').textContent = pratinjau ? 'Simulasi untuk' : 'Ulasan Anda terkirim untuk';
  id('reviewSuccessTenantName').textContent = t.nama;
  id('reviewSuccessScore').textContent = ringkasan.nilai == null ? '—' : skor(ringkasan.nilai);
  id('reviewSuccessStars').textContent = ringkasan.nilai == null ? '' : '★'.repeat(Math.round(ringkasan.nilai));
  id('screen-public-review-success').querySelector('h1').textContent = pratinjau ? 'Ringkasan Simulasi' : 'Ulasan terkirim';
  const kembaliBtn = id('reviewSuccessBackTenantBtn');
  if (pratinjau && id('previewStatus').hidden) {
    kembaliBtn.textContent = 'Kembali ke Katalog';
    kembaliBtn.href = '/';
  } else {
    kembaliBtn.textContent = 'Lihat ' + t.nama;
    kembaliBtn.href = detailUrl(t);
  }
  return true;
}
