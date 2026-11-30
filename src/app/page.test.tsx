import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Home from './page';

describe('トップページ', () => {
  it('タイトル画面から始まる', () => {
    render(<Home />);
    expect(screen.getByRole('heading', { name: '黒霧と暁の宝珠' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'はじめから' })).toBeInTheDocument();
  });
});
