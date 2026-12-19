// Loaded before every server test (package.json): a test never reads, writes or moves the Reef
// folder of the person running it. A test that needs its own folder sets REEF_HOME itself.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.REEF_HOME ??= mkdtempSync(join(tmpdir(), 'reef-test-home-'))
