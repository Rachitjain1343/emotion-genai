import {moods, preview} from './api.ts';
import assert from 'node:assert/strict';

for (const mood of moods) {
  const question = await preview(mood);
  assert.ok(question.endsWith('?'));
  console.log(mood, question);
}
