import {appPort,appUrl} from './e2e/helpers/stack.mjs'
import {defineConfig} from '@playwright/test'

export default defineConfig({
 testDir:'./e2e',
 // SQL financial/proposal guards use the workspace business day in Fortaleza, including when the runner is in UTC.
 use:{baseURL:appUrl,timezoneId:'America/Fortaleza',launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}},
 webServer:{command:'npm run dev -- --host 127.0.0.1 --port '+appPort+' --strictPort',url:appUrl},
})
