DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  account_name TEXT NOT NULL DEFAULT '',
  positioning TEXT NOT NULL DEFAULT '',
  platforms TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE prompt_index (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ext_id TEXT NOT NULL UNIQUE,
  title_zh TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  category_zh TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  author_url TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  pub_date TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  aspect TEXT NOT NULL DEFAULT '16:9',
  reference_notes TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '策划中',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE shots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL,
  idx INTEGER NOT NULL DEFAULT 0,
  visual TEXT NOT NULL DEFAULT '',
  camera TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL DEFAULT '',
  voiceover TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  el_camera TEXT NOT NULL DEFAULT '',
  el_subject TEXT NOT NULL DEFAULT '',
  el_scene TEXT NOT NULL DEFAULT '',
  el_light TEXT NOT NULL DEFAULT '',
  el_style TEXT NOT NULL DEFAULT '',
  standard_prompt TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  params TEXT NOT NULL DEFAULT '{}',
  prompt TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
