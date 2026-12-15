// "cay" finds "Çay" and "IZGARA" finds "Izgara": people type fast and skip Turkish letters.
// NFD splits "ç" into "c" + a mark, which is then dropped; "ı" has no mark, so it is mapped by hand.
const plain = (text: string) =>
  text.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");

export function matchesSearch(text: string, search: string): boolean {
  return plain(text).includes(plain(search.trim()));
}
