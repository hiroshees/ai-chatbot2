import type { GameUIMessage } from '@/lib/ai/tools';
import { DiceCard } from './DiceCard';

/** 冒険の最初にプレイヤー側から送るメッセージ。ログには見出しとして表示する */
export const START_MESSAGE = '冒険を始める';

type Part = GameUIMessage['parts'][number];

/** アシスタントのメッセージの1パーツを描画する。選択肢・結末は別の枠で出すのでここでは描かない */
function AssistantPart({ part }: { part: Part }) {
  switch (part.type) {
    case 'text':
      return <p className="whitespace-pre-wrap leading-relaxed">{part.text}</p>;

    case 'tool-rollCheck':
      if (part.state === 'output-available' && part.output.ok) {
        return <DiceCard input={part.input} output={part.output} />;
      }
      if (part.state === 'input-streaming' || part.state === 'input-available') {
        return <p className="my-3 animate-pulse text-sm text-gold">🎲 ダイスを振っている…</p>;
      }
      return null;

    case 'tool-startBattle':
      if (part.state === 'output-available' && part.output.ok) {
        const { enemyName, required, fleeable } = part.output;
        return (
          <p className="my-3 rounded-md border border-hp/60 bg-hp/10 px-3 py-2 font-bold text-hp">
            ⚔ {enemyName}が現れた！
            <span className="ml-2 text-xs font-normal text-white/70">
              撃破まで {required} 回{fleeable ? '' : '・逃げられない'}
            </span>
          </p>
        );
      }
      return null;

    case 'tool-updateStatus':
      // 何が起きたかの理由だけを控えめに出す（数値の変化はステータス欄に反映される）
      if (part.state === 'output-available' && part.output.ok && part.input.reason) {
        return <p className="my-2 text-xs text-white/60">📜 {part.input.reason}</p>;
      }
      return null;

    default:
      return null;
  }
}

export function StoryLog({ messages }: { messages: ReadonlyArray<GameUIMessage> }) {
  return (
    <ol className="flex flex-col gap-4" aria-label="物語のログ" aria-live="polite">
      {messages.map((message) => {
        if (message.role === 'user') {
          const text = message.parts.find((p) => p.type === 'text')?.text ?? '';
          return (
            <li key={message.id} className="text-center text-sm text-gold/90">
              {text === START_MESSAGE ? '― 冒険の始まり ―' : `▶ ${text}`}
            </li>
          );
        }
        if (message.role !== 'assistant') return null;
        return (
          <li key={message.id} className="rpg-window px-5 py-4">
            {message.parts.map((part, i) => (
              <AssistantPart key={`${message.id}-${i}`} part={part} />
            ))}
          </li>
        );
      })}
    </ol>
  );
}
