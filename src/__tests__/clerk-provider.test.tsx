// Run by scripts/tsx-tests.test.mjs. The access-check flow itself is covered by access-check.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext } from '../auth';
import { AuthProvider } from '../clerk-provider';

function Probe() {
  const { status, access, teamAccess, userId } = useContext(AuthContext);
  return <output>{JSON.stringify({ status, access, teamAccess, userId: userId ?? null })}</output>;
}

test('prerender keeps the member gate closed while sign-in loads', () => {
  const html = renderToStaticMarkup(<AuthProvider><Probe /></AuthProvider>);
  assert.match(html, /\{&quot;status&quot;:&quot;loading&quot;,&quot;access&quot;:null,&quot;teamAccess&quot;:null,&quot;userId&quot;:null\}/);
});
