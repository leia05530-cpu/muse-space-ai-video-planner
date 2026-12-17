import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const ok = z.object({ ok: z.literal(true), id: z.number()});
const okOnly = z.object({ ok: z.literal(true)});
const str = (max = 2000) => z.string().max(max).default("");

const profileRow = z.object({
accountName: z.string(), positioning: z.string(), platforms: z.string(),
});
const promptRow = z.object({
id: z.number(), extId: z.string(), titleZh: z.string(), titleEn: z.string(),
category: z.string(), categoryZh: z.string(), author: z.string(),
authorUrl: z.string(), url: z.string(), body: z.string(),
language: z.string(), pubDate: z.string(),
});
const boardRow = z.object({
id: z.number(), title: z.string(), aspect: z.string(),
referenceNotes: z.string(), goal: z.string(), status: z.string(), createdAt: z.number(),
});
const shotRow = z.object({
id: z.number(), boardId: z.number(), idx: z.number(), visual: z.string(),
camera: z.string(), duration: z.string(), voiceover: z.string(), subtitle: z.string(),
elCamera: z.string(), elSubject: z.string(), elScene: z.string(),
elLight: z.string(), elStyle: z.string(), standardPrompt: z.string(),
});
const presetRow = z.object({
id: z.number(), name: z.string(), params: z.string(), prompt: z.string(), createdAt: z.number(),
});
const recordRow = z.object({
id: z.number(), module: z.string(), title: z.string(), status: z.string(),
date: z.string(), data: z.string(), createdAt: z.number(), updatedAt: z.number(),
});

async function setMeta(ctx: Ctx, key: string, value: string) {
const db = ctx.db<typeof schema>();
const existing = await db.select().from(schema.meta).where(eq(schema.meta.key, key));
if (existing.length) await db.update(schema.meta).set({ value}).where(eq(schema.meta.key, key));
else await db.insert(schema.meta).values({ key, value});
}

interface PromptJson {
id?: string; title_zh?: string; title_en?: string; category?: string;
category_zh?: string; author?: string; author_url?: string; url?: string;
text?: string; language?: string; date?: string;
}

async function runSyncPrompts(ctx: Ctx): Promise<{ count: number; total: number; error: string}> {
const db = ctx.db<typeof schema>();
try {
const resp = await fetch(
"https://raw.githubusercontent.com/apimodels/muse-video-prompts/main/data/prompts.json",
{ signal: AbortSignal.timeout(20000)},
);
if (!resp.ok) throw new Error(`数据源返回 ${resp.status}`);
const data = (await resp.json()) as PromptJson[];
if (!Array.isArray(data) || data.length === 0) throw new Error("数据源为空");
// 精选索引：每分类前 2 条，保留作者署名与原帖链接，不整库搬运。
const perCat = new Map<string, number>();
const picked: PromptJson[] = [];
for (const item of data) {
const cat = item.category?? "";
const n = perCat.get(cat)?? 0;
if (n >= 2) continue;
perCat.set(cat, n + 1);
picked.push(item);
}
await db.delete(schema.promptIndex);
for (const [i, item] of picked.entries()) {
await db.insert(schema.promptIndex).values({
extId: item.id?? `x-${i}`,
titleZh: (item.title_zh?? "").slice(0, 300),
titleEn: (item.title_en?? "").slice(0, 300),
category: item.category?? "",
categoryZh: item.category_zh?? "",
author: item.author?? "",
authorUrl: item.author_url?? "",
url: item.url?? "",
body: (item.text?? "").slice(0, 12000),
language: item.language?? "",
pubDate: item.date?? "",
});
}
await setMeta(ctx, "prompt_synced_at", new Date().toISOString());
await setMeta(ctx, "prompt_total", String(data.length));
ctx.invalidateQueries();
return { count: picked.length, total: data.length, error: ""};
} catch (e) {
return { count: 0, total: 0, error: e instanceof Error? e.message: String(e)};
}
}

export const Actions = {
bootstrap: defineAction({
description: "一次返回视频策划台全部数据：个人资料、提示词精选索引、分镜策划、生图预设、剧组/任务/文件记录与设置。",
request: z.object({}),
response: z.object({
profile: profileRow,
prompts: z.array(promptRow),
boards: z.array(boardRow),
shots: z.array(shotRow),
presets: z.array(presetRow),
records: z.array(recordRow),
meta: z.record(z.string(), z.string()),
}),
async handler(ctx) {
const db = ctx.db<typeof schema>();
const [profileRows, prompts, boards, shots, presets, metaRows, recordRows] =
await Promise.all([
db.select().from(schema.profile),
db.select().from(schema.promptIndex).orderBy(asc(schema.promptIndex.categoryZh), asc(schema.promptIndex.extId)),
db.select().from(schema.boards).orderBy(desc(schema.boards.id)),
db.select().from(schema.shots).orderBy(asc(schema.shots.boardId), asc(schema.shots.idx), asc(schema.shots.id)),
db.select().from(schema.presets).orderBy(desc(schema.presets.id)),
db.select().from(schema.meta),
db.select().from(schema.records).orderBy(desc(schema.records.id)).limit(2000),
]);
const p = profileRows[0];
return {
profile: p
? { accountName: p.accountName, positioning: p.positioning, platforms: p.platforms}
: { accountName: "", positioning: "", platforms: ""},
prompts,
boards: boards.map((r) => ({...r, createdAt: r.createdAt.getTime()})),
shots,
presets: presets.map((r) => ({...r, createdAt: r.createdAt.getTime()})),
meta: Object.fromEntries(metaRows.map((r) => [r.key, r.value])),
records: recordRows.map((r) => ({...r, createdAt: r.createdAt.getTime(), updatedAt: r.updatedAt.getTime()})),
};
},
}),

completeOnboarding: defineAction({
description: "完成首次使用引导：保存用户自己的昵称、账号定位与主平台，并标记已引导。",
request: z.object({
accountName: z.string().trim().max(80).default(""),
positioning: z.string().trim().max(200).default(""),
platforms: z.string().trim().max(200).default(""),
}),
response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
const db = ctx.db<typeof schema>();
const existing = await db.select().from(schema.profile);
const base = existing[0]
? { accountName: existing[0].accountName, positioning: existing[0].positioning, platforms: existing[0].platforms}
: { accountName: "", positioning: "", platforms: ""};
const merged = {
accountName: args.accountName || base.accountName,
positioning: args.positioning || base.positioning,
platforms: args.platforms || base.platforms,
};
if (existing.length) await db.update(schema.profile).set(merged).where(eq(schema.profile.id, 1));
else await db.insert(schema.profile).values({ id: 1,...merged});
await setMeta(ctx, "onboarded", "1");
ctx.invalidateQueries();
return { ok: true};
},
}),

saveSetting: defineAction({
description: "保存可配置设置：视频生成规则或引导完成标记。",
request: z.object({
key: z.enum(["video_rule", "onboarded"]),
value: z.string().max(4000),
}),
response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
await setMeta(ctx, args.key, args.value);
ctx.invalidateQueries();
return { ok: true};
},
}),

seedExamples: defineAction({
description: "载入明确标注\u3010示例\u3011的演示数据（策划/分镜/预设/任务/文件），可用 clearExamples 一键清空。",
request: z.object({}),
response: z.object({ ok: z.literal(true), added: z.number()}),
async handler(ctx): Promise<{ ok: true; added: number}> {
const db = ctx.db<typeof schema>();
const today = new Date();
const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let added = 0;
const existingBoards = await db.select().from(schema.boards);
if (!existingBoards.some((b) => b.title.startsWith("\u3010示例\u3011"))) {
const [board] = await db.insert(schema.boards).values({
title: "\u3010示例\u3011海边蓝调时刻特写", aspect: "16:9", status: "待审核",
referenceNotes: "示例：短发、红围巾（有参考图时把外观特征逐项写全）",
goal: "示例策划：演示五要素拆解与标准提示词审核",
}).returning();
if (board) {
await db.insert(schema.shots).values({
boardId: board.id, idx: 0, visual: "示例画面：人物望向海面", camera: "缓慢推近", duration: "0–5 秒",
voiceover: "", subtitle: "示例字幕",
elCamera: "特写，缓慢推近", elSubject: "人物侧脸，围巾被海风吹起",
elScene: "海边，蓝调时刻，天空渐变", elLight: "冷蓝环境光，面部柔光",
elStyle: "写实摄影，电影质感",
standardPrompt: "示例标准提示词：特写缓慢推近，人物侧脸望向海面，红围巾被海风吹起，海边蓝调时刻，冷蓝环境光面部柔光，写实摄影电影质感，画幅 16:9。",
});
added += 2;
}
await db.insert(schema.presets).values({
name: "\u3010示例\u3011海边人像预设", params: "{}",
prompt: "示例预设：写实摄影，半身中景，年轻女性身穿日常休闲装，自然微笑，回眸，背景是海边黄昏，自然光，画幅 16:9。",
});
added++;
await db.insert(schema.records).values([
{ module: "job", title: "\u3010示例\u3011把审核通过的提示词拿去生成", status: "待处理", date: fmt(today), data: JSON.stringify({ example: true, type: "生成", note: "示例任务：失败不自动重试，手动重新入队"})},
{ module: "file", title: "\u3010示例\u3011脚本合集.md", status: "", date: fmt(today), data: JSON.stringify({ example: true, path: "资料/脚本", note: "示例登记：只记清单，不读内容"})},
]);
added += 2;
}
ctx.invalidateQueries();
return { ok: true, added};
},
}),

clearExamples: defineAction({
description: "一键清空全部\u3010示例\u3011演示数据，不影响用户自己录入的内容。",
request: z.object({}),
response: z.object({ ok: z.literal(true), removed: z.number()}),
async handler(ctx): Promise<{ ok: true; removed: number}> {
const db = ctx.db<typeof schema>();
let removed = 0;
const isExample = (title: string) => title.startsWith("\u3010示例\u3011");
const boards = await db.select().from(schema.boards);
for (const b of boards.filter((x) => isExample(x.title))) {
const shots = await db.select().from(schema.shots).where(eq(schema.shots.boardId, b.id));
for (const sh of shots) { await db.delete(schema.shots).where(eq(schema.shots.id, sh.id)); removed++;}
await db.delete(schema.boards).where(eq(schema.boards.id, b.id)); removed++;
}
const presets = await db.select().from(schema.presets);
for (const p of presets.filter((x) => isExample(x.name))) {
await db.delete(schema.presets).where(eq(schema.presets.id, p.id)); removed++;
}
const recs = await db.select().from(schema.records);
for (const r of recs.filter((x) => isExample(x.title) || x.data.includes('"example":true'))) {
await db.delete(schema.records).where(eq(schema.records.id, r.id)); removed++;
}
ctx.invalidateQueries();
return { ok: true, removed};
},
}),

syncPrompts: defineAction({
description: "从 apimodels/muse-video-prompts 同步提示词精选索引（每分类 2 条，保留作者署名与原帖链接）。",
request: z.object({}),
response: z.object({ count: z.number(), total: z.number(), error: z.string()}),
async handler(ctx) {
return runSyncPrompts(ctx);
},
}),

saveBoard: defineAction({
description: "新增或更新一条视频策划（标题、画幅默认 16:9、参考外观、目标、状态）。",
request: z.object({
id: z.number().optional(), title: z.string().trim().min(1).max(300),
aspect: str(20), referenceNotes: str(4000), goal: str(1000), status: str(20),
}),
response: ok,
async handler(ctx, args): Promise<z.infer<typeof ok>> {
const db = ctx.db<typeof schema>();
const { id,...values} = args;
if (id) { await db.update(schema.boards).set(values).where(eq(schema.boards.id, id)); ctx.invalidateQueries(); return { ok: true, id};}
const [row] = await db.insert(schema.boards).values(values).returning();
ctx.invalidateQueries();
return { ok: true, id: row?.id?? 0};
},
}),
deleteBoard: defineAction({
description: "删除一条视频策划及其全部分镜。",
request: z.object({ id: z.number()}), response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
const db = ctx.db<typeof schema>();
await db.delete(schema.shots).where(eq(schema.shots.boardId, args.id));
await db.delete(schema.boards).where(eq(schema.boards.id, args.id));
ctx.invalidateQueries(); return { ok: true};
},
}),

saveShot: defineAction({
description: "新增或更新一个分镜（画面/运镜/时长/配音/字幕 + 五要素拆解 + 标准提示词）。",
request: z.object({
id: z.number().optional(), boardId: z.number(), idx: z.number().int().min(0).default(0),
visual: str(), camera: str(200), duration: str(60), voiceover: str(), subtitle: str(),
elCamera: str(), elSubject: str(), elScene: str(), elLight: str(), elStyle: str(),
standardPrompt: str(8000),
}),
response: ok,
async handler(ctx, args): Promise<z.infer<typeof ok>> {
const db = ctx.db<typeof schema>();
const { id,...values} = args;
if (id) { await db.update(schema.shots).set(values).where(eq(schema.shots.id, id)); ctx.invalidateQueries(); return { ok: true, id};}
const [row] = await db.insert(schema.shots).values(values).returning();
ctx.invalidateQueries();
return { ok: true, id: row?.id?? 0};
},
}),
deleteShot: defineAction({
description: "删除一个分镜。",
request: z.object({ id: z.number()}), response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
await ctx.db<typeof schema>().delete(schema.shots).where(eq(schema.shots.id, args.id));
ctx.invalidateQueries(); return { ok: true};
},
}),

savePreset: defineAction({
description: "保存一组生图参数预设（参数 JSON + 拼好的提示词文本）。",
request: z.object({
id: z.number().optional(), name: z.string().trim().min(1).max(200),
params: z.string().max(4000).default("{}"), prompt: str(4000),
}),
response: ok,
async handler(ctx, args): Promise<z.infer<typeof ok>> {
const db = ctx.db<typeof schema>();
const { id,...values} = args;
if (id) { await db.update(schema.presets).set(values).where(eq(schema.presets.id, id)); ctx.invalidateQueries(); return { ok: true, id};}
const [row] = await db.insert(schema.presets).values(values).returning();
ctx.invalidateQueries();
return { ok: true, id: row?.id?? 0};
},
}),
deletePreset: defineAction({
description: "删除一个生图参数预设。",
request: z.object({ id: z.number()}), response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
await ctx.db<typeof schema>().delete(schema.presets).where(eq(schema.presets.id, args.id));
ctx.invalidateQueries(); return { ok: true};
},
}),

saveRecord: defineAction({
description: "新增或更新一条通用记录（虚拟剧组/质量门/异步任务/文件清单，module 区分）。",
request: z.object({
id: z.number().optional(),
module: z.enum(["crew", "crew_gate", "job", "file"]),
title: z.string().trim().min(1).max(300),
status: str(40), date: str(20), data: z.string().max(8000).default("{}"),
}),
response: ok,
async handler(ctx, args): Promise<z.infer<typeof ok>> {
const db = ctx.db<typeof schema>();
const { id,...values} = args;
if (id) {
await db.update(schema.records).set({...values, updatedAt: new Date()}).where(eq(schema.records.id, id));
ctx.invalidateQueries(); return { ok: true, id};
}
const [row] = await db.insert(schema.records).values(values).returning();
ctx.invalidateQueries();
return { ok: true, id: row?.id?? 0};
},
}),
deleteRecord: defineAction({
description: "删除一条通用记录（剧组/质量门/任务/文件登记）。",
request: z.object({ id: z.number()}), response: okOnly,
async handler(ctx, args): Promise<z.infer<typeof okOnly>> {
await ctx.db<typeof schema>().delete(schema.records).where(eq(schema.records.id, args.id));
ctx.invalidateQueries(); return { ok: true};
},
}),
} satisfies ActionsModule;
