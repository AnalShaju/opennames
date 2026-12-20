import { ConnectBox } from '@/components/connect-box';

export function Hero() {
  return (
    <section
      data-testid="hero"
      className="hero-pattern relative isolate border-b border-line px-(--gutter) pt-28 pb-23.5 text-center upto-800:py-21.25 upto-690:py-17"
      aria-labelledby="headline"
    >
      <div className="status-dot m-auto h-8 w-fit justify-center rounded-[30px] border border-line-strong bg-white px-3 upto-690:text-[12px]">
        Open source · MIT · v0.1
      </div>
      <h1
        id="headline"
        className="mt-7 text-[min(9.4vw,80px)] font-medium leading-[1.025] tracking-[-.045em] upto-690:mt-6 upto-690:leading-[1.07]"
      >
        Domain intelligence <span className="block text-light">for every agent.</span>
      </h1>
      <p className="mx-auto mt-5.5 mb-12.25 max-w-135 text-balance text-[18px] leading-7.25 text-body upto-800:text-[16px] upto-800:leading-6.25 upto-690:mt-4.5 upto-690:mb-8 upto-690:text-[15px] upto-690:leading-5.75">
        Give your AI agents access to real domain, npm and PyPI data with a single open-source toolkit.
      </p>
      <ConnectBox />
    </section>
  );
}
