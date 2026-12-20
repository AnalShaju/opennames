'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PlayPauseIcon, WrenchIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { examples } from '@/lib/examples';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)');

const choiceClass = 'example-choice group relative block w-full py-5 pr-1 pl-5 text-left text-[22px] font-medium leading-7 tracking-tight text-light aria-pressed:not-hover:text-ink hover:text-body motion-safe:[transition:color_250ms] upto-960:p-4 upto-960:text-[19px] upto-800:h-fit upto-800:self-start upto-800:px-2.5 upto-800:py-3.5 upto-800:text-[17px] upto-800:leading-5.5 upto-690:pl-4';

export function Walkthrough() {
  // `id` changes on every (re)start, which restarts the timers and remounts the result rows.
  const [run, setRun] = useState({ index: 2, id: 0, manual: false, cycle: false });
  const [revealed, setRevealed] = useState(examples[2].rows.length);
  const [paused, setPaused] = useState(false);
  const session = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const used = useRef<HTMLParagraphElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const inView = useRef(false);
  const pausedNow = useRef(false);

  /** Starts an example, or restarts the current one when no index is given. */
  const play = useCallback((index?: number, manual = false) => {
    const cycle = inView.current && !document.hidden && !pausedNow.current && !reducedMotion().matches;
    setRun(previous => ({ index: index ?? previous.index, id: previous.id + 1, manual, cycle }));
    setRevealed(cycle || manual ? 0 : Number.POSITIVE_INFINITY);
  }, []);

  // A single timer owns both the result sequence and the next example.
  useLayoutEffect(() => {
    if (!run.cycle && !run.manual) return;
    const still = reducedMotion().matches;
    const animations = still ? [] : [question, used, results].map((element, i) => element.current?.animate(
      [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 300, delay: i * 320, easing: 'ease-out', fill: 'backwards' },
    ));
    const total = examples[run.index].rows.length;
    let count = 0;
    let timer = setTimeout(function revealNext() {
      setRevealed(++count);
      if (count < total) timer = setTimeout(revealNext, 600);
      else if (run.cycle) timer = setTimeout(() => play((run.index + 1) % examples.length), 3400);
    }, still ? 250 : 1200);
    return () => {
      clearTimeout(timer);
      animations.forEach(animation => animation?.cancel());
    };
  }, [run, play]);

  useEffect(() => {
    const restart = () => play();
    const motion = reducedMotion();
    const observer = new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1].intersectionRatio >= 0.4;
      if (visible === inView.current) return;
      inView.current = visible;
      play();
    }, { threshold: 0.4 });
    observer.observe(session.current!);
    document.addEventListener('visibilitychange', restart);
    motion.addEventListener('change', restart);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', restart);
      motion.removeEventListener('change', restart);
    };
  }, [play]);

  function togglePause() {
    pausedNow.current = !paused;
    setPaused(!paused);
    play();
  }

  const example = examples[run.index];
  const animate = run.cycle || run.manual;
  const pauseLabel = paused ? 'Play demo' : 'Pause demo';

  return (
    <div className="mt-14 grid grid-cols-[260px_minmax(0,1fr)] items-start gap-10 upto-960:grid-cols-[230px_minmax(0,1fr)] upto-960:gap-4 upto-800:mt-9 upto-800:grid-cols-[1fr] upto-800:gap-7">
      <div className="border-l-2 border-line-strong upto-800:grid upto-800:grid-cols-[repeat(3,1fr)] upto-800:border-t upto-800:border-l-0 upto-690:block upto-690:border-t-0 upto-690:border-l-2">
        {examples.map((choice, i) => (
          <button key={choice.title} className={choiceClass} aria-pressed={i === run.index} onClick={() => play(i, true)}>
            <code className="mb-1.5 block text-[12px] font-normal leading-4 tracking-normal text-muted-foreground">{choice.tool}</code>
            {choice.title}
            <span className="mt-2 hidden max-w-55 text-[15px] font-normal leading-5.75 tracking-normal text-body group-aria-pressed:block motion-safe:group-aria-pressed:animate-[reveal_280ms_ease-out] upto-800:text-[13px] upto-800:leading-4.75">
              {choice.description}
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-[18px] bg-soft p-7 upto-960:p-4.5 upto-690:p-2.5">
        <section className="rounded-xl border border-line-strong bg-white shadow-[0_8px_28px_#0000000d]" aria-label="Agent session">
          <div className="flex items-center justify-between border-b border-soft px-4 py-3 text-[13px] font-medium text-[#393935] upto-690:px-2.5 upto-690:py-3.5">
            Agent session
            <Button
              variant="ghost"
              size="icon"
              className="mr-2 ml-auto motion-reduce:hidden"
              aria-label={pauseLabel}
              title={pauseLabel}
              onClick={togglePause}
            >
              <PlayPauseIcon paused={paused} />
            </Button>
            <Button size="sm" onClick={() => play(undefined, true)}>Run again</Button>
          </div>
          <div className="px-5 py-6 upto-690:px-2.5 upto-690:py-3.5" ref={session}>
            <p
              data-testid="question"
              className="ml-auto w-fit rounded-xl bg-[#f1f1ee] px-3.5 py-2.5 text-[15px] leading-5.5 upto-690:px-2.5 upto-690:py-2 upto-690:text-[14px]"
              ref={question}
            >
              {example.question}
            </p>
            <p
              className="my-4 flex items-center gap-2 text-[13px] leading-5.5 text-muted-foreground upto-690:flex-wrap upto-690:gap-1.25 upto-690:text-[11px] upto-690:leading-4"
              ref={used}
            >
              <WrenchIcon className="size-3.5" />
              Used <code className="text-ink wrap-anywhere">{example.call}</code>
            </p>
            <ul
              className="rounded-[10px] border border-soft font-mono text-[13px] upto-690:text-[11px]"
              ref={results}
              aria-live={run.manual ? 'polite' : 'off'}
            >
              {example.rows.map(({ name, result, source }, i) => {
                const done = i < revealed;
                const missing = done && result === 'not_found';
                return (
                  <li
                    key={`${run.id}-${name}`}
                    className="flex min-h-10 items-center gap-3.5 px-3.5 py-1.5 wrap-anywhere not-first:border-t not-first:border-[#f3f3f0] upto-690:gap-1.5 upto-690:px-2"
                  >
                    {name}
                    {done && source && <small className="ml-auto text-[12px] text-[#a4a49e] upto-690:hidden">{source}</small>}
                    <span
                      className={[
                        'ml-auto [small+&]:ml-0 upto-690:text-[11px] upto-690:[small+&]:ml-auto',
                        missing ? 'status-dot gap-1.5 text-[13px] text-blue opacity-70' : 'text-[12px] text-muted-foreground',
                        !done && 'motion-safe:animate-[checking_900ms_ease-in-out_infinite_alternate]',
                        done && animate && 'motion-safe:animate-[reveal_300ms_ease-out]',
                      ].filter(Boolean).join(' ')}
                    >
                      {done ? result : 'checking'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
        <p className="mt-3.5 ml-1 font-mono text-[12px] leading-3.75 text-muted-foreground upto-690:mx-1 upto-690:mt-2.5 upto-690:mb-0.5 upto-690:text-[10px]">
          Example output. Real results include source URLs and timestamps.
        </p>
      </div>
    </div>
  );
}
