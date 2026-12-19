use sqlx::{Connection, SqliteConnection, sqlite::SqliteConnectOptions};
use std::collections::HashMap;
use tauri::Manager;

mod disk;

const PROFILE_MIGRATION: &str = r#"
  CREATE TABLE utilities_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL
  );
  CREATE TABLE subscription_tracker_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    default_currency_code TEXT NOT NULL
  );
  INSERT INTO utilities_profile (id, username)
    SELECT id, display_name FROM subscription_tracker_local_profiles WHERE id = 1;
  INSERT INTO subscription_tracker_settings (id, default_currency_code)
    SELECT id, default_currency_code FROM subscription_tracker_local_profiles
    WHERE id = 1 AND default_currency_code IS NOT NULL AND default_currency_code != '';
  DROP TABLE subscription_tracker_local_profiles;
"#;

const SUBCATEGORY_MIGRATION: &str = r#"
  CREATE TABLE subscription_tracker_subcategories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES subscription_tracker_categories(id),
    name TEXT NOT NULL COLLATE NOCASE,
    UNIQUE(category_id, name)
  );
  ALTER TABLE subscription_tracker_subscriptions
    ADD COLUMN subcategory_id INTEGER REFERENCES subscription_tracker_subcategories(id);
"#;

#[derive(serde::Deserialize)]
struct ImportSubscription {
  name: String,
  provider_name: Option<String>,
  username: Option<String>,
  amount: String,
  currency_code: String,
  category: Option<String>,
  subcategory: Option<String>,
  billing_unit: String,
  interval: i64,
  next_payment_date: String,
  trial_end_date: Option<String>,
  amount_varies: i64,
  payment_method_description: Option<String>,
  notes: Option<String>,
  status: String,
}

async fn import_subscriptions_in_transaction(
  connection: &mut SqliteConnection,
  rows: &[ImportSubscription],
) -> Result<(), sqlx::Error> {
  let mut transaction = connection.begin().await?;
  let names: Vec<(i64, String)> = sqlx::query_as(
    "SELECT id, name FROM subscription_tracker_categories ORDER BY id",
  ).fetch_all(&mut *transaction).await?;
  let mut categories = HashMap::new();
  for (id, name) in names {
    categories.entry(name.to_lowercase()).or_insert((id, name));
  }
  let subcategory_names: Vec<(i64, i64, String)> = sqlx::query_as(
    "SELECT id, category_id, name FROM subscription_tracker_subcategories ORDER BY id",
  ).fetch_all(&mut *transaction).await?;
  let mut subcategories = HashMap::new();
  for (id, category_id, name) in subcategory_names {
    subcategories.entry((category_id, name.to_lowercase())).or_insert(id);
  }
  for row in rows {
    let subcategory = row.subcategory.as_deref().map(str::trim).filter(|name| !name.is_empty());
    let parent = row.category.as_deref().map(str::trim).filter(|name| !name.is_empty())
      .or(if subcategory.is_some() { Some("Uncategorized") } else { None });
    let category = match parent {
      Some(name) => {
        let key = name.to_lowercase();
        if let Some(existing) = categories.get(&key) {
          Some(existing.clone())
        } else {
          sqlx::query("INSERT INTO subscription_tracker_categories (name) VALUES ($1) ON CONFLICT(name) DO NOTHING")
            .bind(name)
            .execute(&mut *transaction)
            .await?;
          let canonical = sqlx::query_as::<_, (i64, String)>(
            "SELECT id, name FROM subscription_tracker_categories WHERE name = $1 COLLATE NOCASE",
          )
          .bind(name)
          .fetch_one(&mut *transaction)
          .await?;
          categories.insert(key, canonical.clone());
          Some(canonical)
        }
      }
      None => None,
    };
    let subcategory_id = if let (Some((category_id, _)), Some(name)) = (&category, subcategory) {
      let key = (*category_id, name.to_lowercase());
      if let Some(id) = subcategories.get(&key) {
        Some(*id)
      } else {
        sqlx::query(
          "INSERT INTO subscription_tracker_subcategories (category_id, name) VALUES ($1, $2) ON CONFLICT(category_id, name) DO NOTHING",
        ).bind(category_id).bind(name).execute(&mut *transaction).await?;
        let id = sqlx::query_scalar::<_, i64>(
          "SELECT id FROM subscription_tracker_subcategories WHERE category_id = $1 AND name = $2 COLLATE NOCASE",
        ).bind(category_id).bind(name).fetch_one(&mut *transaction).await?;
        subcategories.insert(key, id);
        Some(id)
      }
    } else {
      None
    };
    sqlx::query(
      "INSERT INTO subscription_tracker_subscriptions (
        name, provider_name, username, amount, currency_code, category, subcategory_id,
        billing_unit, interval, next_payment_date, trial_end_date, amount_varies,
        payment_method_description, notes, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)",
    )
    .bind(&row.name)
    .bind(&row.provider_name)
    .bind(&row.username)
    .bind(&row.amount)
    .bind(&row.currency_code)
    .bind(category.map(|(_, name)| name))
    .bind(subcategory_id)
    .bind(&row.billing_unit)
    .bind(row.interval)
    .bind(&row.next_payment_date)
    .bind(&row.trial_end_date)
    .bind(row.amount_varies)
    .bind(&row.payment_method_description)
    .bind(&row.notes)
    .bind(&row.status)
    .execute(&mut *transaction)
    .await?;
  }
  transaction.commit().await
}

async fn open_database(app: &tauri::AppHandle) -> Result<SqliteConnection, String> {
  let path = app.path().app_config_dir().map_err(|error| error.to_string())?
    .join("subscription_toolbox.db");
  SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(path))
    .await
    .map_err(|error| error.to_string())
}

#[tauri::command]
async fn import_subscriptions(app: tauri::AppHandle, rows: Vec<ImportSubscription>) -> Result<(), String> {
  let mut connection = open_database(&app).await?;
  import_subscriptions_in_transaction(&mut connection, &rows)
    .await
    .map_err(|error| error.to_string())
}

async fn save_profile(
  connection: &mut SqliteConnection,
  username: &str,
  default_currency: &str,
) -> Result<(), sqlx::Error> {
  let mut transaction = connection.begin().await?;
  sqlx::query(
    "INSERT INTO utilities_profile (id, username) VALUES (1, $1)
     ON CONFLICT(id) DO UPDATE SET username = excluded.username",
  )
  .bind(username)
  .execute(&mut *transaction)
  .await?;
  sqlx::query(
    "INSERT INTO subscription_tracker_settings (id, default_currency_code) VALUES (1, $1)
     ON CONFLICT(id) DO UPDATE SET default_currency_code = excluded.default_currency_code",
  )
  .bind(default_currency)
  .execute(&mut *transaction)
  .await?;
  transaction.commit().await
}

#[tauri::command]
async fn save_profile_settings(
  app: tauri::AppHandle,
  username: String,
  default_currency: String,
) -> Result<(), String> {
  let username = username.trim();
  let default_currency = default_currency.trim();
  if username.is_empty() || username.chars().count() > 80 || default_currency.is_empty() {
    return Err("Enter a username and select a default currency.".into());
  }
  let mut connection = open_database(&app).await?;
  save_profile(&mut connection, username, default_currency)
    .await
    .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![
      save_profile_settings,
      import_subscriptions,
      disk::disk_roots,
      disk::disk_children,
      disk::disk_size,
      disk::disk_open_folder,
      disk::disk_delete_folder
    ])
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
          }, tauri_plugin_sql::Migration {
            version: 3,
            description: "separate global profile from subscription settings",
            sql: PROFILE_MIGRATION,
            kind: tauri_plugin_sql::MigrationKind::Up,
          }, tauri_plugin_sql::Migration {
            version: 4,
            description: "add subscription subcategories",
            sql: SUBCATEGORY_MIGRATION,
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

#[cfg(test)]
mod tests {
  use super::*;

  async fn import_test_database() -> SqliteConnection {
    let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
    sqlx::raw_sql(
      "CREATE TABLE subscription_tracker_categories (
         id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE
       );
       CREATE TABLE subscription_tracker_subscriptions (
         id INTEGER PRIMARY KEY, name TEXT NOT NULL CHECK(name != 'Fail'),
         provider_name TEXT, username TEXT, amount TEXT NOT NULL, currency_code TEXT NOT NULL,
         category TEXT, billing_unit TEXT NOT NULL, interval INTEGER NOT NULL,
         next_payment_date TEXT NOT NULL, trial_end_date TEXT, amount_varies INTEGER NOT NULL,
         payment_method_description TEXT, notes TEXT, status TEXT NOT NULL
       );",
    ).execute(&mut db).await.unwrap();
    sqlx::raw_sql(SUBCATEGORY_MIGRATION).execute(&mut db).await.unwrap();
    db
  }

  fn import_row(name: &str, category: Option<&str>) -> ImportSubscription {
    ImportSubscription {
      name: name.into(),
      provider_name: None,
      username: None,
      amount: "10".into(),
      currency_code: "USD".into(),
      category: category.map(str::to_string),
      subcategory: None,
      billing_unit: "months".into(),
      interval: 1,
      next_payment_date: "2026-01-01".into(),
      trial_end_date: None,
      amount_varies: 0,
      payment_method_description: None,
      notes: None,
      status: "active".into(),
    }
  }

  fn import_row_with_subcategory(name: &str, category: Option<&str>, subcategory: &str) -> ImportSubscription {
    let mut row = import_row(name, category);
    row.subcategory = Some(subcategory.into());
    row
  }

  #[test]
  fn subcategory_migration_preserves_existing_subscriptions() {
    tauri::async_runtime::block_on(async {
      let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
      sqlx::raw_sql(
        "CREATE TABLE subscription_tracker_categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
         CREATE TABLE subscription_tracker_subscriptions (id INTEGER PRIMARY KEY, category TEXT);
         INSERT INTO subscription_tracker_categories VALUES (1, 'Insurance');
         INSERT INTO subscription_tracker_subscriptions VALUES (1, 'Insurance');",
      ).execute(&mut db).await.unwrap();
      sqlx::raw_sql(SUBCATEGORY_MIGRATION).execute(&mut db).await.unwrap();
      let row: (String, Option<i64>) = sqlx::query_as(
        "SELECT category, subcategory_id FROM subscription_tracker_subscriptions WHERE id = 1",
      ).fetch_one(&mut db).await.unwrap();
      assert_eq!(row, ("Insurance".into(), None));
    });
  }

  #[test]
  fn import_links_subcategories_to_their_parent() {
    tauri::async_runtime::block_on(async {
      let mut db = import_test_database().await;
      import_subscriptions_in_transaction(&mut db, &[
        import_row_with_subcategory("First", Some("Insurance"), "Health"),
        import_row_with_subcategory("Second", Some("insurance"), "health"),
        import_row_with_subcategory("Third", Some("Fitness"), "Health"),
        import_row_with_subcategory("Fourth", None, "Other"),
        import_row("Fifth", None),
      ]).await.unwrap();
      let subcategories: Vec<(String, String)> = sqlx::query_as(
        "SELECT c.name, s.name FROM subscription_tracker_subcategories s
         JOIN subscription_tracker_categories c ON c.id = s.category_id ORDER BY s.id",
      ).fetch_all(&mut db).await.unwrap();
      assert_eq!(subcategories, [
        ("Insurance".into(), "Health".into()),
        ("Fitness".into(), "Health".into()),
        ("Uncategorized".into(), "Other".into()),
      ]);
      let links: Vec<(String, Option<String>, Option<i64>)> = sqlx::query_as(
        "SELECT name, category, subcategory_id FROM subscription_tracker_subscriptions ORDER BY id",
      ).fetch_all(&mut db).await.unwrap();
      assert_eq!(links[0].2, links[1].2);
      assert_ne!(links[0].2, links[2].2);
      assert_eq!(links[3].1.as_deref(), Some("Uncategorized"));
      assert!(links[3].2.is_some());
      assert!(links[4].1.is_none() && links[4].2.is_none());
    });
  }

  #[test]
  fn import_creates_and_reuses_categories() {
    tauri::async_runtime::block_on(async {
      let mut db = import_test_database().await;
      sqlx::query("INSERT INTO subscription_tracker_categories (name) VALUES ('Music'), ('Café')")
        .execute(&mut db).await.unwrap();
      import_subscriptions_in_transaction(&mut db, &[
        import_row("First", Some(" Travel ")),
        import_row("Second", Some("travel")),
        import_row("Third", Some("music")),
        import_row("Fourth", None),
        import_row("Fifth", Some("CAFÉ")),
      ]).await.unwrap();
      let categories: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM subscription_tracker_categories ORDER BY name",
      ).fetch_all(&mut db).await.unwrap();
      assert_eq!(categories, ["Café", "Music", "Travel"]);
      let assigned: Vec<Option<String>> = sqlx::query_scalar(
        "SELECT category FROM subscription_tracker_subscriptions ORDER BY id",
      ).fetch_all(&mut db).await.unwrap();
      assert_eq!(assigned, [Some("Travel".into()), Some("Travel".into()), Some("Music".into()), None, Some("Café".into())]);
    });
  }

  #[test]
  fn import_rolls_back_subscriptions_and_categories_on_error() {
    tauri::async_runtime::block_on(async {
      let mut db = import_test_database().await;
      let result = import_subscriptions_in_transaction(&mut db, &[
        import_row_with_subcategory("First", Some("Travel"), "Hotels"),
        import_row_with_subcategory("Fail", Some("Books"), "Fiction"),
      ]).await;
      assert!(result.is_err());
      let categories: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM subscription_tracker_categories")
        .fetch_one(&mut db).await.unwrap();
      let subscriptions: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM subscription_tracker_subscriptions")
        .fetch_one(&mut db).await.unwrap();
      let subcategories: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM subscription_tracker_subcategories")
        .fetch_one(&mut db).await.unwrap();
      assert_eq!((categories, subcategories, subscriptions), (0, 0, 0));
    });
  }

  #[test]
  fn migrates_existing_profile_and_currency() {
    tauri::async_runtime::block_on(async {
      let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
      sqlx::raw_sql(
        "CREATE TABLE subscription_tracker_local_profiles (
           id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, default_currency_code TEXT
         );
         INSERT INTO subscription_tracker_local_profiles VALUES (1, 'Alex', 'EUR');",
      ).execute(&mut db).await.unwrap();
      sqlx::raw_sql(PROFILE_MIGRATION).execute(&mut db).await.unwrap();

      let username: String = sqlx::query_scalar("SELECT username FROM utilities_profile")
        .fetch_one(&mut db).await.unwrap();
      let currency: String = sqlx::query_scalar("SELECT default_currency_code FROM subscription_tracker_settings")
        .fetch_one(&mut db).await.unwrap();
      assert_eq!(username, "Alex");
      assert_eq!(currency, "EUR");
    });
  }

  #[test]
  fn saves_profile_and_currency_atomically() {
    tauri::async_runtime::block_on(async {
      let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
      sqlx::raw_sql(
        "CREATE TABLE subscription_tracker_local_profiles (
           id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, default_currency_code TEXT
         );",
      ).execute(&mut db).await.unwrap();
      sqlx::raw_sql(PROFILE_MIGRATION).execute(&mut db).await.unwrap();
      save_profile(&mut db, "Alex", "EUR").await.unwrap();
      save_profile(&mut db, "Sam", "GBP").await.unwrap();

      let currency: String = sqlx::query_scalar("SELECT default_currency_code FROM subscription_tracker_settings")
        .fetch_one(&mut db).await.unwrap();
      assert_eq!(currency, "GBP");
      sqlx::query("DROP TABLE subscription_tracker_settings").execute(&mut db).await.unwrap();
      assert!(save_profile(&mut db, "Uncommitted", "USD").await.is_err());
      let username: String = sqlx::query_scalar("SELECT username FROM utilities_profile")
        .fetch_one(&mut db).await.unwrap();
      assert_eq!(username, "Sam");
    });
  }
}
