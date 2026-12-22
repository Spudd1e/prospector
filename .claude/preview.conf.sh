# Project hooks for the generic ~/.claude/scripts/preview.sh (sourced; $PORT, $DB, $BASE_URL are set).
preview_install() { [ -d node_modules ] || bun install --silent; }
preview_start() { DB_PATH=$DB PORT=$PORT bun run dev; }
preview_health_path=/api/shafts
preview_seed() { BASE_URL=$BASE_URL bun run seed; }
