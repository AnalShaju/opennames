// The "How it works" demo, one entry per tab.
//
// Every status and value comes from an OpenNames MCP tool call made on `checkedOn`; the answers
// and closing lines summarise those results. To refresh them, run the lookups again, replace
// the results and update the date. Don't edit a result by hand.

/**
 * `not_registered` (domains) and `no_package` (npm, PyPI) are the tools' `not_found`: no registration
 * record, which doesn't prove the name can be had. `taken` is `registered` or `exists`.
 * `check`: the lookup was inconclusive.
 */
export type Status = 'not_registered' | 'no_package' | 'taken' | 'check' | 'todo';

/** A result card row ends in a status pill or in a plain value. */
export type Row = { label: string } & ({ status: Status } | { value: string });

export type Conversation = {
  /** The tab. */
  label: string;
  /** The line under the tabs. */
  line: string;
  question: string;
  /** How many registry lookups Claude made. */
  checks: number;
  /** Claude's one-sentence answer. */
  answer: string;
  rows: Row[];
  /** Claude's closing line. */
  closing: string;
};

/** When the lookups were run, shown in the footnote. */
const checkedOn = '20 Dec 2026';

export const conversations: Conversation[] = [
  {
    label: 'Name check',
    line: 'Check a name on npm and as a domain.',
    question: 'I\'m building a CLI that cleans up old git branches, called Prunely. Is the name free on npm, and is prunely.dev available?',
    checks: 2,
    answer: 'npm has no prunely package, and prunely.dev isn\'t registered. This doesn\'t confirm that you can publish or register either one.',
    rows: [
      { label: 'npm: prunely', status: 'no_package' },
      { label: 'prunely.dev', status: 'not_registered' },
    ],
    closing: 'Want me to check prunely.com and PyPI as well?',
  },
  {
    label: 'Domain info',
    line: 'See who registered a domain and when it expires.',
    question: 'Who owns vercel.com and when does it expire?',
    checks: 1,
    answer: 'vercel.com is registered through Amazon Registrar and expires on 4 Oct 2029, though the record doesn\'t name an owner.',
    rows: [
      { label: 'Registrar', value: 'Amazon Registrar, Inc.' },
      { label: 'Created', value: '4 Oct 1999' },
      { label: 'Expires', value: '4 Oct 2029' },
      { label: 'Nameservers', value: 'zeit-world' },
    ],
    closing: 'Want me to look up any other domains?',
  },
  {
    label: 'Bulk check',
    line: 'Check several names in one request.',
    question: 'Check these names for my startup: prunkit, mossbyte, plovaro, twiglume. Which ones have a free .com?',
    checks: 4,
    answer: 'prunkit.com and twiglume.com aren\'t registered, while mossbyte.com and plovaro.com are taken. This doesn\'t confirm that the first two can be registered.',
    rows: [
      { label: 'prunkit.com', status: 'not_registered' },
      { label: 'mossbyte.com', status: 'taken' },
      { label: 'plovaro.com', status: 'taken' },
      { label: 'twiglume.com', status: 'not_registered' },
    ],
    closing: 'Want me to check .dev and npm for prunkit and twiglume?',
  },
];

export const footnote = `Real results from the OpenNames MCP · checked ${checkedOn}. Registry data may have changed since.`;
