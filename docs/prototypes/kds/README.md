# Mutfak ekranı prototipi

Mutfak ekranı (KDS) için 21 Aralık 2026'da onaylanan tasarım. Yalnızca görünüm ve etkileşim referansıdır: kodu ürüne taşınmaz, ekran `apps/web` içinde Next.js ile yeniden yazılır. Siparişler örnek veridir; her 25 saniyede bir yeni sipariş gelir.

## Çalıştırma

```bash
python3 -m http.server 4174 --bind 127.0.0.1 --directory docs/prototypes/kds
```

Sonra http://localhost:4174 adresini aç. Ekran seçimi: `?ekran=hot`, `cold`, `bar` ya da `pass`.

Tasarım kararları: [docs/decisions.md](../../decisions.md), "Mutfak ekranı" bölümü.

## Kaynaklar

- **Yazı tipi:** Ysabeau Office (Google Fonts alt kümesi), SIL Open Font License 1.1: [fonts/OFL.txt](fonts/OFL.txt).
