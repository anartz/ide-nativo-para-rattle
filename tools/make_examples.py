#!/usr/bin/env python3
"""Regenera examples/examples.json a partir de una copia del repositorio de Rattle.

Uso:  python3 tools/make_examples.py RUTA/AL/REPOSITORIO/rattle

Los archivos se copian sin cambios, con sus cabeceras de copyright (Apache License 2.0).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'examples', 'examples.json')

# (carpeta en el IDE, carpeta en rattle/tests, archivos)
PICKS = [
    ('contratos', 'programs/separate/a', ['BUILD.bazel', 'src/lib.rt', 'specs/Lib.antt', 'proofs/Lib.antt']),
    ('hola', 'programs/hello', ['BUILD.bazel', 'src/main.rt']),
    ('banco', 'first_programs/bank', ['BUILD.bazel', 'src/main.rt']),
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
        'notice': 'Copyright 2026 Anthropic PBC. Archivos tomados sin cambios de https://github.com/anthropics/rattle (Apache License 2.0).',
        'files': files,
    }
    # Cada < va escapado para que el JSON se pueda incrustar en una página sin riesgo.
    text = json.dumps(doc, ensure_ascii=False, indent=1).replace('<', '\\u003c')
    with open(OUT, 'w', encoding='utf8') as handle:
        handle.write(text)
    print(f'{OUT}: {len(text)} bytes, {len(files)} archivos')


if __name__ == '__main__':
    main()
