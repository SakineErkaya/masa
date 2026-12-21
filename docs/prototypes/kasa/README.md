# Kasa prototipi

Kasa ekranının onaylanacak tasarımı. Yalnızca görünüm ve etkileşim referansıdır: kodu ürüne taşınmaz, ekran `apps/web` içinde Next.js ile yeniden yazılır. Masalar ve siparişler örnek veridir; ödemeler sayfa yenilenince sıfırlanır.

## Çalıştırma

```bash
python3 -m http.server 4175 --bind 127.0.0.1 --directory docs/prototypes/kasa
```

Sonra http://localhost:4175 adresini aç. Masa seçimi: `?masa=t4` (Masa 4), `t2`, `t9` (Bahçe 1, bir kısmı ödenmiş), `t7`.

## Ekran

- **Satıra dokun:** o satırın ödenmemiş bütün porsiyonları bu ödemeye girer ("bu burger benim").
- **Kareler:** birden fazla porsiyonlu satırda her kare bir porsiyon; boş = açık, patlıcan = bu ödemede, yeşil ✓ = ödendi.
- **Paylaş:** seçili satırda bir porsiyon 2, 3 ya da 4 parçaya bölünür; parçalar satırda kalır, sıradaki kişi kendi parçasını seçer.
- **Hiçbir şey seçili değilse:** "Tamamı", "÷ N" (paylar sırayla alınır, hesap değişirse kalan yeniden bölünür) ya da "Tutar yaz" (tuş takımı).
- **Kart** tek dokunuşla alınır; **Nakit** alınan parayı ve para üstünü sorar. Her ödemeden sonra birkaç saniye "Geri al".
- **"Masadan yeni sipariş gelsin":** kasiyer bakarken hesabın değişmesi (sürüm çakışması) nasıl görünür.

Renkler, her biri tek anlamla: patlıcan seçili, yeşil ödendi, turuncu dikkat (hesap istedi, yeni sipariş, hesap değişti), mavi kart, altın sarısı nakit.

Üç yönden (Sıra, Kişiler, Fiş) Sıra seçildi ve Fiş'in tuş takımı, para üstü ve KDV dökümü eklendi; gerekçe: [docs/decisions.md](../../decisions.md), "Kasa" bölümü.

## Kaynaklar

- **Yazı tipi:** Ysabeau Office (Google Fonts alt kümesi), SIL Open Font License 1.1: [fonts/OFL.txt](fonts/OFL.txt).
- **Hesap bölme örnekleri:** [Toast, Split Checks on the POS](https://support.toasttab.com/en/article/Splitting-Checks-by-Item-1492811097734), [Square, split a payment and check](https://squareup.com/help/us/en/article/8165-split-a-payment-and-check-with-square-for-restaurants).
