#!/usr/bin/env bash
# Cài môi trường sinh tài nguyên vào trong thư mục dự án (tải khoảng 40 GB). Cần: uv, git, curl, ffmpeg, card NVIDIA 12 GB.
# Blender 5.2 LTS bản portable: tải zip ở blender.org rồi giải nén vào .tools/blender (có blender.exe ngay trong đó).
set -e; cd "$(dirname "$0")/.."; H=https://huggingface.co; mkdir -p .tools work/front
[ -d .tools/ComfyUI ] || git clone --branch v0.50.0 --depth 1 https://github.com/comfyanonymous/ComfyUI .tools/ComfyUI
export UV_CACHE_DIR="$PWD/.cache/uv" UV_PYTHON_INSTALL_DIR="$PWD/.tools/python"
[ -d .venv130 ] || uv venv --python 3.12 .venv130
uv pip install --python .venv130 torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu130   # bản cu128 chậm hơn gần 4 lần
uv pip install --python .venv130 -r pipeline/requirements.txt trimesh huggingface_hub psutil
d() { [ -f "models/$1" ] || { curl -fL --retry 5 -C - --create-dirs -o "models/$1.tam" "$H/$2" && mv "models/$1.tam" "models/$1"; }; }
Q=Comfy-Org/Qwen-Image-2.1/resolve/main
d diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors $Q/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors
d text_encoders/qwen3vl_8b_w4a8.safetensors $Q/text_encoders/qwen3vl_8b_w4a8.safetensors
d vae/qwen_image_2.1_vae_bf16.safetensors $Q/vae/qwen_image_2.1_vae_bf16.safetensors
d checkpoints/hunyuan_3d_v2.1.safetensors Comfy-Org/hunyuan3D_2.1_repackaged/resolve/main/hunyuan_3d_v2.1.safetensors
d checkpoints/ace_step_1.5_turbo_aio.safetensors Comfy-Org/ace_step_1.5_ComfyUI_files/resolve/main/checkpoints/ace_step_1.5_turbo_aio.safetensors
d checkpoints/stable-audio-open-1.0.safetensors Comfy-Org/stable-audio-open-1.0_repackaged/resolve/main/stable-audio-open-1.0.safetensors
d text_encoders/t5-base.safetensors google-t5/t5-base/resolve/main/model.safetensors
echo "Xong. Chạy: .venv130/Scripts/python pipeline/gen.py concept"
