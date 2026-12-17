import { useState } from "react";
import { api } from "./api";
import {
Chip, Empty, ErrText, GhostBtn, PrimaryBtn, SectionTitle,
fmtDate, moduleRecords, recData, todayStr, useAct, useDeleteRecord, useSaveRecord,
type Data, type TabId,
} from "./lib";

/* ---------------- 23 异步任务队列 ---------------- */

interface JobData { type?: string; note?: string; startedAt?: string; result?: string }

export function JobsView({ data }: { data: Data }) {
  const [form, setForm] = useState({ title: "", type: "生成", note: "" });
  const save = useSaveRecord(() => setForm({ title: "", type: "生成", note: "" }));
  const update = useSaveRecord();
  const del = useDeleteRecord();
  const jobs = moduleRecords(data, "job");
  const setStatus = (r: (typeof jobs)[number], status: string) => {
    const d = recData<JobData>(r);
    update.mutate({
      id: r.id, module: "job", title: r.title, status, date: r.date, data: JSON.stringify({ ...d, startedAt: status === "进行中" ? new Date().toISOString() : d.startedAt }),
    });
  };
  return (
    <div className="space-y-5">
      <section>
        <SectionTitle>异步任务队列</SectionTitle>
        <p className="text-sm leading-6 text-[var(--dim)]">
          生成/抓取类任务先入队、状态落库，防转圈卡住：进行中超过 30 分钟会提示超时；
          失败不自动重试，由你确认后手动重新入队。
        </p>
        <div className="mt-3 flex flex-wrap gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
          <select aria-label="任务类型" className="field w-28" value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {["生成", "抓取", "导出", "其他"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input aria-label="任务名称" className="field min-w-44 flex-1" value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="任务名称（必填）" />
          <input aria-label="任务备注" className="field min-w-36 flex-1" value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="备注" />
          <PrimaryBtn disabled={save.isPending || !form.title.trim()} onClick={() => save.mutate({
            module: "job", title: form.title.trim(), status: "待处理", date: todayStr(),       data: JSON.stringify({ type: form.type, note: form.note }),
          })}>入队</PrimaryBtn>
          <ErrText error={save.error} />
        </div>
      </section>
      <section>
        {jobs.length === 0 ? <Empty text="队列空着。长任务先入队再执行，状态一目了然。" /> : (
          <ul className="space-y-2">
            {jobs.map((r) => {
              const d = recData<JobData>(r);
              const runningMins = r.status === "进行中" && d.startedAt
                ? Math.floor((Date.now() - new Date(d.startedAt).getTime()) / 60000) : null;
              const overtime = runningMins != null && runningMins >= 30;
              return (
                <li key={r.id} className={`rounded-lg border px-3 py-2.5 ${overtime ? "border-[var(--danger)]" : "border-[var(--border)]"} bg-[var(--surface)]`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip tone="teal">{d.type ?? "任务"}</Chip>
                    <Chip tone={r.status === "失败" ? "danger" : r.status === "已完成" ? "teal" : r.status === "进行中" ? "accent" : "dim"}>
                      {r.status}
                    </Chip>
                    {runningMins != null && <span className="text-xs text-[var(--dim)]">已运行 {runningMins} 分钟</span>}
                    {overtime && <span className="text-xs font-medium text-[var(--danger)]">疑似超时，检查后手动处理</span>}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold">{r.title}</p>
                  {d.note && <p className="text-sm text-[var(--dim)]">{d.note}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {r.status === "待处理" && <PrimaryBtn onClick={() => setStatus(r, "进行中")}>开始执行</PrimaryBtn>}
                    {r.status === "进行中" && (
                      <>
                        <PrimaryBtn onClick={() => setStatus(r, "已完成")}>标记完成</PrimaryBtn>
                        <GhostBtn danger onClick={() => setStatus(r, "失败")}>标记失败</GhostBtn>
                      </>
                    )}
                    {r.status === "失败" && <GhostBtn onClick={() => setStatus(r, "待处理")}>手动重新入队</GhostBtn>}
                    <GhostBtn danger onClick={() => del.mutate(r.id)}>删除</GhostBtn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <ErrText error={update.error || del.error} />
      </section>
    </div>
  );
}

/* ---------------- 24 虚拟剧组 ---------------- */

const CREW_ROLES = [
  { role: "导演", duty: "定调、拆五要素、审标准提示词", deliverable: "分镜表 + 审核结论" },
  { role: "编剧", duty: "钩子、脚本、口播与字幕", deliverable: "脚本定稿" },
  { role: "摄影", duty: "镜头与运镜、画幅与参考图一致性", deliverable: "运镜清单" },
  { role: "美术", duty: "场景、服装、光影与色调", deliverable: "视觉参考板" },
  { role: "特效", duty: "转场、合成、生成参数", deliverable: "特效镜头清单" },
  { role: "声音", duty: "配音、配乐、音效与混音", deliverable: "音频轨" },
];
const QUALITY_GATES = [
  "五要素拆解完整（镜头/主体/场景/光影/风格）",
  "标准提示词已拼好并待审核",
  "参考图人物外观完整保留、未缩写",
  "画幅确认（默认 16:9）",
  "创作者已审核标准提示词并确认生成",
  "成片任务单已导出留档",
];
interface CrewData { owner?: string; status?: string }

export function CrewView({ data, go }: { data: Data; go: (t: TabId) => void }) {
  const save = useSaveRecord();
  const crew = moduleRecords(data, "crew");
  const gates = moduleRecords(data, "crew_gate");
  const gateDone = (label: string) => gates.find((g) => g.title === label)?.status === "已通过";
  const passed = QUALITY_GATES.filter(gateDone).length;

  const setRole = (role: string, patch: CrewData) => {
    const existing = crew.find((c) => c.title === role);
    const current = existing ? recData<CrewData>(existing) : {};
    save.mutate({
      id: existing?.id, module: "crew", title: role, status: patch.status ?? current.status ?? "待命",
      date: todayStr(), data: JSON.stringify({ ...current, ...patch }),
    });
  };
  const toggleGate = (label: string) => {
    const existing = gates.find((g) => g.title === label);
    save.mutate({
      id: existing?.id, module: "crew_gate", title: label,
      status: gateDone(label) ? "未通过" : "已通过",
      date: todayStr(), data: "{}",
    });
  };

  return (
    <div className="space-y-6">
      <section>
        <SectionTitle extra={<GhostBtn onClick={() => go("video")}>去策划台 →</GhostBtn>}>虚拟剧组</SectionTitle>
        <p className="text-sm leading-6 text-[var(--dim)]">
          六角色分工与五要素流程衔接：导演拆解审核、摄影管运镜、美术管光影色调，
          全部过质量门、审核确认后再复制到你常用的生成工具。
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CREW_ROLES.map(({ role, duty, deliverable }) => {
            const rec = crew.find((c) => c.title === role);
            const d = rec ? recData<CrewData>(rec) : {};
            return (
              <div key={role} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="flex items-center justify-between">
                  <p className="font-serif-cn text-base font-bold">{role}</p>
                  <select aria-label={`${role}状态`} className="field w-28" value={d.status ?? rec?.status ?? "待命"}
                    onChange={(e) => setRole(role, { status: e.target.value })}>
                    {["待命", "工作中", "已交付"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <p className="mt-1 text-sm text-[var(--dim)]">{duty}</p>
                <p className="text-sm text-[var(--dim)]">交付物：{deliverable}</p>
                <input aria-label={`${role}负责人`} className="field mt-2" defaultValue={d.owner ?? ""}
                  placeholder="负责人（人或模型名）"
                  onBlur={(e) => { if (e.target.value !== (d.owner ?? "")) setRole(role, { owner: e.target.value }); }} />
              </div>
            );
          })}
        </div>
        <ErrText error={save.error} />
      </section>
      <section>
        <SectionTitle extra={<Chip tone={passed === QUALITY_GATES.length ? "teal" : "accent"}>{passed}/{QUALITY_GATES.length} 已通过</Chip>}>
          质量检查门
        </SectionTitle>
        <ul className="space-y-1.5">
          {QUALITY_GATES.map((label) => (
            <li key={label}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
                <input type="checkbox" aria-label={label} className="h-5 w-5 accent-[var(--teal)]"
                  checked={gateDone(label)} onChange={() => toggleGate(label)} />
                <span className={gateDone(label) ? "text-[var(--dim)] line-through" : ""}>{label}</span>
              </label>
            </li>
          ))}
        </ul>
        {passed === QUALITY_GATES.length && (
          <p className="mt-3 rounded-lg border border-[var(--teal)] px-3 py-2 text-sm text-[var(--teal)]">
            全部质量门已通过，可以复制标准提示词去生成了。
          </p>
        )}
      </section>
    </div>
  );
}


/* ---------------- 13 文件清单登记（通用版） ---------------- */

export function FilesView({ data }: { data: Data }) {
  const [form, setForm] = useState({ name: "", path: "", note: "" });
  const save = useSaveRecord(() => setForm({ name: "", path: "", note: "" }));
  const del = useDeleteRecord();
  const manual = moduleRecords(data, "file");
  return (
    <div className="space-y-5">
      <section>
        <SectionTitle>文件清单登记</SectionTitle>
        <p className="text-sm leading-6 text-[var(--dim)]">
          登记你自己的工作文件清单（文件名、所在目录、用途备注），方便日后查找；
          这里只记清单、不读取文件内容，也不碰任何记忆或设置文件。文件本体在你自己的文件区打开。
        </p>
        {manual.length === 0 ? (
          <div className="mt-3">
            <Empty text="清单还空着。示例：登记「选题调研清单.md」，目录填「资料/调研」，备注写清用途。" />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {manual.map((r) => {
              const d = recData<{ path?: string; note?: string }>(r);
              return (
                <li key={r.id} className="flex items-start gap-2 px-3 py-2.5">
                  <div className="flex-1">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-[var(--dim)]">{d.path || "未填目录"} · 登记于 {fmtDate(r.date)}</p>
                    {d.note && <p className="mt-0.5 text-sm text-[var(--dim)]">{d.note}</p>}
                  </div>
                  <GhostBtn danger onClick={() => del.mutate(r.id)}>移除登记</GhostBtn>
                </li>
              );
            })}
          </ul>
        )}
        <ErrText error={del.error} />
      </section>
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
        <h3 className="mb-2 text-sm font-semibold">登记一个工作文件（只记清单，不读内容）</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input aria-label="文件名" className="field" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="文件名（必填），如 脚本合集.md" />
          <input aria-label="所在目录" className="field" value={form.path}
            onChange={(e) => setForm({ ...form, path: e.target.value })} placeholder="所在目录，如 资料/脚本" />
          <input aria-label="文件备注" className="field sm:col-span-2" value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="备注：这文件是干什么的" />
        </div>
        <div className="mt-2">
          <PrimaryBtn disabled={save.isPending || !form.name.trim()} onClick={() => save.mutate({
            module: "file", title: form.name.trim(), status: "", date: todayStr(),       data: JSON.stringify({ path: form.path, note: form.note }),
          })}>登记</PrimaryBtn>
          <ErrText error={save.error} />
        </div>
      </section>
    </div>
  );
}


/* ---------------- 模板菜单 ---------------- */

const TEMPLATES: { name: string; en: string; desc: string; tab: TabId; module: string }[] = [
  { name: "提示词工坊", en: "Prompt Studio", desc: "提示词分类收藏、一键复制", tab: "video", module: "视频前期 · 提示词灵感库" },
  { name: "AI 视频工作流", en: "AI Video Workflow", desc: "分镜表、逐镜提示词、交付清单", tab: "video", module: "视频前期 · 策划台" },
  { name: "五要素拆解", en: "Five-Element Breakdown", desc: "镜头/主体/场景/光影/风格拆解拼标准提示词", tab: "video", module: "视频前期 · 分镜编辑" },
  { name: "姿势提示词生成器", en: "Pose Prompt Generator", desc: "选姿势拼可粘贴提示词", tab: "image", module: "生图参数台" },
  { name: "参数预设库", en: "Preset Library", desc: "常用角色服装画风组合存预设", tab: "image", module: "生图参数台 · 预设" },
  { name: "虚拟剧组分工", en: "Virtual Crew", desc: "导演编剧摄影美术特效声音六角色", tab: "crew", module: "虚拟剧组" },
  { name: "质量检查门", en: "Quality Gates", desc: "生成前逐项核对，全部通过再生成", tab: "crew", module: "虚拟剧组 · 质量门" },
  { name: "任务队列", en: "Task Queue", desc: "长任务入队、超时提示、失败手动重试", tab: "jobs", module: "异步任务队列" },
  { name: "文件清单", en: "File Registry", desc: "登记工作文件清单，只记清单不读内容", tab: "files", module: "文件清单登记" },
];

export function TemplatesView({ data, go }: { data: Data; go: (t: TabId) => void }) {
  const [msg, setMsg] = useState("");
  const seed = useAct(() => api.seedExamples({}),
    (res) => setMsg(res.added ? `已载入 ${res.added} 条【示例】数据。` : "示例数据已经在了。"));
  const clear = useAct(() => api.clearExamples({}),
    (res) => setMsg(res.removed ? `已清空 ${res.removed} 条示例数据。` : "没有示例数据可清空。"));
  const modules: { name: string; tab: TabId; stat: string }[] = [
    { name: "视频前期", tab: "video", stat: `策划 ${data.boards.length} · 分镜 ${data.shots.length} · 提示词精选 ${data.prompts.length}` },
    { name: "生图参数台", tab: "image", stat: `预设 ${data.presets.length}` },
    { name: "虚拟剧组", tab: "crew", stat: `质量门 ${moduleRecords(data, "crew_gate").filter((r) => r.status === "已通过").length}/6 已通过` },
    { name: "异步任务队列", tab: "jobs", stat: `任务 ${moduleRecords(data, "job").length} · 失败 ${moduleRecords(data, "job").filter((r) => r.status === "失败").length}` },
    { name: "文件清单登记", tab: "files", stat: `已登记 ${moduleRecords(data, "file").length}` },
  ];
  return (
    <div className="space-y-7">
      <section>
        <SectionTitle>模板菜单</SectionTitle>
        <p className="text-sm leading-6 text-[var(--dim)]">
          常用创作模板与本空间六个模块的对应入口，点右侧直接跳到对应功能。模板灵感参考{" "}
          <a className="text-[var(--accent)] underline" href="https://github.com/coing-one/muse-space" target="_blank" rel="noreferrer">
            coing-one/muse-space ↗
          </a>。
        </p>
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {TEMPLATES.map((t) => (
            <li key={t.en} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.name} <span className="font-normal text-[var(--dim)]">{t.en}</span></p>
                <p className="text-sm text-[var(--dim)]">{t.desc}</p>
              </div>
              <GhostBtn onClick={() => go(t.tab)}>{t.module} →</GhostBtn>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle>本空间模块盘点</SectionTitle>
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3">
          {modules.map((m) => (
            <li key={m.tab} className="flex items-center gap-2 py-2.5 text-sm">
              <span className="flex-1 font-medium">{m.name}</span>
              <span className="text-[var(--dim)]">{m.stat}</span>
              <button type="button" className="font-medium text-[var(--accent)] underline" onClick={() => go(m.tab)}>打开</button>
            </li>
          ))}
        </ul>
        {(data.profile.accountName || data.profile.positioning) && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            当前创作者：{data.profile.accountName || "（未填昵称）"}
            {data.profile.positioning && ` · ${data.profile.positioning}`}
            {data.profile.platforms && ` · 主平台 ${data.profile.platforms}`}
          </p>
        )}
      </section>

      <section>
        <SectionTitle>示例数据</SectionTitle>
        <p className="text-sm leading-6 text-[var(--dim)]">
          示例都标着【示例】，看懂用法后一键清空，不影响你自己的内容。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <GhostBtn disabled={seed.isPending} onClick={() => seed.mutate(undefined)}>
            {seed.isPending ? "载入中…" : "载入示例数据"}
          </GhostBtn>
          <GhostBtn danger disabled={clear.isPending} onClick={() => clear.mutate(undefined)}>
            {clear.isPending ? "清空中…" : "一键清空示例"}
          </GhostBtn>
        </div>
        {msg && <p className="mt-2 text-sm text-[var(--teal)]">{msg}</p>}
        <ErrText error={seed.error || clear.error} />
      </section>

      <section>
        <SectionTitle>来源与边界</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-[var(--dim)]">
          <li>提示词精选索引来自 apimodels/muse-video-prompts（CC BY 4.0），每分类精选 2 条，保留作者署名与原帖链接，未整库搬运。</li>
          <li>本空间只做前期策划，不直接生图生视频、不消耗生成额度；推荐流程「五要素拆解 → 审核提示词 → 确认后生成」，默认画幅 16:9，规则可在视频前期页自定义。</li>
          <li>文件清单只登记文件名与备注，不读取文件内容；异步任务失败不自动重试，由你确认后手动重新入队。</li>
          <li>你的策划、预设与记录只存在你自己的空间里。</li>
        </ul>
      </section>
    </div>
  );
}
