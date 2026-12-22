# Mimari kararlar

Projede verilen kararlar, gerekçeleri ve elenen seçenekler. Her yeni karar ilgili başlığa eklenir.

## Çok kiracılık ve güvenlik

**Restoranlar iki katmanda ayrılır.** Kod her sorguyu `restaurantId` ile filtreler, PostgreSQL RLS aynı kuralı veritabanında uygular. Bir sorguda filtre unutulursa veri sızmaz, sonuç boş döner.

**API veritabanına sahip rolüyle bağlanmaz.** `masa_app` RLS'e tabidir. `masa_system` RLS'i atlar ve yalnızca restoran henüz belli değilken kullanılır (giriş, kayıt, QR adresinden restoran bulma).

**Bağlantılar bileşik anahtarlıdır** (`categoryId + restaurantId`). Yabancı anahtar kontrolleri RLS'i atlar; tek sütunlu bir anahtar başka restoranın kaydına bağlanabilirdi.

**Yenileme anahtarı her kullanımda değişir.** Eski bir anahtar geri gelirse çalınmış sayılır ve o girişten türeyen bütün oturumlar kapanır. Anahtarın kendisi değil, özeti (hash) saklanır.

**Misafire açık yanıtlar izin listesiyle süzülür** (`pick`, `omit` değil). Panele yarın eklenen bir alan kendiliğinden misafire açılmaz.

## Para ve menü

**Tutarlar kuruş cinsinden tam sayıdır.** Ondalıklı sayılarda 0,1 + 0,2 tam 0,3 etmez; kasada bu fark birikir.

**Menü kayıtları silinmez, arşivlenir.** Geçmiş siparişler ürünlerine bağlı kalır.

**Seçenek grupları paylaşılır.** "Pişme derecesi" bir kez tanımlanır, birçok ürüne bağlanır; fiyat tek yerde değişir.

## Misafir menüsü

**Döner tabla tek bir sayıyla çalışır.** GSAP yalnızca `--pos` değerini canlandırır, tabakların yerini CSS hesaplar. React her karede değil, yalnızca öndeki ürün değişince yeniden çizer.

**Telefondaki liste fiyat saklamaz.** Fiyat her zaman güncel menüden hesaplanır; dünkü fiyatla sipariş verilemez.

**Masanın QR kodu rastgeledir** (72 bit). `?masa=7` olsaydı herkes sayıyı değiştirip başka masaya sipariş verebilirdi.

## Sipariş

**Adisyonu yalnızca personel açar:** ilk siparişi onaylayarak ya da masayı açarak. İlk siparişte kendiliğinden açılsaydı her sahte sipariş geride boş bir adisyon bırakırdı.

**Sahte siparişe karşı oturum kodu.** Personel masa başına bir kez onaylar. Onaylı telefonda 4 haneli kod görünür, arkadaşlar kodla katılır, sonraki siparişler onay beklemez. Adisyon kapanınca kod ölür.
- Elenenler: her siparişi onaylamak (personel bakmadan onaylamaya başlar), konum kontrolü (kolay kandırılır, içeride zayıf çalışır), masada kod gösteren cihaz (maliyet, şarj).

**Kod 10 yanlış denemede kilitlenir.** 10.000 olasılıkta 10 deneme, oturuş başına binde bir tutturma ihtimali demektir. Kilitlenince doğru kod da geçmez, yoksa sınır saldırganı yalnızca yavaşlatırdı. Yeni telefon personel onayına düşer. Deneme sırasında adisyon satırı kilitlenir (`FOR UPDATE`); aynı anda gönderilen denemeler de tek tek sayılır.

**Telefon fiyat göndermez.** Ürün, seçenek ve adet gönderir, tutarı sunucu hesaplar. Telefon ekranda gördüğü toplamı da ekler; tutmuyorsa sipariş alınmaz, misafire yeni tutar gösterilir.

**Sipariş ya bütün alınır ya hiç alınmaz.** Bir satır tükenmişse bütün sorunlu satırlar birlikte bildirilir; masaya yarım sipariş gitmez.

**Ad, fiyat ve KDV satıra kopyalanır.** Menü sonra değişse de geçmiş adisyon değişmez.

**Aynı gönderim iki sipariş oluşturmaz.** Telefon her gönderime bir `Idempotency-Key` verir. Yanıt yolda kaybolur ve telefon tekrar denerse ilk sipariş geri döner. Anahtar menü kontrolünden önce aranır: arada ürün tükense bile tekrar denemesi hata vermez.

**Eşzamanlılığı veritabanı korur.** Masa başına tek açık adisyon ve telefon başına tek bekleyen sipariş, kısmi tekil indekstir. Önce bakıp sonra yazan kod, iki istek aynı anda gelince yanılır.

**İki garson aynı masayı aynı anda onaylarsa tek adisyon açılır.** `INSERT ... ON CONFLICT DO NOTHING` ikinci isteği bekletir, sonra ikisi de aynı satırı kilitleyip kullanır. Siparişi ilk karar veren sonuçlandırır; ikincisi 409 alır.

**Telefon oturumu ilk siparişten önce açılır,** menüye bakarken değil. Önce açılmasaydı yanıtı kaybolan ilk siparişin tekrarı başka bir telefondan gelmiş sayılır, ikinci sipariş oluşurdu. Yalnızca menüye bakan misafir için hiçbir kayıt tutulmaz.

**Yanlış kod hatası, işlem (transaction) tamamlandıktan sonra fırlatılır.** İçeride fırlatılsaydı deneme sayacı da geri alınır, tahmin sınırsız olurdu.

**Gönderim anahtarı telefonda saklanır** ve liste değişmediği sürece 10 dakika aynı kalır. Yanıt gelmezse telefon aynı anahtarla bir kez kendisi yeniden dener; sayfa yenilense bile aynı liste ikinci sipariş olmaz. Süre sınırı olmasaydı bir saat sonra istenen aynı çay "tekrar" sayılıp yutulurdu.

**Sipariş durumu şimdilik 5 saniyede bir sorulur** (polling), yalnızca ekran açıkken ve sonuçlanmamış sipariş varken. Socket.IO mutfak ekranıyla gelecek; o zamana kadar fazladan altyapı kurulmadı. Gönderim sırasında yola çıkmış sorgunun yanıtı atılır, yoksa eski durum yenisini ezerdi.

**Sipariş ekranı tarayıcının kendi `<dialog>` öğesidir.** Odağı içeride tutma ve Escape ile kapanma hazır gelir; ek kütüphane ve JavaScript gerekmez.

**Reddedilen istek nedenini söyler** (409 + `reason`: fiyat değişti, menü değişti, kod yanlış...). Ekran metne değil nedene göre davranır.

**Siparişin durumu saklanmaz, satırlardan hesaplanır.** İki yerde tutulan durum er geç birbirini tutmaz.

**Ürünler tek uçtan ve topluca ilerler** (`POST /orders/items/status`): ya hepsi değişir ya hiçbiri. Beklenen önceki durum `UPDATE` koşulunun içindedir; iki kişi aynı düğmeye basarsa biri geçer, diğeri 409 alır. Önce okuyup sonra yazan kodda ürün bir adım atlayabilirdi.

**Durum sipariş değil ürün üzerindedir,** çünkü çorba hazırken ızgara sürebilir. Listedeki tek düğme yalnızca en geride kalan ürünleri ilerletir.

**Kim neyi yapabilir kuralı `packages/shared`'dadır.** API onunla reddeder, panel onunla düğmeyi gizler; iki ayrı liste zamanla ayrışırdı. Güvenlik yalnızca API'dedir. İptal hesabı düşürdüğü için sahip ve müdürdedir.

**Servis edilmemiş ürün varken masa kapanmaz.** Sayma ve kapatma adisyon satırı kilitliyken yapılır, araya yeni sipariş giremez.

**Bekleme süresi sunucu saatiyle hesaplanır;** saati yanlış bir tablet yanlış süre göstermez.

**Modül sınırı:** `ordering` masa ve menü tablolarını okumaz, `TablesService` ve `MenuService`'i çağırır. Kurallar `domain/` içinde saf TypeScript'tir ve veritabanı olmadan test edilir.

## Anlık bağlantı

**Tarayıcı anlık bağlantıyı API'ye doğrudan kurar, giriş için 30 saniyelik bir bilet kullanır.** Web ve API canlıda ayrı sitelerdedir (`vercel.app`, `railway.app`); tarayıcı giriş çerezini doğrudan bağlantıda göndermez. Sayfa bileti, çerezin zaten gittiği `/api` yolundan (`POST /api/realtime/ticket`) alır. Elenenler: bağlantıyı `/api` yönlendirmesinden geçirmek (Vercel yönlendirmesi WebSocket için güvenilir değil), giriş token'ını JavaScript'e açmak (XSS ile çalınabilir), çerezi `SameSite=None` yapmak (CSRF riski geri gelir), ortak alan adı ve alt alan adları (alan adı gerektirir; bilet bu durumda da çalıştığı için yol kapanmaz).

**Bilet kuralları:** bilet adreste değil Socket.IO'nun `auth` alanında gider (sunucu kayıtlarına düşmez); her yeniden bağlanmada yenisi alınır; tek kullanımlıktır (Redis); bağlantı giriş oturumunun bitiş saatinde kapanır, böylece çıkış yapan ya da rolü değişen kişi eski yetkiyle dinleyemez; bilet odayı belirler (personel restoranı, misafir yalnızca kendi masası). Bağlantı kurulamazsa ekran 5 saniyelik yoklamaya döner.

**Olaylar ince taşınır:** "12 numaralı sipariş onaylandı" gibi tür ve kimlik; ekran olayı görünce listeyi API'den yeniden ister. Ekranlar tek doğru kaynaktan beslenir, misafir zaten süzülmüş kendi ucunu sorduğu için olaydan bilgi sızmaz. Elenen: siparişin tam hâlini taşıyan olay (sipariş kuralları ekranda ikinci kez yazılırdı, misafire ayrı süzülmüş kopya gerekirdi, sıra karışınca ekran yanlış durumda kalırdı). Gerekirse ileride tek tek olay türleri için doluya geçilir.

**Olay, değişiklikle aynı işlemde (transaction) `Event` tablosuna yazılır (outbox); gönderim işlem bittikten sonra yapılır.** Sipariş kaydedildiyse olayı da kaydedilmiştir. Sunucu kayıtla gönderim arasında çökerse olay canlı gitmez; ekran 30 saniyelik nabızdaki güncel numaradan eksiği fark edip `GET /events?after=N` ile ister. Elenen: veritabanını tarayıp olay gönderen ayrı süreç (relay); ekranlar boşluğu zaten kendileri tamamlıyor.

**Sıra numarası restoran başına bir sayaç satırından gelir** (`EventCounter`, `UPDATE ... SET lastSeq = lastSeq + 1 RETURNING`). Satır işlem bitene kadar kilitli kaldığı için numaralar boşluksuzdur ve sırayla görünür olur. Elenenler: `max(seq)+1` (aynı anda gelen iki olay aynı numarayı alır), PostgreSQL sequence (geri alınan işlem numara yakar, ekran boşluğu kayıp olay sanır), sayacı `Restaurant` satırında tutmak (her sipariş restoran ayarlarını da kilitlerdi). Bedeli: bir restoranın yazımları sırayla yapılır; tek restoranın yükü için bilerek kabul edildi.

**Misafir numara takibi yapmaz.** Yalnızca kendi masasının olaylarını alır, numaralar onun için zaten boşluklu görünür; yeniden bağlanınca durumunu baştan ister.

**Redis istemcisi `ioredis`:** ileride gelecek BullMQ ve istek sınırlama da kullanabiliyor. Nest paketleri hep aynı sürümde tutulur (yeni `@nestjs/websockets` ve `@nestjs/platform-socket.io` da 12.6.3).

**Servisler olayı `events.transaction(restaurantId, (tx, record) => ...)` ile kaydeder.** Yardımcı, kaydedilen olayları işlemin en sonunda yazar ve işlem bittikten sonra modül içi olay kanalına (`EventBus`) bırakır. "Önce kaydet, sonra yayınla" kuralı her serviste ayrı ayrı hatırlanmak zorunda kalmaz; sayaç kilidi de işlemin tamamı boyunca değil, yalnızca sondaki kısa an boyunca tutulur. Elenen: her serviste `appendEvents` ve `publish` çağırmak (unutulmaya açık). Sipariş modülü socket'leri bilmez; dinleyen (`realtime`) kanala abone olur. Bir dinleyicinin hatası kaydedilmiş bir değişikliği kullanıcıya hata olarak döndürmez.

**Olay sözleşmesi `@repo/shared/realtime`'dadır** (Zod, türe göre ayrılan birleşim). API yanlış içerikli olayı derlerken yakalar, web aynı şemayla okur. Bir dokunuş iki masanın ürünlerini ilerletirse masa başına ayrı olay yazılır; misafir yalnızca kendi masasınınkini alır.

**Bilet, giriş anahtarından ayrı bir anahtarla imzalanır** (`JWT_SECRET`'tan HKDF ile "masa realtime ticket" etiketiyle türetilir; yeni gizli değişken gerekmez). Aynı anahtarla imzalansaydı bilet 30 saniyeliğine giriş anahtarı yerine de geçerdi; giriş doğrulaması o zamana kadar yalnızca imzaya ve süreye bakıyordu. O doğrulama da artık `type: "user"` şartı arar. İkisi de testlidir.

**Bilet bağlantıdan önce, Socket.IO ara katmanında (middleware) doğrulanır.** Geçersiz bilette istemci `connect_error` alır ve hiçbir odaya girmez; mesajdan yeni bilet istemesi gerektiğini anlar.

**Bağlantının ömrü sınırlıdır:** personelde giriş anahtarının bitişi (en fazla 15 dakika), misafirde en fazla 1 saat. Süre dolunca sunucu bağlantıyı keser, ekran yeni bilet ister; bilet alınırken giriş ya da telefon oturumu yeniden denetlendiği için çıkarılan personel ve kapanan masa böylece düşer.

**Yalnızca WebSocket taşıması kullanılır.** Socket.IO'nun uzun sorgu (long-polling) yedeği, birden fazla sunucuda her istemcinin hep aynı sunucuya düşmesini (sticky session) ister. Bağlantı kurulamazsa ekranlar kendi uçlarını yoklar; ikinci bir yedek gerekmez.

**Nabız (30 sn) güncel numarayı veritabanındaki sayaçtan okur,** bellekten değil. Bellekteki sayı, kaydedildiği hâlde gönderilemeyen olayı bilemezdi. Personel bağlanınca önce numara okunur, sonra odaya girilir: arada gelen olay "hello"dan büyük numarayla geldiği için ekran onu ister; tersi olsaydı olay "hello"dan önce gelebilirdi.

**`GET /events?after=N` önce sayacı, sonra yalnızca o numaraya kadarki olayları okur.** Sayaç kaydedildiyse aynı işlemdeki olaylar da kaydedilmiştir; liste boşluksuz olur. Beklenenden az olay (temizlenmiş kayıt) ya da sayaçtan büyük `after` (sıfırlanmış veritabanı) `reset` döner, ekran her şeyi yeniden yükler.

**Bilet tek kullanımlıktır:** her bilette rastgele bir kimlik (`jti`) vardır; doğrulamada Redis'te `SET ... NX` yalnızca ilk kullanımda başarılı olur. Kullanılmış kimlik biletin ömründen uzun (60 sn) tutulur. Redis'e ulaşılamazsa bağlantı reddedilir (güvenli tarafta kalır), ekranlar yoklamaya döner.

**Socket.IO Redis adaptörü:** birden fazla API sunucusunda bir sunucudaki olay diğerine bağlı ekranlara da ulaşır. Yayın ve dinleme için ana bağlantıdan iki ayrı bağlantı açılır (kanal dinleyen bağlantı başka komut çalıştıramaz). İki uygulama örneğiyle e2e testi vardır.

**Redis çökerse sağlık kontrolü 200 dönmeye devam eder** (`status: "degraded"`, `redis: "down"`). 503 dönseydi Railway trafiği keser, sipariş akışı da dururdu; oysa Redis olmadan yalnızca anlık bağlantı durur. Testler Redis'in 1 numaralı veritabanını kullanır.

**Web'de anlık bağlantı `shared/realtime`'dadır:** bağlantı (`live-connection.ts`, React'ten bağımsız), sıra numarası kararları (`sequence.ts`, saf fonksiyonlar, birim testli) ve kanca (`useLiveUpdates`). Her bağlanma denemesi yeni bilet alır. Socket.IO ağ kopmasında kendisi yeniden bağlanır, ama sunucu bileti reddettiğinde ya da bağlantıyı kendisi kestiğinde (süre doldu) bağlanmaz; bu iki durumda 1, 2, 4… en fazla 30 saniye, biraz rastgele aralıklarla yeniden denenir (aynı anda kopan ekranlar aynı anda dönmesin diye).

**Ekranlar olay gelince listeyi yeniler, istekler birleştirilir (`coalesce`):** aynı anda tek istek çalışır, arada gelenler bitince tek bir tekrar olur. Arka arkaya üç olay üç paralel istek açsaydı, sırasız dönen eski bir yanıt yenisinin üstüne yazılabilirdi.

**Yoklama kalkmadı, güvenlik ağı oldu:** bağlıyken 30 saniye, bağlantı yokken 5 saniye. Misafir yalnızca sonuçlanmamış siparişi varken bağlanır; menüye bakan telefon bağlantı açmaz.

## Mutfak ekranı

Tasarım 21 Aralık 2026'da onaylandı; prototip `docs/prototypes/kds`. Dayanak: büyük KDS ürünlerinin bölüm yönlendirmesi, pas (expo) ekranı ve "all day" sayımı ([Fleksa](https://fleksa.com/docs/kitchen-display/6-9-location-routing), [Toast Expo](https://doc.toasttab.com/doc/platformguide/adminUsingExpo.html), [Toast All Day](https://support.toasttab.com/en/article/KDS-All-Day-1493055871075)).

**Her ürün kendi bölümünün ekranına gider (Sıcak, Soğuk, Bar), masayı Pas ekranı birleştirir.** Tek ekranda bütün masayı göstermek kalabalık masada aşçıya başkasının işini okutuyordu. Bölüm ekranındaki fişin altında "Masada ayrıca: Soğuk 3; Bar 2, hazır" yazar: masanın geri kalanı görünür ama yer kaplamaz. Pas ekranında biten bölüm tek satıra iner. Bölüm ekranındaki onay yalnızca o bölümün kısmını, Pas'taki onay bütün fişi bitirir.

**Durum rengi yalnızca fiş başlığındadır** (mor yeni, sarı yaklaşıyor, kırmızı gecikti); gövde hep aynı koyu renk. İlk denemede bütün fiş renkleniyordu; canlı renkler, birkaç yazı tipi ve boyutla birlikte ekran karışık görünüyordu. Şimdi tek yazı tipi (Ysabeau Office), iki kalınlık, dört boyut.

**Fişler sabit genişlikli sütunlara dizilir, en eski sol üstte.** Uzun fiş bir sonraki sütunda "Masa 12, devamı" başlığıyla sürer; bir sütuna sığan fiş bölünmez. Elenen seçenekler: kalabalık fişte yazıyı küçültmek (uzaktan okunmaz) ve fişin içini kaydırmak (aşçıya elle kaydırma yaptırır, alttaki satır gözden kaçar). Görünmeyen sütun varsa "+N sütun" etiketi çıkar.

**Sağda "Toplam bekleyen" listesi var:** aynı ürün ve aynı seçenek bütün fişlerden toplanır ("5 Izgara köfte, az pişmiş"); satıra dokununca o ürün fişlerde vurgulanır. Aşçı aynı ürünü tek seferde hazırlar. Dik tablette yer olmadığı için gizlenir.

**Çıkarma ve notlar ("Soğansız", "Çok acı olmasın") beyaz zeminli ayrı satırlardır ve kısaltılmaz;** seçenekler ("Az pişmiş") sönük ikinci satırdadır. Kaçırılması en pahalı bilgi en çok göze batmalı.

**Yanlış dokunuş geri alınabilir:** satıra dokunmak ürünü bitirir, tekrar dokunmak geri alır; fişi bitirince 6 saniye "Geri al" çıkar, "Son biten" kapanan fişi geri getirir. Mutfakta ıslak elle yanlış dokunuş sık olur, onay penceresi ise işi yavaşlatır.

**Satıra tek dokunuş ürünü Hazır yapar:** Yeni'den doğrudan Hazır'a geçilebilir. Her ürün için önce "Hazırlanıyor" demek mutfağı yavaşlatırdı; fişe "Başla" düğmesi koymak da her fiş için fazladan bir dokunuştu. Misafir ilk ürün hazır olunca "Hazırlanıyor" görür. Paneldeki "Hazırlamaya başla" adımı yerinde kalır.

**Hazır geri alınabilir, Servis edildi alınamaz:** Hazır'dan Hazırlanıyor'a dönülebilir (yanlış dokunuş, "Son biten"). Tabak masaya gittikten sonrası hesabın işidir. Kurallar hedef duruma göre yetki verdiği için Hazırlanıyor yapabilen herkes (garson dahil) geri alabilir. Elenen: birkaç saniyelik geri alma penceresi ("Son biten" çalışmazdı) ve hiç geri almamak.

**Pas'ta fişi bitirmek ürünleri Servis edildi yapar ve Mutfak rolü de bunu yapabilir:** Pas'ı genelde şef ya da bir mutfak çalışanı yönetir. Servis edildi geri alınamadığı için Pas ekranı isteği 6 saniye bekletir; "Geri al"a basılırsa istek hiç gönderilmez. Elenen: Pas'ı yalnızca salon rollerine açmak (mutfak tableti salt okunur kalırdı) ve fişi yalnızca ekrandan kaldırmak (ekranlar birbirini tutmazdı).

**Mutfak ekranının verisi `ordering` modülündedir (`GET /kitchen/tickets`).** Sipariş satırlarının sahibi `ordering`; ayrı bir `kitchen` modülü o tabloları okuyamaz. Mutfağın kendi verisi olunca (bölüm ayarları, süreler) `kitchen` modülü açılır. Panelin `GET /orders` ucu kullanılmadı: onay bekleyen siparişleri ve masa kodlarını taşıyor, mutfağın bunlara ihtiyacı yok.

**Geri dönüş isteğin "nereden" demesini ister (`from: "READY"`).** `from` olmadan yalnızca ileri adımlar geçer. Aksi hâlde eski görüntüdeki bir panelin "Hazırlamaya başla" isteği, mutfağın az önce hazır yaptığı tabağı sessizce geri çekerdi; şimdi 409 alır ve güncel hâli görür. Hazır ve servis saatleri (`readyAt`, `servedAt`) aynı UPDATE ile yazılır, geri dönüşte hazır saati silinir.

**"Tükendi" kendi ucundan değişir (`PUT /menu/items/:id/availability`, Sahip, Yönetici, Mutfak).** Genel `PATCH` ucunu Mutfak'a açıp alan bazında yasak koymak, her yeni alanda yetkiyi unutma riski taşırdı. `PUT` çünkü istek tek bir değeri baştan yazar; iki kez gelse de sonuç aynı.

**Mutfak ekranı fişleri sütunlara dizerken gerçek yükseklikleri ölçer.** Prototip satır yüksekliklerini sabit sayılarla tahmin ediyordu; gerçek veride uzun bir seçenek iki satıra kayınca tahmin tutmaz ve sütunun altındaki yemek ekrandan taşar. Ekran aynı parçaları görünmeyen bir katmanda sütun genişliğinde çizer, `useLayoutEffect` ile ekrana çizilmeden önce ölçer; dizme (`model/columns.ts`) bu ölçülerle çalışan saf bir fonksiyondur ve birim testlidir. Elenen: CSS çok sütunlu düzen (`column-fill`), "Masa 12, devamı" başlığını ve "+N sütun" sayısını veremiyor.

**Bölüm ekranında son açık satıra dokunmak fişi bitirmekle aynıdır** ve "Geri al" bildirimi çıkar. Aksi hâlde fiş sessizce ekrandan kalkıyordu.

**Pas'ta fişi bitirmek yalnızca hazır ürünleri servis eder;** hazır olmayanlar fişte kalır. Başlangıçlar ana yemeği beklemeden çıkabilir. Pas'ta "Son biten" yoktur, çünkü servis edildi geri alınamaz; yalnızca 6 saniyelik "Geri al" vardır.

**Dokunuş ekranda hemen görünür, istek arkadan gider** (iyimser). Başarısız olursa satır sunucudaki hâline döner ve hata gösterilir. Mutfakta beklemek, iki kez dokunmaya yol açar.

**Zil ses dosyası değil, Web Audio ile üretilen iki kısa notadır** ve yalnızca o ekranın daha önce göstermediği bir fiş gelince çalar; ekran değiştirmek çaldırmaz. Tarayıcı sesi bir dokunuştan sonra açtığı için ekran "Başlat" ile açılır; aynı dokunuş Wake Lock'u da ister.

**Hangi ekran olduğu cihazda saklanır, adres ondan üstündür** (`/kitchen?ekran=sicak|soguk|bar|pas`). Her tablet bir kez ayarlanır; istenirse tablete doğrudan adres verilir.

### Mutfak tableti girişi (cihaz)

**Tek kullanımlık eşleştirme kodu.** Sahip ya da müdür panelde kod alır (8 rakam, 10 dakika, tek kullanım), tablette yazılır; tablet kendi cihaz oturumunu alır. Elenen: restorana sabit PIN (bütün mutfakta paylaşılır, tahminle kırılabilir, tek tablet kapatılamaz) ve panelden QR okutma (kamera izni, aynı güvenlik için daha çok iş). Kodun yalnızca SHA-256 özeti saklanır; kullanım koşullu `updateMany` ile tek seferde işaretlenir, aynı kodu yazan iki tabletten biri geçer. Restoran başına en fazla 5 açık kod.

**Cihaz token'ı, kişiyle karışmaz.** Erişim token'ında `type: "device"`, `sub` cihazın kimliği, rol `KITCHEN`; mevcut `RolesGuard` olduğu gibi çalışır. Cihaz yalnızca `@DeviceAllowed()` olan uçlara girer (mutfak fişleri, menü okuma, ürün durumu, tükendi, anlık bağlantı, olaylar); işaretsiz uçta 403. Yeni bir uç böylece tabletlere kapalı başlar. `@CurrentUser()` cihazı reddeder, cihaza açık uçlar `@CurrentActor()` okur: cihaz kimliği hiçbir yerde kullanıcı kimliği (adisyonu açan, ödemeyi alan) yerine geçemez. Anlık bağlantı biletinde `userId` yerine `actorType` + `actorId`.

**Ayrı yenileme çerezi ve ayrı uç.** Erişim çerezi ortak, yenileme çerezi ayrı (`device_token`, yalnızca `/api/auth`'a gider); aynı tarayıcıda kişi giriş yapınca tabletin eşleşmesi bozulmaz. Yenileme `POST /auth/device/refresh` (her seferinde yeni anahtar, 90 gün kayan ömür); mevcut `/auth/refresh`'e katılmadı, çünkü o uç kullanıcı profili döndürür ve iki yanıtı tek uca koymak sözleşmeyi bulandırırdı. Cihaz tablosu bir anahtarı satırın içinde tutar; kod kullanma ve yenileme restoran henüz bilinmediği için `SystemPrismaService` ile, geri kalan her şey `forTenant` ile. `Device` ve `DevicePairing` RLS'li.

**Web'de oturum sırası: önce kişi, sonra tablet.** Sessiz yenileme (`/api/auth/renew`) ve tarayıcıdaki `apiFetch` önce kişinin yenileme çerezini, olmazsa tabletinkini dener (tarayıcı httpOnly çerezleri göremediği için ikisini sırayla dener). Mutfak sayfası (`requireKitchenSession`) aynı sırayla kişiyi ya da tableti kabul eder; ikisi de yoksa `/kitchen/bagla`. `getSession` cihaz token'ından gelen 403'ü "kişi oturumu yok" sayar, böylece tablet panele girmeye çalışınca giriş sayfası açılır. Hesabı açık bir tablette kod yazılırsa o kişinin oturumu kapatılır; yoksa 15 dakika sonra kişinin oturumu tabletin yerine geçerdi.

**Tablet tarafı koyu mutfak görünümünde.** `/kitchen/bagla` tek alan: 8 rakam, "4821 7730" diye gruplanır, son rakamda kendiliğinden gönderilir. Panelde ayrı "Tabletler" sayfası (yalnızca sahip ve müdür; panel standardı: başlık, 4 kart, tablo, satırda özet). Elenen: Ayarlar sayfası başlatmak (tek bölümlük bir sayfa olurdu) ve yönetimi mutfak ekranına gömmek. "Tablet bağla" penceresi kod ekrandayken listeyi okur ve tablet bağlanınca kendiliğinden "Tablet bağlandı"ya geçer. Tabletin kendisinde "Bu tableti çıkar" yalnızca başlangıç perdesinde ve iki adımlı (servis sırasında yanlışlıkla basılmasın). `DataTable`'ın filtresi isteğe bağlı oldu (kısa listede filtre düğmesi yok).

## İstek sınırlama

**Kendi guard'ımız, Redis'te sabit pencere.** Uç başına `@RateLimit({ name, limit, windowSec, key })`; global guard sayacı Redis'te tek bir Lua betiğiyle artırır (`INCR`, ilk istekte `PEXPIRE`), böylece sayma ve süre koyma bölünemez. Elenen: `@nestjs/throttler` + topluluk Redis deposu (anahtarı uç başına e-posta ya da misafir oturumu yapmak için iki pakete de ek kod gerekiyordu, yeni bağımlılık) ve kayan pencere (pencere sınırında iki kata kadar istek geçmesini önler ama her istekte sıralı küme işi; bu uçlar için sabit pencere yeterli).

**Mümkünse kimliğe bağlı sınır, IP yalnızca kimlik yokken.** Giriş e-posta başına, sipariş ve canlı bağlantı bileti misafir oturumu başına sayılır; bunlar sahte başlıkla atlatılamaz. Kayıt, misafir oturumu açma ve okuma uçları IP başına sayılır. Bir restoranın bütün misafirleri aynı Wi-Fi'dan (tek IP) gelebileceği için IP sınırları cömerttir.

**Gerçek IP imzalı başlıkla gelir.** Tarayıcı API'ye Vercel üzerinden gider; Vercel ve Railway'in `X-Forwarded-For` davranışı belgelerde net değil, API büyük ihtimalle Vercel'in IP'sini görür (o zaman herkes tek kişi sayılırdı). Web'in `proxy.ts`'i her `/api` isteğine istemcinin IP'sini (`x-masa-client-ip`) ve iki sunucunun bildiği `PROXY_SECRET`'ı ekler; API IP'ye yalnızca anahtar doğruysa (sabit süreli karşılaştırma) güvenir. Doğrudan Railway'e gelen istek anahtarsızdır ve bağlantının kendi adresiyle sayılır. Aynı başlıkları web sunucusunun kendi çağrıları da gönderir (sunucuda çizilen misafir menüsü, `serverApiFetch`, `/api/auth/renew`); yoksa bütün misafirler web sunucusunun tek IP'si sayılır ve bir restoranın kalabalığı herkesi engellerdi. Proxy, tarayıcının aynı adla gönderdiği başlıkları önce siler. Elenen: platform başlığına güvenmek (sahtelenebilir ya da herkesi tek IP yapar) ve hiç IP sınırı koymamak (kayıt ve oturum açma korumasız kalırdı).

**Redis yoksa istek geçer** (uyarı kaydıyla). Sağlık kontrolü kararıyla aynı: Redis düşünce sipariş akışı durmamalı. Sınır aşılınca 429, `Retry-After` başlığı ve Türkçe mesaj döner.

**Formlar 429'da API'nin mesajını gösterir** ("… sonra tekrar deneyin"); önce genel "Bir şeyler ters gitti" çıkıyordu.

## Parola sıfırlama

**Hesap var mı belli edilmez.** `POST /auth/password/forgot` her zaman 204 döner; e-posta yanıttan sonra arka planda gönderilir, böylece ne yanıt ne süresi bir yabancıya hangi e-postaların kayıtlı olduğunu söyler. Sayfa da aynı metni gösterir ("… adresine bağlı bir hesap varsa"). Elenen: "Bu e-postayla hesap yok" demek (daha yardımcı ama kayıtlı e-postaları listelemeye yarar).

**Anahtar tek kullanımlık, 30 dakikalık ve özeti saklanır.** 32 rastgele bayt; veritabanında yalnızca SHA-256 özeti durur (sızıntı çalışan bağlantı vermez). Yeni istek eski bağlantıları geçersiz kılar. Kullanım, kontrolle aynı `UPDATE ... WHERE usedAt IS NULL AND expiresAt > now()` ile işaretlenir; iki sekme aynı bağlantıyı aynı anda gönderse yalnızca biri geçer. Parola değişince kullanıcının bütün yenileme anahtarları iptal edilir (her cihazdan çıkış). Elenen: imzalı JWT bağlantısı (tabloya gerek yok ama tek kullanımlık yapılamaz ve geri alınamaz).

**Bağlantı `#` ile:** `/reset-password#<anahtar>`. Tarayıcı `#`'dan sonrasını sunucuya göndermez; anahtar Vercel/Railway kayıtlarına ve `Referer`'a düşmez. Sayfa anahtarı okuyunca adres çubuğundan siler. Elenen: `?token=` (en yaygın yol, ama sunucu kayıtlarında kalır).

**`PasswordResetToken` restorana bağlı değil** (kullanıcı gibi küresel; kural istisnası). RLS politikası yerine `masa_app` rolünün tabloya erişimi tamamen kaldırıldı (`REVOKE ALL`); yalnızca `masa_system` kullanır, RLS testinde denetlenir.

**E-posta port/adapter ile, paket eklemeden.** `Mailer` portu; yerelde Mailpit (docker compose, `http://localhost:8025`, HTTP API'si), canlıda Resend (HTTP API, `Idempotency-Key` ile tekrar denenen gönderim bir kez ulaşır), testte bellek. İkisi de düz `fetch`. Canlıda `MAIL_DRIVER=resend` ve `https` ile başlayan `WEB_URL` zorunlu; yoksa API açılmaz (yerel adrese giden bağlantılar gönderilmesin). Elenen: SMTP + `nodemailer` (yeni bağımlılık; Resend'in HTTP API'si daha basit) ve Resend SDK'sı.

**Sınırlar:** istek IP başına saatte 10, e-posta başına saatte 3 (birinin kutusunu doldurmayı önler); sıfırlama IP başına saatte 20. Sıfırlamadan sonra kullanıcı otomatik giriş yapmaz, giriş sayfasına "Parolan yenilendi" notuyla gider. Arayüz dili "şifre" değil "parola" (giriş formuyla aynı).

## Kasa

**Tasarım: tek hesap, ödemeler sırayla** (prototip `docs/prototypes/kasa`). Üç yön denendi: Sıra (tek liste, ödeyenin ürünleri seçilir), Kişiler (kişi sütunlarına sürükle-bırak), Fiş (adisyon + tuş takımı). Sıra seçildi: Türkiye'de kasada en sık iki durumu ("ben şunları ödüyorum" ve "kalanı üçe bölelim") tek ekranda çözüyor ve tablete sığıyor. Elenen: Kişiler (görsel ama 6 kişide sütunlar ekrana sığmıyor, sürüklemek kalabalık kasada yavaş ve hataya açık) ve yalnız Fiş (en hızlısı ama paylaşılan tabağı bölemiyor). Fiş'in tuş takımı ("Tutar yaz"), nakitte alınan para ve para üstü, KDV dökümü Sıra'ya eklendi.

**Seçim artı/eksi ile değil, doğrudan dokunarak.** Satıra dokunmak satırın kalanını seçer; çok porsiyonlu satırda her porsiyon bir kare. Paylaşılan tabak "Paylaş" ile 2–4 parçaya bölünür ve parçalar satırda kalır (sıradaki kişi diğer yarıyı görür). İlk sürümdeki "dokundukça bir porsiyon ekle, eksiyle azalt" kullanışsız bulundu.

**Kart tek dokunuş + "Geri al".** Ödeme onayı istemek yerine birkaç saniyelik geri alma (mutfak ekranındaki gibi); bitiş ekranında "Son ödemeyi geri al" da var.

**Renkler tek anlam taşır:** patlıcan seçili, yeşil ödendi, turuncu dikkat (hesap istedi, yeni sipariş, hesap değişti), mavi kart, altın sarısı nakit. Tonlar panelin grafik renklerinden. Tek tonlu ilk sürüm "görünür değil" bulundu.

**Hesap değişirse** (kasiyer bakarken masa sipariş verirse) yeni satırlar turuncuyla vurgulanır, eski ve yeni kalan gösterilir, seçim korunur, eşit paylar yeniden bölünür. API tarafında bunun karşılığı adisyon sürümüdür (iyimser kilit): eski sürüme yapılan ödeme 409 alır.

### Kasa API'si

**Ayrı `billing` modülü; adisyona `ordering`'in açtığı `CheckLedger` ile ulaşır.** Ödeme tablolarının (`Payment`, `PaymentAllocation`) sahibi `billing`. Adisyonu kilitleme, satırlarını okuma, sürümünü artırma ve kapatma `ordering`'in dışa açtığı tek serviste; hepsi çağıranın transaction'ında çalışır, böylece ödeme ve adisyondaki değişiklik birlikte yazılır ya da hiç yazılmaz. Bağımlılık tek yönlü: billing → ordering. Elenen: billing'in `Check`/`OrderItem` tablolarını doğrudan okuması (modül sınırı kuralını bozar) ve ödemeyi `ordering`'in içine koymak (sipariş modülü şişer, iki alan birbirine karışır). `POST /checks/:id/close` bu yüzden billing'e taşındı: "kalan sıfır" kuralını o bilir; "servis edilmemiş ürün yok" kuralı `ordering`'de kalır (`assertAllServed`) ve önce o sorulur, çünkü servis edilmeyen ürün iptal edilip hesabı değiştirebilir.

**Adisyon sürümü (iyimser kilit) + satır kilidi.** `Check.version`; tutarı değiştiren her şey artırır: sipariş onayı, kabul edilmiş telefonun doğrudan adisyona giren siparişi, ürün iptali, ödeme, ödemenin geri alınması. Ödeme isteği ekranın gördüğü sürümü taşır, uyuşmazsa 409 ("Hesap bu arada değişti"). Ayrıca ödeme adisyonu `FOR UPDATE` ile kilitler: aynı anda gelen iki ödeme sıraya girer, ikincisi sürüm farkıyla reddedilir (e2e'de denendi). Elenen: yalnız satır kilidi (kasiyer artık geçerli olmayan bir toplamı görerek ödeme alabilirdi) ve yalnız sürüm (kontrol ile yazma arasında yarış kalırdı). Testler, doğrudan adisyona giren siparişin sürümü artırmadığını yakaladı; düzeltildi.

**Karışık ödeme kuralı.** Ürüne bağlı (allocation) ve tutar olarak ödeme aynı hesapta karışabilir. Kurallar: hiçbir ödeme masanın kalanını aşamaz, bir satıra düşen para o satırın kalanını aşamaz, ürüne göre ödemede tutar seçilen ürünlerin toplamına eşit olmalı, tutar ödemesi hiçbir satıra bağlanmaz. Böylece "÷ 3, sonra bu burger benim" tutarlı kalır. Pay (½, ⅓…) `parts`/`count` olarak saklanır; bir payın tutarı porsiyonun eşit parçalarından biridir (aralarında en çok 1 kuruş fark: `splitKurus`). Kurallar saf TS'te (`billing/domain/bill.ts`), veritabanısız test edilir; veritabanında CHECK kısıtları ikinci savunma.

**Geri alma = işaretleme, silme yok.** `voidedAt`/`voidedById`; geri alınan ödeme listede kalır (iz). Yalnızca masa açıkken; kapandıktan sonra para kasadan çıkmıştır, o iadedir (ayrı iş).

**İdempotent ödeme.** `Idempotency-Key` başlığı (sipariş gönderimiyle aynı kalıp), `(checkId, idempotencyKey)` benzersiz. Aynı anahtar tekrar gelirse ilk ödemenin cevabı döner; bu kontrol sürüm kontrolünden önce yapılır, çünkü ilk ödeme sürümü zaten artırmıştır. Aynı anahtar farklı tutar/yöntemle gelirse 409.

**Yetki: OWNER, MANAGER, CASHIER** (`PAYMENT_TAKERS`, masa kapatanlarla aynı). Hesap para gösterdiği için garson ve mutfak göremez. Garsonun ödeme alması garson uygulamasıyla düşünülecek.

**Olaylar ince:** `PAYMENT_RECORDED`, `PAYMENT_VOIDED` yalnızca `checkId`/`paymentId` taşır; ekran güncel hesabı API'den ister.

### Kasa ekranı (web)

**Prototipten taşındı, düzen panel kabuğuna uyarlandı.** `/dashboard/billing` (`_pages/billing`), kenar çubuğunda "Kasa", yalnızca `PAYMENT_TAKERS` rollerine görünür (`DashboardNav` artık rolü alır; sayfa ve API zaten reddeder, bağlantıyı göstermemek yalnızca kafa karışıklığını önler). Prototipte kenar çubuğu yoktu: 1366 px'te kenar çubuğu + masa sütunu + ödeme paneli hesaba ~450 px bırakıyordu. Bu yüzden masa sütunu yalnızca 2xl'de (≥1536 px) var, altında masalar hesabın üstünde yatay şerit; porsiyon kareleri xl'nin altında ürün adının altına iner. Ödeme paneli yapışkan: uzun hesapta ödeme düğmeleri görünür kalır.

**Kareler sunucudan yeniden kurulur** (`model/portions.ts`). API satır başına neyin ödendiğini (`paid: {parts, count}`) verir; ekran kareleri ve yarımları bundan çizer, kasiyerin henüz ödenmemiş "Paylaş" bölmeleri yalnızca tarayıcıda tutulur. Ödenen parçalar porsiyonun büyük (bir kuruş fazla) paylarını alır, böylece açık karelerin toplamı satırın kalanına eşit çıkar. Elenen: bölmeleri sunucuda saklamak (ödenmemiş bir niyet için tablo ve olay gerekirdi; kasiyerden kasiyere taşınması gerekmiyor).

**Ödeme taslağı saf fonksiyon** (`model/payment.ts`): seçili kareler → `allocations`; seçim yoksa tamamı, eşit pay ya da yazılan tutar. Seçilenler masanın kalanını aşarsa (önceki tutar ödemeleri satıra bağlı değil) ödeme kalan kadar tutar olarak alınır; API'nin karışık ödeme kuralıyla aynı.

**Masa başına durum, `key={checkId}`.** Seçim, bölmeler, eşit bölme planı, nakit adımı ve "Geri al" `BillDesk` bileşeninde; başka masa seçilince bileşen yeniden kurulur, elle sıfırlama yok. Reddedilen ödemede (sürüm çakışması) seçim korunur, ekrandaki hesap yenisiyle değişir.

**"Hesap değişti" uyarısı**: kendi işlemlerimizin cevabı doğrudan ekrana konur; bu yüzden yenilemede gelen daha yeni sürüm başkasınındır (yeni sipariş, başka kasadan ödeme). Uyarı yeni satırları ve eski/yeni kalanı söyler; yeni satırlar bir kez turuncu yanar.

**Ödeme anahtarı** istemcide masa + gövde başına tutulur; sunucu bir cevap verdiyse (kabul ya da ret) atılır, yalnız ağ hatasında aynı anahtarla tekrar denenir.

**Siparişler panelinde "Kapat" yerine "Kasada aç"** (`/dashboard/billing?check=<id>`): masa kapatmak artık ödeme ister; kapatmayı tek yerde (kasada) tutmak iki farklı kapatma akışından daha anlaşılır. Bağlantı `Link` + `buttonVariants` ile: Base UI `Button`'ı `render` ile bağlantıya çevirince `role="button"` kalıyordu.

**Tarayıcı testinde bulunan hata**: masa seçerken başlayan yenileme eski masanın cevabıyla yeni seçimi eziyordu. Ekrandaki hesap artık state ile aynı anda bir ref'e yazılıyor (`show()`), yenileme cevabı geldiğinde masa değişmişse atılıyor.

### Masalar ve salon planı (API)

**Bölüm (`Area`) ayrı tablo, masa bölüme isteğe bağlı bağlı.** "Salon", "Bahçe" gibi her bölümün kendi planı var. Masanın `areaId`'si boş olabilir: yeni masa plansız başlar, sonra yerleştirilir. Bileşik yabancı anahtar (`areaId`, `restaurantId`), bir masanın başka restoranın bölümüne bağlanmasını veritabanında engelliyor. Bölümler silinmez, arşivlenir; içinde masa varken arşivlenemez (kategoride ürün varken olduğu gibi).

**Konum ızgara hücresi olarak (24 × 16), piksel değil.** `x`, `y`, `w`, `h` tam sayı hücre; şekil `RECT` ya da `ROUND`. Elenen: serbest piksel (farklı ekran boyutlarında kayar, hizalama zor) ve yüzde (hizalama ve çakışma hesabı ondalıkla uğraşır). Döndürme yerine genişlik/yükseklik: uzun masa 4 × 2 hücredir. Izgara boyutu `@repo/shared/floor`'da (`GRID_COLUMNS`, `GRID_ROWS`, `MAX_TABLE_CELLS`) ve migration'daki CHECK kısıtlarında; ikisi birlikte değişmeli.

**Çakışma iki yerde engelleniyor.** (1) Saf domain fonksiyonu `floor/domain/layout.ts` (veritabanısız test edilir, kullanıcıya anlaşılır 400 mesajı verir). (2) Veritabanında exclusion constraint: `EXCLUDE USING gist ("areaId" WITH =, int4range(x, x+w) WITH &&, int4range(y, y+h) WITH &&)`. Yarı açık aralıklar sayesinde kenarı değen masalar çakışmış sayılmaz. `DEFERRABLE INITIALLY DEFERRED`: iki masanın yerini değiştiren kayıt, işlemin ortasında değil sonunda denetlenir. `btree_gist` uzantısı uuid eşitliği için gerekli (güvenilir uzantı, sahip rol kurabiliyor). Elenen: yalnız uygulama kontrolü (iki eşzamanlı kayıt ya da bir hata çakışan plan yazabilirdi).

**Plan bölüm bölüm, tamamı birden kaydedilir** (`PUT /floor/areas/:id/layout`). Listede olmayan masa plandan çıkar ama bölümün listesinde kalır; başka bölümden gelen masa bu bölüme taşınır. Kayıt önce bölüm satırını `FOR UPDATE` ile kilitler: aynı bölümü aynı anda kaydeden iki kişi sırayla çalışır ve çakışma kontrolü her zaman son durumu görür. Elenen: masa başına tek tek konum güncellemesi (sürükleme sırasında ara durumlar çakışabilir, istek sayısı artar).

**"Masa kullanımda" kontrolü tersine çevrilmiş bağımlılıkla.** Açık adisyonu olan masa arşivlenemez, ama `floor` `Check` tablosunu okuyamaz (modül sınırı) ve `ordering`'i içe aktaramaz (`ordering` zaten `floor`'a bağlı; döngü olurdu). Çözüm: `floor` bir `TableUsage` kayıt noktası sunar; `ordering` açılışta (`onModuleInit`) kendi kontrolünü kaydeder ve kontrol arşivleme işleminin içinde çalışır. Elenen: `forwardRef` ile döngüsel modül (sınırı bulanıklaştırır) ve olayla haber verme (arşivlemeyi önceden reddedemez).

**QR kodları plan cevabında yok.** `GET /floor` her personele açık (garson uygulaması planı kullanacak), kodlar ayrı uçta (`GET /floor/codes`) ve yalnızca `FLOOR_EDITORS` (OWNER, MANAGER) için, çünkü kodu bilen o masadan sipariş verebilir. `POST /floor/tables/:id/code` kodu yeniler; eski QR hemen çalışmaz olur.

### Salon planı ekranı (tasarım)

**Seçilen yön: C, "Canlı plan".** Prototip `docs/prototypes/salon`. Üç yön denendi: A Tuval (sürükle, köşeden büyüt, plansız masalar rafta), B Yerleştir (sürükleme yok: masaya, sonra yere dokun; boyut hazır kalıplardan), C Canlı plan (önce salonun şimdiki hali, "Düzenle" ile düzenleme). C seçildi: plan yalnızca kurulumda değil, servis sırasında her gün açılan ekran olur; düzenleme aynı ekranda bir anahtarla gelir.

**C'ye katılanlar:** düzenleme açıkken masaüstünde A'nın sürüklemesi ve köşe tutamacı, dokunmatik ekranda B'nin "dokun, sonra yere dokun" yerleştirmesi (dolu yere dokununca en yakın boş yer), boyut için hazır kalıplar ("4'lük kare", "8'lik uzun"). Ayar düğmeleri doğrudan dokunuşlu seçenekler; artı/eksi (stepper) yok (kasa turundaki ders).

**Görünüm:** masalar kuşbakışı, sandalye sayısı = kişi sayısı; sandalyeler kenarlara uzunluklarına göre dağıtılır (en büyük kalan yöntemi), yuvarlak masada çevreye eşit aralıkla. Izgara noktaları yalnızca düzenlemede görünür. Durum renkleri kasa ekranıyla aynı anlamda: patlıcan dolu/seçili, turuncu onay bekleyen sipariş, yeşil hepsi ödendi; düzenleme açıkken durum renkleri kapanır, böylece seçili masa karışmaz.

**Kayıt:** her değişiklik hemen kaydedilir (bölümün planı `PUT /floor/areas/:id/layout`), birkaç saniye "Geri al" çıkar. Elenen: ayrı "Kaydet" düğmesi (unutulursa değişiklik kaybolur, iki kişi aynı anda düzenlerken eski plan üzerine yazılır).

**QR baskısı:** tarayıcının yazdırma özelliğiyle A4'e sayfada 6 kart (seçili masa, bölüm ya da bütün masalar). Ayrı PDF paketi yok.

### Salon planı ekranı (web, ilk parça)

**Canlı durum yeni bir uç olmadan, mevcut üç cevaptan.** Plan `/floor`'dan, kim oturuyor ve kim bekliyor `/orders`'tan, hesap `/bills`'ten geliyor; birleştirme saf bir fonksiyonda (`_pages/floor/model/table-status.ts`, testli). Hesabı yalnızca para görebilen roller (`PAYMENT_TAKERS`) ister; garson ve mutfak dolu/boş/bekliyor görür ama tutarı görmez. Elenen: `ordering`'de masa başına özet ucu (bugün gereksiz bir sözleşme olurdu; büyük restoranda gerekirse açık işlerde).

**Durum öncelik sırası:** onay bekleyen sipariş (turuncu) > hepsi ödendi (yeşil, tutar > 0 ve kalan 0) > açık (patlıcan) > boş. Henüz adisyonu olmayan masaya telefondan gelen sipariş de "bekliyor" sayılır: biri ilgilenmeli.

**QR baskısı ayrı bir sayfa** (`/dashboard/floor/qr?bolum=…|masa=…`), sunucuda çizilir. QR `uqr` ile (bağımlılığı yok, MIT) `boolean[][]` olarak üretilip tek bir SVG yolu olarak çizilir; HTML enjekte edilmez. Hata düzeltme M (%15): çizilmiş ya da lekelenmiş kartta da okunur. Yazdırırken panel kabuğu `print:hidden` ile gizlenir. Elenen: `qrcode` paketi (daha büyük, bağımlılıklı), PDF paketi (tarayıcının yazdırması A4 için yetiyor), istemcide pencere içinde baskı (kabukla birlikte basılırdı). Kart adresi `/m/<slug>/<kod>`; slug için `GET /floor/codes` cevabına `slug` eklendi, sitenin dış adresi isteğin `Host` başlığından alınır.

**Telefonda süre etiketleri gizli:** plan dar olunca (container query, 576 px altı) etiketler masa numaralarını örtüyordu; renk durumu söyler, dokununca açılan panel ayrıntıyı.

### Salon planı düzenleme (web)

**Bölümün planı bütün olarak kaydedilir.** Her taşıma, büyütme ya da hazır boyut, o bölümün tüm masalarını `PUT /floor/areas/:id/layout` ile gönderir; çakışma kuralı sunucuda tek yerde (`domain/layout.ts` + veritabanındaki `Table_no_overlap`). Masa başka bölüme ya da raftan plana geçerse iki bölüm de kaydedilir. Elenen: masa başına `PATCH x/y` (iki masa yer değiştirirken arada çakışan bir an olur, ara durum reddedilirdi).

**Önce ekranda, sonra sunucuda (iyimser).** Değişiklik hemen uygulanır, kayıtlar tek sıralı kuyrukta gider; hata olursa mesaj çıkar ve plan sunucudan yeniden okunur. Kayıt sürerken gelen canlı yenileme eski planı geri getirmesin diye `useLiveFloor` düzenleme sayacı tutar; sayaç değiştiyse yenilemenin cevabı atılır. Aynı anda iki kişi düzenlerse son kaydeden kazanır (bilinen sınır, açık işlerde).

**Geri al, değişiklikten önceki masaların kopyasıdır.** Geri almak aynı kayıt yolunu ters yönde çalıştırır (yeni bir değişiklik gibi). Yalnızca yer, boyut, şekil, kişi ve ad geri alınır; masa/bölüm ekleme, kaldırma ve kod yenileme geri alınmaz, bunlar sunucunun cevabıyla gösterilir. Geri alınamayanlar iki adımlı onay ister (kod yenilemede "eski QR çalışmaz olur").

**Fare sürükler, parmak dokunur.** Fare ve kalemle sürükleme ve köşe tutamacı; dokunmatikte sürükleme yok (sayfa kaydırmayla çakışırdı), masaya sonra boş yere dokunulur, dolu yere dokununca en yakın boş yere gider (`nearestFit`). Ok tuşları seçili masayı bir hücre taşır. Bırakılamayan yerde masa titreyip geri döner.

**`buttonVariants` sınıfları birleştirir.** Düğme gibi görünen bağlantılarda (`Link`) ana sınıftaki `border-transparent` ile türün çerçevesi birlikte kalıyordu ve çerçeve görünmüyordu; `buttonVariants` artık `cn` ile birleştirilmiş sınıf döner (Button'ın kendisi gibi).

### Garson çağırma

**İki sebep, tek çağrı.** Misafir "Garson" ya da "Hesap" der (`WaiterCallReason`: `WAITER`, `BILL`). Bir masada aynı anda yalnızca bir açık çağrı olur. Bunu veritabanı sağlar: `resolvedAt IS NULL` koşullu tekil indeks (`WaiterCall_one_open_per_table`) ve tek bir `INSERT ... ON CONFLICT DO UPDATE`. İki telefon aynı anda bassa da ikinci istek ilkini günceller. Hesap isteği garson çağrısını yükseltir, tersi olmaz. Elenen: önce bak sonra ekle (iki istek arasında yarış, çift çağrı), satır kilidi (tek ifade yetiyor).

**Çağrı masanındır, telefonun değil.** Oturumu olan her telefon çağırabilir ve herhangi biri "Vazgeç" diyebilir; masadaki her telefon aynı çağrıyı görür. Henüz onaylanmamış telefon da çağırabilir, çünkü ilk sipariş de onay bekler ve misafir garsona ulaşabilmeli. Oturumu olmayan (yalnızca menüye bakan) telefon çağıramaz ve çağrıyı görmez. Kötüye kullanıma karşı telefon başına dakikada 6, IP başına 120 istek sınırı.

**`ordering` modülünde.** Çağrı masaya ve misafir oturumuna bağlı; ikisi de `ordering`'in. Masa kapanınca (`CheckLedger.close`) açık çağrı aynı işlemde kapanır; ayrı olay yok, `CHECK_CLOSED` ekranları zaten yeniler. Elenen: ayrı `service` modülü (oturuma ulaşmak için `ordering`'in iç servisini dışa açmak gerekirdi).

**"Gittim" iki kez basılabilir.** Kapatma koşullu güncellemedir (`resolvedAt IS NULL`); iki garson aynı anda basarsa çağrı bir kez kapanır, `WAITER_CALL_RESOLVED` bir kez yazılır, ikisi de 204 alır. Kim kapattı `resolvedById`'de; ileride ortalama yanıt süresi raporu için.

**Kim görür:** `WAITER_CALL_HANDLERS` (OWNER, MANAGER, WAITER, CASHIER). Mutfak görmez: mutfak tableti salona çıkmaz.

**Ekranlar.** Misafir: başlığın sağında iki küçük düğme; tek dokunuş çağırır (yanlışlıkla gelen garson, ulaşılamayan garsondan ucuzdur), yerine "Garson çağrıldı · Vazgeç" gelir. Çağrı açıkken başlıkta yalnızca bu durum kalır, restoran adı kesilmesin diye; o sırada hesap istemek ekrandan yapılmaz, gelen garsona söylenir (API yine kabul eder). Çağrı açıkken telefon canlı bağlantıda kalır. Panel: her sayfada başlığın altında turuncu şerit (en uzun bekleyen solda, dakika, "Gittim"), salon planında masanın köşesinde zil, masa özetinde "Gittim". Turuncu panelde zaten "biri ilgilenmeli" demek; yeni renk eklenmedi.

**Tek liste, tek bağlantı.** Çağrılar panel kabuğundaki bir sağlayıcıda (`features/waiter-calls`, `WaiterCallsProvider`) tutulur; şerit ve salon planı aynı listeyi okur. "Gittim" iyimserdir: çağrı hemen kaybolur, sunucu reddederse geri gelir ve mesaj çıkar.

### Sipariş notu

**Not satıra yazılır, siparişin tamamına değil.** Mutfak "burger soğansız" diye okur; siparişe tek not ("biri soğansız") hangi tabağın olduğunu belirsiz bırakır. Elenen: sipariş başına not (gerekirse ayrıca eklenir), hazır not etiketleri ("Acısız", "Sos ayrı"; yapılandırılmış seçimler zaten seçenek gruplarıyla yapılıyor, not geri kalan her şey için).

**Misafir notu Listem'de yazar.** Her satırın altında "Not ekle"; alan dokununca açılır, alandan çıkınca ya da Enter'da kaydedilir, Escape eski notu korur. Ürün penceresinde değil, çünkü seçeneksiz ürünler tek dokunuşla listeye gider ve pencere hiç açılmaz. Notlu ve notsuz aynı ürün iki ayrı satırdır (satır anahtarında not var); not eşitlenirse satırlar birleşir. Eski kayıtlı listelerde not yok sayılır.

**Not fiyatı değiştirmez ve sunucuda temizlenir.** En çok 140 karakter (`MAX_NOTE_LENGTH`, sütun `VARCHAR(140)`). Satır sonları, sekmeler, görünmez ve yön değiştiren karakterler tek boşluğa iner (`cleanNote`); boş kalırsa not yok. Böylece not fişte tek satırdır ve yazı yönü hilesiyle başka bir şey gibi görünemez. Metin React ile kaçışlı yazıldığı için HTML olarak çalışmaz.

**Nerede görünür:** misafirin sipariş takibi (tırnak içinde), Siparişler panelinde satır özetinde ("Not: …"), mutfak fişinde ürün adının altında, seçeneklerden parlak ve italik (gözden kaçmaması gereken şey bu). Kasa fişinde ve "Toplam bekleyen" sayımında yok: aynı yemek notlu da olsa birlikte pişer ve sayılır.

### Masa kapanınca misafir ekranı

**Teşekkür ve tabaklar.** Adisyon kapanınca telefonda "Hesabınız kapandı / Afiyet olsun, yine bekleriz." ve sipariş takibindeki halkanın dolu hali, üstünde bu telefondan söylenen yemeklerin tabakları ("Bu telefondan: 2 Mercimek çorbası ve 1 Izgara köfte"). Fiyat yok: masa hesabı her türlü bölmüş olabilir, telefonun toplamı ödenenle karıştırılırdı. Elenen: yalnızca teşekkür (ne yenildiği görünmez), sipariş dökümü ve toplam (fişe benzer, mali belge değil).

**Ek tablo yok.** Durum yanıtında `closed`: telefonun bağlı olduğu adisyon (`GuestSession.checkId`) son 2 saatte kapandıysa ve telefonda yeni bir oturumun siparişi yoksa dolar. Yemekler o adisyonun bu telefondan onaylanmış, iptal edilmemiş satırlarıdır; aynı yemek birleşir. Masaya katılmamış telefon ve yalnızca menüye bakan görmez. Yeni sipariş verince kapanış biter.

**Bir kez gösterilir.** "Menüye dön" hangi kapanışın görüldüğünü telefonda saklar (`masa:closed:<slug>:<kod>` = kapanış zamanı); yenileyince tekrar gelmez. Saklama yasaksa (gizli sekme) sayfa açık kaldıkça hatırlanır.

**Masa açıkken telefon canlı bağlantıda.** Önceden bağlantı yalnızca yolda bir sipariş ya da açık çağrı varken açıktı; yemekler servis edilince kapanıyor, kapanış ancak ekrana tekrar bakılınca görünüyordu. Artık masaya katılmış telefon masa açık olduğu sürece bağlı (yoklama yedek, 30 sn).

### Raporlama (panelde gerçek satışlar)

**Sorgu servisleri, özet tablo yok.** `ordering` `SalesQuery`'yi (günlük satış, bugün, en çok satanlar, hazırlanma süresi), `billing` `PaymentsQuery`'yi (ödeme türleri) dışa açar; yeni `reporting` modülü bunları ve `tenancy`'den restoranın saat dilimini birleştirip `GET /reports/sales` ile tek cevapta verir. `reporting`'in kendi tablosu yok ve başka modülün tablosuna dokunmaz. Her zaman güncel; bu ölçekte sorgular milisaniyeler. Elenen: kapanışta aynı işlemde güncellenen özet tablo (ödeme iptali, geçmiş veri ve saat dilimi değişikliğinde yeniden hesap gerekir; şimdilik erken), outbox olaylarından beslenen tablo (güvenilir tüketici, yani BullMQ işçisi gerekir). Sorgular yavaşlarsa özet tablo yalnızca `reporting`'in içini değiştirir.

**Ciro tanımı.** Kapanan adisyonların onaylı siparişlerindeki iptal edilmemiş satırlar, KDV dahil, kapanış gününe yazılır. Açık masalar ciroya girmez, "Açık masa" kartında ayrıca görünür. Ödeme türleri ise alınan ödemelerden (iptaller hariç, nakitte para üstü dahil değil); bu yüzden toplamları açık masalardan alınmış ödemeler kadar farklı olabilir.

**Gün restoranın günü.** Prisma zamanları dilimsiz UTC saklıyor (`TIMESTAMP(3)`); sorgu önce UTC'ye sabitler, sonra `Restaurant.timezone`'a çevirir. 23:30'da kapanan masa o güne, 00:30'da kapanan ertesi güne yazılır (e2e ile denendi). Grafikler dünde biter (biten gün), bugün "Bugün" kartındadır. Boş günler sıfır olarak gelir (`generate_series`). Toplamlar SQL'de `bigint`.

**Hazırlanma süresi ortanca (medyan).** Onaydan hazıra; mutfakta "Hazır"a basmayı unutulan tek tabak ortalamayı saatlerce kaydırırdı, ortanca etkilenmez.

**En çok satanlar porsiyona göre**, eşitlikte ciroya göre; ürün adı en son siparişteki addır (menüde ad değişmiş olabilir).

**Yetki tek kaynaktan.** `SALES_VIEWERS` (OWNER, MANAGER) `@repo/shared/reporting`'te; API uçta, web `canSeeSales` ile aynı listeyi kullanır. Satış göremeyen rolün paneli raporu hiç istemez.

**Görsel.** Ödeme türü tek bölümlü çubuk, parçalar arası 2 px, her parça adı, yüzdesi (en büyük kalan yöntemiyle, toplamı hep 100), tutarı ve ödeme sayısıyla yazılı; renk tek başına bilgi taşımaz. Renkler kasanınki (kart mavi, nakit amber). Renk doğrulayıcısı kart mavisini doygunluk eşiğinin altında buldu (0,081, grafikte griye kaçıyordu); aynı açıklık ve tonda 0,1'e çıkarıldı, kasada da biraz canlandı. En çok satanlarda tek renkli oran çubuğu (renk "hangisi" değil "ne kadar" der, adı satır söyler). Örnek veri (`sample-sales.ts`) silindi.

### Demo verisinde geçmiş satış

**Seed son 60 günün kapanmış masalarını yazar** (`prisma/demo-history.ts`), böylece panel ilk açılışta dolu görünür. Gerçeğe benzesin diye: haftanın gününe göre masa sayısı (cuma/cumartesi kalabalık, pazartesi sakin), öğle ve akşam, her masa aynı anda tek oturuş, kişi başı ana yemek ve çoğunlukla içecek, paylaşılan başlangıç, bir kısmında 45 dakika sonra tatlı; hazırlanma süreleri istasyona göre (bar 2–6, soğuk 4–10, sıcak 10–22 dk). Ödemeler kartla, nakitle ya da bölünmüş; her porsiyon tam ödenmiş, nakitte para üstü 50 TL'ye yuvarlanır. Rastgelelik günün sırasından tohumlanır (mulberry32), aynı gün hep aynı çıkar. Satırlar menünün o anki ürünlerinden, tek işlemde `createMany` ile yazılır.

**Tekrar çalıştırılabilir.** Seed yalnızca kendi doldurmadığı günleri ekler; kendi adisyonlarını misafir oturumunun anahtar alanındaki `demo-history-` önekinden tanır (gerçek anahtar sha256 hex, bu öneki taşıyamaz). Önce "kapanmış masası olan günü atla" kuralı denendi; elle denenmiş tek bir masa o günü boş bırakıyordu. Elenen: geçmişi her seferinde silip yeniden yazmak (denemede kapanan gerçek masaları da silerdi), ayrı bir "demo mu" sütunu (yalnızca seed için şema değişikliği).

**Rapor sorguları bayat istatistiğe dayanıklı yazıldı.** Toplu yüklemeden hemen sonra Postgres tabloları neredeyse boş sanıyor ve iç içe döngü (nested loop) seçiyordu. Adisyon başına ilişkili alt sorgu (correlated subquery) yaklaşık 5 sn, adisyon başına toplamları gruplayıp birleştiren CTE ise dakikalarca sürdü: gruplanmış alt sorgu döngünün iç tarafına düştü ve her adisyon için yeniden hesaplandı. Şimdi: ciro `Check → Order → OrderItem` zincirinde tek birleştirme ve tek `GROUP BY` ile (her adım indeksle, `Order(restaurantId, checkId)` ve `OrderItem(restaurantId, orderId, …)`), gruplayan CTE'ler `MATERIALIZED` (bir kez hesaplanır). Hash/merge join kapatılıp zorlanan en kötü planda da RLS altında yaklaşık 8 bin tampon okuması. En çok satanlar da aynı zincirle, adisyondan başlayarak yazıldı: satırlardan başlayan hali CI'da 5 sn'lik işlem sınırını aştı (plan adisyonu dışta tutup "satır ⋈ sipariş" birleştirmesini her adisyon için baştan taradı; yerelde sıra zorlanınca 571 ms, 3,4 milyon satır eleme).

**İstatistik yine de gerekli.** Postgres birleştirme sırasını kendi seçer; yazılış sırası yalnızca doğal planı iyi yapar, kötü tahminde her şekli engellemez. Bu yüzden seed yüklemeden sonra `ANALYZE` çalıştırır (`pnpm db:seed` sahip rolle çalışır, işler). Testte seed `masa_system` ile çalışır ve bu rolün tabloları bakım (`MAINTAIN`) yetkisi yok; Postgres yalnızca uyarıp atlar. Seed testi bu yüzden yüklemeden sonra sahip bağlantıyla `ANALYZE` yapar (`analyzeDatabase`). Gerçek kullanımda satırlar tek tek gelir ve otomatik analiz yetişir. Elenen: `masa_system`'e `MAINTAIN` vermek (yalnızca test için API rolünün yetkisini genişletir).

**"Son 30 gün" her kartta aynı pencere: bugünden önceki 30 tam gün.** Önceden ciro grafiği dünde bitiyor, en çok satanlar ve ödeme türleri bugünü de sayıyordu; aynı başlık altında bir gün kayıktı (demo veride 28 bin TL fark). Bugün yalnızca "Bugün" kartında. Elenen: grafiğe bugünü katmak (son nokta yarım günle aşağı düşer, yanıltır). Hazırlanma süresi toplam değil, mutfağın hızı olduğu için bugünü kapsamaya devam eder.

