#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo '请先安装 Node.js 22 或更高版本，再重新打开。'
  read -r '?按回车退出'
  exit 1
fi
if [[ ! -f .env ]]; then
  cp .env.example .env
  echo '已创建 .env；请填写自己的 DeepSeek 密钥后重启。'
fi
echo '启动后请打开 http://127.0.0.1:4318/'
node server.mjs
read -r '?按回车退出'
