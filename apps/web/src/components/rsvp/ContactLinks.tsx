import { whatsappUrl } from "@/lib/site";

export type CoupleContact = { whatsappDani: string; whatsappGustavo: string };

const link = "inline-flex min-h-11 items-center text-accent underline underline-offset-[0.22em]";

/** Links de WhatsApp da Dani e do Gustavo (só os preenchidos), com alvo de toque de 44px. */
export function ContactLinks({ contact }: { contact: CoupleContact }) {
  const items = [
    { label: "WhatsApp da Dani", href: whatsappUrl(contact.whatsappDani ?? "", "Oi, Dani!") },
    {
      label: "WhatsApp do Gustavo",
      href: whatsappUrl(contact.whatsappGustavo ?? "", "Oi, Gustavo!"),
    },
  ].filter((i): i is { label: string; href: string } => i.href !== null);
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-6">
      {items.map((i) => (
        <li key={i.label}>
          <a href={i.href} className={link} target="_blank" rel="noopener">
            {i.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
