/** Abre uma conversa no WhatsApp (app ou web) com a mensagem já escrita. */
export function openWhatsApp(phone: string | undefined | null, message: string) {
  let digits = (phone || "").split(";")[0].replace(/\D/g, "");
  // Números brasileiros (DDD + número) ganham o código do país.
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  window.open(`${base}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}
