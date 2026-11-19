export function getGoogleOAuthRedirectUri(currentUrl: string): string {
  return new URL('/', currentUrl).toString();
}
