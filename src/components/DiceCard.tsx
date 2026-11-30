import type { RollCheckOutput, ToolInput } from '@/lib/game/session';
import { CHECK_KIND_LABELS } from '@/lib/game/world';

type Props = {
  input: ToolInput<'rollCheck'>;
  output: Extract<RollCheckOutput, { ok: true }>;
};

/** 判定結果の一言（攻撃・逃走の結末） */
function outcomeText({ attack, flee }: Props['output']): string | null {
  if (attack) {
    switch (attack.result) {
      case 'hit':
        return `${attack.enemyName}に一撃を与えた！`;
      case 'defeated':
        return attack.reward > 0
          ? `${attack.enemyName}を倒した！ ${attack.reward}G を手に入れた`
          : `${attack.enemyName}を倒した！`;
      case 'damaged':
        return `反撃を受けて ${attack.damage} のダメージ！`;
      case 'blocked':
        return '氷壁が反撃を防いだ！';
    }
  }
  if (flee)
    return flee.escaped ? 'うまく逃げ切った！' : `逃げられない！ ${flee.damage} のダメージ！`;
  return null;
}

export function DiceCard({ input, output }: Props) {
  const { check } = output;
  const label = check.critical
    ? '会心！'
    : check.fumble
      ? '痛恨…'
      : check.success
        ? '成功'
        : '失敗';
  const tone = check.success ? 'border-gold text-gold bg-gold/10' : 'border-hp/70 text-hp bg-hp/10';
  const outcome = outcomeText(output);

  return (
    <figure className={`my-3 rounded-lg border-2 px-4 py-3 ${tone}`} aria-label={`判定 ${label}`}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-white/70">
        <span>🎲 {CHECK_KIND_LABELS[input.kind]}の判定</span>
        {input.reason && <span className="truncate">{input.reason}</span>}
      </figcaption>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="text-3xl font-bold tabular-nums">{check.roll}</span>
        <span className="text-sm text-white/80 tabular-nums">
          {check.modifier >= 0 ? '+' : '−'} {Math.abs(check.modifier)} = {check.total}（目標{' '}
          {check.target}）
        </span>
        <span
          className={`ml-auto text-xl font-bold ${check.critical || check.fumble ? 'animate-pulse' : ''}`}
        >
          {label}
        </span>
      </div>
      {outcome && <p className="mt-1 text-sm text-white">{outcome}</p>}
    </figure>
  );
}
