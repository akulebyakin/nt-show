#!/usr/bin/env bash
# Проверка на секреты: то же самое запускается в CI (pr-checks.yml) и локально перед пушем.
#
#   scripts/ci/secret-scan.sh            # коммиты текущей ветки, которых нет в origin/main
#   scripts/ci/secret-scan.sh <base>     # коммиты <base>..HEAD
#   scripts/ci/secret-scan.sh --all      # вся история и рабочая папка
#
# 1) Файлы, которым не место в репозитории (.env, ключи, сертификаты, сервисные аккаунты).
# 2) gitleaks по содержимому коммитов: токены, ключи API, пароли, приватные ключи.
# Ложное срабатывание: его fingerprint из вывода gitleaks добавляется в .gitleaksignore с комментарием почему.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

mode="${1:-origin/main}"
fail=0

if [ "$mode" = "--all" ]; then
  files=$(git ls-files)
  range=""
else
  base=$(git merge-base "$mode" HEAD)
  files=$(git diff --name-only --diff-filter=ACMR "$base" HEAD)
  range="$base..HEAD"
fi

# 1) запрещённые файлы
forbidden='(^|/)(\.env(\..*)?|.*\.(pem|key|p8|p12|pfx|jks|keystore|mobileprovision|provisionprofile|ppk|kdbx)|id_(rsa|dsa|ecdsa|ed25519)|credentials(\.json)?|service[-_]?account.*\.json|google-services\.json|GoogleService-Info\.plist|\.npmrc|\.netrc|\.dev\.vars|wrangler\.secrets.*)$'
allowed='(^|/)\.env\.example$'
bad=$(printf '%s\n' "$files" | grep -Ei "$forbidden" | grep -Eiv "$allowed" || true)
if [ -n "$bad" ]; then
  echo "::error::Файлы с секретами не должны попадать в репозиторий:"
  printf '%s\n' "$bad" | sed 's/^/  /'
  fail=1
fi

# 2) gitleaks
if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks не установлен (brew install gitleaks)" >&2
  exit 2
fi
if [ -z "$range" ]; then
  gitleaks git --no-banner --redact . || fail=1
  gitleaks dir --no-banner --redact --max-target-megabytes 5 . || fail=1
elif [ -n "$(git rev-list "$range")" ]; then
  gitleaks git --no-banner --redact --log-opts="$range" . || fail=1
else
  echo "Нет новых коммитов в $range"
fi

if [ "$fail" -ne 0 ]; then
  echo "::error::Проверка на секреты не прошла. Уберите секрет из коммитов (и смените его, если он уже был запушен)."
  exit 1
fi
echo "Секретов не найдено."
