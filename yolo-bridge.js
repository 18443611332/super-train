const YOLO_CFG_KEY = 'precision-annotation-studio:yolo:v2';
const yoloEls = {
  url: $('yoloServerUrlInput'),
  model: $('yoloModelInput'),
  run: $('runLocalYoloBtn')
};

function yoloCfg() {
  return {
    url: (yoloEls.url?.value || 'http://127.0.0.1:8765/predict').trim(),
    model: (yoloEls.model?.value || 'yolov8n.pt').trim()
  };
}

function yoloLabels() {
  return (els.aiLabels?.value || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function saveYoloCfg() {
  try {
    localStorage.setItem(YOLO_CFG_KEY, JSON.stringify({ ...yoloCfg(), labels: yoloLabels() }));
  } catch {}
}

function restoreYoloCfg() {
  try {
    const raw = localStorage.getItem(YOLO_CFG_KEY);
    if (!raw) return;
    const v = JSON.parse(raw);
    if (v?.url && yoloEls.url) yoloEls.url.value = v.url;
    if (v?.model && yoloEls.model) yoloEls.model.value = v.model;
    if (Array.isArray(v?.labels) && els.aiLabels) els.aiLabels.value = v.labels.join(',');
  } catch {}
}

function yoloIou(a, b) {
  const ax1 = a.x, ay1 = a.y, ax2 = a.x + a.w, ay2 = a.y + a.h;
  const bx1 = b.x, by1 = b.y, bx2 = b.x + b.w, by2 = b.y + b.h;
  const ix = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
  const iy = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
  const inter = ix * iy;
  if (!inter) return 0;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function yoloNormAnnotation(v) {
  if (v?.type === 'polygon' && Array.isArray(v.points)) {
    return norm({
      type: 'polygon',
      label: v.label || v.category || v.class || S.label,
      points: v.points.map((p) => ({ x: +p.x, y: +p.y })),
      attrs: v.attrs || {},
      source: v.source || 'ai-import',
      confidence: +(v.confidence ?? v.score ?? 0.8),
      reviewed: !!v.reviewed
    });
  }
  const box = v?.geom || {
    x: +(v?.x ?? v?.left ?? v?.bbox?.[0] ?? 0),
    y: +(v?.y ?? v?.top ?? v?.bbox?.[1] ?? 0),
    w: +(v?.w ?? v?.width ?? v?.bbox?.[2] ?? 0),
    h: +(v?.h ?? v?.height ?? v?.bbox?.[3] ?? 0),
    dx: +(v?.dx ?? 24),
    dy: +(v?.dy ?? -16)
  };
  return norm({
    type: v?.type || 'box',
    label: v?.label || v?.category || v?.class || S.label,
    geom: box,
    attrs: v?.attrs || {},
    source: v?.source || 'ai-import',
    confidence: +(v?.confidence ?? v?.score ?? 0.8),
    reviewed: !!v?.reviewed
  });
}

function yoloRequestBody(imageData) {
  const cfg = yoloCfg();
  return {
    url: cfg.url,
    body: {
      imageData,
      model: cfg.model || 'yolov8n.pt',
      conf: Math.max(0.01, Math.min(1, +(els.aiConf?.value || S.ai?.conf || 0.35))),
      labels: yoloLabels()
    }
  };
}

async function requestLocalYolo(imageData) {
  const cfg = yoloCfg();
  if (!cfg.url) throw new Error('请填写 YOLO 本地服务地址。');
  const req = yoloRequestBody(imageData);
  const res = await fetch(req.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req.body)
  });
  const text = await res.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('本地服务返回的不是合法 JSON。');
  }
  if (!res.ok) {
    throw new Error(payload?.error || payload?.message || ('HTTP ' + res.status));
  }
  return payload;
}

function mergeYoloPayload(payload, targetAnnotations = S.anns) {
  const list = Array.isArray(payload)
    ? payload
    : (payload.annotations || payload.predictions || payload.items || []);
  let added = 0;
  let skipped = 0;
  list
    .map(yoloNormAnnotation)
    .filter(Boolean)
    .forEach((a) => {
      const g = a.type === 'polygon' ? null : a.geom;
      if (g && targetAnnotations.some((v) => v.type === 'box' && v.label === a.label && yoloIou(v.geom, g) > 0.65)) {
        skipped += 1;
        return;
      }
      targetAnnotations.push(a);
      if (!S.labels.includes(a.label)) S.labels.push(a.label);
      added += 1;
    });
  return { added, skipped, total: list.length };
}

async function runLocalYolo() {
  if (!S.imgData) {
    setStatus('请先导入图片，再执行 YOLO 本地推理。');
    render();
    return;
  }
  saveYoloCfg();
  setStatus('YOLO 本地推理中，请稍候...');
  render();

  try {
    const payload = await requestLocalYolo(S.imgData);
    const { added, skipped } = mergeYoloPayload(payload, S.anns);
    setStatus(
      added
        ? `YOLO 本地推理完成：新增 ${added} 条候选，跳过 ${skipped} 条近重复结果。请逐个复核。`
        : 'YOLO 本地推理已完成，但没有新增候选。'
    );
    save();
    render();
  } catch (err) {
    setStatus('YOLO 本地推理失败：' + (err?.message || String(err)) + '。请确认本机已启动 yolo_local_server.py。');
    render();
  }
}

restoreYoloCfg();
[yoloEls.url, yoloEls.model, els.aiLabels].forEach((el) => el && el.addEventListener('change', saveYoloCfg));
yoloEls.run && yoloEls.run.addEventListener('click', runLocalYolo);
