// Pengingat Shalat — desktop widget (GPUI)
// Widget jendela biasa (bisa di-minimize/close): jadwal shalat hari ini, hitung mundur, pengingat adzan.
//
// Logika jadwal di-port dari packages/core (monorepo asal, TypeScript): preset Kemenag
// (Fajr 20°, Isya 18°), Imsak = Fajr - N menit, Dhuha = jendela Syuruq+15m
// hingga Dzuhur-5m, Tahajud = 2/3 malam terakhir, Witir = Isya + 60 menit.

use std::path::PathBuf;
use std::time::Duration;

use chrono::{Datelike, NaiveDate, Offset, TimeZone, Timelike};
use chrono_tz::Tz;
use gpui::{
    div, linear_color_stop, linear_gradient, point, px, rgb, rgba, size, Bounds, Context,
    FontWeight, MouseButton, Render, SystemNotification, TitlebarOptions, Window, WindowBounds,
    WindowOptions, prelude::*,
};
use gpui_platform::application;
use prayer_times_calculator::{
    presets, AngleOrMinutes, AsrJuristic, CalculationRequest, HighLatMethod, PrayerCalculator,
    TimeOffsets, Times,
};
use serde::{Deserialize, Serialize};

static QUITTING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Kirim jendela ke z-order paling belakang (gaya widget desktop ala Winamp):
/// tidak menutupi aplikasi lain, tanpa mencuri fokus.
#[cfg(windows)]
fn send_to_back(window: &Window) {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    }
    const HWND_BOTTOM: isize = 1;
    // SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
    const FLAGS: u32 = 0x0001 | 0x0002 | 0x0010;
    if let Ok(h) = HasWindowHandle::window_handle(window) {
        if let RawWindowHandle::Win32(w) = h.as_raw() {
            unsafe {
                SetWindowPos(w.hwnd.get(), HWND_BOTTOM, 0, 0, 0, 0, FLAGS);
            }
        }
    }
}

#[cfg(not(windows))]
fn send_to_back(_window: &Window) {}

/// Ikon system tray (RGBA) dari PNG yang ditanam di biner.
fn tray_icon_image() -> Option<tray_icon::Icon> {
    let img = image::load_from_memory(include_bytes!("../assets/tray-icon.png")).ok()?.to_rgba8();
    let (w, h) = img.dimensions();
    tray_icon::Icon::from_rgba(img.into_raw(), w, h).ok()
}

/// Buat ikon tray + menu (Buka / Keluar). Harus dipanggil di main thread.
fn make_tray() -> Option<tray_icon::TrayIcon> {
    use tray_icon::menu::{Menu, MenuItem};
    let menu = Menu::new();
    menu.append(&MenuItem::with_id("open", "Buka Pengingat Shalat", true, None)).ok()?;
    menu.append(&MenuItem::with_id("quit", "Keluar", true, None)).ok()?;
    tray_icon::TrayIconBuilder::new()
        .with_tooltip("Pengingat Shalat")
        .with_icon(tray_icon_image()?)
        .with_menu(Box::new(menu))
        .with_menu_on_left_click(false)
        .build()
        .ok()
}

/// Kembalikan true bila ada permintaan membuka jendela; set QUITTING bila diminta keluar.
fn poll_tray() -> (bool, bool) {
    let mut open = false;
    let mut quit = false;
    while let Ok(ev) = tray_icon::TrayIconEvent::receiver().try_recv() {
        if let tray_icon::TrayIconEvent::Click {
            button: tray_icon::MouseButton::Left,
            button_state: tray_icon::MouseButtonState::Up,
            ..
        } = ev
        {
            open = true;
        }
    }
    while let Ok(ev) = tray_icon::menu::MenuEvent::receiver().try_recv() {
        match ev.id.0.as_str() {
            "open" => open = true,
            "quit" => quit = true,
            _ => {}
        }
    }
    (open, quit)
}

// ---------------------------------------------------------------------------
// Data kota (embed dari data/)
// ---------------------------------------------------------------------------

const CITIES_JSON: &str = include_str!("../data/cities.json");

#[derive(Debug, Clone, Deserialize)]
struct City {
    id: String,
    name: String,
    province: String,
    latitude: f64,
    longitude: f64,
    timezone: String,
}

fn cities() -> Vec<City> {
    serde_json::from_str(CITIES_JSON).expect("cities.json valid")
}

// ---------------------------------------------------------------------------
// Data hadits (embed dari data/)
// ---------------------------------------------------------------------------

const HADITHS_JSON: &str = include_str!("../data/hadiths.json");

#[derive(Debug, Clone, Deserialize)]
struct HadithSource {
    collection: String,
    #[serde(default)]
    number: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct Hadith {
    id: String,
    arabic: String,
    #[serde(rename = "translationId")]
    translation: String,
    source: HadithSource,
    grade: String,
    #[serde(default)]
    #[allow(dead_code)]
    tags: Vec<String>,
    status: String,
}

fn hadiths() -> Vec<Hadith> {
    serde_json::from_str(HADITHS_JSON).expect("hadiths.json valid")
}

fn approved_hadiths() -> Vec<Hadith> {
    hadiths().into_iter().filter(|h| h.status == "approved").collect()
}

/// Hash seed sederhana — sama dengan `selectReminderHadith` di monorepo asal packages/core
/// agar pemilihan hadits konsisten antar-permukaan.
fn seed_hash(seed: &str) -> u32 {
    let mut hash: u32 = 0;
    for ch in seed.chars() {
        hash = hash.wrapping_mul(31).wrapping_add(ch as u32);
    }
    hash
}

/// Pilih hadits pengingat deterministik dari seed; hindari `recent_ids`
/// (riwayat terakhir), fallback ke seluruh pool bila habis.
fn select_hadith<'a>(seed: &str, recent_ids: &[String], pool: &'a [Hadith]) -> Option<&'a Hadith> {
    let candidates: Vec<&Hadith> = pool
        .iter()
        .filter(|h| !recent_ids.contains(&h.id))
        .collect();
    let candidates = if candidates.is_empty() { pool.iter().collect() } else { candidates };
    if candidates.is_empty() {
        return None;
    }
    let idx = (seed_hash(seed) as usize) % candidates.len();
    Some(candidates[idx])
}

fn format_hadith_source(h: &Hadith) -> String {
    match &h.source.number {
        Some(n) => format!("{} No. {} · {}", h.source.collection, n, h.grade),
        None => format!("{} · {}", h.source.collection, h.grade),
    }
}

// ---------------------------------------------------------------------------
// State & persistensi
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Madhhab {
    Shafi,
    Hanafi,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Settings {
    notifications_enabled: bool,
    audio_enabled: bool,
    volume: f32,
    pre_reminder_minutes: u32,
    late_tolerance_minutes: u32,
    imsak_minutes_before: u32,
    asr_madhhab: Madhhab,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            notifications_enabled: true,
            audio_enabled: true,
            volume: 0.8,
            pre_reminder_minutes: 0,
            late_tolerance_minutes: 10,
            imsak_minutes_before: 10,
            asr_madhhab: Madhhab::Shafi,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Persisted {
    city_id: Option<String>,
    settings: Settings,
    /// ID hadits yang sudah ditampilkan/dipicu (hindari pengulangan, maks 7).
    #[serde(default)]
    hadith_history: Vec<String>,
}

fn data_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("PengingatShalat")
}

fn store_path() -> PathBuf {
    data_dir().join("settings.json")
}

fn load_persisted() -> Persisted {
    std::fs::read_to_string(store_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Persisted {
            city_id: None,
            settings: Settings::default(),
            hadith_history: Vec::new(),
        })
}

fn save_persisted(city_id: Option<&str>, settings: &Settings, hadith_history: &[String]) {
    let p = Persisted {
        city_id: city_id.map(str::to_string),
        settings: settings.clone(),
        hadith_history: hadith_history.to_vec(),
    };
    if let Ok(json) = serde_json::to_string_pretty(&p) {
        let _ = std::fs::create_dir_all(data_dir());
        let _ = std::fs::write(store_path(), json);
    }
}

// ---------------------------------------------------------------------------
// Perhitungan waktu shalat (port dari packages/core/src/schedule.ts)
// ---------------------------------------------------------------------------

/// Daftar event harian: kunci, label, waktu lokal (f64 jam), kind, adzan.
#[derive(Debug, Clone)]
struct DayEvent {
    key: &'static str,
    label: &'static str,
    hour: f64,
    obligatory: bool,
    adhan: bool,
}

const LABELS: [(&str, &str); 8] = [
    ("imsak", "Imsak"),
    ("fajr", "Subuh"),
    ("sunrise", "Terbit"),
    ("dhuha", "Dhuha"),
    ("dhuhr", "Dzuhur"),
    ("asr", "Ashar"),
    ("maghrib", "Maghrib"),
    ("isha", "Isya"),
];

fn label_of(key: &str) -> &'static str {
    LABELS
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, l)| *l)
        .unwrap_or("???")
}

fn tz_offset_hours(tz: &str) -> f64 {
    tz.parse::<Tz>()
        .ok()
        .and_then(|t| {
            let now = chrono::Utc::now().with_timezone(&t);
            Some(now.offset().fix().local_minus_utc() as f64 / 3600.0)
        })
        .unwrap_or(7.0)
}

/// Hitung seluruh event untuk satu tanggal lokal di zona lokasi.
fn compute_day(city: &City, date: NaiveDate, settings: &Settings) -> Vec<DayEvent> {
    let tz = city.timezone.parse::<Tz>().unwrap_or(chrono_tz::Asia::Jakarta);
    let local_noon = tz
        .with_ymd_and_hms(date.year(), date.month(), date.day(), 12, 0, 0)
        .single()
        .map(|dt| dt.naive_local());
    let (year, month, day) = match local_noon {
        Some(nl) => (nl.year(), nl.month(), nl.day()),
        None => (date.year(), date.month(), date.day()),
    };

    let params = presets::kemenag();
    let settings_pt = prayer_times_calculator::Settings {
        imsak: AngleOrMinutes::Minutes(settings.imsak_minutes_before as f64),
        dhuhr: AngleOrMinutes::Minutes(0.0),
        asr: match settings.asr_madhhab {
            Madhhab::Shafi => AsrJuristic::Standard,
            Madhhab::Hanafi => AsrJuristic::Hanafi,
        },
        high_lats: HighLatMethod::NightMiddle,
    };
    let request = CalculationRequest {
        year,
        month,
        day,
        lat: city.latitude,
        lng: city.longitude,
        elv: 0.0,
        timezone: tz_offset_hours(&city.timezone),
        params,
        settings: settings_pt,
        offsets: TimeOffsets::default(),
    };
    let times: Times = match PrayerCalculator::calculate(&request) {
        Ok(t) => t,
        Err(_) => return Vec::new(),
    };

    let fajr = times.fajr;
    let sunrise = times.sunrise;
    let dhuhr = times.dhuhr;
    let asr = times.asr;
    let maghrib = times.maghrib;
    let isha = times.isha;

    let mut events: Vec<DayEvent> = Vec::new();
    if times.imsak.is_finite() {
        events.push(DayEvent { key: "imsak", label: "Imsak", hour: times.imsak, obligatory: false, adhan: false });
    }
    if fajr.is_finite() {
        events.push(DayEvent { key: "fajr", label: "Subuh", hour: fajr, obligatory: true, adhan: true });
    }
    if sunrise.is_finite() {
        events.push(DayEvent { key: "sunrise", label: "Terbit", hour: sunrise, obligatory: false, adhan: false });
    }
    // Dhuha: jendela Syuruq+15m hingga Dzuhur-5m; ditandai di awal jendela.
    if sunrise.is_finite() && dhuhr.is_finite() {
        let dhuha_start = sunrise + 15.0 / 60.0;
        if dhuha_start < dhuhr - 5.0 / 60.0 {
            events.push(DayEvent { key: "dhuha", label: "Dhuha", hour: dhuha_start, obligatory: false, adhan: false });
        }
    }
    for (key, hour) in [("dhuhr", dhuhr), ("asr", asr), ("maghrib", maghrib), ("isha", isha)] {
        if hour.is_finite() {
            events.push(DayEvent { key, label: label_of(key), hour, obligatory: true, adhan: true });
        }
    }

    // Tahajud: 2/3 malam terakhir (Maghrib → Subuh berikutnya).
    // Witir: Isya + 60 menit.
    let tomorrow = date.pred_opt().and_then(|d| d.succ_opt());
    let next_fajr = if let Some(dt) = tomorrow {
        let req2 = CalculationRequest {
            year: dt.year(),
            month: dt.month(),
            day: dt.day(),
            ..request
        };
        PrayerCalculator::calculate(&req2).map(|t| t.fajr).unwrap_or(f64::NAN)
    } else {
        f64::NAN
    };
    if maghrib.is_finite() && next_fajr.is_finite() {
        let night = next_fajr + 24.0 - maghrib;
        let tahajud = maghrib + (night * 2.0) / 3.0;
        events.push(DayEvent { key: "tahajud", label: "Tahajud", hour: tahajud, obligatory: false, adhan: false });
    }
    if isha.is_finite() {
        events.push(DayEvent { key: "witir", label: "Witir", hour: isha + 1.0, obligatory: false, adhan: false });
    }

    events.sort_by(|a, b| a.hour.total_cmp(&b.hour));
    events
}

fn format_hour(hour: f64) -> String {
    if !hour.is_finite() {
        return "-----".into();
    }
    let h = hour.floor() as i32;
    let m = ((hour - h as f64) * 60.0).floor() as i32;
    format!("{h:02}:{m:02}")
}

/// Sisa waktu sampai `hour` (f64 jam) sejak `now` (f64 jam), dalam detik.
fn seconds_until(hour: f64, now_hour: f64) -> i64 {
    let mut diff = hour - now_hour;
    if diff < 0.0 {
        diff += 24.0;
    }
    (diff * 3600.0).round() as i64
}

fn format_duration(total_secs: i64) -> String {
    let h = total_secs / 3600;
    let m = (total_secs % 3600) / 60;
    let s = total_secs % 60;
    if h > 0 {
        format!("{h:02}:{m:02}:{s:02}")
    } else {
        format!("{m:02}:{s:02}")
    }
}

// ---------------------------------------------------------------------------
// Audio (rodio)
// ---------------------------------------------------------------------------

fn play_adzan(is_fajr: bool, volume: f32) {
    let file = if is_fajr { "adzan-subuh.mp3" } else { "adzan-reguler.mp3" };
    let path = asset_path(file);
    if !path.exists() {
        return;
    }
    std::thread::spawn(move || {
        // Sink harus tetap hidup selama pemutaran; player memblokir di sleep_until_end.
        if let Ok(sink) = rodio::DeviceSinkBuilder::open_default_sink() {
            if let Ok(file) = std::fs::File::open(&path) {
                let reader = std::io::BufReader::new(file);
                if let Ok(player) = rodio::play(sink.mixer(), reader) {
                    player.set_volume(volume.clamp(0.0, 1.0));
                    player.sleep_until_end();
                }
            }
        }
    });
}

fn asset_path(name: &str) -> PathBuf {
    // Saat dev: cwd = apps/desktop. Saat rilis: exe di target/release.
    let mut candidates = vec![
        PathBuf::from("assets").join("audio").join(name),
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("assets").join("audio").join(name),
    ];
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("assets").join("audio").join(name));
        }
    }
    candidates.retain(|p| p.exists());
    candidates.first().cloned().unwrap_or_else(|| PathBuf::from(name))
}

// ---------------------------------------------------------------------------
// Jadwal puasa (kalender Hijriah tabular; bisa selisih 1 hari dari sidang isbat Kemenag)
// ---------------------------------------------------------------------------

const HIJRI_MONTHS: [&str; 12] = [
    "Muharram", "Safar", "Rabiul Awal", "Rabiul Akhir", "Jumadil Awal", "Jumadil Akhir",
    "Rajab", "Sya'ban", "Ramadan", "Syawal", "Dzulqa'dah", "Dzulhijjah",
];

/// Tanggal Masehi -> Hijriah (tahun, bulan, hari), algoritma kalender sipil tabular.
fn to_hijri(date: NaiveDate) -> (i64, i64, i64) {
    let jd = date.num_days_from_ce() as i64 + 1_721_425;
    let mut l = jd - 1_948_440 + 10_632;
    let n = (l - 1) / 10_631;
    l = l - 10_631 * n + 354;
    let j = ((10_985 - l) / 5_316) * ((50 * l) / 17_719) + (l / 5_670) * ((43 * l) / 15_238);
    l = l - ((30 - j) / 15) * ((17_719 * j) / 50) - (j / 16) * ((15_238 * j) / 43) + 29;
    let m = (24 * l) / 709;
    let d = l - (709 * m) / 24;
    let y = 30 * n + j - 30;
    (y, m, d)
}

fn format_hijri(date: NaiveDate) -> String {
    let (y, m, d) = to_hijri(date);
    format!("{} {} {} H", d, HIJRI_MONTHS[(m.clamp(1, 12) - 1) as usize], y)
}

/// Puasa yang dianjurkan/wajib pada tanggal itu (kosong bila tidak ada).
fn fasting_labels(date: NaiveDate) -> Vec<&'static str> {
    let (_, m, d) = to_hijri(date);
    if m == 9 {
        return vec!["Puasa Ramadan"];
    }
    // Haram berpuasa: 1 Syawal dan 10-13 Dzulhijjah.
    if (m == 10 && d == 1) || (m == 12 && (10..=13).contains(&d)) {
        return Vec::new();
    }
    let mut out = Vec::new();
    if m == 12 && d == 9 {
        out.push("Puasa Arafah");
    }
    if m == 1 && d == 9 {
        out.push("Puasa Tasu'a");
    }
    if m == 1 && d == 10 {
        out.push("Puasa Asyura");
    }
    if (13..=15).contains(&d) {
        out.push("Ayyamul Bidh");
    }
    if m == 10 && d >= 2 {
        out.push("Puasa 6 hari Syawal");
    }
    match date.weekday() {
        chrono::Weekday::Mon => out.push("Puasa Senin"),
        chrono::Weekday::Thu => out.push("Puasa Kamis"),
        _ => {}
    }
    out
}

/// `count` hari puasa terdekat mulai dari `from` (inklusif).
fn upcoming_fasting(from: NaiveDate, count: usize) -> Vec<(NaiveDate, Vec<&'static str>)> {
    let mut out = Vec::new();
    let mut day = from;
    for _ in 0..400 {
        let labels = fasting_labels(day);
        if !labels.is_empty() {
            out.push((day, labels));
            if out.len() >= count {
                break;
            }
        }
        day = match day.succ_opt() {
            Some(d) => d,
            None => break,
        };
    }
    out
}

fn relative_day(from: NaiveDate, to: NaiveDate) -> String {
    match (to - from).num_days() {
        0 => "Hari ini".into(),
        1 => "Besok".into(),
        n => format!("{n} hari lagi"),
    }
}

// ---------------------------------------------------------------------------
// Kota default dari perangkat (zona waktu sistem)
// ---------------------------------------------------------------------------

fn default_city_for_device() -> Option<City> {
    let tz = iana_time_zone::get_timezone().unwrap_or_else(|_| "Asia/Jakarta".into());
    let all = cities();
    let slug = tz.split('/').nth(1).unwrap_or("").to_lowercase();
    all.iter()
        .find(|c| c.timezone == tz && c.id == slug)
        .or_else(|| all.iter().find(|c| c.timezone == tz))
        .or_else(|| all.iter().find(|c| c.id == "jakarta"))
        .or_else(|| all.first())
        .cloned()
}

// ---------------------------------------------------------------------------
// Aplikasi
// ---------------------------------------------------------------------------

const WIDGET_W: f32 = 380.0;
const WIDGET_H: f32 = 620.0;

// Palet modern dark emerald & warm gold.
const BG_TOP: u32 = 0x0D2E29;       // Deep Emerald glow
const BG_BOTTOM: u32 = 0x061513;    // Obsidian Emerald
const BG_CARD: u32 = 0x0C2320;      // Elevated glass card
const BG_CARD_ALT: u32 = 0x12322D;  // Secondary surface
const GOLD: u32 = 0xE8C78A;         // Bright Warm Gold
const GOLD_DEEP: u32 = 0xC89D54;    // Rich Gold accent
const TEXT_MAIN: u32 = 0xF5F3EC;    // Crisp Warm Ivory
const TEXT_MUTED: u32 = 0x8BA6A0;   // Soft Sage Muted
const TEXT_DIM: u32 = 0x56706B;     // Dimmed past items
const BORDER_GLASS: u32 = 0xFFFFFF16;
const BORDER_GOLD: u32 = 0xE8C78A40;
const PILL_BG: u32 = 0xFFFFFF12;
const SEG_OFF: u32 = 0xFFFFFF18;
const DARK_INK: u32 = 0x071A17;

fn format_minutes_left(total_secs: i64) -> String {
    let mins = (total_secs + 59) / 60;
    if mins < 60 {
        format!("{mins} mnt lagi")
    } else {
        let h = mins / 60;
        let m = mins % 60;
        if m == 0 {
            format!("{h} jam lagi")
        } else {
            format!("{h} jam {m} mnt lagi")
        }
    }
}

struct Widget {
    city: Option<City>,
    settings: Settings,
    events: Vec<DayEvent>,
    now_hour: f64,
    today: String,
    /// Kunci event yang sudah dipicu hari ini (idempoten).
    fired: Vec<String>,
    /// Kunci pre-reminder yang sudah dipicu hari ini.
    pre_fired: Vec<String>,
    show_cities: bool,
    /// Offset pilihan hadits manual saat pengguna klik tombol ganti.
    hadith_offset: usize,
    /// ID hadits yang sudah dipicu/ditampilkan (hindari pengulangan, maks 7).
    hadith_history: Vec<String>,
}

impl Widget {
    fn new(city_id: Option<String>, settings: Settings, hadith_history: Vec<String>) -> Self {
        let mut widget = Self {
            city: None,
            settings,
            events: Vec::new(),
            now_hour: 0.0,
            today: String::new(),
            fired: Vec::new(),
            pre_fired: Vec::new(),
            show_cities: false,
            hadith_offset: 0,
            hadith_history,
        };
        if let Some(id) = city_id {
            if let Some(city) = cities().into_iter().find(|c| c.id == id) {
                widget.city = Some(city);
            }
        }
        if widget.city.is_none() {
            widget.city = default_city_for_device();
            widget.persist();
        }
        widget
    }

    /// Hadits hari ini — deterministik dari tanggal (bisa digeser via hadith_offset).
    fn hadith_today(&self) -> Option<Hadith> {
        let pool = approved_hadiths();
        if pool.is_empty() {
            return None;
        }
        let seed = format!("{}:today", self.today);
        let base_idx = (seed_hash(&seed) as usize) % pool.len();
        Some(pool[(base_idx + self.hadith_offset) % pool.len()].clone())
    }

    /// Progres (0.0..=1.0) dari waktu shalat sebelumnya menuju waktu shalat berikutnya.
    fn progress_to_next(&self) -> f32 {
        let Some(next) = self.next_event() else {
            return 1.0;
        };
        let prev_hour = self
            .events
            .iter()
            .rev()
            .find(|e| e.hour <= self.now_hour)
            .map(|e| e.hour)
            .unwrap_or(0.0);
        let span = (next.hour - prev_hour).max(0.01);
        ((self.now_hour - prev_hour) / span).clamp(0.0, 1.0) as f32
    }

    fn current_tz(&self) -> Tz {
        self.city
            .as_ref()
            .and_then(|c| c.timezone.parse::<Tz>().ok())
            .unwrap_or(chrono_tz::Asia::Jakarta)
    }

    fn refresh_times(&mut self) {
        let Some(city) = self.city.clone() else {
            self.events.clear();
            return;
        };
        let tz = self.current_tz();
        let now = chrono::Utc::now().with_timezone(&tz);
        self.now_hour = now.hour() as f64
            + now.minute() as f64 / 60.0
            + now.second() as f64 / 3600.0;
        self.today = now.format("%Y-%m-%d").to_string();
        self.events = compute_day(&city, now.date_naive(), &self.settings);
    }

    fn next_event(&self) -> Option<&DayEvent> {
        self.events.iter().find(|e| e.hour > self.now_hour)
    }

    fn fire(&mut self, event: &DayEvent, cx: &mut Context<Self>) {
        let key = format!("{}:{}", self.today, event.key);
        if self.fired.contains(&key) {
            return;
        }
        self.fired.push(key.clone());
        if !self.settings.notifications_enabled {
            return;
        }
        let title = format!("Waktu {} telah masuk", event.label);
        // Hadits pengingat untuk event adzan (hindari pengulangan, §7.6).
        let hadith = if event.adhan {
            self.pick_reminder_hadith(event.key)
        } else {
            None
        };
        let body = if event.obligatory {
            let mut text = format!("Segera laksanakan shalat {}. Barakallahu fiik.", event.label);
            if let Some(h) = &hadith {
                text.push_str(&format!("\n“{}” — {}", h.translation, h.source.collection));
            }
            text
        } else {
            format!("Pengingat {}: {}", event.label, format_hour(event.hour))
        };
        cx.show_system_notification(SystemNotification {
            tag: format!("pengingat-shalat-{}", key).into(),
            title: title.into(),
            body: body.into(),
            actions: Vec::new(),
        });
        if event.adhan && self.settings.audio_enabled {
            play_adzan(event.key == "fajr", self.settings.volume);
        }
        self.persist();
    }

    fn persist(&self) {
        save_persisted(
            self.city.as_ref().map(|c| c.id.as_str()),
            &self.settings,
            &self.hadith_history,
        );
    }

    /// Pilih hadits pengingat untuk event yang baru dipicu (hindari 7 riwayat
    /// terakhir, sama dengan ekstensi §7.6) dan simpan ke riwayat.
    fn pick_reminder_hadith(&mut self, event_key: &str) -> Option<Hadith> {
        let pool = approved_hadiths();
        let seed = format!("{}:{}", self.today, event_key);
        let recent: Vec<String> = self.hadith_history.iter().cloned().collect();
        let hadith = select_hadith(&seed, &recent, &pool)?.clone();
        self.hadith_history.retain(|id| id != &hadith.id);
        self.hadith_history.push(hadith.id.clone());
        if self.hadith_history.len() > 7 {
            let excess = self.hadith_history.len() - 7;
            self.hadith_history.drain(0..excess);
        }
        Some(hadith)
    }

    /// Tandai semua event yang sudah lewat sebagai sudah dipicu tanpa notifikasi.
    /// Dipakai saat start / ganti kota agar tidak banjir notifikasi untuk waktu yang lewat.
    fn mark_past_fired(&mut self) {
        for e in &self.events {
            if e.hour <= self.now_hour {
                let key = format!("{}:{}", self.today, e.key);
                if !self.fired.contains(&key) {
                    self.fired.push(key);
                }
            }
        }
    }
}

impl Render for Widget {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl gpui::IntoElement {
        let now_label = format!(
            "{:02}:{:02}",
            self.now_hour as i32,
            ((self.now_hour % 1.0) * 60.0) as i32
        );
        let next = self.next_event().cloned();
        let next_key: Option<&'static str> = next.as_ref().map(|e| e.key);
        let secs_left = next.as_ref().map(|e| seconds_until(e.hour, self.now_hour));
        let countdown = secs_left.map(format_duration);
        let next_adhan = next.as_ref().map(|e| e.adhan).unwrap_or(false);
        let next_hour = next.as_ref().map(|e| e.hour).unwrap_or(0.0);
        let next_label = next.as_ref().map(|e| e.label).unwrap_or("");

        // Tick 1 detik: perbarui jam & picu event yang waktunya telah tiba.
        let due: Vec<DayEvent> = self
            .events
            .iter()
            .filter(|e| {
                e.hour <= self.now_hour
                    && !self.fired.contains(&format!("{}:{}", self.today, e.key))
            })
            .cloned()
            .collect();
        for event in due {
            self.fire(&event, cx);
        }
        // Pre-reminder: notifikasi sekali saat jendela pre-reminder event adzan berikutnya tercapai.
        if self.settings.pre_reminder_minutes > 0 && next_adhan {
            let pre = next_hour - self.settings.pre_reminder_minutes as f64 / 60.0;
            if self.now_hour >= pre && self.now_hour < next_hour {
                let pkey = format!("{}:pre:{}", self.today, next_key.unwrap_or(""));
                if !self.pre_fired.contains(&pkey) {
                    self.pre_fired.push(pkey.clone());
                    if self.settings.notifications_enabled {
                        cx.show_system_notification(SystemNotification {
                            tag: format!("pengingat-shalat-{}", pkey).into(),
                            title: format!("Menuju waktu {}", next_label).into(),
                            body: format!(
                                "{} menit lagi menuju {}.",
                                self.settings.pre_reminder_minutes, next_label
                            )
                            .into(),
                            actions: Vec::new(),
                        });
                    }
                }
            }
        }

        let vp = window.viewport_size();
        let vw = f32::from(vp.width);
        let vh = f32::from(vp.height);
        let is_compact = vh < 340.0;
        let is_wide = vw >= 680.0 && !is_compact;

        let city_name = self
            .city
            .as_ref()
            .map(|c| c.name.clone())
            .unwrap_or_else(|| "Pilih kota".into());
        let hijri_label = NaiveDate::parse_from_str(&self.today, "%Y-%m-%d")
            .map(format_hijri)
            .unwrap_or_default();

        let header = div()
            .flex()
            .flex_shrink_0()
            .items_center()
            .justify_between()
            .px_3()
            .py_2()
            .border_b_1()
            .border_color(rgba(BORDER_GLASS))
            .on_mouse_down(MouseButton::Left, |_, window, _| {
                window.start_window_move();
            })
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(
                        div()
                            .text_sm()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(TEXT_MAIN))
                            .child("Pengingat Shalat"),
                    )
                    .child(
                        div()
                            .px_2()
                            .py_0p5()
                            .rounded_full()
                            .bg(rgba(PILL_BG))
                            .text_xs()
                            .text_color(rgb(GOLD))
                            .child(format!("📍 {city_name}")),
                    ),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .child(
                        div()
                            .text_xs()
                            .text_color(rgb(TEXT_MUTED))
                            .child(if is_wide {
                                format!("{} · {}", self.today, hijri_label)
                            } else {
                                hijri_label.clone()
                            }),
                    )
                    .child(
                        div()
                            .text_sm()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(GOLD))
                            .child(now_label),
                    )
                    .child(
                        div()
                            .id("btn-kota")
                            .px_2()
                            .py_0p5()
                            .rounded_full()
                            .bg(rgba(PILL_BG))
                            .border_1()
                            .border_color(rgba(BORDER_GLASS))
                            .text_xs()
                            .text_color(rgb(TEXT_MAIN))
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.show_cities = !this.show_cities;
                                cx.notify();
                            }))
                            .child(if self.show_cities { "Tutup" } else { "Kota" }),
                    ),
            );

        let body: gpui::AnyElement = if self.show_cities {
            self.render_city_list(cx)
        } else if is_compact {
            self.render_compact(countdown, secs_left, vw, cx)
        } else if is_wide {
            self.render_full_width(countdown, secs_left, cx)
        } else {
            self.render_standard(countdown, secs_left, cx)
        };

        div()
            .flex()
            .flex_col()
            .size_full()
            .bg(linear_gradient(
                145.0,
                linear_color_stop(rgb(BG_TOP), 0.0),
                linear_color_stop(rgb(BG_BOTTOM), 1.0),
            ))
            .text_color(rgb(TEXT_MAIN))
            .font_family("Segoe UI")
            .overflow_hidden()
            .child(header)
            .child(body)
    }
}

impl Widget {
    /// Bilah progres tersegmentasi bergaya widget modern (16 segmen).
    fn render_progress_bar(&self) -> gpui::AnyElement {
        let progress = self.progress_to_next();
        let total = 16usize;
        let filled = ((progress * total as f32).round() as usize).clamp(1, total);
        let mut bar = div().flex().items_center().gap_1().w_full();
        for i in 0..total {
            let color = if i + 1 == filled {
                rgba((GOLD << 8) | 0xFF)
            } else if i < filled {
                rgba((GOLD_DEEP << 8) | 0xDD)
            } else {
                rgba(SEG_OFF)
            };
            bar = bar.child(div().flex_1().h(px(5.0)).rounded_full().bg(color));
        }
        bar.into_any()
    }

    /// Mode Compact / Mini (saat jendela diperkecil, tinggi < 340px):
    /// 1 kartu modern menampilkan hitung mundur + menit lagi, jadwal puasa, dan hadits ringkas.
    fn render_compact(
        &self,
        countdown: Option<String>,
        secs_left: Option<i64>,
        vw: f32,
        cx: &mut Context<Self>,
    ) -> gpui::AnyElement {
        let next = self.next_event();
        let today_date = NaiveDate::parse_from_str(&self.today, "%Y-%m-%d").ok();
        let next_fast = today_date.and_then(|d| upcoming_fasting(d, 1).into_iter().next());
        let hadith = self.hadith_today();

        let left_hero = div()
            .flex()
            .flex_col()
            .flex_1()
            .justify_between()
            .gap_2()
            .p_3()
            .rounded_xl()
            .bg(linear_gradient(
                135.0,
                linear_color_stop(rgb(BG_CARD_ALT), 0.0),
                linear_color_stop(rgb(BG_CARD), 1.0),
            ))
            .border_1()
            .border_color(rgba(BORDER_GOLD))
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(TEXT_MUTED))
                            .child(match next {
                                Some(e) => format!("MENUJU {}", e.label.to_uppercase()),
                                None => "HARI INI SELESAI".into(),
                            }),
                    )
                    .child(
                        div()
                            .px_2()
                            .py_0p5()
                            .rounded_full()
                            .bg(rgba(PILL_BG))
                            .text_xs()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(GOLD))
                            .child(match secs_left {
                                Some(s) => format_minutes_left(s),
                                None => "Selesai".into(),
                            }),
                    ),
            )
            .child(
                div()
                    .flex()
                    .items_baseline()
                    .justify_between()
                    .child(
                        div()
                            .text_3xl()
                            .font_weight(FontWeight::BOLD)
                            .text_color(rgb(GOLD))
                            .child(countdown.unwrap_or_else(|| "--:--".into())),
                    )
                    .child(
                        div()
                            .text_sm()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(TEXT_MAIN))
                            .child(next.map(|e| format_hour(e.hour)).unwrap_or_default()),
                    ),
            )
            .child(self.render_progress_bar());

        let mut right_col = div().flex().flex_col().flex_1().gap_2();

        if let (Some(td), Some((fdate, flabels))) = (today_date, next_fast) {
            let (_, m, d) = to_hijri(fdate);
            let hijri = format!("{} {}", d, &HIJRI_MONTHS[(m.clamp(1, 12) - 1) as usize][..3]);
            right_col = right_col.child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_2()
                    .px_3()
                    .py_2()
                    .rounded_xl()
                    .bg(rgb(BG_CARD))
                    .border_1()
                    .border_color(rgba(BORDER_GLASS))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .text_color(rgb(GOLD))
                                    .child(format!("🌙 {}", relative_day(td, fdate))),
                            )
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(rgb(TEXT_MAIN))
                                    .child(flabels.join(" · ")),
                            ),
                    )
                    .child(div().text_xs().text_color(rgb(TEXT_MUTED)).child(hijri)),
            );
        }

        if let Some(h) = hadith {
            right_col = right_col.child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .px_3()
                    .py_2()
                    .rounded_xl()
                    .bg(rgb(BG_CARD))
                    .border_1()
                    .border_color(rgba(BORDER_GLASS))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .text_xs()
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .text_color(rgb(GOLD))
                                    .child("HADITS"),
                            )
                            .child(
                                div()
                                    .id("btn-hadith-compact")
                                    .text_xs()
                                    .text_color(rgb(TEXT_MUTED))
                                    .cursor_pointer()
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.hadith_offset = this.hadith_offset.wrapping_add(1);
                                        cx.notify();
                                    }))
                                    .child("↻"),
                            ),
                    )
                    .child(div().text_xs().text_color(rgb(GOLD)).child(h.arabic))
                    .child(div().text_xs().text_color(rgb(TEXT_MUTED)).child(h.translation)),
            );
        }

        let mut container = div()
            .id("compact-scroll")
            .flex()
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .p_3()
            .gap_2();

        if vw >= 420.0 {
            container = container.flex_row().child(left_hero).child(right_col);
        } else {
            container = container.flex_col().child(left_hero).child(right_col);
        }

        container.into_any()
    }

    /// Mode Standard Vertikal (lebar < 680px, tinggi >= 340px):
    /// Hadits di atas → Hero Countdown → Jadwal Shalat → Jadwal Puasa → Kontrol Cepat.
    fn render_standard(
        &self,
        countdown: Option<String>,
        secs_left: Option<i64>,
        cx: &mut Context<Self>,
    ) -> gpui::AnyElement {
        div()
            .id("schedule-scroll")
            .flex()
            .flex_col()
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .px_3()
            .py_2()
            .gap_2()
            .child(self.render_hadith_card(cx))
            .child(self.render_hero_card(countdown, secs_left))
            .child(self.render_prayer_list(false))
            .child(self.render_fasting_card(3))
            .child(self.render_quick_controls(false, cx))
            .into_any()
    }

    /// Mode Full Width / Bento Dashboard (lebar >= 680px, tinggi >= 340px):
    /// 2 kolom modern menampilkan fitur lengkap tanpa perlu bolak-balik tab.
    fn render_full_width(
        &self,
        countdown: Option<String>,
        secs_left: Option<i64>,
        cx: &mut Context<Self>,
    ) -> gpui::AnyElement {
        let left_col = div()
            .id("bento-left")
            .flex()
            .flex_col()
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .gap_3()
            .child(self.render_hadith_card(cx))
            .child(self.render_hero_card(countdown, secs_left))
            .child(self.render_fasting_card(5));

        let right_col = div()
            .id("bento-right")
            .flex()
            .flex_col()
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .gap_3()
            .child(self.render_prayer_list(true))
            .child(self.render_quick_controls(true, cx));

        div()
            .flex()
            .flex_row()
            .flex_1()
            .min_h_0()
            .p_3()
            .gap_3()
            .child(left_col)
            .child(right_col)
            .into_any()
    }

    /// Kartu Hero Countdown dengan bilah progres tersegmentasi.
    fn render_hero_card(
        &self,
        countdown: Option<String>,
        secs_left: Option<i64>,
    ) -> gpui::AnyElement {
        let next = self.next_event();
        if let (Some(next), Some(countdown)) = (next, countdown) {
            div()
                .flex()
                .flex_col()
                .flex_shrink_0()
                .gap_2()
                .p_3()
                .rounded_xl()
                .bg(linear_gradient(
                    135.0,
                    linear_color_stop(rgb(BG_CARD_ALT), 0.0),
                    linear_color_stop(rgb(BG_CARD), 1.0),
                ))
                .border_1()
                .border_color(rgba(BORDER_GOLD))
                .child(
                    div()
                        .flex()
                        .items_center()
                        .justify_between()
                        .child(
                            div()
                                .text_xs()
                                .font_weight(FontWeight::SEMIBOLD)
                                .text_color(rgb(TEXT_MUTED))
                                .child(format!("MENUJU {}", next.label.to_uppercase())),
                        )
                        .child(
                            div()
                                .px_2()
                                .py_0p5()
                                .rounded_full()
                                .bg(rgba(PILL_BG))
                                .text_xs()
                                .font_weight(FontWeight::SEMIBOLD)
                                .text_color(rgb(GOLD))
                                .child(secs_left.map(format_minutes_left).unwrap_or_default()),
                        ),
                )
                .child(
                    div()
                        .flex()
                        .items_baseline()
                        .justify_between()
                        .child(
                            div()
                                .text_3xl()
                                .font_weight(FontWeight::BOLD)
                                .text_color(rgb(GOLD))
                                .child(countdown),
                        )
                        .child(
                            div()
                                .text_base()
                                .font_weight(FontWeight::SEMIBOLD)
                                .text_color(rgb(TEXT_MAIN))
                                .child(format_hour(next.hour)),
                        ),
                )
                .child(self.render_progress_bar())
                .into_any()
        } else {
            div()
                .flex_shrink_0()
                .p_3()
                .rounded_xl()
                .bg(rgb(BG_CARD))
                .border_1()
                .border_color(rgba(BORDER_GLASS))
                .text_sm()
                .text_color(rgb(TEXT_MUTED))
                .child("Jadwal hari ini selesai · Barakallahu fiikum")
                .into_any()
        }
    }

    /// Daftar jadwal shalat harian; saat `expanded` menampilkan badge status.
    fn render_prayer_list(&self, expanded: bool) -> gpui::AnyElement {
        let next = self.next_event();
        let mut card = div()
            .flex()
            .flex_col()
            .flex_shrink_0()
            .gap_1()
            .p_3()
            .rounded_xl()
            .bg(rgb(BG_CARD))
            .border_1()
            .border_color(rgba(BORDER_GLASS))
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .pb_1()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(GOLD))
                            .child("JADWAL SHALAT HARI INI"),
                    )
                    .child(
                        div()
                            .text_xs()
                            .text_color(rgb(TEXT_MUTED))
                            .child(self.today.clone()),
                    ),
            );

        for event in &self.events {
            let is_next = next.map(|n| n.key == event.key).unwrap_or(false);
            let is_past = event.hour <= self.now_hour;
            let row_bg = if is_next {
                linear_gradient(
                    135.0,
                    linear_color_stop(rgb(GOLD), 0.0),
                    linear_color_stop(rgb(GOLD_DEEP), 1.0),
                )
            } else {
                rgba(PILL_BG).into()
            };
            let label_color = if is_next {
                rgb(DARK_INK)
            } else if is_past {
                rgb(TEXT_DIM)
            } else {
                rgb(TEXT_MAIN)
            };
            let time_color = if is_next {
                rgb(DARK_INK)
            } else if is_past {
                rgb(TEXT_DIM)
            } else {
                rgb(GOLD)
            };

            let mut row = div()
                .flex()
                .items_center()
                .justify_between()
                .px_3()
                .py_1p5()
                .rounded_lg()
                .bg(row_bg)
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .child(
                            div()
                                .text_sm()
                                .font_weight(if is_next { FontWeight::BOLD } else { FontWeight::NORMAL })
                                .text_color(label_color)
                                .child(event.label.to_string()),
                        )
                        .when(expanded && is_next, |d| {
                            d.child(
                                div()
                                    .px_1p5()
                                    .rounded_full()
                                    .bg(rgba(0x071A1733))
                                    .text_xs()
                                    .text_color(rgb(DARK_INK))
                                    .child("Berikutnya"),
                            )
                        }),
                )
                .child(
                    div()
                        .text_sm()
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(time_color)
                        .child(format_hour(event.hour)),
                );

            if expanded && !is_next {
                let status = if is_past { "Selesai" } else if event.obligatory { "Wajib" } else { "Sunnah" };
                row = row.child(
                    div()
                        .text_xs()
                        .text_color(rgb(TEXT_DIM))
                        .child(status),
                );
            }
            card = card.child(row);
        }

        card.into_any()
    }

    /// Kartu jadwal puasa: `count` hari puasa terdekat.
    fn render_fasting_card(&self, count: usize) -> gpui::AnyElement {
        let Ok(today) = NaiveDate::parse_from_str(&self.today, "%Y-%m-%d") else {
            return div().into_any();
        };
        let mut card = div()
            .flex()
            .flex_col()
            .flex_shrink_0()
            .gap_1()
            .p_3()
            .rounded_xl()
            .bg(rgb(BG_CARD))
            .border_1()
            .border_color(rgba(BORDER_GLASS))
            .child(
                div()
                    .text_xs()
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(GOLD))
                    .pb_1()
                    .child("🌙 JADWAL PUASA"),
            );
        for (i, (date, labels)) in upcoming_fasting(today, count).into_iter().enumerate() {
            let (_, m, d) = to_hijri(date);
            let hijri = format!("{} {}", d, &HIJRI_MONTHS[(m.clamp(1, 12) - 1) as usize][..3]);
            let text_color = if i == 0 { TEXT_MAIN } else { TEXT_MUTED };
            card = card.child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .px_2()
                    .py_1()
                    .rounded_lg()
                    .bg(if i == 0 { rgba(PILL_BG) } else { rgba(0x00000000) })
                    .child(
                        div()
                            .w(px(72.0))
                            .text_xs()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(GOLD))
                            .child(relative_day(today, date)),
                    )
                    .child(
                        div()
                            .flex_1()
                            .text_xs()
                            .font_weight(if i == 0 { FontWeight::SEMIBOLD } else { FontWeight::NORMAL })
                            .text_color(rgb(text_color))
                            .child(labels.join(" · ")),
                    )
                    .child(div().text_xs().text_color(rgb(TEXT_DIM)).child(hijri)),
            );
        }
        card.into_any()
    }

    /// Kartu hadits hari ini (dengan tombol ganti hadits ↻).
    fn render_hadith_card(&self, cx: &mut Context<Self>) -> gpui::AnyElement {
        let Some(h) = self.hadith_today() else {
            return div().into_any();
        };
        div()
            .flex()
            .flex_col()
            .flex_shrink_0()
            .gap_1()
            .p_3()
            .rounded_xl()
            .bg(rgb(BG_CARD))
            .border_1()
            .border_color(rgba(BORDER_GOLD))
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_xs()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(GOLD))
                            .child("HADITS HARI INI"),
                    )
                    .child(
                        div()
                            .id("btn-next-hadith")
                            .px_2()
                            .py_0p5()
                            .rounded_full()
                            .bg(rgba(PILL_BG))
                            .text_xs()
                            .text_color(rgb(GOLD))
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.hadith_offset = this.hadith_offset.wrapping_add(1);
                                cx.notify();
                            }))
                            .child("↻ Ganti"),
                    ),
            )
            .child(div().text_sm().text_color(rgb(GOLD)).child(h.arabic.clone()))
            .child(div().text_xs().text_color(rgb(TEXT_MAIN)).child(h.translation.clone()))
            .child(div().text_xs().text_color(rgb(TEXT_MUTED)).child(format_hadith_source(&h)))
            .into_any()
    }

    /// Kontrol cepat (dan pengaturan tambahan saat mode Full Width).
    fn render_quick_controls(&self, expanded: bool, cx: &mut Context<Self>) -> gpui::AnyElement {
        let audio_on = self.settings.audio_enabled;
        let notif_on = self.settings.notifications_enabled;
        let madhhab_label = match self.settings.asr_madhhab {
            Madhhab::Shafi => "Syafi'i",
            Madhhab::Hanafi => "Hanafi",
        };
        let pre_label = if self.settings.pre_reminder_minutes == 0 {
            "Off".into()
        } else {
            format!("{} mnt", self.settings.pre_reminder_minutes)
        };
        let is_next_fajr = self.next_event().map(|e| e.key == "fajr").unwrap_or(false);
        let volume = self.settings.volume;

        let mut card = div()
            .flex()
            .flex_col()
            .flex_shrink_0()
            .gap_2()
            .p_3()
            .rounded_xl()
            .bg(rgb(BG_CARD))
            .border_1()
            .border_color(rgba(BORDER_GLASS))
            .child(
                div()
                    .text_xs()
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(GOLD))
                    .child(if expanded { "KONTROL & PENGATURAN" } else { "KONTROL CEPAT" }),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .gap_2()
                    .child(
                        div()
                            .id("btn-tes-adzan")
                            .flex_1()
                            .py_1p5()
                            .px_2()
                            .rounded_lg()
                            .bg(rgba(PILL_BG))
                            .border_1()
                            .border_color(rgba(BORDER_GOLD))
                            .text_xs()
                            .text_color(rgb(GOLD))
                            .cursor_pointer()
                            .on_click(cx.listener(move |_, _, _, _| {
                                play_adzan(is_next_fajr, volume);
                            }))
                            .child("▶ Tes Adzan"),
                    )
                    .child(
                        div()
                            .id("btn-toggle-audio")
                            .flex_1()
                            .py_1p5()
                            .px_2()
                            .rounded_lg()
                            .bg(if audio_on { rgba(0xC89D5430) } else { rgba(PILL_BG) })
                            .border_1()
                            .border_color(if audio_on { rgba(BORDER_GOLD) } else { rgba(BORDER_GLASS) })
                            .text_xs()
                            .text_color(if audio_on { rgb(GOLD) } else { rgb(TEXT_MUTED) })
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.settings.audio_enabled = !this.settings.audio_enabled;
                                this.persist();
                                cx.notify();
                            }))
                            .child(if audio_on { "🔊 Adzan ON" } else { "🔇 Adzan OFF" }),
                    )
                    .child(
                        div()
                            .id("btn-toggle-notif")
                            .flex_1()
                            .py_1p5()
                            .px_2()
                            .rounded_lg()
                            .bg(if notif_on { rgba(0xC89D5430) } else { rgba(PILL_BG) })
                            .border_1()
                            .border_color(if notif_on { rgba(BORDER_GOLD) } else { rgba(BORDER_GLASS) })
                            .text_xs()
                            .text_color(if notif_on { rgb(GOLD) } else { rgb(TEXT_MUTED) })
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.settings.notifications_enabled = !this.settings.notifications_enabled;
                                this.persist();
                                cx.notify();
                            }))
                            .child(if notif_on { "🔔 Notif ON" } else { "🔕 Notif OFF" }),
                    ),
            );

        if expanded {
            card = card.child(
                div()
                    .flex()
                    .flex_row()
                    .gap_2()
                    .child(
                        div()
                            .id("btn-madhhab")
                            .flex_1()
                            .flex()
                            .items_center()
                            .justify_between()
                            .px_3()
                            .py_1p5()
                            .rounded_lg()
                            .bg(rgba(PILL_BG))
                            .border_1()
                            .border_color(rgba(BORDER_GLASS))
                            .text_xs()
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.settings.asr_madhhab = match this.settings.asr_madhhab {
                                    Madhhab::Shafi => Madhhab::Hanafi,
                                    Madhhab::Hanafi => Madhhab::Shafi,
                                };
                                this.refresh_times();
                                this.persist();
                                cx.notify();
                            }))
                            .child(div().text_color(rgb(TEXT_MUTED)).child("Mazhab Ashar"))
                            .child(div().font_weight(FontWeight::SEMIBOLD).text_color(rgb(GOLD)).child(madhhab_label)),
                    )
                    .child(
                        div()
                            .id("btn-prereminder")
                            .flex_1()
                            .flex()
                            .items_center()
                            .justify_between()
                            .px_3()
                            .py_1p5()
                            .rounded_lg()
                            .bg(rgba(PILL_BG))
                            .border_1()
                            .border_color(rgba(BORDER_GLASS))
                            .text_xs()
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.settings.pre_reminder_minutes = match this.settings.pre_reminder_minutes {
                                    0 => 5,
                                    5 => 10,
                                    10 => 15,
                                    _ => 0,
                                };
                                this.persist();
                                cx.notify();
                            }))
                            .child(div().text_color(rgb(TEXT_MUTED)).child("Pre-reminder"))
                            .child(div().font_weight(FontWeight::SEMIBOLD).text_color(rgb(GOLD)).child(pre_label)),
                    ),
            );
        }

        card.into_any()
    }

    fn render_city_list(&self, cx: &mut Context<Self>) -> gpui::AnyElement {
        let mut col = div()
            .id("city-scroll")
            .flex()
            .flex_col()
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .px_3()
            .py_2()
            .gap_1();

        col = col.child(
            div()
                .flex()
                .flex_shrink_0()
                .items_center()
                .justify_between()
                .pb_1()
                .child(
                    div()
                        .text_xs()
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(rgb(GOLD))
                        .child("PILIH KOTA DOMISILI"),
                )
                .child(
                    div()
                        .id("btn-tutup")
                        .text_xs()
                        .text_color(rgb(TEXT_MUTED))
                        .cursor_pointer()
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.show_cities = false;
                            cx.notify();
                        }))
                        .child("Tutup"),
                ),
        );

        for city in cities() {
            let id = city.id.clone();
            let name = city.name.clone();
            let province = city.province.clone();
            let is_selected = self.city.as_ref().map(|c| c.id == id).unwrap_or(false);
            col = col.child(
                div()
                    .id(format!("city-{}", id))
                    .flex()
                    .flex_shrink_0()
                    .items_center()
                    .justify_between()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .bg(if is_selected { rgb(BG_CARD_ALT) } else { rgb(BG_CARD) })
                    .border_1()
                    .border_color(if is_selected { rgba(BORDER_GOLD) } else { rgba(BORDER_GLASS) })
                    .cursor_pointer()
                    .on_click(cx.listener(move |this, _, _, cx| {
                        if let Some(city) = cities().into_iter().find(|c| c.id == id) {
                            this.city = Some(city);
                            this.show_cities = false;
                            this.fired.clear();
                            this.pre_fired.clear();
                            this.refresh_times();
                            this.mark_past_fired();
                            this.persist();
                            cx.notify();
                        }
                    }))
                    .child(
                        div()
                            .text_sm()
                            .font_weight(if is_selected { FontWeight::SEMIBOLD } else { FontWeight::NORMAL })
                            .text_color(if is_selected { rgb(GOLD) } else { rgb(TEXT_MAIN) })
                            .child(name),
                    )
                    .child(
                        div()
                            .text_xs()
                            .text_color(rgb(TEXT_MUTED))
                            .child(province),
                    ),
            );
        }

        col.into_any()
    }
}

fn main() {
    let persisted = load_persisted();
    application()
        .run(move |cx: &mut gpui::App| {
            // Ikon di system tray (dekat jam). Dibiarkan hidup selama aplikasi berjalan.
            if let Some(tray) = make_tray() {
                std::mem::forget(tray);
            }
            // Posisi awal: pojok kanan bawah layar (di atas taskbar).
            let bounds = match cx.primary_display() {
                Some(d) => {
                    let br = d.bounds().bottom_right();
                    Bounds::new(
                        point(br.x - px(WIDGET_W) - px(16.0), br.y - px(WIDGET_H) - px(64.0)),
                        size(px(WIDGET_W), px(WIDGET_H)),
                    )
                }
                None => Bounds::centered(None, size(px(WIDGET_W), px(WIDGET_H)), cx),
            };
            cx.open_window(
                WindowOptions {
                    window_bounds: Some(WindowBounds::Windowed(bounds)),
                    titlebar: Some(TitlebarOptions {
                        title: Some("Pengingat Shalat".into()),
                        // Title bar native: ada tombol minimize/maximize/close.
                        appears_transparent: false,
                        traffic_light_position: None,
                    }),
                    focus: false,
                    show: true,
                    // Normal = jendela biasa (bukan always-on-top): diam di desktop,
                    // tertutup oleh jendela lain, bisa di-minimize dan di-close.
                    kind: gpui::WindowKind::Normal,
                    is_movable: true,
                    ..Default::default()
                },
                move |_window, cx| {
                    // Tombol close hanya meminimalkan: aplikasi tetap hidup agar adzan
                    // tetap berbunyi. Keluar lewat menu tray -> Keluar.
                    _window.on_window_should_close(cx, |window, _| {
                        if QUITTING.load(std::sync::atomic::Ordering::SeqCst) {
                            return true;
                        }
                        window.minimize_window();
                        false
                    });
                    let widget = cx.new(|cx| {
                        let mut w = Widget::new(
                            persisted.city_id.clone(),
                            persisted.settings.clone(),
                            persisted.hadith_history.clone(),
                        );
                        w.refresh_times();
                        w.mark_past_fired();
                        // Tick 1 detik: perbarui waktu & redraw.
                        cx.spawn_in(_window, async move |this: gpui::WeakEntity<Widget>, cx: &mut gpui::AsyncWindowContext| loop {
                            cx.background_executor().timer(Duration::from_secs(1)).await;
                            if this
                                .update_in(cx, |w: &mut Widget, window: &mut Window, _| {
                                    w.refresh_times();
                                    // Widget tetap di belakang selama tidak sedang dipakai.
                                    if !window.is_window_active() {
                                        send_to_back(window);
                                    }
                                    window.refresh();
                                })
                                .is_err()
                            {
                                break;
                            }
                        })
                        .detach();
                        // Poll event tray tiap 200 ms: klik ikon = buka, menu Keluar = quit.
                        cx.spawn_in(_window, async move |this: gpui::WeakEntity<Widget>, cx: &mut gpui::AsyncWindowContext| loop {
                            cx.background_executor().timer(Duration::from_millis(200)).await;
                            let (open, quit) = poll_tray();
                            if !open && !quit {
                                continue;
                            }
                            if this
                                .update_in(cx, |_, window: &mut Window, cx: &mut Context<Widget>| {
                                    if quit {
                                        QUITTING.store(true, std::sync::atomic::Ordering::SeqCst);
                                        cx.quit();
                                    } else {
                                        window.activate_window();
                                    }
                                })
                                .is_err()
                            {
                                break;
                            }
                        })
                        .detach();
                        w
                    });
                    widget
                },
            )
            .detach_and_log_err(cx);
            cx.activate(true);
        });
}
