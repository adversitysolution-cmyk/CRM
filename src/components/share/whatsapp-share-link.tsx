/** Opens WhatsApp with a ready message and the link in it. The person picks the contact, so nothing is sent until they press send. */
export function WhatsAppShareLink({ text, label = "Send on WhatsApp" }: { text: string; label?: string }) {
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 items-center rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 px-2.5 text-[11px] font-semibold text-[#14623A] hover:bg-[#25D366]/20"
    >
      {label}
    </a>
  );
}
