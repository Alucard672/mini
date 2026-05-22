const { call } = require('../utils/cloud');

const ALL_TABS = [
  { pagePath: '/pages/home/index', text: '首页', icon: '/images/tab/home.png', iconActive: '/images/tab/home-active.png' },
  { pagePath: '/pages/category/index', text: '分类', icon: '/images/tab/category.png', iconActive: '/images/tab/category-active.png' },
  { pagePath: '/pages/ranking/index', text: '榜单', icon: '/images/tab/ranking.png', iconActive: '/images/tab/ranking-active.png' },
  { pagePath: '/pages/about/index', text: '关于', icon: '/images/tab/about.png', iconActive: '/images/tab/about-active.png' },
  {
    pagePath: '/pages/admin-entry/index',
    text: '报价',
    // 内联 SVG：报价单 / 单据图标（带 ¥ 符号），配色同其他 tab
    icon: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%237f766e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13h2.5l-2 3h5"/><path d="M9 16h6"/><path d="M11.5 13v6"/></svg>',
    iconActive: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%23aa6f43" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13h2.5l-2 3h5"/><path d="M9 16h6"/><path d="M11.5 13v6"/></svg>',
    ownerOnly: true,
  },
];

Component({
  data: {
    selected: 0,
    tabs: ALL_TABS.filter(t => !t.ownerOnly),
    color: '#7f766e',
    selectedColor: '#aa6f43',
  },
  lifetimes: {
    attached() {
      this.syncRole();
    },
  },
  methods: {
    async syncRole() {
      // 开发者工具里默认展示所有 tab，方便调试（真机仍按身份过滤）
      let isDevtools = false;
      try {
        const info = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync();
        isDevtools = info.platform === 'devtools';
      } catch (_) {}
      if (isDevtools) {
        this.setData({ tabs: ALL_TABS });
        return;
      }
      try {
        const { result } = await call('whoami');
        const isOwner = result && result.role === 'owner';
        const tabs = ALL_TABS.filter(t => !t.ownerOnly || isOwner);
        this.setData({ tabs });
      } catch (_) {}
    },
    switchTab(e) {
      const { path, index } = e.currentTarget.dataset;
      wx.switchTab({ url: path });
      this.setData({ selected: Number(index) });
    },
  },
});
