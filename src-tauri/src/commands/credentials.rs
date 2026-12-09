use crate::services::credentials;

#[tauri::command]
pub fn groq_has_api_key() -> Result<bool, String> {
    credentials::has_groq_api_key()
}

#[tauri::command]
pub fn groq_set_api_key(api_key: String) -> Result<(), String> {
    credentials::set_groq_api_key(&api_key)
}

#[tauri::command]
pub fn groq_delete_api_key() -> Result<(), String> {
    credentials::delete_groq_api_key()
}
