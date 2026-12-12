import subprocess, time, re, os, xml.etree.ElementTree as ET

ADB = r"C:\Program Files\BlueStacks_nxt\HD-Adb.exe"
DEV = "127.0.0.1:5555"
CLIPS_DIR = r"c:\Users\Admin\Downloads\quantra-standalone\commercial-output\clips"
SHOTS_DIR = r"c:\Users\Admin\Downloads\quantra-standalone\commercial-output\screenshots"
os.makedirs(CLIPS_DIR, exist_ok=True)
os.makedirs(SHOTS_DIR, exist_ok=True)

def adb(*args):
    return subprocess.run([ADB, "-s", DEV, *args], capture_output=True, text=True)

def tap(x, y):
    adb("shell", "input", "tap", str(int(x)), str(int(y)))

def swipe(x1, y1, x2, y2, ms=300):
    adb("shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))

def type_text(txt):
    # Escape spaces for adb input text
    safe = txt.replace(" ", "%s")
    adb("shell", "input", "text", safe)

def dump_nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/ui_bs.xml")
    res = subprocess.run([ADB, "-s", DEV, "shell", "cat", "/sdcard/ui_bs.xml"], capture_output=True, text=True, encoding="utf-8", errors="ignore")
    xml_str = res.stdout
    start = xml_str.find("<hierarchy")
    if start < 0:
        return []
    root = ET.fromstring(xml_str[start:])
    out = []
    for n in root.iter("node"):
        b = n.attrib.get("bounds", "")
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", b)
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            if x2 > x1 and y2 > y1:
                out.append({
                    "text": n.attrib.get("text", ""),
                    "cls": n.attrib.get("class", ""),
                    "clickable": n.attrib.get("clickable", "") == "true",
                    "cx": (x1 + x2) // 2,
                    "cy": (y1 + y2) // 2,
                    "bounds": (x1, y1, x2, y2),
                })
    return out

def tap_match(pattern, cls_filter=None):
    nodes = dump_nodes()
    rx = re.compile(pattern, re.I)
    for n in nodes:
        if rx.search(n["text"]) and (cls_filter is None or cls_filter in n["cls"]):
            tap(n["cx"], n["cy"])
            return n
    return None

def start_rec(remote_path):
    return subprocess.Popen([ADB, "-s", DEV, "shell", "screenrecord", "--bit-rate", "6000000", "--size", "720x1280", remote_path])

def stop_rec(proc, remote_path, local_path):
    adb("shell", "pkill", "-SIGINT", "screenrecord")
    try:
        proc.wait(timeout=8)
    except subprocess.TimeoutExpired:
        proc.kill()
    time.sleep(1.0)
    adb("pull", remote_path, local_path)
    print(f"Pulled {local_path} ({os.path.getsize(local_path)} bytes)")

subprocess.run([ADB, "connect", DEV], capture_output=True)

# Step A: Populate Finance (Monthly Net Inflow 150000)
print("Populating Varun's account...")
tap(273, 1233)  # Navigate to Finance
time.sleep(1.0)
if tap_match(r"Enter Monthly Income"):
    time.sleep(0.7)
    nodes = dump_nodes()
    edits = [n for n in nodes if "EditText" in n["cls"]]
    if edits:
        tap(edits[0]["cx"], edits[0]["cy"])
        time.sleep(0.3)
        type_text("150000")
        time.sleep(0.3)
        tap_match(r"Save|Apply|Update|Confirm")
        time.sleep(0.7)

# Step B: Wellness -> Log Water & Workout Set
tap(447, 1233)  # Navigate to Wellness
time.sleep(1.0)
tap_match(r"\+500|\+250|500ml")
time.sleep(0.5)
tap(360, 118)  # Workouts sub-tab
time.sleep(1.0)
swipe(360, 900, 360, 350, 300)
time.sleep(0.6)
tap_match(r"\+ Log Set")
time.sleep(0.6)

# Step C: Operations -> Add Task
tap(621, 1233)  # Navigate to Operations
time.sleep(1.0)
if tap_match(r"Add a Task|Add Task"):
    time.sleep(0.6)
    nodes = dump_nodes()
    edits = [n for n in nodes if "EditText" in n["cls"]]
    if edits:
        tap(edits[0]["cx"], edits[0]["cy"])
        time.sleep(0.3)
        type_text("Review monthly SIP & tax plan")
        time.sleep(0.3)
        tap_match(r"Create Task|Save Task|Add Task|Save")
        time.sleep(0.7)

# Step D: Return to Overview -> Scroll to top -> Sign Out so Varun (varun) is on Saved Device Folders
tap(99, 1233)  # Overview
time.sleep(0.8)
swipe(360, 350, 360, 1150, 250)
time.sleep(0.7)
tap(676, 85)   # Profile button
time.sleep(0.8)
tap_match(r"Sign Out")
time.sleep(1.5)
swipe(360, 950, 360, 350, 350)
time.sleep(0.8)

# RECORD CLIP 1: Auth (This Device + Varun saved folder) -> Tap Varun -> Overview + Income & Spending
print("Recording clip_01...")
p = start_rec("/sdcard/clip_01.mp4")
time.sleep(2.5)
tap_match(r"Varun.*Open|Varun \(varun\)")
time.sleep(3.0)
swipe(360, 920, 360, 320, 500)
time.sleep(2.5)
swipe(360, 920, 360, 320, 500)
time.sleep(2.5)
tap_match(r"Pie Chart")
time.sleep(2.0)
stop_rec(p, "/sdcard/clip_01.mp4", os.path.join(CLIPS_DIR, "clip_01_intro_overview.mp4"))

# RECORD CLIP 2: Finance (All 6 Sub-tabs)
print("Recording clip_02...")
tap(273, 1233)
time.sleep(0.8)
swipe(360, 350, 360, 1150, 250)
time.sleep(0.5)
p = start_rec("/sdcard/clip_02.mp4")
time.sleep(2.0)
swipe(360, 880, 360, 420, 450)
time.sleep(1.8)
swipe(360, 420, 360, 980, 350)
time.sleep(1.0)
for pat in [r"Statements", r"Calendar", r"Holdings", r"Vault", r"Goals"]:
    if tap_match(pat):
        time.sleep(2.0)
        swipe(360, 850, 360, 480, 400)
        time.sleep(1.2)
        swipe(360, 450, 360, 950, 300)
        time.sleep(0.5)
stop_rec(p, "/sdcard/clip_02.mp4", os.path.join(CLIPS_DIR, "clip_02_finance.mp4"))

# RECORD CLIP 3: Wellness (Overview -> Workouts + Anatomical Form Guide -> Nutrition)
print("Recording clip_03...")
tap(447, 1233)
time.sleep(1.0)
p = start_rec("/sdcard/clip_03.mp4")
time.sleep(2.0)
tap(360, 118)  # Workouts
time.sleep(2.0)
swipe(360, 950, 360, 280, 450)
time.sleep(1.8)
# Tap Bench Press thumbnail in logger (around x=140, y=1090) or first Eye button
tap(140, 1090)
time.sleep(3.5)
tap(650, 282)  # Close Form Guide
time.sleep(1.0)
swipe(360, 350, 360, 1100, 300)
time.sleep(0.8)
tap(580, 118)  # Nutrition
time.sleep(2.5)
stop_rec(p, "/sdcard/clip_03.mp4", os.path.join(CLIPS_DIR, "clip_03_wellness.mp4"))

# RECORD CLIP 4: Operations (Tasks & Routines -> Career & Skills -> Life Admin Vault)
print("Recording clip_04...")
tap(621, 1233)
time.sleep(1.0)
p = start_rec("/sdcard/clip_04.mp4")
time.sleep(2.5)
swipe(360, 880, 360, 420, 450)
time.sleep(1.8)
swipe(360, 420, 360, 980, 300)
time.sleep(0.8)
tap_match(r"Career & Skills")
time.sleep(2.8)
tap_match(r"Life Admin Vault")
time.sleep(2.8)
stop_rec(p, "/sdcard/clip_04.mp4", os.path.join(CLIPS_DIR, "clip_04_operations.mp4"))

# RECORD CLIP 5: Quantrix Copilot + Data & Storage Settings
print("Recording clip_05...")
tap(99, 1233)
time.sleep(0.8)
swipe(360, 350, 360, 1150, 250)
time.sleep(0.6)
p = start_rec("/sdcard/clip_05.mp4")
time.sleep(1.0)
tap(663, 1125)  # Floating Quantrix Copilot
time.sleep(3.0)
tap(670, 405)   # Close Copilot
time.sleep(1.0)
tap(676, 85)    # Profile
time.sleep(1.0)
tap_match(r"Data & Storage")
time.sleep(3.5)
stop_rec(p, "/sdcard/clip_05.mp4", os.path.join(CLIPS_DIR, "clip_05_ai_backup.mp4"))
print("ALL 5 BLUESTACKS CLIPS RECORDED!")
