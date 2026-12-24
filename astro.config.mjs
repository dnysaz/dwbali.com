import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://dwbali.com',
  output: 'server',
  adapter: cloudflare(),
});
