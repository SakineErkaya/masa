const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

// Plain and short: what happened, the one thing to do, and what to do if it wasn't you.
// Text and HTML say the same; the HTML has no images or tracking.
export function resetMail(name: string, link: string, minutes: number) {
  const subject = "Masa parolanı yenile";
  const text = [
    `Merhaba ${name},`,
    "",
    "Masa hesabın için parola yenileme isteği aldık. Yeni parolanı bu bağlantıdan belirle:",
    link,
    "",
    `Bağlantı ${minutes} dakika geçerli ve yalnızca bir kez kullanılabilir.`,
    "Bu isteği sen yapmadıysan bu e-postayı yok say; parolan değişmez.",
  ].join("\n");
  const html = `<p>Merhaba ${escapeHtml(name)},</p>
<p>Masa hesabın için parola yenileme isteği aldık.</p>
<p><a href="${escapeHtml(link)}">Yeni parola belirle</a></p>
<p>Bağlantı ${minutes} dakika geçerli ve yalnızca bir kez kullanılabilir.</p>
<p>Bu isteği sen yapmadıysan bu e-postayı yok say; parolan değişmez.</p>`;
  return { subject, text, html };
}
