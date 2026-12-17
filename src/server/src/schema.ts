import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const ts = (name: string) =>
  integer(name, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  accountName: text("account_name").notNull().default(""),
  positioning: text("positioning").notNull().default(""),
  platforms: text("platforms").notNull().default(""),
});

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const promptIndex = sqliteTable("prompt_index", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  extId: text("ext_id").notNull().unique(),
  titleZh: text("title_zh").notNull().default(""),
  titleEn: text("title_en").notNull().default(""),
  category: text("category").notNull().default(""),
  categoryZh: text("category_zh").notNull().default(""),
  author: text("author").notNull().default(""),
  authorUrl: text("author_url").notNull().default(""),
  url: text("url").notNull().default(""),
  body: text("body").notNull().default(""),
  language: text("language").notNull().default(""),
  pubDate: text("pub_date").notNull().default(""),
});

export const boards = sqliteTable("boards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  aspect: text("aspect").notNull().default("16:9"),
  referenceNotes: text("reference_notes").notNull().default(""),
  goal: text("goal").notNull().default(""),
  status: text("status").notNull().default("策划中"),
  createdAt: ts("created_at"),
});

export const shots = sqliteTable("shots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id").notNull(),
  idx: integer("idx").notNull().default(0),
  visual: text("visual").notNull().default(""),
  camera: text("camera").notNull().default(""),
  duration: text("duration").notNull().default(""),
  voiceover: text("voiceover").notNull().default(""),
  subtitle: text("subtitle").notNull().default(""),
  elCamera: text("el_camera").notNull().default(""),
  elSubject: text("el_subject").notNull().default(""),
  elScene: text("el_scene").notNull().default(""),
  elLight: text("el_light").notNull().default(""),
  elStyle: text("el_style").notNull().default(""),
  standardPrompt: text("standard_prompt").notNull().default(""),
});

export const presets = sqliteTable("presets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  params: text("params").notNull().default("{}"),
  prompt: text("prompt").notNull().default(""),
  createdAt: ts("created_at"),
});

/** 通用记录：module ∈ crew / crew_gate / job / file */
export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  module: text("module").notNull(),
  title: text("title").notNull().default(""),
  status: text("status").notNull().default(""),
  date: text("date").notNull().default(""),
  data: text("data").notNull().default("{}"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});
