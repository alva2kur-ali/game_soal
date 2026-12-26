// === URL WEB APP APPS SCRIPT ===
const API_URL = 'https://script.google.com/macros/s/AKfycbwS_TzGpWVvZchU3Ohc6H30BaXj8d3bRGMkV_471grvlM5z-JmybuPyxOJIATUXZ21S/exec';

let daftarSoal = [];
let indexSoal = 0;
let skor = 0;
let mapelAktif = '';
let jawabanTerakhirUser = '';
let adminPasswordAktif = '';
let semuaSoalAdmin = [];

function escapeHtml(teks) {
  return String(teks || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(teks) {
  return String(teks || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

async function postApi(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

// ================= NAVIGASI =================
function tampilkanHalaman(id) {
  document.querySelectorAll('.card').forEach(c => c.classList.remove('aktif'));
  const target = document.getElementById('halaman-' + id);
  if (target) target.classList.add('aktif');

  document.getElementById('btnModeUser').classList.toggle('active', id !== 'admin' && id !== 'login-admin');
  document.getElementById('btnModeAdmin').classList.toggle('active', id === 'admin' || id === 'login-admin');
}

let toastTimer;
function showToast(pesan) {
  const el = document.getElementById('toast');
  el.textContent = pesan;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

// ================= EFEK SUARA (WEB AUDIO API) =================
let audioCtx;
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function mainkanTepukTangan() {
  const ctx = getAudioCtx();
  const durasi = 0.08;
  for (let i = 0; i < 10; i++) {
    const start = ctx.currentTime + i * 0.09 + Math.random() * 0.02;
    const bufferSize = Math.floor(ctx.sampleRate * durasi);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let j = 0; j < bufferSize; j++) {
      data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 600;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, start);
    gain.gain.exponentialRampToValueAtTime(0.01, start + durasi);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(start);
  }
}

function mainkanSuaraDodot() {
  const ctx = getAudioCtx();
  const now = ctx.currentTime;

  const buatNada = (frekAwal, frekAkhir, mulai, dur) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frekAwal, mulai);
    osc.frequency.exponentialRampToValueAtTime(frekAkhir, mulai + dur);

    gain.gain.setValueAtTime(0.18, mulai);
    gain.gain.exponentialRampToValueAtTime(0.01, mulai + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(mulai);
    osc.stop(mulai + dur);
  };

  buatNada(260, 220, now, 0.16);
  buatNada(210, 110, now + 0.18, 0.32);
}

// ================= FITUR USER / KUIS =================
async function mulaiKuis(mapel) {
  mapelAktif = mapel;
  indexSoal = 0;
  skor = 0;
  document.getElementById('badgeMapel').textContent = mapel;
  document.getElementById('skorSekarang').textContent = '⭐ 0';
  document.getElementById('teksPertanyaan').textContent = 'Memuat soal...';
  document.getElementById('wadahOpsi').innerHTML = '';
  document.getElementById('boxFeedback').classList.add('hidden');
  tampilkanHalaman('kuis');

  try {
    const res = await fetch(`${API_URL}?action=getSoal&mapel=${encodeURIComponent(mapel)}`, {
      redirect: 'follow'
    });
    const json = await res.json();
    if (!json.ok || !Array.isArray(json.data) || !json.data.length) {
      document.getElementById('teksPertanyaan').textContent =
        json.error || `Belum ada soal untuk ${mapel}. Tambahkan lewat menu Admin ya!`;
      return;
    }
    daftarSoal = json.data;
    tampilkanSoal();
  } catch (err) {
    document.getElementById('teksPertanyaan').textContent =
      'Gagal memuat soal. Periksa deployment Web App Apps Script.';
  }
}

function tampilkanSoal() {
  const s = daftarSoal[indexSoal];
  document.getElementById('progressSoal').textContent = `Soal ${indexSoal + 1} / ${daftarSoal.length}`;
  document.getElementById('teksPertanyaan').textContent = s.pertanyaan;
  document.getElementById('boxFeedback').classList.add('hidden');
  document.getElementById('wadahAI').classList.add('hidden');
  document.getElementById('btnTanyaAI').disabled = false;

  const wadah = document.getElementById('wadahOpsi');
  wadah.innerHTML = '';
  const opsi = [
    { huruf: 'A', teks: s.opsiA },
    { huruf: 'B', teks: s.opsiB },
    { huruf: 'C', teks: s.opsiC }
  ];

  opsi.forEach(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-opsi';
    btn.innerHTML = `<span class="huruf">${escapeHtml(item.huruf)}</span> <span>${escapeHtml(item.teks)}</span>`;
    btn.onclick = () => cekJawaban(item.huruf, btn);
    wadah.appendChild(btn);
  });
}

function cekJawaban(pilihan, btnEl) {
  const s = daftarSoal[indexSoal];
  jawabanTerakhirUser = pilihan;
  const semuaBtn = document.querySelectorAll('.btn-opsi');
  semuaBtn.forEach(b => (b.disabled = true));

  const ikon = document.getElementById('ikonFeedback');
  const judul = document.getElementById('judulFeedback');
  const poinPerSoal = Math.round(100 / daftarSoal.length);

  if (pilihan === s.jawaban) {
    btnEl.classList.add('benar');
    skor = Math.min(100, skor + poinPerSoal);
    document.getElementById('skorSekarang').textContent = `⭐ ${skor}`;
    ikon.innerHTML = '<span class="piala-getar">🏆</span>';
    judul.textContent = 'Yey! Jawabanmu Benar!';
    judul.style.color = '#16a34a';
    mainkanTepukTangan();
  } else {
    btnEl.classList.add('salah');
    semuaBtn.forEach(b => {
      if (b.querySelector('.huruf').textContent === s.jawaban) b.classList.add('benar');
    });
    ikon.innerHTML = '<span class="nangis-goyang">😢</span>';
    judul.textContent = `Ups! Yang benar adalah ${s.jawaban}`;
    judul.style.color = '#ef4444';
    mainkanSuaraDodot();
  }

  document.getElementById('boxFeedback').classList.remove('hidden');
}

function soalBerikutnya() {
  indexSoal++;
  if (indexSoal < daftarSoal.length) {
    tampilkanSoal();
  } else {
    selesaikanKuis();
  }
}

async function selesaikanKuis() {
  const nama = document.getElementById('namaSiswa').value.trim() || 'Juara Cilik';
  document.getElementById('angkaSkorAkhir').textContent = skor;
  document.getElementById('pesanHasil').textContent = `Hebat, ${nama}! Kamu telah menyelesaikan kuis ${mapelAktif}.`;
  tampilkanHalaman('hasil');
  mainkanTepukTangan();

  try {
    await postApi({ action: 'simpanSkor', nama, mapel: mapelAktif, skor });
  } catch (_) {}
}

// ================= FITUR TANYA AI =================
function buatPenjelasanCadangan(s) {
  const petaOpsi = {
    A: s.opsiA,
    B: s.opsiB,
    C: s.opsiC
  };
  const teksBenar = petaOpsi[s.jawaban] ? ` (${s.jawaban}: ${petaOpsi[s.jawaban]})` : '';
  return `Jawaban yang tepat adalah ${s.jawaban}${teksBenar}. Coba perhatikan kembali kata kunci pada soal "${s.pertanyaan}" agar makin mantap!`;
}

async function panggilTanyaAI() {
  const s = daftarSoal[indexSoal];
  const wadahAI = document.getElementById('wadahAI');
  const teksAI = document.getElementById('teksAI');
  const btn = document.getElementById('btnTanyaAI');

  if (!s) return;

  wadahAI.classList.remove('hidden');
  teksAI.textContent = 'Sebentar ya, Guru AI sedang menyiapkan penjelasan... ✨';
  btn.disabled = true;

  try {
    const json = await postApi({
      action: 'tanyaAI',
      pertanyaan: s.pertanyaan,
      pilihanUser: jawabanTerakhirUser,
      jawabanBenar: s.jawaban,
      opsiText: `A: ${s.opsiA}, B: ${s.opsiB}, C: ${s.opsiC}`
    });

    if (json && json.ok && json.penjelasan) {
      teksAI.textContent = json.penjelasan;
    } else {
      teksAI.textContent = buatPenjelasanCadangan(s);
    }
  } catch (err) {
    teksAI.textContent = buatPenjelasanCadangan(s);
  }
}

// ================= FITUR ADMIN =================
function getTombolMataPassword() {
  return document.getElementById('btnTogglePass') || document.getElementById('togglePassword');
}

function setVisibilityPasswordAdmin(terlihat) {
  const input = document.getElementById('inputPassAdmin');
  const btn = getTombolMataPassword();
  if (!input) return;

  input.type = terlihat ? 'text' : 'password';
  if (btn) {
    btn.textContent = terlihat ? '🙈' : '👁️';
    btn.setAttribute('aria-pressed', String(Boolean(terlihat)));
    btn.setAttribute('aria-label', terlihat ? 'Sembunyikan password' : 'Tampilkan password');
  }
}

function lihatPassword() {
  const input = document.getElementById('inputPassAdmin');
  if (!input) return;
  setVisibilityPasswordAdmin(input.type === 'password');
}

function togglePasswordAdmin() {
  lihatPassword();
}

function bukaAdmin() {
  if (adminPasswordAktif) {
    tampilkanHalaman('admin');
    muatSoalAdmin();
  } else {
    const input = document.getElementById('inputPassAdmin');
    if (input) input.value = '';
    setVisibilityPasswordAdmin(false);
    tampilkanHalaman('login-admin');
    if (input) input.focus();
  }
}

async function loginAdmin() {
  const input = document.getElementById('inputPassAdmin');
  const pass = input ? input.value : '';
  if (!pass) return showToast('Masukkan password dulu!');

  try {
    const json = await postApi({ action: 'adminLogin', password: pass });
    if (json.ok) {
      adminPasswordAktif = pass;
      if (input) input.value = '';
      setVisibilityPasswordAdmin(false);
      tampilkanHalaman('admin');
      muatSoalAdmin();
      showToast('Selamat datang, Admin!');
    } else {
      showToast(json.error || 'Password salah!');
    }
  } catch (err) {
    showToast('Gagal terhubung ke server.');
  }
}

function logoutAdmin() {
  adminPasswordAktif = '';
  const input = document.getElementById('inputPassAdmin');
  if (input) input.value = '';
  setVisibilityPasswordAdmin(false);
  resetFormSoal();
  tampilkanHalaman('beranda');
}

async function muatSoalAdmin() {
  const tbody = document.getElementById('tbodySoal');
  const jumlahKolom = document.querySelectorAll('#halaman-admin .tabel-soal thead th').length || 7;
  tbody.innerHTML = `<tr><td colspan="${jumlahKolom}" class="text-center">Memuat...</td></tr>`;

  try {
    const res = await fetch(`${API_URL}?action=getSoal&mapel=SEMUA`, { redirect: 'follow' });
    const json = await res.json();
    semuaSoalAdmin = Array.isArray(json.data) ? json.data : [];
    if (!semuaSoalAdmin.length) {
      tbody.innerHTML = `<tr><td colspan="${jumlahKolom}" class="text-center">Belum ada soal.</td></tr>`;
      return;
    }
    tbody.innerHTML = semuaSoalAdmin
      .map(s => {
        const safeId = escapeAttr(s.id);
        return `
          <tr>
            <td><strong>${escapeHtml(s.mapel)}</strong></td>
            <td>${escapeHtml(s.pertanyaan)}</td>
            <td>${escapeHtml(s.opsiA)}</td>
            <td>${escapeHtml(s.opsiB)}</td>
            <td>${escapeHtml(s.opsiC)}</td>
            <td><strong>${escapeHtml(s.jawaban)}</strong></td>
            <td class="aksi-cell">
              <button type="button" class="btn btn-warning btn-sm" onclick="pilihEdit('${safeId}')">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="hapusSoal('${safeId}')">Hapus</button>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="${jumlahKolom}" class="text-center">Gagal memuat data.</td></tr>`;
  }
}

async function simpanAtauEditSoal() {
  const id = document.getElementById('soalId').value;
  const data = {
    id,
    mapel: document.getElementById('adminMapel').value,
    pertanyaan: document.getElementById('adminPertanyaan').value.trim(),
    opsiA: document.getElementById('adminOpsiA').value.trim(),
    opsiB: document.getElementById('adminOpsiB').value.trim(),
    opsiC: document.getElementById('adminOpsiC').value.trim(),
    jawaban: document.getElementById('adminJawaban').value
  };

  try {
    const json = await postApi({
      action: id ? 'editSoal' : 'simpanSoal',
      password: adminPasswordAktif,
      data
    });
    if (json.ok) {
      showToast(json.message || 'Soal tersimpan.');
      resetFormSoal();
      muatSoalAdmin();
    } else {
      showToast(json.error || 'Gagal menyimpan');
    }
  } catch (err) {
    showToast('Terjadi kesalahan koneksi.');
  }
}

function pilihEdit(id) {
  const s = semuaSoalAdmin.find(x => String(x.id) === String(id));
  if (!s) return;
  document.getElementById('soalId').value = s.id;
  document.getElementById('adminMapel').value = s.mapel;
  document.getElementById('adminPertanyaan').value = s.pertanyaan;
  document.getElementById('adminOpsiA').value = s.opsiA;
  document.getElementById('adminOpsiB').value = s.opsiB;
  document.getElementById('adminOpsiC').value = s.opsiC;
  document.getElementById('adminJawaban').value = s.jawaban;
  document.getElementById('btnSimpanSoal').textContent = '✅ Update Soal';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function hapusSoal(id) {
  if (!confirm('Yakin ingin menghapus soal ini?')) return;
  try {
    const json = await postApi({ action: 'hapusSoal', password: adminPasswordAktif, id });
    if (json.ok) {
      showToast('Soal dihapus.');
      muatSoalAdmin();
    } else {
      showToast(json.error || 'Gagal menghapus');
    }
  } catch (err) {
    showToast('Gagal terhubung ke server.');
  }
}

function resetFormSoal() {
  document.getElementById('formSoal').reset();
  document.getElementById('soalId').value = '';
  document.getElementById('btnSimpanSoal').textContent = '💾 Simpan Soal';
}
