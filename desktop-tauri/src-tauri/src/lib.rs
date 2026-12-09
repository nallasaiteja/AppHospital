#[tauri::command]
fn app_runtime_info() -> String {
    "Merugu Global AURA HMS — Tauri 2 Native Desktop (Rust + React)".to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running Merugu AURA HMS desktop application");
}
