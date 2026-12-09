use tauri::{AppHandle, State};

use crate::services::groq::{
    self, GroqCancellationRegistry, GroqMessageInput, GroqModelsPayload, GroqStatusPayload,
    GroqTestPayload,
};

#[tauri::command]
pub fn groq_status() -> Result<GroqStatusPayload, String> {
    groq::get_status()
}

#[tauri::command]
pub async fn groq_models() -> GroqModelsPayload {
    groq::list_models().await
}

#[tauri::command]
pub async fn groq_test_connection() -> GroqTestPayload {
    groq::test_connection().await
}

#[tauri::command]
pub async fn groq_chat_stream(
    app: AppHandle,
    registry: State<'_, GroqCancellationRegistry>,
    request_id: String,
    model: String,
    messages: Vec<GroqMessageInput>,
) -> Result<String, String> {
    groq::stream_chat_completion(app, registry.inner().clone(), request_id, model, messages).await
}

#[tauri::command]
pub async fn groq_cancel_chat(
    registry: State<'_, GroqCancellationRegistry>,
    request_id: String,
) -> Result<(), String> {
    registry.cancel(&request_id).await;
    Ok(())
}
