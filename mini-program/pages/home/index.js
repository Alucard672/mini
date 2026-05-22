const { call } = require('../../utils/cloud');

let searchTimer = null;
const CACHE_TTL = 30 * 1000;

Page({
  _fetchedAt: 0,

  data: {
    banners: [],
    categories: [],
    newProducts: [],
    keyword: '',
    searchResults: [],
    searching: false,
    showSearch: false,
    loading: true
  },
  onLoad() {
    this.fetchData();
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 0 });
    const now = Date.now();
    if (!this.data.loading && (!this._fetchedAt || now - this._fetchedAt > CACHE_TTL)) {
      this.fetchData();
    }
  },
  async fetchData() {
    this._fetchedAt = Date.now();
    try {
      const { result } = await call('getHomepageData');
      this.setData({
        banners: result.banners || [],
        categories: result.featuredCategories || [],
        newProducts: result.newProducts || [],
        loading: false
      });
    } catch (error) {
      this.setData({ loading: false });
      wx.showToast({ title: '首页数据加载失败', icon: 'none' });
    }
  },
  onSearchInput(e) {
    const keyword = e.detail.value;
    this.setData({ keyword });
    if (searchTimer) clearTimeout(searchTimer);
    if (!keyword.trim()) {
      this.setData({ showSearch: false, searchResults: [] });
      return;
    }
    this.setData({ showSearch: true, searching: true });
    searchTimer = setTimeout(() => this.doSearch(keyword), 350);
  },
  async doSearch(keyword) {
    try {
      const { result } = await call('searchProducts', { keyword: keyword.trim() });
      this.setData({ searchResults: result.products || [], searching: false });
    } catch (err) {
      this.setData({ searching: false });
      wx.showToast({ title: '搜索失败', icon: 'none' });
    }
  },
  clearSearch() {
    if (searchTimer) clearTimeout(searchTimer);
    this.setData({ keyword: '', showSearch: false, searchResults: [], searching: false });
  },
  goCategory(event) {
    const { id } = event.currentTarget.dataset;
    wx.switchTab({ url: '/pages/category/index' });
    getApp().globalData.pendingCategoryId = id;
  }
});
