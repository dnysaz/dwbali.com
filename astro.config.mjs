import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// Domain publik yang boleh mengatur Host/X-Forwarded-Host request (cegah host injection).
// Tambah domain lain lewat env ALLOWED_DOMAINS (pisahkan dengan koma).
const extraDomains = (process.env.ALLOWED_DOMAINS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

export default defineConfig({
  site: 'https://dwbali.com',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  security: {
    allowedDomains: [
      { protocol: 'https', hostname: 'dwbali.com' },
      { hostname: 'www.dwbali.com' },
      { protocol: 'https', hostname: 'dwbali.only4.fun' },
      ...extraDomains.map((hostname) => ({ hostname })),
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
    ],
  },
});
