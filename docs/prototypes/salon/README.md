# Salon planı prototipi

Panelde salon planı ekranının onaylanacak tasarımı. Yalnızca görünüm ve etkileşim referansıdır: kodu ürüne taşınmaz, ekran `apps/web` içinde Next.js ile yeniden yazılır. Masalar demo verisidir (Salon: Masa 1–6, Bahçe: Masa 7–10, planda olmayan Masa 11 ve 12); değişiklikler sayfa yenilenince sıfırlanır. QR'lar örnek desendir, okutulamaz (üründe gerçek bir QR kodlayıcı kullanılacak).

## Çalıştırma

```bash
python3 -m http.server 4176 --bind 127.0.0.1 --directory docs/prototypes/salon
```

Sonra http://localhost:4176 adresini aç. Yön seçimi: `?yon=a`, `?yon=b`, `?yon=c` (sağ üstteki düğmeler).

## Ortak olanlar

- Plan 24 × 16 hücrelik ızgara (API'deki sınırlar); masa bırakılınca hücreye oturur, üst üste gelemez.
- Masalar kuşbakışı, sandalyeleriyle: sandalye sayısı = kişi sayısı. Kişi sayısı ya da şekil değişince sandalyeler yeniden dizilir.
- Sağda seçili masa: ad, hazır boyutlar (bir dokunuşla şekil + boyut + kişi), kişi, şekil, QR (yazdır, kodu yenile), plandan çıkar, kaldır (açık adisyon varsa kapalı).
- Her değişiklik kaydedilir ve birkaç saniye "Geri al" çıkar. Ok tuşları seçili masayı bir hücre taşır, Esc seçimi bırakır.
- Bölüm sekmeleri (Salon, Bahçe, + Bölüm) ve "QR yazdır": A4, sayfada 6 kart; seçili masa, bu bölüm ya da bütün masalar.

## Yönler

- **A · Tuval:** masayı sürükle, seçili masanın köşesindeki tutamaçla büyüt. Planda olmayan masalar alttaki rafta; oradan plana sürüklenir. Masaüstü için.
- **B · Yerleştir:** sürükleme yok. Soldaki listeden ya da plandan masaya dokun, sonra koymak istediğin yere dokun; dolu yere dokunursan en yakın boş yere geçer. Boyut hazır kalıplardan. Tablet için.
- **C · Canlı plan:** önce salonun şimdiki hali: boş, dolu (süre), onay bekleyen sipariş (turuncu), hepsi ödendi (yeşil). Masaya dokununca özet ve "Kasada aç". "Düzenle" açılınca A'daki gibi düzenlenir.

## Kaynaklar

- **Yazı tipi:** Ysabeau Office (Google Fonts alt kümesi), SIL Open Font License 1.1: [fonts/OFL.txt](fonts/OFL.txt).

## Karar

C (Canlı plan) seçildi; düzenleme açıkken A'nın sürüklemesi, dokunmatikte B'nin dokunup yerleştirmesi ve hazır boyutlar ekleniyor. Gerekçe: [docs/decisions.md](../../decisions.md), "Salon planı ekranı (tasarım)".
