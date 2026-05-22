const { call } = require('../../utils/cloud');

const CACHE_TTL = 30 * 1000; // 30 秒内切回来直接用缓存

Page({
  _fetchedAt: 0,

  data: {
    categories: [],
    activeCategoryId: '',
    products: [],
    loading: false,
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 1 });
    const pending = getApp().globalData.pendingCategoryId;
    getApp().globalData.pendingCategoryId = '';

    const now = Date.now();
    const stale = !this._fetchedAt || (now - this._fetchedAt) > CACHE_TTL;

    if (pending) {
      // 指定跳转分类，必须刷新
      this.fetchData(pending);
    } else if (stale) {
      // 数据过期，用当前选中分类刷新
      this.fetchData(this.data.activeCategoryId || '');
    }
    // 否则直接显示已有数据，无需等待
  },
  async fetchData(categoryId) {
    this._fetchedAt = Date.now();
    this.setData({ loading: true });
    try {
      const { result } = await call('getCategoryData', { categoryId });
      this.setData({
        categories: result.categories || [],
        activeCategoryId: result.activeCategoryId,
        products: result.products || [],
        loading: false,
      });
    } catch (error) {
      this.setData({ loading: false });
      wx.showToast({ title: '分类数据加载失败', icon: 'none' });
    }
  },
  switchCategory(event) {
    const { id } = event.currentTarget.dataset;
    this.fetchData(id);
  }
});
