import {defineConfig} from '@playwright/test';
import {existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';

const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const baseURL='http://127.0.0.1:5175';
// The support refresh checks totals for the entire catalog, so give it its own in-memory database.
const server={command:'node scripts/browser-server.mjs',timeout:90000,reuseExistingServer:false};
process.env.BROWSER_TEST_PASSWORD??=randomBytes(24).toString('hex');
export default defineConfig({
  testDir:'./tests/browser',
  timeout:140000,
  expect:{timeout:18000},
  use:{baseURL,reducedMotion:'reduce',browserName:'chromium',launchOptions:existsSync(edge)?{executablePath:edge}:{},trace:'retain-on-failure'},
  workers:1,
  webServer:[
    {...server,url:baseURL},
    {...server,url:'http://127.0.0.1:5176',env:{BROWSER_TEST_PORT:'5176'}}
  ]
});
