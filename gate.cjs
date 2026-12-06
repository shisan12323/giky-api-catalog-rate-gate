const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');

const fields = ['operation', 'resolution', 'duration', 'unit', 'revision'];
const units = ['image', 'second'];
const maxBytes = 10 * 1024 * 1024;

function usdMicros(value) {
  if (typeof value !== 'string' || !/^\d{1,9}(?:\.\d{1,6})?$/.test(value)) {
    throw new Error('A USD rate is missing or is not a nonnegative decimal with up to six decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'));
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function conditions(value) {
  if (value === undefined) return {};
  if (!isObject(value) || Object.values(value).some(item =>
    !['string', 'number', 'boolean'].includes(typeof item))) {
    throw new Error('Pricing conditions must use a flat when object of scalar values.');
  }
  return value;
}

function checkRate(catalog, modelSlug, selection, ceiling) {
  if (!isObject(selection) || Object.keys(selection).some(key => ![...fields, 'when'].includes(key)) ||
      typeof selection.operation !== 'string' || !selection.operation ||
      typeof selection.resolution !== 'string' || !selection.resolution ||
      !Number.isSafeInteger(selection.duration) || selection.duration < 0 ||
      !Number.isSafeInteger(selection.revision) || selection.revision < 0 ||
      !units.includes(selection.unit)) {
    throw new Error('Supply the exact operation, resolution, duration, unit, revision, and optional when object.');
  }
  const when = conditions(selection.when);
  const ceilingMicros = usdMicros(ceiling);
  if (!isObject(catalog) || catalog.currency !== 'USD' || !Array.isArray(catalog.models)) {
    throw new Error('The snapshot must contain a USD catalog with a models array.');
  }
  if (typeof modelSlug !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,200}$/.test(modelSlug)) {
    throw new Error('Supply an exact model slug.');
  }
  const models = catalog.models.filter(model => isObject(model) && model.slug === modelSlug);
  if (models.length !== 1 || !Array.isArray(models[0].prices)) {
    throw new Error('Expected one model with a prices array for the supplied slug.');
  }
  const matches = models[0].prices.filter(row => isObject(row) &&
    fields.every(key => row[key] === selection[key]) && isDeepStrictEqual(conditions(row.when), when));
  if (matches.length !== 1) {
    throw new Error('Expected exactly one price row matching the selection. Check the saved snapshot and conditions.');
  }
  const { amount, unit } = matches[0];
  if (usdMicros(amount) > ceilingMicros) {
    throw new Error(`Declared base rate ${amount} USD per ${unit} exceeds ${ceiling} USD per ${unit}.`);
  }
  return { amount, unit };
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The snapshot or selection is not valid JSON.');
  }
}

function readSnapshot(workspace, suppliedPath) {
  if (!suppliedPath || path.isAbsolute(suppliedPath)) {
    throw new Error('Supply a file path relative to the checked-out workspace.');
  }
  const root = fs.realpathSync(workspace);
  const file = fs.realpathSync(path.resolve(root, suppliedPath));
  const relative = path.relative(root, file);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('The snapshot must be a file inside the checked-out workspace.');
  }
  const info = fs.statSync(file);
  if (!info.isFile() || info.size > maxBytes) {
    throw new Error('The snapshot must be an ordinary file no larger than 10 MiB.');
  }
  return parse(fs.readFileSync(file, 'utf8'));
}

function run(env) {
  const catalog = readSnapshot(env.GITHUB_WORKSPACE, env.INPUT_SNAPSHOT);
  const result = checkRate(catalog, env.INPUT_MODEL, parse(env.INPUT_SELECTION), env['INPUT_CEILING-USD']);
  fs.appendFileSync(env.GITHUB_OUTPUT, `rate-usd=${result.amount}\nunit=${result.unit}\n`);
  process.stdout.write(`Catalog base rate accepted: ${result.amount} USD per ${result.unit}.\n`);
}

if (require.main === module) {
  try {
    run(process.env);
  } catch (error) {
    process.stderr.write(`${error.code ? 'Could not access the snapshot or workflow output file.' : error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { checkRate, readSnapshot };
