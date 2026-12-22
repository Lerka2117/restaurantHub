const {defineConfig, devices} = require('@playwright/test');
const {existsSync} = require('node:fs');
if (existsSync('.env')) process.loadEnvFile('.env');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8089';
module.exports = defineConfig({
  testDir: './specs',
  outputDir: 'artifacts/results',
  fullyParallel: true,
  workers: Number(process.env.QA_WORKERS || 4),
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  expect: {timeout: 7000},
  timeout: Number(process.env.QA_TIMEOUT || 15000),
  reporter: [['list'], ['html', {outputFolder:'artifacts/html',open:'never'}],
    ['junit',{outputFile:'artifacts/junit.xml'}], ['json',{outputFile:'artifacts/results.json'}]],
  use: {baseURL, screenshot:'only-on-failure', trace:'retain-on-failure',
    video:'retain-on-failure', reducedMotion:'reduce', locale:'ru-BY'},
  projects: [
    {name:'api',testMatch:'api.spec.js'},
    {name:'chromium',testIgnore:/api|visual|mobile/,use:{browserName:'chromium',viewport:{width:1440,height:900}}},
    {name:'firefox',testIgnore:/api|visual|mobile/,use:{browserName:'firefox',viewport:{width:1440,height:900}}},
    {name:'mobile',testMatch:'mobile.spec.js',use:{...devices['iPhone SE'],defaultBrowserType:'chromium',browserName:'chromium',viewport:{width:375,height:812}}},
    {name:'visual',testMatch:'visual.spec.js',use:{browserName:'chromium',viewport:{width:1440,height:900},colorScheme:'light'}},
  ],
});
