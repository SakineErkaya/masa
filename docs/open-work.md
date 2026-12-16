# Açık işler

Bilerek ertelenen işler ve bilinen sınırlar. Biten madde silinir, yeni ertelenen iş aynı gün eklenir.

## Canlıya çıkmadan önce şart
- [ ] İstek sınırlama (Redis): giriş, kayıt ve bütün `/api/public/...` uçları. Telefon oturumu açma ve sipariş gönderme dahil.
- [ ] Şifremi unuttum (`MailService`: yerelde Mailpit, canlıda Resend).
- [ ] Vercel'de `API_URL` build'den önce tanımlı olmalı.
- [ ] Railway: sağlık kontrolü `/api/health`; migration'dan sonra `pnpm db:roles`; çalışan API'ye sahip rolün adresi verilmez.
- [ ] Cloudflare R2 hesabı, `STORAGE_DRIVER=r2` ve `R2_*` değişkenleri; Vercel üzerinden büyük fotoğraf yükleme denemesi.
- [ ] Gerçek telefonda deneme, özellikle iPhone Safari (yerelde `allowedDevOrigins` gerekebilir).
- [ ] Misafir menüsünün JavaScript boyutu (yaklaşık 358 KB gzip): pencereler geç yüklensin, yavaş bağlantıda ölçülsün.

## Sipariş
- [ ] Yanıtı tamamen kaybolan siparişin ürünleri telefonun listesinde kalıyor. 10 dakika içinde aynı liste gönderilirse ikinci sipariş oluşmaz; sonra gönderilirse yeni sipariş sayılır.
- [ ] Adisyon kapanınca sipariş misafirin telefonundan kayboluyor; kapanış ya da teşekkür ekranı yok.
- [ ] İptal nedeni, iptal eden kişi ve adım saatleri (hazırlanma, servis) saklanmıyor; raporlar ve mutfak süreleri için gerekecek.
- [ ] Yeni sipariş yalnızca "Siparişler" sayfasında ve sekme başlığında görünüyor; sesli uyarı ve diğer panel sayfalarında sayı yok.
- [ ] Yanlışlıkla ilerletilen ürün geri alınamıyor.
- [ ] Masaya göre toplam hesap panelde yok, siparişler ayrı satırlarda (`billing` ile).
- [ ] Adisyon kapatma ödemeyi kontrol etmiyor (`billing` ile).
- [ ] Adisyon kapatılmazsa masadan kalkan misafirin telefonu sipariş vermeye devam edebilir. Uzun süre açık kalan adisyon için uyarı düşünülecek.
- [ ] Misafir yalnızca kendi telefonunun siparişlerini görüyor; masanın tamamı ve toplam hesap sonra.
- [ ] Onay bekleyen siparişin süresi dolmuyor; saatler sonra da onaylanabilir.
- [ ] Onaylı telefonun art arda sipariş göndermesine sınır yok (istek sınırlama ile).
- [ ] Eski `GuestSession` kayıtlarını temizleyen görev (BullMQ ile).
- [ ] Yoklama (polling) yerine Socket.IO, sıra numaralı olaylar ve outbox (mutfak ekranıyla).
- [ ] Sipariş notu ("soğansız") ve garson çağırma.
- [ ] Personele "masa kodu kilitlendi" bilgisi ve kodu yenileme.
- [ ] İstenirse: her dokunuşta değişen NFC etiketi (NTAG 424 DNA), aynı oturum modeliyle.

## Masalar
- [ ] Panelde masa ekleme ve düzenleme, salon planı, QR çıktısı, QR kodunu yenileme.

## Mutfak
- [ ] Mutfak ekranı ve tablete PIN ile giriş.
- [ ] Mutfak rolü ürünü "tükendi" yapabilmeli; fiyat ve içerik değiştiremez.

## Kalite ve diğer
- [ ] Misafir menüsü için otomatik tarayıcı testleri (Playwright).
- [ ] Modül sınırını denetleyen lint kuralı (bir modül başka modülün tablosunu okumasın).
- [ ] Panelde ciro grafikleri örnek veriyle; gerçek siparişlere bağlanacak.
- [ ] Yanlış restoran adresi doğru ekranı gösteriyor ama HTTP 200 dönüyor (bilerek; gerekirse değiştirilecek).
- [ ] E-posta doğrulama (isteğe bağlı).
