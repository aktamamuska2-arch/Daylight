pub mod commands;
pub mod services;

use std::sync::atomic::Ordering;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;

use commands::window::DesktopRuntimeFlags;
use services::{db, groq::GroqCancellationRegistry, reminders};

fn reveal_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn setup_system_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "tray_open", "Open Daylight", true, None::<&str>)?;
    let toggle_mode_item = MenuItem::with_id(
        app,
        "tray_toggle_mode",
        "Toggle Compact / Expanded",
        true,
        None::<&str>,
    )?;
    let toggle_aot_item = MenuItem::with_id(
        app,
        "tray_toggle_aot",
        "Toggle Always on Top",
        true,
        None::<&str>,
    )?;
    let quick_task_item =
        MenuItem::with_id(app, "tray_quick_task", "Quick Add Task", true, None::<&str>)?;
    let schedule_item = MenuItem::with_id(
        app,
        "tray_today_schedule",
        "Open Today's Schedule",
        true,
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "tray_quit", "Quit Daylight", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &toggle_mode_item,
            &toggle_aot_item,
            &quick_task_item,
            &schedule_item,
            &separator,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("daylight-tray")
        .menu(&menu)
        .tooltip("Daylight — Personal Productivity Workspace")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_open" => {
                reveal_main_window(app);
            }
            "tray_toggle_mode" => {
                reveal_main_window(app);
                let _ = app.emit("daylight://tray-action", "toggle_mode");
            }
            "tray_toggle_aot" => {
                let _ = app.emit("daylight://tray-action", "toggle_always_on_top");
            }
            "tray_quick_task" => {
                reveal_main_window(app);
                let _ = app.emit("daylight://tray-action", "quick_task");
            }
            "tray_today_schedule" => {
                reveal_main_window(app);
                let _ = app.emit("daylight://tray-action", "today_schedule");
            }
            "tray_quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                reveal_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let runtime_flags = DesktopRuntimeFlags {
        close_to_tray: std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true)),
    };
    let cancellation_registry = GroqCancellationRegistry::default();

    tauri::Builder::default()
        .manage(runtime_flags)
        .manage(cancellation_registry)
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            reveal_main_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:daylight.db", db::sqlite_migrations())
                .build(),
        )
        .setup(|app| {
            setup_system_tray(app.handle())?;

            // Start minimized to system tray when launched with --minimized or when configured
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--minimized") {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }

            reminders::spawn_reminder_scheduler(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    let flags = window.state::<DesktopRuntimeFlags>();
                    if flags.close_to_tray.load(Ordering::Relaxed) {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
                WindowEvent::Moved(pos) => {
                    let scale = window.scale_factor().unwrap_or(1.0);
                    let lx = (pos.x as f64 / scale).round() as i32;
                    let ly = (pos.y as f64 / scale).round() as i32;
                    let _ = window.emit(
                        "daylight://window-moved",
                        serde_json::json!({ "x": lx, "y": ly }),
                    );
                }
                WindowEvent::Resized(size) => {
                    let scale = window.scale_factor().unwrap_or(1.0);
                    let lw = (size.width as f64 / scale).round() as u32;
                    let lh = (size.height as f64 / scale).round() as u32;
                    let _ = window.emit(
                        "daylight://window-resized",
                        serde_json::json!({ "width": lw, "height": lh }),
                    );
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::credentials::groq_has_api_key,
            commands::credentials::groq_set_api_key,
            commands::credentials::groq_delete_api_key,
            commands::groq::groq_status,
            commands::groq::groq_models,
            commands::groq::groq_test_connection,
            commands::groq::groq_chat_stream,
            commands::groq::groq_cancel_chat,
            commands::window::set_close_to_tray_flag,
            commands::window::apply_native_window_geometry,
            commands::window::set_native_always_on_top,
            commands::window::show_main_window,
            commands::reminders::send_native_notification,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Daylight Tauri application");
}
