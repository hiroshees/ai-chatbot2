'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { MAX_NAME_LENGTH, nameSchema } from '@/lib/game/state';
import { CHECK_KIND_LABELS, JOB_IDS, JOBS, SKILL_IDS, SKILLS } from '@/lib/game/world';
import type { JobId } from '@/lib/game/world';

type Props = {
  onStart: (name: string, job: JobId) => void;
  onBack: () => void;
};

export function CharacterCreate({ onStart, onBack }: Props) {
  const [name, setName] = useState('');
  const [job, setJob] = useState<JobId>('warrior');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) {
      setError(`名前を 1〜${MAX_NAME_LENGTH} 文字で入力してください`);
      return;
    }
    onStart(parsed.data, job);
  };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <h1 className="text-center text-2xl font-bold text-gold">旅立ちの準備</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <section className="rpg-window p-5">
          <label htmlFor="hero-name" className="block font-bold">
            勇者の名前
          </label>
          <input
            id="hero-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            placeholder={`${MAX_NAME_LENGTH} 文字まで`}
            aria-invalid={error !== null}
            aria-describedby={error ? 'hero-name-error' : undefined}
            className="mt-2 w-full rounded-md border-2 border-window-edge/60 bg-night px-3 py-2 text-lg outline-none focus:border-gold"
          />
          {error && (
            <p id="hero-name-error" role="alert" className="mt-2 text-sm text-hp">
              {error}
            </p>
          )}
        </section>

        <fieldset className="rpg-window p-5">
          <legend className="px-2 font-bold">職業</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {JOB_IDS.map((id) => {
              const stats = JOBS[id];
              const skills = SKILL_IDS.filter((s) => SKILLS[s].job === id);
              const selected = job === id;
              return (
                <label
                  key={id}
                  className={`cursor-pointer rounded-lg border-2 p-4 transition-colors has-[:focus-visible]:border-gold ${
                    selected
                      ? 'border-gold bg-gold/10'
                      : 'border-window-edge/40 hover:border-window-edge'
                  }`}
                >
                  <input
                    type="radio"
                    name="job"
                    value={id}
                    checked={selected}
                    onChange={() => setJob(id)}
                    className="sr-only"
                  />
                  <span className="text-lg font-bold">{stats.name}</span>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 text-sm text-white/80">
                    <dt>HP</dt>
                    <dd className="text-right">{stats.hp}</dd>
                    <dt>MP</dt>
                    <dd className="text-right">{stats.mp}</dd>
                    <dt>攻撃</dt>
                    <dd className="text-right">{stats.attack}</dd>
                    <dt>防御</dt>
                    <dd className="text-right">{stats.defense}</dd>
                  </dl>
                  <p className="mt-2 text-xs text-gold">
                    得意: {CHECK_KIND_LABELS[stats.aptitude]}
                  </p>
                  <ul className="mt-2 space-y-0.5 text-xs text-white/70">
                    {skills.map((s) => (
                      <li key={s}>
                        {SKILLS[s].name}（MP {SKILLS[s].mpCost}）
                      </li>
                    ))}
                  </ul>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="rpg-button text-center" onClick={onBack}>
            タイトルへ戻る
          </button>
          <button type="submit" className="rpg-button text-center font-bold text-gold">
            冒険に出る
          </button>
        </div>
      </form>
    </main>
  );
}
