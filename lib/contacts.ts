/** Where a centre writes to buy or to be connected. */
export const SALES_EMAIL = 'contact@usenuroo.com'

export const SALES_PHONE_LABEL = '+996 554 119 999'

/** A WhatsApp chat with us, with the first message already typed. */
export const salesWhatsAppLink = (text: string) =>
  `https://wa.me/996554119999?text=${encodeURIComponent(text)}`
