use chrono::{DateTime, Utc};
use rusqlite::{params, Connection};
use std::collections::HashSet;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

use super::db::get_sqlite_db_path;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderFiredPayload {
    pub id: String,
    pub title: String,
    pub message: String,
}

fn check_and_fire_due_reminders(app: &AppHandle, delivered: &mut HashSet<String>) {
    let Ok(db_path) = get_sqlite_db_path(app) else {
        return;
    };
    if !db_path.exists() {
        return;
    }

    let Ok(conn) = Connection::open(&db_path) else {
        return;
    };
    let _ = conn.busy_timeout(Duration::from_millis(5000));

    // Respect remindersEnabled preference if stored
    let reminders_enabled: bool = conn
        .query_row(
            "SELECT data_json FROM preferences WHERE id = 'user_preferences'",
            [],
            |row| row.get::<_, String>(0),
        )
        .ok()
        .and_then(|json| serde_json::from_str::<serde_json::Value>(&json).ok())
        .and_then(|v| v.get("remindersEnabled")?.as_bool())
        .unwrap_or(true);

    if !reminders_enabled {
        return;
    }

    let mut stmt = match conn.prepare(
        "SELECT id, title, message, trigger_at FROM reminders WHERE dismissed = 0 AND notified = 0",
    ) {
        Ok(s) => s,
        Err(_) => return,
    };

    let now_utc = Utc::now();
    let rows = match stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
        ))
    }) {
        Ok(r) => r,
        Err(_) => return,
    };

    let mut due_items: Vec<(String, String, String)> = Vec::new();
    for item in rows.flatten() {
        let (id, title, message, trigger_at) = item;
        if delivered.contains(&id) {
            continue;
        }
        if let Ok(parsed) = DateTime::parse_from_rfc3339(&trigger_at) {
            if parsed.with_timezone(&Utc) <= now_utc {
                due_items.push((id, title, message));
            }
        }
    }

    for (id, title, message) in due_items {
        delivered.insert(id.clone());
        let _ = conn.execute(
            "UPDATE reminders SET notified = 1 WHERE id = ?1",
            params![id],
        );
        let _ = app
            .notification()
            .builder()
            .title(&title)
            .body(&message)
            .show();

        let _ = app.emit(
            "daylight://reminder-fired",
            ReminderFiredPayload { id, title, message },
        );
    }
}

pub fn spawn_reminder_scheduler(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut delivered: HashSet<String> = HashSet::new();
        // Run initial check shortly after startup to recover overdue reminders (e.g. after sleep)
        tokio::time::sleep(Duration::from_secs(3)).await;
        check_and_fire_due_reminders(&app, &mut delivered);

        let mut ticker = tokio::time::interval(Duration::from_secs(20));
        loop {
            ticker.tick().await;
            check_and_fire_due_reminders(&app, &mut delivered);
        }
    });
}
