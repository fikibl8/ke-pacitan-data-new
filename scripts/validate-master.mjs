// Validasi master.json: dijalankan otomatis (GitHub Actions) tiap push, bisa juga manual: node scripts/validate-master.mjs
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const m = JSON.parse(readFileSync(new URL('master.json', root), 'utf8'));
const errors = [];
const inPacitan = (lat, lng) => typeof lat === 'number' && typeof lng === 'number' && lat > -8.6 && lat < -7.8 && lng > 110.6 && lng < 111.6;

const ids = new Set();
for (const p of m.places || []) {
  const tag = `places[${p.id}] "${p.name}"`;
  if (ids.has(p.id)) errors.push(`${tag}: id ganda`);
  ids.add(p.id);
  if (!inPacitan(p.lat, p.lng)) errors.push(`${tag}: lat/lng wajib ada dan harus di wilayah Pacitan (dapat ${p.lat}, ${p.lng})`);
  for (const v of p.youtubeIds || []) if (!/^[\w-]{11}$/.test(v)) errors.push(`${tag}: youtubeId tidak valid: ${v}`);
  if (!(m.categories || []).some((c) => c.id === p.category)) errors.push(`${tag}: kategori "${p.category}" tidak ada di categories`);
  for (const im of p.images || []) if (!/^https?:/.test(im.src) && !existsSync(new URL(im.src, root))) errors.push(`${tag}: berkas foto tidak ada: ${im.src}`);
}
for (const s of m.services || []) for (const g of s.groups) for (const im of [...(g.images || []), ...g.items.flatMap((it) => it.images || [])]) if (!/^https?:/.test(im.src) && !existsSync(new URL(im.src, root))) errors.push(`services[${s.id}] "${g.title}": berkas foto tidak ada: ${im.src}`);
for (const s of m.services || []) for (const g of s.groups) for (const it of g.items)
  if (!inPacitan(it.lat, it.lng)) errors.push(`services[${s.id}] "${it.name}": lat/lng wajib ada dan harus di wilayah Pacitan`);
for (const h of m.heroSlides || []) if (h.placeId && !ids.has(h.placeId)) errors.push(`heroSlides[${h.id}]: placeId ${h.placeId} tidak ada`);
for (const it of m.itineraries || []) {
  if ((it.stops || []).length < 2) errors.push(`itineraries[${it.id}]: minimal 2 pemberhentian`);
  for (const st of it.stops || []) if (!ids.has(st.placeId)) errors.push(`itineraries[${it.id}]: placeId ${st.placeId} tidak ada`);
}
for (const p of m.promos || []) {
  const tag = `promos[${p.id}] "${p.title}"`;
  if (!p.id || !p.title) errors.push(`${tag}: id dan title wajib`);
  if (p.placeId && !ids.has(p.placeId)) errors.push(`${tag}: placeId ${p.placeId} tidak ada`);
  if (p.until && !/^\d{4}-\d{2}-\d{2}$/.test(p.until)) errors.push(`${tag}: until harus YYYY-MM-DD`);
  if (p.image?.src && !/^https?:/.test(p.image.src) && !existsSync(new URL(p.image.src, root))) errors.push(`${tag}: berkas foto tidak ada: ${p.image.src}`);
}
for (const e of m.events || []) {
  const tag = `events[${e.id}] "${e.title}"`;
  if (!e.id || !e.title || !e.location) errors.push(`${tag}: id, title, location wajib`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) errors.push(`${tag}: date harus YYYY-MM-DD`);
  if (e.endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(e.endDate) || e.endDate < e.date)) errors.push(`${tag}: endDate harus YYYY-MM-DD dan tidak sebelum date`);
  if (e.placeId && !ids.has(e.placeId)) errors.push(`${tag}: placeId ${e.placeId} tidak ada`);
}
for (const j of m.jlsPoints || []) if (j.placeId && !ids.has(j.placeId)) errors.push(`jlsPoints[${j.id}]: placeId ${j.placeId} tidak ada`);

if (errors.length) {
  console.error('master.json TIDAK valid:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`master.json valid: versi ${m.version}, ${m.places.length} tempat, semua punya lat/lng.`);
