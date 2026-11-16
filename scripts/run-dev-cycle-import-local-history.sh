#!/bin/sh
# 显式人工导入本仓库已落盘的真实提交与验证文档到隔离临时库，再读回导出 JSON。
# 不是自动采集，不跑会污染该库的示例数据，不写入真实业务库，不读取项目 .env。
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
PG_BIN="/usr/local/opt/postgresql@16/bin"
if [ ! -x "$PG_BIN/initdb" ]; then
  echo "未找到本机 PostgreSQL 16 工具，无法做隔离导入。" >&2
  exit 2
fi

# Prefer the caller's Node, then common nvm locations, then PATH.
NODE_BIN="$(command -v node 2>/dev/null || true)"
if [ -z "$NODE_BIN" ]; then
  for candidate in \
    "$HOME/.nvm/versions/node/v22.22.1/bin" \
    /usr/local/bin \
    /opt/homebrew/bin
  do
    if [ -x "$candidate/node" ]; then
      NODE_BIN="$candidate/node"
      break
    fi
  done
fi
if [ -z "$NODE_BIN" ]; then
  echo "未找到 node，无法导入。" >&2
  exit 2
fi
NODE_DIR="$(CDPATH= cd -- "$(dirname -- "$NODE_BIN")" && pwd)"

export PATH="$NODE_DIR:$PG_BIN:/usr/bin:/bin"
PORT="${CLAWNOTE_DEV_CYCLE_ISO_PORT:-55511}"
DATADIR="$ROOT/.tmp/dev-cycle-iso-pg"
LOG="$DATADIR/pg.log"
MARKER="$DATADIR/CLAWNOTE_DEV_CYCLE_ISO"
URL="postgresql://clawnote_iso@127.0.0.1:${PORT}/clawnote_dev_cycle_iso"
EXPORT_DIR="$ROOT/.tmp/dev-cycle-real-export"
EXPORT_PATH="${CLAWNOTE_DEV_CYCLE_EXPORT_PATH:-$EXPORT_DIR/dev-cycles-imported.json}"

case "$PORT" in
  5432|55486|55487|55488|32182)
    echo "端口 $PORT 可能指向已有业务库，已拒绝。" >&2
    exit 3
    ;;
esac

mkdir -p "$ROOT/.tmp" "$EXPORT_DIR"
if [ -d "$DATADIR" ]; then
  if [ ! -f "$MARKER" ]; then
    echo "目录 $DATADIR 不是本脚本创建的隔离库，拒绝覆盖。" >&2
    exit 3
  fi
  if "$PG_BIN/pg_ctl" -D "$DATADIR" status >/dev/null 2>&1; then
    "$PG_BIN/pg_ctl" -D "$DATADIR" -m fast stop >/dev/null 2>&1 || true
  fi
  rm -rf "$DATADIR"
fi

"$PG_BIN/initdb" -D "$DATADIR" --username=clawnote_iso --auth-local=trust --auth-host=trust --encoding=UTF8 --locale=C --no-instructions >/dev/null
printf "CLAWNOTE_DEV_CYCLE_ISO=1\n" > "$MARKER"
{
  echo "listen_addresses = '127.0.0.1'"
  echo "port = $PORT"
  echo "unix_socket_directories = '$DATADIR'"
} >> "$DATADIR/postgresql.conf"

"$PG_BIN/pg_ctl" -D "$DATADIR" -l "$LOG" -o "-p $PORT -h 127.0.0.1 -k $DATADIR" start >/dev/null
cleanup() {
  "$PG_BIN/pg_ctl" -D "$DATADIR" -m fast stop >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

for _ in 1 2 3 4 5 6 7 8 9 10; do
  if "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PORT" -U clawnote_iso >/dev/null 2>&1; then
    break
  fi
  sleep 0.3
done

"$PG_BIN/createdb" -h 127.0.0.1 -p "$PORT" -U clawnote_iso clawnote_dev_cycle_iso

unset PRISMA_DATABASE_URL PGPASSWORD PGHOST PGPORT PGDATABASE PGUSER 2>/dev/null || true
# Do not load a project .env
cd "$ROOT"
export CLAWNOTE_DEV_CYCLE_ISOLATED_DB=1
export DATABASE_URL="$URL"
export CLAWNOTE_DEV_CYCLE_EXPORT_PATH="$EXPORT_PATH"
case "$DATABASE_URL" in
  "postgresql://clawnote_iso@127.0.0.1:${PORT}/clawnote_dev_cycle_iso") ;;
  *)
    echo "隔离库地址校验失败，已拒绝。" >&2
    exit 3
    ;;
esac

node --input-type=module -e 'import { assertIsolatedDevCycleDatabaseUrl } from "./src/lib/dev-cycle/isolated-guard.ts"; assertIsolatedDevCycleDatabaseUrl(process.env.DATABASE_URL);'

npx prisma db push --schema prisma/schema.prisma --skip-generate

node scripts/dev-cycle-import-local-history.mjs
