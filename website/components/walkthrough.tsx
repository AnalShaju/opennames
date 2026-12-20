'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PlayPauseIcon, ReplayIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { conversations, footnote, type Conversation, type Row, type Status } from '@/lib/conversations';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)');

const serif = '[font-family:ui-serif,Georgia,Cambria,"Times_New_Roman",serif]';
const fadeIn = 'motion-safe:animate-[reveal_300ms_ease-out]';

const pills: Record<Status, [string, string]> = {
  not_registered: ['Not registered', 'bg-[#e6f4ea] text-[#1e7a3c]'],
  no_package: ['No package found', 'bg-[#e6f4ea] text-[#1e7a3c]'],
  taken: ['Taken', 'bg-soft text-muted-foreground'],
  check: ['Check manually', 'bg-[#fcf1d6] text-[#94650a]'],
  todo: ['TODO', 'border border-dashed border-line-strong text-muted-foreground'],
};

function Pill({ status }: { status: Status }) {
  const [label, colours] = pills[status];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium leading-4 ${colours}`}>{label}</span>;
}

/** One row per result: a name and its status pill, or a detail and its value. */
function Card({ rows }: { rows: Row[] }) {
  return (
    <dl data-testid="result-card" className="rounded-xl border border-line-strong font-sans text-[14px] leading-5 upto-690:text-[13px]">
      {rows.map(row => (
        <div key={row.label} className="flex items-start justify-between gap-4 border-t border-[#f0f0ec] px-3.5 py-2.5 first:border-t-0 upto-690:px-3">
          <dt className={`text-ink ${'status' in row ? 'min-w-0 wrap-anywhere' : 'shrink-0'}`}>{row.label}</dt>
          <dd className={`text-right text-muted-foreground ${'status' in row ? 'shrink-0' : 'min-w-0 wrap-anywhere'}`}>
            {'status' in row ? <Pill status={row.status} /> : row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Where a conversation has got to, counted in steps. */
const stages = (example: Conversation) => {
  const words = example.answer.split(' ').length;
  // 0 question, 1 checking, then one step per word, then the card, then the closing line.
  return { checking: 1, words, card: words + 3, end: words + 4 };
};

/** How long to wait after reaching `step`: a short pause, the check, quick words, then the card and closing line. */
function delayAfter(step: number, stage: ReturnType<typeof stages>) {
  if (step === 0) return 500;
  if (step === stage.checking) return 1300;
  if (step < stage.card - 1) return 70;
  return 450;
}

/** Each example is on screen for about this long before the next tab takes over. */
const exampleTime = 10_000;

/** How long the finished answer stays up: the rest of the example's time, and never a mere flash. */
function readingTime(example: Conversation) {
  const stage = stages(example);
  let playing = 0;
  for (let step = 0; step < stage.end; step++) playing += delayAfter(step, stage);
  return Math.max(exampleTime - playing, 3000);
}

type ChatProps = { example: Conversation; progress: number; animate: boolean };

function Chat({ example, progress, animate }: ChatProps) {
  const stage = stages(example);
  const checking = progress <= stage.checking;
  const words = example.answer.split(' ').slice(0, Math.max(0, progress - 2)).join(' ');
  const fade = animate ? fadeIn : '';
  return (
    <>
      <p
        data-testid="question"
        className={`ml-auto w-fit max-w-[85%] rounded-[18px] bg-[#f0eee8] px-4 py-2.5 text-[15px] leading-5.75 text-ink wrap-anywhere upto-690:max-w-[92%] upto-690:text-[14px] ${fade}`}
      >
        {example.question}
      </p>
      {progress >= stage.checking && (
        <p
          data-testid="tool-chip"
          className={`mt-5 inline-flex h-7 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12.5px] text-muted-foreground ${fade}`}
        >
          {checking ? (
            <><span className="size-1.5 rounded-full bg-blue motion-safe:animate-[checking_700ms_ease-in-out_infinite_alternate]" />Checking registries…</>
          ) : (
            `Used OpenNames · ${example.checks} ${example.checks === 1 ? 'check' : 'checks'}`
          )}
        </p>
      )}
      {!checking && (
        <div className={`mt-4 text-[16px] leading-[1.65] text-ink upto-690:text-[15px] ${serif}`}>
          <p data-testid="answer" className="wrap-anywhere">{words}</p>
          {progress >= stage.card && <div className={`mt-3.5 ${fade}`}><Card rows={example.rows} /></div>}
          {progress >= stage.end && <p data-testid="follow-up" className={`mt-3.5 wrap-anywhere ${fade}`}>{example.closing}</p>}
        </div>
      )}
    </>
  );
}

export function Walkthrough() {
  // `id` changes on every (re)start, which restarts the timers and remounts the conversation.
  const [run, setRun] = useState({ index: 0, id: 0, animate: false });
  const [progress, setProgress] = useState(Number.POSITIVE_INFINITY);
  const [paused, setPaused] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const inView = useRef(false);
  const pausedNow = useRef(false);

  /**
   * Starts an example, or restarts the current one when no index is given. It animates if the
   * card is in view and not paused, or if someone `asked` for it with a tab or "Run again".
   * Otherwise the finished conversation is shown.
   */
  const play = useCallback((index?: number, asked = false) => {
    const animate = !reducedMotion().matches && !document.hidden && (asked || (inView.current && !pausedNow.current));
    setRun(previous => ({ index: index ?? previous.index, id: previous.id + 1, animate }));
    setProgress(animate ? 0 : Number.POSITIVE_INFINITY);
  }, []);

  // One timer plays the conversation: the question, a short check, the answer word by word,
  // the result card, then the closing line.
  useLayoutEffect(() => {
    if (!run.animate) return;
    const stage = stages(conversations[run.index]);
    let step = 0;
    let timer = setTimeout(function next() {
      setProgress(++step);
      if (step < stage.end) timer = setTimeout(next, delayAfter(step, stage));
    }, delayAfter(step, stage));
    return () => clearTimeout(timer);
  }, [run]);

  // Then the next tab takes over, unless paused. Pausing lets the current example finish.
  const finished = progress >= stages(conversations[run.index]).end;
  useEffect(() => {
    if (!run.animate || !finished || paused) return;
    const timer = setTimeout(() => {
      if (inView.current) play((run.index + 1) % conversations.length);
    }, readingTime(conversations[run.index]));
    return () => clearTimeout(timer);
  }, [run, finished, paused, play]);

  useEffect(() => {
    const restart = () => play();
    const motion = reducedMotion();
    const observer = new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1].intersectionRatio >= 0.4;
      if (visible === inView.current) return;
      inView.current = visible;
      play();
    }, { threshold: 0.4 });
    observer.observe(panel.current!);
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
    // Resuming a conversation that was shown whole (after scrolling away, say) plays it again.
    if (paused && !run.animate) play();
  }

  const example = conversations[run.index];
  const pauseLabel = paused ? 'Play demo' : 'Pause demo';

  return (
    <Tabs
      className="mt-9"
      // Manual, so that focus returning to a tab never pulls the demo back to it.
      activationMode="manual"
      value={example.label}
      onValueChange={label => play(conversations.findIndex(choice => choice.label === label), true)}
    >
      <TabsList aria-label="Examples" className="mx-auto w-fit max-w-full rounded-full bg-[#ecebe7] p-1">
        {conversations.map((choice, i) => (
          // The click also restarts the tab that is already selected.
          <TabsTrigger key={choice.label} variant="pill" value={choice.label} onClick={() => play(i, true)}>
            {choice.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* One panel that follows the selected tab, so the card and its buttons stay in place. */}
      <TabsContent value={example.label}>
        <p data-testid="tab-line" className="mt-3 text-center text-[14px] leading-5 text-muted-foreground">{example.line}</p>
        <div ref={panel} className="mx-auto mt-5 max-w-190">
          <section className="flex min-h-120 flex-col rounded-xl border border-line bg-white shadow-[0_8px_28px_#0000000d]" aria-label="Agent session">
            <div className="flex items-center gap-2 border-b border-soft px-6 py-2.5 upto-690:px-4">
              <img src="/logos/claude.svg" width="16" height="16" alt="" className="shrink-0" />
              <span className="shrink-0 text-[14px] font-medium text-ink">Claude</span>
              <span className="min-w-0 truncate text-[13px] text-muted-foreground">with OpenNames MCP</span>
              <div className="-mr-1.5 ml-auto flex shrink-0 items-center gap-0.5">
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-ink motion-reduce:hidden" aria-label={pauseLabel} title={pauseLabel} onClick={togglePause}>
                  <PlayPauseIcon paused={paused} className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-ink" aria-label="Run again" title="Run again" onClick={() => play(undefined, true)}>
                  <ReplayIcon className="size-3.5" />
                </Button>
              </div>
            </div>
            <div className="px-6 py-6 upto-690:px-4 upto-690:py-4">
              <Chat key={run.id} example={example} progress={progress} animate={run.animate} />
            </div>
          </section>
        </div>
      </TabsContent>
      <p className="mt-3 text-center text-[12px] leading-4.5 text-muted-foreground">{footnote}</p>
    </Tabs>
  );
}
