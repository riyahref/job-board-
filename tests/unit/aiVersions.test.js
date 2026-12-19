const fs = require('fs');
const path = require('path');
const versions = require('../../src/config/aiVersions');

const ai = (file) => fs.readFileSync(path.join(__dirname, '../../ai-service/app', file), 'utf8');

test('Node and the AI service agree on versions', () => {
  const python = ai('versions.py');
  expect(python).toContain(`PARSER_VERSION = "${versions.PARSER_VERSION}"`);
  expect(python).toContain(`SCORE_VERSION = "${versions.SCORE_VERSION}"`);
  expect(JSON.parse(ai('data/skill_taxonomy.json')).version).toBe(versions.TAXONOMY_VERSION);
});
