/**
 * Nomor HP Indonesia -> E.164 (+62...), format yang diminta backend (iam.ValidPhone).
 * Menerima "0812-3456-7890", "812 3456 7890", "62812...", "+62 812...".
 * Mengembalikan null jika bukan nomor yang valid.
 */
export function toE164(input: string): string | null {
  let d = input.trim().replace(/[\s().-]/g, "");
  if (!d) return null;
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  if (!/^[1-9][0-9]{7,14}$/.test(d)) return null;
  return "+" + d;
}

/** +6281234567890 -> 0812-3456-7890 untuk tampilan. Nomor non-Indonesia dibiarkan. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "—";
  if (!e164.startsWith("+62")) return e164;
  const local = "0" + e164.slice(3);
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}
