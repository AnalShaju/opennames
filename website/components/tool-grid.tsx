import { SectionHeading } from '@/components/section-heading';

// The two registry logos are recoloured to match the monochrome icons.
const tools = [
  { name: 'name_check', icon: 'search', text: 'One name across domains, npm and PyPI in a single call.' },
  { name: 'domain_lookup', icon: 'globe', text: 'Status, dates, registrar and nameservers for one domain.' },
  { name: 'domain_bulk', icon: 'list', text: 'Up to 25 domains at once, each with its own result.' },
  { name: 'npm_lookup', icon: 'npm', logo: 'p-1.25 filter-[grayscale(1)_contrast(3)]', text: 'Whether a package exists, its latest version and repo.' },
  { name: 'pypi_lookup', icon: 'pypi', logo: 'p-1 filter-[grayscale(1)_brightness(.78)_contrast(1.45)]', text: 'PyPI lookup using the official name rules.' },
  { name: 'supported_tlds', icon: 'tag', text: 'Every extension with a public RDAP service, from IANA.' },
];

const tile = 'size-10 rounded-[10px] bg-soft';

export function ToolGrid() {
  return (
    <section id="tools">
      <div className="flex items-end justify-between gap-6 px-(--gutter) pt-24.75 pb-12 upto-800:block upto-800:pt-16 upto-800:pb-9">
        <div>
          <SectionHeading label="Tools" title="Six tools." accent="Nothing extra." />
        </div>
        <p className="max-w-85 text-[15px] leading-6 text-body upto-800:mt-5 upto-800:max-w-115">
          One MCP connection gives your agent access to domain records, npm packages and PyPI projects.
        </p>
      </div>
      <ul className="grid grid-cols-[repeat(3,1fr)] border-b border-line upto-800:grid-cols-[repeat(2,1fr)] upto-500:grid-cols-[1fr]">
        {tools.map(({ name, icon, logo, text }) => (
          <li
            key={name}
            className="min-h-50 border-t border-r border-line px-7 py-8 text-[15px] leading-[1.55] text-body upto-800:px-5 upto-800:py-6 upto-500:min-h-0 upto-500:border-r-0 upto-500:px-(--gutter) upto-500:py-6.5"
          >
            {logo ? (
              <span className={`block ${tile}`}>
                <img className={`size-full object-contain ${logo}`} src={`/tools/${icon}.svg`} alt="" />
              </span>
            ) : (
              <img className={`block object-contain p-2.75 ${tile}`} src={`/tools/${icon}.svg`} alt="" />
            )}
            <h3 className="mt-3.5 mb-3.25 font-mono text-[16px] font-semibold leading-5.5 text-ink upto-500:mt-3 upto-500:mb-2">{name}</h3>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}
