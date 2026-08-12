const DEMO_FILES = [
  { name: "活动方案 final.pdf", path: "下载/活动方案 final.pdf", size: 6521374, modified: Date.now() - 86400000 * 3, ext: "pdf", category: "duplicate", reason: "内容完全相同", explanation: "它与“活动方案 final 2.pdf”的内容指纹一致。建议保留命名更清楚或最近使用的那份。", evidence: ["内容指纹完全一致", "同组共 2 个文件", "这份文件修改时间更早"], group: "demo-pdf" },
  { name: "活动方案 final 2.pdf", path: "下载/活动方案 final 2.pdf", size: 6521374, modified: Date.now() - 86400000, ext: "pdf", category: "duplicate", reason: "内容完全相同", explanation: "它与“活动方案 final.pdf”的内容指纹一致。建议保留命名更清楚或最近使用的那份。", evidence: ["内容指纹完全一致", "同组共 2 个文件", "这是同组中较新的文件"], group: "demo-pdf" },
  { name: "Figma.dmg", path: "下载/Figma.dmg", size: 537709772, modified: Date.now() - 86400000 * 22, ext: "dmg", category: "installer", reason: "这是 Mac 安装文件", explanation: "DMG 通常只在安装应用时使用。网页无法确认 Figma 是否已经安装，请先在“应用程序”中确认，再决定是否处理。", evidence: ["扩展名为 .dmg", "22 天前下载", "处理它不会等同于卸载应用"] },
  { name: "ZoomInstallerIT.pkg", path: "下载/ZoomInstallerIT.pkg", size: 130023424, modified: Date.now() - 86400000 * 64, ext: "pkg", category: "installer", reason: "这是 Mac 安装文件", explanation: "PKG 是 macOS 安装包格式。确认 Zoom 已经可以正常打开后，这个安装文件通常不再需要。", evidence: ["扩展名为 .pkg", "64 天未修改", "请先确认应用已安装"] },
  { name: "8qf2_release_v5.zip", path: "下载/8qf2_release_v5.zip", size: 697617203, modified: Date.now() - 86400000 * 9, ext: "zip", category: "unknown", reason: "可能是项目发布压缩包", explanation: "文件名含有 release 和版本号 v5，通常表示某个项目的第五版发布文件。建议先预览压缩包内容。", evidence: ["文件名包含 release", "带版本号 v5", "ZIP 压缩包可能包含交付材料"] },
  { name: "debug_20240518.log", path: "下载/debug_20240518.log", size: 1258291, modified: Date.now() - 86400000 * 78, ext: "log", category: "unknown", reason: "可能是调试日志", explanation: "LOG 文件通常记录软件运行或报错信息。如果近期没有排查问题的需要，可以加入整理清单。", evidence: ["扩展名为 .log", "文件名包含 debug", "78 天未修改"] }
];

const state = {
  files: [],
  filter: "all",
  search: "",
  selected: new Set(),
  queue: new Map(),
  activeId: null,
  folderName: "",
  demo: false,
  directoryHandle: null,
  lastMoves: [],
  organizeSelection: new Set()
};

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const els = {
  input: $("#folderInput"),
  welcome: $("#welcomeView"),
  results: $("#resultsView"),
  rows: $("#fileRows"),
  empty: $("#emptyState"),
  scan: $("#scanOverlay"),
  scanTitle: $("#scanTitle"),
  scanDetail: $("#scanDetail"),
  scanBar: $("#scanBar"),
  scanPercent: $("#scanPercent"),
  actionBar: $("#actionBar"),
  detail: $("#detailDialog"),
  queue: $("#queueDialog"),
  help: $("#helpDialog"),
  organize: $("#organizeDialog"),
  toast: $("#toast")
};

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[index]}`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function extOf(name) {
  const part = name.toLowerCase().split(".").pop();
  return part === name.toLowerCase() ? "" : part;
}

function ageDays(modified) {
  return Math.max(0, Math.floor((Date.now() - modified) / 86400000));
}

function updateScan(percent, title, detail) {
  els.scanBar.style.width = `${percent}%`;
  els.scanPercent.textContent = `${percent}%`;
  if (title) els.scanTitle.textContent = title;
  if (detail) els.scanDetail.textContent = detail;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.setTimeout(() => els.toast.classList.remove("show"), 2400);
}

function localExplanation(item) {
  const lower = item.name.toLowerCase();
  const days = ageDays(item.modified);
  if (["dmg", "pkg", "mpkg"].includes(item.ext)) {
    return {
      category: "installer",
      reason: "这是 Mac 安装文件",
      explanation: `${item.ext.toUpperCase()} 通常只在安装应用时使用。网页无法确认应用是否已安装，请先在“应用程序”中确认，再决定是否处理。`,
      evidence: [`扩展名为 .${item.ext}`, days ? `${days} 天未修改` : "最近下载", "处理安装包不会卸载已安装应用"]
    };
  }
  if (item.ext === "log" || lower.includes("debug") || lower.includes("crash")) {
    return {
      category: "unknown",
      reason: "可能是调试或错误日志",
      explanation: "这类文件通常由软件在运行或报错时产生。如果你近期不需要排查问题，可以考虑加入整理清单。",
      evidence: [`扩展名为 .${item.ext || "未知"}`, lower.includes("debug") ? "文件名包含 debug" : "文件名具有日志特征", days ? `${days} 天未修改` : "最近生成"]
    };
  }
  if (item.ext === "tmp" || item.ext === "temp" || lower.includes("cache")) {
    return {
      category: "unknown",
      reason: "可能是临时文件",
      explanation: "文件名或扩展名具有临时缓存特征。若相关应用已经关闭，可以先加入整理清单再确认。",
      evidence: ["文件名具有临时文件特征", days ? `${days} 天未修改` : "最近生成", "无法在网页中确认所属应用"]
    };
  }
  if (item.ext === "zip" && /(release|build|dist|export|delivery|final|v\d+)/i.test(lower)) {
    return {
      category: "unknown",
      reason: "可能是项目交付压缩包",
      explanation: "文件名含有发布、导出或版本线索，可能是某个项目的阶段性交付。建议先预览压缩包内容。",
      evidence: ["ZIP 压缩包", "文件名包含版本或交付线索", days ? `${days} 天未修改` : "最近下载"]
    };
  }
  const randomName = /[a-f0-9]{8,}|[_-]v?\d{2,}|^[a-z0-9_-]{14,}\./i.test(lower);
  if (randomName) {
    return {
      category: "unknown",
      reason: "文件名缺少可读线索",
      explanation: "这个名称更像系统生成的编号或构建产物。拣拣暂时无法仅凭文件名确认用途，建议先预览。",
      evidence: ["文件名包含较长编号", `文件类型为 ${item.ext ? `.${item.ext}` : "未知"}`, days ? `${days} 天未修改` : "最近下载"]
    };
  }
  return { category: "other", reason: "暂未发现问题", explanation: "没有发现明显的重复、安装包或陌生命名特征。", evidence: ["文件名可读", "未命中本地整理规则"] };
}

async function sha256(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function analyseFiles(fileList) {
  const raw = [...fileList]
    .filter(entry => !(entry.file || entry).name.startsWith("."))
    .map((entry, index) => {
      const file = entry.file || entry;
      const relativeParts = entry.relativeParts || (file.webkitRelativePath ? file.webkitRelativePath.split("/").slice(1) : [file.name]);
      const path = `${state.folderName}/${relativeParts.join("/")}`;
      const base = { id: index + 1, file, relativeParts, name: file.name, path, size: file.size, modified: file.lastModified, ext: extOf(file.name) };
      return { ...base, ...localExplanation(base) };
    });

  const sizeGroups = new Map();
  raw.forEach(item => {
    if (!item.size) return;
    const group = sizeGroups.get(item.size) || [];
    group.push(item);
    sizeGroups.set(item.size, group);
  });
  const candidates = [...sizeGroups.values()].filter(group => group.length > 1);
  let processed = 0;

  for (const group of candidates) {
    const hashGroups = new Map();
    for (const item of group) {
      let hash;
      if (item.size <= 120 * 1024 * 1024 && window.crypto?.subtle) {
        try { hash = await sha256(item.file); } catch { hash = null; }
      }
      const key = hash || `same-size:${item.size}`;
      const hashGroup = hashGroups.get(key) || [];
      hashGroup.push(item);
      hashGroups.set(key, hashGroup);
      processed += 1;
      updateScan(38 + Math.round((processed / Math.max(1, candidates.flat().length)) * 47), "正在核对重复内容…", `已核对 ${processed} 个同大小文件`);
    }
    hashGroups.forEach((items, key) => {
      if (items.length < 2) return;
      const exact = !key.startsWith("same-size:");
      items.forEach(item => {
        item.category = "duplicate";
        item.group = key;
        item.exactDuplicate = exact;
        item.reason = exact ? "内容完全相同" : "大小相同，建议核对";
        item.explanation = exact
          ? `它与同组 ${items.length - 1} 个文件的 SHA-256 内容指纹完全一致。`
          : `这些大文件大小完全相同。为避免浏览器占用过多内存，体验版没有读取全部内容，请在 Finder 中进一步确认。`;
        item.evidence = exact
          ? ["SHA-256 内容指纹一致", `同组共 ${items.length} 个文件`, "不是只比较文件名"]
          : ["文件大小完全一致", `单个文件大于 ${formatBytes(120 * 1024 * 1024)}`, "当前结论为疑似重复"];
      });
    });
  }
  return raw;
}

async function runRealScan(fileList) {
  if (!fileList.length) return;
  state.demo = false;
  const firstFile = fileList[0]?.file || fileList[0];
  state.folderName = state.directoryHandle?.name || firstFile?.webkitRelativePath?.split("/")[0] || "所选文件夹";
  state.selected.clear();
  els.scan.classList.remove("hidden");
  updateScan(8, "正在读取文件列表…", `已选择 ${fileList.length} 个文件`);
  await new Promise(resolve => setTimeout(resolve, 180));
  updateScan(28, "正在识别文件类型…", "安装包与陌生文件名均在本地判断");
  await new Promise(resolve => setTimeout(resolve, 120));
  state.files = await analyseFiles(fileList);
  updateScan(91, "正在整理建议…", "没有文件被上传或移动");
  await new Promise(resolve => setTimeout(resolve, 220));
  updateScan(100, "体检完成", `共分析 ${state.files.length} 个文件`);
  await new Promise(resolve => setTimeout(resolve, 260));
  els.scan.classList.add("hidden");
  showResults();
}

async function runDemo() {
  state.demo = true;
  state.directoryHandle = null;
  state.folderName = "下载（示例）";
  state.selected.clear();
  els.scan.classList.remove("hidden");
  const steps = [
    [16, "正在读取文件列表…", "示例数据不会读取你的 Mac"],
    [42, "正在计算内容指纹…", "找到 1 组相同内容"],
    [70, "正在识别安装文件…", "发现 DMG 与 PKG"],
    [91, "正在翻译陌生文件名…", "根据文件名给出本地解释"],
    [100, "体检完成", "这是可交互的示例结果"]
  ];
  for (const [percent, title, detail] of steps) {
    updateScan(percent, title, detail);
    await new Promise(resolve => setTimeout(resolve, 280));
  }
  state.files = DEMO_FILES.map((item, index) => ({ ...item, id: index + 1, exactDuplicate: item.category === "duplicate", relativeParts: [item.name] }));
  els.scan.classList.add("hidden");
  showResults();
}

function actionableFiles() {
  return state.files.filter(item => item.category !== "other");
}

function reclaimable(item) {
  if (item.category === "duplicate") {
    const group = state.files.filter(file => file.group && file.group === item.group);
    const newest = [...group].sort((a, b) => b.modified - a.modified)[0];
    return item.id !== newest.id;
  }
  return item.category === "installer";
}

function safeDuplicate(item) {
  if (item.category !== "duplicate" || !item.exactDuplicate || !reclaimable(item)) return false;
  const group = state.files.filter(file => file.group && file.group === item.group);
  return group.some(file => file.id !== item.id);
}

function updateSummary() {
  const actionable = actionableFiles();
  const duplicate = actionable.filter(item => item.category === "duplicate");
  const installer = actionable.filter(item => item.category === "installer");
  const unknown = actionable.filter(item => item.category === "unknown");
  const reclaim = actionable.filter(reclaimable).reduce((sum, item) => sum + item.size, 0);
  const total = state.files.reduce((sum, item) => sum + item.size, 0);
  const percent = total ? Math.min(100, Math.round(reclaim / total * 100)) : 0;

  $("#allCount").textContent = actionable.length;
  $("#duplicateCount").textContent = duplicate.length;
  $("#installerCount").textContent = installer.length;
  $("#unknownCount").textContent = unknown.length;
  $("#duplicateMetric").textContent = duplicate.length;
  $("#installerMetric").textContent = installer.length;
  $("#unknownMetric").textContent = unknown.length;
  $("#reclaimSize").textContent = formatBytes(reclaim);
  $("#spacePercent").textContent = `${percent}%`;
  $("#spaceLabel").textContent = formatBytes(reclaim);
  $(".disk-ring").style.background = `conic-gradient(var(--coral) ${percent * 3.6}deg, #ddd9d1 0deg)`;
  $(".summary-meter").style.background = `conic-gradient(var(--coral) ${percent * 3.6}deg, #373632 0deg)`;
  $("#summarySentence").textContent = actionable.length
    ? `${duplicate.length} 个重复项、${installer.length} 个安装包、${unknown.length} 个陌生文件需要判断`
    : "没有发现明显需要处理的文件。";
  $("#resultTitle").textContent = `${state.folderName}体检完成`;
  $("#resultMeta").textContent = `${state.demo ? "示例模式" : "真实文件夹"} · 分析 ${state.files.length} 个文件 · 结果只保留在当前页面`;
}

function filteredFiles() {
  return actionableFiles().filter(item => {
    const matchesFilter = state.filter === "all" || item.category === state.filter;
    const matchesSearch = !state.search || item.name.toLowerCase().includes(state.search.toLowerCase());
    return matchesFilter && matchesSearch;
  });
}

function renderRows() {
  const items = filteredFiles();
  els.rows.innerHTML = items.map(item => `
    <article class="file-row">
      <div class="file-main">
        <input class="file-check" type="checkbox" data-id="${item.id}" aria-label="选择 ${escapeHtml(item.name)}" ${state.selected.has(item.id) ? "checked" : ""}>
        <span class="file-icon ${escapeHtml(item.ext)}">${escapeHtml((item.ext || "FILE").slice(0, 4).toUpperCase())}</span>
        <div class="file-copy"><strong title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong><small title="${escapeHtml(item.path)}">${escapeHtml(item.path)}</small></div>
      </div>
      <div class="judgement ${item.category}"><i></i><span>${escapeHtml(item.reason)}</span></div>
      <span class="file-size">${formatBytes(item.size)}</span>
      <button class="row-button" data-detail="${item.id}">查看依据</button>
    </article>
  `).join("");
  els.empty.classList.toggle("hidden", items.length > 0);
  $$(".file-check").forEach(input => input.addEventListener("change", event => {
    const id = Number(event.currentTarget.dataset.id);
    event.currentTarget.checked ? state.selected.add(id) : state.selected.delete(id);
    updateActionBar();
  }));
  $$("[data-detail]").forEach(button => button.addEventListener("click", () => openDetail(Number(button.dataset.detail))));
}

function setFilter(filter) {
  state.filter = filter;
  $$(".side-item[data-filter]").forEach(button => button.classList.toggle("active", button.dataset.filter === filter));
  $$(".tab").forEach(button => button.classList.toggle("active", button.dataset.tab === filter));
  renderRows();
}

function showResults() {
  els.welcome.classList.add("hidden");
  els.results.classList.remove("hidden");
  state.filter = "all";
  state.search = "";
  $("#searchInput").value = "";
  updateSummary();
  setFilter("all");
  updateActionBar();
  updateAccessNote();
}

function updateAccessNote() {
  const writable = Boolean(state.directoryHandle);
  $("#accessNote").classList.toggle("hidden", writable);
  $("#organizeButton").textContent = state.demo ? "体验一键整理" : writable ? "一键安全整理" : "开启一键整理";
}

function updateActionBar() {
  const selected = state.files.filter(item => state.selected.has(item.id));
  $("#selectedCount").textContent = selected.length;
  $("#selectedSize").textContent = formatBytes(selected.reduce((sum, item) => sum + item.size, 0));
  els.actionBar.classList.toggle("visible", selected.length > 0);
}

function openDetail(id) {
  const item = state.files.find(file => file.id === id);
  if (!item) return;
  state.activeId = id;
  $("#detailIcon").textContent = (item.ext || "FILE").slice(0, 4).toUpperCase();
  $("#detailIcon").className = `file-icon ${item.ext}`;
  $("#detailCategory").textContent = ({ duplicate: "重复文件", installer: "安装文件", unknown: "陌生文件" })[item.category];
  $("#detailName").textContent = item.name;
  $("#detailPath").textContent = item.path;
  $("#detailReason").textContent = item.reason;
  $("#detailExplanation").textContent = item.explanation;
  $("#detailEvidence").innerHTML = item.evidence.map(value => `<div class="evidence-item">${escapeHtml(value)}</div>`).join("");
  els.detail.showModal();
}

function addSelectedToQueue(ids) {
  ids.forEach(id => {
    const item = state.files.find(file => file.id === id);
    if (item) state.queue.set(`${state.folderName}:${item.path}`, { ...item, folder: state.folderName });
  });
  state.selected.clear();
  updateActionBar();
  renderRows();
  renderQueue();
  showToast(`已加入整理清单 · ${ids.length} 项`);
}

function renderQueue() {
  const items = [...state.queue.entries()];
  $("#queueCount").textContent = items.length;
  $("#queueList").innerHTML = items.length ? items.map(([key, item]) => `
    <div class="queue-row">
      <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.reason)} · ${formatBytes(item.size)}</small></div>
      <small>${escapeHtml(item.folder)}</small>
      <button data-remove-key="${escapeHtml(key)}" aria-label="移除">×</button>
    </div>
  `).join("") : '<div class="queue-empty">还没有文件加入清单</div>';
  $$("[data-remove-key]").forEach(button => button.addEventListener("click", () => {
    state.queue.delete(button.dataset.removeKey);
    renderQueue();
  }));
}

function csvContent(items) {
  const quote = value => `"${String(value).replaceAll('"', '""')}"`;
  return [
    ["文件名", "相对路径", "大小", "分类", "建议"].map(quote).join(","),
    ...items.map(item => [item.name, item.path, item.size, item.category, item.reason].map(quote).join(","))
  ].join("\n");
}

function downloadText(content, filename, type = "text/plain;charset=utf-8") {
  const blob = new Blob(["\ufeff", content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportReport() {
  const items = actionableFiles();
  downloadText(csvContent(items), `拣拣-${state.folderName}-体检报告.csv`, "text/csv;charset=utf-8");
  showToast("体检报告已下载");
}

async function collectFilesFromDirectory(directoryHandle, prefix = []) {
  const files = [];
  for await (const [name, handle] of directoryHandle.entries()) {
    if (name === "拣拣暂存区" || name.startsWith(".")) continue;
    if (handle.kind === "file") {
      const file = await handle.getFile();
      files.push({ file, relativeParts: [...prefix, name] });
    } else if (handle.kind === "directory") {
      files.push(...await collectFilesFromDirectory(handle, [...prefix, name]));
    }
  }
  return files;
}

async function openWritableFolder() {
  if (!window.showDirectoryPicker) {
    showToast("一键整理需要 Mac Chrome；当前浏览器仍可体检和导出清单");
    els.help.showModal();
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: "readwrite" });
    if (state.lastMoves.length && handle !== state.directoryHandle) {
      $("#undoTitle").textContent = `上个文件夹还有 ${state.lastMoves.length} 项可撤销`;
      $("#undoCopy").textContent = "切换文件夹不会丢失本次撤销入口；暂存文件仍保留在原文件夹中。";
      $("#undoButton").dataset.mode = "undo";
      $("#undoButton").textContent = "撤销上次整理";
      $("#undoBanner").classList.remove("hidden");
    }
    state.directoryHandle = handle;
    state.folderName = handle.name;
    const files = await collectFilesFromDirectory(handle);
    await runRealScan(files);
  } catch (error) {
    if (error?.name !== "AbortError") showToast("没有获得文件夹整理权限");
  }
}

function openFolderPicker() {
  if (window.showDirectoryPicker) {
    openWritableFolder();
  } else {
    els.input.value = "";
    els.input.click();
  }
}

function defaultOrganizeItems() {
  return actionableFiles().filter(safeDuplicate);
}

function renderOrganizeDialog() {
  const candidates = actionableFiles().filter(item => safeDuplicate(item) || item.category === "installer");
  state.organizeSelection = new Set(defaultOrganizeItems().map(item => item.id));
  $("#organizeConsent").checked = false;
  $("#confirmOrganizeButton").disabled = true;
  $("#organizeList").innerHTML = candidates.length ? candidates.map(item => `
    <label class="organize-row">
      <input type="checkbox" data-organize-id="${item.id}" ${state.organizeSelection.has(item.id) ? "checked" : ""}>
      <span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.category === "installer" ? "安装包 · 默认不选，请确认应用已安装" : "确定重复 · 保留同组最新文件")}</small></span>
      <em>${formatBytes(item.size)}</em>
    </label>
  `).join("") : '<div class="queue-empty">没有适合一键整理的确定项</div>';
  $$("[data-organize-id]").forEach(input => input.addEventListener("change", event => {
    const id = Number(event.currentTarget.dataset.organizeId);
    event.currentTarget.checked ? state.organizeSelection.add(id) : state.organizeSelection.delete(id);
    updateOrganizeSummary();
  }));
  updateOrganizeSummary();
}

function updateOrganizeSummary() {
  const selected = state.files.filter(item => state.organizeSelection.has(item.id));
  $("#organizeCount").textContent = selected.length;
  $("#organizeSize").textContent = formatBytes(selected.reduce((sum, item) => sum + item.size, 0));
}

function openOrganizeDialog() {
  if (state.demo) {
    renderOrganizeDialog();
    els.organize.showModal();
    return;
  }
  if (!state.directoryHandle) {
    openWritableFolder();
    return;
  }
  renderOrganizeDialog();
  els.organize.showModal();
}

async function directoryForParts(rootHandle, parts, create = false) {
  let handle = rootHandle;
  for (const part of parts) handle = await handle.getDirectoryHandle(part, { create });
  return handle;
}

async function uniqueFileName(directoryHandle, name) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = name;
  let index = 1;
  while (true) {
    try {
      await directoryHandle.getFileHandle(candidate);
      candidate = `${stem} (${index})${ext}`;
      index += 1;
    } catch (error) {
      if (error?.name === "NotFoundError") return candidate;
      if (error?.name === "TypeMismatchError") {
        candidate = `${stem} (${index})${ext}`;
        index += 1;
        continue;
      }
      throw error;
    }
  }
}

async function copyFileToHandle(file, destinationHandle) {
  const writable = await destinationHandle.createWritable();
  try {
    await writable.write(file);
    await writable.close();
  } catch (error) {
    await writable.abort();
    throw error;
  }
  const copied = await destinationHandle.getFile();
  if (copied.size !== file.size) throw new Error(`复制校验失败：${file.name}`);
}

async function moveToQuarantine(item, quarantineRoot) {
  const sourceParts = item.relativeParts || [item.name];
  const sourceParentParts = sourceParts.slice(0, -1);
  const sourceName = sourceParts.at(-1);
  const sourceParent = await directoryForParts(state.directoryHandle, sourceParentParts);
  const liveSourceHandle = await sourceParent.getFileHandle(sourceName);
  const liveFile = await liveSourceHandle.getFile();
  if (liveFile.size !== item.size || liveFile.lastModified !== item.modified) {
    throw new Error(`${item.name} 在扫描后发生了变化，请重新体检`);
  }
  if (item.exactDuplicate && item.group && liveFile.size <= 120 * 1024 * 1024) {
    const liveHash = await sha256(liveFile);
    if (liveHash !== item.group) throw new Error(`${item.name} 的内容发生了变化，请重新体检`);
  }
  const destinationParent = await directoryForParts(quarantineRoot, sourceParentParts, true);
  const destinationName = await uniqueFileName(destinationParent, sourceName);
  const destinationFileHandle = await destinationParent.getFileHandle(destinationName, { create: true });
  try {
    await copyFileToHandle(liveFile, destinationFileHandle);
  } catch (error) {
    await destinationParent.removeEntry(destinationName).catch(() => {});
    throw error;
  }
  try {
    await sourceParent.removeEntry(sourceName);
  } catch (error) {
    await destinationParent.removeEntry(destinationName).catch(() => {});
    throw error;
  }
  return { item, rootHandle: state.directoryHandle, sourceParts, destinationParts: [...sourceParentParts, destinationName] };
}

async function executeOrganize() {
  const selected = state.files.filter(item => state.organizeSelection.has(item.id));
  if (!selected.length) return showToast("还没有勾选要整理的文件");
  if (state.demo) {
    els.organize.close();
    return showToast(`示例：会把 ${selected.length} 个文件搬进暂存区；没有改动真实文件`);
  }
  const permission = await state.directoryHandle.requestPermission({ mode: "readwrite" });
  if (permission !== "granted") return showToast("需要文件夹写入权限才能整理");
  els.organize.close();
  els.scan.classList.remove("hidden");
  const completedThisRun = [];
  try {
    const quarantine = await state.directoryHandle.getDirectoryHandle("拣拣暂存区", { create: true });
    for (let index = 0; index < selected.length; index += 1) {
      const item = selected[index];
      updateScan(Math.round((index / selected.length) * 90), "正在安全整理…", `正在搬移 ${item.name}`);
      const move = await moveToQuarantine(item, quarantine);
      state.lastMoves.push(move);
      completedThisRun.push(move);
    }
    updateScan(100, "整理完成", "文件已搬进“拣拣暂存区”");
    const remainingFiles = await collectFilesFromDirectory(state.directoryHandle);
    state.files = await analyseFiles(remainingFiles);
    state.selected.clear();
    updateSummary();
    renderRows();
    $("#undoTitle").textContent = `本页已安全整理 ${state.lastMoves.length} 个文件`;
    $("#undoCopy").textContent = `本次释放原位置 ${formatBytes(selected.reduce((sum, item) => sum + item.size, 0))}，文件仍在“拣拣暂存区”。`;
    $("#undoButton").dataset.mode = "undo";
    $("#undoButton").textContent = "撤销本次整理";
    $("#undoBanner").classList.remove("hidden");
    showToast(`整理完成 · ${selected.length} 个文件可以撤销`);
  } catch (error) {
    if (completedThisRun.length) {
      const remainingFiles = await collectFilesFromDirectory(state.directoryHandle);
      state.files = await analyseFiles(remainingFiles);
      state.selected.clear();
      updateSummary();
      renderRows();
      $("#undoTitle").textContent = `本批完成 ${completedThisRun.length} 项后停止`;
      $("#undoCopy").textContent = "已完成的项目仍在“拣拣暂存区”，可点击撤销恢复。";
      $("#undoButton").dataset.mode = "undo";
      $("#undoButton").textContent = "撤销已完成项";
      $("#undoBanner").classList.remove("hidden");
    }
    showToast(`整理已停止：${error.message || "文件操作失败"}`);
  } finally {
    els.scan.classList.add("hidden");
  }
}

async function undoLastOrganize() {
  if ($("#undoButton").dataset.mode === "dismiss") {
    if (state.lastMoves.length) {
      $("#undoTitle").textContent = `还有 ${state.lastMoves.length} 项等待恢复`;
      $("#undoCopy").textContent = "部分文件已恢复；请点击继续撤销剩余项目。";
      $("#undoBanner").classList.remove("hidden");
    } else {
      $("#undoBanner").classList.add("hidden");
    }
    return;
  }
  if (!state.lastMoves.length) return showToast("当前没有可撤销的真实整理");
  els.scan.classList.remove("hidden");
  try {
    const restored = [];
    const totalMoves = state.lastMoves.length;
    for (let index = state.lastMoves.length - 1; index >= 0; index -= 1) {
      const move = state.lastMoves[index];
      const rootHandle = move.rootHandle;
      const permission = await rootHandle.requestPermission({ mode: "readwrite" });
      if (permission !== "granted") throw new Error(`需要“${rootHandle.name}”的写入权限`);
      const quarantine = await rootHandle.getDirectoryHandle("拣拣暂存区");
      updateScan(Math.round(((totalMoves - index) / totalMoves) * 90), "正在撤销整理…", `正在恢复 ${move.item.name}`);
      const sourceParent = await directoryForParts(rootHandle, move.sourceParts.slice(0, -1), true);
      const sourceName = await uniqueFileName(sourceParent, move.sourceParts.at(-1));
      const quarantineParent = await directoryForParts(quarantine, move.destinationParts.slice(0, -1));
      const quarantineHandle = await quarantineParent.getFileHandle(move.destinationParts.at(-1));
      const file = await quarantineHandle.getFile();
      const restoredHandle = await sourceParent.getFileHandle(sourceName, { create: true });
      try {
        await copyFileToHandle(file, restoredHandle);
      } catch (error) {
        await sourceParent.removeEntry(sourceName).catch(() => {});
        throw error;
      }
      await quarantineParent.removeEntry(move.destinationParts.at(-1));
      restored.push(file);
      state.lastMoves.splice(index, 1);
    }
    $("#undoBanner").classList.add("hidden");
    if (state.directoryHandle) {
      const files = await collectFilesFromDirectory(state.directoryHandle);
      state.files = await analyseFiles(files);
      updateSummary();
      renderRows();
    }
    showToast(`已恢复 ${restored.length} 个文件`);
  } catch (error) {
    showToast(`撤销未完成：${error.message || "文件操作失败"}`);
  } finally {
    els.scan.classList.add("hidden");
  }
}

$("#pickFolderButton").addEventListener("click", openFolderPicker);
$("#rescanButton").addEventListener("click", openFolderPicker);
els.input.addEventListener("change", event => runRealScan(event.target.files));
$("#demoButton").addEventListener("click", runDemo);
$("#helpButton").addEventListener("click", () => els.help.showModal());
$("#organizeButton").addEventListener("click", openOrganizeDialog);
$("#upgradeAccessButton").addEventListener("click", openWritableFolder);
$("#organizeConsent").addEventListener("change", event => {
  $("#confirmOrganizeButton").disabled = !event.currentTarget.checked;
});
$("#confirmOrganizeButton").addEventListener("click", executeOrganize);
$("#undoButton").addEventListener("click", undoLastOrganize);
$("#queueButton").addEventListener("click", () => { renderQueue(); els.queue.showModal(); });
$("#exportButton").addEventListener("click", exportReport);
$("#searchInput").addEventListener("input", event => { state.search = event.target.value; renderRows(); });
$$(".side-item[data-filter]").forEach(button => button.addEventListener("click", () => {
  if (els.results.classList.contains("hidden")) return;
  setFilter(button.dataset.filter);
}));
$$(".tab").forEach(button => button.addEventListener("click", () => setFilter(button.dataset.tab)));
$$("[data-filter-jump]").forEach(button => button.addEventListener("click", () => setFilter(button.dataset.filterJump)));
$("#clearSelection").addEventListener("click", () => { state.selected.clear(); renderRows(); updateActionBar(); });
$("#addQueueButton").addEventListener("click", () => addSelectedToQueue([...state.selected]));
$("#detailQueueButton").addEventListener("click", () => {
  addSelectedToQueue([state.activeId]);
  els.detail.close();
});
$("#copyQueueButton").addEventListener("click", async () => {
  const text = [...state.queue.values()].map(item => `${item.path} — ${item.reason}`).join("\n");
  if (!text) return showToast("清单还是空的");
  try { await navigator.clipboard.writeText(text); showToast("整理清单已复制"); }
  catch { downloadText(text, "拣拣-整理清单.txt"); showToast("已下载文本清单"); }
});
$("#downloadQueueButton").addEventListener("click", () => {
  const items = [...state.queue.values()];
  if (!items.length) return showToast("清单还是空的");
  downloadText(csvContent(items), "拣拣-整理清单.csv", "text/csv;charset=utf-8");
});
$$("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
$$("dialog").forEach(dialog => dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); }));
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "o") {
    event.preventDefault();
    openFolderPicker();
  }
});

renderQueue();
