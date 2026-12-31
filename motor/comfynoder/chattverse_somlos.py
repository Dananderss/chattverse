"""Gör att modellen och VAE:n ritar "runt kanten", så att bilden kan upprepas utan skarv.
Fungerar för SDXL och SD1.5, inte för FLUX, Krea och liknande."""
import torch


def _runt(modul, pa):
    n = 0
    for m in modul.modules():
        if isinstance(m, torch.nn.Conv2d):
            m.padding_mode = "circular" if pa else "zeros"
            n += 1
    return n


class ChattverseSomlos:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"model": ("MODEL",), "vae": ("VAE",),
                             "somlos": ("BOOLEAN", {"default": True})}}

    RETURN_TYPES = ("MODEL", "VAE")
    FUNCTION = "kor"
    CATEGORY = "Chattverse"

    def kor(self, model, vae, somlos):
        a = _runt(model.model.diffusion_model, somlos)
        b = _runt(vae.first_stage_model, somlos)
        print(f"[Chattverse] somlos={somlos}, {a}+{b} lager")
        return (model, vae)

    @classmethod
    def IS_CHANGED(cls, **k):
        return float("nan")


NODE_CLASS_MAPPINGS = {"ChattverseSomlos": ChattverseSomlos}
NODE_DISPLAY_NAME_MAPPINGS = {"ChattverseSomlos": "Chattverse: sömlös textur"}
