#!/usr/bin/env python3
"""Regenerates examples/examples.json from a checkout of Rattle's repository.

Usage:  python3 tools/make_examples.py PATH/TO/REPOSITORY/rattle

The files are copied unchanged, with their copyright headers (Apache License 2.0).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'examples', 'examples.json')

# (folder in the IDE, folder in rattle/tests, files)
PICKS = [
    ('contracts', 'programs/separate/a', ['BUILD.bazel', 'src/lib.rt', 'specs/Lib.antt', 'proofs/Lib.antt']),
    ('hello', 'programs/hello', ['BUILD.bazel', 'src/main.rt']),
    ('bank', 'first_programs/bank', ['BUILD.bazel', 'src/main.rt']),
    ('cat', 'programs/cat', ['BUILD.bazel', 'src/main.rt', 'specs/Lib.antt', 'proofs/Lib.antt',
                             'proofs/Invariants.antt', 'proofs/Guarantee.antt', 'proofs/Events.antt']),
]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    repo = sys.argv[1]
    tests = os.path.join(repo, 'rattle', 'tests')
    files = []
    for folder, source, names in PICKS:
        for name in names:
            with open(os.path.join(tests, source, name), encoding='utf8') as handle:
                files.append({'path': f'{folder}/{name}', 'origin': f'rattle/tests/{source}/{name}', 'text': handle.read()})
    with open(os.path.join(repo, 'rattle', 'docs', 'GUIDE.md'), encoding='utf8') as handle:
        files.append({'path': 'docs/GUIDE.md', 'origin': 'rattle/docs/GUIDE.md', 'text': handle.read()})
    doc = {
        'license': 'Apache-2.0',
        'notice': 'Copyright 2026 Anthropic PBC. Files taken unchanged from https://github.com/anthropics/rattle (Apache License 2.0).',
        'files': files,
    }
    # Every < is escaped so the JSON can be embedded in a page safely.
    text = json.dumps(doc, ensure_ascii=False, indent=1).replace('<', '\\u003c')
    with open(OUT, 'w', encoding='utf8') as handle:
        handle.write(text)
    print(f'{OUT}: {len(text)} bytes, {len(files)} files')


if __name__ == '__main__':
    main()
