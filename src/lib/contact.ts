export const siteContact = {
  instagramUrl: import.meta.env.PUBLIC_INSTAGRAM_URL || 'https://instagram.com/dwbali',
  tiktokUrl: import.meta.env.PUBLIC_TIKTOK_URL || 'https://tiktok.com/@dwbali',
  whatsappNumber: import.meta.env.PUBLIC_WHATSAPP_NUMBER || '6281234567890',
  email: import.meta.env.PUBLIC_CONTACT_EMAIL || 'halo@dwbali.com',
};

export const whatsappHref = (text = '') => {
  const base = `https://wa.me/${siteContact.whatsappNumber}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
};

export const mailtoHref = (subject = '', body = '') => {
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const qs = params.toString();
  return qs ? `mailto:${siteContact.email}?${qs}` : `mailto:${siteContact.email}`;
};
