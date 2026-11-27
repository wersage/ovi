const { spawn } = require('node:child_process');
const path = require('node:path');
const lan = process.argv.includes('--lan');
const children = [
  spawn(process.execPath, [path.join(__dirname, 'server/cms.cjs')], {
    stdio: 'inherit',
    cwd: __dirname,
    env: { ...process.env, CMS_PORT: '4302' }
  }),
  spawn(
    process.execPath,
    [
      path.join(__dirname, 'node_modules/@angular/cli/bin/ng.js'),
      'serve',
      '--host',
      // `node start.cjs --lan` opens the site to the devices of the same Wi-Fi (a phone); without it only this computer
      lan ? '0.0.0.0' : '127.0.0.1',
      '--port',
      '4202'
    ],
    { stdio: 'inherit', cwd: __dirname }
  )
];
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  children.forEach(child => child.kill());
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach(child => child.on('exit', () => stop()));
