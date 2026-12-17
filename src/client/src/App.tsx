import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api } from "./api";
import {
ErrText, GhostBtn, Labeled, PLATFORMS, PrimaryBtn, useAct, type TabId,
} from "./lib";
import { ImageView, VideoView } from "./views-video";
import { CrewView, FilesView, JobsView, TemplatesView } from "./views-rest";

const TABS: { id: TabId; label: string; short: string; desc: string}[] = [
{ id: "video", label: "视频前期", short: "视频", desc: "提示词灵感库 · 分镜策划"},
{ id: "image", label: "生图参数台", short: "生图", desc: "调参数拼提示词"},
{ id: "crew", label: "虚拟剧组", short: "剧组", desc: "六角色分工 · 质量门"},
{ id: "templates", label: "模板菜单", short: "模板", desc: "模板入口 · 示例数据"},
{ id: "jobs", label: "异步任务队列", short: "任务", desc: "入队 · 超时 · 手动重试"},
{ id: "files", label: "文件清单登记", short: "文件", desc: "只记清单不读内容"},
];

export function App() {
const [tab, setTab] = useState<TabId>("video");
const query = useQuery({ queryKey: ["bootstrap"], queryFn: () => api.bootstrap({})});
const data = query.data;

const go = (t: TabId) => {
setTab(t);
window.scrollTo({ top: 0});
};

return (
<div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
<SafeAreaTopScrim backgroundColor="var(--bg)" />
<div className="mx-auto flex max-w-6xl">
<aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] px-3 py-6 md:flex">
<p className="font-serif-cn px-2 text-lg font-black leading-tight">AI<br />视频策划台</p>
<p className="px-2 pt-1 text-xs leading-5 text-[var(--dim)]">只策划，不生成；先审提示词，再去生成。</p>
<nav aria-label="模块导航" className="mt-5 space-y-0.5">
{TABS.map((t) => (
<button
key={t.id} type="button" aria-current={tab === t.id? "page": undefined}
onClick={() => go(t.id)}
className={`block w-full rounded-lg px-3 py-2 text-left ${
tab === t.id? "bg-[var(--ink)] text-[var(--bg)]": "text-[var(--dim)] hover:bg-[var(--surface2)]"
}`}
>
<span className="block text-sm font-semibold">{t.label}</span>
<span className="block text-xs opacity-75">{t.desc}</span>
</button>
))}
</nav>
<p className="mt-auto px-2 pt-4 text-xs leading-5 text-[var(--dim)]">
五要素拆解 → 审核 → 确认生成，默认 16:9。数据只存你自己的空间。
</p>
</aside>

<main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-12">
<div className="mb-4 md:hidden">
<p className="font-serif-cn text-xl font-black">AI 视频策划台</p>
<p className="text-xs text-[var(--dim)]">只策划，不生成；先审提示词，再去生成。</p>
</div>
{query.isPending && <p className="py-16 text-center text-sm text-[var(--dim)]">正在打开策划台…</p>}
{query.error && (
<div className="py-16 text-center">
<p className="text-sm text-[var(--danger)]">数据加载失败：{String(query.error)}</p>
<button type="button" onClick={() => query.refetch()}
className="mt-3 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]">
重试
</button>
</div>
)}
{data && tab === "video" && <VideoView data={data} />}
{data && tab === "image" && <ImageView data={data} />}
{data && tab === "crew" && <CrewView data={data} go={go} />}
{data && tab === "templates" && <TemplatesView data={data} go={go} />}
{data && tab === "jobs" && <JobsView data={data} />}
{data && tab === "files" && <FilesView data={data} />}
</main>
</div>

{data && data.meta.onboarded!== "1" &&!data.profile.accountName &&!data.profile.positioning && (
<Onboarding go={go} />
)}

<nav
aria-label="模块导航"
className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)] md:hidden"
>
<div className="grid grid-cols-6">
{TABS.map((t) => (
<button
key={t.id} type="button" aria-current={tab === t.id? "page": undefined}
aria-label={t.label}
onClick={() => go(t.id)}
className={`py-3 text-sm font-medium ${tab === t.id? "text-[var(--accent)]": "text-[var(--dim)]"}`}
>
{t.short}
</button>
))}
</div>
</nav>
</div>
);
}

function Onboarding({ go}: { go: (t: TabId) => void}) {
const [nickname, setNickname] = useState("");
const [positioning, setPositioning] = useState("");
const [platforms, setPlatforms] = useState<string[]>([]);
const [hint, setHint] = useState("");
const complete = useAct(
(args: Parameters<typeof api.completeOnboarding>[0]) => api.completeOnboarding(args),
() => go("video"),
);
const skip = useAct(
() => api.saveSetting({ key: "onboarded", value: "1"}),
() => go("video"),
);
const seed = useAct(() => api.seedExamples({}));

const togglePlatform = (p: string) =>
setPlatforms(platforms.includes(p)? platforms.filter((x) => x!== p): [...platforms, p]);

const start = async (withExamples: boolean) => {
if (!nickname.trim() &&!positioning.trim() && platforms.length === 0) {
setHint("至少填一项（昵称、定位或主平台），或者点「先逛逛」跳过。");
return;
}
setHint("");
if (withExamples) await seed.mutateAsync(undefined);
complete.mutate({
accountName: nickname.trim(),
positioning: positioning.trim(),
platforms: platforms.join(" + "),
});
};

return (
<div className="fixed inset-0 z-30 overflow-y-auto bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="首次使用引导">
<div className="mx-auto my-8 w-full max-w-lg rounded-2xl border-2 border-[var(--ink)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-xl">
<p className="text-sm text-[var(--dim)]">欢迎来到</p>
<h2 className="font-serif-cn mt-0.5 text-3xl font-black leading-tight">AI 视频策划台</h2>
<p className="mt-2 text-sm leading-6 text-[var(--dim)]">
给所有创作者的视频前期工作台：提示词灵感库、分镜策划、生图参数、虚拟剧组、模板、任务队列与文件清单。
只做策划不直接生成、不耗额度。先花半分钟填你自己的信息。
</p>
<div className="mt-4 space-y-3">
<Labeled label="你的昵称 / 账号名">
<input aria-label="你的昵称" className="field" value={nickname}
onChange={(e) => setNickname(e.target.value)} placeholder="例如：小林的 AI 实验室" />
</Labeled>
<Labeled label="账号定位（一句话）">
<input aria-label="账号定位" className="field" value={positioning}
onChange={(e) => setPositioning(e.target.value)} placeholder="例如：讲清 AI 工具与视频玩法的博主" />
</Labeled>
<div>
<span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">主平台（可多选）</span>
<div className="flex flex-wrap gap-1.5">
{PLATFORMS.map((p) => (
<button key={p} type="button" aria-pressed={platforms.includes(p)} onClick={() => togglePlatform(p)}
className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
platforms.includes(p)
? "bg-[var(--accent)] text-[var(--on-accent)]"
: "border border-[var(--border)] text-[var(--dim)]"
}`}>
{p}
</button>
))}
</div>
</div>
</div>
{hint && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{hint}</p>}
<ErrText error={complete.error || skip.error || seed.error} />
<div className="mt-5 flex flex-wrap gap-2">
<PrimaryBtn disabled={complete.isPending || seed.isPending} onClick={() => void start(false)}>
保存并开始
</PrimaryBtn>
<GhostBtn disabled={complete.isPending || seed.isPending} onClick={() => void start(true)}>
{seed.isPending? "载入中…": "载入示例数据看看"}
</GhostBtn>
<GhostBtn disabled={skip.isPending} onClick={() => skip.mutate(undefined)}>
先逛逛，跳过
</GhostBtn>
</div>
<p className="mt-3 text-xs leading-5 text-[var(--dim)]">
示例数据都标着{"\u3010示例\u3011"}，看懂用法后可在「模板菜单」页一键清空，不影响你自己的内容。
你的数据只存在你自己的空间里。
</p>
</div>
</div>
);
}
