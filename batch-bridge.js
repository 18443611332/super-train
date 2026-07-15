const batchEls = {
  folder: $('batchFolderInput'),
  summary: $('batchSummary'),
  list: $('batchList'),
  prev: $('prevImageBtn'),
  next: $('nextImageBtn'),
  run: $('runBatchYoloBtn'),
  export: $('exportBatchBtn'),
  clear: $('clearBatchBtn')
};

const Batch = {
  items: [],
  index: -1,
  running: false,
  folderName: ''
};

function batchCurrent() {
  return Batch.index >= 0 ? Batch.items[Batch.index] : null;
}

function batchImageFiles(fileList) {
  return [...(fileList || [])]
    .filter((file) => file && ((file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|bmp|webp)$/i.test(file.name)))
    .sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'zh-CN'));
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败：' + file.name));
    reader.readAsDataURL(file);
  });
}

function dataUrlToImage(dataURL) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败。'));
    img.src = dataURL;
  });
}

function batchEnsureSnapshot(item) {
  if (!item.snapshot) {
    item.snapshot = {
      imageName: item.name,
      imageSize: null,
      annotations: [],
      meta: { time: '未定义', weather: '未定义', scene: '未定义' },
      labels: [...S.labels],
      label: S.label || 'car'
    };
  }
  return item.snapshot;
}

function batchMetrics(snapshot) {
  const anns = snapshot?.annotations || [];
  let issueCount = 0;
  anns.forEach((ann) => {
    if (typeof issues === 'function') issueCount += issues(ann).length;
  });
  const pending = anns.filter((ann) => ann.source !== 'manual' && !ann.reviewed).length;
  const passed = anns.length > 0 && pending === 0 && issueCount === 0;
  return {
    count: anns.length,
    pending,
    issueCount,
    passed,
    reviewedRatio: anns.length ? (anns.length - pending) / anns.length : 0
  };
}

function batchSyncCurrentFromCanvas() {
  const item = batchCurrent();
  if (!item || !S.imgData) return;
  const snapshot = batchEnsureSnapshot(item);
  snapshot.imageName = S.imgName || item.name;
  snapshot.imageSize = S.img ? { width: S.img.width, height: S.img.height } : snapshot.imageSize;
  snapshot.annotations = clone(S.anns || []);
  snapshot.meta = clone(S.meta || { time: '未定义', weather: '未定义', scene: '未定义' });
  snapshot.labels = [...new Set(S.labels || [])];
  snapshot.label = S.label || snapshot.label;
  item.metrics = batchMetrics(snapshot);
}

async function batchEnsureData(item) {
  if (!item.dataURL) item.dataURL = await fileToDataURL(item.file);
  if (!item.image) item.image = await dataUrlToImage(item.dataURL);
  const snapshot = batchEnsureSnapshot(item);
  if (!snapshot.imageSize && item.image) snapshot.imageSize = { width: item.image.width, height: item.image.height };
  return item;
}

async function batchLoad(index) {
  if (index < 0 || index >= Batch.items.length) return;
  batchSyncCurrentFromCanvas();
  Batch.index = index;
  const item = await batchEnsureData(Batch.items[index]);
  const snapshot = batchEnsureSnapshot(item);
  S.img = item.image;
  S.imgName = item.name;
  S.imgData = item.dataURL;
  S.anns = (snapshot.annotations || []).map((ann) => norm(ann));
  S.sel = null;
  S.draft = null;
  S.act = null;
  S.view = { z: 1, x: 0, y: 0 };
  S.meta = { time: '未定义', weather: '未定义', scene: '未定义', ...(snapshot.meta || {}) };
  S.labels = [...new Set((snapshot.labels && snapshot.labels.length ? snapshot.labels : S.labels) || ['car'])];
  if (!S.labels.includes(snapshot.label || S.label)) S.labels.push(snapshot.label || S.label || 'car');
  if (typeof setLabel === 'function') setLabel(snapshot.label || S.label || S.labels[0]);
  els.metaTime.value = S.meta.time;
  els.metaWeather.value = S.meta.weather;
  els.metaScene.value = S.meta.scene;
  setStatus(`批量模式：${Batch.index + 1}/${Batch.items.length} - ${item.relativePath}`);
  save();
  render();
  syncAttrs();
  batchRender();
}

function batchInternalPassRate() {
  if (!Batch.items.length) return 0;
  const passed = Batch.items.filter((item) => item.metrics?.passed).length;
  return Math.round((passed / Batch.items.length) * 100);
}

function batchRenderSummary() {
  if (!Batch.items.length) {
    batchEls.summary.className = 'batch-summary empty';
    batchEls.summary.textContent = '未导入文件夹';
    return;
  }
  const current = batchCurrent();
  const rate = batchInternalPassRate();
  const passed = Batch.items.filter((item) => item.metrics?.passed).length;
  const pending = Batch.items.filter((item) => (item.metrics?.pending || 0) > 0).length;
  const issuesCount = Batch.items.filter((item) => (item.metrics?.issueCount || 0) > 0).length;
  batchEls.summary.className = 'batch-summary';
  batchEls.summary.innerHTML = `
    <div><strong>${Batch.folderName || '批量文件夹'}</strong><br /><small class="mono">当前：${current ? current.relativePath : '未选择'}</small></div>
    <div class="batch-summary-grid">
      <div class="batch-stat"><span>总图片数</span><strong>${Batch.items.length}</strong></div>
      <div class="batch-stat"><span>内部通过率</span><strong>${rate}%</strong></div>
      <div class="batch-stat"><span>待复核图片</span><strong>${pending}</strong></div>
      <div class="batch-stat"><span>规则问题图片</span><strong>${issuesCount}</strong></div>
    </div>
    <div class="badge-row">
      <span class="badge ok">已通过 ${passed}</span>
      <span class="badge warn">目标 ≥ 90%</span>
      <span class="badge ${rate >= 90 ? 'ok' : 'bad'}">当前 ${rate >= 90 ? '已达到' : '未达到'}目标</span>
    </div>
  `;
}

function batchItemClass(item, index) {
  const classes = ['batch-item'];
  if (index === Batch.index) classes.push('active');
  if (item.runState === 'running') classes.push('running');
  else if (item.runState === 'error') classes.push('error');
  else if (item.metrics?.passed) classes.push('pass');
  else if ((item.metrics?.count || 0) > 0 || item.runState === 'done') classes.push('review');
  return classes.join(' ');
}

function batchRenderList() {
  if (!Batch.items.length) {
    batchEls.list.className = 'batch-list empty';
    batchEls.list.textContent = '导入文件夹后，这里会显示每一张图片的预标注和复核状态。';
    return;
  }
  batchEls.list.className = 'batch-list';
  batchEls.list.innerHTML = '';
  Batch.items.forEach((item, index) => {
    const metrics = item.metrics || { count: 0, pending: 0, issueCount: 0, passed: false };
    const card = document.createElement('button');
    card.type = 'button';
    card.className = batchItemClass(item, index);
    const runLabel = item.runState === 'running'
      ? '<span class="badge ai">推理中</span>'
      : item.runState === 'error'
        ? '<span class="badge bad">失败</span>'
        : metrics.passed
          ? '<span class="badge ok">通过</span>'
          : metrics.count
            ? '<span class="badge warn">待复核</span>'
            : '<span class="badge">未处理</span>';
    card.innerHTML = `
      <div class="batch-item-title">
        <strong>${item.name}</strong>
        ${runLabel}
      </div>
      <small class="mono">${item.relativePath}</small>
      <div class="badge-row">
        <span class="badge">标注 ${metrics.count || 0}</span>
        <span class="badge warn">待复核 ${metrics.pending || 0}</span>
        <span class="badge ${metrics.issueCount ? 'bad' : 'ok'}">问题 ${metrics.issueCount || 0}</span>
      </div>
      ${item.error ? `<small>错误：${item.error}</small>` : ''}
    `;
    card.onclick = () => batchLoad(index);
    batchEls.list.appendChild(card);
  });
}

function batchRender() {
  batchRenderSummary();
  batchRenderList();
  const disabled = !Batch.items.length || Batch.running;
  batchEls.prev.disabled = disabled || Batch.index <= 0;
  batchEls.next.disabled = disabled || Batch.index >= Batch.items.length - 1;
  batchEls.export.disabled = !Batch.items.length;
  batchEls.clear.disabled = !Batch.items.length;
  batchEls.run.disabled = !Batch.items.length || Batch.running;
}

function batchBundle() {
  batchSyncCurrentFromCanvas();
  const rate = batchInternalPassRate();
  return {
    exportedAt: new Date().toISOString(),
    folderName: Batch.folderName,
    qa: {
      internalPassRate: rate,
      passTarget: 90,
      ruleProfile: 'vehicle-ground-contact-v1',
      totalImages: Batch.items.length,
      passedImages: Batch.items.filter((item) => item.metrics?.passed).length
    },
    consistency: typeof S !== 'undefined' ? clone(S.consistency || {}) : {},
    images: Batch.items.map((item) => ({
      imageName: item.name,
      relativePath: item.relativePath,
      imageSize: item.snapshot?.imageSize || null,
      meta: item.snapshot?.meta || { time: '未定义', weather: '未定义', scene: '未定义' },
      annotations: item.snapshot?.annotations || [],
      qa: item.metrics || batchMetrics(item.snapshot)
    }))
  };
}

function batchDownload() {
  const payload = batchBundle();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${Batch.folderName || 'batch-annotations'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  setStatus(`已导出整批 JSON：${Batch.items.length} 张图片。`);
}

async function batchRunYolo() {
  if (!Batch.items.length || Batch.running) return;
  batchSyncCurrentFromCanvas();
  Batch.running = true;
  batchRender();
  let processed = 0;
  let addedAll = 0;
  let failed = 0;
  const keepIndex = Batch.index < 0 ? 0 : Batch.index;
  try {
    for (const item of Batch.items) {
      item.error = '';
      item.runState = 'running';
      batchRender();
      try {
        await batchEnsureData(item);
        const snapshot = batchEnsureSnapshot(item);
        const payload = await requestLocalYolo(item.dataURL);
        const annotations = (snapshot.annotations || []).map((ann) => norm(ann));
        const normalized = (Array.isArray(payload) ? payload : (payload.annotations || payload.predictions || payload.items || []))
          .map((ann) => yoloNormAnnotation(ann))
          .filter(Boolean);
        let added = 0;
        normalized.forEach((ann) => {
          const g = ann.type === 'polygon' ? null : ann.geom;
          if (g && annotations.some((cur) => cur.type === 'box' && cur.label === ann.label && yoloIou(cur.geom, g) > 0.65)) return;
          annotations.push(ann);
          added += 1;
          if (!snapshot.labels.includes(ann.label)) snapshot.labels.push(ann.label);
        });
        snapshot.annotations = annotations;
        item.metrics = batchMetrics(snapshot);
        item.runState = 'done';
        addedAll += added;
      } catch (err) {
        item.runState = 'error';
        item.error = err?.message || String(err);
        failed += 1;
      }
      processed += 1;
      setStatus(`批量 YOLO 处理中：${processed}/${Batch.items.length}，累计新增 ${addedAll}。`);
      batchRender();
    }
  } finally {
    Batch.running = false;
    await batchLoad(Math.min(keepIndex, Math.max(0, Batch.items.length - 1)));
    setStatus(`批量 YOLO 完成：${Batch.items.length} 张，累计新增 ${addedAll}，失败 ${failed}。`);
    batchRender();
  }
}

function batchClear(message = '已清空批量模式。') {
  Batch.items = [];
  Batch.index = -1;
  Batch.running = false;
  Batch.folderName = '';
  batchRender();
  setStatus(message);
}

async function batchImportFolder(fileList) {
  const files = batchImageFiles(fileList);
  if (!files.length) {
    batchClear('导入的文件夹中没有可识别的图片。');
    return;
  }
  Batch.items = files.map((file) => ({
    file,
    name: file.name,
    relativePath: file.webkitRelativePath || file.name,
    dataURL: '',
    image: null,
    snapshot: null,
    metrics: { count: 0, pending: 0, issueCount: 0, passed: false },
    runState: 'idle',
    error: ''
  }));
  Batch.folderName = (files[0].webkitRelativePath || '').split('/')[0] || 'batch-folder';
  Batch.index = -1;
  batchRender();
  await batchLoad(0);
}

const originalSave = save;
save = function saveWrapped() {
  const result = originalSave.apply(this, arguments);
  batchSyncCurrentFromCanvas();
  batchRender();
  return result;
};

const originalRender = render;
render = function renderWrapped() {
  const result = originalRender.apply(this, arguments);
  batchRender();
  return result;
};

batchEls.folder && batchEls.folder.addEventListener('change', (e) => batchImportFolder(e.target.files));
batchEls.prev && batchEls.prev.addEventListener('click', () => batchLoad(Batch.index - 1));
batchEls.next && batchEls.next.addEventListener('click', () => batchLoad(Batch.index + 1));
batchEls.run && batchEls.run.addEventListener('click', batchRunYolo);
batchEls.export && batchEls.export.addEventListener('click', batchDownload);
batchEls.clear && batchEls.clear.addEventListener('click', () => batchClear());
els.img && els.img.addEventListener('change', () => batchClear('已切换为单图模式。'));

batchRender();



