import { api, catatSesi, keluar, layananAktif, navigasi, profilAktif, sesiAktif } from '../api.js';

export const dasbor = { admin: '/admin', pemilik: '/pemilik/laporan' };
const opsiStatus = ['Mahasiswa', 'Dosen', 'Tenaga Kependidikan', 'Pengunjung'];

export function bukaDialogProfil(pemicu) {
  if (!profilAktif || profilAktif.peran !== 'pelanggan') return;
  document.getElementById('dialogProfilPelanggan')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'dialogProfilPelanggan';
  dialog.className = 'profil-dialog';
  dialog.setAttribute('aria-labelledby', 'judulProfilPelanggan');
  dialog.innerHTML = `
    <form id="formProfilPelanggan" class="profil-dialog-form">
      <div class="profil-dialog-head">
        <h2 id="judulProfilPelanggan">Profil Akun SiKantin</h2>
        <button type="button" class="crud-drawer-close-btn" data-tutup-profil aria-label="Tutup pengaturan profil">×</button>
      </div>
      <p class="status-note profil-email-info"></p>
      <div class="form-group">
        <label class="form-label" for="profilNamaInput">Nama Lengkap</label>
        <input type="text" id="profilNamaInput" class="form-control" required maxlength="100" autocomplete="name">
      </div>
      <div class="form-group">
        <label class="form-label" for="profilStatusSelect">Status Anda di UNUSA</label>
        <select id="profilStatusSelect" class="form-control" required></select>
        <small class="field-hint">Perubahan status otomatis berlaku untuk pengisian survei berikutnya.</small>
      </div>
      <p class="field-error" data-profil-galat role="status"></p>
      <div class="profil-dialog-actions">
        <button type="button" class="btn btn-outline" data-tutup-profil>Batal</button>
        <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
      </div>
    </form>`;
  dialog.querySelector('.profil-email-info').textContent = 'Email terdaftar: ' + (profilAktif.identitas || '—');
  const inputNama = dialog.querySelector('#profilNamaInput');
  inputNama.value = profilAktif.nama || '';
  const selectStatus = dialog.querySelector('#profilStatusSelect');
  for (const st of opsiStatus) selectStatus.append(new Option(st, st, false, st === (profilAktif.status || 'Pengunjung')));
  const galat = dialog.querySelector('[data-profil-galat]');
  const simpanBtn = dialog.querySelector('button[type="submit"]');
  for (const btn of dialog.querySelectorAll('[data-tutup-profil]')) {
    btn.addEventListener('click', () => dialog.close());
  }
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (simpanBtn.disabled) return;
    galat.textContent = '';
    simpanBtn.disabled = true;
    const awal = simpanBtn.textContent;
    simpanBtn.textContent = 'Menyimpan…';
    try {
      const terbaru = await api('/auth/profil', {
        method: 'POST',
        data: { nama: inputNama.value.trim(), status: selectStatus.value }
      });
      catatSesi(terbaru);
      dialog.close('simpan');
    } catch (error) {
      galat.textContent = error.message;
    } finally {
      simpanBtn.textContent = awal;
      simpanBtn.disabled = false;
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    pemicu?.focus?.();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  inputNama.focus();
}

const desktop = document.getElementById('publicAuthNavBtn');
const ponsel = document.querySelector('#mobileNavDrawer a[href="/masuk"]');
const footer = document.querySelectorAll('footer a:is([href="/masuk"], [href="/daftar"])');
const navigasiAkun = [desktop, ponsel].map(tautan => {
  const label = tautan.querySelector('span') ?? tautan;
  const teksMasuk = label.textContent;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'nav-btn-subtle nav-user-chip';
  chip.hidden = true;
  const tombol = document.createElement('button');
  tombol.className = 'nav-btn-subtle';
  tombol.type = 'button';
  tombol.textContent = 'Keluar';
  tombol.hidden = tautan.hidden = true;
  if (tautan === ponsel) {
    tombol.style.minHeight = '44px';
    chip.style.minHeight = '44px';
  }
  const pesan = document.createElement('small');
  pesan.className = 'field-error';
  pesan.setAttribute('role', 'status');
  pesan.hidden = true;
  tautan.after(chip, tombol, pesan);
  chip.addEventListener('click', () => {
    if (tautan === ponsel) document.querySelector('#mobileNavDrawer .crud-drawer-close-btn')?.click();
    bukaDialogProfil(chip);
  });
  tombol.addEventListener('click', async () => {
    tombol.disabled = true;
    pesan.hidden = true;
    try { await keluar(); }
    catch (error) {
      pesan.textContent = error.message;
      pesan.hidden = false;
    } finally { tombol.disabled = false; }
  });
  return { tautan, label, teksMasuk, chip, tombol, pesan };
});
for (const tautan of footer) tautan.hidden = true;

function periksaLayarPesan() {
  const layar = document.getElementById('screen-tidak-ditemukan');
  if (!layar) return;
  layar.querySelector('[data-ganti-pelanggan]')?.remove();
  const judul = layar.querySelector('h1')?.textContent;
  if (!layar.hidden && judul === 'Survei pelanggan' && profilAktif && profilAktif.peran !== 'pelanggan') {
    const kembali = location.pathname.endsWith('/survei') ? location.pathname : '';
    const ganti = document.createElement('button');
    ganti.type = 'button';
    ganti.dataset.gantiPelanggan = '';
    ganti.className = 'btn btn-primary';
    ganti.style.marginRight = '0.65rem';
    ganti.textContent = 'Keluar & masuk sebagai pelanggan';
    ganti.addEventListener('click', async () => {
      ganti.disabled = true;
      try {
        await api('/auth/keluar', { method: 'POST', sesi: false });
        catatSesi(null);
        navigasi('/masuk' + (kembali ? '?kembali=' + encodeURIComponent(kembali) : ''));
      } finally {
        ganti.disabled = false;
      }
    });
    layar.querySelector('a')?.before(ganti);
  }
}

const layarGagal = document.getElementById('screen-tidak-ditemukan');
if (layarGagal) {
  new MutationObserver(periksaLayarPesan).observe(layarGagal, { attributes: true, attributeFilter: ['hidden'] });
}

function tampilAkun() {
  const tujuan = dasbor[profilAktif?.peran];
  const pelanggan = profilAktif?.peran === 'pelanggan';
  for (const { tautan, label, teksMasuk, chip, tombol, pesan } of navigasiAkun) {
    tautan.href = tujuan ?? '/masuk';
    label.textContent = tujuan ? (profilAktif.peran === 'admin' ? 'Dasbor Pengelola' : 'Portal Pemilik') : teksMasuk;
    tautan.hidden = pelanggan;
    chip.hidden = !pelanggan;
    if (pelanggan) {
      const nama = profilAktif.nama || 'Pelanggan';
      const status = profilAktif.status || 'Pengunjung';
      chip.textContent = nama + ' · ' + status;
      chip.title = 'Klik untuk mengubah nama atau status di UNUSA';
      chip.setAttribute('aria-label', 'Profil akun ' + nama + ', status ' + status + '. Klik untuk mengubah.');
    }
    tombol.hidden = !profilAktif;
    pesan.hidden = true;
  }
  for (const tautan of footer) tautan.hidden = Boolean(profilAktif);
  periksaLayarPesan();
}

document.addEventListener('sesi-berubah', tampilAkun);
layananAktif()
  .then(aktif => aktif ? sesiAktif() : null)
  .then(() => tampilAkun())
  .catch(() => tampilAkun());
