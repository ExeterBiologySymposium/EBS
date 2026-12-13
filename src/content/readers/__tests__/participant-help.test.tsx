// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToString } from 'react-dom/server';
import { definition } from '../../copy/accepted-account';
import { initialFields } from '../../fields';
import { EditorialDefaults } from '../../page-copy';
import ParticipantHelp from '../participant-help';

test('the checkpoint answer leads with the research question deadline in one text run', () => {
  const html = renderToString(<EditorialDefaults page="account" content={{ participantHelp: initialFields(definition) }}><ParticipantHelp /></EditorialDefaults>);
  assert.match(html, /<p>Finalize your research question by December 18, 2026\. <!-- -->[^<]/);
});
