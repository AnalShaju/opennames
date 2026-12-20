// Mark a client `hidden` to keep it here without showing it yet.
// Sizes differ so the marks look equal: the Codex file has its own white margin.
const clients = [
  { name: 'Claude Code', logo: 'claude-code', size: 24 },
  { name: 'Claude', logo: 'claude', size: 22 },
  { name: 'Cursor', logo: 'cursor', size: 22 },
  { name: 'Codex', logo: 'codex', size: 26 },
  { name: 'ChatGPT', logo: 'chatgpt', size: 22 },
  { name: 'Gemini CLI', logo: 'gemini-color', size: 22, hidden: true },
  { name: 'OpenCode', logo: 'opencode', size: 22, hidden: true },
  { name: 'OpenClaw', logo: 'openclaw-color', size: 22, hidden: true },
];

export function ClientList() {
  return (
    <section data-testid="clients" className="border-b border-line px-(--gutter) py-10 text-center" aria-label="Remote MCP clients">
      <h2 className="leading-4.75 text-muted-foreground">Works with</h2>
      {/* Shrinks to the client row, so the divider below is as wide as the row. */}
      <div className="mx-auto mt-5 w-fit">
        <ul className="flex justify-center gap-14 upto-1140:gap-[clamp(20px,6vw-24px,44px)] upto-690:grid upto-690:grid-cols-[auto_auto] upto-690:justify-items-start upto-690:gap-4.5 upto-370:gap-3.5">
          {clients.filter(client => !client.hidden).map(({ name, logo, size }) => (
            <li
              key={name}
              className="flex items-center gap-3 whitespace-nowrap text-[20px] font-medium tracking-[-.02em] upto-1140:gap-2 upto-1140:text-[17px] upto-690:text-[15px] upto-690:last:odd:col-span-2 upto-690:last:odd:justify-self-center upto-500:text-[14px] upto-370:gap-1.5 upto-370:text-[12px]"
            >
              <span aria-hidden="true" className="grid size-10 place-items-center rounded-[10px] bg-soft upto-690:size-8">
                {/* The height is set inline: some logos are not square, and Tailwind resets height to auto. */}
                <img src={`/logos/${logo}.svg`} width={size} height={size} style={{ height: size }} alt="" />
              </span>
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-7 flex items-center justify-center gap-2.5 border-t border-line pt-6 leading-5 text-muted-foreground upto-690:mt-6 upto-690:pt-5 upto-370:text-[12px]">
          {/* The mark is made of thin lines, which blur below this size. The margin keeps the line's height. */}
          <img src="/logos/mcp.svg" width="24" height="24" alt="" className="-my-0.5 size-6 shrink-0 object-contain" />
          Works with any MCP-compatible agent
        </p>
      </div>
    </section>
  );
}
