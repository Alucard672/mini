module.exports = {
  homepage: {
    banners: [
      {
        id: 'banner-1',
        title: '早秋柔感新纱',
        subtitle: '轻暖亲肤，适合针织上新',
        image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=80'
      },
      {
        id: 'banner-2',
        title: '秋冬加厚系列',
        subtitle: '毛纱纹理丰富，适合大货开发',
        image: 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=1200&q=80'
      },
      {
        id: 'banner-3',
        title: '韩系主题纱线',
        subtitle: '柔软蓬松，适合上衣与开衫',
        image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=80'
      }
    ],
    featuredCategories: [
      { id: 'new-arrival', name: '新品上市', icon: 'NEW' },
      { id: 'theme-series', name: '主题系列', icon: 'THEME' },
      { id: 'base-layer', name: '打底衫', icon: 'BASE' },
      { id: 'cardigan', name: '开衫', icon: 'CARDI' },
      { id: 'early-autumn', name: '早秋', icon: 'AUTUMN' },
      { id: 'autumn-winter', name: '秋冬', icon: 'WINTER' },
      { id: 'thickened', name: '加厚', icon: 'THICK' },
      { id: 'outerwear', name: '外套', icon: 'COAT' }
    ],
    newProducts: [
      {
        id: 'P24001',
        code: 'P24001',
        title: '韩系绒感拉毛纱',
        categoryIds: ['new-arrival', 'theme-series', 'base-layer'],
        keywords: ['韩系', '上衣', '打底'],
        image: 'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=900&q=80',
        colors: ['奶白', '燕麦', '雾灰'],
        specs: '32支 / 柔感拉毛 / 适合早秋'
      },
      {
        id: 'P24008',
        code: 'P24008',
        title: '蓬松圈圈花式纱',
        categoryIds: ['new-arrival', 'cardigan', 'early-autumn'],
        keywords: ['开衫', '早秋', '圈圈'],
        image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=900&q=80',
        colors: ['米杏', '豆沙', '焦糖'],
        specs: '花式圈圈 / 适合小香风开衫'
      },
      {
        id: 'P24015',
        code: 'P24015',
        title: '秋冬加厚羊绒感混纺',
        categoryIds: ['new-arrival', 'autumn-winter', 'thickened', 'outerwear'],
        keywords: ['秋冬', '加厚', '外套'],
        image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=80',
        colors: ['岩灰', '烟粉', '墨黑'],
        specs: '加厚混纺 / 外套与下装都适配'
      }
    ]
  },
  categories: [
    { id: 'new-arrival', name: '新品上市' },
    { id: 'theme-series', name: '主题系列' },
    { id: 'base-layer', name: '打底衫' },
    { id: 'cardigan', name: '开衫' },
    { id: 'early-autumn', name: '早秋' },
    { id: 'autumn-winter', name: '秋冬' },
    { id: 'thickened', name: '加厚' },
    { id: 'bottoms', name: '下装' },
    { id: 'outerwear', name: '外套' }
  ],
  ranking: [
    {
      id: 'top-1',
      rank: 1,
      title: '柔感热卖榜',
      subtitle: '高频询单款',
      products: ['P24001', 'P24008']
    },
    {
      id: 'top-2',
      rank: 2,
      title: '秋冬主推榜',
      subtitle: '成衣开发热度高',
      products: ['P24015', 'P24008']
    },
    {
      id: 'top-3',
      rank: 3,
      title: '设计师精选榜',
      subtitle: '适合主题系列企划',
      products: ['P24001', 'P24015']
    }
  ],
  colorCards: [
    {
      id: 'card-001',
      code: 'P24001',
      name: '韩系绒感拉毛纱',
      shades: ['奶白', '燕麦', '雾灰', '浅驼', '豆绿']
    },
    {
      id: 'card-002',
      code: 'P24008',
      name: '蓬松圈圈花式纱',
      shades: ['米杏', '豆沙', '焦糖', '海盐蓝']
    },
    {
      id: 'card-003',
      code: 'P24015',
      name: '秋冬加厚羊绒感混纺',
      shades: ['岩灰', '烟粉', '墨黑', '深棕']
    }
  ],
  about: {
    companyName: '柏艺纺织',
    intro: '柏艺纺织专注于毛纱研发、现货展示与客户选样服务，面向针织品牌与成衣工厂提供从新品企划到色卡报单的一体化支持。',
    values: [
      '持续更新应季新品，方便客户快速选样',
      '支持按款号查色卡，提升报单效率',
      '通过主题系列梳理热门风格方向'
    ],
    contact: {
      phone: '400-000-0000',
      email: 'service@baiyi-textile.com',
      address: '浙江省嘉兴市濮院针织产业园'
    }
  }
};
