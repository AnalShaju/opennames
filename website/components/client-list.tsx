const clients = [
  { name: 'Claude Code', logo: 'claude-code', size: 24 },
  { name: 'Claude', logo: 'claude', size: 22 },
  { name: 'Cursor', logo: 'cursor', size: 22 },
  { name: 'Codex', logo: 'codex', size: 26 },
  { name: 'ChatGPT', logo: 'chatgpt', size: 22 },
  { name: 'Gemini CLI', logo: 'gemini-color', size: 22 },
  { name: 'OpenCode', logo: 'opencode', size: 22 },
  { name: 'OpenClaw', logo: 'openclaw-color', size: 22 },
];

export function ClientList() {
  return (
    <section data-testid="clients" className="border-b border-line px-(--gutter) py-10 text-center" aria-label="Remote MCP clients">
      <p className="leading-4.75 text-muted-foreground">Remote MCP clients to try · Compatibility testing pending</p>
      <ul className="mt-5 grid grid-cols-[repeat(4,auto)] justify-center gap-x-15 gap-y-6 upto-1140:gap-[clamp(20px,10vw-70px,24px)] upto-800:grid-cols-[auto_auto] upto-690:gap-4.5 upto-370:gap-3.5">
        {clients.map(({ name, logo, size }) => (
          <li
            key={name}
            className="flex items-center gap-3 text-[20px] font-medium tracking-[-.02em] upto-1140:gap-2 upto-1140:text-[17px] upto-690:text-[15px] upto-500:text-[14px] upto-370:gap-1.5 upto-370:text-[12px]"
          >
            <span
              aria-hidden="true"
              className="grid size-10 place-items-center rounded-[10px] bg-soft text-[10px] font-normal tracking-normal text-muted-foreground upto-690:size-8 upto-690:text-[9px]"
            >
              {/* The height is set inline: some logos are not square, and Tailwind resets height to auto. */}
              <img src={`/logos/${logo}.svg`} width={size} height={size} style={{ height: size }} alt="" />
            </span>
            {name}
          </li>
        ))}
      </ul>
    </section>
  );
}
