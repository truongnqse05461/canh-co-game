"""Client nhỏ cho ComfyUI chạy local: gửi graph, đo thời gian, đỉnh VRAM và RAM.

Tên trường trong work/do-dac.jsonl giữ tiếng Việt để đọc được cả nhật ký cũ.
"""

import asyncio
import json
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import aiohttp
import psutil

ROOT = Path(__file__).resolve().parent.parent
PORT = 8199
URL = f"http://127.0.0.1:{PORT}"
OUTPUT_DIR = ROOT / "work/comfy_out"
INPUT_DIR = ROOT / "work/comfy_in"
LOG_FILE = ROOT / "work/do-dac.jsonl"
# Các cờ này chỉ có trên Windows
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
LOW_PRIORITY = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0)
START_TIMEOUT = 120
POLL_SECONDS = 0.4
GIB = 2**30


def api(path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    request = urllib.request.Request(URL + path, body, {"Content-Type": "application/json"})
    try:
        return json.loads(urllib.request.urlopen(request, timeout=30).read() or b"{}")
    except urllib.error.HTTPError as error:
        raise RuntimeError(error.read().decode()[:3000]) from None


def is_running():
    try:
        api("/system_stats")
        return True
    except OSError:
        return False


def write_paths_config():
    config = ROOT / "work/paths.yaml"
    config.write_text(
        f"""duan:
  base_path: {(ROOT / "models").as_posix()}
  checkpoints: checkpoints
  diffusion_models: diffusion_models
  text_encoders: text_encoders
  vae: vae
node:
  custom_nodes: {(ROOT / "pipeline/nodes").as_posix()}
""",
        encoding="utf8",
    )
    return config


def start_server():
    """Mở ComfyUI nếu chưa chạy, chờ tới khi trả lời."""
    if is_running():
        return
    for folder in (OUTPUT_DIR, INPUT_DIR):
        folder.mkdir(parents=True, exist_ok=True)
    temp_dir = str(ROOT / ".cache/tmp")
    options = {
        "--port": PORT,
        "--listen": "127.0.0.1",
        "--extra-model-paths-config": write_paths_config(),
        "--output-directory": OUTPUT_DIR,
        "--input-directory": INPUT_DIR,
        "--temp-directory": temp_dir,
        # Chừa 2 GB cho màn hình và ứng dụng khác của chủ máy
        "--reserve-vram": 2.0,
        "--cache-ram": 6.0,
        "--front-end-root": ROOT / "work/front",
    }
    arguments = [str(part) for option in options.items() for part in option]
    environment = {
        **os.environ,
        "HF_HOME": str(ROOT / ".cache/hf"),
        "TMP": temp_dir,
        "TEMP": temp_dir,
        "PYTHONUTF8": "1",
        "HF_HUB_OFFLINE": "1",
    }
    with open(ROOT / "work/comfy.log", "a") as log:
        subprocess.Popen(
            [
                sys.executable,
                str(ROOT / ".tools/ComfyUI/main.py"),
                *arguments,
                "--disable-auto-launch",
            ],
            stdout=log,
            stderr=subprocess.STDOUT,
            env=environment,
            creationflags=NO_WINDOW | LOW_PRIORITY,
        )
    for _ in range(START_TIMEOUT):
        time.sleep(1)
        if is_running():
            return
    raise SystemExit("ComfyUI không khởi động, xem work/comfy.log")


def read_gpu():
    """VRAM đang dùng (MB), tải GPU (%), công suất (W)."""
    result = subprocess.run(
        [
            "nvidia-smi",
            "--query-gpu=memory.used,utilization.gpu,power.draw",
            "--format=csv,noheader,nounits",
        ],
        capture_output=True,
        text=True,
        creationflags=NO_WINDOW,
    )
    return [float(value) for value in result.stdout.split(",")]


class ResourceMeter(threading.Thread):
    """Theo dõi VRAM, RAM, GPU trong lúc một graph chạy."""

    def __init__(self):
        super().__init__(daemon=True)
        self.is_active = True
        self.gpu_samples = []
        self.vram_start = read_gpu()[0]
        self.ram_start = psutil.virtual_memory().used
        self.vram_peak = 0
        self.ram_peak = 0
        self.ram_free_min = 1e12

    def run(self):
        while self.is_active:
            memory = psutil.virtual_memory()
            sample = read_gpu()
            self.gpu_samples.append(sample)
            self.vram_peak = max(self.vram_peak, sample[0])
            self.ram_peak = max(self.ram_peak, memory.used)
            self.ram_free_min = min(self.ram_free_min, memory.available)
            time.sleep(POLL_SECONDS)

    def memory_record(self):
        return {
            "vram_dinh_mb": self.vram_peak,
            "vram_nen_mb": self.vram_start,
            "ram_dinh_gb": round(self.ram_peak / GIB, 1),
            "ram_nen_gb": round(self.ram_start / GIB, 1),
            "ram_trong_thap_nhat_gb": round(self.ram_free_min / GIB, 1),
        }

    def gpu_record(self):
        loads = [sample[1] for sample in self.gpu_samples] or [0]
        return {
            "gpu_tb": round(sum(loads) / len(loads)),
            "gpu_dinh": int(max(loads)),
            "watt_dinh": round(max((sample[2] for sample in self.gpu_samples), default=0)),
        }


class EventListener(threading.Thread):
    """Nghe websocket của ComfyUI: mốc bắt đầu từng node và từng bước lấy mẫu.

    Nhờ đó tách được thời gian nạp model khỏi thời gian gen.
    """

    def __init__(self, client_id):
        super().__init__(daemon=True)
        self.client_id = client_id
        self.events = []
        self.is_active = True
        self.ready = threading.Event()

    def run(self):
        try:
            asyncio.run(self.listen())
        except Exception as error:
            print("không nghe được websocket:", error)

    async def listen(self):
        address = f"{URL.replace('http', 'ws')}/ws?clientId={self.client_id}"
        async with (
            aiohttp.ClientSession() as session,
            session.ws_connect(address, max_msg_size=0) as socket,
        ):
            self.ready.set()
            while self.is_active:
                try:
                    message = await socket.receive(timeout=1)
                except TimeoutError:
                    continue
                if message.type == aiohttp.WSMsgType.TEXT:
                    event = json.loads(message.data)
                    self.events.append((time.time(), event["type"], event.get("data", {})))
                elif message.type != aiohttp.WSMsgType.BINARY:
                    break

    def split_times(self, prompt_id, graph):
        """Giây theo loại node. Node lấy mẫu tách thành nạp model và các bước."""
        events = [
            (at, kind, data)
            for at, kind, data in self.events
            if data.get("prompt_id") == prompt_id
            and kind in ("executing", "progress", "execution_success")
        ]
        starts = [(at, data.get("node")) for at, kind, data in events if kind == "executing"]
        last_time = events[-1][0] if events else 0
        ends = [at for at, _ in starts[1:]] + [last_time]
        sampler_times = []
        other_times = {}
        for (start, node_id), end in zip(starts, ends):
            if not node_id:
                continue
            node_class = graph.get(node_id, {}).get("class_type", node_id)
            steps = [
                (at, data["value"])
                for at, kind, data in events
                if kind == "progress" and data.get("node") == node_id and start <= at <= end
            ]
            if "Sampler" in node_class and len(steps) > 2:
                sampler_times.append(describe_sampler(node_class, steps, end - start))
            else:
                other_times[node_class] = round(other_times.get(node_class, 0) + end - start, 1)
        return sampler_times, {name: value for name, value in other_times.items() if value >= 0.5}


def describe_sampler(node_class, steps, total):
    gaps = sorted(later[0] - earlier[0] for earlier, later in zip(steps, steps[1:]))
    step_seconds = gaps[len(gaps) // 2]
    step_count = steps[-1][1]
    sampling = min(total, step_seconds * step_count)
    return {
        "node": node_class,
        "buoc": step_count,
        "giay_moi_buoc": round(step_seconds, 2),
        "gen": round(sampling, 1),
        "nap": round(total - sampling, 1),
    }


def wait_for_result(prompt_id, name, timeout):
    start = time.time()
    while True:
        time.sleep(POLL_SECONDS)
        history = api("/api/history/" + prompt_id)
        if prompt_id in history:
            return history[prompt_id]
        if time.time() - start > timeout:
            api("/interrupt", {})
            raise TimeoutError(name)


def list_outputs(result):
    files = [
        entry
        for output in result["outputs"].values()
        for entries in output.values()
        if isinstance(entries, list)
        for entry in entries
        if isinstance(entry, dict) and "filename" in entry and entry.get("type") == "output"
    ]
    return [OUTPUT_DIR / entry["subfolder"] / entry["filename"] for entry in files]


def run(graph, name, timeout=1500):
    """Chạy graph, ghi số đo vào nhật ký, trả về các file kết quả."""
    start_server()
    client_id = uuid.uuid4().hex
    listener = EventListener(client_id)
    listener.start()
    listener.ready.wait(5)
    meter = ResourceMeter()
    meter.start()
    try:
        prompt_id = api("/prompt", {"prompt": graph, "client_id": client_id})["prompt_id"]
        result = wait_for_result(prompt_id, name, timeout)
    finally:
        meter.is_active = listener.is_active = False
    status = result["status"]
    if status["status_str"] != "success":
        errors = [message for message in status["messages"] if "error" in message[0]]
        raise RuntimeError(f"{name}: {json.dumps(errors)[:1800]}")
    times = {kind: data.get("timestamp") for kind, data in status["messages"]}
    sampler_times, other_times = listener.split_times(prompt_id, graph)
    record = {
        "ten": name,
        "giay": round((times["execution_success"] - times["execution_start"]) / 1000, 1),
        **meter.memory_record(),
        "luc": time.strftime("%Y-%m-%d %H:%M:%S"),
        **meter.gpu_record(),
        "lay_mau": sampler_times,
        "khac": other_times,
    }
    line = json.dumps(record, ensure_ascii=False)
    with open(LOG_FILE, "a", encoding="utf8") as log:
        log.write(line + "\n")
    print(line, flush=True)
    return list_outputs(result)
