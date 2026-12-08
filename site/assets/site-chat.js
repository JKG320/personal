const suggestions = [
  'What is REV 000?',
  'How do I explore the archive?',
  'What projects are here?',
  'Who made this site?',
];

const bubbleIcon = `
  <svg class="site-chat-icon site-chat-bubble-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20.5 13.5a4.5 4.5 0 0 1-4.5 4.5H10l-4.5 3v-3.7a4.5 4.5 0 0 1-2-3.8v-5A4.5 4.5 0 0 1 8 4h8a4.5 4.5 0 0 1 4.5 4.5z"
      stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
    <g fill="currentColor">
      <circle cx="8.5" cy="11" r=".85" />
      <circle cx="12" cy="11" r=".85" />
      <circle cx="15.5" cy="11" r=".85" />
    </g>
  </svg>`;
const closeIcon = `
  <svg class="site-chat-icon site-chat-close-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
  </svg>`;

const widget = document.createElement('div');
widget.className = 'site-chat';
widget.innerHTML = `
  <button class="site-chat-launcher" type="button" aria-label="Open site chat"
      aria-expanded="false" aria-controls="site-chat-panel">
    ${bubbleIcon}
    ${closeIcon}
  </button>
  <section id="site-chat-panel" class="site-chat-panel" role="dialog"
      aria-labelledby="site-chat-title" hidden>
    <header class="site-chat-header">
      <h2 id="site-chat-title" tabindex="-1">Ask the archive</h2>
      <button class="site-chat-close" type="button" aria-label="Close site chat">${closeIcon}</button>
    </header>
    <div class="site-chat-thread" tabindex="0" role="region" aria-label="Chat transcript">
      <div class="site-chat-intro">
        <span class="site-chat-welcome-icon" aria-hidden="true">${bubbleIcon}</span>
        <h3>Ask about REV 000</h3>
        <p>Ask about a project, the cards, or how to get around the site.</p>
        <div class="site-chat-suggestions" aria-label="Suggested questions"></div>
      </div>
      <div class="site-chat-log" role="log" aria-label="Messages" aria-relevant="additions"></div>
    </div>
    <p class="site-chat-status" role="status"></p>
    <form class="site-chat-form">
      <div class="site-chat-composer">
        <textarea aria-label="Your question" aria-describedby="site-chat-privacy"
            name="question" placeholder="Ask about REV 000…" rows="2" maxlength="800" required></textarea>
        <button class="site-chat-send" type="submit" aria-label="Send question"
            title="Send question" disabled>
          <svg class="site-chat-icon site-chat-send-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" stroke-width="1.7"
              stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
      <p id="site-chat-privacy">Messages may be sent to OpenAI. Avoid sharing personal information.</p>
    </form>
  </section>
`;

const launcher = widget.querySelector('.site-chat-launcher');
const panel = widget.querySelector('.site-chat-panel');
const heading = widget.querySelector('#site-chat-title');
const close = widget.querySelector('.site-chat-close');
const thread = widget.querySelector('.site-chat-thread');
const log = widget.querySelector('.site-chat-log');
const status = widget.querySelector('.site-chat-status');
const form = widget.querySelector('form');
const input = widget.querySelector('textarea');
const send = widget.querySelector('.site-chat-send');
const intro = widget.querySelector('.site-chat-intro');
const suggestionList = widget.querySelector('.site-chat-suggestions');

const conversation = [];
const linkHosts = new Set(['rev000.com', 'www.rev000.com', 'julesgates.com', 'www.julesgates.com']);
const encoder = new TextEncoder();
let pending = false;

function updateViewport() {
  const viewport = window.visualViewport;
  if (!viewport || panel.hidden) return;
  widget.style.setProperty('--chat-window-height', `${viewport.height}px`);
  const keyboardInset = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
  widget.style.setProperty('--chat-keyboard', `${keyboardInset}px`);
}

function setOpen(open) {
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  launcher.setAttribute('aria-label', open ? 'Collapse site chat' : 'Open site chat');
  updateViewport();
  if (open) {
    const firstFocus = matchMedia('(pointer: coarse)').matches ? heading : input;
    firstFocus.focus({preventScroll: true});
    scrollToLatest();
  } else {
    widget.style.removeProperty('--chat-keyboard');
    launcher.focus({preventScroll: true});
  }
}

function updateComposer() {
  send.disabled = pending || !input.value.trim();
}

function scrollToLatest() {
  thread.scrollTop = thread.scrollHeight;
}

function appendAnswer(content, text) {
  const markup = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https:\/\/[^()\s]+)\)/g;
  let offset = 0;
  for (const match of text.matchAll(markup)) {
    const [token, emphasis, label, address] = match;
    content.append(document.createTextNode(text.slice(offset, match.index)));
    if (emphasis) {
      const bold = document.createElement('strong');
      bold.textContent = emphasis;
      content.append(bold);
    } else {
      let url;
      try {
        url = new URL(address);
      } catch {
        // Leave malformed Markdown links as plain text.
      }
      if (url?.protocol === 'https:' && linkHosts.has(url.hostname) && !url.username && !url.password && !url.port) {
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = label;
        content.append(link);
      } else {
        content.append(document.createTextNode(label + ' (' + address + ')'));
      }
    }
    offset = match.index + token.length;
  }
  content.append(document.createTextNode(text.slice(offset)));
}

function appendMessage(role, text, mode) {
  const row = document.createElement('div');
  row.className = `site-chat-message site-chat-message-${role}`;
  const author = document.createElement('span');
  author.className = 'site-chat-author';
  author.textContent = role === 'user' ? 'You' : mode === 'ai' ? 'AI assistant' : 'Site guide';
  const content = document.createElement('p');
  if (role === 'assistant') appendAnswer(content, text);
  else content.textContent = text;
  row.append(author, content);
  log.append(row);
  scrollToLatest();
}

function requestBody(question) {
  let history = conversation.slice(-8);
  let body = JSON.stringify({question, history});
  while (history.length && encoder.encode(body).length > 16_000) {
    history = history.slice(2);
    body = JSON.stringify({question, history});
  }
  return body;
}

async function ask(question) {
  if (pending || !question) return;
  const activeElement = document.activeElement;
  if (suggestionList.contains(activeElement)) {
    const nextFocus = matchMedia('(pointer: coarse)').matches ? heading : input;
    nextFocus.focus({preventScroll: true});
  } else if (activeElement === send) {
    input.focus({preventScroll: true});
  }
  const submittedFromComposer = input.value.trim() === question;
  pending = true;
  if (submittedFromComposer) input.value = '';
  updateComposer();
  status.textContent = 'Looking through the archive…';
  status.classList.remove('is-error');
  intro.hidden = true;
  appendMessage('user', question);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35_000);
  try {
    const response = await fetch('/api/ask-site', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: requestBody(question),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || typeof payload?.answer !== 'string' || !payload.answer.trim()) {
      throw new Error(typeof payload?.error === 'string' ? payload.error : 'The archive could not answer. Try again in a moment.');
    }
    const answer = payload.answer.trim();
    appendMessage('assistant', answer, payload.mode);
    conversation.push({role: 'user', content: question}, {role: 'assistant', content: answer.slice(0, 1200)});
    if (conversation.length > 8) conversation.splice(0, conversation.length - 8);
    status.textContent = typeof payload.notice === 'string' ? payload.notice : '';
  } catch (error) {
    status.classList.add('is-error');
    if (controller.signal.aborted) {
      status.textContent = 'The archive took too long to answer. Try sending again.';
    } else if (error instanceof TypeError) {
      status.textContent = 'Could not reach the archive. Check your connection and try again.';
    } else {
      status.textContent = error.message;
    }
    if (!input.value.trim()) input.value = question;
  } finally {
    window.clearTimeout(timeout);
    pending = false;
    updateComposer();
  }
}

for (const question of suggestions) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = question;
  button.addEventListener('click', () => {
    if (!pending) ask(question);
  });
  suggestionList.append(button);
}

launcher.addEventListener('click', () => setOpen(panel.hidden));
close.addEventListener('click', () => setOpen(false));
input.addEventListener('input', updateComposer);
form.addEventListener('submit', event => {
  event.preventDefault();
  ask(input.value.trim());
});
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    if (!send.disabled) form.requestSubmit();
  }
});
widget.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.stopPropagation();
  }
});
window.visualViewport?.addEventListener('resize', updateViewport);
window.visualViewport?.addEventListener('scroll', updateViewport);

document.body.append(widget);
