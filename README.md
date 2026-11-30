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

## Canlı: GitHub Pages

- Her push'ta `.github/workflows/deploy.yml` çalışır: `scripts/build.mjs` siteyi `_site/` klasörüne derler (adres başına sayfa, küçültülmüş görseller, `data.json`), sonra GitHub Pages'e yayınlar.
- **Admin:** `<site>/admin`. Giriş için yalnızca bu repoya *Contents: Read and write* izni olan bir fine-grained token gerekir. Her kayıt `data/content.json`'a bir commit olur ve site yaklaşık bir dakikada güncellenir. Görseller `uploads/` klasörüne yüklenir.
- **Adres kökü:** repo değişkeni `SITE_BASE`. Varsayılan `/<repo-adı>/`; özel alan adı (v2.jansetatacan.com) bağlanınca `/` yapılır.
- **Arama motorları:** `SITE_NOINDEX` varsayılan `1` (önizleme). Asıl yayında `0` yapılır.
- **Yerelden yayın:** `npm run publish` (önce `git pull`, sonra push; admin'den gelen kayıtlarla çakışmaz).
- Repoya yalnızca yayınlanacak dosyalar girer. Ham envanter, yedekler, görsel önbelleği, `tools/` ve `php/` bilgisayarda kalır (`.gitignore`).
