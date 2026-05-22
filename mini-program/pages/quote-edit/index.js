const { call } = require('../../utils/cloud');

const DEFAULT_PROCESSES = [
  { name: '横机', price: 0 },
  { name: '套口', price: 0 },
  { name: '整烫', price: 0 },
  { name: '后道', price: 0 },
  { name: '管理费', price: 0 },
];

function num(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

// 只保留数字和一个小数点
function sanitizeNumber(s) {
  let str = String(s == null ? '' : s).replace(/[^\d.]/g, '');
  const i = str.indexOf('.');
  if (i >= 0) str = str.slice(0, i + 1) + str.slice(i + 1).replace(/\./g, '');
  return str;
}
function round2(n) {
  return Math.round(num(n) * 100) / 100;
}

Page({
  data: {
    id: '',
    productCode: '',
    productTitle: '',
    yarn: { weight: '', price: '', loss: '' },   // loss = 损耗百分比 (%)
    washing: { weight: '', price: '' },
    accessories: [],            // [{ name, price, qty }]
    processes: DEFAULT_PROCESSES.map(p => ({ ...p })),
    quotePrice: '',
    remark: '',

    // 计算结果
    yarnAmount: 0,
    washingAmount: 0,
    accessoriesTotal: 0,
    materialsTotal: 0,          // 面辅料合计 = 毛纱 + 洗水 + 辅料
    processesTotal: 0,          // 加工费合计 = 工序
    cost: 0,

    // 预览/分享
    showPreview: false,
    previewImage: '',           // 生成图片临时路径
    saving: false,
  },

  async onLoad(options) {
    const id = options && options.id;
    const autoPreview = !!(options && options.preview);
    if (id) {
      this.setData({ id });
      await this.loadQuote(id);
    }
    this.recompute();
    if (autoPreview && id) {
      // 等 setData 应用后再绘制，确保 canvas 已挂载
      setTimeout(() => this.generateImage(), 100);
    }
  },

  async loadQuote(id) {
    try {
      const { result } = await call('adminGetQuote', { id });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      const q = result.quote || {};
      this.setData({
        productCode: q.productCode || '',
        productTitle: q.productTitle || '',
        yarn: {
          weight: (q.yarn && q.yarn.weight) || '',
          price: (q.yarn && q.yarn.price) || '',
          loss: (q.yarn && q.yarn.loss) || '',
        },
        washing: { weight: (q.washing && q.washing.weight) || '', price: (q.washing && q.washing.price) || '' },
        accessories: Array.isArray(q.accessories) ? q.accessories : [],
        processes: Array.isArray(q.processes) && q.processes.length ? q.processes : DEFAULT_PROCESSES.map(p => ({ ...p })),
        quotePrice: q.quotePrice || '',
        remark: q.remark || '',
      });
    } catch (e) {
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  // ── 款号 / 款式名手动输入 ──────────────────────
  onProductCodeInput(e) {
    this.setData({ productCode: e.detail.value });
  },
  onProductTitleInput(e) {
    this.setData({ productTitle: e.detail.value });
  },

  // ── 输入处理 ─────────────────────────────────
  onYarnInput(e) {
    const field = e.currentTarget.dataset.field;
    const v = sanitizeNumber(e.detail.value);
    this.setData({ [`yarn.${field}`]: v });
    this.recompute();
    return v;
  },
  onWashingInput(e) {
    const field = e.currentTarget.dataset.field;
    const v = sanitizeNumber(e.detail.value);
    this.setData({ [`washing.${field}`]: v });
    this.recompute();
    return v;
  },
  onAccessoryInput(e) {
    const { index, field } = e.currentTarget.dataset;
    // name 字段保持原样，price/qty 走数字校验
    const v = (field === 'name') ? e.detail.value : sanitizeNumber(e.detail.value);
    const list = [...this.data.accessories];
    list[index] = { ...list[index], [field]: v };
    this.setData({ accessories: list });
    this.recompute();
    return v;
  },
  addAccessory() {
    this.setData({ accessories: [...this.data.accessories, { name: '', price: '', qty: '' }] });
  },
  removeAccessory(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ accessories: this.data.accessories.filter((_, i) => i !== idx) });
    this.recompute();
  },
  onProcessInput(e) {
    const { index, field } = e.currentTarget.dataset;
    const v = (field === 'name') ? e.detail.value : sanitizeNumber(e.detail.value);
    const list = [...this.data.processes];
    list[index] = { ...list[index], [field]: v };
    this.setData({ processes: list });
    this.recompute();
    return v;
  },
  addProcess() {
    this.setData({ processes: [...this.data.processes, { name: '', price: '' }] });
  },
  removeProcess(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ processes: this.data.processes.filter((_, i) => i !== idx) });
    this.recompute();
  },
  onQuoteInput(e) {
    const v = sanitizeNumber(e.detail.value);
    this.setData({ quotePrice: v });
    return v;
  },
  onRemarkInput(e) {
    this.setData({ remark: e.detail.value });
  },

  // ── 自动计算 ─────────────────────────────────
  // 面辅料 = 毛纱 + 辅料；加工费 = 洗水 + 工序
  recompute() {
    const { yarn, washing, accessories, processes } = this.data;
    // 毛纱：克重 × 单价 × (1 + 损耗%)
    const yarnAmount = round2(num(yarn.weight) * num(yarn.price) * (1 + num(yarn.loss) / 100));
    const washingAmount = round2(num(washing.weight) * num(washing.price));
    const accessoriesTotal = round2(accessories.reduce((s, a) => s + num(a.price) * num(a.qty), 0));
    const processesSum = round2(processes.reduce((s, p) => s + num(p.price), 0));
    const materialsTotal = round2(yarnAmount + accessoriesTotal);
    const processesTotal = round2(washingAmount + processesSum);
    const cost = round2(materialsTotal + processesTotal);
    this.setData({ yarnAmount, washingAmount, accessoriesTotal, materialsTotal, processesTotal, cost });
  },

  // ── 保存 ─────────────────────────────────────
  async save() {
    if (!this.data.productCode) {
      wx.showToast({ title: '请选择款号', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      const payload = {
        _id: this.data.id || '',
        productCode: this.data.productCode,
        productTitle: this.data.productTitle,
        yarn: this.data.yarn,
        washing: this.data.washing,
        accessories: this.data.accessories,
        processes: this.data.processes,
        quotePrice: this.data.quotePrice,
        remark: this.data.remark,
      };
      const { result } = await call('adminSaveQuote', { quote: payload });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      if (result && result.id) this.setData({ id: result.id });
      wx.showToast({ title: '已保存', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },

  // ── 生成报价单图片 ───────────────────────────
  async generateImage() {
    if (!this.data.productCode) {
      wx.showToast({ title: '请选择款号', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '生成中…' });
    try {
      const tempPath = await this.drawQuoteCanvas();
      this.setData({ previewImage: tempPath, showPreview: true });
    } catch (e) {
      console.error('[generateImage]', e);
      wx.showToast({ title: '生成失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  closePreview() {
    this.setData({ showPreview: false });
  },

  async saveImage() {
    if (!this.data.previewImage) return;
    try {
      await new Promise((resolve, reject) => {
        wx.saveImageToPhotosAlbum({
          filePath: this.data.previewImage,
          success: resolve,
          fail: (err) => {
            if (err && err.errMsg && err.errMsg.includes('auth')) {
              wx.showModal({
                title: '需要授权',
                content: '请在设置中允许保存图片到相册',
                success: (m) => { if (m.confirm) wx.openSetting(); },
              });
            }
            reject(err);
          },
        });
      });
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (_) {}
  },

  shareImage() {
    if (!this.data.previewImage) return;
    if (typeof wx.showShareImageMenu === 'function') {
      wx.showShareImageMenu({
        path: this.data.previewImage,
        // 调用后预览不关闭，可继续点"分享"再次弹起菜单
        fail: () => wx.previewImage({ urls: [this.data.previewImage] }),
      });
    } else {
      wx.previewImage({ urls: [this.data.previewImage] });
    }
  },

  async drawQuoteCanvas() {
    const canvas = await new Promise((resolve, reject) => {
      wx.createSelectorQuery().select('#quote-canvas').fields({ node: true, size: true })
        .exec((res) => {
          if (!res || !res[0] || !res[0].node) return reject(new Error('canvas not ready'));
          resolve(res[0].node);
        });
    });

    const W = 750;
    const accessories = (this.data.accessories || []).filter(a => a.name || a.price || a.qty);
    const processes = (this.data.processes || []).filter(p => p.name || p.price);
    const detailRows = 2 + accessories.length + processes.length; // 毛纱+洗水+辅料+工序

    // 精确计算总高度
    const headerH = 200;                      // 标题区（含款号、款式）
    const detailHeaderH = 12 + 32;            // 标题+分隔线
    const rowH = 42;
    const subtotalSmallH = 36 * 2 + 16;       // 两条小合计（面辅料 / 加工费）
    const subtotalH = 8 + 36 + 50;            // 成本合计前分隔 + 合计行
    const quoteBoxH = 80 + 30;                // 报价框 + 下方留白
    const remarkH = this.data.remark ? 60 : 0;
    const dateH = 60;
    const bottomPad = 40;

    const H = Math.ceil(
      headerH + 28 /*成本明细标题*/
      + detailHeaderH + detailRows * rowH
      + subtotalSmallH
      + subtotalH + quoteBoxH + remarkH + dateH + bottomPad
    );

    const dpr = wx.getWindowInfo ? (wx.getWindowInfo().pixelRatio || 2) : 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = '#fffaf6';
    ctx.fillRect(0, 0, W, H);

    // 顶部色带
    ctx.fillStyle = '#b07243';
    ctx.fillRect(0, 0, W, 12);

    // 标题
    ctx.fillStyle = '#333';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('核价报价单', W / 2, 70);

    ctx.fillStyle = '#b07243';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(`款号：${this.data.productCode}`, W / 2, 120);

    ctx.fillStyle = '#666';
    ctx.font = '26px sans-serif';
    ctx.fillText(this.data.productTitle || '', W / 2, 158);

    // 明细标题
    let y = headerH + 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#333';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('成本明细', 60, y);
    y += 12;
    ctx.strokeStyle = '#e0d4c5';
    ctx.beginPath();
    ctx.moveTo(60, y); ctx.lineTo(W - 60, y); ctx.stroke();
    y += 32;

    // 行渲染
    ctx.font = '26px sans-serif';
    const drawRow = (label, formula, amount) => {
      ctx.fillStyle = '#555';
      ctx.textAlign = 'left';
      ctx.fillText(label, 60, y);
      ctx.fillStyle = '#999';
      ctx.fillText(formula, 220, y);
      ctx.fillStyle = '#333';
      ctx.textAlign = 'right';
      ctx.fillText(`¥${amount}`, W - 60, y);
      y += rowH;
    };
    // 毛纱：克重 × 单价/kg [× (1+损耗%)]
    const yarnLoss = num(this.data.yarn.loss);
    const yarnFormula = `${this.data.yarn.weight || 0}kg × ¥${this.data.yarn.price || 0}/kg`
      + (yarnLoss > 0 ? ` × (1+${yarnLoss}%)` : '');
    drawRow('毛纱', yarnFormula, this.data.yarnAmount);
    drawRow('洗水',
      `${this.data.washing.weight || 0}kg × ¥${this.data.washing.price || 0}/kg`,
      this.data.washingAmount);
    accessories.forEach(a => drawRow(a.name || '辅料',
      `¥${num(a.price)} × ${num(a.qty)}`,
      round2(num(a.price) * num(a.qty))));
    processes.forEach(p => drawRow(p.name || '工序', '', round2(num(p.price))));

    // 小合计：面辅料 + 加工费
    y += 8;
    const drawSubtotal = (label, amount) => {
      ctx.font = '26px sans-serif';
      ctx.fillStyle = '#7a6655';
      ctx.textAlign = 'left';
      ctx.fillText(label, 60, y);
      ctx.textAlign = 'right';
      ctx.fillText(`¥${amount}`, W - 60, y);
      y += 36;
    };
    drawSubtotal('面辅料合计', this.data.materialsTotal);
    drawSubtotal('加工费合计', this.data.processesTotal);

    // 合计
    ctx.beginPath();
    ctx.moveTo(60, y); ctx.lineTo(W - 60, y); ctx.stroke();
    y += 36;
    ctx.fillStyle = '#333';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('成本合计', 60, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#b07243';
    ctx.fillText(`¥${this.data.cost}`, W - 60, y);
    y += 50;

    // 报价
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(40, y - 30, W - 80, 80);
    ctx.fillStyle = '#b07243';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('报价', 60, y + 20);
    ctx.textAlign = 'right';
    ctx.fillText(`¥${this.data.quotePrice || this.data.cost}`, W - 60, y + 20);
    y += 80;

    // 备注
    if (this.data.remark) {
      y += 30;
      ctx.fillStyle = '#999';
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`备注：${this.data.remark}`, 60, y);
    }

    // 生成时间
    y += 40;
    ctx.fillStyle = '#bbb';
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`生成时间 ${new Date().toLocaleDateString('zh-CN')}`, W / 2, y);

    // 整张导出
    const tempFilePath = await new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas,
        x: 0, y: 0, width: W, height: H,
        destWidth: W * dpr, destHeight: H * dpr,
        success: (r) => resolve(r.tempFilePath),
        fail: reject,
      });
    });

    // 复制到 USER_DATA_PATH，得到 wxfile:// 路径，避免 image 组件对 http:// 的限制
    try {
      const fs = wx.getFileSystemManager();
      const dst = `${wx.env.USER_DATA_PATH}/quote-${Date.now()}.png`;
      await new Promise((resolve, reject) => {
        fs.copyFile({ srcPath: tempFilePath, destPath: dst, success: resolve, fail: reject });
      });
      return dst;
    } catch (_) {
      return tempFilePath;
    }
  },

  goBack() {
    wx.navigateBack({ delta: 1 });
  },
});
