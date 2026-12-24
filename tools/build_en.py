#!/usr/bin/env python3
"""Builds the English edition in en/ from the Spanish original, which stays untouched.

    python3 tools/build_en.py           writes en/
    python3 tools/build_en.py --check   writes nothing; fails if en/ is out of date

The Spanish files are the source. For each one, the substring pairs of tools/en_edition/pairs.py
are applied first (comments, HTML text, special cases), then every JavaScript string literal found
in tools/en_edition/strings.json is replaced by its English text. The build fails when a pair no
longer matches its source, when a translation is never used, or when Spanish text is left over,
so the two editions cannot drift apart silently.

Hand-written English files (en/README.md, en/examples/NOTICE.md) are not generated: they are only
checked to exist.
"""
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EN = os.path.join(ROOT, 'en')
sys.path.insert(0, os.path.join(HERE, 'en_edition'))
from jslits import literals  # noqa: E402
from pairs import PAIRS  # noqa: E402

STRINGS = json.load(open(os.path.join(HERE, 'en_edition', 'strings.json'), encoding='utf8'))
EXAMPLE_FOLDERS = {'contratos': 'contracts', 'hola': 'hello', 'banco': 'bank'}
EXAMPLES_NOTICE = 'Copyright 2026 Anthropic PBC. Files taken unchanged from https://github.com/anthropics/rattle (Apache License 2.0).'
HAND_WRITTEN = ['README.md', 'examples/NOTICE.md', 'docs/screenshot.png']
COPIED = ['examples/LICENSE-APACHE-2.0', 'tests/package-lock.json', 'tests/fixtures/ws/demo/proofs/.gitkeep']

# Text that is Spanish beyond doubt: its own letters and marks, or two or more function words
# that English does not share (so "no", "a", "o", "y" and "si" are left out on purpose).
SPANISH_MARKS = re.compile(r'[áéíóúñÁÉÍÓÚÑ¿¡]')
SPANISH_WORDS = re.compile(r'(?<![\w-])(el|la|los|las|del|una|que|con|sin|por|para|se|es|al|su|este|esta|son|lo|pero|un|de|en)(?![\w-])', re.I)
# Literals that keep such characters on purpose.
ALLOWED = ('áéí ≡ λ',)

problems = []
used_global = set()
used_local = set()


def sources():
    out = ['index.html', 'css/app.css', 'tools/make_examples.py', 'tests/package.json']
    out += sorted('js/' + name for name in os.listdir(os.path.join(ROOT, 'js')) if name.endswith('.js'))
    out += sorted('tests/' + name for name in os.listdir(os.path.join(ROOT, 'tests')) if name.endswith('.mjs'))
    for base, _dirs, names in os.walk(os.path.join(ROOT, 'tests', 'fixtures')):
        for name in sorted(names):
            rel = os.path.relpath(os.path.join(base, name), ROOT).replace(os.sep, '/')
            if rel not in COPIED:
                out.append(rel)
    return out


def apply_pairs(path, text):
    for entry in PAIRS.get(path, []):
        old, new = entry[0], entry[1]
        want = entry[2] if len(entry) > 2 else 1
        have = text.count(old)
        if have != want:
            problems.append(f'{path}: pair expected {want} time(s), found {have}: {old[:80]!r}')
            continue
        text = text.replace(old, new)
    return text


def quoted(text, quote):
    """The English text as it must be written between `quote`s: bare delimiters get escaped."""
    if quote == '`':
        return text
    out, i = [], 0
    while i < len(text):
        if text[i] == '\\':
            out.append(text[i:i + 2])
            i += 2
            continue
        out.append('\\' + quote if text[i] == quote else text[i])
        i += 1
    return ''.join(out)


def translate_literals(path, text):
    local = STRINGS['local'].get(path, {})
    out, at = [], 0
    for start, end, quote, inner in literals(text):
        if inner in local:
            english = local[inner]
            used_local.add((path, inner))
        elif inner in STRINGS['global']:
            english = STRINGS['global'][inner]
            used_global.add(inner)
        else:
            continue
        out.append(text[at:start])
        out.append(quoted(english, quote))
        at = end
    out.append(text[at:])
    return ''.join(out)


def looks_spanish(text):
    if any(allowed in text for allowed in ALLOWED):
        return False
    plain = re.sub(r'\$\{[^{}]*\}', ' ', text)
    return bool(SPANISH_MARKS.search(plain)) or len(SPANISH_WORDS.findall(plain)) >= 2


def leftovers(path, text):
    """Reports Spanish that survived: in string literals and in comments."""
    if path.endswith(('.js', '.mjs')):
        for start, _end, _quote, inner in literals(text):
            if looks_spanish(inner):
                problems.append(f'{path}:{text.count(chr(10), 0, start) + 1}: untranslated string: {inner[:90]!r}')
        without = list(text)
        for start, end, _quote, _inner in literals(text):
            for k in range(start, end):
                if without[k] != '\n':
                    without[k] = ' '
        for number, line in enumerate(''.join(without).split('\n'), 1):
            comment = re.search(r'(//|/\*|^\s*\*)(.*)$', line)
            if comment and looks_spanish(comment.group(2)):
                problems.append(f'{path}:{number}: untranslated comment: {comment.group(2).strip()[:90]!r}')
    else:
        for number, line in enumerate(text.split('\n'), 1):
            if looks_spanish(line):
                problems.append(f'{path}:{number}: untranslated text: {line.strip()[:90]!r}')


def examples():
    doc = json.load(open(os.path.join(ROOT, 'examples', 'examples.json'), encoding='utf8'))
    for item in doc['files']:
        folder, _, rest = item['path'].partition('/')
        item['path'] = f'{EXAMPLE_FOLDERS.get(folder, folder)}/{rest}'
    doc['notice'] = EXAMPLES_NOTICE
    return json.dumps(doc, ensure_ascii=False, indent=1).replace('<', '\\u003c')


def build():
    out = {}
    for path in sources():
        text = open(os.path.join(ROOT, path), encoding='utf8').read()
        text = apply_pairs(path, text)
        if path.endswith(('.js', '.mjs')):
            text = translate_literals(path, text)
        leftovers(path, text)
        out[path] = text
    out['examples/examples.json'] = examples()
    for key in STRINGS['global']:
        if key not in used_global:
            problems.append(f'strings.json: global translation never used: {key[:80]!r}')
    for path, table in STRINGS['local'].items():
        for key in table:
            if (path, key) not in used_local:
                problems.append(f'strings.json: local translation never used in {path}: {key!r}')
    for path in PAIRS:
        if path not in out:
            problems.append(f'pairs.py: no such source file: {path}')
    return out


def main():
    check = '--check' in sys.argv[1:]
    out = build()
    for path in HAND_WRITTEN:
        if not os.path.exists(os.path.join(EN, path)):
            problems.append(f'en/{path}: missing (this one is written by hand)')
    if problems:
        print('\n'.join(problems))
        sys.exit(f'{len(problems)} problem(s): the English edition was not written')
    stale = []
    for path, text in out.items():
        target = os.path.join(EN, path)
        current = open(target, encoding='utf8').read() if os.path.exists(target) else None
        # A script that can be run in the original can be run in the copy too.
        runnable = os.access(os.path.join(ROOT, path), os.X_OK)
        if current == text and (not runnable or os.access(target, os.X_OK)):
            continue
        stale.append(path)
        if not check:
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, 'w', encoding='utf8') as handle:
                handle.write(text)
            if runnable:
                os.chmod(target, 0o755)
    for path in COPIED:
        source, target = os.path.join(ROOT, path), os.path.join(EN, path)
        same = os.path.exists(target) and open(source, 'rb').read() == open(target, 'rb').read()
        if not same:
            stale.append(path)
            if not check:
                os.makedirs(os.path.dirname(target), exist_ok=True)
                shutil.copyfile(source, target)
    if check and stale:
        print('\n'.join(f'en/{path}' for path in stale))
        sys.exit(f'{len(stale)} file(s) of en/ are out of date: run python3 tools/build_en.py')
    print(f'en/: {len(out) + len(COPIED)} files, {len(stale)} {"out of date" if check else "written"}')


if __name__ == '__main__':
    main()
