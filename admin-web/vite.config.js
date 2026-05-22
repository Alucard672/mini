import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const CLOUDBASE = 'https://cloud1-9gmejefzf48c585e-1421664413.ap-shanghai.app.tcloudbase.com'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // 本地开发时，所有 /admin 请求转发到腾讯云，自动解决跨域
      '/admin': { target: CLOUDBASE, changeOrigin: true },
      '/api':   { target: CLOUDBASE, changeOrigin: true }
    }
  }
})
