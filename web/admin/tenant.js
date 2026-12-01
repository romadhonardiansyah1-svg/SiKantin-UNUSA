import { api, navigasi } from '../api.js';
import { id, isi, tabel, tautan } from '../admin-ui/pratinjau.js';
import { skor, statistikTenant } from '../publik/katalog.js';
import { admin, aksiData, cocok, cocokStatus, dataForm, field, filterStatus, isiForm, jalankan,
  kelompok, pesanDi, pilih, segarkanKatalog, simpan, tombol, val } from './kontrol.js';

const bidang = {
  tenant_form_campus_id: 'kampus_id',
  tenant_form_name: 'nama', tenant_form_owner_name: 'nama_pemilik', tenant_form_phone: 'kontak',
  tenant_form_description: 'deskripsi', tenant_form_contract_start: 'kontrak_mulai',
  tenant_form_contract_end: 'kontrak_selesai', tenant_form_contract_status: 'status_kontrak',
  tenant_form_mou: 'mou_nomor', tenant_form_is_active: 'aktif',
  tenant_form_jam_buka: 'jam_buka', tenant_form_jam_tutup: 'jam_tutup'
};

const labelKontrak = {
  aktif: ['Aktif', 'badge-success'],
  akan_habis: ['Akan habis', 'badge-warning'],
  berakhir: ['Berakhir', 'badge-danger'],
  nonaktif: ['Nonaktif', 'badge-neutral']
};

export async function daftarTenant({ signal }, publikAwal) {
  const [daftar, kampus, katalogSegar] = await Promise.all([
    admin('tenant'),
    admin('kampus'),
    api('/katalog', { sesi: false }).then(r => r.tenant).catch(() => publikAwal)
  ]);
  if (signal.aborted) return;
  const publik = katalogSegar || publikAwal || [];
  let tenant = daftar;
  const status = pesanDi(id('adminTenantsCountBadge').closest('.table-card'));
  const filter = filterStatus('adminTenants', gambar, signal);
  if (new URLSearchParams(location.search).get('status') === 'arsip') filter.value = 'arsip';
  pilih('adminTenantsFilterCampus', kampus, k => k.nama, 'Semua kampus');
  const namaKampus = new Map(kampus.map(k => [k.id, k.kode]));
  function gambar() {
    const q = val('adminTenantsSearch');
    const filterKampus = val('adminTenantsFilterCampus');
    const rows = tenant.filter(t => cocokStatus(t, filter) && (!filterKampus || t.kampus_id === filterKampus)
      && cocok(q, t.nama, t.kode_stand, t.nama_pemilik));
    tabel('adminTenantsTableBody', rows.map(t => {
      const reg = publik.find(p => p.slug === t.slug);
      const statistik = reg ? statistikTenant(reg) : null;
      const tindakan = aksiData('tenant', t, status, hapus => {
        if (signal.aborted) return;
        if (hapus) tenant = tenant.filter(row => row.id !== t.id);
        gambar();
        filter.focus();
      });
      const [teksStatus, kelasStatus] = labelKontrak[t.status_kontrak] || ['Aktif', 'badge-success'];
      const selKontrak = document.createElement('div');
      const rentang = [t.kontrak_mulai, t.kontrak_selesai].filter(Boolean).join(' – ');
      const lencana = document.createElement('span');
      lencana.className = 'badge ' + kelasStatus;
      lencana.textContent = teksStatus;
      if (rentang) {
        const tgl = document.createElement('div');
        tgl.style.fontSize = '0.78rem';
        tgl.style.marginTop = '0.2rem';
        tgl.textContent = rentang;
        selKontrak.append(lencana, tgl);
      } else selKontrak.append(lencana);

      return [
        [t.kode_stand, t.nama].filter(Boolean).join(' · '),
        namaKampus.get(t.kampus_id) || '—',
        [t.nama_pemilik, t.kontak].filter(Boolean).join(' · ') || '—',
        selKontrak,
        statistik?.nilai == null ? 'Belum ada penilaian' : skor(statistik.nilai) + ' / ' + statistik.jumlah + ' ulasan',
        kelompok(tautan('/admin/qr?tenant=' + t.id, 'Kartu QR')),
        kelompok(tautan('/admin/tenant/' + t.id, 'Ubah'), ...tindakan)
      ];
    }));
    isi('adminTenantsCountBadge', rows.length + ' tenant');
  }
  id('adminTenantsFilterCampus').addEventListener('change', gambar, { signal });
  id('adminTenantsSearch').addEventListener('input', gambar, { signal });
  gambar();
}

export async function formulirTenant({ signal }, tenantId) {
  const [kampus, tenant] = await Promise.all([admin('kampus'), tenantId ? admin('tenant') : []]);
  if (signal.aborted) return;
  const data = tenantId ? tenant.find(t => t.id === tenantId) : {};
  if (!data) throw new Error('Tenant tidak ditemukan.');
  const form = id('adminTenantForm');
  pilih('tenant_form_campus_id', kampus, k => k.nama, 'Pilih kampus');
  const sandi = id('tenant_form_password');
  const username = id('tenant_form_username');
  const akses = sandi.closest('.form-group').parentElement;
  const email = field(akses, 'tenant_form_owner_email', 'Email akun pemilik', 'email');
  const infoEmail = document.createElement('small');
  infoEmail.className = 'field-hint';
  infoEmail.textContent = 'Gunakan @gmail.com, @unusa.ac.id, atau @student.unusa.ac.id. Akun pemilik lama yang pernah dicabut dapat ditautkan kembali.';
  email.after(infoEmail);
  field(id('tenant_form_contract_status').closest('.form-group').parentElement, 'tenant_form_mou', 'Nomor MoU (opsional)');
  const deskripsi = id('tenant_form_description').closest('.form-group');
  const jam = document.createElement('div');
  jam.className = 'tenant-form-row-2';
  deskripsi.after(jam);
  const buka = field(jam, 'tenant_form_jam_buka', 'Jam buka (WIB)', 'time');
  const tutup = field(jam, 'tenant_form_jam_tutup', 'Jam tutup (WIB)', 'time');
  function wajibJam() {
    buka.required = tutup.required = Boolean(buka.value || tutup.value);
  }
  jam.addEventListener('input', wajibJam, { signal });
  const nomor = id('tenant_form_stall_number');
  nomor.disabled = false;
  nomor.required = false;
  nomor.readOnly = true;
  nomor.value = data.kode_stand ?? '';
  nomor.placeholder = 'Dibuat otomatis saat disimpan';
  const foto = id('tenant_form_photo');
  foto.disabled = false;
  sandi.minLength = 8;
  sandi.maxLength = 72;
  sandi.autocomplete = 'new-password';
  username.autocomplete = 'off';
  username.pattern = '[a-z0-9_.\\-]{3,40}';
  isiForm(bidang, data);
  for (const input of [buka, tutup]) input.value = input.value.slice(0, 5);
  wajibJam();
  const submit = id('tenantFormSubmitBtn');
  const status = pesanDi(form, true);
  submit.disabled = false;
  submit.textContent = tenantId ? 'Simpan Perubahan Tenant' : 'Simpan Tenant';
  if (tenantId) isi('tenantFormTitle', 'Ubah tenant');
  function akunTerhubung(nama) {
    username.value = nama ?? '';
    for (const control of [username, sandi, email]) control.disabled = Boolean(nama);
  }
  akunTerhubung(data.username);
  if (data.username) akses.append(tombol('Cabut akses pemilik', button => {
    if (!window.confirm('Cabut akses laporan pemilik tenant ini? Anda dapat mengaktifkannya kembali kapan saja.')) return;
    return jalankan(button, status, async () => {
      await api('/admin/pemilik/' + tenantId, { method: 'DELETE' });
      akunTerhubung(null);
      button.remove();
      username.focus();
      status('Akses pemilik dicabut. Anda dapat menautkan kembali pemilik lama atau mendaftarkan pemilik baru.');
    });
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    jalankan(submit, status, async () => {
      const buatAkun = !username.disabled && [username, email, sandi].some(input => input.value);
      if (buatAkun && [username, email, sandi].some(input => !input.value)) {
        throw new Error('Isi nama pengguna, email, dan kata sandi pemilik.');
      }
      const isian = dataForm(bidang);
      const hasil = await simpan('tenant', tenantId, isian, foto.files[0]);
      tenantId = hasil.id;
      foto.value = '';
      isi('tenantFormTitle', 'Ubah tenant');
      submit.textContent = 'Simpan Perubahan Tenant';
      history.replaceState(history.state, '', '/admin/tenant/' + tenantId);
      segarkanKatalog();
      if (buatAkun) {
        try {
          await api('/admin/pemilik/' + tenantId, { method: 'POST', data: {
            username: username.value, email: email.value, sandi: sandi.value
          } });
        } catch (error) {
          const daftarTerbaru = await admin('tenant').catch(() => []);
          const tersimpan = daftarTerbaru.find(t => t.id === tenantId);
          if (tersimpan?.kode_stand) nomor.value = tersimpan.kode_stand;
          throw new Error('Data tenant sudah tersimpan. Akses pemilik belum aktif: ' + error.message);
        }
      }
      navigasi(isian.aktif ? '/admin/tenant' : '/admin/tenant?status=arsip');
    });
  }, { signal });
}
