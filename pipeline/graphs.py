"""Các graph ComfyUI: Qwen-Image 2.1 Turbo, Hunyuan3D 2.1 + tô màu bằng Qwen, ACE-Step 1.5, Stable Audio.

Mỗi graph là dict {tên node: node}. Nối node bằng [tên node, số thứ tự đầu ra].
"""

# Lịch 8 bước của bản Turbo
TURBO_SIGMAS = "1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0"
# Cỡ ô của một góc nhìn khi dựng hình và khi nướng texture
VIEW_SIZE = 768
VIEW_COUNT = 6
# Góc nhìn từ dưới lên chỉ để Qwen tô đủ 6 ô khác nhau, khi nướng thì bỏ vì hay sai
BAKED_VIEW_COUNT = 5


def node(class_type, **inputs):
    return {"class_type": class_type, "inputs": inputs}


def add_qwen(graph, prompt, width, height, seed, references=(), resolution=1024):
    """Thêm các node sinh ảnh bằng Qwen, trả về đầu ra ảnh."""
    graph["qwen_unet"] = node(
        "UNETLoader",
        unet_name="qwen_image_2.1_turbo_int8_convrot.safetensors",
        weight_dtype="default",
    )
    graph["qwen_clip"] = node(
        "CLIPLoader", clip_name="qwen3vl_8b_w4a8.safetensors", type="qwen_image", device="default"
    )
    graph["qwen_vae"] = node("VAELoader", vae_name="qwen_image_2.1_vae_bf16.safetensors")
    reference_inputs = {f"images.image_{i + 1}": image for i, image in enumerate(references)}
    if references:
        reference_inputs["vae"] = ["qwen_vae", 0]
    graph["qwen_text"] = node(
        "TextEncodeQwenImage21",
        clip=["qwen_clip", 0],
        prompt=prompt,
        negative_prompt="",
        resolution=resolution,
        **reference_inputs,
    )
    graph["qwen_cache"] = node(
        "QwenImage21Cache", model=["qwen_unet", 0], device="auto", dtype="default"
    )
    graph["qwen_latent"] = node("EmptyLatentImage", width=width, height=height, batch_size=1)
    graph["qwen_guider"] = node(
        "CFGGuider",
        model=["qwen_cache", 0],
        positive=["qwen_text", 0],
        negative=["qwen_text", 1],
        cfg=1.0,
    )
    graph["qwen_sigmas"] = node("ManualSigmas", sigmas=TURBO_SIGMAS)
    graph["qwen_euler"] = node("KSamplerSelect", sampler_name="euler")
    graph["qwen_noise"] = node("RandomNoise", noise_seed=seed)
    graph["qwen_sampler"] = node(
        "SamplerCustomAdvanced",
        noise=["qwen_noise", 0],
        guider=["qwen_guider", 0],
        sampler=["qwen_euler", 0],
        sigmas=["qwen_sigmas", 0],
        latent_image=["qwen_text", 2] if references else ["qwen_latent", 0],
    )
    graph["qwen_decode"] = node("VAEDecode", samples=["qwen_sampler", 0], vae=["qwen_vae", 0])
    return ["qwen_decode", 0]


def image(prompt, name, width=1024, height=1024, seed=1):
    graph = {}
    output = add_qwen(graph, prompt, width, height, seed)
    graph["save"] = node("SaveImage", images=output, filename_prefix="img/" + name)
    return graph


def add_shape(graph, image_file, seed, steps, octree):
    """Dựng khối 3D từ ảnh mẫu, trả về lưới."""
    graph["concept"] = node("LoadImage", image=image_file)
    graph["shape_model"] = node(
        "ImageOnlyCheckpointLoader", ckpt_name="hunyuan_3d_v2.1.safetensors"
    )
    graph["shape_sampling"] = node("ModelSamplingAuraFlow", model=["shape_model", 0], shift=1.0)
    graph["shape_vision"] = node(
        "CLIPVisionEncode", clip_vision=["shape_model", 1], image=["concept", 0], crop="center"
    )
    graph["shape_condition"] = node(
        "Hunyuan3Dv2Conditioning", clip_vision_output=["shape_vision", 0]
    )
    graph["shape_latent"] = node("EmptyLatentHunyuan3Dv2", resolution=4096, batch_size=1)
    graph["shape_sampler"] = node(
        "KSampler",
        model=["shape_sampling", 0],
        positive=["shape_condition", 0],
        negative=["shape_condition", 1],
        latent_image=["shape_latent", 0],
        seed=seed,
        steps=steps,
        cfg=5.0,
        sampler_name="euler",
        scheduler="normal",
        denoise=1.0,
    )
    graph["shape_voxel"] = node(
        "VAEDecodeHunyuan3D",
        samples=["shape_sampler", 0],
        vae=["shape_model", 2],
        num_chunks=40000,
        octree_resolution=octree,
    )
    graph["raw_mesh"] = node(
        "VoxelToMesh", voxel=["shape_voxel", 0], algorithm="surface net", threshold=0.6
    )
    # Dựng lại thành một khối kín: lưới gốc hay có vỏ kép, làm UV vỡ thành hàng chục nghìn mảnh
    graph["solid_mesh"] = node(
        "RemeshMesh",
        mesh=["raw_mesh", 0],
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
    return ["solid_mesh", 0]


def add_unwrap(graph, mesh, faces):
    """Giảm số mặt, trải UV, làm mượt pháp tuyến."""
    graph["reduced_mesh"] = node(
        "DecimateMesh", mesh=mesh, target_face_count=faces, placement_mode="midpoint"
    )
    graph["unwrapped_mesh"] = node(
        "UnwrapMesh",
        mesh=["reduced_mesh", 0],
        segmenter="pec",
        resolution=1024,
        padding=2,
        weld_distance=0.0,
    )
    graph["mesh"] = node("MeshSmoothNormals", mesh=["unwrapped_mesh", 0], crease_angle=50.0)
    return ["mesh", 0]


def orbit_camera(mesh, poles):
    return node(
        "CreateCameraOrbit",
        camera_info=mesh,
        count=4,
        yaw=360.0,
        pitch=0.0,
        poles=poles,
        start_yaw=0.0,
        start_pitch=12.0,
    )


def add_view_sheet(graph, views):
    """Ghép 6 góc nhìn thành lưới 3x2."""

    def stitch(first, second, direction):
        return node(
            "ImageStitch",
            image1=first,
            image2=second,
            direction=direction,
            match_image_size=True,
            spacing_width=0,
            spacing_color="white",
        )

    for i in range(VIEW_COUNT):
        graph[f"view_{i}"] = node("ImageFromBatch", image=views, batch_index=i, length=1)
    for row, first in (("top", 0), ("bottom", 3)):
        graph[f"{row}_pair"] = stitch([f"view_{first}", 0], [f"view_{first + 1}", 0], "right")
        graph[f"{row}_row"] = stitch([f"{row}_pair", 0], [f"view_{first + 2}", 0], "right")
    graph["sheet"] = stitch(["top_row", 0], ["bottom_row", 0], "down")
    return ["sheet", 0]


def paint_prompt(name, description):
    front = {"plane": "nose", "pilot": "face"}.get(name.split("_")[0])
    facing = f" with the {front} pointing to the bottom edge of the picture" if front else ""
    return (
        "Image 1 is a sheet with six views of one untextured grey clay 3D model in a 3x2 grid: "
        "top row straight front, left side, straight back; "
        f"bottom row right side, seen from above{facing}, seen from below{facing}. "
        f"Image 2 is the concept art of the same object: {description}. "
        "Paint the clay model in all six views with the exact colors, materials and painted "
        "details of image 2. Keep every silhouette, pose, position, scale and the grid layout "
        "of image 1 pixel-identical. "
        "All six views must be fully colored, no grey clay may remain anywhere. "
        "Colors must be consistent between views. "
        "Flat even studio lighting, no cast shadows, plain white background."
    )


def add_painted_views(graph, painted):
    """Cắt ảnh đã tô thành từng góc nhìn, kéo màu ra ngoài viền."""
    graph["upscaled"] = node(
        "ImageScale",
        image=painted,
        upscale_method="lanczos",
        width=VIEW_SIZE * 3,
        height=VIEW_SIZE * 2,
        crop="disabled",
    )
    for i in range(BAKED_VIEW_COUNT):
        graph[f"painted_{i}"] = node(
            "ImageCrop",
            image=["upscaled", 0],
            width=VIEW_SIZE,
            height=VIEW_SIZE,
            x=VIEW_SIZE * (i % 3),
            y=VIEW_SIZE * (i // 3),
        )
    batch = ["painted_0", 0]
    for i in range(1, BAKED_VIEW_COUNT):
        graph[f"batch_{i}"] = node("ImageBatch", image1=batch, image2=[f"painted_{i}", 0])
        batch = [f"batch_{i}", 0]
    graph["baked_renders"] = node(
        "ImageFromBatch", image=["render", 0], batch_index=0, length=BAKED_VIEW_COUNT
    )
    graph["color_bleed"] = node(
        "ColorBleed", image=batch, mesh_render=["baked_renders", 0], edge_shrink=4
    )
    return ["color_bleed", 0]


def model3d(
    image_file,
    name,
    description,
    faces=16000,
    seed=1,
    steps=30,
    texture_size=1024,
    octree=256,
    paint_seed=0,
):
    """Ảnh mẫu thành model có màu. paint_seed: hạt giống riêng cho bước tô màu."""
    graph = {}
    mesh = add_shape(graph, image_file, seed, steps, octree)
    if name.startswith("plane_"):
        graph["aligned_mesh"] = node("AlignForward", mesh=mesh)
        mesh = ["aligned_mesh", 0]
    mesh = add_unwrap(graph, mesh, faces)
    graph["bake_camera"] = orbit_camera(mesh, "top")
    graph["render_camera"] = orbit_camera(mesh, "top and bottom")
    graph["render"] = node(
        "RenderMesh",
        mesh=mesh,
        mode="solid",
        width=VIEW_SIZE,
        height=VIEW_SIZE,
        background="#ffffff",
        camera_info=["render_camera", 0],
    )
    sheet = add_view_sheet(graph, ["render", 0])
    graph["save_sheet"] = node("SaveImage", images=sheet, filename_prefix="grid/" + name)
    painted = add_qwen(
        graph,
        paint_prompt(name, description),
        1536,
        1024,
        seed + 7 + paint_seed,
        [sheet, ["concept", 0]],
        resolution=1254,
    )
    # gen.py tìm ảnh đã tô qua đuôi _color
    graph["save_painted"] = node("SaveImage", images=painted, filename_prefix=f"grid/{name}_color")
    graph["texture"] = node(
        "BakeTextureFromViews",
        mesh=mesh,
        images=add_painted_views(graph, painted),
        camera_info=["bake_camera", 0],
        resolution=texture_size,
        blend_exponent=5.0,
        fill_unseen=True,
    )
    graph["textured_mesh"] = node("ApplyTextureToMesh", mesh=mesh, base_color=["texture", 0])
    graph["save"] = node("SaveGLB", mesh=["textured_mesh", 0], filename_prefix="glb/" + name)
    return graph


def music(tags, name, seconds=90, bpm=120, key="C major", seed=1):
    return {
        "model": node("CheckpointLoaderSimple", ckpt_name="ace_step_1.5_turbo_aio.safetensors"),
        "text": node(
            "TextEncodeAceStepAudio1.5",
            clip=["model", 1],
            tags=tags,
            lyrics="[Instrumental]",
            seed=seed,
            bpm=bpm,
            duration=float(seconds),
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
        "sampling": node("ModelSamplingAuraFlow", model=["model", 0], shift=3.0),
        "negative": node("ConditioningZeroOut", conditioning=["text", 0]),
        "latent": node("EmptyAceStep1.5LatentAudio", seconds=float(seconds), batch_size=1),
        "sampler": node(
            "KSampler",
            model=["sampling", 0],
            positive=["text", 0],
            negative=["negative", 0],
            latent_image=["latent", 0],
            seed=seed,
            steps=8,
            cfg=1.0,
            sampler_name="euler",
            scheduler="simple",
            denoise=1.0,
        ),
        "decode": node("VAEDecodeAudio", samples=["sampler", 0], vae=["model", 2]),
        "save": node("SaveAudio", audio=["decode", 0], filename_prefix="audio/" + name),
    }


def sfx(prompt, name, seconds=2.0, seed=1):
    return {
        "model": node("CheckpointLoaderSimple", ckpt_name="stable-audio-open-1.0.safetensors"),
        "clip": node(
            "CLIPLoader", clip_name="t5-base.safetensors", type="stable_audio", device="default"
        ),
        "positive": node("CLIPTextEncode", clip=["clip", 0], text=prompt),
        "negative": node(
            "CLIPTextEncode", clip=["clip", 0], text="music, speech, noise, low quality"
        ),
        "condition": node(
            "ConditioningStableAudio",
            positive=["positive", 0],
            negative=["negative", 0],
            seconds_start=0.0,
            seconds_total=float(seconds),
        ),
        "latent": node("EmptyLatentAudio", seconds=max(6.0, float(seconds)), batch_size=1),
        "sampler": node(
            "KSampler",
            model=["model", 0],
            positive=["condition", 0],
            negative=["condition", 1],
            latent_image=["latent", 0],
            seed=seed,
            steps=50,
            cfg=5.0,
            sampler_name="dpmpp_3m_sde_gpu",
            scheduler="exponential",
            denoise=1.0,
        ),
        "decode": node("VAEDecodeAudio", samples=["sampler", 0], vae=["model", 2]),
        "save": node("SaveAudio", audio=["decode", 0], filename_prefix="audio/" + name),
    }
