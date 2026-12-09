import base from '../jest.config.cjs';

export default {
  ...base,
  rootDir: '..',
  testMatch: ['**/test/*.integration.spec.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
};
