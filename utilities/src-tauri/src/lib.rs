#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations(
          "sqlite:subscription_toolbox.db",
          vec![tauri_plugin_sql::Migration {
            version: 1,
            description: "create toolbox subscriptions schema",
            sql: r#"
              CREATE TABLE IF NOT EXISTS subscriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                provider_name TEXT,
                username TEXT,
                amount TEXT NOT NULL,
                currency_code TEXT NOT NULL,
                category TEXT,
                billing_unit TEXT NOT NULL,
                interval INTEGER NOT NULL DEFAULT 1,
                next_payment_date TEXT NOT NULL,
                trial_end_date TEXT,
                amount_varies INTEGER NOT NULL DEFAULT 0,
                payment_method_description TEXT,
                notes TEXT,
                status TEXT NOT NULL DEFAULT 'active',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
              );

              CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL COLLATE NOCASE UNIQUE
              );

              CREATE TABLE IF NOT EXISTS local_profiles (
                id INTEGER PRIMARY KEY,
                display_name TEXT NOT NULL,
                default_currency_code TEXT
              );

              INSERT OR IGNORE INTO categories (name) VALUES
                ('Entertainment'),
                ('Music'),
                ('Software'),
                ('News'),
                ('Health & Fitness'),
                ('Shopping'),
                ('Utilities'),
                ('Other');
            "#,
            kind: tauri_plugin_sql::MigrationKind::Up,
          }, tauri_plugin_sql::Migration {
            version: 2,
            description: "namespace subscription tracker tables",
            sql: r#"
              ALTER TABLE subscriptions RENAME TO subscription_tracker_subscriptions;
              ALTER TABLE categories RENAME TO subscription_tracker_categories;
              ALTER TABLE local_profiles RENAME TO subscription_tracker_local_profiles;
            "#,
            kind: tauri_plugin_sql::MigrationKind::Up,
          }],
        )
        .build(),
    )
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
