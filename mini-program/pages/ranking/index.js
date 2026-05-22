const { call } = require('../../utils/cloud');

Page({
  data: {
    ranking: [],
    productsById: {}
  },
  onLoad() {
    this.fetchData();
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 2 });
  },
  async fetchData() {
    try {
      const { result } = await call('getRankingData');
      const productsById = {};
      (result.products || []).forEach((item) => {
        productsById[item.id] = item;
      });

      this.setData({
        ranking: result.ranking || [],
        productsById
      });
    } catch (error) {
      wx.showToast({
        title: '榜单数据加载失败',
        icon: 'none'
      });
    }
  }
});
