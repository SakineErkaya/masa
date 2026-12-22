# Açık işler

Bilerek ertelenen işler ve bilinen sınırlar. Biten madde silinir, yeni ertelenen iş aynı gün eklenir.

## Canlıya çıkmadan önce şart
- [ ] `PROXY_SECRET`: Railway'de (API) ve Vercel'de (web) aynı değer; API canlıda onsuz açılmaz. İlk canlı denemede Vercel'in `x-forwarded-for` ilk değerinin gerçekten ziyaretçi olduğu doğrulanacak (iki farklı ağdan giriş denemesi ayrı sayılmalı).
- [ ] Resend: alan adı doğrulanmalı (SPF/DKIM); Railway'de `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM` (doğrulanmış adres) ve `WEB_URL` (Vercel adresi). İlk canlı denemede gerçek bir kutuya parola bağlantısı gönderilip istenmeyenlere düşmediği bakılacak.
- [ ] Vercel'de `API_URL` build'den önce tanımlı olmalı.
- [ ] Railway'de `REDIS_URL`, `WEB_ORIGINS` (Vercel adresi) ve `REALTIME_URL` (API'nin dış adresi) tanımlı olmalı; anlık bağlantı ilk canlı denemede doğrulanacak.
- [ ] Railway: sağlık kontrolü `/api/health`; migration'dan sonra `pnpm db:roles`; çalışan API'ye sahip rolün adresi verilmez.
- [ ] Cloudflare R2 hesabı, `STORAGE_DRIVER=r2` ve `R2_*` değişkenleri; Vercel üzerinden büyük fotoğraf yükleme denemesi.
- [ ] Gerçek telefonda deneme, özellikle iPhone Safari (yerelde `allowedDevOrigins` gerekebilir).
- [ ] Misafir menüsünün JavaScript boyutu (yaklaşık 358 KB gzip): pencereler geç yüklensin, yavaş bağlantıda ölçülsün.

## Sipariş
- [ ] Yanıtı tamamen kaybolan siparişin ürünleri telefonun listesinde kalıyor. 10 dakika içinde aynı liste gönderilirse ikinci sipariş oluşmaz; sonra gönderilirse yeni sipariş sayılır.
- [ ] Kapanış ekranında değerlendirme, bahşiş ya da e-fiş yok.
- [ ] İptal nedeni, iptal eden kişi ve hazırlamaya başlama saati saklanmıyor (hazır ve servis saatleri `readyAt`/`servedAt` ile saklanıyor); raporlar için gerekecek.
- [ ] Yeni sipariş yalnızca "Siparişler" sayfasında ve sekme başlığında görünüyor; sesli uyarı ve diğer panel sayfalarında sayı yok.
- [ ] "Servis edildi" geri alınamıyor (Hazır'dan geri dönüş var).
- [ ] Adisyon kapatılmazsa masadan kalkan misafirin telefonu sipariş vermeye devam edebilir. Uzun süre açık kalan adisyon için uyarı düşünülecek.
- [ ] Misafir yalnızca kendi telefonunun siparişlerini görüyor; masanın tamamı ve toplam hesap sonra.
- [ ] Onay bekleyen siparişin süresi dolmuyor; saatler sonra da onaylanabilir.
- [ ] Eski `GuestSession` kayıtlarını temizleyen görev (BullMQ ile).
- [ ] Sipariş notu serbest metin: uygunsuz bir söz personelin ekranına çıkabilir. Süzme yok; personel siparişi reddedebilir.
- [ ] Personel notu düzenleyemez; siparişin tamamına not ve hazır not etiketleri yok.
- [ ] Garson çağrısında ses ya da titreşim yok; şerit sessizce belirir. Garson uygulaması gelince bildirim (push) olacak.
- [ ] Çağrı belirli bir garsona atanmaz; bölüm/masa sorumlusu yok, çağrıyı herkes görür.
- [ ] Çağrı açıkken misafir ekrandan "Hesap"a yükseltemez (API destekliyor, ekranda yer yok).
- [ ] Panel sayfası kendi canlı bağlantısını, çağrı şeridi de kendisininkini açıyor: sekme başına iki bağlantı. Tek paylaşılan bağlantıya geçilebilir.
- [ ] Çağrı geçmişi (`resolvedById`, süreler) raporlanmıyor; raporlama modülünde ortalama yanıt süresi.
- [ ] Personele "masa kodu kilitlendi" bilgisi ve kodu yenileme.
- [ ] İstenirse: her dokunuşta değişen NFC etiketi (NTAG 424 DNA), aynı oturum modeliyle.

## Anlık bağlantı
- [ ] Vercel yönlendirmesinin WebSocket'i dış sunucuya taşıyıp taşımadığı doğrulanamadı. Bilet yöntemi bundan etkilenmiyor; canlıda yine de denenecek.
- [ ] Sayaç satırı bir restoranın yazımlarını sıraya sokuyor. Çok yoğun bir restoranda darboğaz olursa bakılacak.
- [ ] Eski olayları silen görev (BullMQ ile); şimdilik `Event` tablosu büyüyor.
- [ ] Masa kapandıktan sonra misafirin bağlantısı en fazla bir saat daha yaşar ve o masanın sonraki oturumunun olaylarını alabilir. Olaylar yalnızca kimlik taşıdığı ve misafirin durum ucu yalnızca kendi siparişlerini gösterdiği için bilgi sızmıyor; gerekirse masa kapanınca o masanın odası boşaltılır.
- [ ] Redis'in yayın kanalları veritabanı numarasından bağımsızdır: yerelde testler ve geliştirme sunucusu birbirinin yayınlarını görür (odalar farklı restoran kimlikleriyle adlandırıldığı için hiçbir ekrana ulaşmaz). Gerekirse adaptöre ortama göre önek verilir.
- [ ] Tarayıcı denemesinde bir kez, API yeniden başlarken panelin bağlantısı kopmuş görünmedi ve sonraki olayı almadı; ayrıntılı kayıtla yapılan iki denemede (üç yeniden başlatma) tekrarlanmadı, panel her seferinde 1 saniyede geri bağlandı. Nedeni bulunamadı; yine görülürse tarayıcı konsolu ve socket kayıtlarıyla bakılacak. O durumda bile 30 saniyelik yoklama paneli günceller.
- [ ] Nabız her sunucuda yalnızca o sunucuya bağlı restoranlar için çalışır (birden fazla sunucuda doğru davranış); nabız testi metodu doğrudan çağırır, 30 saniyelik zamanlayıcı denenmez.

## Masalar
- [ ] Plan düzenlemede aynı anda iki kişi düzenlerse son kaydeden kazanır (sürüm denetimi yok); öbürünün ekranı canlı yenilemeye kadar eskiyi gösterir.
- [ ] Plansız bir masada hazır boyutlar kapalı: boyut yalnızca plan kaydında tutuluyor, masa önce plana konmalı.
- [ ] Telefonda plan hücreleri ~14 px; dokunarak yerleştirme çalışıyor ama sandalyeler de masaya sayıldığından boş yer seçmek zor olabilir. Telefonda büyütme (zoom) ya da bölümü dikey gösterme düşünülebilir.
- [ ] Düzenlemede masaların liste sırası ve yeni masanın adı (`Masa N`) dışında toplu ekleme yok.
- [ ] QR kartındaki adres isteğin `Host` başlığından kuruluyor (web'in dış adresi için ayrı bir ayar yok). Canlıda Vercel alan adıyla doğru adres çıktığı ve kartın gerçek telefonla okunduğu denenecek.
- [ ] QR kartı sade (restoran adı, masa adı, QR, tek cümle); logo ve kart tasarımı seçeneği yok.
- [ ] Salon planı canlı olayla yenileniyor, ama her olayda üç uç (`/floor`, `/orders`, `/bills`) yeniden okunuyor. Büyük restoranda tek bir özet ucu düşünülebilir.
- [ ] Masa arşivlenirken aynı anda o masada adisyon açılırsa (çok kısa bir aralık) adisyon arşivli masada açılmış olur. Tam çözüm: arşivleme ve adisyon açma ikisi de masa satırını kilitlemeli.
- [ ] Plan değişince olay yazılmıyor; açık ekranlar yenilenene kadar eski planı gösterir.
- [ ] Masanın bölümü yalnızca plan kaydıyla değişiyor (taşınan masa yerleştirilmiş olur); plansız bir masayı başka bölümün listesine taşımak için ayrı uç yok.
- [ ] Masaların liste sırası (`position`) yalnızca eklenirken veriliyor; sıralama değiştirilemiyor.
- [ ] Izgara boyutu (24 × 16) sabit ve iki yerde (paylaşılan sabitler ve migration'daki CHECK); büyük salonlar için restoran ayarı gerekebilir.

## Mutfak
- [ ] Tablet bağlama gerçek tablette (özellikle iPad Safari) denenmedi; `inputMode="numeric"` klavyesi ve kodun otomatik gönderilmesi orada da bakılacak.
- [ ] "Son görülme" yalnızca tablet oturumunu yenilerken (ekran açıkken yaklaşık 15 dakikada bir) güncelleniyor; "Şimdi açık" bu yüzden 20 dakikalık bir aralık.
- [ ] Panelde kod beklenirken liste 3 saniyede bir okunuyor (bağlanma olayı yok); kod ekranda kaldıkça sürer, en fazla 10 dakika.
- [ ] Panelden iptal edilen tabletin elindeki erişim token'ı en fazla 15 dakika daha mutfak uçlarına girebilir (sayfa açılışı ve yenileme hemen reddedilir). Gerekirse cihaz uçlarında her istekte `revokedAt` denetlenir.
- [ ] Cihaz anahtarı dönüyor ama çalınmış anahtarın yeniden kullanımı fark edilmiyor (kullanıcı oturumundaki "aile" yöntemi yok): eski anahtar yalnızca reddedilir.
- [ ] Kod tahminine karşı yalnızca IP başına sınır var (dakikada 10); çok sayıda IP'den deneme için genel bir sınır yok. 10⁸ olasılığa karşı restoran başına en fazla 5 açık kod ve 10 dakikalık ömür riski küçük tutuyor.
- [ ] Cihaz yalnızca Mutfak rolünde; garson tableti ya da kasa cihazı için rol seçimi yok.
- [ ] "Tükendi" değişince olay yazılmıyor: açık misafir menüleri ve panel eski bilgiyi sayfa yenilenene kadar gösterir (sipariş gönderirken sunucu yine reddeder).
- [ ] Bölümler sabit üç tane (`Station`: Sıcak, Soğuk, Bar); restoranın kendi bölümlerini tanımlaması yok.
- [ ] Sarı ve kırmızı süre eşikleri prototipte sabit; restoran ayarı olmalı mı, ürünün hazırlık süresine mi bağlanmalı, karar verilmedi.
- [ ] Wake Lock desteklemeyen ya da reddeden cihazda ekran "Ekran kararabilir" yazar ama kararmayı önleyemez; gerçek tablette (özellikle iPad Safari) denenmedi. Ses de gerçek cihazda denenmedi.
- [ ] Aynı masanın ayrı siparişleri (ör. sonradan gelen tatlılar) Pas'ta ayrı fiş olarak görünür; masaya göre birleştirmek düşünülebilir.
- [ ] Pas'ta servis 6 saniye bekletilir; bu sırada sekme kapanırsa istek gönderilmeye çalışılır ama sayfa kapanırken giden isteğin ulaşması garanti değil.
- [ ] Tükenenler paneli açık beyaz `Sheet`; karanlık mutfak ekranında göz alabilir.
- [ ] Mutfak ekranının otomatik tarayıcı testi yok (Playwright); elle denendi.
- [ ] "Son biten" yalnızca açık masaların siparişlerinden gelir (`readyAt`/`servedAt`); masa kapanınca geri getirilemez. Kaç fiş gösterileceği ekranla belirlenecek.
- [ ] Çok uzun tek fiş (ör. 30 satır) birden fazla sütuna yayılır; sütun sayısını aşarsa "+N sütun" dışında bir çözüm yok.

## Kalite ve diğer
- [ ] Misafir menüsü için otomatik tarayıcı testleri (Playwright).
- [ ] Modül sınırını denetleyen lint kuralı (bir modül başka modülün tablosunu okumasın).
- [ ] Raporda tarih aralığı seçimi, CSV dışa aktarma ve gün dönümü saati yok (gece yarısından sonra kapanan masa ertesi güne yazılır; barlar için "gün 05:00'te biter" ayarı gerekebilir).
- [ ] Rapor sorguları her açılışta hesaplanıyor; çok büyük restoranda yavaşlarsa `reporting` içinde özet tabloya geçilecek. `Check(restaurantId, status, closedAt)` için ayrı indeks şimdilik yok.
- [ ] Canlı demoda geçmiş satış nasıl olacak, belli değil: seed `NODE_ENV=production`'da çalışmayı reddediyor ve geçmiş gün gün eskiyor (seed her çalıştığında yalnızca eksik günleri ekler). Seçenekler: canlı veritabanına bir kez elle seed (bilinçli istisna), ya da her gece dünü dolduran zamanlanmış iş (BullMQ geldiğinde).
- [ ] Demo geçmişi yalnızca `Europe/Istanbul` saat dilimli restorana yazılıyor (sabit +03:00 ile kuruluyor); başka dilimde sessizce atlanır.
- [ ] Panelde koyu tema yok; açılırsa grafik renkleri (`pay-card`, `pay-cash`) koyu yüzeyde doğrulayıcıdan geçirilmeli (şu anki koyu değerler açıklık ve doygunluk eşiğine takılıyor).
- [ ] Yanlış restoran adresi doğru ekranı gösteriyor ama HTTP 200 dönüyor (bilerek; gerekirse değiştirilecek).
- [ ] E-posta doğrulama (isteğe bağlı).
- [ ] Yerelde `pnpm dev` açıkken `packages/shared`'a yeni bir dışa aktarım eklenince Nest'in izleme derlemesi onu görmüyor ve hata veriyor; geliştirme sunucusunu yeniden başlatmak çözüyor. Nedeni araştırılmadı.

## İstek sınırlama
- [ ] Sınırlar koddadır (uç başına `@RateLimit`), ortam değişkeniyle ayarlanamaz; gerçek kullanımda değerler gözden geçirilecek.
- [ ] Giriş yapmış personelin uçlarına sınır yok (yalnızca giriş, kayıt, yenileme ve misafir uçları).
- [ ] API'yi doğrudan çağıran istemciler (ileride garson uygulaması) bağlantının adresiyle sayılır; Railway'in kenar sunucusu araya girdiği için hepsi tek ziyaretçi görünebilir. Garson uygulaması gelince ona da kendi kimliğiyle (oturum) sınır konacak.
- [ ] Sabit pencere: pencere sınırında kısa süre iki kata kadar istek geçebilir (bilerek).
- [ ] Parola deneme sınırı hesap başına 15 dakikada 10; bu, birinin başkasının hesabını 15 dakika kilitleyebilmesi demek. Hesap sahibine e-posta ile bildirim yok.

## Parola sıfırlama
- [ ] Parola değişince erişim anahtarları (access token) en fazla 15 dakika daha geçerli kalır; yalnızca yenileme anahtarları hemen iptal edilir.
- [ ] "Parolan değişti" bildirim e-postası yok.
- [ ] E-posta arka planda bir kez denenir; Resend o an hata verirse e-posta gitmez (kayda yazılır), kullanıcı yeniden ister. Kuyruk (BullMQ) gelince oraya taşınabilir.
- [ ] Kullanılmış ve süresi dolmuş anahtar satırları silinmiyor; zamanlanmış temizlik yok.
- [ ] E-posta düz HTML (logo, tasarım yok).

## Kasa
- [ ] Ödenmiş bir ürün sonradan iptal edilirse hesapta fazla ödeme olur (kalan eksi) ve masa kapanmaz; kasada o ödeme geri alınıp yeniden alınmalı. İptal eden kişiye bunu iptal anında söylemek için `ordering`'in ödeme bilgisine ihtiyacı var (billing'den bir port ya da olay); şimdilik yok.
- [ ] Masa kapandıktan sonra aynı `Idempotency-Key` ile gelen ödeme tekrarı ilk cevabı değil 404 alır (kilit açık adisyon arar). Nadir; gerekirse anahtara göre kapalı adisyondan cevap verilebilir.
- [ ] Ödemeyi kimin aldığı/geri aldığı kaydediliyor (`takenById`, `voidedById`) ama hesapta isim gösterilmiyor (kullanıcılar `identity`'de).
- [ ] `GET /bills` her açık masa için ayrı okuma yapıyor; onlarca masada sorun değil, yüzlerce masada tek sorguya çevrilmeli.
- [ ] Paylaşılan porsiyon yalnızca eşit parçalara bölünüyor (½, ⅓, ¼); farklı oranlar yok.
- [ ] İndirim, ürün iptali ve iade (gerekçeli, müdür onaylı, denetim kaydı), gün sonu raporu ve misafirin telefondan iyzico ile ödemesi kasa çekirdeğinden sonra.
- [ ] Kart ödemesi yalnızca kayıt; gerçek POS cihazı bağlantısı yok.
- [ ] Eşit bölme planı (÷ N) ve "Paylaş" bölmeleri yalnızca o ekranda; sayfa yenilenirse ya da başka kasada açılırsa plan kaybolur (ödenen paylar sunucuda kalır, kalan yeniden bölünür).
- [ ] ÷ seçenekleri 2, 3, 4; masadaki kişi sayısı bilinmiyor. "Hesap istedi" rozeti yok (misafir hesap isteyemiyor). Masanın ne kadar süredir açık olduğu kasada gösterilmiyor.
- [ ] Aynı satırda farklı paylar karışırsa (bir porsiyonun ½'si, diğerinin ⅓'ü) kareler yaklaşık çizilir; tutarlar sunucudan geldiği için doğru kalır.
- [ ] Kasa ekranının otomatik tarayıcı testi yok (Playwright); elle denendi (1366, 1024, 390 px).
- [ ] Fiş yazdırma ve e-Adisyon yok; KDV dökümü yalnızca ekranda.
