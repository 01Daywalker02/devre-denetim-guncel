// KiCad resmî simge kitaplığından bacak bilgisini çıkarır: node arac/kicad_kitaplik_cikar.mjs <kicad-symbols klasörü> <çıktı.json>
// Her simge için: kitaplık adı, simge adı, bacaklar (numara, ad, tür, gizli mi, ek görev adları), kılıf, kılıf süzgeci, açıklama.
import fs from 'node:fs'; import path from 'node:path';
import { sexprCoz, cocuk, cocuklar, deger, bayrak } from '../src/sexpr.mjs';
import { bacakNumaralariniAc } from '../src/sema_oku.mjs';

const [, , kaynak, cikti] = process.argv;
const oku = (dosya) => cocuklar(sexprCoz(fs.readFileSync(dosya, 'utf8')), 'symbol');
const sonuc = [], sorunlar = [];
for (const k of fs.readdirSync(kaynak).sort()) {
  const m = /^(.+)\.kicad_sym(dir)?$/.exec(k); if (!m) continue;
  const yol = path.join(kaynak, k);
  const dosyalar = m[2] ? fs.readdirSync(yol).filter((d) => d.endsWith('.kicad_sym')).sort().map((d) => path.join(yol, d)) : [yol];
  const simgeler = new Map(); for (const d of dosyalar) for (const s of oku(d)) simgeler.set(s[1], s);
  const zincir = (ad) => { const l = []; for (let a = ad; a !== null;) { const s = simgeler.get(a); if (!s || l.includes(s)) { sorunlar.push(`${m[1]}:${ad} atası yok: ${a}`); break; } l.push(s); a = deger(s, 'extends', null); } return l; };
  for (const [ad, s] of [...simgeler].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const z = zincir(ad), kok = z[z.length - 1];
    if (z.some((x) => cocuk(x, 'power'))) continue;            // besleme simgesi parça değildir
    const oz = (n) => { for (const x of z) for (const p of cocuklar(x, 'property')) if (p[1] === n) return p[2] ?? ''; return ''; };
    const bacaklar = new Map();
    for (const alt of cocuklar(kok, 'symbol')) {
      const g = /_(\d+)_(\d+)$/.exec(alt[1]); if (g && Number(g[2]) > 1) continue;   // ikinci gövde biçimi aynı bacakları yineler
      for (const p of cocuklar(alt, 'pin')) {
        const no = cocuk(p, 'number')?.[1] ?? '', b = { ad: cocuk(p, 'name')?.[1] ?? '', tur: p[1], gizli: bayrak(p, 'hide'), ek: cocuklar(p, 'alternate').map((a) => a[1]) };
        for (const n of bacakNumaralariniAc(no)) if (!bacaklar.has(n)) bacaklar.set(n, { ...b, birim: g ? Number(g[1]) : 1 });
      }
    }
    sonuc.push({ kit: m[1], ad, ata: kok[1], ref: oz('Reference'), kilif: oz('Footprint'), suzgec: oz('ki_fp_filters'), belge: oz('Datasheet'), aciklama: oz('Description'), bacaklar: Object.fromEntries(bacaklar) });
  }
}
fs.writeFileSync(cikti, JSON.stringify(sonuc));
console.log(sonuc.length, 'simge;', sorunlar.length, 'sorun', sorunlar.slice(0, 5));
