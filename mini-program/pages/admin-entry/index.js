const { call } = require('../../utils/cloud');

Page({
  data: {
    openid: '',
    role: 'pending',
    quotes: [],
    loading: true,
  },
  async onLoad() {
    await this.fetchIdentity();
  },
  async onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 4 });
    if (!this.data.loading) await this.fetchIdentity();
  },
  async fetchIdentity() {
    this.setData({ loading: true });
    try {
      const { result } = await call('whoami');
      this.setData({
        openid: result.openid || '',
        role: result.role || 'pending',
        ownerConfigured: result.ownerConfigured || 0,
      });
      if (result.role === 'owner') await this.fetchQuotes();
    } catch (e) {
      console.error('[whoami failed]', e);
    }
    this.setData({ loading: false });
  },
  async fetchQuotes() {
    try {
      const { result } = await call('adminListQuotes');
      const list = ((result && result.quotes) || []).map(q => {
        const ts = q.updatedAt || q.createdAt;
        let updatedDateStr = '';
        if (ts) {
          const d = new Date(ts);
          updatedDateStr = `${d.getMonth() + 1}/${d.getDate()}`;
        }
        return { ...q, updatedDateStr };
      });
      this.setData({ quotes: list });
    } catch (_) {}
  },
  copyOpenId() {
    if (!this.data.openid) return;
    wx.setClipboardData({
      data: this.data.openid,
      success: () => wx.showToast({ title: 'OpenID 已复制', icon: 'none' }),
    });
  },
  goManage() {
    wx.navigateTo({ url: '/pages/manage/index' });
  },
  addQuote() {
    wx.navigateTo({ url: '/pages/quote-edit/index' });
  },
  editQuote(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/quote-edit/index?id=${id}` });
  },
  shareQuote(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/quote-edit/index?id=${id}&preview=1` });
  },
  async deleteQuote(e) {
    const id = e.currentTarget.dataset.id;
    const ok = await new Promise(r => wx.showModal({ title: '确认', content: '删除该报价单？', success: res => r(res.confirm) }));
    if (!ok) return;
    const { result } = await call('adminDeleteQuote', { id });
    if (result && result.error) {
      wx.showToast({ title: result.error, icon: 'none' });
      return;
    }
    wx.showToast({ title: '已删除', icon: 'success' });
    this.fetchQuotes();
  },
});
