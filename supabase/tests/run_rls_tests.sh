#!/usr/bin/env bash
# =====================================================================
# run_rls_tests.sh
# ---------------------------------------------------------------------
# Levanta un PostgreSQL 16 TEMPORAL en /tmp, emula lo básico de Supabase
# (supabase_stub.sql), aplica TODAS las migraciones de supabase/migrations
# en orden y ejecuta las pruebas de RLS (rls_test.sql).
#
# Uso:
#   bash supabase/tests/run_rls_tests.sh            # todas las migraciones
#   bash supabase/tests/run_rls_tests.sh --before   # SIN la 019 (estado viejo):
#                                                   # sirve para demostrar que
#                                                   # las pruebas detectan el fallo
#
# Código de salida: 0 si todas las pruebas pasan, 1 si alguna falla.
#
# ⚠️ No se conecta a ningún servicio externo ni a producción: todo ocurre en
# un clúster local que se destruye al terminar.
# =====================================================================
set -euo pipefail

# Carpeta del repositorio (dos niveles arriba de este script)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
MIGRATIONS_DIR="$REPO_DIR/supabase/migrations"

# Binarios de PostgreSQL 16 (ruta típica en Debian/Ubuntu)
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
PSQL="${PSQL:-/usr/bin/psql}"

MODE="after"
if [[ "${1:-}" == "--before" ]]; then
  MODE="before"
fi

# Directorio temporal para el clúster y un puerto libre
WORK_DIR="$(mktemp -d /tmp/oportunimed-rls-XXXXXX)"
PORT="${PGTEST_PORT:-$(( 54000 + RANDOM % 1000 ))}"

# PostgreSQL no puede ejecutarse como root: si somos root usamos el
# usuario del sistema "postgres" (si existe).
RUN_AS=()
if [[ "$(id -u)" == "0" ]]; then
  if id postgres >/dev/null 2>&1; then
    RUN_AS=(su postgres -s /bin/bash -c)
    chown -R postgres "$WORK_DIR"
  else
    echo "ERROR: ejecutando como root y no existe el usuario 'postgres'." >&2
    exit 2
  fi
fi

# Ejecuta un comando (como postgres si hace falta)
run() {
  if [[ ${#RUN_AS[@]} -gt 0 ]]; then
    "${RUN_AS[@]}" "$*"
  else
    bash -c "$*"
  fi
}

cleanup() {
  run "'$PG_BIN/pg_ctl' -D '$WORK_DIR/data' -m immediate stop" >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

echo "==> Creando clúster temporal en $WORK_DIR (puerto $PORT, modo: $MODE)"
run "'$PG_BIN/initdb' -D '$WORK_DIR/data' -U postgres --auth=trust >/dev/null"
run "'$PG_BIN/pg_ctl' -D '$WORK_DIR/data' -o '-p $PORT -k $WORK_DIR -c listen_addresses=' -l '$WORK_DIR/log' -w start >/dev/null"

# psql con ON_ERROR_STOP para que cualquier error en migraciones aborte
PSQL_CMD="'$PSQL' -X -q -v ON_ERROR_STOP=1 -h '$WORK_DIR' -p $PORT -U postgres -d postgres"

echo "==> Aplicando stub de Supabase"
run "$PSQL_CMD -f '$SCRIPT_DIR/supabase_stub.sql'" >/dev/null

echo "==> Aplicando migraciones"
for f in "$MIGRATIONS_DIR"/*.sql; do
  name="$(basename "$f")"
  # En modo --before omitimos la migración de endurecimiento (019+)
  if [[ "$MODE" == "before" && "$name" > "019" ]]; then
    echo "    (omitida en modo --before) $name"
    continue
  fi
  echo "    $name"
  run "$PSQL_CMD -f '$f'" >/dev/null
done

# En modo normal re-aplicamos las migraciones de endurecimiento (019+) una
# segunda vez para comprobar que son idempotentes (se pueden re-ejecutar en
# el SQL Editor sin romper nada).
if [[ "$MODE" == "after" ]]; then
  for f in "$MIGRATIONS_DIR"/*.sql; do
    name="$(basename "$f")"
    if [[ "$name" > "019" ]]; then
      echo "    (re-aplicando para probar idempotencia) $name"
      run "$PSQL_CMD -f '$f'" >/dev/null 2>&1
    fi
  done
fi

echo "==> Ejecutando pruebas RLS"
# Aquí NO usamos ON_ERROR_STOP: cada prueba reporta PASS/FAIL por NOTICE.
OUTPUT="$(run "'$PSQL' -X -q -h '$WORK_DIR' -p $PORT -U postgres -d postgres -f '$SCRIPT_DIR/rls_test.sql'" 2>&1 || true)"

# Mostramos solo las líneas relevantes
echo "$OUTPUT" | grep -E "PASS:|FAIL:|ERROR" | sed -E 's/^.*NOTICE:  //' || true

PASS_COUNT="$(echo "$OUTPUT" | grep -c "PASS:" || true)"
FAIL_COUNT="$(echo "$OUTPUT" | grep -c "FAIL:" || true)"
ERR_COUNT="$(echo "$OUTPUT" | grep -c "ERROR" || true)"

echo ""
echo "==> Resultado ($MODE): $PASS_COUNT pasaron, $FAIL_COUNT fallaron, $ERR_COUNT errores inesperados"

if [[ "$FAIL_COUNT" -gt 0 || "$ERR_COUNT" -gt 0 || "$PASS_COUNT" -eq 0 ]]; then
  exit 1
fi
exit 0
