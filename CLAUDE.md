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
- Her anlamlı adımdan sonra Conventional Commits ile commit öner (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).

## Teknoloji

- Monorepo: pnpm workspaces + Turborepo
- `apps/web`: Next.js (App Router) — müşteri QR menüsü, mutfak ekranı, kasa, yönetim paneli (rota grupları)
- `apps/api`: NestJS — REST + Socket.IO, BullMQ işçileri (henüz eklenmedi)
- `apps/waiter`: Expo / React Native garson uygulaması (sonra)
- `packages/shared`: Zod şemaları ve ortak tipler; `packages/ui`: tasarım sistemi
- PostgreSQL 18 + Prisma (RLS ile çok kiracılı yapı), Redis 8
- Ödeme: iyzico sandbox; dosyalar: Cloudflare R2
- Test: Vitest, Supertest, Playwright; CI: GitHub Actions
- Canlı: Vercel (web), Railway (API, Postgres, Redis)

## Kurallar

- Her tabloda `restaurantId` bulunur; sorgular her zaman buna göre filtrelenir.
- Para tutarları kuruş cinsinden tam sayı (integer); asla float kullanılmaz.
- Sipariş gönderimi Idempotency-Key ile tekrar edilebilir (idempotent) olmalı.
- Gerçek zamanlı olaylar restoran bazında sıra numarası (sequence) taşır; yeniden bağlanan istemci kaçırdıklarını ister.
- Gizli anahtarlar `.env` dosyasında tutulur, `.env` commit'lenmez; `.env.example` güncel tutulur.

## Yerel geliştirme

```bash
docker compose up -d   # PostgreSQL (5432) ve Redis (6379)
pnpm install
pnpm dev               # web: http://localhost:3000
```

## Durum

- [x] Geliştirme ortamı (Node 26, pnpm, Docker/OrbStack, SSH)
- [x] Turborepo iskeleti, örnek docs uygulaması silindi, GitHub'a gönderildi
- [ ] `compose.yaml` ile PostgreSQL ve Redis (Adım 3)
- [ ] NestJS API'yi `apps/api` olarak ekle, Prisma ve ilk şema
- [ ] Kayıt/giriş, restoran oluşturma, rol kontrolü
- [ ] GitHub Actions: lint, typecheck, test
