import { EndpointField } from '@/components/endpoint-field';
import { StarIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { githubUrl } from '@/lib/site';

export function CallToAction() {
  return (
    <section
      data-testid="cta"
      className="mx-(--gutter) my-6 flex flex-col items-center gap-9 rounded-[20px] bg-ink px-(--gutter) py-[clamp(48px,6vw,72px)] text-center text-paper upto-690:gap-7 upto-690:px-4 upto-690:py-11"
    >
      <h2 className="text-balance text-[clamp(32px,5vw,56px)] font-medium leading-[1.05] tracking-[-.04em] upto-690:text-[clamp(28px,8vw,36px)]">
        Connect your agent. <span className="block text-light">One MCP endpoint.</span>
      </h2>
      <div className="flex w-full flex-col items-center gap-5">
        <span className="-mb-2 text-[13px] text-[#c5c5be]">Remote MCP endpoint</span>
        <EndpointField />
        <Button asChild variant="outline-inverse" size="lg">
          <a href={githubUrl}><StarIcon />Star on GitHub</a>
        </Button>
      </div>
    </section>
  );
}
