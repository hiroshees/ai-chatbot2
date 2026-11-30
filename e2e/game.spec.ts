import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SSE_HEADERS, buildChatStream, stateOf } from '../src/test/chat-stream';
import type { ScriptedTurn } from '../src/test/chat-stream';

// Next.js が自動で入れるルート変更の読み上げ要素も role="alert" を持つため、アプリ本体（main）の中に絞る
const appAlert = (page: Page) => page.getByRole('main').getByRole('alert');

type Reply = ScriptedTurn | { status: number; error: string };

/** /api/chat への送信に、用意した応答を順に返す。送られた状態も記録する */
async function scriptChat(page: Page, replies: Reply[]) {
  const sentStates: Array<Record<string, unknown>> = [];
  await page.route('**/api/chat', async (route) => {
    sentStates.push(route.request().postDataJSON().state);
    const reply = replies.shift();
    if (!reply) throw new Error('想定外の送信');
    if ('error' in reply) {
      await route.fulfill({ status: reply.status, json: { error: reply.error } });
      return;
    }
    await route.fulfill({ status: 200, headers: SSE_HEADERS, body: buildChatStream(reply) });
  });
  return sentStates;
}

/** タイトルから名前と職業を選んで冒険を始める */
async function startAdventure(page: Page, name: string, job: '戦士' | '魔法使い' | '僧侶') {
  await page.goto('/');
  await page.getByRole('button', { name: 'はじめから' }).click();
  await page.getByLabel('勇者の名前').fill(name);
  await page.getByRole('radio', { name: new RegExp(job) }).check({ force: true });
  await page.getByRole('button', { name: '冒険に出る' }).click();
}

const mage = (overrides = {}) => stateOf('mage', { name: 'リナ', ...overrides });

test('はじめから遊び、戦闘の判定を経てゲームオーバーになり、タイトルへ戻る', async ({ page }) => {
  const sent = await scriptChat(page, [
    { text: 'ハルナ村の朝。', state: mage({ turn: 2 }), choices: ['森へ向かう', '村を見回る'] },
    {
      text: 'カラクリガニのハサミがリナを打ちすえた。',
      state: mage({
        turn: 3,
        hp: 6,
        battle: {
          enemyId: 'clockCrab',
          successes: 0,
          required: 2,
          fleeable: true,
          shielded: false,
        },
      }),
      tools: [
        {
          name: 'rollCheck',
          input: { purpose: 'attack', kind: 'wisdom', difficulty: 'normal', reason: '杖で叩く' },
          output: {
            ok: true,
            state: mage({ hp: 6 }),
            check: {
              roll: 1,
              modifier: 3,
              total: 4,
              target: 12,
              success: false,
              critical: false,
              fumble: true,
            },
            attack: { result: 'damaged', damage: 6, reward: 0, enemyName: 'カラクリガニ' },
          },
        },
      ],
      choices: ['癒やしの葉を使う', 'もう一度攻撃する'],
    },
    {
      text: 'リナは霧の中に倒れた……。',
      state: mage({ turn: 3, hp: 0, status: 'gameover' }),
      tools: [
        {
          name: 'endGame',
          input: { result: 'gameover' },
          output: { ok: true, result: 'gameover' },
        },
      ],
    },
  ]);

  // キャラ作成: 名前が空なら進めない
  await page.goto('/');
  await page.getByRole('button', { name: 'はじめから' }).click();
  await page.getByRole('button', { name: '冒険に出る' }).click();
  await expect(appAlert(page)).toContainText('名前を 1〜12 文字');

  await page.getByLabel('勇者の名前').fill('リナ');
  await page.getByRole('radio', { name: /魔法使い/ }).check({ force: true });
  await page.getByRole('button', { name: '冒険に出る' }).click();

  await expect(page.getByText('ハルナ村の朝。')).toBeVisible();
  expect(sent[0]).toMatchObject({ name: 'リナ', job: 'mage', hp: 18, turn: 1 });

  await page.getByRole('button', { name: '▶ 森へ向かう' }).click();
  await expect(page.getByRole('figure', { name: '判定 痛恨…' })).toBeVisible();
  await expect(page.getByText('反撃を受けて 6 のダメージ！')).toBeVisible();
  await expect(page.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuenow', '6');
  await expect(page.getByText('戦闘中')).toBeVisible();
  // 選んだ時点の（完了したターンの）状態を送っている
  expect(sent[1]).toMatchObject({ turn: 2, hp: 18 });

  await page.getByRole('button', { name: '▶ もう一度攻撃する' }).click();
  const ending = page.getByRole('region', { name: 'エンディング' });
  await expect(ending).toContainText('GAME OVER');

  await page.getByRole('button', { name: 'タイトルへ戻る' }).click();
  await expect(page.getByRole('button', { name: 'つづきから' })).toBeDisabled();
});

test('リロードしても「つづきから」で同じ場面から再開でき、続きも遊べる', async ({ page }) => {
  const sent = await scriptChat(page, [
    {
      text: '港町ミルポートに着いた。',
      state: stateOf('priest', { name: 'セナ', turn: 6, gold: 88 }),
      choices: ['道具屋へ', '宿屋へ'],
    },
    {
      text: '宿でぐっすり眠った。',
      state: stateOf('priest', { name: 'セナ', turn: 7, gold: 68 }),
      choices: ['塔へ向かう'],
    },
  ]);
  await startAdventure(page, 'セナ', '僧侶');
  await expect(page.getByText('港町ミルポートに着いた。')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'つづきから' }).click();
  await expect(page.getByText('港町ミルポートに着いた。')).toBeVisible();
  await expect(page.getByText('88G')).toBeVisible();
  await expect(page.getByText('ターン 6 / 30')).toBeVisible();

  await page.getByRole('button', { name: '▶ 宿屋へ' }).click();
  await expect(page.getByText('宿でぐっすり眠った。')).toBeVisible();
  expect(sent[1]).toMatchObject({ name: 'セナ', turn: 6, gold: 88 });
});

test('API エラーではメッセージと再試行ボタンを出し、再試行で進める', async ({ page }) => {
  await scriptChat(page, [
    { status: 429, error: 'Gemini API が混み合っています。少し待ってから再試行してください。' },
    {
      text: '改めて、旅が始まった。',
      state: stateOf('warrior', { name: 'ユウ', turn: 2 }),
      choices: ['A', 'B'],
    },
  ]);
  await startAdventure(page, 'ユウ', '戦士');

  await expect(appAlert(page)).toContainText('Gemini API が混み合っています。');
  await page.getByRole('button', { name: '再試行' }).click();
  await expect(page.getByText('改めて、旅が始まった。')).toBeVisible();
  await expect(appAlert(page)).toHaveCount(0);
});

test('魔王を倒したら GAME CLEAR を表示する', async ({ page }) => {
  await scriptChat(page, [
    {
      text: '宝珠の光が黒い霧を晴らした。',
      state: stateOf('warrior', { name: 'ユウ', turn: 25, status: 'cleared' }),
      tools: [
        { name: 'endGame', input: { result: 'clear' }, output: { ok: true, result: 'clear' } },
      ],
    },
  ]);
  await startAdventure(page, 'ユウ', '戦士');
  await expect(page.getByRole('region', { name: 'エンディング' })).toContainText('GAME CLEAR');
});

test('画面幅が狭くても横にはみ出さない', async ({ page }) => {
  await scriptChat(page, [
    {
      text: '長い長い描写。'.repeat(20),
      state: stateOf('warrior', { turn: 2 }),
      choices: ['とても長い選択肢の文章をここに置いて折り返しを確かめる', 'B'],
    },
  ]);
  await startAdventure(page, 'アレン', '戦士');
  await expect(page.getByRole('button', { name: /とても長い選択肢/ })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
