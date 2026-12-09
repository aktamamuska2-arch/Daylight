use keyring::Entry;

const SERVICE_NAME: &str = "com.daylight.desktop";
const GROQ_KEY_ACCOUNT: &str = "groq_api_key";

fn get_entry() -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, GROQ_KEY_ACCOUNT)
        .map_err(|e| format!("Failed to access OS credential vault: {e}"))
}

pub fn has_groq_api_key() -> Result<bool, String> {
    let entry = get_entry()?;
    match entry.get_password() {
        Ok(val) => Ok(!val.trim().is_empty()),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(format!("Failed to query credential status: {e}")),
    }
}

pub fn get_groq_api_key() -> Result<Option<String>, String> {
    let entry = get_entry()?;
    match entry.get_password() {
        Ok(val) => {
            let trimmed = val.trim().to_string();
            if trimmed.is_empty() {
                Ok(None)
            } else {
                Ok(Some(trimmed))
            }
        }
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read credential from vault: {e}")),
    }
}

pub fn set_groq_api_key(api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty.".to_string());
    }
    let entry = get_entry()?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to store API key in credential vault: {e}"))
}

pub fn delete_groq_api_key() -> Result<(), String> {
    let entry = get_entry()?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Failed to delete API key from credential vault: {e}")),
    }
}
