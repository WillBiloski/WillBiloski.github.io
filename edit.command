#!/usr/bin/env python3
"""Edit the website's text in content.md and watch the page change.

Double-click this file, or run it in a terminal. It opens the site in your
browser and copies your changes into index.html each time you save content.md.
Use  ./edit.command --once  to copy the changes and stop.

Each box in content.md starts with a name, such as top.intro. The same name is
on the matching element in index.html as data-text="top.intro".
"""
import hashlib
import html
import http.server
import json
import os
import re
import sys
import threading
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTENT, PAGE = ROOT / 'content.md', ROOT / 'index.html'
PORT = 8820

BOX = re.compile(r'^```([A-Za-z][\w-]*(?:\.[\w-]+)+)\s*$')
MARKED = re.compile(r'<(\w+)\b((?:[^>"]|"[^"]*")*?\sdata-text="([^"]+)"(?:[^>"]|"[^"]*")*)>(.*?)</\1>', re.S)
TAG = re.compile(r'<\w+(?:[^>"]|"[^"]*")*>')
LINK = re.compile(r'\[([^\]]+)\]\(([^)\s]+)\)')
CAN_BE_EMPTY = {'p', 'ul'}


def read_boxes(text):
    """Returns the boxes as {name: text}, plus a list of problems."""
    boxes, problems, name, lines, start = {}, [], None, [], 0
    for number, line in enumerate(text.splitlines(), 1):
        opening = BOX.match(line)
        if name is None:
            if opening:
                name, lines, start = opening.group(1), [], number
            continue
        if opening:
            return {}, [f'The box "{name}" on line {start} has no closing ``` line. Nothing was changed.']
        if line.strip() == '```':
            if name in boxes:
                problems.append(f'There are two boxes named "{name}". The first one is used.')
            else:
                boxes[name] = '\n'.join(lines).strip()
            name = None
        else:
            lines.append(line.rstrip())
    if name is not None:
        return {}, [f'The box "{name}" on line {start} has no closing ``` line. Nothing was changed.']
    return boxes, problems


def inline(text):
    """Turns box text into HTML: line breaks, **bold**, and [links](#projects/ski)."""
    out = html.escape(text, quote=False)
    out = LINK.sub(lambda m: '<a href="%s">%s</a>' % (m.group(2).replace('"', '%22'), m.group(1)), out)
    out = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', out)
    return out.replace('\n', '<br>')


def bullets(text, indent):
    items = []
    for line in text.split('\n'):
        if re.match(r'\s*[-*]\s+', line):
            items.append(re.sub(r'^\s*[-*]\s+', '', line))
        elif line.strip():
            if items:
                items[-1] += ' ' + line.strip()
            else:
                items.append(line.strip())
    if not items:
        return ''
    return ''.join(f'\n{indent}  <li>{inline(i)}</li>' for i in items) + f'\n{indent}'


def apply(page, boxes):
    """Returns the page with the text from the boxes, plus a list of problems."""
    problems, used = [], set()

    def fill(m):
        tag, attrs, name, old = m.groups()
        used.add(name)
        if name not in boxes:
            problems.append(f'The box "{name}" is missing, so that text was left as it was.')
            return m.group(0)
        text = boxes[name]
        if not text and tag not in CAN_BE_EMPTY:
            problems.append(f'The box "{name}" is empty. Titles, buttons, and links need some text, so it was left as it was.')
            return m.group(0)
        before = page[:m.start()]
        in_link = tag == 'a' or before.count('<a ') > before.count('</a>')
        if in_link and LINK.search(text):
            problems.append(f'The box "{name}" is already part of a link or bubble, so it can\'t hold another link. It was left as it was.')
            return m.group(0)
        if tag == 'ul':
            indent = re.search(r'[ \t]*$', before).group(0)
            new = bullets(text, indent)
        elif tag == 'title':
            new = html.escape(text.replace('\n', ' '), quote=False)
        else:
            new = inline(text)
        return m.group(0)[:len(m.group(0)) - len(old) - len(tag) - 3] + new + f'</{tag}>'

    result = MARKED.sub(fill, page)

    # Text that lives in attributes, such as picture descriptions: data-text-alt="{ski.picture}"
    def fill_attributes(m):
        tag = m.group(0)
        for attribute, pattern in re.findall(r'\sdata-text-([\w-]+)="([^"]*\{[^"]+)"', tag):
            names = re.findall(r'\{([^}]+)\}', pattern)
            used.update(names)
            missing = [n for n in names if not boxes.get(n)]
            if missing:
                problems.append(f'The box "{missing[0]}" is missing or empty, so that text was left as it was.')
                continue
            value = re.sub(r'\{([^}]+)\}', lambda k: boxes[k.group(1)].replace('\n', ' '), pattern)
            value = html.escape(value, quote=False).replace('"', '&quot;')
            tag = re.sub(r'(\s%s=")[^"]*(")' % re.escape(attribute), lambda k: k.group(1) + value + k.group(2), tag, count=1)
        return tag

    result = TAG.sub(fill_attributes, result)
    for name in boxes:
        if name not in used:
            problems.append(f'The box "{name}" doesn\'t match anything on the page. Was its name changed?')
    return result, list(dict.fromkeys(problems))


def sync():
    """Copies content.md into index.html. Returns (changed, problems)."""
    boxes, problems = read_boxes(CONTENT.read_text(encoding='utf-8'))
    if not boxes:
        return False, problems or ['content.md has no text boxes. Nothing was changed.']
    page = PAGE.read_text(encoding='utf-8')
    new, more = apply(page, boxes)
    if new != page:
        draft = PAGE.with_name('.index.html.tmp')
        draft.write_text(new, encoding='utf-8')
        os.replace(draft, PAGE)
    return new != page, problems + more


# Added to the page only while editing, never saved into index.html.
HELPER = r'''
<style>
  .edit-mark { outline: 3px solid #ffd166 !important; outline-offset: 6px; border-radius: 4px; }
  .edit-note { position: fixed; z-index: 2147483647; left: 50%; bottom: 1.2rem; transform: translateX(-50%); max-width: min(44rem, 92vw); padding: .7rem 1.1rem; border-radius: 10px; font: 600 15px/1.4 system-ui, sans-serif; color: #08282c; background: #ffd166; white-space: pre-line; margin: 0; border: 0; inset-block-start: auto; }
  .edit-note.bad { color: #fff; background: #a3180b; }
</style>
<script>
(() => {
  const key = new URLSearchParams(location.search).get('show');
  const named = (doc, k) => doc.querySelector(`[data-text="${k}"]`) || [...doc.querySelectorAll('*')].find((e) => [...e.attributes].some((a) => a.name.startsWith('data-text-') && a.value.includes(`{${k}}`)));
  let note = null, noteTimer = 0;
  const say = (text, bad) => {
    note?.remove(); clearTimeout(noteTimer); note = null; if (!text) return;
    note = Object.assign(document.createElement('div'), { className: 'edit-note' + (bad ? ' bad' : ''), textContent: text });
    // An open detail window covers the page, so the note goes inside it.
    (document.querySelector('dialog[open]') || document.body).append(note);
    if (!bad) noteTimer = setTimeout(() => say(''), 2600);
  };
  const target = key && named(document, key), sheet = target?.closest('dialog');
  if (key) history.replaceState(null, '', location.pathname + (sheet ? '#' + sheet.id : ''));
  addEventListener('load', () => setTimeout(() => {
    if (!key) return;
    if (!target) return say(`Nothing on the page is named "${key}".`, true);
    if (target.matches('.skip')) target.focus(); // It only appears for keyboard users.
    // The loader is normally gone by now, so bring it back for a look.
    const loader = target.closest('body > .loader');
    if (loader) {
      const root = document.documentElement, late = target.closest('.late');
      root.classList.add('loading'); if (late) late.hidden = false;
      setTimeout(() => { root.classList.remove('loading'); if (late) late.hidden = true; }, 5000);
    }
    const item = target.closest('.skillset li');
    if (item) document.querySelectorAll('.picks button')[[...item.parentNode.children].indexOf(item)].click();
    else if (target.getClientRects().length && !loader && !target.closest('.bar')) target.scrollIntoView({ block: 'center' });
    setTimeout(() => {
      if (!target.getClientRects().length || target.matches('head *, nav, .picks')) return say('This text isn\'t visible on the page itself.');
      target.classList.add('edit-mark'); setTimeout(() => target.classList.remove('edit-mark'), 3500);
    }, item ? 1600 : 250);
  }, 500));

  let version = null, trouble = '';
  async function update() {
    const next = new DOMParser().parseFromString(await (await fetch('/index.html?plain')).text(), 'text/html');
    const marked = (d) => [...d.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => a.name.startsWith('data-text')));
    const now = marked(document), then = marked(next);
    if (now.length !== then.length) return location.reload();
    now.forEach((e, i) => {
      if ('text' in e.dataset && e.innerHTML !== then[i].innerHTML) e.innerHTML = then[i].innerHTML;
      for (const a of then[i].attributes) if (then[i].hasAttribute('data-text-' + a.name) && e.getAttribute(a.name) !== a.value) e.setAttribute(a.name, a.value);
    });
    say('Updated');
  }
  setInterval(async () => {
    let s; try { s = await (await fetch('/__edit')).json(); } catch { if (trouble !== 'off') { trouble = 'off'; say('The editor has stopped. Open edit.command to start it again.', true); } return; }
    const problems = s.problems.join('\n');
    if (version && s.version !== version) await update();
    version = s.version;
    if (problems !== trouble) { trouble = problems; say(problems, true); }
  }, 600);
})();
</script>
'''

state = {'problems': []}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        path, _, query = self.path.partition('?')
        if path == '/__edit':
            version = hashlib.md5(PAGE.read_bytes()).hexdigest()
            return self.reply(json.dumps({'version': version, 'problems': state['problems']}), 'application/json')
        if path in ('/', '/index.html') and query != 'plain':
            return self.reply(PAGE.read_text(encoding='utf-8').replace('</body>', HELPER + '</body>'), 'text/html; charset=utf-8')
        return super().do_GET()

    def reply(self, text, kind):
        body = text.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        pass  # The browser closed a connection early.


def report(changed, problems):
    state['problems'] = problems
    if changed:
        print(time.strftime('%H:%M:%S'), 'Updated the page.')
    for p in problems:
        print('  Check this:', p)


def main():
    report(*sync())
    if '--once' in sys.argv:
        if not state['problems']:
            print('The page matches content.md.')
        return
    address = f'http://127.0.0.1:{PORT}/'
    try:
        server = Server(('127.0.0.1', PORT), Handler)
    except OSError:
        print(f'The editor is already running at {address}')
        webbrowser.open(address)
        return
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f'Your site is open at {address}')
    print('Edit content.md and save it. The page updates by itself.')
    print('Press Control-C or close this window to stop.')
    if '--quiet' not in sys.argv:
        webbrowser.open(address)
    seen = CONTENT.stat().st_mtime_ns
    try:
        while True:
            time.sleep(0.3)
            try:
                now = CONTENT.stat().st_mtime_ns
                if now != seen:
                    seen = now
                    report(*sync())
            except OSError:
                pass  # The file is being saved. Try again in a moment.
    except KeyboardInterrupt:
        print('\nStopped.')


if __name__ == '__main__':
    main()
