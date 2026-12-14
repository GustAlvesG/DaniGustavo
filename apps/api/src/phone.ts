/** "5524981197269" → "(24) 98119-7269" (sem o 55; fixo de 10 dígitos também). Outro formato volta como veio. */
export function formatWhatsapp(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  const local = clean.length >= 12 && clean.startsWith("55") ? clean.slice(2) : clean;
  const m = /^(\d{2})(\d{4,5})(\d{4})$/.exec(local);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : digits.trim();
}

/** "WhatsApp da Dani (24) … ou do Gustavo (24) …"; só os preenchidos; "" se nenhum. */
export function closedContactText(c: { whatsappDani?: string; whatsappGustavo?: string }): string {
  const dani = formatWhatsapp(c.whatsappDani ?? "");
  const gustavo = formatWhatsapp(c.whatsappGustavo ?? "");
  if (dani && gustavo) return `WhatsApp da Dani ${dani} ou do Gustavo ${gustavo}`;
  if (dani) return `WhatsApp da Dani ${dani}`;
  if (gustavo) return `WhatsApp do Gustavo ${gustavo}`;
  return "";
}
