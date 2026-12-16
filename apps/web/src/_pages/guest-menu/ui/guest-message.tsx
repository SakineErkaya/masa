// Full-page messages in the guest menu's look
function GuestMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-3 bg-primary px-6 text-white">
      <h1 className="text-4xl font-light tracking-tight text-balance">{title}</h1>
      <p className="max-w-sm text-lg">{children}</p>
    </main>
  );
}

export function GuestMenuNotFound() {
  return (
    <GuestMessage title="Menü bulunamadı">
      Adres eksik veya hatalı olabilir. Masadaki QR kodu yeniden okutun ya da garsona sorun.
    </GuestMessage>
  );
}

export function EmptyMenu({ restaurantName }: { restaurantName: string }) {
  return (
    <GuestMessage title={restaurantName}>Menü henüz hazır değil. Seçenekleri garsona sorabilirsiniz.</GuestMessage>
  );
}
