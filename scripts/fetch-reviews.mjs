// Ambil review Google Maps (SerpApi) untuk tiap tempat di master.json -> reviews.json.
// Dijalankan mingguan oleh GitHub Actions (.github/workflows/reviews.yml); bisa juga manual:
//   SERPAPI_KEY=... node scripts/fetch-reviews.mjs
// Juga mengisi review untuk item layanan (lihat bagian bawah).
// Bila satu tempat gagal, review lama tempat itu dipertahankan, dan script gagal hanya jika SEMUA tempat gagal.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchPlaceReviews } from '../lib/serpapi.mjs';

const key = process.env.SERPAPI_KEY;
if (!key) {
  console.error('SERPAPI_KEY belum diisi.');
  process.exit(1);
}

const master = JSON.parse(readFileSync(new URL('../master.json', import.meta.url), 'utf8'));
const FILE = new URL('../reviews.json', import.meta.url);
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const out = { ...old };
let ok = 0;

for (const p of master.places) {
  if (!p.reviewQuery && !p.reviewDataId) continue;
  try {
    const d = await fetchPlaceReviews({
      key,
      q: p.reviewQuery,
      dataId: p.reviewDataId || old[p.id]?.dataId, // dataId lama dipakai ulang -> hemat 1 kredit
    });
    if (!d.reviews.length) throw new Error('tidak ada review berteks');
    out[p.id] = d;
    ok++;
    console.log(`✔ [${p.id}] ${p.name} → cocok dengan: ${d.matched} (${d.address}) — ${d.reviews.length} review`);
  } catch (e) {
    console.error(`✖ [${p.id}] ${p.name}: ${e.message} (review lama dipertahankan)`);
  }
}

// Layanan (RS, SPBU, hotel, rental, dst.): kunci = placeId Google Maps tiap item. Lebih hemat dari tempat wisata:
// 6 review per item dan hanya diperbarui bila data lebih dari 30 hari (atau belum ada). Paksa semua: FORCE_SERVICES=1.
const MAX_AGE = 30 * 86400000;
for (const sv of master.services || []) {
  for (const g of sv.groups) {
    for (const it of g.items) {
      const id = it.placeId;
      if (!id) continue;
      const prev = old[id];
      if (prev?.fetchedAt && Date.now() - Date.parse(prev.fetchedAt) < MAX_AGE && !process.env.FORCE_SERVICES) continue;
      try {
        const d = await fetchPlaceReviews({ key, q: it.reviewQuery || `${it.name} Pacitan`, dataId: it.reviewDataId || prev?.dataId, target: 6 });
        if (!d.reviews.length) throw new Error('tidak ada review berteks');
        out[id] = { ...d, fetchedAt: new Date().toISOString() };
        ok++;
        console.log(`✔ [${sv.id}] ${it.name} → cocok dengan: ${d.matched} — ${d.reviews.length} review`);
      } catch (e) {
        console.error(`✖ [${sv.id}] ${it.name}: ${e.message} (review lama dipertahankan)`);
      }
    }
  }
}

writeFileSync(FILE, JSON.stringify(out, null, 2) + '\n');
if (!ok) process.exit(1);
