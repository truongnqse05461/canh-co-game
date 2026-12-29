"""Các graph ComfyUI: Qwen-Image 2.1 Turbo, Hunyuan3D 2.1 + tô màu bằng Qwen, ACE-Step 1.5, Stable Audio."""

SIG = "1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0"  # lịch 8 bước của bản Turbo


def n(t, **k):
    return {"class_type": t, "inputs": k}


def _qwen(g, prompt, w, h, seed, refs=(), res=1024, p="q"):
    g[p + "u"] = n(
        "UNETLoader",
        unet_name="qwen_image_2.1_turbo_int8_convrot.safetensors",
        weight_dtype="default",
    )
    g[p + "c"] = n(
        "CLIPLoader", clip_name="qwen3vl_8b_w4a8.safetensors", type="qwen_image", device="default"
    )
    g[p + "v"] = n("VAELoader", vae_name="qwen_image_2.1_vae_bf16.safetensors")
    ref = {f"images.image_{i + 1}": r for i, r in enumerate(refs)}
    if refs:
        ref["vae"] = [p + "v", 0]
    g[p + "t"] = n(
        "TextEncodeQwenImage21",
        clip=[p + "c", 0],
        prompt=prompt,
        negative_prompt="",
        resolution=res,
        **ref,
    )
    g[p + "k"] = n("QwenImage21Cache", model=[p + "u", 0], device="auto", dtype="default")
    g[p + "l"] = n("EmptyLatentImage", width=w, height=h, batch_size=1)
    g[p + "g"] = n(
        "CFGGuider", model=[p + "k", 0], positive=[p + "t", 0], negative=[p + "t", 1], cfg=1.0
    )
    g[p + "s"] = n("ManualSigmas", sigmas=SIG)
    g[p + "e"] = n("KSamplerSelect", sampler_name="euler")
    g[p + "n"] = n("RandomNoise", noise_seed=seed)
    g[p + "x"] = n(
        "SamplerCustomAdvanced",
        noise=[p + "n", 0],
        guider=[p + "g", 0],
        sampler=[p + "e", 0],
        sigmas=[p + "s", 0],
        latent_image=[p + "t", 2] if refs else [p + "l", 0],
    )
    g[p + "d"] = n("VAEDecode", samples=[p + "x", 0], vae=[p + "v", 0])
    return [p + "d", 0]


def image(prompt, name, w=1024, h=1024, seed=1, refs=()):
    g, r = {}, []
    for i, f in enumerate(refs):
        g[f"r{i}"] = n("LoadImage", image=f)
        r.append([f"r{i}", 0])
    g["save"] = n(
        "SaveImage", images=_qwen(g, prompt, w, h, seed, r), filename_prefix="img/" + name
    )
    return g


def shape(img, faces=16000, seed=1, steps=30, octree=256, xoay=False):
    g = {
        "i": n("LoadImage", image=img),
        "c": n("ImageOnlyCheckpointLoader", ckpt_name="hunyuan_3d_v2.1.safetensors"),
        "a": n("ModelSamplingAuraFlow", model=["c", 0], shift=1.0),
        "v": n("CLIPVisionEncode", clip_vision=["c", 1], image=["i", 0], crop="center"),
        "h": n("Hunyuan3Dv2Conditioning", clip_vision_output=["v", 0]),
        "l": n("EmptyLatentHunyuan3Dv2", resolution=4096, batch_size=1),
        "k": n(
            "KSampler",
            model=["a", 0],
            positive=["h", 0],
            negative=["h", 1],
            latent_image=["l", 0],
            seed=seed,
            steps=steps,
            cfg=5.0,
            sampler_name="euler",
            scheduler="normal",
            denoise=1.0,
        ),
        "d": n(
            "VAEDecodeHunyuan3D",
            samples=["k", 0],
            vae=["c", 2],
            num_chunks=40000,
            octree_resolution=octree,
        ),
        "m": n("VoxelToMesh", voxel=["d", 0], algorithm="surface net", threshold=0.6),
    }
    # dựng lại thành một khối kín: lưới gốc hay có vỏ kép, làm UV vỡ thành hàng chục nghìn mảnh
    g["rm"] = n(
        "RemeshMesh",
        mesh=["m", 0],
        resolution=octree,
        sign_mode="solid",
        **{"sign_mode.fill": 20.0, "sign_mode.qef": False},
        band=1.0,
        project_back=0.0,
        fix_poles=False,
        smooth_iters=2,
        drop_small_components=0.01,
        precluster_max_verts=20000000,
    )
    if xoay:
        g["xc"] = n("XoayChuan", mesh=["rm", 0])
    g["dec"] = n(
        "DecimateMesh",
        mesh=["xc" if xoay else "rm", 0],
        target_face_count=faces,
        placement_mode="midpoint",
    )
    g["uv"] = n(
        "UnwrapMesh",
        mesh=["dec", 0],
        segmenter="pec",
        resolution=1024,
        padding=2,
        weld_distance=0.0,
    )
    g["uw"] = g["uv"]
    g["uv"] = n("MeshSmoothNormals", mesh=["uw", 0], crease_angle=50.0)
    g["cam"] = n(
        "CreateCameraOrbit",
        camera_info=["uv", 0],
        count=4,
        yaw=360.0,
        pitch=0.0,
        poles="top",
        start_yaw=0.0,
        start_pitch=12.0,
    )
    g["cam6"] = n(
        "CreateCameraOrbit",
        camera_info=["uv", 0],
        count=4,
        yaw=360.0,
        pitch=0.0,
        poles="top and bottom",
        start_yaw=0.0,
        start_pitch=12.0,
    )
    g["r"] = n(
        "RenderMesh",
        mesh=["uv", 0],
        mode="solid",
        width=768,
        height=768,
        background="#ffffff",
        camera_info=["cam6", 0],
    )
    return g


def grid(
    g, src, p="g"
):  # 6 góc nhìn thành lưới 3x2 (góc dưới chỉ để Qwen tô đủ 6 ô khác nhau, khi nướng texture thì bỏ vì hay sai)
    for i in range(6):
        g[f"{p}{i}"] = n("ImageFromBatch", image=src, batch_index=i, length=1)
    st = lambda a, b, d: n(
        "ImageStitch",
        image1=a,
        image2=b,
        direction=d,
        match_image_size=True,
        spacing_width=0,
        spacing_color="white",
    )
    for r in (0, 3):
        g[f"{p}h{r}"] = st([f"{p}{r}", 0], [f"{p}{r + 1}", 0], "right")
        g[f"{p}H{r}"] = st([f"{p}h{r}", 0], [f"{p}{r + 2}", 0], "right")
    g[p + "G"] = st([p + "H0", 0], [p + "H3", 0], "down")
    return [p + "G", 0]


def model3d(
    img, name, desc, faces=16000, seed=1, steps=30, tex=1024, son=0
):  # son: hạt giống riêng cho bước tô màu
    g = shape(img, faces, seed, steps, xoay=name.startswith("plane_"))
    mat = {"plane": "nose", "pilot": "face"}.get(name.split("_")[0])
    huong = f" with the {mat} pointing to the bottom edge of the picture" if mat else ""
    G = grid(g, ["r", 0])
    g["sg"] = n("SaveImage", images=G, filename_prefix="grid/" + name)
    pr = (
        f"Image 1 is a sheet with six views of one untextured grey clay 3D model in a 3x2 grid: top row straight front, left side, straight back; bottom row right side, seen from above{huong}, seen from below{huong}. Image 2 is the concept art of the same object: {desc}. "
        "Paint the clay model in all six views with the exact colors, materials and painted details of image 2. Keep every silhouette, pose, position, scale and the grid layout of image 1 pixel-identical. "
        "All six views must be fully colored, no grey clay may remain anywhere. Colors must be consistent between views. Flat even studio lighting, no cast shadows, plain white background."
    )
    o = _qwen(g, pr, 1536, 1024, seed + 7 + son, [G, ["i", 0]], res=1254)
    g["st"] = n("SaveImage", images=o, filename_prefix="grid/" + name + "_mau")
    g["up"] = n(
        "ImageScale", image=o, upscale_method="lanczos", width=2304, height=1536, crop="disabled"
    )
    for i in range(5):
        g[f"p{i}"] = n(
            "ImageCrop", image=["up", 0], width=768, height=768, x=768 * (i % 3), y=768 * (i // 3)
        )
    prev = ["p0", 0]
    for i in range(1, 5):
        g[f"b{i}"] = n("ImageBatch", image1=prev, image2=[f"p{i}", 0])
        prev = [f"b{i}", 0]
    g["r5"] = n("ImageFromBatch", image=["r", 0], batch_index=0, length=5)
    g["lm"] = n("LoangMau", anh=prev, dat_set=["r5", 0], co_vien=4)
    g["bake"] = n(
        "BakeTextureFromViews",
        mesh=["uv", 0],
        images=["lm", 0],
        camera_info=["cam", 0],
        resolution=tex,
        blend_exponent=5.0,
        fill_unseen=True,
    )
    g["app"] = n("ApplyTextureToMesh", mesh=["uv", 0], base_color=["bake", 0])
    g["save"] = n("SaveGLB", mesh=["app", 0], filename_prefix="glb/" + name)
    return g


def music(tags, name, sec=90, bpm=120, key="C major", seed=1):
    return {
        "c": n("CheckpointLoaderSimple", ckpt_name="ace_step_1.5_turbo_aio.safetensors"),
        "t": n(
            "TextEncodeAceStepAudio1.5",
            clip=["c", 1],
            tags=tags,
            lyrics="[Instrumental]",
            seed=seed,
            bpm=bpm,
            duration=float(sec),
            timesignature="4",
            language="en",
            keyscale=key,
            generate_audio_codes=True,
            cfg_scale=2.0,
            temperature=0.85,
            top_p=0.9,
            top_k=0,
            min_p=0.0,
        ),
        "a": n("ModelSamplingAuraFlow", model=["c", 0], shift=3.0),
        "z": n("ConditioningZeroOut", conditioning=["t", 0]),
        "l": n("EmptyAceStep1.5LatentAudio", seconds=float(sec), batch_size=1),
        "k": n(
            "KSampler",
            model=["a", 0],
            positive=["t", 0],
            negative=["z", 0],
            latent_image=["l", 0],
            seed=seed,
            steps=8,
            cfg=1.0,
            sampler_name="euler",
            scheduler="simple",
            denoise=1.0,
        ),
        "d": n("VAEDecodeAudio", samples=["k", 0], vae=["c", 2]),
        "s": n("SaveAudio", audio=["d", 0], filename_prefix="audio/" + name),
    }


def sfx(prompt, name, sec=2.0, seed=1):
    return {
        "c": n("CheckpointLoaderSimple", ckpt_name="stable-audio-open-1.0.safetensors"),
        "e": n(
            "CLIPLoader", clip_name="t5-base.safetensors", type="stable_audio", device="default"
        ),
        "p": n("CLIPTextEncode", clip=["e", 0], text=prompt),
        "q": n("CLIPTextEncode", clip=["e", 0], text="music, speech, noise, low quality"),
        "t": n(
            "ConditioningStableAudio",
            positive=["p", 0],
            negative=["q", 0],
            seconds_start=0.0,
            seconds_total=float(sec),
        ),
        "l": n("EmptyLatentAudio", seconds=max(6.0, float(sec)), batch_size=1),
        "k": n(
            "KSampler",
            model=["c", 0],
            positive=["t", 0],
            negative=["t", 1],
            latent_image=["l", 0],
            seed=seed,
            steps=50,
            cfg=5.0,
            sampler_name="dpmpp_3m_sde_gpu",
            scheduler="exponential",
            denoise=1.0,
        ),
        "d": n("VAEDecodeAudio", samples=["k", 0], vae=["c", 2]),
        "s": n("SaveAudio", audio=["d", 0], filename_prefix="audio/" + name),
    }
