Component({
  properties: {
    product: {
      type: Object,
      value: {}
    }
  },
  methods: {
    goDetail() {
      getApp().globalData.currentProduct = this.properties.product;
      wx.navigateTo({ url: '/pages/product-detail/index' });
    }
  }
});
