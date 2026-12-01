import { emailPelangganValid } from './domain.js';
import { bukaDialogProfil, dasbor } from './navigasi.js';
import { detailUrl, surveiUrl } from '../publik/katalog.js';
import { api, catatSesi, keluar, navigasi } from '../api.js';

const id = nama => document.getElementById(nama);
const masuk = id('unifiedLoginForm');
const baru = id('unifiedRegisterForm');
const tautanDaftarMasuk = masuk.querySelector('a[href="/daftar"]');
const tautanMasukBaru = baru.querySelector('a[href="/masuk"]');
const notice = id('authNotice');
const fragmenAwal = new URLSearchParams(location.hash.slice(1));
let tokenPemulihan = null;
let tujuan = '';
let staf = false;
let aktif = false;
let sedangKonfirmasi = false;

function tangkapTokenHash() {
  const f = new URLSearchParams(location.hash.slice(1));
  if (f.get('type') === 'recovery' || new URLSearchParams(location.search).get('mode') === 'atur-sandi') {
    if (f.get('token_hash') || f.get('access_token')) {
      tokenPemulihan = {
        token_hash: f.get('token_hash') || '',
        access_token: f.get('access_token') || '',
        refresh_token: f.get('refresh_token') || '',
        expires_in: f.get('expires_in') || ''
      };
      const bersih = new URL(location.href);
      bersih.hash = '';
      if (bersih.pathname === '/konfirmasi') {
        bersih.pathname = '/masuk';
        bersih.searchParams.set('mode', 'atur-sandi');
      }
      history.replaceState(history.state, '', bersih.pathname + bersih.search);
    }
  }
}
tangkapTokenHash();

function tautan(href, nama) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = nama;
  return link;
}
function tombol(nama, aksi, kelas = 'btn btn-primary btn-block') {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = nama;
  button.className = kelas;
  button.addEventListener('click', () => jalankan(button, 'Memproses…', aksi));
  return button;
}
function pasangToggleSandi(input) {
  if (!input || input.parentElement.classList.contains('password-field-wrap')) return;
  const wrap = document.createElement('div');
  wrap.className = 'password-field-wrap';
  input.before(wrap);
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'password-toggle-btn';
  toggle.textContent = 'Lihat';
  toggle.setAttribute('aria-label', 'Tampilkan kata sandi');
  toggle.addEventListener('click', () => {
    const terlihat = input.type === 'text';
    input.type = terlihat ? 'password' : 'text';
    toggle.textContent = terlihat ? 'Lihat' : 'Tutup';
    toggle.setAttribute('aria-label', terlihat ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi');
  });
  wrap.append(input, toggle);
}

pasangToggleSandi(id('authLoginPassword'));
pasangToggleSandi(id('authRegPassword'));

const petunjukSandi = document.createElement('small');
petunjukSandi.className = 'field-hint';
petunjukSandi.textContent = 'Minimal 8 karakter.';
id('authRegPassword').closest('.form-group').append(petunjukSandi);

const barisLupa = document.createElement('div');
barisLupa.className = 'auth-forgot-row';
const linkLupa = tautan('/masuk?mode=lupa-sandi', 'Lupa kata sandi?');
barisLupa.append(linkLupa);
id('authLoginPassword').closest('.form-group').after(barisLupa);

const formLupa = document.createElement('form');
formLupa.id = 'recoveryRequestForm';
formLupa.hidden = true;
formLupa.innerHTML = `
  <div class="form-group" style="margin-bottom: 1.15rem;">
    <label class="form-label" for="authRecoverEmail">Email Terdaftar</label>
    <input type="email" id="authRecoverEmail" class="form-control" required maxlength="254" autocomplete="email" placeholder="nama@student.unusa.ac.id">
    <small class="field-hint">Gunakan email @gmail.com, @unusa.ac.id, atau @student.unusa.ac.id.</small>
  </div>
  <button type="submit" class="btn btn-primary btn-block" style="padding: 0.78rem; font-size: 0.95rem;">Kirim Tautan Pemulihan</button>
  <p class="auth-switch-row"><a href="/masuk" data-kembali-masuk>← Kembali ke halaman Masuk</a></p>`;

const formAtur = document.createElement('form');
formAtur.id = 'recoveryResetForm';
formAtur.hidden = true;
formAtur.innerHTML = `
  <div class="form-group" style="margin-bottom: 1rem;">
    <label class="form-label" for="authNewPassword">Kata Sandi Baru</label>
    <input type="password" id="authNewPassword" class="form-control" required minlength="8" maxlength="72" autocomplete="new-password">
    <small class="field-hint">Gunakan 8–72 karakter.</small>
  </div>
  <div class="form-group" style="margin-bottom: 1.25rem;">
    <label class="form-label" for="authConfirmPassword">Ulangi Kata Sandi Baru</label>
    <input type="password" id="authConfirmPassword" class="form-control" required minlength="8" maxlength="72" autocomplete="new-password">
  </div>
  <button type="submit" class="btn btn-primary btn-block" style="padding: 0.78rem; font-size: 0.95rem;">Simpan Kata Sandi &amp; Masuk</button>
  <p class="auth-switch-row"><a href="/masuk" data-kembali-masuk>← Kembali ke halaman Masuk</a></p>`;

baru.after(formLupa, formAtur);
pasangToggleSandi(id('authNewPassword'));
pasangToggleSandi(id('authConfirmPassword'));

function pesanFeedback(teksPesan, tipe = 'error') {
  notice.hidden = false;
  notice.querySelector('[data-auth-feedback]')?.remove();
  const feedback = document.createElement('p');
  feedback.dataset.authFeedback = '';
  feedback.className = tipe === 'error' ? 'field-error' : 'status-note';
  feedback.style.margin = '0.5rem 0 0';
  feedback.textContent = teksPesan;
  notice.append(feedback);
  return feedback;
}

function tombolKirimUlang(alamatAwal = '') {
  const wrap = document.createElement('div');
  wrap.dataset.authResend = '';
  wrap.style.marginTop = '0.65rem';
  const btn = tombol('Kirim ulang email konfirmasi', async () => {
    const alamat = (alamatAwal || id('authLoginIdentifier').value || id('authRegEmail').value || '').trim();
    if (!emailPelangganValid(alamat)) {
      throw new Error('Masukkan email pelanggan yang valid terlebih dahulu.');
    }
    const hasil = await api('/auth/kirim-ulang', {
      method: 'POST', sesi: false, data: { email: alamat, kembali: tujuan }
    });
    pesanFeedback(hasil.pesan, 'sukses');
  }, 'btn btn-outline btn-block');
  wrap.append(btn);
  return wrap;
}

async function jalankan(button, pesan, aksi, padaGalat) {
  if (button.disabled) return;
  notice.querySelector('[data-auth-feedback]')?.remove();
  notice.querySelector('[data-auth-resend]')?.remove();
  button.disabled = true;
  const teksAsli = button.textContent;
  button.textContent = pesan;
  try { await aksi(); }
  catch (error) {
    pesanFeedback(error.message, 'error');
    padaGalat?.(error);
  }
  finally { button.textContent = teksAsli; button.disabled = false; }
}

function sesudahMasuk(profil) {
  catatSesi(profil);
  navigasi(dasbor[profil.peran] || profil.kembali || '/');
}

function pemberitahuanDaftar(pemicu, pesan, alamatEmail) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'judulPendaftaran');
  dialog.setAttribute('aria-describedby', 'pesanPendaftaran');
  Object.assign(dialog.style, {
    width: 'min(26rem, calc(100% - 2rem))', margin: 'auto', padding: '1.25rem',
    color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)'
  });
  dialog.innerHTML = `
    <h2 id="judulPendaftaran">Pendaftaran diterima</h2>
    <p id="pesanPendaftaran" class="status-note"></p>
    <p class="field-hint" style="margin-bottom: 1rem;">Klik tautan aktivasi di email Anda untuk langsung masuk secara otomatis.</p>
    <div data-wadah-ulang style="margin-bottom: 0.65rem;"></div>
    <form method="dialog"><button class="btn btn-primary btn-block" autofocus>Tutup</button></form>`;
  dialog.querySelector('#pesanPendaftaran').textContent = pesan;
  const kirimUlangBtn = document.createElement('button');
  kirimUlangBtn.type = 'button';
  kirimUlangBtn.className = 'btn btn-outline btn-block';
  kirimUlangBtn.textContent = 'Kirim ulang email konfirmasi';
  kirimUlangBtn.addEventListener('click', async () => {
    kirimUlangBtn.disabled = true;
    const labelAwal = kirimUlangBtn.textContent;
    kirimUlangBtn.textContent = 'Mengirim ulang…';
    try {
      const res = await api('/auth/kirim-ulang', { method: 'POST', sesi: false, data: { email: alamatEmail, kembali: tujuan } });
      dialog.querySelector('#pesanPendaftaran').textContent = res.pesan;
    } catch (err) {
      dialog.querySelector('#pesanPendaftaran').textContent = err.message;
    } finally {
      kirimUlangBtn.textContent = labelAwal;
      kirimUlangBtn.disabled = false;
    }
  });
  dialog.querySelector('[data-wadah-ulang]').append(kirimUlangBtn);
  dialog.addEventListener('close', () => {
    dialog.remove();
    pemicu.focus();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

export function tampilkanAkun(daftar, tenant, internal, operasional = false, profil = null) {
  tangkapTokenHash();
  const params = new URLSearchParams(location.search);
  if (operasional && daftar && tenant && !params.has('baru')) {
    daftar = false;
    history.replaceState(history.state, '', '/masuk?kembali=' + encodeURIComponent(surveiUrl(tenant)));
    queueMicrotask(() => { document.title = 'Masuk · SiKantin UNUSA'; });
  }
  aktif = operasional;
  staf = internal;
  tujuan = tenant ? surveiUrl(tenant) : '';
  const mode = !daftar && !internal ? params.get('mode') : '';
  const suffix = tujuan ? '?kembali=' + encodeURIComponent(tujuan) : '';
  const suffixDaftar = tujuan ? '?baru=1&kembali=' + encodeURIComponent(tujuan) : '';

  masuk.hidden = daftar || Boolean(mode);
  baru.hidden = !daftar || Boolean(mode);
  formLupa.hidden = mode !== 'lupa-sandi';
  formAtur.hidden = mode !== 'atur-sandi';
  baru.style.removeProperty('display');

  const barisDaftarMasuk = tautanDaftarMasuk?.parentElement;
  if (barisDaftarMasuk) barisDaftarMasuk.hidden = internal;
  barisLupa.hidden = internal || !aktif;
  linkLupa.href = '/masuk?mode=lupa-sandi' + (tujuan ? '&kembali=' + encodeURIComponent(tujuan) : '');
  for (const el of document.querySelectorAll('[data-kembali-masuk]')) el.href = '/masuk' + suffix;

  if (mode === 'lupa-sandi') {
    id('authCardTitle').textContent = 'Pulihkan Kata Sandi';
    id('authCardSubtitle').textContent = 'Masukkan email akun SiKantin Anda untuk menerima tautan pemulihan.';
  } else if (mode === 'atur-sandi') {
    id('authCardTitle').textContent = 'Buat Kata Sandi Baru';
    id('authCardSubtitle').textContent = 'Atur kata sandi baru untuk akun SiKantin UNUSA Anda.';
  } else {
    id('authCardTitle').textContent = daftar ? 'Daftar Akun SiKantin' : (internal ? 'Masuk Portal Internal' : 'Masuk ke SiKantin UNUSA');
    id('authCardSubtitle').textContent = tenant
      ? (daftar ? 'Daftar sekali untuk mengulas ' + tenant.nama + '.' : 'Masuk dengan akun terdaftar untuk mengulas ' + tenant.nama + '.')
      : internal ? 'Masuk dengan akun pengelola kantin atau pemilik tenant.' : 'Gunakan akun SiKantin Anda.';
  }

  id('authLoginIdentifier').type = internal ? 'text' : 'email';
  id('authLoginIdentifier').placeholder = internal ? 'Email atau nama pengguna' : 'nama@student.unusa.ac.id';
  document.querySelector('label[for="authLoginIdentifier"]').textContent = internal ? 'Email atau nama pengguna' : 'Email';
  for (const form of [masuk, baru]) {
    form.querySelector('button[type="submit"]').disabled = !aktif;
    form.querySelectorAll('input[type="password"], .password-field-wrap input').forEach(inp => { inp.disabled = !aktif; });
  }
  notice.replaceChildren();
  notice.hidden = false;
  if (profil) {
    masuk.hidden = baru.hidden = formLupa.hidden = formAtur.hidden = true;
    id('authCardTitle').textContent = 'Akun SiKantin';
    id('authCardSubtitle').textContent = [profil.nama, profil.status || profil.peran].filter(Boolean).join(' · ');
    const path = dasbor[profil.peran] || tujuan || '/';
    const labelTujuan = profil.peran === 'pelanggan' ? (tujuan ? 'Lanjut ke survei' : 'Kembali ke katalog') : 'Buka dasbor';
    notice.append(tautan(path, labelTujuan));
    if (profil.peran === 'pelanggan') {
      const btnUbah = tombol('Ubah nama & status sivitas', () => bukaDialogProfil(btnUbah), 'btn btn-outline btn-block');
      btnUbah.style.marginTop = '0.6rem';
      notice.append(btnUbah);
    }
    const btnKeluar = tombol('Keluar', keluar, 'btn btn-outline btn-block');
    btnKeluar.style.marginTop = '0.6rem';
    notice.append(btnKeluar);
    return;
  }
  if (mode === 'atur-sandi' && !tokenPemulihan) {
    formAtur.hidden = true;
    notice.append('Tautan pemulihan tidak lengkap atau sudah kedaluwarsa. ', tautan(linkLupa.href, 'Minta tautan pemulihan baru'));
    return;
  }
  if (!aktif) notice.append('Layanan akun belum aktif di pratinjau ini. ');
  if (aktif && !daftar && !mode && params.get('konfirmasi') === 'berhasil') {
    notice.append('Email sudah terkonfirmasi. Masuk untuk melanjutkan. ');
  }
  if (tenant) {
    if (!aktif) notice.append(tautan('/pratinjau' + tujuan, 'Coba formulir survei'), ' · ');
    notice.append(tautan(detailUrl(tenant), 'Kembali ke ' + tenant.nama));
  } else if (aktif && !mode) {
    notice.append(internal
      ? tautan('/masuk', '← Kembali ke masuk pelanggan')
      : tautan('/masuk?akses=internal', 'Masuk sebagai pengelola atau pemilik'));
  }
  notice.hidden = !notice.hasChildNodes();
  if (tautanDaftarMasuk) tautanDaftarMasuk.href = '/daftar' + suffixDaftar;
  if (tautanMasukBaru) tautanMasukBaru.href = '/masuk' + suffix;
}

export function tampilkanKonfirmasi(hash, tenant) {
  tangkapTokenHash();
  if (tokenPemulihan) {
    const k = tenant ? '?mode=atur-sandi&kembali=' + encodeURIComponent(surveiUrl(tenant)) : '?mode=atur-sandi';
    navigasi('/masuk' + k);
    return;
  }
  const tersimpan = history.state?.konfirmasiEmail;
  const params = new URLSearchParams(location.search);
  const token = hash || params.get('token_hash') || tersimpan?.token;
  const kembali = tenant ? surveiUrl(tenant) : tersimpan?.kembali || params.get('kembali');
  const tujuanMasuk = new URLSearchParams();
  if (kembali && kembali !== '/') tujuanMasuk.set('kembali', kembali);
  const keMasuk = '/masuk' + (tujuanMasuk.size ? '?' + tujuanMasuk : '');
  const fragmen = new URLSearchParams(location.hash.slice(1));
  const aksesBawaan = !token && (fragmen.get('type') === 'signup' || fragmenAwal.get('type') === 'signup')
    ? (fragmen.get('access_token') ? fragmen : fragmenAwal)
    : null;

  masuk.hidden = baru.hidden = formLupa.hidden = formAtur.hidden = true;
  id('authCardTitle').textContent = 'Konfirmasi email';
  id('authCardSubtitle').textContent = tenant ? 'Mengaktifkan akun untuk mengulas ' + tenant.nama + '.' : 'Aktifkan akun SiKantin Anda.';
  notice.hidden = false;

  if ((!token && !aksesBawaan) || tersimpan?.berhasil) {
    const kedaluwarsa = (fragmen.get('error_code') || fragmenAwal.get('error_code') || params.get('error_code')) === 'otp_expired';
    let pesan = 'Tautan konfirmasi tidak lengkap. Buka tautan terbaru dari email pendaftaran.';
    if (tersimpan?.berhasil) pesan = 'Email sudah terkonfirmasi.';
    else if (kedaluwarsa) pesan = 'Tautan konfirmasi kedaluwarsa atau sudah digunakan. Jika akun sudah aktif, silakan masuk.';
    notice.replaceChildren(pesan + ' ', tautan(keMasuk, 'Masuk'), tombolKirimUlang());
    return;
  }

  const payload = aksesBawaan
    ? {
        access_token: aksesBawaan.get('access_token'),
        refresh_token: aksesBawaan.get('refresh_token'),
        expires_in: aksesBawaan.get('expires_in'),
        kembali
      }
    : { token_hash: token, kembali };

  if (token) {
    history.replaceState({ ...history.state, konfirmasiEmail: { token, kembali } }, '', '/konfirmasi');
  }

  async function prosesKonfirmasi() {
    if (sedangKonfirmasi) return;
    sedangKonfirmasi = true;
    notice.replaceChildren('Mengonfirmasi email & masuk otomatis…');
    try {
      const hasil = await api('/auth/konfirmasi', { method: 'POST', sesi: false, data: payload });
      fragmenAwal.delete('access_token');
      history.replaceState({ ...history.state, konfirmasiEmail: { kembali, berhasil: true } }, '', '/konfirmasi');
      if (hasil.peran) {
        sesudahMasuk({ ...hasil, kembali: hasil.kembali || kembali || '/' });
      } else {
        catatSesi(null);
        tujuanMasuk.set('konfirmasi', 'berhasil');
        navigasi('/masuk?' + tujuanMasuk);
      }
    } catch (error) {
      notice.replaceChildren();
      pesanFeedback(error.message, 'error');
      const ulangi = tombol('Konfirmasi email', prosesKonfirmasi);
      ulangi.style.marginTop = '0.65rem';
      const opsiMasuk = document.createElement('p');
      opsiMasuk.style.marginTop = '0.75rem';
      opsiMasuk.append('Jika akun sudah aktif, silakan ', tautan(keMasuk, 'Masuk'), '.');
      notice.append(ulangi, tombolKirimUlang(), opsiMasuk);
    } finally {
      sedangKonfirmasi = false;
    }
  }

  prosesKonfirmasi();
}

const email = id('authRegEmail');
const petunjukDomain = email.parentElement.querySelector('.field-hint');
function periksaEmail(paksa = false) {
  const nilai = email.value;
  const cekSekarang = paksa || nilai.includes('@') || email.getAttribute('aria-invalid') === 'true';
  const pesan = nilai && cekSekarang && !emailPelangganValid(nilai)
    ? 'Gunakan @gmail.com, @unusa.ac.id, atau @student.unusa.ac.id.'
    : '';
  email.setCustomValidity(nilai && !emailPelangganValid(nilai) ? 'Gunakan @gmail.com, @unusa.ac.id, atau @student.unusa.ac.id.' : '');
  if (cekSekarang || !nilai) {
    email.setAttribute('aria-invalid', String(Boolean(pesan)));
    id('domainError').textContent = pesan;
    if (petunjukDomain) petunjukDomain.hidden = Boolean(pesan);
  }
}
email.addEventListener('blur', () => periksaEmail(true));
email.addEventListener('input', () => periksaEmail(false));

masuk.addEventListener('submit', event => {
  event.preventDefault();
  if (!aktif) return;
  notice.hidden = false;
  jalankan(
    masuk.querySelector('button[type="submit"]'),
    'Sedang masuk…',
    async () => {
      const profil = await api('/auth/masuk', { method: 'POST', sesi: false, data: {
        identitas: id('authLoginIdentifier').value, sandi: id('authLoginPassword').value, internal: staf, kembali: tujuan
      } });
      masuk.reset();
      sesudahMasuk(profil);
    },
    error => {
      if (error.kode === 'email_not_confirmed' || /Konfirmasi email/i.test(error.message)) {
        notice.append(tombolKirimUlang(id('authLoginIdentifier').value));
      }
    }
  );
});

baru.addEventListener('submit', event => {
  event.preventDefault();
  if (!aktif) return;
  periksaEmail(true);
  if (!baru.reportValidity()) return;
  notice.hidden = false;
  const pemicu = baru.querySelector('button[type="submit"]');
  const alamatDaftar = email.value.trim();
  jalankan(pemicu, 'Mendaftar…', async () => {
    const hasil = await api('/auth/daftar', { method: 'POST', sesi: false, data: {
      nama: id('authRegName').value, email: alamatDaftar, sandi: id('authRegPassword').value,
      status: id('authRegStatus').value, kembali: tujuan
    } });
    id('authRegPassword').value = '';
    notice.replaceChildren(hasil.pesan, tombolKirimUlang(alamatDaftar));
    if (baru.getClientRects().length) pemberitahuanDaftar(pemicu, hasil.pesan, alamatDaftar);
  });
});

formLupa.addEventListener('submit', event => {
  event.preventDefault();
  if (!aktif) return;
  const input = id('authRecoverEmail');
  const alamat = input.value.trim();
  if (!emailPelangganValid(alamat)) {
    pesanFeedback('Gunakan @gmail.com, @unusa.ac.id, atau @student.unusa.ac.id.', 'error');
    return;
  }
  const btn = formLupa.querySelector('button[type="submit"]');
  jalankan(btn, 'Mengirim tautan…', async () => {
    const hasil = await api('/auth/lupa-sandi', {
      method: 'POST', sesi: false, data: { email: alamat, kembali: tujuan }
    });
    pesanFeedback(hasil.pesan, 'sukses');
  });
});

formAtur.addEventListener('submit', event => {
  event.preventDefault();
  if (!aktif || !tokenPemulihan) return;
  const baruSandi = id('authNewPassword').value;
  const ulangSandi = id('authConfirmPassword').value;
  if (baruSandi !== ulangSandi) {
    pesanFeedback('Konfirmasi kata sandi baru tidak sama.', 'error');
    return;
  }
  const btn = formAtur.querySelector('button[type="submit"]');
  jalankan(btn, 'Menyimpan kata sandi…', async () => {
    const hasil = await api('/auth/atur-sandi', {
      method: 'POST',
      sesi: false,
      data: { ...tokenPemulihan, sandi: baruSandi, kembali: tujuan }
    });
    tokenPemulihan = null;
    formAtur.reset();
    sesudahMasuk({ ...hasil, kembali: hasil.kembali || tujuan || '/' });
  });
});
