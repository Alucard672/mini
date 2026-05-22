// 给富文本 HTML 注入内联样式，使 rich-text 组件能正确渲染段落间距
function styleHtml(html) {
  if (!html) return ''
  return html
    .replace(/<p(\b[^>]*)>/gi,          '<p$1 style="margin:0 0 0.8em 0;line-height:1.8;">')
    .replace(/<h1(\b[^>]*)>/gi,         '<h1$1 style="font-size:1.4em;font-weight:bold;margin:0 0 0.5em 0;">')
    .replace(/<h2(\b[^>]*)>/gi,         '<h2$1 style="font-size:1.2em;font-weight:bold;margin:0 0 0.5em 0;">')
    .replace(/<h3(\b[^>]*)>/gi,         '<h3$1 style="font-size:1.1em;font-weight:bold;margin:0 0 0.5em 0;">')
    .replace(/<ul(\b[^>]*)>/gi,         '<ul$1 style="margin:0 0 0.8em 0;padding-left:1.5em;">')
    .replace(/<ol(\b[^>]*)>/gi,         '<ol$1 style="margin:0 0 0.8em 0;padding-left:1.5em;">')
    .replace(/<li(\b[^>]*)>/gi,         '<li$1 style="margin-bottom:0.4em;line-height:1.8;">')
    .replace(/<blockquote(\b[^>]*)>/gi, '<blockquote$1 style="margin:0 0 0.8em 0;padding:0.4em 0 0.4em 1em;border-left:3px solid #ccc;color:#888;">')
}

Page({
  data: {
    product: null,
    currentImg: 0,
    saving: false,
    forbidden: false,
  },
  async onLoad(options) {
    // 优先用应用内跳转传递的数据
    let product = getApp().globalData.currentProduct || null;
    let forbidden = false;

    // 从分享链接冷启动时，按 code query 参数重新拉取
    if (!product && options && options.code) {
      wx.showLoading({ title: '加载中…', mask: true });
      try {
        const { result } = await require('../../utils/cloud').call('getProductDetail', { code: options.code });
        product = (result && result.product) || null;
        forbidden = !!(result && result.forbidden);
      } catch (_) {}
      wx.hideLoading();
    }

    // 无权查看的私有商品
    if (forbidden) {
      this.setData({ forbidden: true });
      wx.setNavigationBarTitle({ title: '无权查看' });
      return;
    }

    if (!product) {
      wx.showToast({ title: '商品不存在', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }

    const images = (product.images && product.images.length)
      ? product.images
      : (product.image ? [product.image] : []);
    this.setData({ product: { ...product, images, description: styleHtml(product.description) } });
    wx.setNavigationBarTitle({ title: product.code || '商品详情' });
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
  },
  onImgChange(e) {
    this.setData({ currentImg: e.detail.current });
  },
  goHome() {
    wx.switchTab({ url: '/pages/home/index' });
  },
  goDoc(e) {
    const { type } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/product-doc/index?type=${type}` });
  },
  copyDesc() {
    const desc = this.data.product.description || '';
    // 去掉 HTML 标签，只保留纯文本
    const plain = desc.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    wx.setClipboardData({
      data: plain,
      success: () => {
        wx.hideToast();
        wx.showToast({ title: '文字已复制', icon: 'success', duration: 2000 });
      }
    });
  },
  previewImg(e) {
    const { index } = e.currentTarget.dataset;
    wx.previewImage({
      current: this.data.product.images[index],
      urls: this.data.product.images
    });
  },
  previewTabImg(e) {
    const { index, type } = e.currentTarget.dataset;
    const urls = type === 'size'
      ? this.data.product.sizeChartImages
      : this.data.product.testReportImages;
    wx.previewImage({ current: urls[index], urls });
  },
  // 分享给好友
  onShareAppMessage() {
    const p = this.data.product;
    return {
      title: `${p.code}  ${p.title || ''}`.trim(),
      imageUrl: (p.images && p.images[0]) || p.image || '',
      path: `/pages/product-detail/index?code=${encodeURIComponent(p.code)}`
    };
  },
  // 朋友圈按钮点击：先尝试系统级分享，不支持时引导用右上角
  shareTimeline() {
    if (wx.canIUse('button.open-type.shareTimeline')) {
      // 能力已开通时直接呼起（理论上走 open-type 更佳，此处为保底）
      wx.showToast({ title: '请点击右上角 ··· → 分享到朋友圈', icon: 'none', duration: 2500 })
    } else {
      wx.showToast({ title: '请点击右上角 ··· → 分享到朋友圈', icon: 'none', duration: 2500 })
    }
  },
  // 分享到朋友圈（右上角 ··· 菜单）
  onShareTimeline() {
    const p = this.data.product;
    return {
      title: `${p.code}  ${p.title || ''}`.trim(),
      imageUrl: (p.images && p.images[0]) || p.image || '',
      query: `code=${encodeURIComponent(p.code)}`
    };
  },
  // 右上角 ··· > 收藏 时触发，定制收藏内容
  onAddToFavorites() {
    const p = this.data.product;
    return {
      title: `${p.code} ${p.title || ''}`.trim(),
      imageUrl: p.image || (p.images && p.images[0]) || ''
    };
  },
  // 下载全部图片到相册
  async saveAllImages() {
    if (this.data.saving) return;
    const images = this.data.product.images;
    if (!images || !images.length) return wx.showToast({ title: '暂无图片', icon: 'none' });

    this.setData({ saving: true });
    const total = images.length;
    let saved = 0;

    const downloadOne = async (url) => {
      if (url.startsWith('cloud://')) {
        const res = await wx.cloud.downloadFile({ fileID: url });
        return res.tempFilePath;
      }
      return new Promise((resolve, reject) => {
        wx.downloadFile({ url, success: r => resolve(r.tempFilePath), fail: reject });
      });
    };

    for (let i = 0; i < total; i++) {
      wx.showLoading({ title: `保存中 ${i + 1}/${total}…`, mask: true });
      try {
        const tempFilePath = await downloadOne(images[i]);
        await new Promise((resolve, reject) => {
          wx.saveImageToPhotosAlbum({ filePath: tempFilePath, success: resolve, fail: reject });
        });
        saved++;
      } catch (err) {
        if (err && err.errMsg && err.errMsg.includes('auth')) {
          wx.hideLoading();
          this.setData({ saving: false });
          wx.showModal({
            title: '需要相册权限',
            content: '请在设置中允许访问相册',
            confirmText: '去设置',
            cancelText: '取消',
            success: r => { if (r.confirm) wx.openSetting(); }
          });
          return;
        }
        // 单张失败继续保存其余
      }
    }

    wx.hideLoading();
    this.setData({ saving: false });
    wx.showToast({
      title: saved === total ? `已保存全部 ${total} 张` : `已保存 ${saved}/${total} 张`,
      icon: saved > 0 ? 'success' : 'none'
    });
  },
  // 打开图片预览，用户长按可选择「收藏」保存到微信收藏夹
  openForFavorite() {
    const images = this.data.product.images;
    const current = images[this.data.currentImg] || images[0];
    if (!current) return wx.showToast({ title: '暂无图片', icon: 'none' });
    wx.previewImage({
      current,
      urls: images,
      showmenu: true  // 显示长按菜单，包含「收藏」选项
    });
  }
});
