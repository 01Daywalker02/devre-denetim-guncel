# KiCad kitaplığı eklentisi: birleştirme dosyaları

Bu klasör geliştirme içindir. Uygulama buradan bir şey indirmez; yalnız kökteki `surum.json`, `devre_denetim.html` ve APK dosyasını okur.
Dayandığı sürüm: 2.2.1. Bu eklenti henüz yayınlanmadı.

| Dosya | Görevi |
|---|---|
| `yeni_moduller/kitaplik.mjs` | Tabloyu açar, parçayı adından bulur |
| `yeni_moduller/kitaplik_esle.mjs` | Simgenin bacaklarını kitaplıkla karşılaştırır |
| `yeni_moduller/kurallar_kitaplik.mjs` | P01 – P04 kuralları |
| `yama/mevcut_dosyalar.patch` | 2.2.1'de değişen dört dosya: `kurallar_tasarim`, `denetle`, `arayuz/ana`, `kabuk.html` |
| `veri/kicad_kitaplik.txt` | 18.868 parça, 5.357 bacak düzeni (3 – 256 bacak), sıkıştırılmış |
| `veri/KICAD_LISANS.md` | KiCad kitaplığının lisans metni. Tabloyla birlikte dağıtılmalı |
| `arac/` | Tabloyu KiCad kitaplığından yeniden üretir |
| `test/kitaplik.test.mjs` | 20 sınama |
| `OLCUMLER.txt` | Ölçümler ve bilinmeyenler |

## Kurallar
- P01: bacak sırası kitaplıktan farklı. En çok Uyarı; yalnız eş görevli bacaklar yer değiştirmişse Öneri.
- P02: simgede besleme bacağı yok, karttaki ucu da boşta.
- P03: besleme bacağı "bağlanmaz" diye işaretli.
- P04: adı belirsiz bacak yanlış beslemeye bağlı.

Hiçbiri "Kesin" ya da "Hata" olmaz. Kitaplığı gönüllüler hazırlıyor, içinde yanlış da var (örnek: TMUX1208PW'nin 3. bacağı). Üretici belgesine dayanan T20 önce gelir.

## Derleme
1. Modül sırası: `kitaplik`, `kitaplik_esle`, `kurallar_kitaplik`, sonra `kurallar_tasarim`.
2. Kabuktaki `@@VERI veri/kicad_kitaplik.txt@@` yerine dosyanın içeriği konur (`id="kicad-kitapligi"`).
3. Kitaplık verilmeden yapılan çağrı 2.2.1 ile aynı sonucu vermelidir.

## Tablonun kaynağı ve lisansı
`veri/kicad_kitaplik.txt`, KiCad resmî simge kitaplığından türetildi: gitlab.com/kicad/libraries/kicad-symbols, 63659d9742145fe38f5a04081971d3ca3944c313 (06.12.2026). © KiCad kitaplık katkıcıları.
Değişiklik: yalnız parça adı, kılıf ve bacak bilgisi alındı, genel simgeler çıkarıldı, sonuç sıkıştırıldı. Tablo aynı lisansla (CC BY-SA 4.0, KiCad istisnasıyla) dağıtılır; garanti verilmez.
