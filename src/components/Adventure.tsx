'use client';

import { useChat } from '@ai-sdk/react';
import { useEffect, useRef } from 'react';
import type { GameUIMessage } from '@/lib/ai/tools';
import { committedState, currentChoices, liveState, toDisplayError } from '@/lib/chat-view';
import type { GameState } from '@/lib/game/state';
import { clearSave, saveGame } from '@/lib/storage';
import { StatusPanel } from './StatusPanel';
import { START_MESSAGE, StoryLog } from './StoryLog';

type Props = {
  initialState: GameState;
  initialMessages: GameUIMessage[];
  onExit: () => void;
};

export function Adventure({ initialState, initialMessages, onExit }: Props) {
  const { messages, sendMessage, regenerate, status, error } = useChat<GameUIMessage>({
    messages: initialMessages,
    onFinish: ({ message, messages: all, isError, isAbort, isDisconnect }) => {
      if (isError || isAbort || isDisconnect) return;
      const turn = message.metadata;
      if (!turn) return;
      // 結末を迎えたらセーブを消す。ターンを締めくくれたときだけオートセーブする
      if (turn.state.status !== 'playing') {
        clearSave(window.localStorage);
      } else if (turn.turnComplete) {
        saveGame(window.localStorage, { state: turn.state, messages: all });
      }
    },
  });

  const busy = status === 'submitted' || status === 'streaming';
  const state = liveState(messages, initialState);
  const choices = busy ? null : currentChoices(messages);
  const ended = state.status !== 'playing';
  const last = messages.at(-1);
  // 応答が途中で終わった（選択肢が出なかった）場合も再試行を促す
  const stalled = !busy && !error && !ended && !choices && last !== undefined;

  // 新しいゲームでは、最初のターンを自動で始める。
  // useChat はアンマウント時に通信を止めるため、開発時の StrictMode（マウント→アンマウント→再マウント）で
  // 送信が中断されないよう、送信をタイマーで遅らせてクリーンアップで取り消す。送信済みかは ref で覚える
  const started = useRef(false);
  useEffect(() => {
    if (started.current || initialMessages.length > 0) return;
    const timer = setTimeout(() => {
      started.current = true;
      void sendMessage({ text: START_MESSAGE }, { body: { state: initialState } });
    }, 0);
    return () => clearTimeout(timer);
  }, [initialMessages.length, initialState, sendMessage]);

  // 新しい描写が届いたら末尾までスクロールする
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, status]);

  const choose = (choice: string) => {
    void sendMessage({ text: choice }, { body: { state: committedState(messages, initialState) } });
  };

  // 失敗したターンは、そのターン開始時の状態からやり直す
  const retry = () => {
    void regenerate({ body: { state: committedState(messages, initialState) } });
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 gap-4 px-3 py-4 md:grid-cols-[1fr_260px] md:gap-6 md:px-6 md:py-8">
      {/* スマホでは上部、広い画面では右側に固定 */}
      <div className="md:order-2 md:sticky md:top-6 md:self-start">
        <StatusPanel state={state} />
      </div>

      <main className="flex min-w-0 flex-col gap-4 md:order-1">
        <StoryLog messages={messages} />

        {status === 'submitted' && (
          <p className="animate-pulse text-center text-sm text-white/70">
            GM が物語を紡いでいます…
          </p>
        )}

        {error && (
          <div role="alert" className="rpg-window border-hp p-4">
            <p className="text-hp">{toDisplayError(error)}</p>
            <button type="button" className="rpg-button mt-3" onClick={retry}>
              再試行
            </button>
          </div>
        )}

        {stalled && (
          <div className="rpg-window p-4">
            <p className="text-sm text-white/80">GM の応答が途中で止まりました。</p>
            <button type="button" className="rpg-button mt-3" onClick={retry}>
              再試行
            </button>
          </div>
        )}

        {choices && (
          <nav className="rpg-window flex flex-col gap-2 p-4" aria-label="選択肢">
            {choices.map((choice) => (
              <button
                key={choice}
                type="button"
                className="rpg-button"
                onClick={() => choose(choice)}
                disabled={busy}
              >
                ▶ {choice}
              </button>
            ))}
          </nav>
        )}

        {ended && !busy && (
          <section className="rpg-window p-6 text-center" aria-label="エンディング">
            {state.status === 'cleared' ? (
              <>
                <h2 className="text-2xl font-bold text-gold">✦ GAME CLEAR ✦</h2>
                <p className="mt-3 text-white/80">
                  宝珠の光が黒い霧を晴らし、ベルフォート王国に朝が戻った。
                  <br />
                  {state.name}の名は、勇者として語り継がれていく。
                </p>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-hp">GAME OVER</h2>
                <p className="mt-3 text-white/80">
                  霧に飲まれ、{state.name}は倒れた……。
                  <br />
                  「また旅立つ勇気を」——村長オルドの声が、遠くで響いた。
                </p>
              </>
            )}
            <p className="mt-3 text-xs text-white/60">{state.turn} ターンの冒険</p>
            <button type="button" className="rpg-button mt-5 text-center" onClick={onExit}>
              タイトルへ戻る
            </button>
          </section>
        )}

        <div ref={bottomRef} />
      </main>
    </div>
  );
}
