use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Manager, WebviewWindow};

#[derive(Default)]
pub struct Waiting(pub Mutex<Vec<String>>);

pub fn is_project(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("fav") || e.eq_ignore_ascii_case("ftoon"))
}

pub fn projects_in(args: &[String], cwd: Option<&Path>) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-') && is_project(Path::new(arg)))
        .map(|arg| {
            let path = PathBuf::from(arg);
            match cwd {
                Some(dir) if path.is_relative() => dir.join(path),
                _ => path,
            }
        })
        .filter(|path| path.is_file())
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

pub fn hand(handle: &AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    if let Ok(mut waiting) = handle.state::<Waiting>().0.lock() {
        waiting.extend(paths);
    }
    if let Some(window) = handle.get_webview_window("main") {
        flush(&window);
    }
}

pub fn flush(window: &WebviewWindow) {
    let paths = match window.app_handle().state::<Waiting>().0.lock() {
        Ok(mut waiting) => std::mem::take(&mut *waiting),
        Err(_) => return,
    };
    if paths.is_empty() {
        return;
    }
    let list = serde_json::to_string(&paths).unwrap_or_else(|_| "[]".into());
    let script = format!(
        "(window.__formavatarOpen = window.__formavatarOpen || []).push(...{list}); if (window.formavatarOpenProjects) window.formavatarOpenProjects();"
    );
    let _ = window.eval(script);
}
