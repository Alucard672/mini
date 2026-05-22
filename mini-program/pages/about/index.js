const { call } = require('../../utils/cloud');

Page({
  data: {
    companyName: '',
    intro: '',
    values: [],
    contact: {},
    role: '',
    openid: '',
    myAvatar: '',
    myNickname: '',
    saving: false,
  },
  onLoad() {
    this.fetchData();
    this.checkRole();
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 3 });
    this.checkRole();
  },
  async checkRole() {
    try {
      const { result } = await call('whoami');
      this.setData({
        role: result.role || '',
        myAvatar: (result.profile && result.profile.avatar) || '',
        myNickname: (result.profile && result.profile.nickname) || '',
      });
    } catch (_) {}
  },
  async onChooseAvatar(e) {
    const tempPath = e.detail.avatarUrl;
    if (!tempPath) return;
    try {
      wx.showLoading({ title: '上传中…', mask: true });
      const ext = (tempPath.split('.').pop() || 'jpg').toLowerCase();
      const cloudPath = `visitors/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await wx.cloud.uploadFile({ cloudPath, filePath: tempPath });
      wx.hideLoading();
      this.setData({ myAvatar: up.fileID });
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '头像上传失败', icon: 'none' });
    }
  },
  onNicknameInput(e) {
    this.setData({ myNickname: e.detail.value });
  },
  async saveProfile() {
    if (!this.data.myNickname && !this.data.myAvatar) {
      wx.showToast({ title: '请至少填写昵称或上传头像', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      const { result } = await call('updateMyProfile', {
        nickname: this.data.myNickname,
        avatar: this.data.myAvatar,
      });
      if (result && result.error) {
        wx.showToast({ title: result.error, icon: 'none' });
        return;
      }
      wx.showToast({ title: '已提交，请等待店家审核', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: '提交失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },
  goVisitorPanel() {
    wx.navigateTo({ url: '/pages/admin-entry/index' });
  },
  async fetchData() {
    try {
      const { result } = await call('getAboutData');
      this.setData(result);
    } catch (error) {
      wx.showToast({ title: '公司信息加载失败', icon: 'none' });
    }
  },
});
