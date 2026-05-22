function mapSizeChartTable(table) {
  table = table || {};
  var sizes = Array.isArray(table.sizes) ? table.sizes.filter(Boolean) : [];
  var rows = Array.isArray(table.rows) ? table.rows : [];

  return {
    headers: ['部位', '测量方式'].concat(sizes),
    rows: rows
      .map(function(row) {
        return {
          part: row && row.part ? row.part : '-',
          method: row && row.method ? row.method : '-',
          cells: sizes.map(function(size) { return (row && row.values && row.values[size]) || '-'; }),
        };
      })
      .filter(function(row) {
        return row.part !== '-' || row.method !== '-' || row.cells.some(function(c) { return c !== '-'; });
      }),
  };
}


Page({
  data: {
    title: '',
    productCode: '',
    productName: '',
    files: [],
    tableHeaders: [],
    tableRows: [],
    isSizeTable: false,
    loading: false,
  },

  onLoad: function(options) {
    var type = options.type;
    var product = getApp().globalData.currentProduct;
    var title = type === 'size' ? '尺寸表' : '检测报告';
    var files = (type === 'size'
      ? (product && product.sizeChartImages)
      : (product && product.testReportImages)) || [];
    var mappedTable = type === 'size'
      ? mapSizeChartTable(product && product.sizeChartTable)
      : { headers: [], rows: [] };

    wx.setNavigationBarTitle({ title: title });
    this.setData({
      title: title,
      productCode: (product && product.code) || '',
      productName: (product && product.title) || '',
      files: files,
      tableHeaders: mappedTable.headers,
      tableRows: mappedTable.rows,
      isSizeTable: type === 'size',
    });
  },

  previewImg: function(e) {
    var index = e.currentTarget.dataset.index;
    wx.previewImage({ current: this.data.files[index], urls: this.data.files });
  },

  copyTable: function() {
    var tableHeaders = this.data.tableHeaders;
    var tableRows = this.data.tableRows;
    var productCode = this.data.productCode;
    var productName = this.data.productName;

    // 计算半角宽度（中文=2，ASCII=1）
    function hw(str) {
      var s = String(str || '');
      var w = 0;
      for (var i = 0; i < s.length; i++) {
        w += s.charCodeAt(i) > 127 ? 2 : 1;
      }
      return w;
    }
    // 右补空格到指定半角宽度
    function pad(str, width) {
      var s = String(str || '');
      var p = width - hw(s);
      return s + (p > 0 ? new Array(p + 1).join(' ') : '');
    }

    // 部位：最多4个字=8半角，间隔2
    var COL1 = 8 + 2;
    // 测量方式：最多8个字=16半角，间隔2
    var COL2 = 16 + 2;
    // 尺码列：每列固定4半角宽（够放2位数+间距）
    var COL_SIZE = 4;

    function formatRow(cells) {
      var part   = pad(cells[0], COL1);
      var sizes  = cells.slice(2).map(function(v) { return pad(v, COL_SIZE); }).join('');
      var method = cells[1];
      return part + sizes + '  ' + method;
    }

    var lines = [];
    if (productCode || productName) {
      lines.push([productCode, productName].filter(Boolean).join('  '));
    }
    lines.push('成衣尺寸表');
    lines.push(formatRow(tableHeaders));
    tableRows.forEach(function(row) {
      lines.push(formatRow([row.part, row.method].concat(row.cells)));
    });

    wx.setClipboardData({
      data: lines.join('\n'),
      success: function() {
        wx.hideToast();
        wx.showToast({ title: '已复制，可粘贴到表格', icon: 'success', duration: 2000 });
      }
    });
  },
});
