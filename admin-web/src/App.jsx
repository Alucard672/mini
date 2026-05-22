import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  App as AntdApp,
  AutoComplete,
  Button,
  Card,
  Carousel,
  Empty,
  Form,
  Image,
  Input,
  Layout,
  List,
  Menu,
  Modal,
  Row,
  Select,
  Col,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Typography,
  Upload,
} from 'antd'

const RichTextEditor = lazy(() => import('./RichTextEditor'))

import {
  AppstoreOutlined,
  BarsOutlined,
  DeleteOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  PictureOutlined,
  ShopOutlined,
  UploadOutlined,
} from '@ant-design/icons'

const { Header, Sider, Content } = Layout
const { Title, Paragraph, Text } = Typography

const MENU_ITEMS = [
  { key: 'banners', icon: <PictureOutlined />, label: '首页轮播图' },
  { key: 'featured', icon: <HomeOutlined />, label: '首页分类入口' },
  { key: 'products', icon: <ShopOutlined />, label: '产品管理' },
  { key: 'ranking', icon: <BarsOutlined />, label: '主推榜单' },
  { key: 'about', icon: <InfoCircleOutlined />, label: '公司介绍' },
]

function csvToArray(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function linesToArray(value) {
  return String(value || '')
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string') return csvToArray(value)
  return []
}

function isValidImageUrl(value) {
  if (typeof value !== 'string') return false
  const url = value.trim()
  if (!url) return false
  return /^(https?:\/\/|data:image\/|blob:|cloud:\/\/|\/)/i.test(url)
}

// 生成缩略图 URL（腾讯云 COS 图片处理实时缩放，只影响 admin 显示，不影响 DB 原图）
// size 是最长边像素；webp + 质量 75 足够清晰且体积小很多
function toThumbUrl(url, size = 240) {
  if (typeof url !== 'string' || !url.startsWith('http')) return url
  // 只对腾讯云的域名做处理，其他域名原样返回
  if (!/\.(tcb\.qcloud\.la|myqcloud\.com)/.test(url)) return url
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}imageMogr2/thumbnail/${size}x${size}/format/webp/quality/75`
}

function normalizeImageList(value, fallbackImage = '') {
  const list = normalizeArray(value)
    .map((item) => String(item || '').trim())
    .filter((item) => isValidImageUrl(item))

  if (isValidImageUrl(fallbackImage)) {
    list.unshift(String(fallbackImage).trim())
  }

  return Array.from(new Set(list))
}

function normalizeRankingItem(item = {}) {
  return {
    ...item,
    products: normalizeArray(item.products),
  }
}

function normalizeProduct(item = {}) {
  const images = normalizeImageList(item.images, item.image)
  const image = images[0] || ''

  return {
    ...item,
    id: item.id || item._id || item.code || '',  // 确保 id 始终有值
    image,
    images: images.length ? images : image ? [image] : [],
    keywords: normalizeArray(item.keywords),
    colors: normalizeArray(item.colors),
    categoryIds: normalizeArray(item.categoryIds),
    sizeChartImages: normalizeArray(item.sizeChartImages),
    testReportImages: normalizeArray(item.testReportImages),
    sizeChartTable: normalizeSizeChartTable(item.sizeChartTable),
    // 未显式标记时默认公开（兼容旧数据）
    isPublic: item.isPublic !== false,
  }
}

function createSizeChartRow(sizes = []) {
  return {
    key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    part: '',
    method: '',
    values: sizes.reduce((acc, size) => {
      acc[size] = ''
      return acc
    }, {}),
  }
}

function normalizeSizeChartTable(value = {}) {
  const sizes = Array.from(new Set(normalizeArray(value.sizes).map((item) => String(item || '').trim()).filter(Boolean)))
  const rows = Array.isArray(value.rows) ? value.rows : []

  return {
    sizes,
    rows: rows.map((row, index) => {
      const sourceValues = row && typeof row.values === 'object' ? row.values : {}
      const normalizedValues = sizes.reduce((acc, size) => {
        acc[size] = sourceValues[size] == null ? '' : String(sourceValues[size])
        return acc
      }, {})

      return {
        key: row?.key || `row-${index}-${Math.random().toString(36).slice(2, 8)}`,
        part: String(row?.part || ''),
        method: String(row?.method || ''),
        values: normalizedValues,
      }
    }),
  }
}

function sanitizeSizeChartTable(value = {}) {
  const normalized = normalizeSizeChartTable(value)
  const sizes = normalized.sizes
  const rows = normalized.rows
    .map((row) => {
      const values = sizes.reduce((acc, size) => {
        const current = String(row.values?.[size] || '').trim()
        if (current) acc[size] = current
        return acc
      }, {})

      return {
        part: String(row.part || '').trim(),
        method: String(row.method || '').trim(),
        values,
      }
    })
    .filter((row) => row.part || row.method || Object.keys(row.values).length)

  return { sizes, rows }
}

// ─── 规格字典（持久化到 localStorage）───────────────────────────────────────
const SPECS_DICT_KEY = 'admin_specs_dict'
const SIZE_GROUPS_DICT_KEY = 'admin_size_groups_dict'
const SIZE_PARTS_DICT_KEY = 'admin_size_parts_dict'

function loadSpecsDict() {
  try {
    return JSON.parse(localStorage.getItem(SPECS_DICT_KEY) || '[]')
  } catch {
    return []
  }
}

function appendToSpecsDict(spec) {
  const trimmed = (spec || '').trim()
  if (!trimmed) return
  const dict = loadSpecsDict()
  const next = [trimmed, ...dict.filter((s) => s !== trimmed)].slice(0, 80)
  localStorage.setItem(SPECS_DICT_KEY, JSON.stringify(next))
}

function removeFromSpecsDict(spec) {
  const dict = loadSpecsDict().filter((s) => s !== spec)
  localStorage.setItem(SPECS_DICT_KEY, JSON.stringify(dict))
  return dict
}

function loadLocalDict(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}

function appendToLocalDict(key, values, limit = 80) {
  const list = Array.isArray(values) ? values : [values]
  const normalized = list.map((item) => String(item || '').trim()).filter(Boolean)
  if (!normalized.length) return loadLocalDict(key)
  const current = loadLocalDict(key)
  const merged = [...normalized, ...current.filter((item) => !normalized.includes(item))]
  const next = merged.slice(0, limit)
  localStorage.setItem(key, JSON.stringify(next))
  return next
}

// ─── 富文本编辑器（WangEditor）──────────────────────────────────────────────
function SizeChartEditorModal({ open, value, recentSizeGroups, recentParts, onCancel, onConfirm }) {
  const [draft, setDraft] = useState(() => normalizeSizeChartTable(value))
  const [sizeInput, setSizeInput] = useState('')

  useEffect(() => {
    if (open) {
      const normalized = normalizeSizeChartTable(value)
      const fallbackSizeInput = !normalized.sizes.length && recentSizeGroups?.[0]
        ? recentSizeGroups[0]
        : normalized.sizes.join(',')
      const fallbackSizes = fallbackSizeInput
        ? Array.from(new Set(fallbackSizeInput.split(',').map((item) => item.trim()).filter(Boolean)))
        : normalized.sizes
      setDraft({ sizes: fallbackSizes, rows: normalized.rows.map((row) => ({
        ...row,
        values: fallbackSizes.reduce((acc, size) => {
          acc[size] = row.values?.[size] || ''
          return acc
        }, {}),
      })) })
      setSizeInput(fallbackSizeInput)
    }
  }, [open, value, recentSizeGroups])

  const table = normalizeSizeChartTable(draft)

  const updateTable = (updater) => {
    const next = typeof updater === 'function' ? updater(table) : updater
    setDraft(normalizeSizeChartTable(next))
  }

  const handleSizeListChange = (event) => {
    const raw = event.target.value || ''
    setSizeInput(raw)
    const nextSizes = Array.from(new Set(
      raw.split(',').map((item) => item.trim()).filter(Boolean)
    ))

    updateTable((current) => ({
      sizes: nextSizes,
      rows: current.rows.map((row) => ({
        ...row,
        values: nextSizes.reduce((acc, size) => {
          acc[size] = row.values?.[size] || ''
          return acc
        }, {}),
      })),
    }))
  }

  const addRow = () => {
    updateTable((current) => ({
      ...current,
      rows: [...current.rows, createSizeChartRow(current.sizes)],
    }))
  }

  const updateRow = (rowKey, patch) => {
    updateTable((current) => ({
      ...current,
      rows: current.rows.map((row) => (row.key === rowKey ? { ...row, ...patch } : row)),
    }))
  }

  const updateCell = (rowKey, size, cellValue) => {
    updateTable((current) => ({
      ...current,
      rows: current.rows.map((row) => (
        row.key === rowKey
          ? { ...row, values: { ...row.values, [size]: cellValue } }
          : row
      )),
    }))
  }

  const removeRow = (rowKey) => {
    updateTable((current) => ({
      ...current,
      rows: current.rows.filter((row) => row.key !== rowKey),
    }))
  }

  return (
    <Modal
      title="维护尺寸表"
      open={open}
      onCancel={onCancel}
      onOk={() => onConfirm(sanitizeSizeChartTable(table))}
      width={960}
      zIndex={1400}
      destroyOnHidden
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <div>
          <Text strong>尺码</Text>
          <AutoComplete
            style={{ width: '100%', marginTop: 8 }}
            options={(recentSizeGroups || []).map((item) => ({ value: item }))}
            placeholder="例如：S,M,L,XL"
            value={sizeInput}
            onChange={(nextValue) => {
              handleSizeListChange({ target: { value: nextValue } })
            }}
            filterOption={(input, option) =>
              option.value.toLowerCase().includes(input.toLowerCase())
            }
            allowClear
          />
          <div style={{ marginTop: 6 }}>
            <Text type="secondary">使用逗号分隔，保存后按尺码生成填写列。</Text>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text strong>测量明细</Text>
          <Button onClick={addRow}>新增部位</Button>
        </div>

        {!table.rows.length ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={table.sizes.length ? '还没有填写部位，先新增一行' : '请先填写尺码'}
          />
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid #f0f0f0', borderRadius: 8 }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 140, padding: 12, textAlign: 'left', background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>部位</th>
                  <th style={{ minWidth: 180, padding: 12, textAlign: 'left', background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>测量方式</th>
                  {table.sizes.map((size) => (
                    <th key={size} style={{ minWidth: 110, padding: 12, textAlign: 'left', background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
                      {size}
                    </th>
                  ))}
                  <th style={{ width: 80, padding: 12, textAlign: 'center', background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.key}>
                    <td style={{ padding: 12, borderBottom: '1px solid #f5f5f5' }}>
                      <AutoComplete
                        style={{ width: '100%' }}
                        options={(recentParts || []).map((item) => ({ value: item }))}
                        placeholder="例如：胸围"
                        value={row.part}
                        onChange={(nextValue) => updateRow(row.key, { part: nextValue })}
                        filterOption={(input, option) =>
                          option.value.toLowerCase().includes(input.toLowerCase())
                        }
                        allowClear
                      />
                    </td>
                    <td style={{ padding: 12, borderBottom: '1px solid #f5f5f5' }}>
                      <Input
                        placeholder="例如：平铺"
                        value={row.method}
                        onChange={(event) => updateRow(row.key, { method: event.target.value })}
                      />
                    </td>
                    {table.sizes.map((size) => (
                      <td key={`${row.key}-${size}`} style={{ padding: 12, borderBottom: '1px solid #f5f5f5' }}>
                        <Input
                          placeholder="数值"
                          value={row.values?.[size] || ''}
                          onChange={(event) => updateCell(row.key, size, event.target.value)}
                        />
                      </td>
                    ))}
                    <td style={{ padding: 12, borderBottom: '1px solid #f5f5f5', textAlign: 'center' }}>
                      <Button danger type="text" onClick={() => removeRow(row.key)}>删除</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Space>
    </Modal>
  )
}

function normalizeHomepageData(homepage = {}) {
  return {
    banners: Array.isArray(homepage.banners) ? homepage.banners : [],
    featuredCategories: Array.isArray(homepage.featuredCategories) ? homepage.featuredCategories : [],
    newProducts: Array.isArray(homepage.newProducts) ? homepage.newProducts.map(normalizeProduct) : [],
  }
}

function normalizeAboutData(about = {}) {
  return {
    ...about,
    values: normalizeArray(about.values),
  }
}

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function compressImageToDataUrl(file) {
  if (!file?.type?.startsWith('image/')) {
    return fileToDataUrl(file)
  }

  const source = await fileToDataUrl(file)
  const image = await new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = source
  })

  let width = image.width
  let height = image.height
  // 最大边 2048px，兼顾清晰度和体积（2K 分辨率，视网膜屏显示已足够）
  const maxSide = 2048
  if (width > maxSide || height > maxSide) {
    const ratio = Math.min(maxSide / width, maxSide / height)
    width = Math.round(width * ratio)
    height = Math.round(height * ratio)
  }

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  // CloudBase HTTP 访问 payload 限制较严，base64 字符串控制在 350KB 内
  const maxBase64Length = 350 * 1024
  // 高初始质量，优先降质量再降尺寸
  let quality = 0.92
  let result = source

  while (quality >= 0.5) {
    canvas.width = width
    canvas.height = height
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    result = canvas.toDataURL('image/jpeg', quality)

    if (result.length <= maxBase64Length) {
      return result
    }

    quality -= 0.06
  }

  // 质量降到 0.5 还不行，才开始缩尺寸
  while (width > 640) {
    width = Math.round(width * 0.85)
    height = Math.round(height * 0.85)
    canvas.width = width
    canvas.height = height
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    result = canvas.toDataURL('image/jpeg', 0.82)
    if (result.length <= maxBase64Length) {
      return result
    }
  }

  if (result.length > 1200 * 1024) {
    throw new Error('IMAGE_TOO_LARGE_AFTER_COMPRESSION')
  }

  return result
}

function BannerModule({ value, onChange, onSave, onUpload, saving }) {
  const banners = Array.isArray(value) ? value : []
  const [dragSrc, setDragSrc] = useState(null)
  const [dragOver, setDragOver] = useState(null)

  const updateBanner = (index, patch) => {
    const next = banners.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    onChange(next)
  }

  const addBanner = () => onChange([...(banners || []), { title: '', subtitle: '', image: '' }])
  const removeBanner = (index) => onChange(banners.filter((_, idx) => idx !== index))

  const handleDragStart = (e, index) => {
    setDragSrc(index)
    e.dataTransfer.effectAllowed = 'move'
  }
  const handleDragOver = (e, index) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOver(index)
  }
  const handleDrop = (e, index) => {
    e.preventDefault()
    if (dragSrc === null || dragSrc === index) { setDragOver(null); return }
    const next = [...banners]
    const [removed] = next.splice(dragSrc, 1)
    next.splice(index, 0, removed)
    onChange(next)
    setDragSrc(null)
    setDragOver(null)
  }

  return (
    <Card
      title="首页轮播图"
      extra={
        <Button type="primary" onClick={onSave} loading={saving}>保存</Button>
      }
    >
      <Row gutter={[16, 16]}>
        {banners.map((item, index) => (
          <Col key={index} xs={24} sm={12} md={8} xl={6}>
            <div
              draggable
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={() => { setDragSrc(null); setDragOver(null) }}
              style={{
                border: dragOver === index ? '2px dashed #1677ff' : '1px solid #f0f0f0',
                borderRadius: 10,
                overflow: 'hidden',
                background: '#fff',
                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                opacity: dragSrc === index ? 0.5 : 1,
                transition: 'border-color 0.15s, opacity 0.15s',
              }}
            >
              {/* 图片区 + 悬停覆盖按钮 */}
              <div className="banner-card-img" style={{ position: 'relative', width: '100%', aspectRatio: '2 / 1', background: '#f5f5f5' }}>
                {item.image ? (
                  <img src={toThumbUrl(item.image, 480)} loading="lazy" alt={`banner-${index}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#bbb', fontSize: 13 }}>
                    <PictureOutlined style={{ fontSize: 32, marginRight: 8 }} />
                    暂无图片
                  </div>
                )}

                {/* 左上角序号 */}
                <div style={{
                  position: 'absolute', top: 8, left: 8,
                  background: 'rgba(0,0,0,0.55)', color: '#fff',
                  padding: '2px 8px', borderRadius: 4, fontSize: 12,
                }}>
                  {index + 1}
                </div>

                {/* 右上角删除 */}
                <div
                  className="banner-del"
                  onClick={() => removeBanner(index)}
                  style={{
                    position: 'absolute', top: 8, right: 8,
                    width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'rgba(0,0,0,0.55)', color: '#fff',
                    borderRadius: '50%', cursor: 'pointer', fontSize: 14,
                  }}
                >
                  <DeleteOutlined />
                </div>

                {/* 底部上传条（悬停显示） */}
                <div className="banner-upload" style={{
                  position: 'absolute', left: 0, right: 0, bottom: 0,
                  padding: 8, background: 'linear-gradient(transparent, rgba(0,0,0,0.6))',
                  display: 'flex', justifyContent: 'center',
                }}>
                  <Upload
                    showUploadList={false}
                    beforeUpload={async (file) => {
                      const url = await onUpload(file, 'banners')
                      updateBanner(index, { image: url })
                      return false
                    }}
                  >
                    <Button size="small" icon={<UploadOutlined />}>{item.image ? '换图' : '上传图片'}</Button>
                  </Upload>
                </div>
              </div>

              {/* 文本输入 */}
              <div style={{ padding: 12 }}>
                <Input
                  placeholder="标题（可留空）"
                  value={item.title}
                  onChange={(event) => updateBanner(index, { title: event.target.value })}
                  style={{ marginBottom: 8 }}
                />
                <Input
                  placeholder="副标题（可留空）"
                  value={item.subtitle}
                  onChange={(event) => updateBanner(index, { subtitle: event.target.value })}
                />
              </div>
            </div>
          </Col>
        ))}

        {/* 新增卡片 */}
        <Col xs={24} sm={12} md={8} xl={6}>
          <div
            onClick={addBanner}
            style={{
              border: '1.5px dashed #d9d9d9',
              borderRadius: 10,
              height: '100%',
              minHeight: 200,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'column',
              color: '#999',
              cursor: 'pointer',
              transition: 'all 0.15s',
              background: '#fafafa',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#1677ff'; e.currentTarget.style.color = '#1677ff' }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#d9d9d9'; e.currentTarget.style.color = '#999' }}
          >
            <div style={{ fontSize: 28, lineHeight: 1 }}>+</div>
            <div style={{ marginTop: 8, fontSize: 13 }}>新增轮播图</div>
          </div>
        </Col>
      </Row>

      {banners.length > 0 && (
        <div style={{ marginTop: 16, color: '#999', fontSize: 12 }}>
          提示：拖拽卡片可调整顺序
        </div>
      )}
    </Card>
  )
}

function FeaturedModule({ value, onChange, onSave, saving }) {
  const items = Array.isArray(value) ? value : []
  const [dragSrc, setDragSrc] = useState(null)
  const [dragOver, setDragOver] = useState(null)

  const updateItem = (index, patch) => {
    const next = items.map((item, idx) => {
      if (idx !== index) return item
      const merged = { ...item, ...patch }
      // id 变化时自动根据 id 重新生成英文角标（取首段字母，最多 7 位）
      if ('id' in patch) {
        const seg = String(merged.id || '').split(/[-_\s]/).filter(Boolean)[0] || ''
        merged.icon = seg.replace(/[^a-zA-Z0-9]/g, '').slice(0, 7).toUpperCase()
      }
      // id 为空时回退用 name 的前 4 位
      if (!merged.icon && merged.name) merged.icon = merged.name.slice(0, 4).toUpperCase()
      return merged
    })
    onChange(next)
  }

  const handleDragStart = (e, index) => {
    setDragSrc(index)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e, index) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOver(index)
  }

  const handleDrop = (e, index) => {
    e.preventDefault()
    if (dragSrc === null || dragSrc === index) { setDragOver(null); return }
    const next = [...items]
    const [removed] = next.splice(dragSrc, 1)
    next.splice(index, 0, removed)
    onChange(next)
    setDragSrc(null)
    setDragOver(null)
  }

  const handleDragEnd = () => {
    setDragSrc(null)
    setDragOver(null)
  }

  return (
    <Card
      title="首页分类入口"
      extra={
        <Space>
          <Button onClick={() => onChange([...(items || []), { id: '', name: '', icon: '' }])}>新增分类入口</Button>
          <Button type="primary" onClick={() => {
            // 保存前根据最新的 id 重新生成英文角标，确保和 id 一致
            const normalized = items.map((it) => {
              const seg = String(it.id || '').split(/[-_\s]/).filter(Boolean)[0] || ''
              const iconFromId = seg.replace(/[^a-zA-Z0-9]/g, '').slice(0, 7).toUpperCase()
              return { ...it, icon: iconFromId || (it.name || '').slice(0, 4).toUpperCase() }
            })
            onSave(normalized)
          }} loading={saving}>保存</Button>
        </Space>
      }
    >
      {!items.length ? (
        <Empty description="暂无分类入口" />
      ) : (
        <div>
          {items.map((item, index) => (
            <div
              key={index}
              draggable
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={handleDragEnd}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '10px 0',
                borderBottom: '1px solid #f0f0f0',
                background: dragOver === index && dragSrc !== index ? '#e6f4ff' : 'transparent',
                opacity: dragSrc === index ? 0.45 : 1,
                transition: 'background 0.12s, opacity 0.12s',
              }}
            >
              <span
                style={{ fontSize: 18, color: '#ccc', marginRight: 12, cursor: 'grab', userSelect: 'none', lineHeight: 1 }}
                title="拖拽排序"
              >
                ⠿
              </span>
              <Input
                style={{ flex: 1, marginRight: 8 }}
                placeholder="分类 ID（如 new-arrival，英文/数字，用于关联产品）"
                value={item.id}
                onChange={(event) => updateItem(index, { id: event.target.value })}
              />
              <Input
                style={{ flex: 1 }}
                placeholder="分类名称（中文显示）"
                value={item.name}
                onChange={(event) => updateItem(index, { name: event.target.value })}
              />
              <Button
                danger
                type="text"
                style={{ marginLeft: 8 }}
                onClick={() => onChange(items.filter((_, idx) => idx !== index))}
              >
                删除
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// 产品图片缩略图（memo 化 + 用原生 img 替换 antd Image + 用 DOM attribute 做拖拽高亮，不走 React 状态）
const ProductImageTile = memo(function ProductImageTile({
  url, index, onRemove, onReorderDrop, onPreview,
}) {
  return (
    <div
      className="img-thumb"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('image-url', url)
        e.dataTransfer.setData('reorder-index', String(index))
        e.dataTransfer.effectAllowed = 'copyMove'
        e.currentTarget.style.opacity = '0.4'
      }}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('reorder-index')) {
          e.currentTarget.setAttribute('data-dragover', 'true')
        }
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('reorder-index')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
      }}
      onDragLeave={(e) => {
        e.currentTarget.removeAttribute('data-dragover')
      }}
      onDrop={(e) => {
        e.currentTarget.removeAttribute('data-dragover')
        const from = parseInt(e.dataTransfer.getData('reorder-index'), 10)
        if (!Number.isNaN(from) && from !== index) {
          e.preventDefault()
          onReorderDrop(from, index)
        }
      }}
      onDragEnd={(e) => {
        e.currentTarget.style.opacity = ''
        // 清掉可能残留的高亮
        document.querySelectorAll('.img-thumb[data-dragover]').forEach((el) => el.removeAttribute('data-dragover'))
      }}
    >
      <img
        src={toThumbUrl(url, 240)}
        alt={`detail-${index}`}
        loading="lazy"
        onClick={() => onPreview(url)}
        style={{ width: 120, height: 120, objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
      />
      <div style={{
        position: 'absolute', top: 6, left: 6, zIndex: 2,
        background: 'rgba(0,0,0,0.55)', color: '#fff',
        padding: '0 6px', borderRadius: 3, fontSize: 11,
        pointerEvents: 'none',
      }}>{index + 1}</div>
      <div className="img-thumb-del" onClick={(e) => { e.stopPropagation(); onRemove(index) }}>
        <DeleteOutlined />
      </div>
    </div>
  )
})

function ProductModule({ products, categories, onCreate, onUpdateStatus, onUpload, saving }) {
  const safeProducts = (products || []).map(normalizeProduct)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [detailRecord, setDetailRecord] = useState(null)
  const [sizeChartEditorOpen, setSizeChartEditorOpen] = useState(false)
  const [specsDict, setSpecsDict] = useState(loadSpecsDict)
  const [sizeGroupsDict, setSizeGroupsDict] = useState(() => loadLocalDict(SIZE_GROUPS_DICT_KEY))
  const [sizePartsDict, setSizePartsDict] = useState(() => loadLocalDict(SIZE_PARTS_DICT_KEY))
  const [sizeChartImages, setSizeChartImages] = useState([])
  const [testReportImages, setTestReportImages] = useState([])
  const [form] = Form.useForm()
  const { message } = AntdApp.useApp()
  // 产品图片上传中的进度 fileList
  const [uploadingList, setUploadingList] = useState([])
  // 产品图片用独立的 state 管理（避免 Form 内部状态被 Upload 并发更新冲掉）
  const [productImages, setProductImages] = useState([])
  // 图片预览（用自定义 state 取代 antd Image.PreviewGroup 的全局注册开销）
  const [previewImage, setPreviewImage] = useState('')

  // 稳定的回调（给 memo 化的 tile 用）
  const removeProductImage = useCallback((index) => {
    setProductImages((prev) => prev.filter((_, i) => i !== index))
  }, [])
  const reorderProductImages = useCallback((from, to) => {
    setProductImages((prev) => {
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }, [])
  const openPreview = useCallback((url) => setPreviewImage(url), [])

  // 找第一个有尺寸表的款作为全局模板
  const getTemplateTable = () => {
    const tpl = safeProducts.find((p) => p.sizeChartTable?.rows?.length > 0)
    return tpl ? tpl.sizeChartTable : { sizes: [], rows: [] }
  }

  // 规格下拉选项（含删除按钮），memo 掉避免每次重渲染都重建 JSX
  const specsOptions = useMemo(() => specsDict.map((s) => ({
    value: s,
    label: (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s}</span>
        <span
          style={{ color: '#999', padding: '0 6px', cursor: 'pointer' }}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation() }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setSpecsDict(removeFromSpecsDict(s))
          }}
        >×</span>
      </div>
    ),
  })), [specsDict])

  const openCreate = () => {
    setEditing(null)
    setSizeChartImages([])
    setTestReportImages([])
    setProductImages([])
    setUploadingList([])
    form.resetFields()
    form.setFieldValue('sizeChartTable', getTemplateTable())
    form.setFieldValue('isPublic', true) // 新增时默认公开
    setOpen(true)
  }

  const openEdit = (record) => {
    const safeRecord = normalizeProduct(record)
    setEditing(record)
    setSizeChartImages(safeRecord.sizeChartImages || [])
    setTestReportImages(safeRecord.testReportImages || [])
    setProductImages(normalizeImageList(safeRecord.images))
    setUploadingList([])
    // 没有尺寸表时自动套用模板
    const sizeChartTable = safeRecord.sizeChartTable?.rows?.length > 0
      ? safeRecord.sizeChartTable
      : getTemplateTable()
    form.setFieldsValue({
      code: safeRecord.code,
      title: safeRecord.title,
      keywords: safeRecord.keywords.join(','),
      specs: safeRecord.specs,
      colors: safeRecord.colors.join(','),
      description: safeRecord.description || '',
      categoryIds: safeRecord.categoryIds || [],
      isPublic: safeRecord.isPublic !== false,
      sizeChartTable,
    })
    setOpen(true)
  }

  const buildPayloadFromValues = (values, nextImages) => {
    const images = normalizeImageList(nextImages ?? productImages)
    return {
      ...(editing || {}),
      code: values.code,
      title: values.title,
      specs: values.specs,
      image: images[0] || '',
      images,
      keywords: csvToArray(values.keywords),
      colors: csvToArray(values.colors),
      description: values.description || '',
      categoryIds: values.categoryIds || [],
      isPublic: values.isPublic !== false,
      sizeChartImages: normalizeImageList(sizeChartImages),
      testReportImages: normalizeImageList(testReportImages),
      sizeChartTable: sanitizeSizeChartTable(values.sizeChartTable || form.getFieldValue('sizeChartTable')),
    }
  }

  const persistCurrentImages = async (nextImages) => {
    const values = form.getFieldsValue()
    if (!values.code || !values.title) return
    const payload = buildPayloadFromValues(values, nextImages)
    const savedProduct = await onCreate(payload)
    const nextRecord = normalizeProduct(savedProduct || payload)
    setEditing(nextRecord)
    form.setFieldValue('images', nextRecord.images)
  }

  const handleOk = async () => {
    const values = await form.validateFields()
    const payload = buildPayloadFromValues(values, productImages)
    await onCreate(payload)
    if (values.specs) {
      appendToSpecsDict(values.specs)
      setSpecsDict(loadSpecsDict())
    }
    setSizeChartImages([])
    setTestReportImages([])
    setProductImages([])
    setUploadingList([])
    form.resetFields()
    setOpen(false)
  }

  return (
    <>
      <Card
        title="产品管理"
        extra={<Button type="primary" icon={<AppstoreOutlined />} onClick={openCreate}>新增产品</Button>}
      >
        {!safeProducts.length ? (
          <Empty description="暂无产品，请先新增产品" />
        ) : (
          <Row gutter={[16, 16]}>
            {safeProducts.map((record) => (
              <Col xs={24} sm={12} lg={8} xl={6} key={record.id || record.code}>
                <Card
                  hoverable
                  cover={
                    record.image ? (
                      <img
                        src={toThumbUrl((record.images && record.images[0]) || record.image, 480)}
                        alt={record.title}
                        loading="lazy"
                        style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }}
                      />
                    ) : (
                      <div
                        style={{
                          height: 220,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: '#f5f5f5',
                          color: '#999',
                        }}
                      >
                        暂无图片
                      </div>
                    )
                  }
                  actions={[
                    <Button type="link" onClick={() => setDetailRecord(normalizeProduct(record))}>详情</Button>,
                    <Button type="link" onClick={() => openEdit(record)}>编辑</Button>,
                    <Button type="link" onClick={() => onCreate({ ...normalizeProduct(record), isPublic: !(record.isPublic !== false) })}>
                      {record.isPublic !== false ? '设为私有' : '设为公开'}
                    </Button>,
                    <Button type="link" danger={record.isOffShelf} onClick={() => onUpdateStatus(normalizeProduct(record))}>
                      {record.isOffShelf ? '重新上架' : '下架'}
                    </Button>,
                  ]}
                >
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    <Space style={{ justifyContent: 'space-between', width: '100%' }}>
                      <Text strong>{record.code || '未设置款号'}</Text>
                      <Space size={4}>
                        {record.isPublic === false
                          ? <Tag color="orange">私有</Tag>
                          : <Tag color="blue">公开</Tag>}
                        {record.isOffShelf ? <Tag>已下架</Tag> : <Tag color="green">上架中</Tag>}
                      </Space>
                    </Space>
                    <Text>{record.title || '未命名产品'}</Text>
                    <Text type="secondary">{record.specs || '暂无规格说明'}</Text>
                    {(record.colors || []).length ? (
                      <div>
                        <Text type="secondary">颜色：</Text>
                        <Text>{record.colors.join(' / ')}</Text>
                      </div>
                    ) : null}
                    {(record.keywords || []).length ? (
                      <Space wrap size={[4, 4]}>
                        {record.keywords.map((keyword) => (
                          <Tag key={keyword}>{keyword}</Tag>
                        ))}
                      </Space>
                    ) : null}
                  </Space>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Card>

      <Modal
        title={editing ? '编辑产品' : '新增产品'}
        open={open}
        onCancel={() => {
          setSizeChartImages([])
          setTestReportImages([])
          setOpen(false)
          setSizeChartEditorOpen(false)
        }}
        onOk={handleOk}
        okText="保存"
        destroyOnHidden
        width="80%"
      >
        <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: '#999' }}>编辑器加载中…</div>}>
        <Form layout="vertical" form={form} style={{ marginTop: 8 }}>
          {/* ── 顶部：基础字段横向排列 ── */}
          <Row gutter={12}>
            <Col span={5}>
              <Form.Item label="款号" name="code" rules={[{ required: true, message: '请输入款号' }]}>
                <Input placeholder="例如 P24020" size="large" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item label="产品名称" name="title" rules={[{ required: true, message: '请输入产品名称' }]}>
                <Input placeholder="请输入产品名称" size="large" />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item label="规格说明" name="specs" tooltip="保存后自动记录，下次可快速选择；点 × 可从历史中删除">
                <AutoComplete
                  options={specsOptions}
                  placeholder="例如：32支 / 柔感拉毛 / 适合早秋"
                  size="large"
                  filterOption={(input, option) =>
                    String(option.value).toLowerCase().includes(input.toLowerCase())
                  }
                  allowClear
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={8}>
              <Form.Item label="颜色" name="colors">
                <Input placeholder="奶白,燕麦,雾灰（逗号分隔）" size="large" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="关键词" name="keywords">
                <Input placeholder="韩系,上衣,早秋（逗号分隔）" size="large" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="所属分类" name="categoryIds">
                <Select
                  mode="multiple"
                  allowClear
                  placeholder="请选择分类（可多选）"
                  size="large"
                  options={(categories || []).map((c) => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={2}>
              <Form.Item label="可见性" name="isPublic" valuePropName="checked" tooltip="公开=所有访客可见；私有=仅你和授权访客可见">
                <Switch checkedChildren="公开" unCheckedChildren="私有" />
              </Form.Item>
            </Col>
          </Row>

          {/* ── Tabs：产品图片 / 文本详情 / 尺寸表 / 补充图片 ── */}
          <Tabs
            defaultActiveKey="images"
            items={[
              {
                key: 'images',
                label: `产品图片${productImages.length ? ` (${productImages.length})` : ''}`,
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={12}>
                    <Upload
                      multiple
                      listType="picture"
                      fileList={uploadingList}
                      onRemove={() => false}
                      customRequest={async ({ file, onProgress, onSuccess, onError }) => {
                        try {
                          const url = await onUpload(file, 'products', (percent) => {
                            onProgress({ percent })
                          })
                          setProductImages((prev) => normalizeImageList([...prev, url]))
                          onSuccess({ url }, file)
                        } catch (e) {
                          onError(e)
                        }
                      }}
                      onChange={({ fileList }) => {
                        setUploadingList(fileList.filter((f) => f.status !== 'done'))
                      }}
                    >
                      <Button icon={<UploadOutlined />}>上传图片（可多选）</Button>
                    </Upload>
                    {productImages.length ? (
                      <Space wrap size={12}>
                        {productImages.map((url, index) => (
                          <ProductImageTile
                            key={url}
                            url={url}
                            index={index}
                            onRemove={removeProductImage}
                            onReorderDrop={reorderProductImages}
                            onPreview={openPreview}
                          />
                        ))}
                      </Space>
                    ) : (
                      <div style={{
                        border: '1px dashed #d9d9d9',
                        borderRadius: 8,
                        padding: '40px 0',
                        textAlign: 'center',
                        color: '#bbb',
                      }}>
                        暂无图片，点上方按钮上传
                      </div>
                    )}
                  </Space>
                ),
              },
              {
                key: 'description',
                label: '文本详情',
                children: (
                  <Form.Item name="description" style={{ marginBottom: 0 }} extra="支持富文本，可拖拽产品图插入">
                    <RichTextEditor />
                  </Form.Item>
                ),
              },
              {
                key: 'sizechart',
                label: '尺寸表',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={12}>
                    <Button type="primary" onClick={() => setSizeChartEditorOpen(true)}>
                      维护尺寸表
                    </Button>
                    <Form.Item noStyle shouldUpdate>
                      {() => {
                        const table = normalizeSizeChartTable(form.getFieldValue('sizeChartTable'))
                        const rowCount = table.rows.length
                        const sizeCount = table.sizes.length
                        return (
                          <div style={{
                            border: '1px solid #f0e8e0',
                            borderRadius: 8,
                            padding: 16,
                            background: '#fffaf6',
                          }}>
                            <Text strong>结构化尺寸表</Text>
                            <div style={{ marginTop: 8 }}>
                              <Text type="secondary">
                                {rowCount
                                  ? `已维护 ${rowCount} 个部位，覆盖 ${sizeCount} 个尺码`
                                  : '暂未维护结构化尺寸表'}
                              </Text>
                            </div>
                            {!!rowCount && (
                              <div style={{ marginTop: 10 }}>
                                <Text type="secondary">尺码：{table.sizes.join(' / ') || '-'}</Text>
                              </div>
                            )}
                          </div>
                        )
                      }}
                    </Form.Item>
                  </Space>
                ),
              },
              {
                key: 'extra',
                label: `检测报告${testReportImages.length ? ` (${testReportImages.length})` : ''}`,
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={12}>
                    <Upload
                      multiple
                      showUploadList={false}
                      beforeUpload={async (file) => {
                        const url = await onUpload(file, 'products')
                        setTestReportImages((prev) => [...prev, url])
                        message.success('上传成功')
                        return false
                      }}
                    >
                      <Button icon={<UploadOutlined />}>上传检测报告</Button>
                    </Upload>
                    {testReportImages.length ? (
                      <Image.PreviewGroup>
                        <Space wrap size={12}>
                          {testReportImages.map((url, index) => (
                            <div key={`tr-${index}`} className="img-thumb">
                              <img src={toThumbUrl(url, 240)} loading="lazy" alt={`report-${index}`} style={{ width: 120, height: 120, objectFit: 'cover', display: 'block' }} />
                              <div
                                className="img-thumb-del"
                                onClick={(e) => { e.stopPropagation(); setTestReportImages((prev) => prev.filter((_, i) => i !== index)) }}
                              >
                                <DeleteOutlined />
                              </div>
                            </div>
                          ))}
                        </Space>
                      </Image.PreviewGroup>
                    ) : null}
                  </Space>
                ),
              },
            ]}
          />
        </Form>
        </Suspense>
      </Modal>

      {/* 轻量图片预览（替代 antd Image.PreviewGroup，避免为每张图注册上下文） */}
      <Modal
        open={!!previewImage}
        footer={null}
        onCancel={() => setPreviewImage('')}
        width="auto"
        centered
        styles={{ body: { padding: 0, textAlign: 'center' } }}
      >
        {previewImage && <img src={previewImage} alt="preview" style={{ maxWidth: '90vw', maxHeight: '85vh', display: 'block' }} />}
      </Modal>

      <SizeChartEditorModal
        open={sizeChartEditorOpen}
        value={form.getFieldValue('sizeChartTable')}
        recentSizeGroups={sizeGroupsDict}
        recentParts={sizePartsDict}
        onCancel={() => setSizeChartEditorOpen(false)}
        onConfirm={(table) => {
          form.setFieldValue('sizeChartTable', table)
          setSizeGroupsDict(appendToLocalDict(SIZE_GROUPS_DICT_KEY, [table.sizes.join(',')]))
          setSizePartsDict(appendToLocalDict(SIZE_PARTS_DICT_KEY, table.rows.map((row) => row.part)))
          setSizeChartEditorOpen(false)
        }}
      />

      <Modal
        title={detailRecord ? `${detailRecord.title || ''} 详情` : '产品详情'}
        open={!!detailRecord}
        footer={null}
        onCancel={() => setDetailRecord(null)}
        width={860}
      >
        {detailRecord ? (
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {(detailRecord.images?.length || detailRecord.image) ? (
              <Carousel dots>
                {(detailRecord.images?.length ? detailRecord.images : [detailRecord.image]).map((url, index) => (
                  <div key={`${url}-${index}`}>
                    <Image
                      src={url}
                      alt={`product-detail-${index}`}
                      width="100%"
                      height={420}
                      style={{ objectFit: 'cover', borderRadius: 8 }}
                      preview={false}
                    />
                  </div>
                ))}
              </Carousel>
            ) : null}
            <Space direction="vertical" size={8}>
              <Text strong>款号：{detailRecord.code || '-'}</Text>
              <Text>名称：{detailRecord.title || '-'}</Text>
              <Text>规格：{detailRecord.specs || '-'}</Text>
              <Text>颜色：{(detailRecord.colors || []).join(' / ') || '-'}</Text>
              <Space wrap size={[4, 4]}>
                {(detailRecord.keywords || []).map((keyword) => (
                  <Tag key={keyword}>{keyword}</Tag>
                ))}
              </Space>
            </Space>
          </Space>
        ) : null}
      </Modal>
    </>
  )
}

function RankingModule({ value, onChange, onSave, saving, productOptions }) {
  const list = (value || []).map(normalizeRankingItem)
  const normalizedProductOptions = (productOptions || []).map(normalizeProduct)
  const selectableProducts = normalizedProductOptions.filter((item) => !item.isOffShelf)
  const productMap = new Map(normalizedProductOptions.map((item) => [item.id || item.code, item]))

  const updateItem = (index, patch) => {
    const next = [...list]
    next[index] = { ...next[index], ...patch }
    onChange(next)
  }

  return (
    <Card
      title="主推榜单"
      extra={
        <Space>
          <Button onClick={() => onChange([...(list || []), { rank: list.length + 1, title: '', subtitle: '', products: [] }])}>
            新增榜单项
          </Button>
          <Button type="primary" onClick={onSave} loading={saving}>保存</Button>
        </Space>
      }
    >
      <List
        dataSource={list}
        locale={{ emptyText: '暂无榜单数据' }}
        renderItem={(item, index) => (
          <List.Item>
            <Card style={{ width: '100%' }}>
              <Space direction="vertical" style={{ width: '100%' }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Text strong>{`榜单 ${index + 1}`}</Text>
                  <Button danger type="text" onClick={() => onChange(list.filter((_, idx) => idx !== index))}>删除</Button>
                </Space>
                <Space wrap>
                  <Input
                    style={{ width: 120 }}
                    placeholder="排序"
                    value={item.rank}
                    onChange={(event) => updateItem(index, { rank: Number(event.target.value) || event.target.value })}
                  />
                  <Input
                    style={{ width: 220 }}
                    placeholder="标题"
                    value={item.title}
                    onChange={(event) => updateItem(index, { title: event.target.value })}
                  />
                  <Input
                    style={{ width: 260 }}
                    placeholder="副标题"
                    value={item.subtitle}
                    onChange={(event) => updateItem(index, { subtitle: event.target.value })}
                  />
                </Space>
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="请选择要进入主推榜单的产品"
                  value={normalizeArray(item.products)}
                  optionFilterProp="label"
                  onChange={(values) => updateItem(index, { products: values })}
                  options={selectableProducts.map((product) => ({
                    value: product.id || product.code,
                    label: `${product.code || '未设款号'} · ${product.title || '未命名产品'}`,
                  }))}
                />
                {normalizeArray(item.products).length ? (
                  <Row gutter={[12, 12]}>
                    {normalizeArray(item.products).map((productId) => {
                      const product = productMap.get(productId)
                      if (!product) {
                        return (
                          <Col xs={24} sm={12} lg={8} key={productId}>
                            <Card size="small">
                              <Text strong>{productId}</Text>
                              <div>
                                <Text type="secondary">该产品已不存在</Text>
                              </div>
                            </Card>
                          </Col>
                        )
                      }
                      const cover = (product.images && product.images[0]) || product.image
                      return (
                        <Col xs={24} sm={12} lg={8} key={productId}>
                          <Card
                            size="small"
                            cover={
                              cover ? (
                                <Image
                                  src={cover}
                                  alt={product.title}
                                  height={140}
                                  style={{ objectFit: 'cover' }}
                                  preview={false}
                                />
                              ) : (
                                <div
                                  style={{
                                    height: 140,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    background: '#f5f5f5',
                                    color: '#999',
                                  }}
                                >
                                  暂无图片
                                </div>
                              )
                            }
                          >
                            <Space direction="vertical" size={4}>
                              <Text strong>{product.code || productId}</Text>
                              <Text>{product.title || '未命名产品'}</Text>
                            </Space>
                          </Card>
                        </Col>
                      )
                    })}
                  </Row>
                ) : (
                  <Text type="secondary">当前榜单项还没有选择产品</Text>
                )}
              </Space>
            </Card>
          </List.Item>
        )}
      />
    </Card>
  )
}

function AboutModule({ value, onSave, saving }) {
  const safeValue = normalizeAboutData(value || {})
  const [form] = Form.useForm()

  useEffect(() => {
    form.setFieldsValue({
      companyName: safeValue.companyName,
      intro: safeValue.intro,
      values: safeValue.values.join('\n'),
    })
  }, [form, safeValue])

  return (
    <Card
      title="公司介绍"
      extra={<Button type="primary" onClick={() => form.submit()} loading={saving}>保存</Button>}
    >
      <Form
        layout="vertical"
        form={form}
        onFinish={(values) =>
          onSave({
            companyName: values.companyName,
            intro: values.intro,
            values: linesToArray(values.values),
          })
        }
      >
        <Form.Item label="公司名称" name="companyName">
          <Input />
        </Form.Item>
        <Form.Item label="公司简介" name="intro">
          <Input.TextArea rows={4} />
        </Form.Item>
        <Form.Item label="服务亮点" name="values" extra="每行一条">
          <Input.TextArea rows={4} />
        </Form.Item>
      </Form>
    </Card>
  )
}

async function readRuntimeConfig() {
  const response = await fetch('/runtime-config.json')
  return response.json()
}

function AppContent() {
  const { message } = AntdApp.useApp()
  const [selectedKey, setSelectedKey] = useState('banners')
  const [apiBase, setApiBase] = useState('')
  const [adminToken, setAdminToken] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [homepage, setHomepage] = useState({ banners: [], featuredCategories: [], newProducts: [] })
  const [products, setProducts] = useState([])
  const [ranking, setRanking] = useState([])
  const [about, setAbout] = useState({ companyName: '', intro: '', values: [] })
  // tracks tempFileURL → fileID for images uploaded this session
  const uploadedFileIds = useRef({})

  // 所有管理操作统一走 /admin 端点
  // apiBase 为空时使用相对路径（本地开发由 Vite 代理转发），部署时填入完整域名
  const adminUrl = useMemo(() => `${apiBase}/admin`, [apiBase])

  const getHeaders = (extra = {}) => ({
    'Content-Type': 'application/json',
    ...(adminToken ? { 'X-Admin-Token': adminToken } : {}),
    ...extra,
  })

  const requestJson = async (url, options = {}) => {
    const response = await fetch(url, options)
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      console.error('[admin] HTTP error', response.status, url, text)
      if (response.status === 401) throw new Error('TOKEN_INVALID')
      throw new Error(`HTTP ${response.status}: ${text.slice(0, 200)}`)
    }
    const result = await response.json()
    if (result.code === 401) throw new Error('TOKEN_INVALID')
    return result.data !== undefined ? result.data : result
  }

  const postJson = async (url, data) =>
    requestJson(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data || {}),
    })

  // 统一管理操作：POST /admin + { action, ...data }
  // adminToken 同时放入 body，作为 header 传递失败时的后备
  const adminPost = (action, data = {}) =>
    postJson(adminUrl, { action, adminToken, ...data })

  // 将表单中的临时 URL 替换为 cloud:// fileID（mini-program 可直接使用且永不过期）
  const resolveToFileId = (url) =>
    typeof url === 'string' ? (uploadedFileIds.current[url] || url) : url

  // 直传流程：
  // 1. 向云函数申请预签名上传地址
  // 2. 浏览器 PUT 到 COS（不经过云函数，无 payload 限制）
  // 3. 用返回的 fileID 换取临时展示 URL
  // onProgress: 接收 0~100 的数字进度
  const uploadFile = async (file, folder, onProgress) => {
    try {
      const meta = await adminPost('getUploadMetadata', { folder, filename: file.name })
      if (!meta || !meta.url) {
        throw new Error('获取上传地址失败: ' + (meta?.message || JSON.stringify(meta)))
      }

      // 用 XHR 以支持上传进度（节流到 200ms，避免频繁 setState 拖慢 UI）
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', meta.url, true)
        xhr.setRequestHeader('Authorization', meta.authorization)
        xhr.setRequestHeader('x-cos-security-token', meta.token)
        xhr.setRequestHeader('x-cos-meta-fileid', meta.cosFileId)
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
        let lastReport = 0
        xhr.upload.onprogress = (e) => {
          if (!e.lengthComputable || typeof onProgress !== 'function') return
          const now = Date.now()
          if (now - lastReport < 200 && e.loaded < e.total) return
          lastReport = now
          onProgress(Math.round((e.loaded / e.total) * 100))
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve()
          else reject(new Error(`COS 上传失败 ${xhr.status}: ${(xhr.responseText || '').slice(0, 200)}`))
        }
        xhr.onerror = () => reject(new Error('网络错误'))
        xhr.send(file)
      })

      const urlRes = await adminPost('resolveFileUrl', { fileID: meta.fileID })
      const tempFileURL = urlRes.tempFileURL || ''
      if (tempFileURL) {
        uploadedFileIds.current[tempFileURL] = meta.fileID
      }
      return tempFileURL || meta.fileID
    } catch (error) {
      console.error(error)
      if (error?.message === 'TOKEN_INVALID') {
        message.error('身份验证失败，请检查 runtime-config.json 中的 adminToken')
      } else {
        message.error(`上传失败：${error?.message || '未知错误'}`)
      }
      throw error
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const config = await readRuntimeConfig()
      console.log('[admin] apiBase:', config.apiBase, '| token:', config.adminToken ? '已配置' : '未配置')
      setApiBase(config.apiBase)
      setAdminToken(config.adminToken || '')
      const adminEndpoint = `${config.apiBase}/admin`
      const result = await requestJson(adminEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Token': config.adminToken || '' },
        body: JSON.stringify({ action: 'bootstrap', adminToken: config.adminToken || '' }),
      })
      console.log('[admin] bootstrap 返回数据:', result)
      // 把 bootstrap 返回的 tempURL→fileID 映射填入 uploadedFileIds，
      // 保证编辑已有产品保存时图片能正确还原为 cloud:// fileID
      if (result._tempUrlMap) {
        Object.assign(uploadedFileIds.current, result._tempUrlMap)
      }
      setHomepage(normalizeHomepageData(result.homepage || { banners: [], featuredCategories: [], newProducts: [] }))
      setProducts((result.products || []).map(normalizeProduct))
      setRanking((result.ranking || []).map(normalizeRankingItem))
      setAbout(normalizeAboutData(result.about || { companyName: '', intro: '', values: [] }))
      message.success('线上数据已加载')
    } catch (error) {
      console.error(error)
      message.error(error?.message === 'TOKEN_INVALID' ? '身份验证失败，请检查 adminToken 配置' : '加载后台数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const saveHomepage = async (patch) => {
    setSaving(true)
    const merged = { ...homepage, ...patch }
    // 把 banner / featuredCategories 里的临时 URL 换成永久 cloud:// fileID
    const nextHomepage = {
      ...merged,
      banners: (merged.banners || []).map((b) => ({ ...b, image: resolveToFileId(b.image) })),
      featuredCategories: (merged.featuredCategories || []).map((c) => ({ ...c, image: resolveToFileId(c.image) })),
      newProducts: products.filter((item) => !item.isOffShelf).slice(0, 8),
    }
    try {
      await adminPost('saveHomepage', { payload: nextHomepage })
      setHomepage(nextHomepage)
      message.success('首页内容已保存')
    } catch (error) {
      console.error('saveHomepage failed', error)
      message.error('保存失败：' + (error?.message || '未知错误'))
    } finally {
      setSaving(false)
    }
  }

  const saveProduct = async (rawPayload) => {
    setSaving(true)
    // 将 tempURL 换成 cloud:// fileID 再存库，保证图片永不过期
    const payload = {
      ...rawPayload,
      image: resolveToFileId(rawPayload.image),
      images: Array.isArray(rawPayload.images) ? rawPayload.images.map(resolveToFileId) : rawPayload.images,
      sizeChartImages: Array.isArray(rawPayload.sizeChartImages) ? rawPayload.sizeChartImages.map(resolveToFileId) : [],
      testReportImages: Array.isArray(rawPayload.testReportImages) ? rawPayload.testReportImages.map(resolveToFileId) : [],
    }
    try {
      const result = await adminPost('upsertProduct', { product: payload })
      const savedId = result.id || payload.id || payload.code
      // 本地展示用 rawPayload（含 tempURL），DB 已存 fileID，刷新后 bootstrap 会转换
      const next = {
        ...normalizeProduct(rawPayload),
        id: savedId,
        categoryIds: normalizeArray(result.finalCategoryIds || payload.categoryIds || []),
      }
      setProducts((current) => {
        const index = current.findIndex((item) => (item.id || item.code) === savedId)
        if (index >= 0) {
          const clone = [...current]
          clone[index] = { ...clone[index], ...next }
          return clone
        }
        return [next, ...current]
      })
      message.success('产品已保存')
      return next
    } catch (error) {
      console.error('saveProduct failed', error)
      message.error('产品保存失败，请重试')
      throw error
    } finally {
      setSaving(false)
    }
  }

  const toggleProductStatus = async (record) => {
    setSaving(true)
    try {
      await adminPost('upsertProduct', {
        product: {
          ...record,
          id: record.id || record.code,
          isOffShelf: !record.isOffShelf,
        },
      })
      setProducts((current) =>
        current.map((item) =>
          (item.id || item.code) === (record.id || record.code)
            ? { ...item, isOffShelf: !item.isOffShelf }
            : item
        )
      )
      message.success('产品状态已更新')
    } catch (error) {
      console.error('toggleProductStatus failed', error)
      message.error('操作失败：' + (error?.message || '未知错误'))
    } finally {
      setSaving(false)
    }
  }

  const saveRanking = async () => {
    setSaving(true)
    try {
      await adminPost('saveRanking', {
        list: ranking.map((item) => ({
          ...item,
          products: normalizeArray(item.products),
        })),
      })
      message.success('榜单已保存')
    } catch (error) {
      console.error('saveRanking failed', error)
      message.error('保存失败：' + (error?.message || '未知错误'))
    } finally {
      setSaving(false)
    }
  }

  const saveAbout = async (payload) => {
    setSaving(true)
    try {
      await adminPost('saveAbout', { payload })
      setAbout(payload)
      message.success('公司介绍已保存')
    } catch (error) {
      console.error('saveAbout failed', error)
      message.error('保存失败：' + (error?.message || '未知错误'))
    } finally {
      setSaving(false)
    }
  }

  const modules = {
    banners: (
      <BannerModule
        value={homepage.banners}
        onChange={(banners) => setHomepage((current) => ({ ...current, banners }))}
        onSave={() => saveHomepage({ banners: homepage.banners })}
        onUpload={uploadFile}
        saving={saving}
      />
    ),
    featured: (
      <FeaturedModule
        value={homepage.featuredCategories}
        onChange={(featuredCategories) => setHomepage((current) => ({ ...current, featuredCategories }))}
        onSave={(featuredCategories) => saveHomepage({ featuredCategories })}
        saving={saving}
      />
    ),
    products: (
      <ProductModule
        products={products}
        categories={homepage.featuredCategories}
        onCreate={saveProduct}
        onUpdateStatus={toggleProductStatus}
        onUpload={uploadFile}
        saving={saving}
      />
    ),
    ranking: (
      <RankingModule
        value={ranking}
        onChange={setRanking}
        onSave={saveRanking}
        saving={saving}
        productOptions={products}
      />
    ),
    about: <AboutModule value={about} onSave={saveAbout} saving={saving} />,
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={240} theme="light" style={{ borderRight: '1px solid #f0f0f0' }}>
        <div style={{ padding: 20 }}>
          <Text type="secondary">柏艺纺织</Text>
          <Title level={4} style={{ margin: '8px 0 0' }}>内容后台</Title>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          items={MENU_ITEMS}
          onClick={({ key }) => setSelectedKey(key)}
          style={{ borderRight: 0 }}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', borderBottom: '1px solid #f0f0f0' }}>
          <Space direction="vertical" size={0} style={{ justifyContent: 'center', height: '100%' }}>
            <Title level={4} style={{ margin: 0 }}>进销存式内容管理</Title>
            <Paragraph style={{ margin: 0, color: '#8c8c8c' }}>
              左侧一个菜单对应一个功能模块，右侧只处理当前业务。
            </Paragraph>
          </Space>
        </Header>
        <Content style={{ padding: 24 }}>
          {loading ? <Spin /> : modules[selectedKey]}
        </Content>
      </Layout>
    </Layout>
  )
}

export default function App() {
  return (
    <AntdApp>
      <AppContent />
    </AntdApp>
  )
}
