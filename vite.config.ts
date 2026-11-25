import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    // 개발 중 /api 요청은 Spring Boot(8080)로 전달
    proxy: {
      '/api': 'http://localhost:38080',
    },
    port: 35173
  },
})
