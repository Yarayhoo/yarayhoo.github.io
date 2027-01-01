/**
 * 下载官方云 SDK 的浏览器构建到 assets/vendor/workbuddy-cloud.global.js
 * 该文件不随仓库提交（离线部署时本地生成），运行：node scripts/fetch-sdk.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_DIR = path.join(ROOT, 'assets', 'vendor');
const DEST = path.join(VENDOR_DIR, 'workbuddy-cloud.global.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sdk-'));

try {
  console.log('正在获取 @tencent-ai/workbuddy-cloud-sdk@dev ...');
  const packed = execFileSync(
    'npm',
    ['pack', '@tencent-ai/workbuddy-cloud-sdk@dev', '--pack-destination', tmp, '--silent'],
    { encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'inherit'] }
  )
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .pop();

  if (!packed) throw new Error('npm pack 未返回文件名');
  // 在临时目录内用相对文件名解压，避免 Windows 下 tar 把盘符误认为远程主机
  execFileSync('tar', ['-xzf', packed, '-C', '.'], { cwd: tmp, stdio: 'ignore' });

  const source = path.join(tmp, 'package', 'lib', 'index.global.js');
  if (!fs.existsSync(source)) throw new Error('SDK 包中缺少 lib/index.global.js');

  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  fs.copyFileSync(source, DEST);
  console.log(`已写入：${path.relative(ROOT, DEST)}（${fs.statSync(DEST).size} 字节）`);
} catch (error) {
  console.error('获取 SDK 失败：', error.message || error);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
