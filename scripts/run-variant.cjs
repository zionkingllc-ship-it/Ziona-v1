const { spawn } = require('node:child_process');
const path = require('node:path');
const profiles = require('../eas.json').build;

const [variant, platform, ...rest] = process.argv.slice(2);
const profileName = { development: 'development', staging: 'preview', production: 'production' }[variant];
if (!profileName) throw new Error('Expected development, staging, or production');
if (!['ios', 'android'].includes(platform)) throw new Error('Expected ios or android');
const expoCli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin', 'cli');
const child = spawn(process.execPath, [expoCli, `run:${platform}`, ...rest], {
  stdio: 'inherit',
  env: { ...process.env, ...profiles[profileName].env, APP_VARIANT: variant },
});
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
