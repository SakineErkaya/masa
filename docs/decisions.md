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
