App({
  globalData: {
    envId: 'cloud1-9gmejefzf48c585e',
    categories: []
  },
  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({
        env: this.globalData.envId,
        traceUser: true
      });
    }
  },
  onError(err) {
    console.error('[app.onError] >>>>>>', err);
  },
  onUnhandledRejection({ reason, promise }) {
    console.error('[unhandledRejection] reason =', reason);
    console.error('[unhandledRejection] stack  =', reason && reason.stack);
  }
});
