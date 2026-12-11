import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], base: './', test: { exclude: [...configDefaults.exclude, 'dist-electron/**', 'dist/**', 'release/**', 'release-final/**'] } });
