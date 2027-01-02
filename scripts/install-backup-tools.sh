#!/usr/bin/env bash
# Tools of the same version as the database, on a GitHub runner.
set -euo pipefail
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
sudo apt-get install -y -qq postgresql-client-18 age >/dev/null
echo /usr/lib/postgresql/18/bin >>"$GITHUB_PATH"
