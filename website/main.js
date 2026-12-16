import license from '../LICENSE?raw';

const menu = document.querySelector('.menu');
const links = document.querySelector('#links');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  links.classList.toggle('open', open);
}

menu.addEventListener('click', () => setMenu(!links.classList.contains('open')));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});

document.querySelector('#license pre').textContent = license.replace(/^MIT License\s*/, '');
for (const button of document.querySelectorAll('[data-dialog]')) {
  const dialog = document.getElementById(button.dataset.dialog);
  button.addEventListener('click', event => {
    event.preventDefault();
    dialog.showModal();
  });
}

const endpoint = import.meta.env.MCP_URL;
const pending = 'Public MCP URL pending';
const setupPrompt = `Configure OpenNames as "opennames" using remote MCP over Streamable HTTP (${endpoint || pending}) with no authentication. Preserve existing MCP settings. Reuse a matching entry and ask before changing a different URL. Verify by listing all six tools and calling domain_lookup for example.com. Report the result or any error.`;
for (const field of document.querySelectorAll('[data-endpoint]')) {
  field.textContent = endpoint || pending;
}
document.querySelector('[data-preview]').hidden = Boolean(endpoint);

const copyTimers = new Map();
function resetCopy(button) {
  clearTimeout(copyTimers.get(button));
  button.querySelector('span').textContent = 'Copy';
}

for (const button of document.querySelectorAll('.copy')) {
  button.disabled = !endpoint;
  button.addEventListener('click', async () => {
    const code = button.parentElement.querySelector('code');
    const value = code.textContent;
    const label = button.querySelector('span');
    resetCopy(button);
    try {
      await navigator.clipboard.writeText(value);
      if (code.textContent !== value) return;
      label.textContent = 'Copied';
    } catch {
      if (code.textContent !== value) return;
      window.getSelection().selectAllChildren(code);
      label.textContent = 'Copy manually';
    }
    copyTimers.set(button, setTimeout(() => resetCopy(button), 1800));
  });
}

const tabs = [...document.querySelectorAll('#connect [role=tab]')];
const panel = document.querySelector('#connection');
function selectTab(tab) {
  for (const choice of tabs) {
    choice.setAttribute('aria-selected', String(choice === tab));
    choice.tabIndex = choice === tab ? 0 : -1;
  }
  const prompt = tab.id === 'prompt';
  panel.setAttribute('aria-labelledby', tab.id);
  panel.querySelector('code').textContent = prompt ? setupPrompt : endpoint || pending;
  resetCopy(panel.querySelector('.copy'));
  if (endpoint) {
    document.querySelector('.hint').textContent = prompt
      ? 'Copy and paste into your coding agent.'
      : 'Add this URL to your app as a Streamable HTTP server.';
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    const other = tabs.find(choice => choice !== tab);
    const next = { ArrowLeft: other, ArrowRight: other, Home: tabs[0], End: tabs[1] }[event.key];
    if (!next) return;
    event.preventDefault();
    next.focus();
    selectTab(next);
  });
}
selectTab(tabs[0]);

// The agent session illustrates the response format with fixed example data.
const examples = [
  {
    question: 'Can I use "QuillStack" for a new project?',
    call: 'name_check("quillstack")',
    rows: [['quillstack.com', 'registered'], ['npm/quillstack', 'not_found'], ['pypi/quillstack', 'not_found']],
  },
  {
    question: 'When was example.com registered?',
    call: 'domain_lookup("example.com")',
    rows: [['example.com', 'registered'], ['created', '1995-08-14'], ['expires', '2027-08-13']],
  },
  {
    question: 'Does "Quill_Stack" exist on npm or PyPI?',
    call: 'npm_lookup("quill_stack") + pypi_lookup("Quill_Stack")',
    rows: [['npm/quill_stack', 'not_found', 'npm'], ['pypi name', 'quill-stack'], ['pypi/quill-stack', 'not_found', 'pypi']],
  },
];

const choices = [...document.querySelectorAll('.examples button')];
const results = document.querySelector('.results');
const session = document.querySelector('.session-body');
const question = session.querySelector('.question');
const used = session.querySelector('.used');
const autoplay = document.querySelector('#autoplay');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let selected = 2;
let timer;
let inView = false;
let paused = false;

function showAnswer(index, animate) {
  const [, result, source] = examples[selected].rows[index];
  const row = results.children[index];
  const value = row.querySelector('span');
  if (source) {
    const registry = document.createElement('small');
    registry.textContent = source;
    value.before(registry);
  }
  value.textContent = result;
  value.className = result === 'not_found' ? 'dot missing' : '';
  if (animate) value.classList.add('answer');
}

function renderRows() {
  const rows = examples[selected].rows.map(([name]) => {
    const row = document.createElement('li');
    row.textContent = name;
    const value = document.createElement('span');
    value.textContent = 'checking';
    value.className = 'checking';
    row.append(value);
    return row;
  });
  results.replaceChildren(...rows);
}

// A single timer owns both the result sequence and the next example.
function playExample(index, manual = false) {
  clearTimeout(timer);
  session.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  selected = index;
  const example = examples[index];
  const cycle = inView && !document.hidden && !paused && !reducedMotion.matches;
  choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  results.setAttribute('aria-live', manual ? 'polite' : 'off');
  question.textContent = example.question;
  used.querySelector('code').textContent = example.call;
  renderRows();
  if (!cycle && !manual) {
    example.rows.forEach((_, i) => showAnswer(i, false));
    return;
  }

  if (!reducedMotion.matches) {
    [question, used, results].forEach((element, i) => {
      element.animate(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 300, delay: i * 320, easing: 'ease-out', fill: 'backwards' },
      );
    });
  }

  let next = 0;
  function revealNext() {
    showAnswer(next++, true);
    if (next < example.rows.length) {
      timer = setTimeout(revealNext, 600);
    } else if (cycle) {
      timer = setTimeout(() => playExample((selected + 1) % examples.length), 3400);
    }
  }
  timer = setTimeout(revealNext, reducedMotion.matches ? 250 : 1200);
}

autoplay.addEventListener('click', () => {
  paused = !paused;
  autoplay.title = paused ? 'Play demo' : 'Pause demo';
  autoplay.setAttribute('aria-label', autoplay.title);
  autoplay.querySelector('path').setAttribute('d', paused ? 'M7 4l12 8-12 8Z' : 'M8 5v14m8-14v14');
  playExample(selected);
});
choices.forEach((button, i) => button.addEventListener('click', () => playExample(i, true)));
document.querySelector('#replay').addEventListener('click', () => playExample(selected, true));
document.addEventListener('visibilitychange', () => playExample(selected));
reducedMotion.addEventListener('change', () => playExample(selected));

const preview = new IntersectionObserver(entries => {
  const visible = entries.at(-1).intersectionRatio >= 0.4;
  if (visible === inView) return;
  inView = visible;
  playExample(selected);
}, { threshold: 0.4 });
playExample(selected);
preview.observe(session);
