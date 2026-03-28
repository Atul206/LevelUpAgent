/**
 * Pre-start configuration script.
 * Runs once before the server starts to set persistent defaults.
 * Safe to run repeatedly — idempotent.
 */
import db from '../server/db/database.js'

// ── 1. Auto-configure Claude Code adapter ────────────────────────────────────
const profile: any = db.prepare('SELECT adapter_type, api_key FROM user_profile WHERE id = 1').get()

if (!profile?.adapter_type || profile.adapter_type === '') {
  db.prepare("UPDATE user_profile SET adapter_type = 'claude-code' WHERE id = 1").run()
  console.log('  adapter → claude-code (set)')
} else {
  console.log(`  adapter → ${profile.adapter_type} (already set)`)
}

// ── 2. Verify claude CLI is available ────────────────────────────────────────
import { spawnSync } from 'child_process'
const check = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 5000 })
if (check.error || check.status !== 0) {
  console.warn('\n  ⚠  claude CLI not found. Install it:')
  console.warn('     npm install -g @anthropic-ai/claude-code')
  console.warn('     then run: claude login\n')
} else {
  console.log(`  claude CLI → ${check.stdout.trim()}`)
}

// ── 3. WAL checkpoint to flush any pending writes ────────────────────────────
db.pragma('wal_checkpoint(PASSIVE)')
console.log('  db → ~/.levelup/memory.db (WAL flushed)')

db.close()
