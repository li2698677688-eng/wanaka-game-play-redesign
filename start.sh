#!/bin/zsh
set -eu
DIR=${0:A:h}
PORT=${PORT:-4330}
exec node "$DIR/server.mjs"
