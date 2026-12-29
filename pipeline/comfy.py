"""Client nhỏ cho ComfyUI chạy local: gửi graph, đo thời gian, đỉnh VRAM và RAM."""

import json, os, subprocess, sys, threading, time, urllib.error, urllib.request, uuid
from pathlib import Path
import psutil

ROOT = Path(__file__).resolve().parent.parent
URL = "http://127.0.0.1:8199"
OUT, INP, LOG = ROOT / "work/comfy_out", ROOT / "work/comfy_in", ROOT / "work/do-dac.jsonl"
HIDE = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def api(path, data=None):
    r = urllib.request.Request(
        URL + path,
        json.dumps(data).encode() if data is not None else None,
        {"Content-Type": "application/json"},
    )
    try:
        return json.loads(urllib.request.urlopen(r, timeout=30).read() or b"{}")
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:3000]) from None


def server():
    try:
        api("/system_stats")
        return
    except OSError:
        pass
    for d in (OUT, INP):
        d.mkdir(parents=True, exist_ok=True)
    cfg = ROOT / "work/paths.yaml"
    cfg.write_text(
        f"duan:\n  base_path: {(ROOT / 'models').as_posix()}\n  checkpoints: checkpoints\n  diffusion_models: diffusion_models\n  text_encoders: text_encoders\n  vae: vae\nnode:\n  custom_nodes: {(ROOT / 'pipeline/nodes').as_posix()}\n",
        encoding="utf8",
    )
    t = str(ROOT / ".cache/tmp")
    env = {
        **os.environ,
        "HF_HOME": str(ROOT / ".cache/hf"),
        "TMP": t,
        "TEMP": t,
        "PYTHONUTF8": "1",
        "HF_HUB_OFFLINE": "1",
    }
    # --reserve-vram: chừa 2 GB cho màn hình và ứng dụng khác của chủ máy
    subprocess.Popen(
        [
            sys.executable,
            str(ROOT / ".tools/ComfyUI/main.py"),
            "--port",
            "8199",
            "--listen",
            "127.0.0.1",
            "--extra-model-paths-config",
            str(cfg),
            "--output-directory",
            str(OUT),
            "--input-directory",
            str(INP),
            "--temp-directory",
            t,
            "--reserve-vram",
            "2.0",
            "--cache-ram",
            "6.0",
            "--disable-auto-launch",
            "--front-end-root",
            str(ROOT / "work/front"),
        ],
        stdout=open(ROOT / "work/comfy.log", "a"),
        stderr=subprocess.STDOUT,
        env=env,
        creationflags=HIDE | getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0),
    )
    for _ in range(120):
        time.sleep(1)
        try:
            api("/system_stats")
            return
        except OSError:
            pass
    raise SystemExit("ComfyUI không khởi động, xem work/comfy.log")


class Meter(threading.Thread):
    def __init__(s):
        super().__init__(daemon=True)
        s.on, s.v, s.r, s.free, s.g = True, 0, 0, 1e12, []
        s.v0, s.r0 = s.vram()[0], psutil.virtual_memory().used

    @staticmethod
    def vram():
        q = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=memory.used,utilization.gpu,power.draw",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            creationflags=HIDE,
        )
        return [float(x) for x in q.stdout.split(",")]

    def run(s):
        while s.on:
            m = psutil.virtual_memory()
            g = s.vram()
            s.g.append(g)
            s.v, s.r, s.free = max(s.v, g[0]), max(s.r, m.used), min(s.free, m.available)
            time.sleep(0.4)


class Events(threading.Thread):
    """Nghe websocket của ComfyUI: mốc bắt đầu từng node và từng bước lấy mẫu, để tách thời gian nạp model khỏi thời gian gen."""

    def __init__(s, cid):
        super().__init__(daemon=True)
        s.cid, s.ev, s.on, s.ready = cid, [], True, threading.Event()

    def run(s):
        import asyncio, aiohttp

        async def go():
            async with (
                aiohttp.ClientSession() as c,
                c.ws_connect(
                    URL.replace("http", "ws") + "/ws?clientId=" + s.cid, max_msg_size=0
                ) as ws,
            ):
                s.ready.set()
                while s.on:
                    try:
                        x = await ws.receive(timeout=1)
                    except asyncio.TimeoutError:
                        continue
                    if x.type == aiohttp.WSMsgType.TEXT:
                        d = json.loads(x.data)
                        s.ev.append((time.time(), d["type"], d.get("data", {})))
                    elif x.type != aiohttp.WSMsgType.BINARY:
                        break

        try:
            asyncio.run(go())
        except Exception as e:
            print("không nghe được websocket:", e)

    def split(s, pid, graph):  # giây theo loại node; node lấy mẫu tách thành nạp model + các bước
        E = [
            (t, k, d)
            for t, k, d in s.ev
            if d.get("prompt_id") == pid and k in ("executing", "progress", "execution_success")
        ]
        out, lay = {}, []
        st = [(t, d.get("node")) for t, k, d in E if k == "executing"]
        end = E[-1][0] if E else 0
        for i, (t, nd) in enumerate(st):
            if not nd:
                continue
            t2 = st[i + 1][0] if i + 1 < len(st) else end
            c = graph.get(nd, {}).get("class_type", nd)
            pr = [
                (a, d["value"])
                for a, k, d in E
                if k == "progress" and d.get("node") == nd and t <= a <= t2
            ]
            if "Sampler" in c and len(pr) > 2:
                b = sorted(y[0] - x[0] for x, y in zip(pr, pr[1:]))
                buoc = b[len(b) // 2]
                gen = min(t2 - t, buoc * pr[-1][1])
                lay.append(
                    dict(
                        node=c,
                        buoc=pr[-1][1],
                        giay_moi_buoc=round(buoc, 2),
                        gen=round(gen, 1),
                        nap=round(t2 - t - gen, 1),
                    )
                )
            else:
                out[c] = round(out.get(c, 0) + t2 - t, 1)
        return lay, {k: v for k, v in out.items() if v >= 0.5}


def run(graph, name, timeout=1500):
    server()
    cid = uuid.uuid4().hex
    ev = Events(cid)
    ev.start()
    ev.ready.wait(5)
    m = Meter()
    m.start()
    t = time.time()
    pid = api("/prompt", {"prompt": graph, "client_id": cid})["prompt_id"]
    while True:
        time.sleep(0.4)
        h = api("/api/history/" + pid)
        if pid in h:
            break
        if time.time() - t > timeout:
            api("/interrupt", {})
            raise TimeoutError(name)
    m.on = ev.on = False
    h = h[pid]
    st = h["status"]
    if st["status_str"] != "success":
        raise RuntimeError(
            name + ": " + json.dumps([x for x in st["messages"] if "error" in x[0]])[:1800]
        )
    msg = {k: v.get("timestamp") for k, v in st["messages"]}
    rec = dict(
        ten=name,
        giay=round((msg["execution_success"] - msg["execution_start"]) / 1000, 1),
        vram_dinh_mb=m.v,
        vram_nen_mb=m.v0,
        ram_dinh_gb=round(m.r / 2**30, 1),
        ram_nen_gb=round(m.r0 / 2**30, 1),
        ram_trong_thap_nhat_gb=round(m.free / 2**30, 1),
    )
    u = [g[1] for g in m.g] or [0]
    lay, khac = ev.split(pid, graph)
    rec.update(
        luc=time.strftime("%Y-%m-%d %H:%M:%S"),
        gpu_tb=round(sum(u) / len(u)),
        gpu_dinh=int(max(u)),
        watt_dinh=round(max((g[2] for g in m.g), default=0)),
        lay_mau=lay,
        khac=khac,
    )
    with open(LOG, "a", encoding="utf8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    print(json.dumps(rec, ensure_ascii=False), flush=True)
    return [
        OUT / x["subfolder"] / x["filename"]
        for o in h["outputs"].values()
        for v in o.values()
        if isinstance(v, list)
        for x in v
        if isinstance(x, dict) and "filename" in x and x.get("type") == "output"
    ]
