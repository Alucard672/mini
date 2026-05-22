const { call } = require('../../utils/cloud');

const TABS = [
  { key: 'products', text: '产品' },
  { key: 'visitors', text: '访客' },
  { key: 'banners', text: '轮播图' },
  { key: 'categories', text: '分类' },
  { key: 'about', text: '关于' },
];

Page({
  data: {
    tabs: TABS,
    activeTab: 'products',
    products: [],
    visitors: [],
    categories: [],
    banners: [],
    about: { companyName: '', intro: '', valuesText: '' },
    loading: false,
    categoriesSaving: false,
    bannersSaving: false,
    aboutSaving: false,
  },
  onLoad() {
    this.loadTab(this.data.activeTab);
  },
  goBack() {
    wx.navigateBack({ delta: 1 });
  },
  onShow() {
    // 从新增/编辑页返回时刷新
    if (this.data.activeTab === 'products') this.loadProducts();
    else if (this.data.activeTab === 'visitors') this.loadVisitors();
  },
  switchTab(e) {
    const key = e.currentTarget.dataset.key;
    if (key === this.data.activeTab) return;
    this.setData({ activeTab: key });
    this.loadTab(key);
  },
  addProduct() {
    wx.navigateTo({ url: '/pages/product-edit/index' });
  },
  editProduct(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/product-edit/index?id=${id}` });
  },
  copyStorageLink() {
    const url = 'https://console.cloud.tencent.com/tcb/storage';
    wx.setClipboardData({
      data: url,
      success: () => wx.showModal({
        title: '查看存储用量',
        content: '链接已复制，请在电脑浏览器打开 CloudBase 控制台查看详细容量：\n' + url,
        showCancel: false,
      }),
    });
  },
  async loadTab(key) {
    if (key === 'products') await this.loadProducts();
    else if (key === 'visitors') await this.loadVisitors();
    else if (key === 'categories') await this.loadCategories();
    else if (key === 'banners') await this.loadBanners();
    else if (key === 'about') await this.loadAbout();
  },

  // ── 访客列表 ─────────────────────────────────────
  async loadVisitors() {
    this.setData({ loading: true });
    try {
      const { result } = await call('listVisitors');
      this.setData({ visitors: (result && result.visitors) || [] });
    } catch (_) {} finally {
      this.setData({ loading: false });
    }
  },
  async approveVisitor(e) {
    const openid = e.currentTarget.dataset.openid;
    await call('setVisitorStatus', { openid, status: 'approved' });
    wx.showToast({ title: '已通过', icon: 'success' });
    this.loadVisitors();
  },
  async rejectVisitor(e) {
    const openid = e.currentTarget.dataset.openid;
    await call('setVisitorStatus', { openid, status: 'rejected' });
    wx.showToast({ title: '已拒绝', icon: 'none' });
    this.loadVisitors();
  },
  async resetVisitor(e) {
    const openid = e.currentTarget.dataset.openid;
    await call('setVisitorStatus', { openid, status: 'pending' });
    wx.showToast({ title: '已撤回', icon: 'none' });
    this.loadVisitors();
  },

  // ── 关于页 ─────────────────────────────────────
  async loadAbout() {
    this.setData({ loading: true });
    try {
      const { result } = await call('adminGetAbout');
      const a = result || {};
      this.setData({
        about: {
          companyName: a.companyName || '',
          intro: a.intro || '',
          valuesText: Array.isArray(a.values) ? a.values.join('\n') : '',
        },
      });
    } catch (_) {}
    this.setData({ loading: false });
  },
  onAboutInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`about.${field}`]: e.detail.value });
  },
  async saveAbout() {
    this.setData({ aboutSaving: true });
    try {
      const a = this.data.about;
      const payload = {
        companyName: a.companyName,
        intro: a.intro,
        values: a.valuesText.split('\n').map(s => s.trim()).filter(Boolean),
      };
      const { result } = await call('adminSaveAbout', { payload });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      wx.showToast({ title: '已保存', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ aboutSaving: false });
    }
  },

  // ── 轮播图 ─────────────────────────────────────
  async loadBanners() {
    this.setData({ loading: true });
    try {
      const { result } = await call('adminGetBanners');
      this.setData({ banners: (result && result.banners) || [] });
    } catch (_) {}
    this.setData({ loading: false });
  },
  addBanner() {
    this.setData({ banners: [...this.data.banners, { image: '', title: '', subtitle: '' }] });
  },
  removeBanner(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ banners: this.data.banners.filter((_, i) => i !== idx) });
  },
  moveBannerUp(e) {
    const idx = e.currentTarget.dataset.index;
    if (idx === 0) return;
    const list = [...this.data.banners];
    [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
    this.setData({ banners: list });
  },
  moveBannerDown(e) {
    const idx = e.currentTarget.dataset.index;
    if (idx >= this.data.banners.length - 1) return;
    const list = [...this.data.banners];
    [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
    this.setData({ banners: list });
  },
  onBannerInput(e) {
    const { index, field } = e.currentTarget.dataset;
    const banners = [...this.data.banners];
    banners[index] = { ...banners[index], [field]: e.detail.value };
    this.setData({ banners });
  },
  async pickBannerImage(e) {
    const idx = e.currentTarget.dataset.index;
    try {
      const res = await wx.chooseMedia({ count: 1, mediaType: ['image'], sizeType: ['original'] });
      const f = res.tempFiles[0];
      const ext = (f.tempFilePath.split('.').pop() || 'jpg').toLowerCase();
      const cloudPath = `banners/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      wx.showLoading({ title: '上传中…' });
      const up = await wx.cloud.uploadFile({ cloudPath, filePath: f.tempFilePath });
      wx.hideLoading();
      const banners = [...this.data.banners];
      banners[idx] = { ...banners[idx], image: up.fileID };
      this.setData({ banners });
    } catch (e2) {
      wx.hideLoading();
      if (e2 && e2.errMsg && e2.errMsg.includes('cancel')) return;
      wx.showToast({ title: '上传失败', icon: 'none' });
    }
  },
  async saveBanners() {
    this.setData({ bannersSaving: true });
    try {
      const { result } = await call('adminSaveBanners', { banners: this.data.banners });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      wx.showToast({ title: '已保存', icon: 'success' });
      await this.loadBanners();
    } catch (e) {
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ bannersSaving: false });
    }
  },
  async loadCategories() {
    this.setData({ loading: true });
    try {
      const { result } = await call('adminGetCategories');
      this.setData({ categories: (result && result.categories) || [] });
    } catch (_) {}
    this.setData({ loading: false });
  },
  addCategory() {
    const categories = [...this.data.categories, { id: '', name: '', icon: '' }];
    this.setData({ categories });
  },
  removeCategory(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ categories: this.data.categories.filter((_, i) => i !== idx) });
  },
  onCategoryInput(e) {
    const { index, field } = e.currentTarget.dataset;
    const categories = [...this.data.categories];
    categories[index] = { ...categories[index], [field]: e.detail.value };
    this.setData({ categories });
  },
  async saveCategories() {
    this.setData({ categoriesSaving: true });
    try {
      const { result } = await call('adminSaveCategories', { categories: this.data.categories });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      wx.showToast({ title: '已保存', icon: 'success' });
      await this.loadCategories(); // 重新加载以拿到自动生成的 icon
    } catch (e) {
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ categoriesSaving: false });
    }
  },
  async loadProducts() {
    this.setData({ loading: true });
    try {
      const { result } = await call('adminListProducts');
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      this.setData({ products: result.products || [] });
    } catch (e) {
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },
  async togglePublic(e) {
    const { id, pub } = e.currentTarget.dataset;
    const next = !pub;
    await call('adminToggleProduct', { id, isPublic: next });
    this.updateLocal(id, { isPublic: next });
    wx.showToast({ title: next ? '已设为公开' : '已设为私有', icon: 'none' });
  },
  async toggleShelf(e) {
    const { id, off } = e.currentTarget.dataset;
    const next = !off;
    await call('adminToggleProduct', { id, isOffShelf: next });
    this.updateLocal(id, { isOffShelf: next });
    wx.showToast({ title: next ? '已下架' : '已上架', icon: 'none' });
  },
  updateLocal(id, patch) {
    const products = this.data.products.map(p => p._id === id ? { ...p, ...patch } : p);
    this.setData({ products });
  },
});
