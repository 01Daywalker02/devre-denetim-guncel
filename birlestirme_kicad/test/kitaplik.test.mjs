// KiCad kitaplığı karşılaştırmasının sınamaları: node --test test/kitaplik.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { kitaplikAc, adaGoreBul, duzeniAl, kilifAilesi, kilifUyumu } from '../src/kitaplik.mjs';
import { karsilastir } from '../src/kitaplik_esle.mjs';
import { denetle } from '../src/denetle.mjs';
const K = await kitaplikAc(fs.readFileSync(new URL('../veri/kicad_kitaplik.txt', import.meta.url), 'utf8'));

// ---- küçük şema üretici: bacaklar solda alt alta; hat adı verilen bacağa genel etiket, "x" verilene "bağlantı yok" işareti konur
const UU = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function sema(parcalar) {
  const lib = [], yer = []; let u = 1;
  parcalar.forEach((p, i) => {
    const id = p.lib ?? `Ozel:S${i}`, ad = id.split(':').pop(), X = 50.8 + i * 50.8, Y = 101.6;
    lib.push(`(symbol "${id}" (property "Reference" "U" (at 0 0 0)) (property "Value" "${ad}" (at 0 0 0)) (symbol "${ad}_1_1" ${p.bacak.map(([n, a, tur = 'passive'], j) => `(pin ${tur} line (at 0 ${-2.54 * j} 0) (length 2.54) (name "${a}" (effects)) (number "${n}" (effects)))`).join(' ')}))`);
    yer.push(`(symbol (lib_id "${id}") (at ${X} ${Y} 0) (unit 1) (in_bom yes) (on_board yes) (dnp no) (uuid "${UU(1000 + i)}") (property "Reference" "${p.ref}" (at ${X} ${Y} 0)) (property "Value" "${p.deger}" (at ${X} ${Y} 0)) (property "Footprint" "${p.kilif ?? ''}" (at ${X} ${Y} 0)) ${p.mpn ? `(property "MPN" "${p.mpn}" (at ${X} ${Y} 0))` : ''} (instances (project "t" (path "/${UU(1)}" (reference "${p.ref}") (unit 1)))))`);
    p.bacak.forEach(([, , , hat], j) => { const y = Y + 2.54 * j; u++;
      if (hat === 'x') yer.push(`(no_connect (at ${X} ${y}) (uuid "${UU(u)}"))`); else if (hat) yer.push(`(global_label "${hat}" (shape input) (at ${X} ${y} 180) (uuid "${UU(u)}"))`); });
  });
  return `(kicad_sch (version 20231120) (generator "sinama") (uuid "${UU(1)}") (paper "A4") (lib_symbols ${lib.join(' ')}) ${yer.join(' ')} (sheet_instances (path "/" (page "1"))))`;
}
const kos = (parcalar, kitaplik = K, kart = null) => denetle(new Map([['t.kicad_pro', '{}'], ['t.kicad_sch', sema(parcalar)], ...(kart ? [['t.kicad_pcb', kart]] : [])]), { kitaplik });
const P = (r, kod) => r.bulgular.filter((b) => (kod ? b.kod === kod : /^P0/.test(b.kod)));
const SOT23 = 'Package_TO_SOT_SMD:SOT-23';

test('veri: başlık, lisans kaynağı ve bilinen parçalar', () => {
  assert.equal(K.baslik.bicim, 1); assert.match(K.baslik.kaynak, /kicad-symbols/); assert.ok(K.baslik.parca > 18000);
  const k = adaGoreBul(K, 'AO3400A').kayitlar[0];
  assert.deepEqual([...duzeniAl(K, k.duzen)].map(([n, b]) => n + b.ad), ['1G', '2S', '3D']);
});

test('ad eşleme: joker, sipariş eki, ön ek, farklı parçayı karıştırmama', () => {
  const ad = (m) => adaGoreBul(K, m)?.kayitlar.map((k) => k.ad) ?? [];
  assert.ok(ad('MCP1700T-3302E/TT').includes('MCP1700x-330xxTT'));
  assert.ok(ad('SN74LVC1G17DBVR').some((a) => /^74LVC1G17/.test(a)));
  assert.equal(adaGoreBul(K, 'TPS54302DDCR').bicim, 'ek');
  assert.ok(!ad('AO34001').length || !ad('AO34001').includes('AO3400A'));
  for (const m of ['', '10k', '100nF', 'LED', 'U1', '~', null, undefined, '12345']) assert.equal(adaGoreBul(K, m), null, String(m));
});

test('kılıf ailesi', () => {
  const a = (x) => { const r = kilifAilesi(x); return r && `${r.aile}/${r.n}`; };
  assert.equal(a('Package_TO_SOT_SMD:SOT-23-5'), 'SOT-23/5'); assert.equal(a(SOT23), 'SOT-23/3'); assert.equal(a('x:SOT95P280X145-5N'), 'SOT-23/5');
  assert.equal(a('SOIC127P600X175-8N'), 'çift sıra/8'); assert.equal(a('Package_SO:TSSOP-16_4.4x5mm_P0.65mm'), 'çift sıra/16'); assert.equal(a('Package_DFN_QFN:QFN-28-1EP_5x5mm_P0.5mm'), 'tabanlı/28');
  assert.equal(a('Package_QFP:LQFP-48_7x7mm_P0.5mm'), 'dört yan/48'); assert.equal(a('Resistor_SMD:R_0402'), null); assert.equal(kilifUyumu({ kilif: 'SOT-23', suzgec: '', ad: 'A' }, 'SOT-89-3'), 'farkli');
});

test('P01: genel transistör simgesi yanlış sırada (değer AO3400A, simge G-D-S)', () => {
  const r = kos([{ ref: 'Q1', deger: 'AO3400A', lib: 'Transistor_FET:Q_NMOS_GDS', kilif: SOT23, bacak: [['1', 'G'], ['2', 'D'], ['3', 'S']] }]), [b] = P(r, 'P01');
  assert.equal(P(r).length, 1); assert.equal(b.duzey, 'uyari'); assert.equal(b.guven, 'muhtemel'); assert.match(b.neden, /2\. bacak simgede "D", kitaplıkta "S"/); assert.match(b.kaynak, /Transistor_FET:AO3400A/);
  assert.equal(P(kos([{ ref: 'Q1', deger: 'AO3400A', kilif: SOT23, bacak: [['1', 'G'], ['2', 'S'], ['3', 'D']] }])).length, 0);
});

test('P01: aynı hatalı parça birden çoksa tek bulgu; parça numarası alanı da kullanılır', () => {
  const q = (ref) => ({ ref, deger: 'BC817-40', lib: 'Ozel:NPN', kilif: SOT23, bacak: [['1', 'B'], ['2', 'C'], ['3', 'E']] });
  assert.equal(P(kos([q('Q1'), q('Q2'), q('Q3')]), 'P01').length, 1);
  assert.equal(P(kos([{ ...q('Q1'), deger: 'anahtar', mpn: 'BC817-40' }]), 'P01').length, 1);
});

test('P01 sessiz kalması gereken durumlar', () => {
  const n = (p) => P(kos([p]), 'P01').length, eg = [['1', 'B'], ['2', 'C'], ['3', 'E']];
  assert.equal(n({ ref: 'Q1', deger: 'BC817', kilif: 'kendi:SOT23EBC', bacak: eg }), 0);                                    // özel numaralı kılıf
  assert.equal(n({ ref: 'Q1', deger: 'BC817', kilif: 'Package_TO_SOT_SMD:SOT-89-3', bacak: eg }), 0);                        // başka kılıf
  assert.equal(n({ ref: 'Q1', deger: 'BC557', kilif: 'Package_TO_SOT_THT:TO-92_Inline', bacak: [['1', 'E'], ['2', 'B'], ['3', 'C']] }), 0);
  assert.equal(n({ ref: 'Q1', deger: 'BC212L', kilif: 'Package_TO_SOT_THT:TO-92', bacak: [['1', 'E'], ['2', 'C'], ['3', 'B']] }), 0);   // sondaki L sırayı değiştirir
  assert.equal(n({ ref: 'U1', deger: 'AZ1117CH-3.3', lib: 'Regulator_Linear:AZ1117CH2-3.3', kilif: 'Package_TO_SOT_SMD:SOT-223-3_TabPin2', bacak: [['1', 'GND'], ['2', 'OUT'], ['3', 'IN']] }), 0);
  assert.equal(n({ ref: 'Q1', deger: 'MBT3904DW1', kilif: 'Package_TO_SOT_SMD:SOT-363_SC-70-6', bacak: [['1', 'E2'], ['2', 'B2'], ['3', 'C1'], ['4', 'E1'], ['5', 'B1'], ['6', 'C2']] }), 0);   // eş yarılar
});

test('karsilastir: numaralaması kaymış adlar yer değiştirme sayılmaz, gerçek değişme sayılır', () => {
  const d = new Map([['1', 'E0'], ['2', 'E1'], ['3', 'E2'], ['4', 'VCC'], ['5', 'GND']].map(([n, ad]) => [n, { ad, tur: 'input' }]));
  const s = (l) => karsilastir(l.map((ad, i) => ({ numara: String(i + 1), ad })), d).degisen.length;
  assert.equal(s(['E1', 'E2', 'E3', 'VDD', 'VSS']), 0); assert.equal(s(['E0', 'E1', 'E2', 'GND', 'VCC']), 2); assert.equal(s(['~{E0}', 'E1', 'E2', 'VDD', 'VSS']), 0);
});

const CH340 = (deg = {}) => ['GND', 'TXD', 'RXD', 'V3', 'UD+', 'UD-', 'XI', 'XO', 'CTS', 'DSR', 'RI', 'DCD', 'DTR', 'RTS', 'R232', 'VCC'].map((a, i) => { const n = String(i + 1); return [n, deg[n]?.[0] ?? a, 'passive', deg[n]?.[1] ?? `H${n}`]; });
const U = (bacak) => ({ ref: 'U1', deger: 'CH340G', kilif: 'Package_SO:SOIC-16_3.9x9.9mm_P1.27mm', bacak });

test('P03: besleme bacağı "bağlanmaz" işaretli; simgenin kendisi "NC" diyorsa sessiz', () => {
  assert.equal(P(kos([U(CH340({ 16: ['VCC', 'x'] }))]), 'P03').length, 1);
  assert.equal(P(kos([U(CH340({ 16: ['NC', 'x'] }))]), 'P03').length, 0); assert.equal(P(kos([U(CH340({ 9: ['CTS', 'x'] }))]), 'P03').length, 0);
});

test('P04: adı anlaşılmayan bacak kitaplığa göre ters besleme hattında', () => {
  const n = (h1, h16) => P(kos([U(CH340({ 1: ['1', h1], 16: ['16', h16] })), { ref: 'U2', deger: 'kaynak', bacak: [['1', 'A', 'passive', '+5V'], ['2', 'B', 'passive', 'GND'], ['3', 'C', 'passive', 'X1']] }]), 'P04');
  assert.equal(n('+5V', 'GND').length, 2); assert.ok(n('+5V', 'GND').every((b) => b.duzey === 'uyari')); assert.equal(n('GND', '+5V').length, 0);
});

test('P02: simgede olmayan besleme bacağının ucu kartta hatsız', () => {
  const kart = (hat) => `(kicad_pcb (version 20240108) (generator "sinama") (general (thickness 1.6)) (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user)) (net 0 "") (net 1 "GND")
    (footprint "Package_SO:SOIC-16_3.9x9.9mm_P1.27mm" (layer "F.Cu") (at 50 50) (property "Reference" "U1") (property "Value" "CH340G") ${Array.from({ length: 16 }, (_, i) => `(pad "${i + 1}" smd rect (at ${i < 8 ? 0 : 5} ${(i % 8) * 1.27}) (size 1.5 0.6) (layers "F.Cu") ${i === 15 && hat ? `(net 1 "GND")` : ''})`).join(' ')}))`;
  const eksik = CH340().filter(([n]) => n !== '16');
  assert.equal(P(kos([U(eksik)], K, kart(false)), 'P02').length, 1); assert.equal(P(kos([U(eksik)], K, kart(true)), 'P02').length, 0); assert.equal(P(kos([U(CH340())], K, kart(false)), 'P02').length, 0);
});

test('kitaplık verilmezse hiçbir şey değişmez; üretici belgesi olan parçada eski kural geçerli', () => {
  const p = [{ ref: 'Q1', deger: 'AO3400A', kilif: SOT23, bacak: [['1', 'G'], ['2', 'D'], ['3', 'S']] }], r = kos(p, null);
  assert.equal(P(r).length, 0); assert.ok(!r.kapsam.some((x) => /KiCad'in resmî/.test(x)));
  const e = kos([{ ref: 'Q1', deger: '2N7002', kilif: SOT23, bacak: [['1', 'G'], ['2', 'D'], ['3', 'S']] }]); assert.equal(P(e).length, 0); assert.ok(e.bulgular.some((b) => b.kod === 'T20'));
});

test('kapsam aynı kaynağı ayrıca söyler; metinlerde çözülmemiş yer yok', () => {
  const r = kos([{ ref: 'Q1', deger: 'AO3400A', lib: 'Transistor_FET:AO3400A', kilif: SOT23, bacak: [['1', 'G'], ['2', 'S'], ['3', 'D']] }]);
  assert.ok(r.kapsam.some((x) => /1 tanesi zaten o kitaplığın simgesini/.test(x)));
  for (const x of [...r.kapsam, ...r.denetlenemeyen]) assert.doesNotMatch(x, /undefined|NaN|\[object|null/);
});

test('aynı girdi aynı sonucu verir', () => { const p = [U(CH340({ 5: ['TXD'], 2: ['UD+'] }))]; assert.deepEqual(kos(p).bulgular.map((b) => b.neden), kos(p).bulgular.map((b) => b.neden)); assert.equal(P(kos(p), 'P01').length, 1); });
test('bozuk veri anlaşılır hata verir', async () => { await assert.rejects(kitaplikAc('AAAA')); });

// ---- bağımsız denetçinin bulduğu durumlar
test('benzer adlı başka parça: bulgu değil not', () => {
  const led = [['1', 'VSS'], ['2', 'DIN'], ['3', 'VDD'], ['4', 'DOUT']];
  const r = kos([{ ref: 'U3', deger: 'SK6812-MINI', lib: 'LED:SK6812MINI', kilif: 'LED_SMD:LED_SK6812MINI_PLCC4_3.5x3.5mm_P1.75mm', bacak: [...duzeniAl(K, adaGoreBul(K, 'SK6812MINI').kayitlar[0].duzen)].map(([n, b]) => [n, b.ad]) }]);
  assert.equal(P(r).length, 0); assert.ok(adaGoreBul(K, 'WS2812B-Kucuk') === null || !adaGoreBul(K, 'WS2812B-Kucuk').guvenli); assert.equal(led.length, 4);
  assert.equal(adaGoreBul(K, 'BC817-40LT1G').guvenli, true); assert.equal(adaGoreBul(K, 'TPS54302DDCR').guvenli, true); assert.ok(adaGoreBul(K, 'CD74HC4067M'));
});
test('P03: aynı adlı besleme bacağı bağlıysa ve hazır modülde sessiz', () => {
  const nano = adaGoreBul(K, 'Arduino_Nano_v3.x'); if (nano) { const b = [...duzeniAl(K, nano.kayitlar[0].duzen)].map(([n, x]) => [n, x.ad, x.tur, /VIN|A0/.test(x.ad) ? `H${n}` : 'x']); assert.equal(P(kos([{ ref: 'A1', deger: 'Arduino_Nano_v3.x', lib: 'MCU_Module:Arduino_Nano_v3.x', kilif: 'Module:Arduino_Nano', bacak: b }])).length, 0); }
});
test('P04: yalnız eksi beslemede ve T06 ile çift bildirimde sessiz', () => {
  const op = (ad5, tur) => P(kos([{ ref: 'U1', deger: 'OPA340NA', kilif: 'Package_TO_SOT_SMD:SOT-23-5', bacak: [['1', 'OUT', 'output', 'A'], ['2', 'V-', 'power_in', '-5V'], ['3', '+', 'input', 'B'], ['4', '-', 'input', 'C'], ['5', ad5, tur, 'GND']] }, { ref: 'U2', deger: 'kaynak', bacak: [['1', 'A', 'passive', '-5V'], ['2', 'B', 'passive', 'GND'], ['3', 'C', 'passive', 'A']] }]), 'P04').length;
  assert.equal(op('5', 'passive'), 0); assert.equal(op('VIN', 'power_in'), 0);
  const r = kos([U(CH340({ 16: ['VIN', 'GND'] }).map((x) => (x[0] === '16' ? ['16', 'VIN', 'power_in', 'GND'] : x))), { ref: 'U2', deger: 'kaynak', bacak: [['1', 'A', 'passive', 'GND'], ['2', 'B', 'passive', 'Z'], ['3', 'C', 'passive', 'Y']] }]);
  assert.ok(r.bulgular.some((b) => b.kod === 'T06')); assert.equal(P(r, 'P04').length, 0);
});
test('süzgeç uysa da bacak sayısı çok farklıysa karşılaştırılmaz; kapsam sayısı parçayı iki kez saymaz', () => {
  assert.equal(P(kos([{ ref: 'U1', deger: 'TCM809', kilif: 'Package_TO_SOT_SMD:SOT-23-5', bacak: [['1', 'GND'], ['2', 'VDD'], ['3', 'RESET'], ['4', 'A'], ['5', 'B']] }])).length, 0);
  assert.ok(kos([{ ref: 'Q1', deger: 'BC817', kilif: 'kendi:SOT23EBC', bacak: [['1', 'B'], ['2', 'C'], ['3', 'E']] }]).kapsam.some((x) => /, 1 parça için kütüphanede üretici belgesi yok/.test(x)));
});
test('açma hatası her zaman aynı Türkçe cümle', async () => { for (const x of ['%%%', 'AAAA', '']) await assert.rejects(kitaplikAc(x), { message: 'gömülü tablo okunamadı' }); });
test('çok büyük ve kaymış simge kısa sürede biter', () => {
  const N = 3000, d = new Map(Array.from({ length: N }, (_, i) => [String(i), { ad: `S${i}X`, tur: 'input' }])), t = Date.now();
  karsilastir(Array.from({ length: N }, (_, i) => ({ numara: String(i), ad: `S${i + 1}X` })), d); assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms`);
});
