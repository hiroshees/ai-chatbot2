import { APICallError, RetryError } from 'ai';
import { describe, expect, it } from 'vitest';
import { toUserErrorMessage } from './errors';

const apiError = (statusCode: number) =>
  new APICallError({
    message: `status ${statusCode}`,
    url: 'https://example.invalid',
    requestBodyValues: {},
    statusCode,
  });

describe('toUserErrorMessage', () => {
  it('429 はレート制限として案内する', () => {
    expect(toUserErrorMessage(apiError(429))).toContain('混み合って');
  });

  it('401・403 は API キーの問題として案内する', () => {
    expect(toUserErrorMessage(apiError(401))).toContain('API キー');
    expect(toUserErrorMessage(apiError(403))).toContain('API キー');
  });

  it('404 はモデル ID の問題として案内する', () => {
    expect(toUserErrorMessage(apiError(404))).toContain('GEMINI_MODEL');
  });

  it('500 番台は一時的なエラーとして案内する', () => {
    expect(toUserErrorMessage(apiError(503))).toContain('一時的');
  });

  it('API 以外のエラーは詳細を出さず、汎用の文面にする', () => {
    const message = toUserErrorMessage(new Error('secret internal detail'));
    expect(message).not.toContain('secret');
    expect(message).toContain('再試行');
  });
});

describe('toUserErrorMessage: 自動再試行をし尽くした場合', () => {
  it('最後のエラーのステータスで案内する（429 が続いた）', () => {
    const error = new RetryError({
      message: 'retries exhausted',
      reason: 'maxRetriesExceeded',
      errors: [apiError(503), apiError(429)],
    });
    expect(toUserErrorMessage(error)).toContain('混み合って');
  });

  it('最後のエラーが API 以外なら汎用の文面', () => {
    const error = new RetryError({
      message: 'retries exhausted',
      reason: 'maxRetriesExceeded',
      errors: [new Error('network down')],
    });
    expect(toUserErrorMessage(error)).toBe('GM の応答中にエラーが起きました。再試行してください。');
  });
});
