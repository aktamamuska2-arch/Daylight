use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Position, Size, State};

#[derive(Clone, Default)]
pub struct DesktopRuntimeFlags {
    pub close_to_tray: Arc<AtomicBool>,
}

#[tauri::command]
pub fn set_close_to_tray_flag(
    flags: State<'_, DesktopRuntimeFlags>,
    enabled: bool,
) -> Result<(), String> {
    flags.close_to_tray.store(enabled, Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn apply_native_window_geometry(
    app: AppHandle,
    mode: String,
    width: u32,
    height: u32,
    always_on_top: bool,
    x: Option<i32>,
    y: Option<i32>,
) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;

    let (min_w, min_h) = if mode == "compact" {
        (360u32, 500u32)
    } else {
        (760u32, 560u32)
    };

    let clamped_w = width.max(min_w).min(2400);
    let clamped_h = height.max(min_h).min(1600);

    window
        .set_min_size(Some(Size::Logical(LogicalSize::new(
            min_w as f64,
            min_h as f64,
        ))))
        .map_err(|e| e.to_string())?;

    window
        .set_size(Size::Logical(LogicalSize::new(
            clamped_w as f64,
            clamped_h as f64,
        )))
        .map_err(|e| e.to_string())?;

    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())?;

    if let (Some(pos_x), Some(pos_y)) = (x, y) {
        if let Ok(monitors) = window.available_monitors() {
            let scale = window.scale_factor().unwrap_or(1.0);
            let phys_x = (pos_x as f64 * scale).round() as i32;
            let phys_y = (pos_y as f64 * scale).round() as i32;
            let win_phys_w = (clamped_w as f64 * scale) as i32;
            let win_phys_h = (clamped_h as f64 * scale) as i32;
            let visible = monitors.iter().any(|m| {
                let mp = m.position();
                let ms = m.size();
                let right = mp.x + ms.width as i32;
                let bottom = mp.y + ms.height as i32;
                phys_x + 80 >= mp.x
                    && phys_x + 80 <= right
                    && phys_y + 40 >= mp.y
                    && phys_y + 40 <= bottom
                    && phys_x < right
                    && phys_y < bottom
                    && (phys_x + win_phys_w) > mp.x
                    && (phys_y + win_phys_h) > mp.y
            });

            if visible {
                let _ = window.set_position(Position::Logical(LogicalPosition::new(
                    pos_x as f64,
                    pos_y as f64,
                )));
            } else {
                let _ = window.center();
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub fn set_native_always_on_top(app: AppHandle, enabled: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    window.set_always_on_top(enabled).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    let _ = window.unminimize();
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}
