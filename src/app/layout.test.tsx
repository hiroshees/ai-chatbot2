import { describe, expect, it } from 'vitest';
import RootLayout, { metadata } from './layout';

describe('RootLayout', () => {
  it('ページのタイトルは世界設定のタイトル', () => {
    expect(metadata.title).toBe('黒霧と暁の宝珠');
  });

  it('html の言語は日本語で、子要素を body に入れる', () => {
    const child = <p>本文</p>;
    // <html> は描画先の DOM に入れられないため、返された要素の構造を確かめる
    const html = RootLayout({ children: child, params: Promise.resolve({}) } as never);
    expect(html.props.lang).toBe('ja');
    expect(html.props.children.type).toBe('body');
    expect(html.props.children.props.children).toBe(child);
  });
});
