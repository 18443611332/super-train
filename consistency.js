/* 时序/点云规则增强：车辆五帧尺寸锁定、标准帧、贴地同步和行人覆盖提醒。 */
(() => {
  const vehicleWords = ['car', 'truck', 'bus', 'van', 'vehicle', 'suv', 'pickup', 'taxi', 'motorcycle'];
  const personWords = ['person', 'pedestrian', 'rider', 'cyclist'];
  const isVehicle = (a) => vehicleWords.some((word) => String(a?.label || '').toLowerCase().includes(word));
  const isPerson = (a) => personWords.some((word) => String(a?.label || '').toLowerCase().includes(word));
  const sizeKey = (a) => `${String(a?.trackId || '').trim()}::${String(a?.label || '').trim().toLowerCase()}`;
  const ensureConsistency = () => {
    S.consistency = S.consistency || {};
    S.consistency.vehicleStandards = S.consistency.vehicleStandards || {};
    return S.consistency;
  };
  const selectedBox = () => {
    const a = selected();
    return a && a.type !== 'polygon' && a.geom ? a : null;
  };
  const setStatusText = (text) => {
    if (els.consistencyStatus) els.consistencyStatus.textContent = text;
  };
  const geometrySize = (a) => a?.geom ? ({ w: +a.geom.w || 0, h: +a.geom.h || 0, dx: +a.geom.dx || 0, dy: +a.geom.dy || 0 }) : null;
  const sizeDifference = (a, std) => {
    const g = geometrySize(a);
    if (!g || !std) return false;
    const tol = (v) => Math.max(1, Math.abs(+v || 0) * 0.005);
    return Math.abs(g.w - std.w) > tol(std.w)
      || Math.abs(g.h - std.h) > tol(std.h)
      || (a.type === 'cuboid' && (Math.abs(g.dx - (std.dx || 0)) > tol(std.dx || 0) || Math.abs(g.dy - (std.dy || 0)) > tol(std.dy || 0)));
  };
  const standardFor = (a) => ensureConsistency().vehicleStandards[sizeKey(a)];
  const applyStandard = (a, std) => {
    if (!a || a.type === 'polygon' || !a.geom || !std || !S.img) return false;
    const g = a.geom;
    const bottom = g.y + g.h;
    const centerX = g.x + g.w / 2;
    const w = Math.max(8, +std.w || g.w);
    const h = Math.max(8, +std.h || g.h);
    g.w = w;
    g.h = h;
    g.x = clamp(centerX - w / 2, 0, Math.max(0, S.img.width - w));
    g.y = clamp(bottom - h, 0, Math.max(0, S.img.height - h));
    if (a.type === 'cuboid') {
      g.dx = +std.dx || g.dx;
      g.dy = +std.dy || g.dy;
    }
    a.reviewed = true;
    a.lockSize = true;
    return true;
  };
  const currentTrackFrames = (trackId, label) => {
    const found = [];
    const push = (name, anns) => (anns || []).forEach((a) => {
      if (String(a.trackId || '').trim() === trackId && String(a.label || '').toLowerCase() === String(label || '').toLowerCase() && a.type !== 'polygon') {
        found.push({ name, ann: a });
      }
    });
    if (typeof Batch !== 'undefined' && Array.isArray(Batch.items)) {
      Batch.items.forEach((item) => push(item.name, item.snapshot?.annotations || []));
    }
    if (S.imgName) push(S.imgName, S.anns);
    const unique = new Map();
    found.forEach((v) => unique.set(v.name, v));
    return [...unique.values()];
  };
  const syncControls = () => {
    const a = selected();
    if (els.trackId) els.trackId.value = a?.trackId || '';
    if (els.lockVehicleSize) els.lockVehicleSize.checked = !!a?.lockSize;
    if (els.frameRole) els.frameRole.value = a?.frameRole || 'normal';
    if (!a) {
      setStatusText('车辆可按轨迹 ID 做五帧尺寸一致性检查；行人不强制长宽高一致。');
      return;
    }
    const std = standardFor(a);
    const frames = a.trackId ? currentTrackFrames(a.trackId, a.label).length : 0;
    if (isVehicle(a) && a.trackId && std) {
      setStatusText(`轨迹 ${a.trackId}：已设标准 ${Math.round(std.w)}×${Math.round(std.h)}，当前收集 ${frames} 帧。同步尺寸会保持底边不动。`);
    } else if (isPerson(a)) {
      setStatusText('行人不要求五帧长宽高一致；请检查头顶和脚背，不能漏点。');
    } else {
      setStatusText('车辆请填写轨迹 ID，并把点云最全的一帧设为标准尺寸。');
    }
  };
  const setStandard = () => {
    const a = selectedBox();
    if (!a || !isVehicle(a)) {
      setStatusText('请先选中车辆的矩形框或 3D 立方框。');
      return;
    }
    a.trackId = String(els.trackId?.value || a.trackId || '').trim();
    a.lockSize = true;
    a.frameRole = 'standard';
    if (!a.trackId) {
      setStatusText('车辆设标准尺寸前必须填写轨迹 ID，例如 car_001。');
      syncControls();
      return;
    }
    const g = geometrySize(a);
    ensureConsistency().vehicleStandards[sizeKey(a)] = {
      w: g.w, h: g.h, dx: g.dx, dy: g.dy,
      sourceImage: S.imgName || '',
      sourceFrameRole: 'standard',
      updatedAt: new Date().toISOString()
    };
    save();
    render();
    setStatusText(`已将 ${S.imgName || '当前帧'} 设为轨迹 ${a.trackId} 的标准尺寸：${Math.round(g.w)}×${Math.round(g.h)}。`);
  };
  const applyCurrent = () => {
    const a = selectedBox();
    if (!a || !isVehicle(a)) {
      setStatusText('请先选中车辆框，再执行贴地同步尺寸。');
      return;
    }
    a.trackId = String(els.trackId?.value || a.trackId || '').trim();
    const std = standardFor(a);
    if (!a.trackId || !std) {
      setStatusText('当前车辆还没有可用标准尺寸，请先填写轨迹 ID并点击“设为标准尺寸”。');
      syncControls();
      return;
    }
    applyStandard(a, std);
    save();
    render();
    setStatusText(`已按标准尺寸同步轨迹 ${a.trackId}，保持当前底边不动，避免留空或下沉。`);
  };
  const attachForm = (a) => {
    if (!a) return;
    a.trackId = String(els.trackId?.value || a.trackId || '').trim();
    a.lockSize = !!els.lockVehicleSize?.checked;
    a.frameRole = els.frameRole?.value || a.frameRole || 'normal';
    if (a.lockSize && isVehicle(a)) {
      const std = standardFor(a);
      if (std) applyStandard(a, std);
    }
  };
  const baseSyncAttrs = syncAttrs;
  syncAttrs = function wrappedSyncAttrs() {
    baseSyncAttrs();
    syncControls();
  };
  const baseAdd = add;
  add = function wrappedAdd(annotation) {
    baseAdd(annotation);
    const a = selected();
    attachForm(a);
    if (a) {
      save();
      render();
    }
  };
  const baseIssues = issues;
  window.issues = function enhancedIssues(a) {
    const out = [...baseIssues(a)];
    const sequenceMode = typeof Batch !== 'undefined' && Array.isArray(Batch.items) && Batch.items.length >= 2;
    if (isVehicle(a) && sequenceMode && !a.lockSize) out.push('批量车辆未启用五帧尺寸锁定');
    if (isVehicle(a) && (a.lockSize || sequenceMode)) {
      if (!String(a.trackId || '').trim()) out.push('车辆尺寸锁定缺少轨迹 ID');
      else {
        const std = standardFor(a);
        if (!std) out.push('车辆尺寸锁定但尚未设置标准尺寸');
        else if (sizeDifference(a, std)) out.push('车辆五帧长宽高与标准尺寸不一致');
      }
    }
    if (isPerson(a) && a.type !== 'polygon' && a.geom && (a.geom.y <= 0 || a.geom.y + a.geom.h >= (S.img?.height || Infinity))) {
      out.push('请检查行人头顶或脚背是否被画面边界截断');
    }
    return [...new Set(out)];
  };
  const baseRenderSel = renderSel;
  renderSel = function enhancedRenderSel() {
    baseRenderSel();
    const a = selected();
    if (!a || !els.selInfo || els.selInfo.classList.contains('empty')) return;
    const std = standardFor(a);
    const row = document.createElement('div');
    row.textContent = `轨迹：${a.trackId || '未设置'} · 尺寸锁定：${a.lockSize ? '是' : '否'} · 帧角色：${a.frameRole === 'standard' ? '标准帧' : '普通帧'}`;
    els.selInfo.insertBefore(row, els.selInfo.lastElementChild);
    if (std) {
      const sizeRow = document.createElement('div');
      sizeRow.textContent = `标准尺寸：${Math.round(std.w)}×${Math.round(std.h)}${a.type === 'cuboid' ? ` · 深度偏移 ${Math.round(std.dx)},${Math.round(std.dy)}` : ''}`;
      els.selInfo.insertBefore(sizeRow, els.selInfo.lastElementChild);
    }
  };
  const basePayload = payload;
  payload = function enhancedPayload() {
    const p = basePayload();
    p.consistency = clone(ensureConsistency());
    p.ruleProfile = 'vehicle-ground-contact-v1';
    return p;
  };
  els.trackId?.addEventListener('input', () => {
    const a = selected();
    if (!a) return;
    a.trackId = els.trackId.value.trim();
    save();
    render();
  });
  els.lockVehicleSize?.addEventListener('change', () => {
    const a = selected();
    if (!a) return;
    a.lockSize = !!els.lockVehicleSize.checked;
    save();
    render();
  });
  els.frameRole?.addEventListener('change', () => {
    const a = selected();
    if (!a) return;
    a.frameRole = els.frameRole.value;
    save();
    render();
  });
  els.setVehicleStandard?.addEventListener('click', setStandard);
  els.applyVehicleStandard?.addEventListener('click', applyCurrent);
  ensureConsistency();
  syncControls();
  render();
})();


