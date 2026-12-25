// KiCad'in resmî simge kitaplığıyla karşılaştırma kuralları (P01 – P04).
// Kitaplık bir üretici belgesi değildir: bulgular en çok "Muhtemel" sayılır ve kullanıcı üretici belgesine yönlendirilir.
import { DUZEY, GUVEN, sayfaAdi, bacakAdi, hatGorunenAd, bulgu } from "./bulgu.mjs";
import { duzeniAl, resmiKilifMi, tarihYaz } from "./kitaplik.mjs";
import { parcayiBul, karsilastir, adParcalari, gorev, cip, dikeyUcBacakli } from "./kitaplik_esle.mjs";
import { bacakNumaralariniAc } from "./sema_oku.mjs";

const EN_AZ_UYUM = 0.5;        // bacaklarının yarısı bile uymayan büyük parça, başka bir kılıf ya da başka bir parça sayılır
const KUCUK_PARCA = 8;         // bu kadar bacağa kadar sıranın tümüyle değişmiş olması da hatadır (transistör, regülatör)
const EN_AZ_ORTAK_AD = 3;      // eksik bacak ve ters besleme kuralları için uyması gereken en az bacak adı

const MODUL_KIT = /Module/;
const BAGLANMAZ_ADI = /^(N\.?C\.?\d*|N\/C|DNC|DNU|RSVD\d*|RESERVED|RFU|NOCONNECT)$/;

/** Simgenin bütün birimlerindeki bacaklar (şemaya konmamış birimler dahil). */
function simgeBacaklari(so) {
  const m = new Map();
  for (const p of so.lib.parcalar) for (const b of p.bacaklar) for (const n of bacakNumaralariniAc(b.numara)) if (n && !m.has(n)) m.set(n, { numara: n, ad: b.ad === '~' ? '' : b.ad, tur: b.tur });
  return [...m.values()];
}

const kaynakYaz = (kitaplik, k) => `KiCad resmî simge kitaplığı (${tarihYaz(kitaplik.baslik.tarih)} tarihli), "${k.kit}:${k.ad}". Kitaplığı gönüllüler hazırlar; üretici belgesinin yerini tutmaz.`;

/**
 * Parçaları kitaplıkla eşleştirir, sıra farkı (P01), bağlanmaz işaretli besleme (P03) ve ters besleme (P04) bulgularını yazar.
 * @param {object} c kural bağlamı: { b, ekle, gerilim, tumBacaklar, konumu, sembolKonumu, vY }
 * @param {object[]} parcalar üretici belgesiyle karşılaştırılamamış parçalar
 * @returns {{karsilastirilan:number, ayniKaynak:number, kalan:object[], notlar:string[], eslesen:Map<object,object>}}
 */
function kitaplikKurallari(c, kitaplik, parcalar) {
  const r = { karsilastirilan: 0, ayniKaynak: 0, kalan: [], notlar: [], eslesen: new Map() };
  const siraFarki = new Map();   // aynı simge ve aynı kayıt için tek bulgu
  for (const so of parcalar) {
    const bacaklar = simgeBacaklari(so), bulunan = parcayiBul(kitaplik, so, bacaklar.length);
    if (!bulunan) { r.kalan.push(so); continue; }
    if (bulunan.farkli) { r.notlar.push(`${so.ref} (${so.deger}): KiCad kitaplığında bu ad var ama kılıfı ya da bacak sayısı farklı ("${bulunan.kayitlar[0].ad}"); bacak sırası karşılaştırılmadı.`); continue; }
    const sonuclar = bulunan.kayitlar.map((k) => ({ k, duzen: duzeniAl(kitaplik, k.duzen) })).map((x) => ({ ...x, ...karsilastir(bacaklar, x.duzen) }));
    // Birden çok kayıt uyuyorsa simgeye en yakın olanı esas alınır: birine uyması yeterlidir.
    sonuclar.sort((x, y) => x.degisen.length - y.degisen.length || x.celisen.length - y.celisen.length || y.uyan - x.uyan);
    const s = sonuclar[0], ad = `${s.k.kit}:${s.k.ad}`;
    if (!s.uyan && !s.degisen.length) { r.notlar.push(`${so.ref} (${so.deger}): KiCad kitaplığında var ("${ad}"); ancak simgedeki bacak adları ya da numaraları ondakilerle eşleştirilemedi.`); }
    const bilinen = s.uyan + s.celisen.length;
    if (s.degisen.length) {
      if (!bulunan.guvenli) { r.notlar.push(`${so.ref} (${so.deger}): KiCad kitaplığında yalnızca benzer adlı bir parça var ("${ad}") ve bacak sırası simgenizden farklı. Aynı parça olup olmadığı addan anlaşılmadığı için hata sayılmadı; üretici belgesinden denetleyin.`); continue; }
      if (bacaklar.length > KUCUK_PARCA && s.uyan < bilinen * EN_AZ_UYUM) { r.notlar.push(`${so.ref} (${so.deger}): simgedeki bacak sırası KiCad kitaplığındaki "${ad}" ile çoğunlukla uymuyor; başka bir kılıfın sırası olabilir. Üretici belgesinden denetleyin.`); continue; }
      if (dikeyUcBacakli(so.kilif) && tersSira(bacaklar, s.duzen)) { r.notlar.push(`${so.ref} (${so.deger}): simgedeki bacak numaraları KiCad kitaplığındakinin tam tersi yönde. Bu gövdede üreticiler iki yönden de numaralar; parçayı takmadan önce belgesindeki çizime bakın.`); continue; }
      if (bacaklar.length <= 3 && so.kilif && !resmiKilifMi(so.kilif)) { r.notlar.push(`${so.ref} (${so.deger}): simgedeki bacak sırası KiCad kitaplığındaki "${ad}" ile farklı; ancak kılıf ("${so.kilif}") da özel çizilmiş ve kendi numaralamasını kullanıyor olabilir. Simge, kılıf ve üretici belgesini birlikte karşılaştırın.`); continue; }
      const anahtar = `${so.sembol.libId}\u0000${so.deger}\u0000${so.kilif}\u0000${ad}`, e = siraFarki.get(anahtar);
      r.karsilastirilan++;
      if (e) e.parcalar.push(so); else siraFarki.set(anahtar, { s, bulunan, parcalar: [so], ad });
      continue;
    }
    if (!s.uyan) continue;
    r.karsilastirilan++;
    if (so.sembol.libId === ad) r.ayniKaynak++;
    // Buradan sonrası yalnız sırası güvenle eşleşmiş parçalar için; hazır modüllerde boş besleme bacağı olağandır.
    if (!bulunan.guvenli || MODUL_KIT.test(s.k.kit) || s.celisen.length || bulunan.kilif !== 'ayni' || (s.uyan < EN_AZ_ORTAK_AD && s.uyan + s.bilgisiz < bacaklar.length)) continue;
    r.eslesen.set(so, { s, ad, bacaklar });
    besleme(c, kitaplik, so, s, ad);
  }
  for (const { s, bulunan, parcalar: l, ad } of siraFarki.values()) siraFarkiYaz(c, kitaplik, s, bulunan, l, ad);
  return r;
}

/** Üç bacaklı ince gövdede (TO-92) baştan sona ters numaralama. */
function tersSira(bacaklar, duzen) {
  if (bacaklar.length !== 3 || duzen.size !== 3) return false;
  const ters = new Map([...duzen].map(([n, k]) => [String(4 - Number(n)), k]));
  return karsilastir(bacaklar, ters).uyan === 3;
}

function siraFarkiYaz(c, kitaplik, s, bulunan, l, ad) {
  l.sort((x, y) => x.ref.localeCompare(y.ref, 'en', { numeric: true }));
  const so = l[0], fark = s.degisen.slice().sort((x, y) => x.b.numara.localeCompare(y.b.numara, 'en', { numeric: true }));
  const liste = fark.slice(0, 8).map((f) => `${f.b.numara}. bacak simgede "${hatGorunenAd(f.b.ad)}", kitaplıkta "${hatGorunenAd(f.kitAdi)}"`).join('; ');
  const yerlestirilen = c.tumBacaklar(so).find((p) => p.numara === fark[0].b.numara);
  const degerden = bulunan.nereden === 'simge adı' ? '' : `${bulunan.nereden === 'değer' ? 'değerinde' : 'parça numarası alanında'} "${bulunan.metin}" yazıyor; bu parça `;
  c.ekle({
    kod: 'P01', duzey: s.benzer ? DUZEY.ONERI : DUZEY.UYARI, guven: GUVEN.MUHTEMEL,
    baslik: s.benzer ? 'Aynı türden bacakların yeri KiCad kitaplığından farklı' : 'Bacak sırası KiCad kitaplığıyla uyuşmuyor',
    neden: `${l.slice(0, 12).map((x) => x.ref).join(', ')}${l.length > 12 ? ` ve ${l.length - 12} parça daha` : ''}: ${degerden}KiCad kitaplığında "${ad}" adıyla kayıtlı${so.kilif ? '' : ' (şemada kılıf yazılmamış)'}. ${liste}${fark.length > 8 ? ` ve ${fark.length - 8} bacak daha` : ''}. `
      + (s.benzer ? 'Bu bacaklar aynı işi görüyorsa yer değiştirmeleri devreyi bozmaz; görmüyorsa bağlantı yanlış yere gider.' : 'Şemayı bacak adlarına göre çizdiyseniz ve simge yanlışsa kartta bu bacaklar birbirinin yerine bağlanır.')
      + (bulunan.kilif === 'ayni' ? '' : ' Kılıf karşılaştırılamadı; parçanın başka bir kılıfında sıra farklı olabilir.'),
    duzeltme: 'Parçanın üretici belgesini açıp elinizdeki kılıfın bacak çizimine bakın. Belge kitaplığı doğruluyorsa simgeyi düzeltin ya da kitaplıktaki simgeyi kullanın; simgenizi doğruluyorsa bir şey yapmanız gerekmez.',
    nerede: yerlestirilen ? c.konumu(yerlestirilen) : c.sembolKonumu(so), konum: `${sayfaAdi(so.ornek)} · ${so.ref}`, parca: so.ref,
    isaretler: l.slice(0, 40).map((x) => c.sembolKonumu(x)), kaynak: kaynakYaz(kitaplik, s.k),
  });
}

/** Kitaplıkta besleme girişi olan bacağın görevi: 'toprak', 'besleme' ya da (başka türdeyse) null. */
const beslemeGorevi = (k) => (k?.tur === 'power_in' ? [...adParcalari(k.ad)].map(gorev).find((g) => g === 'toprak' || g === 'besleme') ?? null : null);

/** P03: kitaplıkta besleme olan bacak "bağlanmaz" işaretli. P04: simgede adı anlaşılmayan bacak, kitaplığa göre ters besleme hattında. */
function besleme(c, kitaplik, so, s, ad) {
  const bostakiler = [], hepsi = c.tumBacaklar(so);
  const yalnizMi = (p) => !p.hat || p.hat.bacaklar.every((q) => q === p || !q.so.netlisteGirer);
  // Aynı adlı besleme bacaklarından biri bağlıysa öbürlerinin boş kalması çoğu parçada olağandır.
  const bagliAdlar = new Set(hepsi.filter((p) => !yalnizMi(p)).map((p) => cip(s.duzen.get(p.numara)?.ad)));
  const eksiBeslemeli = hepsi.some((p) => p.hat && c.gerilim(p.hat) < 0);   // yalnız eksi gerilimle çalışan devrede artı besleme toprağa gider
  for (const p of hepsi) {
    const k = s.duzen.get(p.numara), kitGorevi = beslemeGorevi(k), yalniz = yalnizMi(p);
    if (!kitGorevi) continue;
    // Simgenin kendisi de "bağlanmaz" diyorsa iki kaynak çelişiyor demektir; hangisinin doğru olduğu buradan bilinemez.
    if (yalniz) { if (p.baglantiYok && !bagliAdlar.has(cip(k.ad)) && p.tur !== 'no_connect' && !BAGLANMAZ_ADI.test(cip(p.ad))) bostakiler.push([p, k]); continue; }
    if (eksiBeslemeli || c.adiylaDenetlenir(p)) continue;   // T05 ve T06 bu bacağı adıyla denetliyor
    const hv = c.gerilim(p.hat);
    if (hv === null || (kitGorevi === 'toprak' ? hv <= 0.5 : hv !== 0) || /^(V-|VEE|VS-|-VS)$/.test(cip(k.ad))) continue;
    c.ekle({
      kod: 'P04', duzey: DUZEY.UYARI, guven: GUVEN.MUHTEMEL,
      baslik: kitGorevi === 'toprak' ? 'Kitaplığa göre toprak olan bacak besleme hattına bağlı' : 'Kitaplığa göre besleme olan bacak toprağa bağlı',
      neden: `${bacakAdi(p)}: bu bacak KiCad kitaplığındaki "${ad}" simgesinde "${hatGorunenAd(k.ad)}" (${kitGorevi}); şemada ise "${hatGorunenAd(p.hat.ad)}" (${c.vY(hv)}) hattına bağlı. ${kitGorevi === 'toprak' ? 'Toprak bacağına gerilim verilirse parça zarar görür.' : 'Parça beslenmez.'}`,
      duzeltme: 'Parçanın üretici belgesinden bu bacağın görevine bakın; kitaplık doğruysa bağlantıyı düzeltin.',
      nerede: c.konumu(p), konum: `${sayfaAdi(p.ornek)} · ${bacakAdi(p)}`, parca: so.ref, hat: p.hat, kaynak: kaynakYaz(kitaplik, s.k),
    });
  }
  if (!bostakiler.length) return;
  const [p] = bostakiler[0];
  c.ekle({
    kod: 'P03', duzey: DUZEY.UYARI, guven: GUVEN.MUHTEMEL, baslik: 'Besleme bacağı "bağlanmaz" diye işaretlenmiş',
    neden: `${so.ref} (${so.deger}): ${bostakiler.slice(0, 8).map(([q, k]) => `${q.numara}. bacak (kitaplıkta "${hatGorunenAd(k.ad)}")`).join(', ')}${bostakiler.length > 8 ? ' …' : ''} KiCad kitaplığındaki "${ad}" simgesinde besleme ya da toprak bacağı; şemada ise boş bırakılmış ve "bağlantı yok" işareti konmuş.`,
    duzeltme: 'Üretici belgesinde bu bacağın boş bırakılabildiği yazıyorsa bir şey yapmanız gerekmez. Yazmıyorsa işareti kaldırıp bacağı bağlayın.',
    nerede: c.konumu(p), konum: `${sayfaAdi(p.ornek)} · ${bacakAdi(p)}`, parca: so.ref, isaretler: bostakiler.map(([q]) => c.konumu(q)), kaynak: kaynakYaz(kitaplik, s.k),
  });
}

/** P02: kitaplıkta besleme ya da toprak olan bacak simgede hiç yok, karttaki ucu da hatsız. Aynı adlı başka bir bacak simgede varsa sayılmaz. */
function eksikBacakKurallari(kart, eslesen, kitaplik) {
  const bulgular = [], reften = new Map(kart.kiliflar.map((k) => [k.ref, k]));
  for (const [so, { s, ad, bacaklar }] of eslesen) {
    const kilif = reften.get(so.ref), var_ = new Set(bacaklar.map((b) => b.numara)), adlar = new Set([...s.duzen].filter(([n]) => var_.has(n)).map(([, k]) => cip(k.ad)));
    if (!kilif) continue;
    const eksik = [...s.duzen].filter(([n, k]) => !var_.has(n) && beslemeGorevi(k) && !adlar.has(cip(k.ad))).filter(([n]) => { const u = kilif.uclar.filter((x) => x.numara === n); return u.length && u.every((x) => !x.hat); });
    if (!eksik.length) continue;
    bulgular.push(bulgu({
      grup: 'tasarim', kod: 'P02', duzey: DUZEY.UYARI, guven: GUVEN.MUHTEMEL, baslik: 'Simgede eksik besleme bacağı var, kartta ucu boşta',
      neden: `${so.ref} (${so.deger}): ${eksik.slice(0, 8).map(([n, k]) => `${n}. bacak ("${hatGorunenAd(k.ad)}")`).join(', ')}${eksik.length > 8 ? ' …' : ''} KiCad kitaplığındaki "${ad}" simgesinde var, sizin simgenizde yok. Karttaki kılıfta bu uç duruyor ama hiçbir hatta bağlı değil. Simgede olmayan bacağı şema denetimleri göremez.`,
      duzeltme: 'Üretici belgesinde bu bacağın nereye bağlanacağına bakın. Bağlanması gerekiyorsa simgeye bacağı ekleyip şemada bağlayın, sonra kartı güncelleyin.',
      nerede: { kart: true, x: kilif.x, y: kilif.y, katman: kilif.katman }, konum: `Kart · ${so.ref}`, parca: so.ref, kaynak: kaynakYaz(kitaplik, s.k),
    }));
  }
  return bulgular;
}

export { kitaplikKurallari, eksikBacakKurallari };
