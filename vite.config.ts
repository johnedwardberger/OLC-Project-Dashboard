/// <reference types="vitest/config" />
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The site is served from https://<user>.github.io/OLC-Project-Dashboard/
export default defineConfig({
  base: '/OLC-Project-Dashboard/',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      // auth-redirect.html is the tiny page Microsoft sign-in returns to (Outlook features).
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        'auth-redirect': path.resolve(import.meta.dirname, 'auth-redirect.html'),
      },
      output: {
        // Libraries that change rarely get their own long-cached files, and the many tiny library
        // pieces (one per icon, small helpers) are merged so a page needs fewer requests.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 40 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 30 },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]/, priority: 30 },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 30 },
            { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|@floating-ui|sonner)[\\/]/, priority: 20 },
            // The app's own small building blocks (buttons, dialogs, form fields), used on most pages.
            {
              name: 'kit',
              test: /[\\/]src[\\/](components[\\/](ui[\\/]|ConfirmDialog|DropZone|EmptyState|PageHeader|HealthBadge|HealthStrip|Initials)|lib[\\/](utils|csv))/,
              priority: 15,
            },
            { name: 'dates', test: /node_modules[\\/]date-fns[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/unit/setup.ts'],
  },
})
