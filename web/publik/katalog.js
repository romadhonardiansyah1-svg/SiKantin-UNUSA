export const aspek = ['Cita rasa', 'Kebersihan', 'Porsi', 'Kualitas bahan', 'Pembayaran'];
export const kunciAspek = ['rasa', 'kebersihan', 'porsi', 'kualitas', 'cara_pembayaran'];
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
export const harga = nilai => rupiah.format(nilai);
export const skor = nilai => nilai.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const kunciKategori = kategori => String(kategori ?? '').trim().toLocaleLowerCase('id');
const petaLabelKategori = { makanan: 'Makanan', minuman: 'Minuman', snack: 'Snack' };
export const labelKategori = kategori => petaLabelKategori[kunciKategori(kategori)] || String(kategori ?? '').trim();
export const detailUrl = tenant => '/tenant/' + encodeURIComponent(tenant.slug);

export function jamOperasional({ jam_buka, jam_tutup }) {
  if (!jam_buka || !jam_tutup) return '';
  const buka = jam_buka.slice(0, 5).replace(':', '.');
  const tutup = jam_tutup.slice(0, 5).replace(':', '.');
  return buka + '–' + tutup + ' WIB' + (tutup < buka ? ' (tutup esok hari)' : '');
}

export function statusBukaWib({ jam_buka, jam_tutup }, sekarang = new Date()) {
  if (!jam_buka || !jam_tutup) return null;
  const bagian = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(sekarang);
  const jam = Number(bagian.find(p => p.type === 'hour')?.value ?? 0);
  const menit = Number(bagian.find(p => p.type === 'minute')?.value ?? 0);
  const kini = jam * 60 + menit;
  const keMenit = teks => {
    const [h, m] = teks.slice(0, 5).split(':').map(Number);
    return h * 60 + m;
  };
  const mulai = keMenit(jam_buka);
  const selesai = keMenit(jam_tutup);
  return mulai < selesai ? (kini >= mulai && kini < selesai) : (kini >= mulai || kini < selesai);
}

export function hargaMulai(daftarMenu) {
  if (!daftarMenu?.length) return 'Menu sedang disiapkan';
  const tersedia = daftarMenu.filter(m => m.tersedia !== false);
  if (!tersedia.length) return 'Stok habis sementara';
  return 'Mulai ' + harga(Math.min(...tersedia.map(m => m.harga)));
}

export const surveiUrl = tenant => detailUrl(tenant) + '/survei';

export function statistik(ulasan) {
  if (!ulasan.length) return { nilai: null, aspek: aspek.map(() => null), jumlah: 0 };
  const rata = nilai => nilai.length ? nilai.reduce((a, b) => a + b, 0) / nilai.length : null;
  const valid = nilai => Number.isFinite(nilai);
  return {
    nilai: rata(ulasan.flatMap(u => u.aspek).filter(valid)),
    aspek: aspek.map((_, i) => rata(ulasan.map(u => u.aspek[i]).filter(valid))),
    jumlah: ulasan.length
  };
}
export const statistikTenant = tenant => tenant.statistik ?? statistik(tenant.ulasan);

export function filterKatalog(daftar, params) {
  const kampus = params.get('kampus');
  const kategori = params.get('kategori');
  const kata = (params.get('q') || '').trim().toLocaleLowerCase('id');
  const hasil = daftar.filter(t => {
    const menu = kategori ? t.menu.filter(m => kunciKategori(m.kategori) === kunciKategori(kategori)) : t.menu;
    return (!kampus || t.kampus === kampus) && (!kategori || menu.length > 0)
      && (!kata || [t.nama, ...menu.map(m => m.nama)].some(n => n.toLocaleLowerCase('id').includes(kata)));
  });
  switch (params.get('urut')) {
    case 'name_asc': return hasil.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    case 'reviews_desc': return hasil.sort((a, b) => statistikTenant(b).jumlah - statistikTenant(a).jumlah);
    case 'rating_desc': return hasil.sort((a, b) => (statistikTenant(b).nilai ?? 0) - (statistikTenant(a).nilai ?? 0));
    default: return hasil;
  }
}

export function tujuanSurvei(path, daftar) {
  return daftar.find(t => surveiUrl(t) === path);
}
