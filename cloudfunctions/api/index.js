// 公开读取 API — 供小程序前端调用
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

// 把已过期的 HTTPS tempURL 反向解析成永久的 cloud:// fileID
function tempUrlToFileId(url) {
  if (typeof url !== 'string' || !url.startsWith('http')) return url;
  try {
    const u = new URL(url);
    const match = /^([^.]+)\.(?:tcb\.qcloud\.la|cos\.[a-z0-9-]+\.myqcloud\.com)$/.exec(u.hostname);
    if (!match) return url;
    const bucket = match[1];
    const parts = /^[^-]+-(.+)-\d+$/.exec(bucket);
    if (!parts) return url;
    const envId = parts[1];
    const path = u.pathname.replace(/^\//, '');
    if (!path) return url;
    return `cloud://${envId}.${bucket}/${path}`;
  } catch (_) {
    return url;
  }
}
const normalizeUrl = (u) => tempUrlToFileId(u);

// 店主 openid（通过云函数环境变量 OWNER_OPENID 配置；多个用逗号分隔）
function getOwnerOpenIds() {
  return String(process.env.OWNER_OPENID || '').split(',').map(s => s.trim()).filter(Boolean);
}

// 读取访问者身份：owner / approved / pending
async function getViewerRole(openid) {
  if (!openid) return 'pending';
  if (getOwnerOpenIds().includes(openid)) return 'owner';
  try {
    const { data } = await db.collection('visitors').doc(openid).get();
    if (data && data.status === 'approved') return 'approved';
  } catch (_) {}
  return 'pending';
}

// 记录访客（owner 不记录）
async function trackVisitor(openid) {
  console.log('[trackVisitor] openid=', openid, 'ownerList=', getOwnerOpenIds());
  if (!openid) { console.log('[trackVisitor] no openid, skip'); return; }
  if (getOwnerOpenIds().includes(openid)) { console.log('[trackVisitor] is owner, skip'); return; }
  const now = Date.now();
  try {
    const res = await db.collection('visitors').doc(openid).update({
      data: { lastSeen: now, visits: _.inc(1) },
    });
    console.log('[trackVisitor] update res=', JSON.stringify(res));
    const updated = res && res.stats && res.stats.updated;
    if (!updated) {
      // 文档不存在，用 add 创建（_id 指定为 openid）
      const addRes = await db.collection('visitors').add({
        data: {
          _id: openid,
          firstSeen: now,
          lastSeen: now,
          visits: 1,
          status: 'pending',
        },
      });
      console.log('[trackVisitor] created via add:', JSON.stringify(addRes));
    }
  } catch (e) {
    console.error('[trackVisitor] failed:', e.message || e);
  }
}

// 按角色过滤产品（非 owner / 非 approved 的访客只能看到 isPublic !== false 的）
function filterByRole(products, role) {
  if (role === 'owner' || role === 'approved') return products;
  return (products || []).filter(p => p.isPublic !== false);
}

// 将产品列表中的图片 URL 批量转成临时 HTTPS URL
// 兼容两种历史数据：1) cloud:// fileID（标准）；2) 已过期的 tempURL（先反解析回 cloud://）
async function resolveProductImages(products) {
  if (!products || !products.length) return products;

  // 第一步：把所有图片字段先统一到 cloud:// 形式
  const normProducts = products.map(p => ({
    ...p,
    image: normalizeUrl(p.image),
    images: Array.isArray(p.images) ? p.images.map(normalizeUrl) : p.images,
    sizeChartImages: Array.isArray(p.sizeChartImages) ? p.sizeChartImages.map(normalizeUrl) : [],
    testReportImages: Array.isArray(p.testReportImages) ? p.testReportImages.map(normalizeUrl) : [],
  }));

  const cloudUrls = new Set();
  normProducts.forEach(p => {
    if (typeof p.image === 'string' && p.image.startsWith('cloud://')) cloudUrls.add(p.image);
    if (Array.isArray(p.images)) p.images.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
    if (Array.isArray(p.sizeChartImages)) p.sizeChartImages.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
    if (Array.isArray(p.testReportImages)) p.testReportImages.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
  });

  if (!cloudUrls.size) return normProducts;

  let tempMap = {};
  try {
    const res = await cloud.getTempFileURL({ fileList: Array.from(cloudUrls) });
    (res.fileList || []).forEach(f => { if (f.tempFileURL) tempMap[f.fileID] = f.tempFileURL; });
  } catch (_) {}

  const resolve = url => (typeof url === 'string' && url.startsWith('cloud://'))
    ? (tempMap[url] || url) : url;

  return normProducts.map(p => ({
    ...p,
    image: resolve(p.image),
    images: Array.isArray(p.images) ? p.images.map(resolve) : p.images,
    sizeChartImages: Array.isArray(p.sizeChartImages) ? p.sizeChartImages.map(resolve) : [],
    testReportImages: Array.isArray(p.testReportImages) ? p.testReportImages.map(resolve) : [],
  }));
}

const actions = {

  async getHomepageData(params) {
    const [homepageRes, productsRes] = await Promise.all([
      db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null })),
      db.collection('products').orderBy('updatedAt', 'desc').get().catch(() => ({ data: [] }))
    ]);
    const meta = homepageRes.data || {};
    const visibleProducts = filterByRole((productsRes.data || []).filter(p => !p.isOffShelf), params.__role);
    const liveProducts = visibleProducts.slice(0, 8);

    // 收集 banner / 分类入口中的 cloud:// URL
    const banners = meta.banners || [];
    const featuredCategories = meta.featuredCategories || [];
    const bannerCloudUrls = [];
    banners.forEach(b => { if (typeof b.image === 'string' && b.image.startsWith('cloud://')) bannerCloudUrls.push(b.image); });
    featuredCategories.forEach(c => { if (typeof c.image === 'string' && c.image.startsWith('cloud://')) bannerCloudUrls.push(c.image); });

    // banner 图片解析 和 商品图片解析 并行执行
    const [tempMap, resolved] = await Promise.all([
      bannerCloudUrls.length
        ? cloud.getTempFileURL({ fileList: bannerCloudUrls })
            .then(res => {
              const m = {};
              (res.fileList || []).forEach(f => { if (f.tempFileURL) m[f.fileID] = f.tempFileURL; });
              return m;
            })
            .catch(() => ({}))
        : Promise.resolve({}),
      resolveProductImages(liveProducts)
    ]);

    const rv = url => (typeof url === 'string' && url.startsWith('cloud://')) ? (tempMap[url] || url) : url;
    return {
      banners: banners.map(b => ({ ...b, image: rv(b.image) })),
      featuredCategories: featuredCategories.map(c => ({ ...c, image: rv(c.image) })),
      newProducts: resolved
    };
  },

  async getCategoryData(params) {
    const [homepageRes, productRes] = await Promise.all([
      db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null })),
      db.collection('products').where({ isOffShelf: _.neq(true) }).get().catch(() => ({ data: [] }))
    ]);
    const meta = homepageRes.data || {};
    const allCategories = meta.featuredCategories || [];
    const activeCategoryId = params.categoryId || (allCategories[0] && allCategories[0].id) || '';
    const allProducts = filterByRole(productRes.data || [], params.__role);
    const filtered = activeCategoryId
      ? allProducts.filter(p => Array.isArray(p.categoryIds) && p.categoryIds.includes(activeCategoryId))
      : allProducts;
    const resolved = await resolveProductImages(filtered);
    return { categories: allCategories, activeCategoryId, products: resolved };
  },

  async getRankingData(params) {
    const [rankingRes, productRes] = await Promise.all([
      db.collection('site_meta').doc('ranking').get().catch(() => ({ data: null })),
      db.collection('products').get().catch(() => ({ data: [] }))
    ]);
    const rankingDoc = rankingRes.data || {};
    const liveProducts = filterByRole((productRes.data || []).filter(p => !p.isOffShelf), params.__role);
    const resolved = await resolveProductImages(liveProducts);
    // 构建可见产品 ID 集合
    const visibleIds = new Set();
    resolved.forEach(p => {
      if (p._id) visibleIds.add(p._id);
      if (p.id) visibleIds.add(p.id);
      if (p.code) visibleIds.add(p.code);
    });
    // 过滤每个榜单分类内部的 products 数组：只保留可见的
    const rawRanking = rankingDoc.list || [];
    const filteredRanking = rawRanking.map(group => ({
      ...group,
      products: Array.isArray(group.products)
        ? group.products.filter(pid => visibleIds.has(pid))
        : [],
    }));
    return { ranking: filteredRanking, products: resolved };
  },

  async getColorCards(params) {
    const keyword = String(params.keyword || '').trim().toUpperCase();
    const query = keyword
      ? db.collection('color_cards').where({ code: db.RegExp({ regexp: keyword, options: 'i' }) })
      : db.collection('color_cards');
    const res = await query.get().catch(() => ({ data: [] }));
    return { list: res.data || [] };
  },

  async getAboutData(params) {
    const res = await db.collection('site_meta').doc('about').get().catch(() => ({ data: null }));
    return res.data || { companyName: '', intro: '', values: [], contact: {} };
  },

  async getProductDetail(params) {
    const code = String(params.code || '').trim();
    if (!code) return { product: null };
    // 先按文档 id 查，再按 code 字段兜底
    let found = null;
    const byId = await db.collection('products').doc(code).get().catch(() => null);
    if (byId && byId.data && !byId.data.isOffShelf) {
      found = byId.data;
    } else {
      const byCode = await db.collection('products').where({ code }).get().catch(() => ({ data: [] }));
      found = (byCode.data || []).find(p => !p.isOffShelf) || null;
    }
    if (!found) return { product: null };
    // 非授权访客无权查看私有产品
    if (found.isPublic === false && params.__role !== 'owner' && params.__role !== 'approved') {
      return { product: null, forbidden: true };
    }
    const [resolved] = await resolveProductImages([found]);
    return { product: resolved || null };
  },

  async searchProducts(params) {
    const keyword = String(params.keyword || '').trim();
    if (!keyword) return { products: [] };

    // 加载分类列表，用于按类别名称搜索
    const homepageRes = await db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null }));
    const categories = ((homepageRes.data || {}).featuredCategories) || [];
    // 找出名称包含关键词的分类 id
    const matchedCategoryIds = categories
      .filter(c => c.name && c.name.includes(keyword))
      .map(c => c.id);

    const res = await db.collection('products').get().catch(() => ({ data: [] }));
    const visible = filterByRole(res.data || [], params.__role);
    const kw = keyword.toUpperCase();
    const matched = visible.filter(p => {
      if (p.isOffShelf) return false;
      return (
        (p.code && p.code.toUpperCase().includes(kw)) ||
        (p.id && p.id.toUpperCase().includes(kw)) ||
        (p.title && p.title.includes(keyword)) ||
        (Array.isArray(p.colors) && p.colors.some(c => String(c).toUpperCase().includes(kw))) ||
        (Array.isArray(p.keywords) && p.keywords.some(k => String(k).includes(keyword))) ||
        (matchedCategoryIds.length && Array.isArray(p.categoryIds) &&
          matchedCategoryIds.some(cid => p.categoryIds.includes(cid)))
      );
    });
    const resolved = await resolveProductImages(matched);
    return { products: resolved };
  },

  async getSearchMeta(params) {
    const [homepageRes, productsRes] = await Promise.all([
      db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null })),
      db.collection('products').where({ isOffShelf: _.neq(true) }).get().catch(() => ({ data: [] })),
    ]);
    const meta = homepageRes.data || {};
    const products = productsRes.data || [];
    const colorsSet = new Set();
    const keywordsSet = new Set();
    products.forEach(p => {
      (p.colors || []).forEach(c => c && colorsSet.add(c));
      (p.keywords || []).forEach(k => k && keywordsSet.add(k));
    });
    return {
      categories: meta.featuredCategories || [],
      colors: Array.from(colorsSet).sort(),
      keywords: Array.from(keywordsSet).sort(),
    };
  },

  // 查询当前访客身份
  async whoami(params) {
    // 非 owner 且 visitors 集合里有记录，附带 profile 信息
    let profile = null;
    if (params.__openid && params.__role !== 'owner') {
      try {
        const { data } = await db.collection('visitors').doc(params.__openid).get();
        if (data) profile = { nickname: data.nickname || '', avatar: data.avatar || '' };
      } catch (_) {}
    }
    return {
      openid: params.__openid,
      role: params.__role,
      profile,
      ownerConfigured: getOwnerOpenIds().length,
    };
  },

  // 访客更新自己的头像和昵称
  async updateMyProfile(params) {
    if (!params.__openid) return { error: 'no openid' };
    if (params.__role === 'owner') return { error: 'owner 无需申请' };
    const data = {};
    if (typeof params.nickname === 'string') data.nickname = String(params.nickname).trim().slice(0, 40);
    if (typeof params.avatar === 'string') data.avatar = String(params.avatar).trim();
    if (!Object.keys(data).length) return { error: 'nothing to update' };
    data.updatedAt = Date.now();
    try {
      const res = await db.collection('visitors').doc(params.__openid).update({ data });
      if (!(res && res.stats && res.stats.updated)) {
        await db.collection('visitors').add({
          data: {
            _id: params.__openid,
            firstSeen: Date.now(),
            lastSeen: Date.now(),
            visits: 1,
            status: 'pending',
            ...data,
          },
        });
      }
      return { success: true };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  },

  // 访客列表（仅 owner 可见）
  async listVisitors(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    try {
      const res = await db.collection('visitors').orderBy('lastSeen', 'desc').limit(200).get();
      const list = res.data || [];
      // 把头像 cloud:// 转成可显示的 tempURL
      const cloudUrls = list.map(v => v.avatar).filter(u => typeof u === 'string' && u.startsWith('cloud://'));
      let tempMap = {};
      if (cloudUrls.length) {
        try {
          const r = await cloud.getTempFileURL({ fileList: cloudUrls });
          (r.fileList || []).forEach(f => { if (f.tempFileURL) tempMap[f.fileID] = f.tempFileURL; });
        } catch (_) {}
      }
      const resolved = list.map(v => ({
        ...v,
        avatar: (typeof v.avatar === 'string' && v.avatar.startsWith('cloud://')) ? (tempMap[v.avatar] || '') : (v.avatar || ''),
      }));
      return { visitors: resolved };
    } catch (e) {
      console.error('[listVisitors] failed:', e.message || e);
      return { visitors: [], debugError: String(e.message || e) };
    }
  },

  // 更新访客状态（仅 owner）
  async setVisitorStatus(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const target = String(params.openid || '').trim();
    const status = params.status; // 'approved' | 'rejected' | 'pending'
    if (!target || !['approved', 'rejected', 'pending'].includes(status)) return { error: 'bad params' };
    await db.collection('visitors').doc(target).update({ data: { status, updatedAt: Date.now() } }).catch(() => {});
    return { success: true };
  },

  // ─── 以下仅店主可调用的产品管理 ─────────────────────────────

  // 店主：所有产品（不过滤公开/私有、不过滤下架），用于维护列表
  async adminListProducts(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const res = await db.collection('products').orderBy('updatedAt', 'desc').get().catch(() => ({ data: [] }));
    return { products: await resolveProductImages(res.data || []) };
  },

  // 店主：切换产品公开/私有 或 上下架
  async adminToggleProduct(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const id = String(params.id || '').trim();
    if (!id) return { error: 'bad params' };
    const patch = { updatedAt: Date.now() };
    if (typeof params.isPublic === 'boolean') patch.isPublic = params.isPublic;
    if (typeof params.isOffShelf === 'boolean') patch.isOffShelf = params.isOffShelf;
    await db.collection('products').doc(id).update({ data: patch }).catch(() => {});
    return { success: true };
  },

  // 店主：创建或更新产品
  async adminUpsertProduct(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const product = params.product || {};
    const code = String(product.code || '').trim();
    if (!code) return { error: '缺少款号' };
    if (!product.title) return { error: '缺少产品名称' };

    const id = product._id || product.id || code;
    const now = Date.now();
    // 把前端可能传过来的 tempURL 统一转成 cloud:// fileID 再存库
    const cleanImgs = (arr) => Array.isArray(arr) ? arr.map(normalizeUrl).filter(Boolean) : [];
    const imgs = cleanImgs(product.images);
    const data = {
      code,
      title: String(product.title || '').trim(),
      specs: String(product.specs || '').trim(),
      colors: Array.isArray(product.colors) ? product.colors : [],
      keywords: Array.isArray(product.keywords) ? product.keywords : [],
      categoryIds: Array.isArray(product.categoryIds) ? product.categoryIds : [],
      images: imgs,
      image: imgs[0] || '',
      description: product.description || '',
      isPublic: product.isPublic !== false,
      isOffShelf: product.isOffShelf === true,
      sizeChartImages: cleanImgs(product.sizeChartImages),
      testReportImages: cleanImgs(product.testReportImages),
      sizeChartTable: product.sizeChartTable && typeof product.sizeChartTable === 'object'
        ? { sizes: product.sizeChartTable.sizes || [], rows: product.sizeChartTable.rows || [] }
        : { sizes: [], rows: [] },
      updatedAt: now,
    };
    // 用 set 覆盖写（存在则覆盖字段，不存在则创建），保留旧的未传字段需要用 update
    try {
      const exists = await db.collection('products').doc(id).get().catch(() => null);
      if (exists && exists.data) {
        await db.collection('products').doc(id).update({ data });
      } else {
        await db.collection('products').doc(id).set({ data: { ...data, _id: id, createdAt: now } });
      }
      return { success: true, id };
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  },

  // 店主：获取关于页内容（可含非公开字段）
  async adminGetAbout(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const res = await db.collection('site_meta').doc('about').get().catch(() => ({ data: null }));
    return res.data || { companyName: '', intro: '', values: [] };
  },

  // 店主：保存关于页
  async adminSaveAbout(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const payload = params.payload || {};
    const data = {
      companyName: String(payload.companyName || '').trim(),
      intro: String(payload.intro || ''),
      values: Array.isArray(payload.values) ? payload.values.map(v => String(v || '').trim()).filter(Boolean) : [],
      updatedAt: Date.now(),
    };
    try {
      await db.collection('site_meta').doc('about').set({ data: { ...data, _id: 'about' } });
      return { success: true };
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  },

  // 店主：获取分类列表（用于新增/编辑产品时选择）
  async adminGetCategories(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const res = await db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null }));
    return { categories: (res.data && res.data.featuredCategories) || [] };
  },

  // 店主：获取轮播图列表
  async adminGetBanners(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const res = await db.collection('site_meta').doc('homepage').get().catch(() => ({ data: null }));
    const banners = (res.data && res.data.banners) || [];
    // 解析图片 URL
    const cloudUrls = banners.filter(b => typeof b.image === 'string' && b.image.startsWith('cloud://')).map(b => b.image);
    let tempMap = {};
    if (cloudUrls.length) {
      try {
        const r = await cloud.getTempFileURL({ fileList: cloudUrls });
        (r.fileList || []).forEach(f => { if (f.tempFileURL) tempMap[f.fileID] = f.tempFileURL; });
      } catch (_) {}
    }
    const resolved = banners.map(b => ({ ...b, image: tempMap[b.image] || b.image }));
    return { banners: resolved };
  },

  // 店主：保存轮播图列表
  async adminSaveBanners(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const list = Array.isArray(params.banners) ? params.banners : [];
    const normalized = list.map(b => ({
      image: String(b.image || ''),
      title: String(b.title || ''),
      subtitle: String(b.subtitle || ''),
    })).filter(b => b.image);
    try {
      await db.collection('site_meta').doc('homepage').update({
        data: { banners: normalized, updatedAt: Date.now() }
      });
      return { success: true };
    } catch (e) {
      try {
        await db.collection('site_meta').doc('homepage').set({
          data: { _id: 'homepage', banners: normalized, featuredCategories: [], updatedAt: Date.now() }
        });
        return { success: true };
      } catch (err) {
        return { error: String(err && err.message || err) };
      }
    }
  },

  // ─── 核价报价单 ─────────────────────────────────────────────

  // 店主：报价单列表
  async adminListQuotes(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const res = await db.collection('quotes').orderBy('updatedAt', 'desc').limit(200).get().catch(() => ({ data: [] }));
    const list = res.data || [];
    // 解析图片
    const cloudUrls = list.map(q => q.productImage).filter(u => typeof u === 'string' && u.startsWith('cloud://'));
    let tempMap = {};
    if (cloudUrls.length) {
      try {
        const r = await cloud.getTempFileURL({ fileList: cloudUrls });
        (r.fileList || []).forEach(f => { if (f.tempFileURL) tempMap[f.fileID] = f.tempFileURL; });
      } catch (_) {}
    }
    const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
    const resolved = list.map(q => {
      const yarnAmt = num(q.yarn && q.yarn.weight) * num(q.yarn && q.yarn.price)
        * (1 + num(q.yarn && q.yarn.loss) / 100);
      const washAmt = num(q.washing && q.washing.weight) * num(q.washing && q.washing.price);
      const accAmt = (q.accessories || []).reduce((s, a) => s + num(a.price) * num(a.qty), 0);
      const procAmt = (q.processes || []).reduce((s, p) => s + num(p.price), 0);
      const cost = Math.round((yarnAmt + washAmt + accAmt + procAmt) * 100) / 100;
      return {
        ...q,
        cost,
        productImage: (typeof q.productImage === 'string' && q.productImage.startsWith('cloud://'))
          ? (tempMap[q.productImage] || q.productImage) : (q.productImage || ''),
      };
    });
    return { quotes: resolved };
  },

  // 店主：获取单个报价单
  async adminGetQuote(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const id = String(params.id || '').trim();
    if (!id) return { error: 'bad params' };
    const res = await db.collection('quotes').doc(id).get().catch(() => null);
    if (!res || !res.data) return { error: 'not found' };
    const q = res.data;
    if (typeof q.productImage === 'string' && q.productImage.startsWith('cloud://')) {
      try {
        const r = await cloud.getTempFileURL({ fileList: [q.productImage] });
        const f = (r.fileList || [])[0];
        if (f && f.tempFileURL) q.productImage = f.tempFileURL;
      } catch (_) {}
    }
    return { quote: q };
  },

  // 店主：保存报价单（创建或更新）
  async adminSaveQuote(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const q = params.quote || {};
    const code = String(q.productCode || '').trim();
    if (!code) return { error: '缺少款号' };
    const num = (v) => {
      const n = Number(v);
      return isFinite(n) ? n : 0;
    };
    const yarn = q.yarn || {};
    const washing = q.washing || {};
    const accessories = Array.isArray(q.accessories) ? q.accessories.map(a => ({
      name: String(a.name || '').trim(),
      price: num(a.price),
      qty: num(a.qty),
    })) : [];
    const processes = Array.isArray(q.processes) ? q.processes.map(p => ({
      name: String(p.name || '').trim(),
      price: num(p.price),
    })) : [];
    const data = {
      productCode: code,
      productTitle: String(q.productTitle || '').trim(),
      productImage: normalizeUrl(q.productImage || ''),
      yarn: { weight: num(yarn.weight), price: num(yarn.price), loss: num(yarn.loss) },
      washing: { weight: num(washing.weight), price: num(washing.price) },
      accessories,
      processes,
      quotePrice: num(q.quotePrice),
      remark: String(q.remark || ''),
      updatedAt: Date.now(),
    };
    try {
      const id = String(q._id || '').trim();
      if (id) {
        await db.collection('quotes').doc(id).update({ data });
        return { success: true, id };
      } else {
        const res = await db.collection('quotes').add({ data: { ...data, createdAt: Date.now() } });
        return { success: true, id: res._id };
      }
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  },

  // 店主：删除报价单
  async adminDeleteQuote(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const id = String(params.id || '').trim();
    if (!id) return { error: 'bad params' };
    try {
      await db.collection('quotes').doc(id).remove();
      return { success: true };
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  },

  // 店主：保存分类列表
  async adminSaveCategories(params) {
    if (params.__role !== 'owner') return { error: 'forbidden' };
    const list = Array.isArray(params.categories) ? params.categories : [];
    // 清洗 + 自动生成 icon
    const normalized = list.map(c => {
      const id = String(c.id || '').trim();
      const name = String(c.name || '').trim();
      const seg = id.split(/[-_\s]/).filter(Boolean)[0] || '';
      const icon = seg.replace(/[^a-zA-Z0-9]/g, '').slice(0, 7).toUpperCase() || name.slice(0, 4).toUpperCase();
      return { id, name, icon, image: c.image || '' };
    }).filter(c => c.id && c.name);
    try {
      // 仅更新 featuredCategories 字段
      await db.collection('site_meta').doc('homepage').update({
        data: { featuredCategories: normalized, updatedAt: Date.now() }
      });
      return { success: true };
    } catch (e) {
      // 文档不存在时创建
      try {
        await db.collection('site_meta').doc('homepage').set({
          data: { _id: 'homepage', featuredCategories: normalized, banners: [], updatedAt: Date.now() }
        });
        return { success: true };
      } catch (err) {
        return { error: String(err && err.message || err) };
      }
    }
  },

};

exports.main = async (event) => {
  const action = event.action;
  if (!action || !actions[action]) return { error: 'unknown action: ' + action };

  // 注入身份信息供所有 action 使用
  const wxCtx = cloud.getWXContext();
  const openid = wxCtx.OPENID || '';
  const role = await getViewerRole(openid);
  event.__openid = openid;
  event.__role = role;

  // 非 owner 的访问记录一笔（必须 await，否则云函数早返回后 DB 写入会被打断）
  if (role !== 'owner') {
    await trackVisitor(openid).catch((e) => console.error('[trackVisitor catch]', e));
  }

  return actions[action](event);
};
