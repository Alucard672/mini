// 图片排序专用页面：固定不滚动，缩略图 + 拖动 + 其他图平滑让位
const app = getApp();

Page({
  data: {
    images: [],       // 原始图片数组（保持不变）
    order: [],        // 视觉顺序：order[slot] = imgIdx
    tiles: [],        // 预计算的渲染数组：[{ image, imgIdx, x, y, orderLabel, isDragging }]
    cellPx: 0,
    cols: 1,
    gap: 8,
    gridTop: 0,
    gridLeft: 0,
    dragImgIdx: -1,
  },

  onLoad() {
    const input = (app.globalData && app.globalData.imageSort && app.globalData.imageSort.input) || [];
    const order = input.map((_, i) => i);
    this.setData({ images: [...input], order }, () => this.layout());
  },

  layout() {
    const n = this.data.images.length;
    if (!n) return;
    const sys = wx.getSystemInfoSync();
    const screenW = sys.windowWidth;
    const screenH = sys.windowHeight;
    const reserved = 100 + 110 + 32;
    const gridH = screenH - reserved;
    const gridW = screenW - 24;
    const gap = this.data.gap;

    let best = { cols: 1, cellPx: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const cellW = (gridW - (cols - 1) * gap) / cols;
      const cellH = (gridH - (rows - 1) * gap) / rows;
      const cell = Math.min(cellW, cellH);
      if (cell > best.cellPx) best = { cols, cellPx: Math.floor(cell) };
    }
    this.setData(
      { cols: best.cols, cellPx: best.cellPx, gridTop: 100 + 16, gridLeft: 12 },
      () => this.refreshTiles(0, 0)
    );
  },

  // 根据 order + cols 算出每张图的 (x, y)，生成渲染数组
  refreshTiles(dragDX, dragDY) {
    const { images, order, cols, cellPx, gap, dragImgIdx } = this.data;
    // slotByImgIdx[imgIdx] = slot
    const slotByImg = new Array(images.length);
    order.forEach((imgIdx, slot) => { slotByImg[imgIdx] = slot; });

    const tiles = images.map((img, imgIdx) => {
      const slot = slotByImg[imgIdx];
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      let x = col * (cellPx + gap);
      let y = row * (cellPx + gap);
      const isDragging = imgIdx === dragImgIdx;
      if (isDragging) {
        x += dragDX;
        y += dragDY;
      }
      return { image: img, imgIdx, x, y, slot, orderLabel: slot + 1, isDragging };
    });
    this.setData({ tiles });
  },

  _slotFromPoint(x, y) {
    const { gridLeft, gridTop, cellPx, cols, gap, images } = this.data;
    const col = Math.floor((x - gridLeft) / (cellPx + gap));
    const row = Math.floor((y - gridTop) / (cellPx + gap));
    let s = row * cols + col;
    if (s < 0) s = 0;
    if (s >= images.length) s = images.length - 1;
    return s;
  },

  onTouchStart(e) {
    const imgIdx = e.currentTarget.dataset.imgidx;
    const t = e.touches[0];
    this._startX = t.clientX;
    this._startY = t.clientY;
    this._dragCurSlot = this.data.order.indexOf(imgIdx);
    this.setData({ dragImgIdx: imgIdx }, () => this.refreshTiles(0, 0));
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });
  },

  onTouchMove(e) {
    if (this.data.dragImgIdx < 0) return;
    const t = e.touches[0];
    const dx = t.clientX - this._startX;
    const dy = t.clientY - this._startY;

    const targetSlot = this._slotFromPoint(t.clientX, t.clientY);
    if (targetSlot !== this._dragCurSlot) {
      const order = [...this.data.order];
      const [moved] = order.splice(this._dragCurSlot, 1);
      order.splice(targetSlot, 0, moved);
      // 让位后，拖动图的基准位置变了，相应调整 startX/Y 使其仍贴着手指
      const oldCol = this._dragCurSlot % this.data.cols;
      const oldRow = Math.floor(this._dragCurSlot / this.data.cols);
      const newCol = targetSlot % this.data.cols;
      const newRow = Math.floor(targetSlot / this.data.cols);
      this._startX += (newCol - oldCol) * (this.data.cellPx + this.data.gap);
      this._startY += (newRow - oldRow) * (this.data.cellPx + this.data.gap);
      this._dragCurSlot = targetSlot;
      this.setData({ order }, () => {
        this.refreshTiles(t.clientX - this._startX, t.clientY - this._startY);
      });
    } else {
      this.refreshTiles(dx, dy);
    }
  },

  onTouchEnd() {
    if (this.data.dragImgIdx < 0) return;
    this.setData({ dragImgIdx: -1 }, () => this.refreshTiles(0, 0));
    wx.vibrateShort && wx.vibrateShort({ type: 'medium' });
  },

  confirm() {
    const sorted = this.data.order.map(i => this.data.images[i]);
    if (!app.globalData) app.globalData = {};
    app.globalData.imageSort = { result: sorted };
    wx.navigateBack();
  },

  cancel() {
    wx.navigateBack();
  },
});
