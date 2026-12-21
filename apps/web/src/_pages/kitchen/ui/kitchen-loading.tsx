// Same ground as the screen, so a slow load doesn't flash white in a dark kitchen
export function KitchenLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-kitchen text-lg text-kitchen-muted" role="status">
      Fişler yükleniyor…
    </div>
  );
}
