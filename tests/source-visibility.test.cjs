require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const {
  createSourceVisibilityRepository,
} = require('../src/database/repositories/source-visibility.ts');

test('source visibility defaults to empty and toggles hidden source IDs persistently', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-source-vis-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createSourceVisibilityRepository(client);
    assert.deepEqual(await repo.listHiddenIds(), []);
    assert.deepEqual(await repo.setHidden('src-1', true), ['src-1']);
    assert.deepEqual(await repo.setHidden('src-1', true), ['src-1']);
    assert.deepEqual(await repo.setHidden('src-2', true), ['src-1', 'src-2']);
  } finally {
    await client.close();
  }

  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createSourceVisibilityRepository(client);
    assert.deepEqual(await repo.listHiddenIds(), ['src-1', 'src-2']);
    assert.deepEqual(await repo.setHidden('src-1', false), ['src-2']);
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
