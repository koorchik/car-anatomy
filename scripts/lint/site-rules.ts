// The site's own lint rules, loaded by oxlint.config.ts (jsPlugins): what CLAUDE.md asks of the address and the keys and
// no built-in rule can say, because it depends on an argument or on the side of an assignment.

/** As much of a syntax tree node as these rules read. */
interface Node {
  type: string;
  name?: string;
  value?: unknown;
  computed?: boolean;
  object?: Node;
  property?: Node;
  callee?: Node;
  arguments?: Node[];
  left?: Node;
  expression?: Node;
}

interface Context {
  report(problem: { node: Node; message: string }): void;
}

/** The last name of `a`, `x.a`, `x['a']`, through `x!.a` and `(x as Y).a`. */
function nameOf(node: Node | undefined): string | null {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name ?? null;
  if (node.type === 'MemberExpression') return node.computed && typeof node.property?.value === 'string' ? node.property.value : (node.property?.name ?? null);
  return node.expression ? nameOf(node.expression) : null;
}

const PAGE = new Set(['window', 'document', 'globalThis', 'self']);
/** The page itself: `window`, `document`, `document.body`, but not the `this.body` of a panel. */
const isPage = (node: Node | undefined): boolean =>
  (node?.type === 'Identifier' && PAGE.has(node.name!)) || (node?.type === 'MemberExpression' && ['body', 'documentElement', 'document'].includes(nameOf(node) ?? '') && isPage(node.object));
const KEYS = new Set(['keydown', 'keyup', 'keypress']);
const KEYS_MESSAGE = 'Keys of the page go through ctx.keys.bind (src/shell/keys.ts): a listener of its own would miss the help, the contexts and the tests.';

/** A page-wide key listener: `window.addEventListener('keydown', …)` or `window.onkeydown = …`. */
const noPageKeys = {
  create: (context: Context) => ({
    CallExpression(node: Node): void {
      const { callee } = node;
      if (nameOf(callee) !== 'addEventListener') return;
      const event = node.arguments?.[0]?.value;
      if ((callee?.type === 'Identifier' || isPage(callee?.object)) && typeof event === 'string' && KEYS.has(event)) context.report({ node, message: KEYS_MESSAGE });
    },
    AssignmentExpression(node: Node): void {
      const { left } = node;
      const handler = nameOf(left);
      if (left?.type === 'MemberExpression' && isPage(left.object) && handler?.startsWith('on') && KEYS.has(handler.slice(2))) context.report({ node, message: KEYS_MESSAGE });
    },
  }),
};

const ADDRESS_MESSAGE = 'Only the router writes the address (router.push, replace or swap in src/shell/router.ts): it keeps car= and ret=.';

/** A new address past the router: `location.hash = …`, `location.href = …`, `location.replace(…)`. Reading it is free. */
const noAddressWrite = {
  create: (context: Context) => ({
    AssignmentExpression(node: Node): void {
      const { left } = node;
      if (left?.type === 'MemberExpression' && ['hash', 'href'].includes(nameOf(left) ?? '') && nameOf(left.object) === 'location') context.report({ node, message: ADDRESS_MESSAGE });
    },
    CallExpression(node: Node): void {
      const { callee } = node;
      if (callee?.type === 'MemberExpression' && ['assign', 'replace'].includes(nameOf(callee) ?? '') && nameOf(callee.object) === 'location') context.report({ node, message: ADDRESS_MESSAGE });
    },
  }),
};

export default {
  meta: { name: 'site' },
  rules: { 'no-page-keys': noPageKeys, 'no-address-write': noAddressWrite },
};
