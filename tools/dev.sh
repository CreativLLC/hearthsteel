#!/bin/bash
# Shared Vite dev server on http://127.0.0.1:5173 (one for all helpers).
# Usage: tools/dev.sh start|stop|status
#   start  : no-op if already running; waits until the port answers.
#   stop   : stops only the server this script started (pid file). Never use pkill/killall.
# Pid: shots/.dev.pid   Log: shots/dev.log
set -u
cd "$(dirname "$0")/.." || exit 1
mkdir -p shots
PID_FILE=shots/.dev.pid
LOG=shots/dev.log
URL=http://127.0.0.1:5173/

alive() { [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; }
answers() { curl -s -o /dev/null --max-time 2 "$URL"; }

case "${1:-status}" in
  start)
    if alive && answers; then echo "dev server already running (pid $(cat $PID_FILE)) at $URL"; exit 0; fi
    if answers; then echo "port 5173 answers but no pid file; assuming another helper's server is up"; exit 0; fi
    exec 9>shots/.dev.lock
    flock -w 60 9 || { echo "could not get dev start lock"; exit 1; }
    if alive && answers; then echo "dev server already running (pid $(cat $PID_FILE))"; exit 0; fi
    # close inherited lock fds (8 = browser lock, 9 = this start lock) or the server holds them forever
    HS_NO_HMR=1 setsid nohup node node_modules/vite/bin/vite.js >"$LOG" 2>&1 < /dev/null 8>&- 9>&- &
    echo $! > "$PID_FILE"
    for i in $(seq 1 60); do
      if answers; then echo "dev server started (pid $(cat $PID_FILE)) at $URL"; exit 0; fi
      if ! alive; then echo "dev server died; see $LOG"; tail -20 "$LOG"; rm -f "$PID_FILE"; exit 1; fi
      sleep 0.5
    done
    echo "dev server did not answer in 30 s; see $LOG"; exit 1 ;;
  stop)
    if alive; then
      pid=$(cat "$PID_FILE")
      kill -- -"$pid" 2>/dev/null || kill "$pid"
      for i in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
      kill -0 "$pid" 2>/dev/null && kill -9 "$pid"
      echo "dev server stopped (pid $pid)"
    else
      echo "dev server not running"
    fi
    rm -f "$PID_FILE" ;;
  status)
    if alive && answers; then echo "running (pid $(cat $PID_FILE)) at $URL"; exit 0
    elif answers; then echo "port 5173 answers (not started by this script)"; exit 0
    else echo "stopped"; exit 1; fi ;;
  *) echo "usage: tools/dev.sh start|stop|status"; exit 2 ;;
esac
