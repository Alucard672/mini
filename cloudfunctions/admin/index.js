// 管理后台 API — 供 admin-web 通过 HTTP 调用
// 所有操作通过请求体的 action 字段路由，只需一个 HTTP 触发器
const cloud = require('wx-server-sdk');
const tcb = require('@cloudbase/node-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
// @cloudbase/node-sdk 用于生成预签名直传地址（wx-server-sdk 不支持 getUploadMetadata）
const tcbApp = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV });

// 把已过期的 tempURL（如 https://xxx.tcb.qcloud.la/path 或 cos.myqcloud.com）反向解析为 cloud:// fileID
// 数据库早期可能存了过期的签名 URL，需要一次性修正为永久 fileID
function tempUrlToFileId(url) {
  if (typeof url !== 'string' || !url.startsWith('http')) return url;
  try {
    const u = new URL(url);
    const match = /^([^.]+)\.(?:tcb\.qcloud\.la|cos\.[a-z0-9-]+\.myqcloud\.com)$/.exec(u.hostname);
    if (!match) return url;
    const bucket = match[1]; // 形如 636c-cloud1-xxx-1234567890
    // bucket = <4-hex>-<envId>-<appId>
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

// Token 验证：优先读环境变量，未设置则使用内置默认值
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '7105df1559eb6a7108c08aa4510b593b';

// 关键词 → 分类映射
const keywordCategoryMap = {
  韩系: ['theme-series'],
  上衣: ['base-layer'],
  打底: ['base-layer'],
  开衫: ['cardigan'],
  早秋: ['early-autumn'],
  秋冬: ['autumn-winter'],
  加厚: ['thickened'],
  下装: ['bottoms'],
  外套: ['outerwear'],
  新品: ['new-arrival']
};

// ─── HTTP 工具 ────────────────────────────────────────────────

function parseBody(event) {
  if (!event) return {};
  if (event.body) {
    if (typeof event.body === 'string') {
      try { return JSON.parse(event.body); } catch (_) { return {}; }
    }
    return event.body;
  }
  return event;
}

function checkToken(event) {
  if (!ADMIN_TOKEN) return true;
  const h = event.headers || {};
  const token = h['x-admin-token'] || h['X-Admin-Token'] || parseBody(event).adminToken || '';
  return token === ADMIN_TOKEN;
}

function reply(data, status = 200) {
  const body = status === 200
    ? JSON.stringify({ code: 0, data })
    : JSON.stringify({ code: status, message: data });
  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.ADMIN_ORIGIN || '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Token',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    },
    body
  };
}

// ─── 各操作处理器 ─────────────────────────────────────────────

const actions = {

  async bootstrap(params) {
    async function getDoc(id) {
      try { const { data } = await db.collection('site_meta').doc(id).get(); return data || null; }
      catch (_) { return null; }
    }
    const [homepage, rankingDoc, about, productsRes] = await Promise.all([
      getDoc('homepage'),
      getDoc('ranking'),
      getDoc('about'),
      db.collection('products').get().catch(() => ({ data: [] }))
    ]);

    let allProducts = productsRes.data || [];

    // 数据迁移：把旧数据里存的过期 tempURL 转回 cloud:// fileID，并回写数据库
    const migrateImgs = (arr) => Array.isArray(arr) ? arr.map(tempUrlToFileId) : arr;
    const productsNeedMigration = [];
    allProducts = allProducts.map(p => {
      const next = {
        ...p,
        image: tempUrlToFileId(p.image),
        images: migrateImgs(p.images),
        sizeChartImages: migrateImgs(p.sizeChartImages),
        testReportImages: migrateImgs(p.testReportImages),
      };
      const changed =
        next.image !== p.image ||
        JSON.stringify(next.images) !== JSON.stringify(p.images) ||
        JSON.stringify(next.sizeChartImages) !== JSON.stringify(p.sizeChartImages) ||
        JSON.stringify(next.testReportImages) !== JSON.stringify(p.testReportImages);
      if (changed) productsNeedMigration.push(next);
      return next;
    });
    // 同步迁移 homepage 里的 banner / 分类图片
    let homepageNeedsMigration = false;
    if (homepage) {
      const banners = (homepage.banners || []).map(b => {
        const img = tempUrlToFileId(b.image);
        if (img !== b.image) homepageNeedsMigration = true;
        return { ...b, image: img };
      });
      const cats = (homepage.featuredCategories || []).map(c => {
        const img = tempUrlToFileId(c.image);
        if (img !== c.image) homepageNeedsMigration = true;
        return { ...c, image: img };
      });
      homepage.banners = banners;
      homepage.featuredCategories = cats;
    }
    // 异步写回 DB（失败不阻塞返回）
    if (productsNeedMigration.length) {
      Promise.all(productsNeedMigration.map(p =>
        db.collection('products').doc(p._id).update({ data: {
          image: p.image, images: p.images,
          sizeChartImages: p.sizeChartImages, testReportImages: p.testReportImages,
        }}).catch(e => console.error('[migrate] product failed', p._id, e))
      )).catch(() => {});
      console.log('[migrate] migrated', productsNeedMigration.length, 'products');
    }
    if (homepageNeedsMigration) {
      db.collection('site_meta').doc('homepage').update({ data: {
        banners: homepage.banners, featuredCategories: homepage.featuredCategories,
      }}).catch(e => console.error('[migrate] homepage failed', e));
      console.log('[migrate] migrated homepage images');
    }

    // 将 cloud:// fileID 转换为临时 HTTPS URL，供管理后台（浏览器）展示
    const cloudUrls = new Set();
    // 产品图片
    allProducts.forEach(p => {
      if (typeof p.image === 'string' && p.image.startsWith('cloud://')) cloudUrls.add(p.image);
      if (Array.isArray(p.images)) p.images.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
      if (Array.isArray(p.sizeChartImages)) p.sizeChartImages.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
      if (Array.isArray(p.testReportImages)) p.testReportImages.forEach(u => typeof u === 'string' && u.startsWith('cloud://') && cloudUrls.add(u));
    });
    // banner / 分类入口图片
    const homepageBanners = (homepage && homepage.banners) || [];
    const homepageCategories = (homepage && homepage.featuredCategories) || [];
    homepageBanners.forEach(b => { if (typeof b.image === 'string' && b.image.startsWith('cloud://')) cloudUrls.add(b.image); });
    homepageCategories.forEach(c => { if (typeof c.image === 'string' && c.image.startsWith('cloud://')) cloudUrls.add(c.image); });

    let tempMap = {};
    if (cloudUrls.size > 0) {
      try {
        const tempRes = await cloud.getTempFileURL({ fileList: Array.from(cloudUrls) });
        (tempRes.fileList || []).forEach(f => { if (f.tempFileURL) tempMap[f.fileID] = f.tempFileURL; });
      } catch (_) {}
    }
    const resolveUrl = url => (typeof url === 'string' && url.startsWith('cloud://')) ? (tempMap[url] || url) : url;
    const resolvedProducts = allProducts.map(p => ({
      ...p,
      image: resolveUrl(p.image),
      images: Array.isArray(p.images) ? p.images.map(resolveUrl) : p.images,
      sizeChartImages: Array.isArray(p.sizeChartImages) ? p.sizeChartImages.map(resolveUrl) : [],
      testReportImages: Array.isArray(p.testReportImages) ? p.testReportImages.map(resolveUrl) : [],
    }));
    // 返回给管理端的 homepage 也替换为 tempURL，浏览器才能显示
    const resolvedHomepage = homepage ? {
      ...homepage,
      banners: homepageBanners.map(b => ({ ...b, image: resolveUrl(b.image) })),
      featuredCategories: homepageCategories.map(c => ({ ...c, image: resolveUrl(c.image) })),
    } : homepage;

    // 反向映射：tempURL → cloud:// fileID，供前端保存时还原
    const tempUrlMap = {};
    Object.entries(tempMap).forEach(([fileId, tempUrl]) => {
      if (tempUrl) tempUrlMap[tempUrl] = fileId;
    });

    return {
      homepage: resolvedHomepage || { banners: [], featuredCategories: [] },
      ranking: rankingDoc ? (rankingDoc.list || []) : [],
      about: about || { companyName: '', intro: '', values: [], contact: {} },
      products: resolvedProducts,
      _tempUrlMap: tempUrlMap
    };
  },

  async saveHomepage(params) {
    const payload = params.payload || {};
    await db.collection('site_meta').doc('homepage').set({
      data: { ...payload, updatedAt: Date.now() }
    });
    return { success: true };
  },

  async upsertProduct(params) {
    const payload = params.product || {};
    const id = payload.id || payload._id || payload.code;
    if (!id) return { success: false, message: '缺少产品 id 或 code' };

    // 关键词自动推荐分类
    const suggested = new Set(['new-arrival']);
    (payload.keywords || []).forEach(kw => {
      (keywordCategoryMap[kw] || []).forEach(cid => suggested.add(cid));
    });
    const suggestedCategoryIds = Array.from(suggested);
    const finalCategoryIds = payload.categoryIds && payload.categoryIds.length
      ? payload.categoryIds : suggestedCategoryIds;

    const isNew = !payload.id && !payload._id;
    // 去掉 _id，CloudBase 不允许通过 set() 覆盖 _id
    const { _id: _ignored, ...payloadWithoutId } = payload;
    const product = {
      ...payloadWithoutId,
      id,
      categoryIds: finalCategoryIds,
      suggestedCategoryIds,
      updatedAt: Date.now(),
      ...(isNew ? { createdAt: Date.now() } : {})
    };

    await db.collection('products').doc(id).set({ data: product });
    return { id, suggestedCategoryIds, finalCategoryIds };
  },

  async saveRanking(params) {
    const list = Array.isArray(params.list) ? params.list : [];
    await db.collection('site_meta').doc('ranking').set({
      data: { list, updatedAt: Date.now() }
    });
    return { success: true };
  },

  async saveCards(params) {
    const list = Array.isArray(params.list) ? params.list : [];
    const old = await db.collection('color_cards').get().catch(() => ({ data: [] }));
    for (const item of old.data || []) {
      await db.collection('color_cards').doc(item._id).remove();
    }
    for (const item of list) {
      const id = item.id || item.code;
      await db.collection('color_cards').doc(id).set({ data: { ...item, id } });
    }
    return { success: true, count: list.length };
  },

  async saveAbout(params) {
    const payload = params.payload || {};
    await db.collection('site_meta').doc('about').set({
      data: { ...payload, updatedAt: Date.now() }
    });
    return { success: true };
  },

  async getTempUrl(params) {
    const fileID = params.fileID || '';
    if (!fileID) return { success: false, message: 'Missing fileID' };
    const tempRes = await cloud.getTempFileURL({ fileList: [fileID] });
    const file = (tempRes.fileList || [])[0] || {};
    return { success: true, fileID, tempFileURL: file.tempFileURL || '' };
  },

  async uploadAsset(params) {
    const ALLOWED = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf']);
    const folder = params.folder || 'uploads';
    const filename = params.filename || `asset-${Date.now()}.jpg`;
    const base64 = params.base64 || '';
    if (!base64) return { success: false, message: 'Missing base64' };

    const ext = filename.split('.').pop().toLowerCase();
    if (!ALLOWED.has(ext)) return { success: false, message: '不支持的文件类型' };

    const pureBase64 = base64.replace(/^data:[^;]+;base64,/, '');
    const cloudPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const uploadRes = await cloud.uploadFile({ cloudPath, fileContent: Buffer.from(pureBase64, 'base64') });
    const tempRes = await cloud.getTempFileURL({ fileList: [uploadRes.fileID] });
    const file = tempRes.fileList[0] || {};
    return { success: true, fileID: uploadRes.fileID, tempFileURL: file.tempFileURL || '' };
  },

  // 生成云存储预签名直传地址（浏览器直传 COS，绕开云函数 payload 限制）
  async getUploadMetadata(params) {
    const ALLOWED = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf']);
    const folder = params.folder || 'uploads';
    const filename = params.filename || `asset-${Date.now()}.jpg`;
    const ext = filename.split('.').pop().toLowerCase();
    if (!ALLOWED.has(ext)) return { success: false, message: '不支持的文件类型' };

    const cloudPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    try {
      const res = await tcbApp.getUploadMetadata({ cloudPath });
      // @cloudbase/node-sdk 返回结构：{ requestId, data: { url, token, authorization, fileId, cosFileId } }
      const meta = (res && res.data) || res || {};
      return {
        success: true,
        cloudPath,
        url: meta.url,
        token: meta.token,
        authorization: meta.authorization,
        fileID: meta.fileId,
        cosFileId: meta.cosFileId
      };
    } catch (e) {
      console.error('[admin] getUploadMetadata error:', e);
      return { success: false, message: 'getUploadMetadata 调用失败: ' + (e.message || e) };
    }
  },

  // 直传完成后，根据 fileID 换取临时访问 URL（用于前端回显）
  async resolveFileUrl(params) {
    const fileID = params.fileID || '';
    if (!fileID) return { success: false, message: 'Missing fileID' };
    const tempRes = await cloud.getTempFileURL({ fileList: [fileID] });
    const file = (tempRes.fileList || [])[0] || {};
    return { success: true, fileID, tempFileURL: file.tempFileURL || '' };
  }

};

// ─── 入口 ─────────────────────────────────────────────────────

exports.main = async (event) => {
  const isHttp = event && event.httpMethod;

  // CORS 预检
  if (isHttp && event.httpMethod === 'OPTIONS') {
    return reply(null);
  }

  // Token 验证
  if (isHttp && !checkToken(event)) {
    return reply('Unauthorized', 401);
  }

  const body = isHttp ? parseBody(event) : event;
  const action = body.action;

  if (!action || !actions[action]) {
    const err = { success: false, message: 'unknown action: ' + action };
    return isHttp ? reply(err, 400) : err;
  }

  try {
    const result = await actions[action](body);
    return isHttp ? reply(result) : result;
  } catch (error) {
    console.error('[admin] action failed:', action, error);
    const err = { success: false, message: error.message || 'Internal error' };
    return isHttp ? reply(err, 500) : err;
  }
};
