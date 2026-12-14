"""
Fine-tune a small model into the CloudPet personality (Hebrew first) with LoRA.

Needs an NVIDIA GPU (8 GB+ VRAM is enough for 2B-4B models with 4-bit),
or run it for free on Google Colab (T4 GPU).

    node build_dataset.js cloudpet-feedback.jsonl   # examples + your 👍 from the app
    pip install -r requirements.txt
    python finetune.py --base google/gemma-4-E2B-it --epochs 3

Gemma models on Hugging Face need you to accept their license first (on the model page,
with your own Hugging Face account). Check the exact model name there.

The merged model is written to ./cloudpet-merged; see README.md for turning
it into an Ollama model the app can use.
"""
import argparse
import torch
from datasets import load_dataset
from peft import LoraConfig
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from trl import SFTConfig, SFTTrainer


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="google/gemma-4-E2B-it")
    ap.add_argument("--data", default="dataset.jsonl")
    ap.add_argument("--epochs", type=float, default=3)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--out", default="cloudpet-lora")
    ap.add_argument("--merged", default="cloudpet-merged")
    ap.add_argument("--no-4bit", action="store_true")
    a = ap.parse_args()

    tok = AutoTokenizer.from_pretrained(a.base)
    quant = None if a.no_4bit else BitsAndBytesConfig(
        load_in_4bit=True, bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16)
    model = AutoModelForCausalLM.from_pretrained(a.base, quantization_config=quant, device_map="auto", torch_dtype="auto")

    data = load_dataset("json", data_files=a.data, split="train").shuffle(seed=42)

    lora = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, task_type="CAUSAL_LM",
                      target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"])
    cfg = SFTConfig(
        output_dir=a.out, num_train_epochs=a.epochs, learning_rate=a.lr,
        per_device_train_batch_size=4, gradient_accumulation_steps=4,
        lr_scheduler_type="cosine", warmup_ratio=0.05, logging_steps=5,
        save_strategy="epoch", bf16=torch.cuda.is_bf16_supported(), fp16=not torch.cuda.is_bf16_supported(),
        max_length=1024, assistant_only_loss=False, report_to="none",
    )
    trainer = SFTTrainer(model=model, args=cfg, train_dataset=data, processing_class=tok, peft_config=lora)
    trainer.train()
    trainer.save_model(a.out)

    # merge LoRA into full-precision weights so llama.cpp can convert it
    from peft import AutoPeftModelForCausalLM
    del model, trainer
    torch.cuda.empty_cache()
    merged = AutoPeftModelForCausalLM.from_pretrained(a.out, torch_dtype=torch.float16, device_map="cpu").merge_and_unload()
    merged.save_pretrained(a.merged, safe_serialization=True)
    tok.save_pretrained(a.merged)
    print(f"done -> {a.merged}")


if __name__ == "__main__":
    main()
