// KiCad'in resmî simge kitaplığından çıkarılmış bacak bilgisi: verinin açılması, parçanın kitaplıkta bulunması
// ve simgedeki bacakların kitaplıktakiyle karşılaştırılması. Veri CC BY-SA 4.0 lisanslıdır; kaynağı kendi başlığında yazar.
// Kitaplığı topluluk derler: üretici belgesinin yerini tutmaz. Bu yüzden buradan çıkan hiçbir sonuç "kesin" sayılmaz.

const TURLER = { b: 'bidirectional', g: 'power_in', e: 'passive', i: 'input', o: 'output', n: 'no_connect', k: 'power_out', c: 'open_collector', t: 'tri_state', a: 'open_emitter', f: 'free', u: 'unspecified' };
const ON_EK_BOYU = 3;            // parça adları ilk üç harfine göre dizinlenir
const EN_KISA_AD = 4;            // bundan kısa değer parça adı sayılmaz
const EN_KISA_YARIM_AD = 6;      // değerin kitaplıktaki addan kısa olabilmesi için gereken en az uzunluk

/**
 * @typedef {{kit:string, ad:string, taban:string, desen:RegExp|null, duzen:number, kilif:string, suzgec:string}} Kayit
 * @typedef {{ad:string, tur:string}} KitBacak
 */

/** Sıkıştırılmış veriyi açar. Açılamazsa hata fırlatır; çağıran, denetimi kitaplıksız sürdürür. */
async function kitaplikAc(b64) {
  try { return await ac(b64); } catch (e) { throw new Error('gömülü tablo okunamadı', { cause: e }); }
}
async function ac(b64) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Bu tarayıcı sıkıştırılmış veriyi açamıyor.');
  const ham = atob(b64.trim()), bayt = new Uint8Array(ham.length);
  for (let i = 0; i < ham.length; i++) bayt[i] = ham.charCodeAt(i);
  const akis = new Blob([bayt]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return kitaplikKur(await new Response(akis).text());
}

/** Kitaplıktaki ad sonuna eklenmiş kılıf adı ("L78L05_TO92") parça adından ayrılır. */
const KILIF_EKI = /_(SOT|SOIC|SO|TO|SC|DIP|TSSOP|SSOP|MSOP|QFN|DFN|WSON|SON|LQFP|TQFP|PLCC|HTSSOP|VSSOP|HVSSOP|TSOT|BGA|SIP|SIL|USOP|MLP|LFCSP|UDFN|WLCSP|VQFN|HSOP|HSOIC|CERDIP|PDIP|DPAK|D2PAK|Micro)[-\w]*$/i;
const sadelestir = (s) => String(s ?? '').replace(/[\s/_]/g, '').replace(/®|™/g, '');

/** 74 ve 4000 serisi mantık parçalarında üretici ön eki parçayı değiştirmez (SN74…, CD74…). */
const onEksiz = (t) => t.replace(/^(SN|MM|MC|CD|HEF|TC)(?=74)/i, '');

function kitaplikKur(metin) {
  const [bas, kilifar, suzgecler, duzenler, parcalar] = metin.split('\x1e');
  const baslik = JSON.parse(bas);
  if (baslik.bicim !== 1) throw new Error('Parça kitaplığının biçimi tanınmıyor.');
  const kl = kilifar.split('\n'), sl = suzgecler.split('\n'), dizin = new Map();
  let kit = '';
  for (const satir of parcalar.split('\n')) {
    if (satir[0] === '>') { kit = satir.slice(1); continue; }
    const [ad, d, k, s] = satir.split('\t');
    const taban = onEksiz(sadelestir(ad.replace(KILIF_EKI, '')));
    const kayit = { kit, ad, taban, desen: null, duzen: parseInt(d, 36), kilif: kl[parseInt(k, 36)], suzgec: sl[parseInt(s, 36)] };
    const a = taban.slice(0, ON_EK_BOYU).toUpperCase(), l = dizin.get(a);
    if (l) l.push(kayit); else dizin.set(a, [kayit]);
  }
  return { baslik, dizin, duzenMetni: duzenler.split('\n'), duzenler: new Map(), sonuclar: new Map() };
}

/** Bacak düzeni, ilk gerektiğinde çözülür. @returns {Map<string, KitBacak>} */
function duzeniAl(kitaplik, no) {
  let d = kitaplik.duzenler.get(no);
  if (!d) {
    const [numaralar, turler, ...adlar] = kitaplik.duzenMetni[no].split('\t');
    const n = numaralar ? numaralar.split(' ') : null;
    d = new Map(adlar.map((ad, i) => [n ? n[i] : String(i + 1), { ad, tur: TURLER[turler[i]] }]));
    kitaplik.duzenler.set(no, d);
  }
  return d;
}

// ---------------------------------------------------------------- parça adı
/** Kitaplık adındaki küçük x "herhangi bir harf ya da rakam" demektir (STM32F103C8Tx, MCP1700x-330xxTT). */
function deseni(kayit) {
  if (!kayit.desen) {
    const jokerli = /x/.test(kayit.taban) && /[A-Z]/.test(kayit.taban);
    const g = [...kayit.taban].map((c) => (jokerli && c === 'x' ? '[A-Z0-9]' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
    kayit.desen = new RegExp(`^${g}`, 'i');
  }
  return kayit.desen;
}

/** Sipariş kodu eki: kısa, harfle ya da tireyle başlar. Rakamla başlayan ek başka bir parçayı gösterir. */
const SIPARIS_EKI = /^(?:[A-Z][A-Z0-9]{0,7}|-[A-Z][A-Z0-9]{0,5}|[-.,+#](?:[A-Z0-9]{0,8}))(?:[-+.#,][A-Z0-9]{0,6})?$/i;
/**
 * Bacak sırasını değiştirmediği bilinen ekler: makara ve kurşunsuz işaretleri, Texas kılıf kodları, onsemi ve Diodes sipariş ekleri,
 * transistör kazanç öbeği. Bunun dışındaki ek (MCP1416R'nin R'si, WS2812B-2020'nin 2020'si) başka bir sırayı gösterebilir.
 */
const ZARARSIZ_EK = /^(?:-?TR|-?TRPBF|-?PBF|#PBF|#TRPBF|,\d{3}|-7(?:-F)?|-13(?:-F)?|-TP|[ABC]?LT[13]G|T[13]G|[ABC]?-?(?:16|25|40)(?:LT[13]G|,\d{3})?|(?:DBV|DCK|DDC|DGK|DGS|DRL|DSG|DRV|PW|DW|DDA|RGT|RTE|RSE)[RT](?:G4|Q1)?)$/i;

/**
 * Metindeki parça adına uyan kitaplık kayıtları. En güvenilir eşleşme biçimi seçilir; birden çok kayıt dönebilir.
 * @returns {{bicim:'tam'|'ek'|'kisa', guvenli:boolean, kayitlar:Kayit[], uzunlar:Kayit[]} | null} guvenli: eşleşme bulgu yazacak kadar sağlam
 */
function adaGoreBul(kitaplik, metin) {
  const t = onEksiz(sadelestir(String(metin ?? '').replace(/\(.*?\)|#.*$/g, '')));
  if (t.length < EN_KISA_AD || t.length > 40 || !/\d/.test(t) || !/[A-Z]/i.test(t)) return null;
  const anahtar = t.toUpperCase();
  if (kitaplik.sonuclar.has(anahtar)) return kitaplik.sonuclar.get(anahtar);
  const tam = [], kisa = [], tiresiz = anahtar.replace(/-/g, ''); let ek = [], ekBoyu = 0, guvenli = false;
  for (const k of kitaplik.dizin.get(anahtar.slice(0, ON_EK_BOYU)) ?? []) {
    const m = deseni(k).exec(t);
    if (k.taban.replace(/-/g, '').toUpperCase() === tiresiz) tam.push(k);   // SK6812-MINI ile SK6812MINI aynı addır
    else if (m) {
      const kalan = t.slice(m[0].length);
      if (!kalan) tam.push(k);
      else if (SIPARIS_EKI.test(kalan)) { if (m[0].length > ekBoyu) { ek = [k]; ekBoyu = m[0].length; guvenli = ZARARSIZ_EK.test(kalan); } else if (m[0].length === ekBoyu) ek.push(k); }
    } else if (t.length >= EN_KISA_YARIM_AD && k.taban.length > t.length && k.taban.slice(0, t.length).toUpperCase() === anahtar && !(/\d$/.test(t) && /\d/.test(k.taban[t.length]))) kisa.push(k);
  }
  // Tam ad başka kılıfların uzun adlarının da başı olabilir (TPS7A20 → TPS7A20xxxDBV …): kılıfa göre ayıklama için hepsi döner.
  const r = tam.length ? { bicim: 'tam', guvenli: true, kayitlar: tam, uzunlar: kisa } : ek.length ? { bicim: 'ek', guvenli, kayitlar: ek, uzunlar: [] } : kisa.length ? { bicim: 'kisa', guvenli: false, kayitlar: kisa, uzunlar: [] } : null;
  kitaplik.sonuclar.set(anahtar, r);
  return r;
}

// ---------------------------------------------------------------- kılıf ailesi
const CIFT_SIRA = 'DIP|PDIP|CERDIP|CDIP|SOIC|SOP|SO|SOJ|TSSOP|HTSSOP|SSOP|QSOP|MSOP|VSSOP|HVSSOP|USOP|HSOP|HSOIC|TSOP|PowerPAK_SO|Micro|UMAX|TVSOP';
const INCE_SIRA = /[TSMVU]SOP|TVSOP|UMAX|Micro/i;   // ince gövdede sıra, geniş gövdedekinden farklı olabilir
const TABANLI = 'QFN|DFN|SON|MLF|MLP|LGA|LFCSP|LCC|DHVQFN';
/** [desen, aile, sabit bacak sayısı]; sıra önemlidir: dar desenler önce. */
const KILIFLAR = [
  [/SOT-?223-?5/i, 'SOT-223', 5], [/SOT-?223-?6/i, 'SOT-223', 6], [/SOT-?223-?8/i, 'SOT-223', 8], [/SOT-?223|SOT230P/i, 'SOT-223', 3], [/SOT-?89-?5/i, 'SOT-89', 5], [/SOT-?89|SOT150P/i, 'SOT-89', 3],
  [/SOT-?23-?8/i, 'SOT-23', 8], [/T?SOT-?23-?6|SOT-?26(?!\d)|SOT-?457|SC-?74(?!A)|TSOP-?6|SOT95P\d+X\d+-6/i, 'SOT-23', 6], [/T?SOT-?23-?5|SOT-?25(?!\d)|SOT-?753|SC-?74A|TSOP-?5|SOT95P\d+X\d+-5/i, 'SOT-23', 5],
  [/SOT-?23(?!-?\d)|SOT-?23-?3|TO-?236|SOT-?346|SC-?59|SOT95P\d+X\d+-3/i, 'SOT-23', 3],
  [/SOT-?353|SC-?70-?5|SC-?88A|SOT65P\d+X\d+-5/i, 'SC-70', 5], [/SOT-?363|SC-?70-?6|SC-?88(?!A)|SOT65P\d+X\d+-6/i, 'SC-70', 6], [/SOT-?323|SC-?70|SOT65P\d+X\d+-3/i, 'SC-70', 3],
  [/SOT-?(416|523)|SC-?(75|89)/i, 'SC-75', 3], [/SOT-?56[36]|SOT-?666/i, 'SOT-563', 6], [/SOT-?553|SOT-?665/i, 'SOT-553', 5], [/SOT-?143/i, 'SOT-143', 4], [/SOT-?723/i, 'SOT-723', 3],
  [/TO-?92/i, 'TO-92'], [/TO-?126|TO-?225|SOT-?32(?!\d)/i, 'TO-126'], [/TO-?220/i, 'TO-220'], [/TO-?247|TO-?3PN?(?![A-Z0-9])/i, 'TO-247'],
  [/TO-?252|(^|[^A-Z0-9])DPAK/i, 'TO-252'], [/TO-?263|D2PAK|DDPAK/i, 'TO-263'], [/TO-?(3|5|18|39|46|72|99|100)(?!\d)/i, 'metal kutu'],
];
/** Kılıf adından aile ve (yazıyorsa) bacak sayısı. Tanınmazsa null. */
function kilifAilesi(ad) {
  const s = String(ad ?? '').split(':').pop();
  if (!s) return null;
  for (const [re, aile, n] of KILIFLAR) if (re.test(s)) return { aile, n: n ?? Number(/TO-?\d+-(\d+)/i.exec(s)?.[1] ?? 0) };
  // Üreticiden bağımsız ad düzeni (SOIC127P600X175-8N): sondaki sayı bacak sayısıdır, soğutma tabanı da sayılmış olabilir.
  let m = /^(SOIC|SOP|QFN|SON|DFN|QFP|BGA|SOJ)\d+[PC]\d+.*?-(\d+)[NML]?(?![\dX])/i.exec(s);
  if (m) return { aile: /^(SOIC|SOP|SOJ)$/i.test(m[1]) ? 'çift sıra' : /QFP/i.test(m[1]) ? 'dört yan' : /BGA/i.test(m[1]) ? 'bilyeli' : 'tabanlı', n: Number(m[2]), tabanSayilmis: true };
  m = new RegExp(`(?:^|[^A-Z])(?:[A-Z]{0,2})(?:${CIFT_SIRA})[-_]?(\\d+)(?!\\d)`, 'i').exec(s);
  if (m) return { aile: 'çift sıra', n: Number(m[1]), ince: INCE_SIRA.test(m[0]) };
  m = new RegExp(`(?:${TABANLI})[-_]?(\\d+)(?!\\d*P)`, 'i').exec(s);
  if (m) return { aile: 'tabanlı', n: Number(m[1]) };
  m = /QFP[-_]?(\d+)(?!\d*P)/i.exec(s);
  if (m) return { aile: 'dört yan', n: Number(m[1]) };
  m = /(?:BGA|CSP)[-_]?(\d+)/i.exec(s);
  return m ? { aile: 'bilyeli', n: Number(m[1]) } : null;
}

const KILIF_SUZGECI = new Map();
/** Kitaplığın kılıf süzgeci (KiCad'in kendi yazımı: * ve ? jokerdir) bu kılıf adına uyuyor mu? */
function suzgecUyar(suzgec, ad) {
  let l = KILIF_SUZGECI.get(suzgec);
  if (!l) { l = suzgec.split(/\s+/).filter(Boolean).map((s) => new RegExp(`^${s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i')); KILIF_SUZGECI.set(suzgec, l); }
  return l.some((re) => re.test(ad));
}

/** @returns {'ayni'|'farkli'|'bilinmiyor'} kitaplıktaki parça ile şemadaki kılıfın ilişkisi */
function kilifUyumu(kayit, kilifAdi, bacakSayisi = 0) {
  const ad = String(kilifAdi ?? '').split(':').pop();
  if (!ad) return 'bilinmiyor';
  if (kayit.kilif && kayit.kilif === ad) return 'ayni';
  const b = kilifAilesi(ad);
  // Süzgeç geniş yazılmış olabilir (SOT?23* beş bacaklı gövdeye de uyar): bacak sayısı ayrıca tutmalıdır; bir fark soğutma ucudur.
  if (kayit.suzgec && suzgecUyar(kayit.suzgec, ad)) return b?.n && bacakSayisi && Math.abs(b.n - bacakSayisi) > 1 ? 'farkli' : 'ayni';
  if (!b) return 'bilinmiyor';
  const a = kilifAilesi(kayit.kilif) ?? kilifAilesi(KILIF_EKI.exec(kayit.ad)?.[0]);
  if (!a) return 'bilinmiyor';
  return a.aile === b.aile && (a.ince ?? b.ince) === (b.ince ?? a.ince) && (!a.n || !b.n || a.n === b.n || (b.tabanSayilmis && b.n === a.n + 1)) ? 'ayni' : 'farkli';
}

/** Şemadaki kılıf KiCad'in kendi kılıf kitaplığından mı? Uç numaraları ancak o zaman kitaplıktaki simgeyle aynı düzende sayılır. */
const RESMI_KILIF = /^(Package_\w+|LED_SMD|LED_THT|RF_\w+|Module|Sensor\w*|Diode_SMD|Diode_THT|Display\w*|OptoDevice|Converter_\w+|Oscillator|TO_SOT_Packages_\w+|Housings_\w+):/;
const resmiKilifMi = (kilif) => RESMI_KILIF.test(String(kilif ?? ''));

/** "2026-12-06" → "06.12.2026" */
const tarihYaz = (t) => t.split('-').reverse().join('.');

export { tarihYaz, resmiKilifMi, kitaplikAc, kitaplikKur, duzeniAl, adaGoreBul, kilifAilesi, kilifUyumu, sadelestir };
