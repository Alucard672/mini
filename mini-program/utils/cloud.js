const PUBLIC_ACTIONS = new Set([
  'getHomepageData',
  'getCategoryData',
  'getRankingData',
  'getColorCards',
  'getAboutData',
  'searchProducts',
  'getProductDetail',
  'getSearchMeta',
  'whoami',
  'listVisitors',
  'setVisitorStatus',
  'updateMyProfile',
  'adminListProducts',
  'adminToggleProduct',
  'adminUpsertProduct',
  'adminGetCategories',
  'adminSaveCategories',
  'adminGetBanners',
  'adminSaveBanners',
  'adminGetAbout',
  'adminSaveAbout',
  'adminListQuotes',
  'adminGetQuote',
  'adminSaveQuote',
  'adminDeleteQuote',
]);

const CACHE_TTL = 5 * 60 * 1000; // 5 分钟缓存

function getCached(key) {
  try {
    const item = wx.getStorageSync(key);
    if (item && item.ts && Date.now() - item.ts < CACHE_TTL) {
      return item.data;
    }
  } catch (_) {}
  return null;
}

function setCache(key, data) {
  try {
    wx.setStorageSync(key, { ts: Date.now(), data });
  } catch (_) {}
}

function callOnce(functionName, callData, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    wx.cloud.callFunction({
      name: functionName,
      data: callData,
      timeout: timeoutMs,
      success: ({ result }) => resolve({ result }),
      fail: (error) => {
        const msg = (error && error.errMsg) || '';
        const action = (callData && callData.action) || '(no action)';
        console.error(`[cloud] ${functionName}/${action} failed after ${Date.now() - t0}ms:`, msg);
        reject(error);
      }
    });
  });
}

function call(name, data = {}) {
  if (!wx.cloud) {
    return Promise.reject(new Error('当前基础库不支持云开发'));
  }

  const functionName = PUBLIC_ACTIONS.has(name) ? 'api' : name;
  const callData = PUBLIC_ACTIONS.has(name) ? { action: name, ...data } : data;

  // 身份/审批相关以及搜索不做缓存
  const NO_CACHE = new Set(['searchProducts', 'whoami', 'listVisitors', 'setVisitorStatus', 'updateMyProfile', 'adminListProducts', 'adminToggleProduct', 'adminUpsertProduct', 'adminGetCategories', 'adminSaveCategories', 'adminGetBanners', 'adminSaveBanners', 'adminGetAbout', 'adminSaveAbout', 'adminListQuotes', 'adminGetQuote', 'adminSaveQuote', 'adminDeleteQuote']);
  const cacheKey = NO_CACHE.has(name) ? null
    : `cc_${name}_${JSON.stringify(data)}`;

  const doCall = () =>
    callOnce(functionName, callData).catch((err) => {
      const msg = (err && err.errMsg) || '';
      // 冷启动超时：等 800ms 后自动重试一次（重试时也用 20s）
      if (msg.includes('timeout') || msg.includes('network')) {
        console.warn(`[cloud] retrying ${functionName}/${callData.action || ''} after timeout`);
        return new Promise((res, rej) =>
          setTimeout(() =>
            callOnce(functionName, callData).then(res).catch(rej), 800)
        );
      }
      return Promise.reject(err);
    });

  if (!cacheKey) return doCall();

  const cached = getCached(cacheKey);
  if (cached) {
    // 有缓存：立即返回，后台静默刷新
    doCall().then(({ result }) => setCache(cacheKey, result)).catch(() => {});
    return Promise.resolve({ result: cached });
  }

  // 无缓存：正常请求并缓存结果
  return doCall().then(({ result }) => {
    setCache(cacheKey, result);
    return { result };
  });
}

module.exports = { call };
