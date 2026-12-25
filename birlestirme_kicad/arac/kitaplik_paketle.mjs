// Çıkarılmış bacak bilgisini programa sığacak biçime getirir:
//   node arac/kitaplik_paketle.mjs <ham.json> <kaynak kimliği> <kaynak tarihi> <çıktı.txt>
// Biçim (deflate-raw + base64): başlık satırı \n kılıf adları \n kılıf süzgeçleri \n bacak düzenleri \n parçalar; bölümler \x1e, satırlar \n ile ayrılır.
import fs from 'node:fs'; import zlib from 'node:zlib';

const EN_COK_BACAK = 256, EN_AZ_BACAK = 3;
/** Belirli bir parçayı değil genel bir çizimi gösteren kitaplıklar. */
const GENEL_KIT = /^(Auxiliary_Items|Connector|Device|Graphic|Jumper|Mechanical|Motor|Relay$|Simulation|Switch|Transformer|Valve)/;
const GENEL_AD = /^(Q_|D_|LED_|DIODE)/;
const TUR = { bidirectional: 'b', power_in: 'g', passive: 'e', input: 'i', output: 'o', no_connect: 'n', power_out: 'k', open_collector: 'c', tri_state: 't', open_emitter: 'a', free: 'f', unspecified: 'u' };

const [, , girdi, kimlik, tarih, cikti] = process.argv;
const ham = JSON.parse(fs.readFileSync(girdi, 'utf8'));
const dizin = () => { const m = new Map(); return { no: (s) => { if (!m.has(s)) m.set(s, m.size); return m.get(s); }, liste: () => [...m.keys()] }; };
const kilifar = dizin(), suzgecler = dizin(), duzenler = dizin(), kitler = new Map();
let parca = 0;
for (const h of ham) {
  const l = Object.entries(h.bacaklar);
  if (GENEL_KIT.test(h.kit) || GENEL_AD.test(h.ad) || l.length < EN_AZ_BACAK || l.length > EN_COK_BACAK || l.some(([n]) => !n)) continue;
  if (/[\n\t\x1e]/.test(h.ad + l.map(([n, b]) => n + b.ad).join(''))) throw new Error(`ayraç içeren ad: ${h.ad}`);
  l.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  const sirali = l.every(([n], i) => n === String(i + 1));
  const duzen = [sirali ? '' : l.map(([n]) => n).join(' '), l.map(([, b]) => TUR[b.tur] ?? 'u').join(''), ...l.map(([, b]) => b.ad)].join('\t');
  if (!kitler.has(h.kit)) kitler.set(h.kit, []);
  kitler.get(h.kit).push([h.ad, duzenler.no(duzen), kilifar.no(h.kilif.split(':').pop()), suzgecler.no(h.suzgec)].map((x, i) => (i ? x.toString(36) : x)).join('\t'));
  parca++;
}
const baslik = JSON.stringify({ bicim: 1, kaynak: 'https://gitlab.com/kicad/libraries/kicad-symbols', kimlik, tarih, parca, duzen: duzenler.liste().length, enCokBacak: EN_COK_BACAK });
const metin = [baslik, kilifar.liste().join('\n'), suzgecler.liste().join('\n'), duzenler.liste().join('\n'), [...kitler].map(([k, l]) => `>${k}\n${l.join('\n')}`).join('\n')].join('\x1e');
const b64 = zlib.deflateRawSync(Buffer.from(metin, 'utf8'), { level: 9, memLevel: 9 }).toString('base64');
fs.writeFileSync(cikti, b64 + '\n');
console.log(baslik, 'metin', metin.length, 'base64', b64.length);
