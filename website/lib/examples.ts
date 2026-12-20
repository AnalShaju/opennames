// The agent session illustrates the response format with fixed example data.
type Row = { name: string; result: string; source?: string };
type Example = { tool: string; title: string; description: string; question: string; call: string; rows: Row[] };

export const examples: Example[] = [
  {
    tool: '01 · name_check',
    title: 'Name a new project',
    description: 'Check one name across domains, npm and PyPI.',
    question: 'Can I use "QuillStack" for a new project?',
    call: 'name_check("quillstack")',
    rows: [
      { name: 'quillstack.com', result: 'registered' },
      { name: 'npm/quillstack', result: 'not_found' },
      { name: 'pypi/quillstack', result: 'not_found' },
    ],
  },
  {
    tool: '02 · domain_lookup',
    title: 'Research a domain',
    description: 'Check the registrar and expiration date when available.',
    question: 'When was example.com registered?',
    call: 'domain_lookup("example.com")',
    rows: [
      { name: 'example.com', result: 'registered' },
      { name: 'created', result: '1995-08-14' },
      { name: 'expires', result: '2027-08-13' },
    ],
  },
  {
    tool: '03 · npm + pypi',
    title: 'Check package names',
    description: 'Look for existing packages before you publish.',
    question: 'Does "Quill_Stack" exist on npm or PyPI?',
    call: 'npm_lookup("quill_stack") + pypi_lookup("Quill_Stack")',
    rows: [
      { name: 'npm/quill_stack', result: 'not_found', source: 'npm' },
      { name: 'pypi name', result: 'quill-stack' },
      { name: 'pypi/quill-stack', result: 'not_found', source: 'pypi' },
    ],
  },
];
