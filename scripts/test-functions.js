const path = require('path');
const root = path.join(__dirname, '..');
const { evaluate } = require(path.join(root, 'packages/feel-core/dist/evaluator.js'));
const { parseExpression } = require(path.join(root, 'packages/feel-core/dist/parser.js'));

const casos = [
  ['contains(nombre, "Garcia")', { nombre: 'Juan Garcia' }],
  ['starts with(puesto, "Ger")', { puesto: 'Gerente de Ventas' }],
  ['ends with(email, ".mx")', { email: 'juan@empresa.com.mx' }],
  ['upper case(estado)', { estado: 'activo' }],
  ['string length(clave)', { clave: 'EMP001' }],
  ['sum([1000, 2000, 3000])', {}],
  ['count([10, 20, 30])', {}],
  ['min([500, 800, 300])', {}],
  ['max([500, 800, 300])', {}],
  ['mean([1000, 2000, 3000])', {}],
  ['substring("Empleado", 1, 3)', {}],
  ['list contains([1, 2, 3], 2)', {}],
  ['not(contains(nombre, "test"))', { nombre: 'Juan Garcia' }],
];

for (const [expr, ctx] of casos) {
  const r = evaluate(parseExpression(expr, Object.keys(ctx)), ctx);
  console.log(`${expr}  ->  ${r}`);
}
