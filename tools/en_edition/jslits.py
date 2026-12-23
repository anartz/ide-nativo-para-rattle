"""Finds the string literals of a JavaScript source: '…', "…" and `…` (a template counts whole, placeholders included).

It skips comments and regular-expression literals, which is all the precision the English edition needs.
"""

# After one of these, a `/` starts a regular expression rather than a division.
REGEX_AFTER = set('(,=:[!&|?{};+-*%<>~^')
REGEX_KEYWORDS = ('return', 'typeof', 'case', 'in', 'of', 'do', 'else', 'void', 'delete', 'throw', 'new', 'yield', 'await')


def _regex_end(src, i):
    """`i` is at the opening `/` of a regular expression; returns the index just past it and its flags."""
    n = len(src)
    j, in_class = i + 1, False
    while j < n and src[j] != '\n':
        if src[j] == '\\':
            j += 2
            continue
        if src[j] == '[':
            in_class = True
        elif src[j] == ']':
            in_class = False
        elif src[j] == '/' and not in_class:
            break
        j += 1
    j += 1
    while j < n and src[j].isalpha():
        j += 1
    return j


def _template_end(src, i):
    """`i` is just past the opening backtick; returns the index of the closing one."""
    n = len(src)
    while i < n:
        c = src[i]
        if c == '\\':
            i += 2
        elif c == '`':
            return i
        elif c == '$' and src[i + 1:i + 2] == '{':
            depth, i, last = 1, i + 2, '('
            while i < n and depth:
                c = src[i]
                if c == '`':
                    i, last = _template_end(src, i + 1) + 1, ')'
                    continue
                if c in '\'"':
                    i, last = _quoted_end(src, i + 1, c) + 1, ')'
                    continue
                if c == '/' and last in REGEX_AFTER:
                    i, last = _regex_end(src, i), ')'
                    continue
                if c == '{':
                    depth += 1
                elif c == '}':
                    depth -= 1
                if not c.isspace():
                    last = c
                i += 1
        else:
            i += 1
    return n


def _quoted_end(src, i, quote):
    n = len(src)
    while i < n and src[i] != quote and src[i] != '\n':
        i += 2 if src[i] == '\\' else 1
    return i


def literals(src):
    """Yields (start, end, quote, inner): `src[start:end]` is the inner text, without its quotes."""
    out = []
    i, n = 0, len(src)
    last = ''       # last significant character
    word = ''       # last identifier or keyword
    while i < n:
        c = src[i]
        if c in ' \t\r\n':
            i += 1
            continue
        if c == '/' and src[i + 1:i + 2] == '/':
            end = src.find('\n', i)
            i = n if end < 0 else end
            continue
        if c == '/' and src[i + 1:i + 2] == '*':
            end = src.find('*/', i + 2)
            i = n if end < 0 else end + 2
            continue
        if c == '/' and (last == '' or last in REGEX_AFTER or word in REGEX_KEYWORDS):
            j = _regex_end(src, i)
            i, last, word = j, ')', ''
            continue
        if c in '\'"':
            end = _quoted_end(src, i + 1, c)
            out.append((i + 1, end, c, src[i + 1:end]))
            i, last, word = end + 1, ')', ''
            continue
        if c == '`':
            end = _template_end(src, i + 1)
            out.append((i + 1, end, c, src[i + 1:end]))
            i, last, word = end + 1, ')', ''
            continue
        if c.isalnum() or c in '_$':
            j = i
            while j < n and (src[j].isalnum() or src[j] in '_$'):
                j += 1
            word, last, i = src[i:j], 'a', j
            continue
        last, word = c, ''
        i += 1
    return out
