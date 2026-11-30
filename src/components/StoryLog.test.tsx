import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GameUIMessage } from '@/lib/ai/tools';
import { stateOf } from '@/test/chat-stream';
import { START_MESSAGE, StoryLog } from './StoryLog';

const user = (id: string, text: string): GameUIMessage => ({
  id,
  role: 'user',
  parts: [{ type: 'text', text }],
});

const assistant = (id: string, parts: GameUIMessage['parts']): GameUIMessage => ({
  id,
  role: 'assistant',
  parts,
});

const rollInput = {
  purpose: 'other' as const,
  kind: 'heart' as const,
  difficulty: 'easy' as const,
  reason: '',
};

describe('StoryLog', () => {
  it('最初のメッセージは「冒険の始まり」、それ以外は選んだ行動として表示する', () => {
    render(<StoryLog messages={[user('u1', START_MESSAGE), user('u2', '森へ進む')]} />);
    expect(screen.getByText('― 冒険の始まり ―')).toBeInTheDocument();
    expect(screen.getByText('▶ 森へ進む')).toBeInTheDocument();
  });

  it('GM の描写を表示する', () => {
    render(<StoryLog messages={[assistant('a1', [{ type: 'text', text: 'ハルナ村の朝。' }])]} />);
    expect(screen.getByText('ハルナ村の朝。')).toBeInTheDocument();
  });

  it('判定の実行中は「ダイスを振っている」、結果が出たらダイスカードを表示する', () => {
    const { rerender } = render(
      <StoryLog
        messages={[
          assistant('a1', [
            { type: 'tool-rollCheck', toolCallId: 'r', state: 'input-available', input: rollInput },
          ]),
        ]}
      />,
    );
    expect(screen.getByText('🎲 ダイスを振っている…')).toBeInTheDocument();

    rerender(
      <StoryLog
        messages={[
          assistant('a1', [
            {
              type: 'tool-rollCheck',
              toolCallId: 'r',
              state: 'output-available',
              input: rollInput,
              output: {
                ok: true,
                state: stateOf(),
                check: {
                  roll: 12,
                  modifier: 0,
                  total: 12,
                  target: 8,
                  success: true,
                  critical: false,
                  fumble: false,
                },
              },
            },
          ]),
        ]}
      />,
    );
    expect(screen.getByRole('figure', { name: '判定 成功' })).toBeInTheDocument();
  });

  it('失敗した判定は表示しない（GM が立て直す）', () => {
    render(
      <StoryLog
        messages={[
          assistant('a1', [
            {
              type: 'tool-rollCheck',
              toolCallId: 'r',
              state: 'output-available',
              input: rollInput,
              output: { ok: false, error: '戦闘中ではありません' },
            },
          ]),
        ]}
      />,
    );
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    expect(screen.queryByText(/戦闘中ではありません/)).not.toBeInTheDocument();
  });

  it('戦闘開始は敵の名前と撃破までの回数を表示し、ボスなら逃げられないことも添える', () => {
    render(
      <StoryLog
        messages={[
          assistant('a1', [
            {
              type: 'tool-startBattle',
              toolCallId: 's',
              state: 'output-available',
              input: { enemyId: 'gald' },
              output: {
                ok: true,
                state: stateOf(),
                enemyName: '黒騎士ガルド',
                required: 3,
                fleeable: false,
              },
            },
          ]),
        ]}
      />,
    );
    expect(screen.getByText(/黒騎士ガルドが現れた！/)).toBeInTheDocument();
    expect(screen.getByText('撃破まで 3 回・逃げられない')).toBeInTheDocument();
  });

  it('状態変更は理由だけを控えめに表示し、理由がなければ何も出さない', () => {
    render(
      <StoryLog
        messages={[
          assistant('a1', [
            {
              type: 'tool-updateStatus',
              toolCallId: 'u1',
              state: 'output-available',
              input: { action: 'rest', reason: '宿屋で休んだ' },
              output: { ok: true, state: stateOf() },
            },
            {
              type: 'tool-updateStatus',
              toolCallId: 'u2',
              state: 'output-available',
              input: { action: 'rest', reason: '' },
              output: { ok: true, state: stateOf() },
            },
          ]),
        ]}
      />,
    );
    expect(screen.getAllByText(/📜/)).toHaveLength(1);
    expect(screen.getByText('📜 宿屋で休んだ')).toBeInTheDocument();
  });

  it('選択肢と結末のツールはログには描かない（別の枠で表示する）', () => {
    const { container } = render(
      <StoryLog
        messages={[
          assistant('a1', [
            {
              type: 'tool-presentChoices',
              toolCallId: 'c',
              state: 'output-available',
              input: { choices: ['A', 'B'] },
              output: { ok: true, choices: ['A', 'B'] },
            },
          ]),
        ]}
      />,
    );
    expect(container.querySelector('li')).toBeEmptyDOMElement();
  });

  it('システムメッセージは表示しない', () => {
    render(
      <StoryLog
        messages={[{ id: 's', role: 'system', parts: [{ type: 'text', text: '内部' }] }]}
      />,
    );
    expect(screen.queryByText('内部')).not.toBeInTheDocument();
  });
});
