// The site's own lint rules (scripts/lint/site-rules.ts) on snippets: the linter's plugin interface is young, and a rule
// that stopped matching would look like clean code.

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vitest';
import plugin from '../scripts/lint/site-rules.ts';

type Rule = Parameters<RuleTester['run']>[1];

RuleTester.describe = describe;
RuleTester.it = it;
/** The rules type only the part of a node they read, so the tester's full node type does not fit them. */
const rule = (name: keyof typeof plugin.rules): Rule => plugin.rules[name] as unknown as Rule;
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });

tester.run('no-page-keys', rule('no-page-keys'), {
  valid: [
    "sheet.addEventListener('keydown', close);",
    "window.addEventListener('blur', release);",
    "this.body.addEventListener('keydown', move);",
  ],
  invalid: [
    "window.addEventListener('keydown', act);",
    "document.addEventListener('keyup', act);",
    "document.body.addEventListener('keydown', act);",
    "addEventListener('keydown', act);",
    'window.onkeydown = act;',
  ].map((code) => ({ code, errors: 1 })),
});

tester.run('no-address-write', rule('no-address-write'), {
  valid: ['const route = parseRoute(location.hash);', 'if (win.location.hash === hash) stay();', "url.hash = '#a';", "const plain = location.hash.replace('#', '');", 'location.reload();', "router.replace(location.hash);"],
  invalid: ["location.hash = '#/engines';", 'win.location.hash = href;', "win().location['hash'] = href;", "(win as Page).location!.hash = '#a';", "location.href = '#a';", "window.location.replace('#a');", "location.assign('#a');"].map((code) => ({ code, errors: 1 })),
});
