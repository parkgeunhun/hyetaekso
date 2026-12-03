import {test as base, expect} from '@playwright/test';

export {expect};
export const test = base.extend({
  staffCookies: [async ({playwright}, use, workerInfo) => {
    const baseURL = workerInfo.project.use.baseURL;
    const client = await playwright.request.newContext({baseURL});
    try {
      const response = await client.post('/api/admin/login', {
        headers: {origin: baseURL},
        data: {username: 'browser-admin', password: process.env.BROWSER_TEST_PASSWORD}
      });
      expect(response.status()).toBe(200);
      const {cookies} = await client.storageState();
      await use(cookies);
    } finally {
      await client.dispose();
    }
  }, {scope: 'worker'}]
});
