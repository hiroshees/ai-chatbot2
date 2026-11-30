// コンポーネントテスト（jsdom）の共通設定
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

// jsdom は scrollIntoView を実装していないため、何もしない関数で補う
Element.prototype.scrollIntoView = function scrollIntoView() {};
