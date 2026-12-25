// Şemadaki parçayı KiCad kitaplığındaki kayıtla eşleştirir ve bacaklarını karşılaştırır.
// Yanlış alarm vermemek için ölçüt dardır: sıra farkı ancak aynı bacak adları karşılıklı yer değiştirmişse sayılır.
import { duzeniAl, adaGoreBul, kilifAilesi, kilifUyumu, sadelestir } from "./kitaplik.mjs";

// ---------------------------------------------------------------- bacak adları
const cip = (ad) => String(ad ?? '').replace(/~\{([^}]*)\}/g, '$1').replace(/[_^]\{([^}]*)\}/g, '$1').replace(/~/g, '').replace(/[−–]/g, '-').replace(/\s+/g, '').toUpperCase();
/** Adın kendisi ve eğik çizgi, ayraç ya da virgülle ayrılmış görevleri: "RXD0/IO3" → {RXD0/IO3, RXD0, IO3} */
function adParcalari(ad) {
  const t = cip(ad).replace(/_/g, '');
  const l = t.split(/[/,()|]+/).filter((x) => x && x !== 'N');
  return new Set([t, ...l].filter(Boolean));
}
/** Aynı görevin yaygın yazılışları; ilk uyan grup alınır. */
const ESANLAM = [
  ['toprak', /^([ADPS]?GND[A-Z]?\d*|VSS[A-Z]?\d*|GROUND|COM|EP|EPAD|PAD|EXP|THERMALPAD|TAB|0V|GNDPAD|PWRPAD|POWERPAD|VEE|V-|VS-|-VS|VCC-|-V|-VCC|VN)$/],
  ['besleme', /^(VCC\d*|VDD\d*|V\+|VS\+?|\+VS|VCC\+|\+V|\+VCC|[AD]VDD|[AD]VCC|VDDA|VDDD|VP|3V3|\+?5V|\+?3\.3V)$/],
  ['giriş', /^(VI|VIN\d?|IN|INPUT|PVIN)$/], ['çıkış', /^(VO|VOUT|OUT|OUTPUT|O|Q)$/],
  ['etkin', /^(EN|ENABLE|CE|ON|OFF|SHDN|SD|SHUTDOWN|STBY|EN[A-Z]?)$/], ['geri besleme', /^(FB|FEEDBACK|VFB|ADJ|ADJUST|SENSE|VSENSE|SET)$/],
  ['anahtarlama', /^(SW|LX|PH|PHASE|SWITCH)$/], ['önyükleme', /^(BST|BOOT|BOOST|CB|VBST|CBOOT|BS)$/], ['sıfırlama', /^(N?RST|N?RESET|MR|MCLR|RSTB|RST[NB]|RESETN)$/],
  ['kapı', /^(G|GATE)\d?$/], ['akaç', /^(D|DRAIN)$/], ['kaynak', /^(S|SOURCE)$/], ['baz', /^(B|BASE)$/], ['kollektör', /^(C|COLLECTOR)$/], ['emiter', /^(E|EMITTER|EMITER)$/],
  ['anot', /^(A|ANODE)$/], ['katot', /^(K|CATHODE|KATHODE)$/], ['artı giriş', /^(\+|\+IN|IN\+|INP|VIN\+|\+INPUT|NONINV)$/], ['eksi giriş', /^(-|-IN|IN-|INN|VIN-|-INPUT|INV)$/],
  ['veri', /^(SDA|SDAIO|SDI|SDIO)$/], ['saat', /^(SCL|SCK|SCLK|SCLOCK|CLK)$/],
];
const gorev = (parca) => ESANLAM.find(([, re]) => re.test(parca))?.[0] ?? null;
const BOS_AD = /^(|NC\d*|N\.?C\.?|DNC|DNU|RSVD\d*|RESERVED|RFU|N\/C|NOCONNECT|\d+|P\d+|PIN\d+|PAD\d+)$/;

/** Sıra numarası çıkarılmış ad: D1 ile D2, PA3 ile PA4 aynı köktendir. */
const kok = (ad) => cip(ad).replace(/\d+[BN]?/g, '#');

const sayisi = (ad) => /\d+/.exec(cip(ad))?.[0] ?? null;
/** Simgedeki bütün sıra numaraları tek bir değiştirmeyle (1 ↔ 2) kitaplıktakine dönüyor mu? */
function esYarilar(bacaklar, duzen) {
  const git = new Map(), don = new Map();
  for (const b of bacaklar) {
    const k = duzen.get(b.numara), x = sayisi(b.ad), y = k && sayisi(k.ad);
    if (!k || x === null) continue;
    if (kok(b.ad) !== kok(k.ad) || (git.has(x) && git.get(x) !== y) || (don.has(y) && don.get(y) !== x)) return false;
    git.set(x, y); don.set(y, x);
  }
  return true;
}

const kesisir = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };

/**
 * Simge bacaklarını kitaplıktaki düzenle karşılaştırır.
 * @param {{numara:string, ad:string}[]} bacaklar
 * @param {Map<string, {ad:string, tur:string}>} duzen
 */
function karsilastir(bacaklar, duzen) {
  const kitAd = new Map(), kitGorev = new Map(), butunAd = new Set();
  for (const [n, k] of duzen) {
    const p = BOS_AD.test(cip(k.ad)) ? new Set() : adParcalari(k.ad);
    kitAd.set(n, p); kitGorev.set(n, new Set([...p].map(gorev).filter(Boolean)));
    for (const x of p) butunAd.add(x);
  }
  const r = { uyan: 0, taninmayan: 0, numarasiz: 0, bilgisiz: 0, celisen: [] };
  for (const b of bacaklar) {
    const s = cip(b.ad);
    if (!duzen.has(b.numara)) { r.numarasiz++; continue; }
    if (BOS_AD.test(s) || s === b.numara) { r.bilgisiz++; continue; }
    const p = adParcalari(b.ad), birebir = kesisir(p, butunAd), g = new Set([...p].map(gorev).filter(Boolean));
    if (kesisir(p, kitAd.get(b.numara)) || kesisir(g, kitGorev.get(b.numara))) { r.uyan++; continue; }
    // Bu ad (ya da eşanlamlısı) kitaplıkta başka numaradaysa çelişkidir; kitaplıkta hiç yoksa yalnızca tanınmıyordur.
    const yeri = [...duzen.keys()].filter((n) => n !== b.numara && (birebir ? kesisir(p, kitAd.get(n)) : kesisir(g, kitGorev.get(n))));
    if (yeri.length && kitAd.get(b.numara).size) r.celisen.push({ b, yeri, kitAdi: duzen.get(b.numara).ad }); else r.taninmayan++;
  }
  // Yer değiştirme kapalı bir öbektir: öbekteki her bacağın adı kitaplıkta, kitaplıktaki adı da simgede, öbeğin başka bir
  // numarasında bulunur. Yalnız adlandırması farklı simgeler (E1–E3 yerine E0–E2 gibi) böylece elenir.
  let obek = r.celisen;
  for (let boy = -1; boy !== obek.length;) {
    boy = obek.length;
    const no = new Set(obek.map((c) => c.b.numara)), aranan = new Set(obek.flatMap((c) => c.yeri));
    obek = obek.filter((c) => c.yeri.some((n) => no.has(n)) && aranan.has(c.b.numara));
  }
  r.degisen = obek;
  r.benzer = obek.every((c) => kok(c.b.ad) === kok(c.kitAdi));
  // Eş iki yarının (1. ve 2. transistör gibi) yalnız sırası değişikse devre aynıdır: sayılmaz.
  if (obek.length && r.benzer && esYarilar(bacaklar, duzen)) r.degisen = [];
  return r;
}

// ---------------------------------------------------------------- parça eşleme
/** Üretici parça numarasının yazıldığı alanlar. */
const PARCA_NO_ALANI = /^(mpn|mfr[ ._-]?part.*|manufacturer[ ._-]?part.*|manufacturer[ ._-]?pn|part[ ._-]?(number|no\.?|name)|partnumber|mfg?[ ._-]?(part|pn).*|üretici.*(kod|no).*|parça.*(kod|no).*)$/i;

/** Parçanın adının geçtiği yerler, güven sırasıyla: değer, üretici parça numarası, simge adı. */
function adaylar(so) {
  const l = [['değer', so.deger]];
  for (const [ad, o] of so.sembol.ozellikler ?? []) if (PARCA_NO_ALANI.test(ad.trim()) && o?.deger) l.push(['parça numarası', o.deger]);
  l.push(['simge adı', (so.sembol.libId || '').split(':').pop()]);
  return l;
}

/**
 * @returns {null | {nereden:string, metin:string, guvenli:boolean, kayitlar:Kayit[], kilif:'ayni'|'bilinmiyor'} | {farkli:true, kayitlar:Kayit[]}}
 */
function parcayiBul(kitaplik, so, bacakSayisi) {
  let farkli = null;
  for (const [nereden, metin] of adaylar(so)) {
    const r = adaGoreBul(kitaplik, metin);
    if (!r) continue;
    // TO-92 transistörlerde sondaki tek harf bacak sırasını değiştirebilir (BC212 ile BC212L): yalnız tam ad karşılaştırılır.
    if (r.bicim !== 'tam' && dikeyUcBacakli(so.kilif)) continue;
    // Değer başka bir parçayı söylüyor olabilir (AZ1117CH ile AZ1117CH2 gibi): simge adına ancak ikisi örtüşüyorsa bakılır.
    if (nereden === 'simge adı' && !ortusur(so.deger, metin)) continue;
    for (const liste of [r.kayitlar, r.uzunlar]) {
      const l = liste.map((k) => ({ k, u: kilifUyumu(k, so.kilif, duzeniAl(kitaplik, k.duzen).size) }));
      const ayni = l.filter((x) => x.u === 'ayni').map((x) => x.k);
      if (ayni.length) return { nereden, metin, guvenli: r.guvenli, kayitlar: ayni, kilif: 'ayni' };
      const belirsiz = l.filter((x) => x.u === 'bilinmiyor' && sayiYakin(duzeniAl(kitaplik, x.k.duzen).size, bacakSayisi)).map((x) => x.k);
      if (belirsiz.length) return { nereden, metin, guvenli: r.guvenli, kayitlar: belirsiz, kilif: 'bilinmiyor' };
      if (l.length) farkli ??= { farkli: true, kayitlar: liste };
    }
    if (nereden === 'değer') break;
  }
  return farkli;
}
const sayiYakin = (a, b) => Math.abs(a - b) <= 1;
/** Değer boş ya da genelse, ya da iki addan biri öbürünün başıysa. */
const ortusur = (deger, ad) => { const x = sadelestir(deger).toUpperCase(), y = sadelestir(ad).toUpperCase(); return !/\d/.test(x) || x.startsWith(y) || (x.length >= 5 && y.startsWith(x)); };

const dikeyUcBacakli = (kilif) => kilifAilesi(kilif)?.aile === 'TO-92';

export { dikeyUcBacakli, parcayiBul, karsilastir, adParcalari, gorev, cip };
