use futures_util::StreamExt;
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::{watch, Mutex};

use super::credentials::get_groq_api_key;

const GROQ_BASE_URL: &str = "https://api.groq.com/openai/v1";
const DEFAULT_GROQ_MODELS: &[&str] = &[
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
];

#[derive(Clone, Default)]
pub struct GroqCancellationRegistry {
    tokens: Arc<Mutex<HashMap<String, watch::Sender<bool>>>>,
}

impl GroqCancellationRegistry {
    pub async fn register(&self, request_id: &str) -> watch::Receiver<bool> {
        let (tx, rx) = watch::channel(false);
        self.tokens.lock().await.insert(request_id.to_string(), tx);
        rx
    }

    pub async fn cancel(&self, request_id: &str) {
        if let Some(tx) = self.tokens.lock().await.remove(request_id) {
            let _ = tx.send(true);
        }
    }

    pub async fn finish(&self, request_id: &str) {
        self.tokens.lock().await.remove(request_id);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroqMessageInput {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct GroqStatusPayload {
    pub configured: bool,
    pub endpoint: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct GroqModelsPayload {
    pub source: String,
    pub models: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroqTestPayload {
    pub ok: bool,
    pub model_count: Option<usize>,
    pub code: Option<String>,
    pub message: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroqStreamEvent {
    pub request_id: String,
    pub delta: Option<String>,
    pub error: Option<String>,
}

fn build_http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {e}"))
}

fn map_status_error(status: StatusCode, body: &str) -> (String, String) {
    let upstream_msg = serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|v| v.get("error")?.get("message")?.as_str().map(|s| s.to_string()))
        .unwrap_or_default();

    match status {
        StatusCode::UNAUTHORIZED => (
            "GROQ_UNAUTHORIZED".into(),
            "Groq rejected the API key (HTTP 401). Update your key in Settings.".into(),
        ),
        StatusCode::FORBIDDEN => (
            "GROQ_FORBIDDEN".into(),
            "Groq denied access for this key or model (HTTP 403).".into(),
        ),
        StatusCode::TOO_MANY_REQUESTS => (
            "GROQ_RATE_LIMIT".into(),
            "Groq rate limit reached (HTTP 429). Wait briefly and try again.".into(),
        ),
        s if s.is_server_error() => (
            "GROQ_UPSTREAM_ERROR".into(),
            format!("Groq service error (HTTP {}). Try again shortly.", s.as_u16()),
        ),
        s => (
            "GROQ_REQUEST_FAILED".into(),
            if upstream_msg.is_empty() {
                format!("Groq request failed with HTTP {}.", s.as_u16())
            } else {
                upstream_msg
            },
        ),
    }
}

pub fn get_status() -> Result<GroqStatusPayload, String> {
    let configured = super::credentials::has_groq_api_key()?;
    Ok(GroqStatusPayload {
        configured,
        endpoint: GROQ_BASE_URL.to_string(),
        message: if configured {
            "Groq API key is stored securely in Windows Credential Manager.".to_string()
        } else {
            "No Groq API key saved yet. Enter your key in Settings to store it in Windows Credential Manager.".to_string()
        },
    })
}

pub async fn list_models() -> GroqModelsPayload {
    let default_list: Vec<String> = DEFAULT_GROQ_MODELS.iter().map(|s| s.to_string()).collect();
    let api_key = match get_groq_api_key() {
        Ok(Some(key)) => key,
        _ => {
            return GroqModelsPayload {
                source: "default".into(),
                models: default_list,
            }
        }
    };

    let client = match build_http_client(12) {
        Ok(c) => c,
        Err(_) => {
            return GroqModelsPayload {
                source: "default".into(),
                models: default_list,
            }
        }
    };

    let resp = client
        .get(format!("{GROQ_BASE_URL}/models"))
        .bearer_auth(api_key)
        .send()
        .await;

    let Ok(resp) = resp else {
        return GroqModelsPayload {
            source: "default".into(),
            models: default_list,
        };
    };

    if !resp.status().is_success() {
        return GroqModelsPayload {
            source: "default".into(),
            models: default_list,
        };
    }

    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return GroqModelsPayload {
            source: "default".into(),
            models: default_list,
        };
    };

    let mut ids: Vec<String> = json
        .get("data")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("id")?.as_str().map(|s| s.to_string()))
                .filter(|id| {
                    !id.contains("whisper")
                        && !id.contains("orpheus")
                        && !id.contains("prompt-guard")
                        && !id.contains("safeguard")
                })
                .collect()
        })
        .unwrap_or_default();

    ids.sort_by(|a, b| {
        if a == "qwen/qwen3.8-27b" {
            std::cmp::Ordering::Less
        } else if b == "qwen/qwen3.8-27b" {
            std::cmp::Ordering::Greater
        } else {
            a.cmp(b)
        }
    });

    if ids.is_empty() {
        GroqModelsPayload {
            source: "default".into(),
            models: default_list,
        }
    } else {
        GroqModelsPayload {
            source: "groq".into(),
            models: ids,
        }
    }
}

pub async fn test_connection() -> GroqTestPayload {
    let api_key = match get_groq_api_key() {
        Ok(Some(k)) => k,
        Ok(None) => {
            return GroqTestPayload {
                ok: false,
                model_count: None,
                code: Some("GROQ_KEY_MISSING".into()),
                message: None,
                error: Some("No Groq API key found in Windows Credential Manager.".into()),
            }
        }
        Err(e) => {
            return GroqTestPayload {
                ok: false,
                model_count: None,
                code: Some("CREDENTIAL_ERROR".into()),
                message: None,
                error: Some(e),
            }
        }
    };

    let client = match build_http_client(12) {
        Ok(c) => c,
        Err(e) => {
            return GroqTestPayload {
                ok: false,
                model_count: None,
                code: Some("CLIENT_ERROR".into()),
                message: None,
                error: Some(e),
            }
        }
    };

    match client
        .get(format!("{GROQ_BASE_URL}/models"))
        .bearer_auth(api_key)
        .send()
        .await
    {
        Ok(resp) => {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            if !status.is_success() {
                let (code, err) = map_status_error(status, &body);
                return GroqTestPayload {
                    ok: false,
                    model_count: None,
                    code: Some(code),
                    message: None,
                    error: Some(err),
                };
            }

            let count = serde_json::from_str::<serde_json::Value>(&body)
                .ok()
                .and_then(|v| v.get("data")?.as_array().map(|a| a.len()));

            GroqTestPayload {
                ok: true,
                model_count: count,
                code: None,
                message: Some("Connected to Groq API successfully.".into()),
                error: None,
            }
        }
        Err(e) => GroqTestPayload {
            ok: false,
            model_count: None,
            code: Some(if e.is_timeout() {
                "GROQ_TIMEOUT".into()
            } else {
                "GROQ_NETWORK_ERROR".into()
            }),
            message: None,
            error: Some(if e.is_timeout() {
                "Connection to Groq timed out.".into()
            } else {
                "Unable to reach Groq API.".into()
            }),
        },
    }
}

pub async fn stream_chat_completion(
    app: AppHandle,
    registry: GroqCancellationRegistry,
    request_id: String,
    model: String,
    messages: Vec<GroqMessageInput>,
) -> Result<String, String> {
    let api_key = get_groq_api_key()?.ok_or_else(|| {
        "No Groq API key saved. Add your Groq API key in Settings -> Groq AI Connection."
            .to_string()
    })?;

    let chosen_model = if model.trim().is_empty() {
        DEFAULT_GROQ_MODELS[0].to_string()
    } else {
        model.trim().to_string()
    };

    let sanitized: Vec<GroqMessageInput> = messages
        .into_iter()
        .filter(|m| matches!(m.role.as_str(), "system" | "user" | "assistant"))
        .rev()
        .take(24)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();

    if sanitized.is_empty() {
        return Err("At least one valid chat message is required.".to_string());
    }

    let mut cancel_rx = registry.register(&request_id).await;
    let client = build_http_client(45)?;

    let body = serde_json::json!({
        "model": chosen_model,
        "messages": sanitized,
        "temperature": 0.35,
        "stream": true
    });

    let response = client
        .post(format!("{GROQ_BASE_URL}/chat/completions"))
        .bearer_auth(&api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "Groq request timed out.".to_string()
            } else {
                format!("Failed to communicate with Groq API: {e}")
            }
        })?;

    if !response.status().is_success() {
        let status = response.status();
        let err_body = response.text().await.unwrap_or_default();
        registry.finish(&request_id).await;
        let (_code, message) = map_status_error(status, &err_body);
        return Err(message);
    }

    let mut stream = response.bytes_stream();
    let mut buffer = String::new();
    let mut accumulated = String::new();

    loop {
        tokio::select! {
            _ = cancel_rx.changed() => {
                if *cancel_rx.borrow() {
                    registry.finish(&request_id).await;
                    return Err("ABORTED".to_string());
                }
            }
            next_chunk = stream.next() => {
                match next_chunk {
                    None => break,
                    Some(Err(e)) => {
                        registry.finish(&request_id).await;
                        return Err(format!("Stream interrupted: {e}"));
                    }
                    Some(Ok(bytes)) => {
                        buffer.push_str(&String::from_utf8_lossy(&bytes));
                        while let Some(newline_idx) = buffer.find('\n') {
                            let line = buffer[..newline_idx].trim().to_string();
                            buffer = buffer[newline_idx + 1..].to_string();
                            if !line.starts_with("data:") {
                                continue;
                            }
                            let data_part = line[5..].trim();
                            if data_part == "[DONE]" {
                                continue;
                            }
                            if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(data_part) {
                                if let Some(delta) = parsed
                                    .get("choices")
                                    .and_then(|c| c.get(0))
                                    .and_then(|c| c.get("delta"))
                                    .and_then(|d| d.get("content"))
                                    .and_then(|s| s.as_str())
                                {
                                    accumulated.push_str(delta);
                                    let _ = app.emit(
                                        "groq-chat-delta",
                                        GroqStreamEvent {
                                            request_id: request_id.clone(),
                                            delta: Some(accumulated.clone()),
                                            error: None,
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    registry.finish(&request_id).await;
    Ok(accumulated)
}
