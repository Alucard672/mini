const { call } = require('../../utils/cloud');

Page({
  data: {
    keyword: '',
    list: []
  },
  onLoad() {
    this.fetchData();
  },
  async fetchData() {
    try {
      const { result } = await call('getColorCards', { keyword: this.data.keyword.trim().toUpperCase() });
      this.setData({
        list: result.list || []
      });
    } catch (error) {
      wx.showToast({
        title: '色卡数据加载失败',
        icon: 'none'
      });
    }
  },
  onInput(event) {
    this.setData({ keyword: event.detail.value });
  },
  onSearch() {
    this.fetchData();
  }
});
