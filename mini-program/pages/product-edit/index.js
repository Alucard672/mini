const { call } = require('../../utils/cloud');
const app = getApp();

Page({
  data: {
    form: {
      code: '',
      title: '',
      specs: '',
      colors: '', // 逗号分隔字符串，提交前转数组
      keywords: '',
      categoryIds: [],
      images: [],
      testReportImages: [],
      isPublic: true,
    },
    // 尺寸表：{ sizes: ['S','M','L'], rows: [{ part: '胸围', method: '平铺', values: {S:'50', M:'52'} }] }
    sizeChart: { sizes: [], rows: [] },
    categories: [], // [{id, name}]
    catSelected: {}, // { [categoryId]: true } — WXML 用
    saving: false,
    swapSrc: -1, // 当前选中等待交换的图片索引
  },
  _refreshCatSelected() {
    const map = {};
    (this.data.form.categoryIds || []).forEach(id => { map[id] = true; });
    this.setData({ catSelected: map });
  },

  onLoad(options) {
    this.fetchCategories();
    if (options && options.id) {
      // 编辑模式：加载已有产品
      this.loadProduct(options.id);
      wx.setNavigationBarTitle({ title: '编辑产品' });
    } else {
      // 新建模式：从现有产品里取尺寸表模板
      this.loadSizeChartTemplate();
    }
  },
  onShow() {
    // 从排序页返回时接收结果
    if (app.globalData && app.globalData.imageSort && app.globalData.imageSort.result) {
      this.setData({ 'form.images': app.globalData.imageSort.result });
      app.globalData.imageSort = null;
    }
  },
  openSortPage() {
    if (!this.data.form.images.length) {
      wx.showToast({ title: '暂无图片可排序', icon: 'none' });
      return;
    }
    if (!app.globalData) app.globalData = {};
    app.globalData.imageSort = { input: this.data.form.images };
    wx.navigateTo({ url: '/pages/image-sort/index' });
  },
  async loadSizeChartTemplate() {
    try {
      const { result } = await call('adminListProducts');
      const products = (result && result.products) || [];
      const tpl = products.find(p => p.sizeChartTable && Array.isArray(p.sizeChartTable.rows) && p.sizeChartTable.rows.length);
      if (!tpl) return;
      const t = tpl.sizeChartTable;
      // 只拷结构，值留空让用户填
      const rows = (t.rows || []).map(r => ({
        part: r.part || '',
        method: r.method || '',
        values: {},
      }));
      this.setData({
        sizeChart: {
          sizes: Array.isArray(t.sizes) ? [...t.sizes] : [],
          rows,
        },
      });
    } catch (_) {}
  },

  async fetchCategories() {
    try {
      const { result } = await call('adminGetCategories');
      this.setData({ categories: (result && result.categories) || [] });
    } catch (_) {}
  },

  async loadProduct(id) {
    try {
      const { result } = await call('adminListProducts');
      const p = (result.products || []).find(x => x._id === id);
      if (!p) return;
      const sc = p.sizeChartTable || { sizes: [], rows: [] };
      this.setData({
        'form.code': p.code || '',
        'form.title': p.title || '',
        'form.specs': p.specs || '',
        'form.colors': (p.colors || []).join(','),
        'form.keywords': (p.keywords || []).join(','),
        'form.categoryIds': p.categoryIds || [],
        'form.images': p.images || [],
        'form.testReportImages': p.testReportImages || [],
        'form.isPublic': p.isPublic !== false,
        sizeChart: {
          sizes: Array.isArray(sc.sizes) ? sc.sizes : [],
          rows: Array.isArray(sc.rows) ? sc.rows.map(r => ({
            part: r.part || '',
            method: r.method || '',
            values: r.values || {},
          })) : [],
        },
        _editingId: id,
      });
      this._refreshCatSelected();
    } catch (_) {}
  },

  // ── 尺寸表编辑
  addSizeCol() {
    wx.showModal({
      title: '添加尺码',
      placeholderText: '如 S / M / L',
      editable: true,
      success: (res) => {
        if (!res.confirm || !res.content) return;
        const size = String(res.content).trim();
        if (!size || this.data.sizeChart.sizes.includes(size)) return;
        const sizes = [...this.data.sizeChart.sizes, size];
        this.setData({ 'sizeChart.sizes': sizes });
      }
    });
  },
  removeSizeCol(e) {
    const size = e.currentTarget.dataset.size;
    const sizes = this.data.sizeChart.sizes.filter(s => s !== size);
    const rows = this.data.sizeChart.rows.map(r => {
      const values = { ...r.values };
      delete values[size];
      return { ...r, values };
    });
    this.setData({ 'sizeChart.sizes': sizes, 'sizeChart.rows': rows });
  },
  addSizeRow() {
    const rows = [...this.data.sizeChart.rows, { part: '', method: '平铺', values: {} }];
    this.setData({ 'sizeChart.rows': rows });
  },
  removeSizeRow(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ 'sizeChart.rows': this.data.sizeChart.rows.filter((_, i) => i !== idx) });
  },
  onSizeCellInput(e) {
    const { row, size } = e.currentTarget.dataset;
    const rows = [...this.data.sizeChart.rows];
    rows[row] = { ...rows[row], values: { ...rows[row].values, [size]: e.detail.value } };
    this.setData({ 'sizeChart.rows': rows });
  },
  onSizeRowFieldInput(e) {
    const { row, field } = e.currentTarget.dataset;
    const rows = [...this.data.sizeChart.rows];
    rows[row] = { ...rows[row], [field]: e.detail.value };
    this.setData({ 'sizeChart.rows': rows });
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: e.detail.value });
  },

  onTogglePublic(e) {
    this.setData({ 'form.isPublic': e.detail.value });
  },

  onSelectCategory(e) {
    const id = e.currentTarget.dataset.id;
    const current = this.data.form.categoryIds || [];
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    this.setData({ 'form.categoryIds': next });
    this._refreshCatSelected();
  },

  // 快捷新增分类：先输入中文名 → 再输入英文 ID → 保存到后端 → 自动选中
  addNewCategory() {
    wx.showModal({
      title: '新分类 · 中文名称',
      placeholderText: '例如：新品上市',
      editable: true,
      success: async (res) => {
        if (!res.confirm) return;
        const name = String(res.content || '').trim();
        if (!name) return;
        wx.showModal({
          title: '新分类 · 英文 ID',
          placeholderText: '例如：new-arrival（产品用此关联）',
          editable: true,
          success: async (res2) => {
            if (!res2.confirm) return;
            const id = String(res2.content || '').trim();
            if (!id) {
              wx.showToast({ title: '英文 ID 不能为空', icon: 'none' });
              return;
            }
            if (this.data.categories.some(c => c.id === id)) {
              wx.showToast({ title: 'ID 已存在', icon: 'none' });
              return;
            }
            wx.showLoading({ title: '保存中…' });
            const nextCats = [...this.data.categories, { id, name, icon: '' }];
            try {
              const { result } = await call('adminSaveCategories', { categories: nextCats });
              wx.hideLoading();
              if (result && result.error) {
                wx.showToast({ title: result.error, icon: 'none' });
                return;
              }
              // 刷新分类 + 自动勾选新建的
              await this.fetchCategories();
              const selected = [...(this.data.form.categoryIds || []), id];
              this.setData({ 'form.categoryIds': selected });
              this._refreshCatSelected();
              wx.showToast({ title: '已添加', icon: 'success' });
            } catch (e) {
              wx.hideLoading();
              wx.showToast({ title: '保存失败', icon: 'none' });
            }
          }
        });
      }
    });
  },

  async pickImages() {
    try {
      wx.showLoading({ title: '上传中…' });
      const res = await wx.chooseMedia({
        count: 9, // 单次最多 9 张，用户可多次上传累加
        mediaType: ['image'],
        sizeType: ['original'],
      });
      const tasks = (res.tempFiles || []).map(async (f, idx) => {
        const ext = (f.tempFilePath.split('.').pop() || 'jpg').toLowerCase();
        const cloudPath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${idx}.${ext}`;
        const upRes = await wx.cloud.uploadFile({ cloudPath, filePath: f.tempFilePath });
        return upRes.fileID;
      });
      const fileIds = await Promise.all(tasks);
      wx.hideLoading();
      this.setData({ 'form.images': [...this.data.form.images, ...fileIds] });
    } catch (e) {
      wx.hideLoading();
      if (e && e.errMsg && e.errMsg.includes('cancel')) return;
      wx.showToast({ title: '上传失败', icon: 'none' });
    }
  },

  removeImage(e) {
    const idx = e.currentTarget.dataset.index;
    const next = this.data.form.images.filter((_, i) => i !== idx);
    this.setData({ 'form.images': next });
  },

  // ── 检测报告图片
  async pickReportImages() {
    try {
      const res = await wx.chooseMedia({ count: 9, mediaType: ['image'], sizeType: ['original'] });
      wx.showLoading({ title: '上传中…' });
      const tasks = (res.tempFiles || []).map(async (f, idx) => {
        const ext = (f.tempFilePath.split('.').pop() || 'jpg').toLowerCase();
        const cloudPath = `products/reports/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${idx}.${ext}`;
        const upRes = await wx.cloud.uploadFile({ cloudPath, filePath: f.tempFilePath });
        return upRes.fileID;
      });
      const fileIds = await Promise.all(tasks);
      wx.hideLoading();
      this.setData({ 'form.testReportImages': [...this.data.form.testReportImages, ...fileIds] });
    } catch (e) {
      wx.hideLoading();
      if (e && e.errMsg && e.errMsg.includes('cancel')) return;
      wx.showToast({ title: '上传失败', icon: 'none' });
    }
  },
  removeReportImage(e) {
    const idx = e.currentTarget.dataset.index;
    const next = this.data.form.testReportImages.filter((_, i) => i !== idx);
    this.setData({ 'form.testReportImages': next });
  },

  // ── 点选交换模式：第一下选中，第二下点的图与第一张交换
  onImageTap(e) {
    const idx = e.currentTarget.dataset.index;
    const cur = this.data.swapSrc;
    if (cur === -1 || cur == null) {
      // 第一下：选中
      this.setData({ swapSrc: idx });
      wx.vibrateShort && wx.vibrateShort({ type: 'light' });
      return;
    }
    if (cur === idx) {
      // 再点自己：取消选中
      this.setData({ swapSrc: -1 });
      return;
    }
    // 第二下：交换
    const list = [...this.data.form.images];
    [list[cur], list[idx]] = [list[idx], list[cur]];
    this.setData({ 'form.images': list, swapSrc: -1 });
    wx.vibrateShort && wx.vibrateShort({ type: 'medium' });
  },

  async save() {
    const f = this.data.form;
    if (!f.code.trim()) {
      wx.showToast({ title: '请输入款号', icon: 'none' });
      return;
    }
    if (!f.title.trim()) {
      wx.showToast({ title: '请输入产品名称', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    const product = {
      code: f.code.trim(),
      title: f.title.trim(),
      specs: f.specs.trim(),
      colors: f.colors.split(/[,，]/).map(s => s.trim()).filter(Boolean),
      keywords: f.keywords.split(/[,，]/).map(s => s.trim()).filter(Boolean),
      categoryIds: f.categoryIds,
      images: f.images,
      testReportImages: f.testReportImages,
      isPublic: f.isPublic,
    };
    if (this.data._editingId) product._id = this.data._editingId;
    // 附带尺寸表
    if (this.data.sizeChart && (this.data.sizeChart.sizes.length || this.data.sizeChart.rows.length)) {
      product.sizeChartTable = this.data.sizeChart;
    }
    try {
      const { result } = await call('adminUpsertProduct', { product });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      wx.showToast({ title: '保存成功', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 500);
    } catch (e) {
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },

  goBack() {
    wx.navigateBack({ delta: 1 });
  },
});
