# Masa — restoran işletim sistemi

@AGENTS.md

## Proje

Restoranlar için gerçek zamanlı sipariş, mutfak ekranı (KDS), kasa ve ödeme platformu. Portfolyo projesi: amaç iş görüşmelerinde anlatılabilecek, canlıda çalışan, görsel olarak güçlü bir ürün.

Proje dokümanı (kapsam, mimari, veri modeli, takvim): https://claude.ai/artifact/Hko92YPgjXFkXXqJdXGfMj

## Çalışma şekli (önemli)

- Geliştirici Sakine; Next.js/React deneyimli, backend ve NestJS tarafını bu projede öğreniyor.
- Türkçe konuş. Kod, değişken adları ve commit mesajları İngilizce.
- Adım adım ilerle: her adımda ne yapılacağını ve **neden** yapıldığını kısaca açıkla, sonra uygula.
- Büyük kod bloklarını tek seferde yazma; küçük, gözden geçirilebilir parçalar halinde ilerle. Sakine'nin her satırı mülakatta açıklayabilmesi gerekiyor.
- Önemli mimari kararlarda alternatifleri ve seçilen yolun gerekçesini söyle.
- Her anlamlı adımdan sonra Conventional Commits ile commit öner (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). Commit'i Sakine onaylamadan atma.
- Her iş dört aşamada yürür ve aşamalar başlıkla gösterilir: **1. Planla** (hedef, değişecek dosyalar, kapsam dışı, riskler) → **2. Uygula** (küçük parçalar) → **3. İncele** (diff'i oku; doğruluk, güvenlik, CLAUDE.md kuralları) → **4. Test et** (typecheck, build, test, çalışan uygulamada doğrulama; sonucu dürüstçe raporla).
- **Kalıcı kayıt (her işte, hatırlatılmadan):** verilen her önemli kararı, gerekçesini ve elenen seçenekleri aynı gün `docs/decisions.md`'ye yaz. "Sonra yapılacak" denen her işi, bilinen her sınırı ve riski aynı gün `docs/open-work.md`'ye yaz; biteni sil. Yeni bir aşamaya başlarken `open-work.md`'yi oku. Depo herkese açık: iki dosyaya da kişisel bilgi, gizli anahtar yazma.
- Komut açıklamaları ve kullanıcıya sorular Türkçe.
- Git akışı: her iş kendi dalında (`feat/...`, `fix/...`, `ci/...`), PR ile `main`'e girer. `main` korumalı: doğrudan push yok (yöneticiler dahil), CI kontrolü (`Lint, type-check, build and test`) yeşil ve dal güncel olmalı, düz geçmiş (rebase/squash). PR'ı birleştirmeden önce Sakine'ye sor.
- Yeni paket pnpm `allowBuilds` onayı isterse önce `false` ile dene; hazır native ikiliyle çalışıyorsa izin verme (şu an yalnızca `prisma` ve `@prisma/engines` izinli).
- pnpm 1 günden yeni sürümleri kurmaz (`minimumReleaseAge`). `minimumReleaseAgeExclude`'a istisna ekleme; politikaya uyan bir önceki sürümü sabitle.
- shadcn bileşeni eklemek: `cd packages/ui && pnpm exec shadcn add <ad> -c ../../apps/web` (dosya `packages/ui/src/components`'e gider; CLI lockfile'da sabit).

## Teknoloji

- Monorepo: pnpm workspaces + Turborepo
- `apps/web`: Next.js (App Router) — müşteri QR menüsü, mutfak ekranı, kasa, yönetim paneli (rota grupları)
- `apps/api`: NestJS — REST + Socket.IO, BullMQ işçileri (henüz eklenmedi)
- `apps/waiter`: Expo / React Native garson uygulaması (sonra)
- `packages/shared`: Zod şemaları ve ortak tipler; `packages/ui`: tasarım sistemi (Tailwind v4 + shadcn/ui `base-nova` stili, Base UI temelli; token'lar `src/styles/globals.css`'te)
- PostgreSQL 18 + Prisma (RLS ile çok kiracılı yapı), Redis 8
- Ödeme: iyzico sandbox; dosyalar: Cloudflare R2
- Test: Vitest, Supertest, Playwright; CI: GitHub Actions
- Canlı: Vercel (web), Railway (API, Postgres, Redis)
- TypeScript: kökte ve web'de TS 7; `apps/api` **TS 6.0.3** kullanır (Nest CLI ve `emitDecoratorMetadata` TS 7 ile henüz çalışmıyor, TS 7.1 bekleniyor). API CommonJS'tir.
- Prisma **7.10.1**'e sabit (npm'deki `latest` etiketi yanlışlıkla 8.0.0-rc'yi gösteriyor). Driver adapter (`@prisma/adapter-pg`), client `moduleFormat = "cjs"` ile `apps/api/src/generated/prisma`'ya üretilir (gitignore'da). Üretimi Turbo'nun `db:generate` görevi yapar; `build`, `check-types`, `dev` buna bağlıdır.

## Mimari

**Backend: modüler monolit + seçici Clean Architecture**

- `apps/api/src/modules/<alan>/`: her iş alanı bir Nest modülü. Planlanan modüller: `identity`, `tenancy`, `menu`, `floor`, `ordering`, `kitchen`, `billing`, `realtime`, `reporting`, `health`.
- `apps/api/src/shared/`: alanlar arası altyapı (prisma, tenant bağlamı, event bus, config).
- `app.module.ts` sadece bileşim kökü (composition root); route sahibi değildir.
- Modül sınırı: bir modül başka modülün tablosuna Prisma ile doğrudan erişmez; onun `exports` ettiği servisi çağırır veya olayını dinler. (Tek `schema.prisma` olduğu için bu kural lint ile denetlenecek.)
- Zengin modüller (`ordering`, `billing`, `kitchen`): `domain/` (saf TS, DB'siz test edilir) → `application/` (use case) → `infrastructure/` (Prisma repo, outbox) → `presentation/` (controller, DTO). Outbox için repository'ler transaction bağlamı taşır.
- CRUD modüller (`menu`, `floor`, `tenancy`, `identity`): controller → service → Prisma; gereksiz repository/mapper yok.
- Dış sistemler (iyzico, e-Adisyon, LLM, R2) her zaman port/adapter arkasında; test ve demoda mock adapter.

**Frontend (`apps/web`): Feature-Sliced Design**

- Katmanlar `src/` altında: `app` → `pages` → `widgets` → `features` → `entities` → `shared`; importlar yalnızca aşağı doğru.
- Next.js `app/` klasörü sadece ince rota dosyaları; FSD `app`/`pages` adlarıyla çakışma FSD'nin resmi Next.js rehberine göre çözülecek (kurulu sürümle doğrula).
- Veri çekme server tarafında (`pages`/`widgets`), etkileşim `features`'ta `"use client"`.
- Panel sayfa standardı: `PageHeader` (sayfa nedir, ne yapılır) → `StatCards` → tek `DataTable` (filtre alanı tablodan yükselip kartların üstünü örter, satırları itmez) → satıra tıklayınca `Sheet` ile özet. Her panel sayfasının bir `loading.tsx`'i vardır (`PageSkeleton`, gerçek sayfayla aynı ölçüler). Kabuk: solda sidebar, üstte `Header` (restoran adı, hesap ve çıkış). Grafikler kütüphanesiz (`DayPlot`); ciroyu yalnızca `canSeeSales` rolleri görür. Seçili seçenek arka planı `SlidingHighlight` ile kayar. `Sheet` (`packages/ui`) sağ panel ve penceredir; telefonda ikisi de alttan açılır. Hareketler `motion-safe:` ile yazılır.
- `packages/ui` = tasarım sistemi (garson uygulamasıyla ortak); `apps/web/src/shared/ui` = sadece web'e özgü parçalar.
- Backend modülleri ve frontend slice'ları aynı alan dilini kullanır; sözleşme `packages/shared` Zod şemaları.

## Kurallar

- Her tabloda `restaurantId` bulunur; sorgular her zaman buna göre filtrelenir (`User` bilerek global).
- RLS (ikinci savunma hattı): `restaurantId` taşıyan her yeni tablo, kendi migration'ında `ENABLE ROW LEVEL SECURITY` + `CREATE POLICY tenant_isolation ... USING ("restaurantId" = app_current_restaurant_id())` ekler ve `test/rls.e2e-spec.ts`'e bir kontrol eklenir.
- Kullanıcı adına sorgular `PrismaService.forTenant(restaurantId)` (tek sorgu) veya `tenantTransaction(restaurantId, fn)` (çok adımlı, ham SQL) ile çalışır. `SystemPrismaService` RLS'i atlar: yalnızca restoran henüz belli değilken (kayıt, giriş, refresh, misafirin slug'ından restoran bulma) kullanılır.
- Misafire açık uçlar `/api/public/...` altında, ayrı `@Public()` controller'dadır; yanıt `packages/shared`'daki public şemadan `parse` edilerek geçer (listede olmayan alan dışarı çıkmaz).
- API veritabanına `masa_app` (RLS'e tabi) ve `masa_system` rolleriyle bağlanır; sahip rol (`DATABASE_URL`) yalnızca migration ve seed içindir.
- Para tutarları kuruş cinsinden tam sayı (integer); asla float kullanılmaz.
- Sipariş gönderimi Idempotency-Key ile tekrar edilebilir (idempotent) olmalı.
- Gerçek zamanlı olaylar restoran bazında sıra numarası (sequence) taşır; yeniden bağlanan istemci kaçırdıklarını ister.
- Gizli anahtarlar `.env` dosyasında tutulur, `.env` commit'lenmez; `.env.example` güncel tutulur.

## Yerel geliştirme

```bash
docker compose up -d   # PostgreSQL (5432), Redis (6379), Mailpit (giden e-postalar: http://localhost:8025)
pnpm install
pnpm dev               # web: http://localhost:3000, api: http://localhost:4000
cd apps/api && pnpm exec prisma migrate dev --name <ad>   # şema değişikliğinden sonra
pnpm db:roles          # migration'dan sonra bir kez: masa_app/masa_system rollerine .env'deki parolaları verir
pnpm test              # birim testleri (DB'siz, api ve web: src/**/*.spec.ts)
pnpm test:e2e          # e2e (test/**/*.e2e-spec.ts); masa_test DB'sini kendisi oluşturur ve migrate eder
pnpm db:seed           # demo restoran "Lezzet Durağı" + her rolden personel + 5 kategori/15 ürünlük menü + 3 seçenek grubu + 11 ürün fotoğrafı + 10 masa + son 60 günün kapanmış masaları (tekrar çalıştırılabilir, yalnızca eksik günleri ekler)
```

Demo girişleri (yalnızca yerel; parola `demo1234`): `owner@`, `manager@`, `waiter@`, `kitchen@`, `cashier@demo.masa.app`. Seed `NODE_ENV=production` iken çalışmayı reddeder.

Testler: Vitest 5 + `unplugin-swc` (Nest DI için decorator metadata) + Supertest. E2E dosyaları sırayla çalışır; veri silen her yardımcı önce `assertTestDatabase()` çağırır. Turbo'ya bayrak verirken `pnpm turbo run test --ui=stream` kullan (`pnpm test -- --ui=...` bayrağı Vitest'e geçirir).

## Durum

- [x] Geliştirme ortamı (Node 26, pnpm, Docker/OrbStack, SSH)
- [x] Turborepo iskeleti, örnek docs uygulaması silindi, GitHub'a gönderildi
- [x] `compose.yaml` ile PostgreSQL 18 ve Redis 8 (healthcheck'li)
- [x] NestJS API (`apps/api`), Prisma 7 ve ilk şema (`Restaurant`, `User`, `Membership`, `Role`), `GET /api/health` (DB kontrolü, 503)
- [x] Modüler monolit klasör yapısı (`modules/`, `shared/`)
- [x] GitHub Actions CI (lint, typecheck, build, unit, Postgres'li e2e) + `main` dal koruması
- [x] Demo verisi: `pnpm db:seed` (menü, masalar ve 60 günlük satış geçmişi; `prisma/demo-history.ts`, aynı tohumla hep aynı günler)
- [x] Menü API'si (`menu`): kategori/ürün CRUD (yazma OWNER/MANAGER), arşivleme, fiyat geçmişi (`PriceHistory`, tek açık aralık), bileşik FK ile restoranlar arası bağlantı engeli
- [x] Menü: seçenek grupları API'si (paylaşılan `ModifierGroup` kütüphanesi + `MenuItemModifierGroup` bağlantısı, min/max seçim, `PUT /menu/items/:id/modifier-groups`, `GET /menu` ürünlerin gruplarını taşır); panel arayüzü tasarım aşamasından sonra
- [x] Menü yönetimi paneli (web, `/dashboard/menu`): kategori/ürün ekle-düzenle-kaldır, tükendi anahtarı (iyimser), rol bazlı salt okunur görünüm, `@repo/shared/money` (kuruş biçimlendirme/ayrıştırma); `apiFetch` otomatik yenilemesi tarayıcıda doğrulandı
- FSD notu: kod tek sayfada kullanılıyorsa o sayfanın slice'ında durur (Steiger `insignificant-slice`); ikinci kullanıcı gelince (ör. QR menü) `entities/menu`'ye çıkarılır
- [x] Tasarım token'ları (patlıcan paleti, Ysabeau Office, mutfak süre renkleri) ve panel sayfa standardı; panel özeti menü verisinden (`entities/menu/model/menu-summary.ts`)
- [x] Ürün fotoğrafı: `shared/storage` `ImageStorage` portu (yerelde disk `apps/api/uploads`, canlıda R2, e2e'de bellek; seçim `STORAGE_DRIVER`, canlıda `disk` reddedilir), `sharp` ile 1120/240 px kare WebP, `PUT`/`DELETE /menu/items/:id/image`, panelde `PhotoEditor`. Gerçek R2 ve Vercel üzerinden yükleme henüz denenmedi
- [x] Misafir menüsü API'si: `GET /public/restaurants/:slug/menu` (girişsiz, `publicMenuSchema`)
- [x] QR müşteri menüsü: `/m/<slug>` (`_pages/guest-menu`; prototip `docs/prototypes/doner-tabla`). Tabla: GSAP tek bir sayıyı (`--pos`) canlandırır, tabakların yerini CSS hesaplar (`turntable.module.css`), kurallar `model/wheel.ts`'te; 6'dan az üründe tabla uçlarda durur. Sofra (kuşbakışı tüm menü), ürün ayrıntısı ve seçenekler (`model/choices.ts`), "Listem" (`model/guest-list.ts`; telefonda 12 saat saklanır, fiyat saklanmaz, güncel menüden hesaplanır).
- [x] Masalar (`floor`, ilk parça): `Table` (rastgele `code`), `GET /public/restaurants/:slug/tables/:code`, QR adresi `/m/<slug>/<code>` masa adını gösterir; demo masalar `demo-masa-1`…`demo-masa-10`. Panelde masa yönetimi, salon planı ve QR çıktısı henüz yok
- [x] Salon planı API'si (`floor`): `Area` (bölüm, arşivlenir), masada `seats`, `shape` ve 24×16 ızgarada `x/y/w/h`; `GET /floor` (herkes), `GET /floor/codes`, bölüm/masa CRUD, `PUT /floor/areas/:id/layout` (bölüm kilidi + `domain/layout.ts` + veritabanında `Table_no_overlap` exclusion constraint), `POST /floor/tables/:id/code`; açık adisyonlu masa arşivlenmez (`TableUsage`, ordering açılışta kaydeder); yazma `FLOOR_EDITORS`. Demo: Salon (Masa 1–6), Bahçe (Masa 7–10). Panel arayüzü sonra
- [x] Salon planı ekranı, ilk parça (`/dashboard/floor`, `_pages/floor`): canlı plan (mevcut `/floor`, `/orders`, `/bills` uçlarından; hesap yalnızca `PAYMENT_TAKERS`), kuşbakışı masa ve sandalyeler (`model/chairs.ts`), durum renkleri (`model/table-status.ts`), masaya dokununca özet; QR baskı sayfası `/dashboard/floor/qr` (`_pages/floor-qr`, `uqr` ile sunucuda SVG, A4'e 6 kart, yazdırırken kabuk gizlenir); tasarım `docs/prototypes/salon` (yön C)
- [x] Salon planı düzenleme (`/dashboard/floor` "Düzenle", yalnızca `FLOOR_EDITORS`): fareyle sürükleme ve köşeden büyütme, dokunmatikte masaya sonra yere dokunma (`model/placement.ts`, en yakın boş yer), ok tuşları, hazır boyutlar, kişi/şekil/ad, kod yenileme, masa/bölüm ekleme ve kaldırma; iyimser kayıt, sıralı kuyruk ve "Geri al" (`model/use-floor-editor.ts`), her değişiklik bölümün bütün planını kaydeder
- [x] Sipariş API'si (`ordering`): misafir `/public/restaurants/:slug/tables/:code/{state,session,join,orders}`, personel `GET /orders`, `POST /orders/:id/{accept,reject}`, `POST /checks`, `POST /checks/:id/close`. Adisyon yalnızca personel onayıyla açılır; oturum kodu, idempotent gönderim, satır kilitleri
- [x] Misafir siparişi (`_pages/guest-menu`): `ListSheet` içinde "Siparişi gönder", `JoinForm` (masa kodu), `OrderBar` + `OrderScreen` (takip, masa kodu); `model/use-table-orders.ts` (5 sn yoklama, tekrar deneme), `model/send-key.ts`. `/m/<slug>` sipariş almaz
- [x] Panel "Siparişler" (`/dashboard/orders`, `_pages/orders`): onay/ret, ürün durumu (`POST /orders/items/status`), masa açma/kapatma (`GET /tables`); yetkiler `@repo/shared/ordering`'de (`canSetItemStatus`, `ORDER_DECIDERS`, `CHECK_CLOSERS`); 5 sn yoklama
- [x] Anlık güncellemeler: `Event` tablosu (outbox, restoran başına boşluksuz `seq`, `EventCounter`), `EventsService.transaction` + `EventBus`, `realtime` modülü (Socket.IO, yalnızca WebSocket; 30 sn tek kullanımlık bilet: `POST /realtime/ticket`, misafir `POST /public/.../tables/:code/ticket`; `GET /events?after=N`; 30 sn nabız), Redis (`shared/redis`, Socket.IO Redis adaptörü), web `shared/realtime` (`useLiveUpdates`); panel ve misafir ekranı olaylarla yenilenir, yoklama yedek (30/5 sn). Ayarlar: `REDIS_URL`, `WEB_ORIGINS`, `REALTIME_URL`
- [x] Mutfak API'si: `GET /kitchen/tickets` (onaylı, açık masadaki siparişler, fiyatsız), satıra tek dokunuşla Hazır (Yeni'den de), `from: "READY"` ile geri alma, Mutfak rolü "Servis edildi" yapabilir, `OrderItem.readyAt`/`servedAt`, `PUT /menu/items/:id/availability` (Mutfak tükendi yapar); tasarım `docs/prototypes/kds`
- [x] Mutfak ekranı (`/kitchen`, `_pages/kitchen`): Sıcak/Soğuk/Bar/Pas, gerçek yükseklikleri ölçüp sütunlara dizme (`model/columns.ts`), "Masada ayrıca", "Toplam bekleyen", satıra dokunup Hazır/geri al, Pas'ta 6 sn bekletilen servis, "Son biten", Tükenenler paneli, "Başlat" ile zil (Web Audio) ve Wake Lock; olaylarla canlı, yoklama yedek
- [x] Kasa API'si (`billing`): `GET /bills`, `GET /checks/:id/bill` (satırlar, ödenen/kalan, paylar, KDV dökümü, `version`), `POST /checks/:id/payments` (`Idempotency-Key`, sürüm uyuşmazsa 409, ürüne/paya/tutara göre, nakitte para üstü), `POST /payments/:id/void` (işaretler, masa açıkken), `POST /checks/:id/close` (kalan sıfır + hepsi servis edildi); kurallar `billing/domain/bill.ts`, adisyona `ordering`'in `CheckLedger`'ı ile ulaşır; `@repo/shared/billing`; yetki `PAYMENT_TAKERS`. Prototip `docs/prototypes/kasa`
- [x] Kasa ekranı (`/dashboard/billing`, `_pages/billing`): açık masalar, satıra/kareye dokunarak ürüne göre, "Paylaş" ile porsiyon payı, Tamamı/÷N/Tutar yaz, nakitte para üstü, kart + "Geri al", "Hesap değişti" uyarısı (canlı olaylar), bitiş ekranı ve masa kapatma; kareler `model/portions.ts`'te sunucunun `paid` bilgisinden kurulur, taslak `model/payment.ts`. Kenar çubuğu rol bazlı (`DashboardNav role`), Siparişler'de "Kasada aç". Renk token'ları `paid`, `attention`, `pay-card`, `pay-cash`
- [x] Garson çağırma (`ordering`): `WaiterCall` (masa başına tek açık çağrı, koşullu tekil indeks + `ON CONFLICT`, `BILL` > `WAITER`), misafir `POST`/`DELETE /public/.../tables/:code/call`, `state` yanıtında `call`; personel `GET /waiter-calls`, `POST /waiter-calls/:id/resolve` (`WAITER_CALL_HANDLERS`); masa kapanınca çağrı kapanır. Web: misafir başlığında "Garson"/"Hesap" (`ui/call-buttons.tsx`), panelde her sayfada şerit ve salon planında zil (`features/waiter-calls`, kabukta `WaiterCallsProvider`)
- [x] Sipariş notu: satır başına (`OrderItem.note`, en çok 140, sunucuda `cleanNote` ile tek satır), misafir Listem'de "Not ekle" (`ui/line-note.tsx`; notlu/notsuz ayrı satır), not misafir takibinde, Siparişler özetinde ve mutfak fişinde görünür
- [x] Masa kapanınca misafir ekranı: durum yanıtında `closed` (son 2 saat, bu telefonun yemekleri, fiyatsız), `ui/closed-screen.tsx` (teşekkür + dolu halka ve tabaklar), bir kez gösterilir (`model/closed-notice.ts`); masaya katılmış telefon masa açıkken canlı bağlantıda kalır
- [x] Raporlama (`reporting`): `GET /reports/sales` (yalnızca `SALES_VIEWERS`), `ordering`'in `SalesQuery`'si ve `billing`'in `PaymentsQuery`'si (salt okunur, ham SQL, restoranın saat diliminde gün), kendi tablosu yok; panelde Bugün/Açık masa/Ortalama hesap/Hazırlanma süresi (ortanca), 30 günlük ciro ve haftalık grafik, en çok satanlar, ödeme türleri
- [x] Kayıt/giriş, restoran oluşturma, rol kontrolü (`identity`, `tenancy`): httpOnly cookie JWT + refresh rotasyonu, global `JwtAuthGuard` (`@Public()` ile istisna), `@Roles()` + `RolesGuard`
- [x] Web giriş/kayıt/çıkış (FSD'nin ilk uygulaması): aynı origin (`/api/*` rewrite), `proxy.ts` iyimser kontrol + `/api/auth/renew` ile sessiz yenileme, `entities/session` DAL (`getSession`/`requireSession`), Steiger `lint`'te
- [x] Tarayıcıdaki `apiFetch` 401 alırsa tek uçuşlu (single-flight) yenileme + bir kez tekrar; olmazsa `/login?next=`
- [x] İstek sınırlama (`shared/rate-limit`): uç başına `@RateLimit([{ name, limit, windowSec, key }])`, global guard, Redis'te Lua ile sabit pencere, Redis yoksa geçer; giriş e-posta başına, sipariş/bilet misafir oturumu başına, diğerleri IP başına. Gerçek IP web'in `proxy.ts`'inden imzalı başlıkla gelir (`PROXY_SECRET`, `x-masa-client-ip`); sunucu tarafı çağrılar ve `/api/auth/renew` da gönderir. Testler her testten önce sayaçları siler
- [x] Mutfak tableti girişi: API (`Device`, `DevicePairing`; `POST /devices/pairings` 8 haneli tek kullanımlık kod, `POST /auth/device/{pair,refresh,logout}`, `GET /auth/device`, `GET`/`DELETE /devices`; token `type: "device"`, yalnızca `@DeviceAllowed()` uçlar, `@CurrentActor()`; çerez `device_token`). Web: `/kitchen/bagla` (`_pages/kitchen-pair`, girişsiz), panelde `/dashboard/devices` (`_pages/devices`, yalnızca `DEVICE_MANAGERS`), `requireKitchenSession`, yenileme önce kişi sonra tablet
- [x] Parola sıfırlama (`/forgot-password`, `/reset-password#<anahtar>`): `PasswordResetToken` (küresel, özeti saklanır, tek kullanımlık, 30 dk, `masa_app`'e kapalı), hesap var mı belli edilmez (hep 204), sıfırlayınca tüm oturumlar kapanır; `shared/mail` `Mailer` portu (yerelde Mailpit, canlıda Resend, testte bellek; `MAIL_DRIVER`, `MAIL_FROM`, `WEB_URL`)
- [ ] E-posta doğrulama (opsiyonel, zaman kalırsa; aynı mail altyapısı)
- [x] RLS: `masa_app`/`masa_system` rolleri, `Restaurant`/`Membership`/`RefreshToken` politikaları, `forTenant` Prisma extension'ı, e2e izolasyon testleri
- [x] `apps/web` FSD yapısına geçiş (`src/_app`, `_pages`, `features`, `entities`, `shared`; rota dosyaları ince)
