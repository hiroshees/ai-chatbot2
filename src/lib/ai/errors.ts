import { APICallError, RetryError } from 'ai';

/** エラーから HTTP ステータスを取り出す。再試行し尽くした場合は最後のエラーを見る */
function statusCodeOf(error: unknown): number | undefined {
  if (RetryError.isInstance(error)) return statusCodeOf(error.lastError);
  if (APICallError.isInstance(error)) return error.statusCode;
  return undefined;
}

/**
 * クライアントに表示するエラー文に変換する。
 * 内部の詳細（URL・リクエスト内容など）はクライアントに渡さない。
 */
export function toUserErrorMessage(error: unknown): string {
  const status = statusCodeOf(error);
  if (status === 429) return 'Gemini API が混み合っています。少し待ってから再試行してください。';
  if (status === 401 || status === 403) {
    return 'Gemini API キーが無効です。.env.local の GOOGLE_GENERATIVE_AI_API_KEY を確認してください。';
  }
  if (status === 404) {
    return 'モデルが見つかりません。.env.local の GEMINI_MODEL を確認してください。';
  }
  if (status !== undefined && status >= 500) {
    return 'Gemini API で一時的なエラーが起きました。再試行してください。';
  }
  return 'GM の応答中にエラーが起きました。再試行してください。';
}
