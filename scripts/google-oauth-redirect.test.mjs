import assert from 'node:assert/strict';
import test from 'node:test';
import { getGoogleOAuthRedirectUri } from '../src/services/googleOAuthRedirect.ts';

test('uses the deployed web origin without a trailing slash or hash-router state', () => {
  assert.equal(
    getGoogleOAuthRedirectUri('https://lifeos-command-centre.vercel.app/#/finance'),
    'https://lifeos-command-centre.vercel.app'
  );
});

test('does not make nested paths or query parameters part of the callback URI', () => {
  assert.equal(
    getGoogleOAuthRedirectUri('https://example.com/nested/app?section=finance#/overview'),
    'https://example.com'
  );
});
