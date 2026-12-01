import { mulaiMuat } from './muat.js';

export class ApiError extends Error {
  constructor(status, pesan, kode = '') {
    super(pesan);
    this.status = status;
    this.kode = kode;
  }
}

function bersihkanPenandaSesi() {
  document.cookie = 'sikantin_ada=; Path=/; Max-Age=0; SameSite=Lax';
}

export function adaPenandaSesi() {
  return /(?:^|;\s*)sikantin_ada=1(?:;|$)/.test(document.cookie);
}

async function permintaan(path, method, data) {
  const options = { method, cache: 'no-store' };
  if (method === 'GET') options.signal = AbortSignal.timeout?.(15000);
  if (data instanceof FormData) options.body = data;
  else if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  try {
    const respons = await fetch('/api' + path, options);
    if (!respons.headers.get('Content-Type')?.includes('application/json')) {
      throw new ApiError(respons.ok ? 502 : respons.status, 'Layanan belum dapat dihubungi. Coba lagi.');
    }
    const hasil = await respons.json();
    if (!respons.ok) throw new ApiError(respons.status, hasil.pesan || 'Permintaan belum berhasil.', hasil.kode || '');
    return hasil;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw new ApiError(504, 'Layanan terlalu lama merespons. Coba lagi.');
    if (error instanceof SyntaxError) throw new ApiError(502, 'Respons layanan tidak dapat dibaca. Coba lagi.');
    throw new ApiError(503, 'Koneksi terputus. Coba lagi.');
  }
}

let refresh;
export async function api(path, { method = 'GET', data, sesi = true } = {}) {
  if (method === 'GET') mulaiMuat(path);
  try { return await permintaan(path, method, data); }
  catch (error) {
    if (!sesi || error.status !== 401) throw error;
    refresh ??= permintaan('/auth/refresh', 'POST').finally(() => { refresh = undefined; });
    try {
      await refresh;
    } catch (err) {
      if ([401, 403].includes(err.status)) bersihkanPenandaSesi();
      throw err;
    }
    return permintaan(path, method, data);
  }
}

let cekLayanan;
export function layananAktif() {
  return cekLayanan ??= api('/status', { sesi: false }).then(hasil => hasil.operasional).catch(error => {
    if (error.status === 404) return false;
    throw error;
  });
}

export let profilAktif = null;
let cekSesi;
export function catatSesi(profil) {
  cekSesi = undefined;
  profilAktif = profil;
  if (!profil) bersihkanPenandaSesi();
  document.dispatchEvent(new Event('sesi-berubah'));
}

export function sesiAktif() {
  if (cekSesi) return cekSesi;
  if (!profilAktif && !adaPenandaSesi()) {
    return Promise.resolve(null);
  }
  const jalankanCek = api('/auth/sesi').catch(error => {
    if ([401, 403].includes(error.status)) {
      bersihkanPenandaSesi();
      return null;
    }
    throw error;
  }).then(profil => {
    if (cekSesi === jalankanCek) catatSesi(profil);
    return profilAktif;
  }).finally(() => {
    if (cekSesi === jalankanCek) cekSesi = undefined;
  });
  cekSesi = jalankanCek;
  return jalankanCek;
}

export const navigasi = tujuan => document.dispatchEvent(new CustomEvent('navigasi', { detail: tujuan }));
export const segarkanKatalog = () => document.dispatchEvent(new Event('katalog-berubah'));

export async function keluar() {
  await api('/auth/keluar', { method: 'POST', sesi: false });
  catatSesi(null);
  navigasi('/');
}
