import Database from 'better-sqlite3'
import path from 'path'
import os from 'os'
import fs from 'fs'

const DB_DIR = path.join(os.homedir(), '.levelup')
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'memory.db')

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })

export const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY DEFAULT 1,
    name TEXT DEFAULT 'Me',
    current_level TEXT NOT NULL DEFAULT 'SDE2',
    target_level TEXT NOT NULL DEFAULT 'SDE3',
    company_type TEXT DEFAULT 'INDIA_PRODUCT',
    career_arc TEXT DEFAULT 'IC',
    short_term_goal TEXT,
    long_term_goal TEXT,
    next_perf_date TEXT,
    motivation_type TEXT DEFAULT 'COMPETENCE',
    onboarded INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    started_at INTEGER NOT NULL DEFAULT (unixepoch()),
    completed_at INTEGER,
    session_number INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS responses (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES sessions(id),
    scenario_id TEXT NOT NULL,
    skill_domain TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    scenario_text TEXT NOT NULL,
    response_text TEXT NOT NULL,
    time_seconds INTEGER,
    was_skipped INTEGER DEFAULT 0,
    ai_score REAL,
    ai_level_detected TEXT,
    ai_strengths TEXT,
    ai_gaps TEXT,
    ai_evidence TEXT,
    ai_mindset TEXT,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS gap_scores (
    skill_domain TEXT PRIMARY KEY,
    score REAL NOT NULL DEFAULT 5.0,
    status TEXT DEFAULT 'OPEN',
    is_gating INTEGER DEFAULT 0,
    last_updated INTEGER DEFAULT (unixepoch()),
    response_count INTEGER DEFAULT 0
  );

  INSERT OR IGNORE INTO user_profile (id) VALUES (1);
`)

// Safe migrations
for (const col of [
  `ALTER TABLE user_profile ADD COLUMN api_key TEXT`,
  `ALTER TABLE user_profile ADD COLUMN adapter_type TEXT DEFAULT 'claude-api'`,
  `ALTER TABLE responses ADD COLUMN ai_coach TEXT`,
  `ALTER TABLE responses ADD COLUMN eval_error TEXT`,
]) {
  try { db.exec(col) } catch { /* already exists */ }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS custom_scenarios (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    skill_domain TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'MEDIUM',
    scenario_text TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch())
  );
`)

db.exec(`

  INSERT OR IGNORE INTO gap_scores (skill_domain, score, is_gating) VALUES
    ('CROSS_TEAM_INFLUENCE', 5.0, 1),
    ('AMBIGUITY_NAVIGATION', 5.0, 1),
    ('STAKEHOLDER_ALIGNMENT', 5.0, 0),
    ('TECHNICAL_DEPTH', 5.0, 0),
    ('SYSTEM_DESIGN', 5.0, 0),
    ('MENTORING', 5.0, 0),
    ('CODE_REVIEW_LEADERSHIP', 5.0, 0),
    ('FAILURE_OWNERSHIP', 5.0, 0);
`)

export default db
