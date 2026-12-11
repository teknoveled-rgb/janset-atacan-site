# Janset Atacan · portfolyo sitesi (yerel demo)

## Çalıştırma

```
cd ~/Desktop/personal/janset-atacan-site
node server.js
```

- Site: http://localhost:4321
- Admin: http://localhost:4321/admin

Bağımlılık yok (Node 18+). Fontlar Google Fonts'tan, yumuşak kaydırma Lenis'ten (CDN) gelir.

## Yapı

| Yol | Ne |
|---|---|
| `data/content.json` | Tek veri dosyası: site bilgileri, ana sayfa kurgusu, kategoriler, kurumlar, deneyim, işler |
| `data/backups/` | Admin'den yapılan her kayıttan önce otomatik yedek (son 30) |
| `data/img-cache/` | Dış görsellerin yerel kopyası (`/img?u=` vekili) |
| `data/raw/` | Envanterin ham verisi (yazar sayfaları, LinkedIn, Instagram, YouTube) |
| `ENVANTER.md` | Kurum kurum içerik envanteri ve eksikler listesi |
| `tools/build-content.py` | Ham veriden `content.json` üretir. **Admin'de değişiklik yaptıktan sonra çalıştırmayın**, üzerine yazar |
| `public/` | Ön yüz: `index.html` + `home.js`, `work.html`, `admin.html` + `admin.js` |

## Veri modeli

- **Kategori**: `group` alanı `format` ya da `topic`. Her biçim ana sayfada kendi renkli panosu olur (`color`); konular All work sayfasında filtredir.
- **İş**: başlık, kurum, tarih, rol, bağlantı, gömülü içerik (YouTube / Instagram), kapak görseli, kısa özet, ayrıntılı açıklama, birden fazla kategori, `featured` (Seçilmiş işler).
- **Ana sayfa**: `home.sections` sırası ve görünürlüğü admin'den yönetilir.

## Adresler (site İngilizce)

- `/`: açılış → About → biçim panoları (In Print, On Screen, Online, On Feed, In the Inbox) → All work bandı
- `/work`: tüm işler, filtreli liste
- `/category/<slug>`: tüm işler, o kategoriyle filtreli
- `/work/<slug>`: iş sayfası

`tools/migrate-en.py` veriyi bir kez İngilizceye taşıdı. Yeniden çalıştırmayın; düzenlemeleri admin'den yapın.

## Yayın: Güzel Hosting (DirectAdmin, PHP)

Site, Güzel Hosting'de PHP ile çalışır. İçerik sunucudaki `data/content.json` dosyasında durur. Admin oraya yazar ve kaydedilen her şey anında yayında olur. GitHub yalnızca kodun yedeğidir, yayın akışında yer almaz.

| Yol | Ne |
|---|---|
| `php/` | Sunucu: `api.php` (içerik + giriş + görsel yükleme), `img.php` (görsel küçültme), `lib.php`, `.htaccess` şablonları |
| `scripts/hosting.mjs` | Paketi `_hosting/` klasörüne hazırlar ve FTP ile yükler |
| `scripts/admin-user.mjs` | Admin kullanıcı adı + şifre → `.hosting/config.php` |
| `.hosting/` | FTP bilgileri ve admin ayarı. **Repoya girmez.** |

**Hedefler:** `v2` (deneme, `v2.jansetatacan.com`, arama motorlarına kapalı) ve `live` (`jansetatacan.com`).

```
npm run admin-user -- <kullanıcı-adı>     # şifreyi sorar
npm run hosting -- --init                 # v2'ye ilk kurulum (kod + içerik + görseller + admin)
npm run hosting                           # yalnızca kod güncellemesi (içeriğe dokunmaz)
npm run hosting -- --config               # admin kullanıcısını/şifresini güncelle
npm run hosting -- --pull                 # sunucudaki içeriği bilgisayara yedekle
npm run hosting -- --promote              # canlıya geçiş: v2'nin içeriği ve görselleri + kod → jansetatacan.com
```

Canlıya geçmeden önce DirectAdmin'den mevcut `public_html` klasörünün yedeğini alın. `--promote` eski sitenin `index.html` ve `.htaccess` dosyalarının üzerine yazar.

**Giriş:** `<site>/admin` adresinde kullanıcı adı ve şifre. "Hatırla" seçilirse 60 gün, seçilmezse 12 saat açık kalır. Aynı IP'den 15 dakikada 8 hatalı denemeden sonra giriş 15 dakika kilitlenir. Yerelde (`node server.js`) giriş sorulmaz.

**Yedek:** sunucu her kayıttan önce `data/backups/` içine bir kopya alır (son 40 kayıt).

GitHub Pages yayını 1 Aralık 2026'da kapatıldı; workflow silindi. `scripts/build.mjs` yalnızca statik derleme için duruyor.
