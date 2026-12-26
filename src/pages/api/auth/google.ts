import { safeRedirectPath } from '../../../lib/auth';
import { envValue, resolveSiteUrl } from '../../../lib/env';
import { createOAuthState, validLoginFlow } from '../../../lib/oauth-state';

export async function GET({ url, cookies, request }: { url: URL; cookies: any; request: Request }) {
  const clientId = envValue('GOOGLE_CLIENT_ID');
  const siteUrl = resolveSiteUrl(url, request);
  const redirectUri = siteUrl + '/api/auth/google/callback';

  if (!clientId || !redirectUri) {
    return new Response('Google OAuth belum dikonfigurasi', { status: 500 });
  }

  // State bertanda tangan untuk mencegah login CSRF dan tetap valid di PWA.
  const next = safeRedirectPath(url.searchParams.get('next'));
  const flow =
    validLoginFlow(url.searchParams.get('flow')) ||
    validLoginFlow(cookies.get('dwbali_pwa_login_flow')?.value);
  const state = await createOAuthState(next, flow);
  if (!state) {
    return new Response('OAuth belum dikonfigurasi', { status: 500 });
  }
  cookies.set('dwbali_oauth_state', state, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: !import.meta.env.DEV,
    maxAge: 600,
  });

  // Simpan halaman asal agar setelah login pengguna kembali ke posisi semula.
  if (next) {
    cookies.set('dwbali_oauth_next', next, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: !import.meta.env.DEV,
      maxAge: 600,
    });
  } else {
    cookies.delete('dwbali_oauth_next', { path: '/' });
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    state,
  });

  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
