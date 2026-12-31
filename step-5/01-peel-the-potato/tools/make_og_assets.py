#!/usr/bin/env python3
"""Generate the Peel the Potato OpenGraph poster and app icons.

The artwork is drawn procedurally with Pillow + NumPy so the repository stays
self-contained and the assets can be regenerated deterministically on macOS.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

OG_SIZE = (1200, 630)
ICON_SIZE = 180
SUPERSAMPLE = 2

ESPRESSO = (58, 36, 20, 255)
KRAFT = (216, 188, 147)
CREAM = (255, 248, 234)


def clamp01(value):
    return np.clip(value, 0.0, 1.0)


def smoothstep(edge0, edge1, value):
    t = clamp01((value - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def fractal_noise(width: int, height: int, seed: int, cell: int, octaves: int = 4) -> np.ndarray:
    """Smooth deterministic value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    total = np.zeros((height, width), dtype=np.float32)
    amplitude = 1.0
    normalization = 0.0
    for octave in range(octaves):
        divisor = max(2, int(cell // (2**octave)))
        grid_w = max(2, width // divisor + 2)
        grid_h = max(2, height // divisor + 2)
        grid = rng.random((grid_h, grid_w), dtype=np.float32)
        layer = Image.fromarray(np.uint8(grid * 255)).resize(
            (width, height), Image.Resampling.BICUBIC
        )
        total += np.asarray(layer, dtype=np.float32) / 255.0 * amplitude
        normalization += amplitude
        amplitude *= 0.54
    return total / normalization


def cubic_bezier(p0, p1, p2, p3, steps: int = 70):
    points = []
    for index in range(steps + 1):
        t = index / steps
        u = 1.0 - t
        x = u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]
        points.append((x, y))
    return points


def quadratic_bezier(p0, p1, p2, steps: int = 60):
    points = []
    for index in range(steps + 1):
        t = index / steps
        u = 1.0 - t
        points.append(
            (
                u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
                u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
            )
        )
    return points


def scaled_points(points, scale: int):
    return [(round(x * scale), round(y * scale)) for x, y in points]


def polygon_mask(size, points, blur: float = 0.0) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    if blur:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    return mask


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    raise RuntimeError("No usable bold/display font found on this macOS system")


def draw_tracking_text(draw: ImageDraw.ImageDraw, xy, text: str, font, fill, tracking: float):
    x, y = xy
    for character in text:
        draw.text((round(x), round(y)), character, font=font, fill=fill, anchor="lt")
        x += draw.textlength(character, font=font) + tracking


def make_paper(width: int, height: int, seed: int, icon: bool = False) -> Image.Image:
    """Warm crumpled kraft paper with fibers, folds, and blind-sunlight bands."""
    rng = np.random.default_rng(seed)
    x = np.linspace(0.0, 1.0, width, dtype=np.float32)[None, :]
    y = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]

    broad = fractal_noise(width, height, seed + 1, cell=max(90, width // 7), octaves=4)
    middle = fractal_noise(width, height, seed + 2, cell=max(28, width // 28), octaves=3)
    fine = rng.normal(0.0, 1.0, (height, width)).astype(np.float32)

    luminance = np.zeros((height, width), dtype=np.float32)
    luminance += 7.0 * (1.0 - x) + 3.0 * (1.0 - y) - 5.0 * x * y
    luminance += (broad - 0.5) * 15.0 + (middle - 0.5) * 5.0

    # Soft diagonal creases: a dark compressed ridge with a pale lifted edge.
    fold_coordinate = 0.84 * x + 0.54 * y + (broad - 0.5) * 0.018
    crease_positions = (0.07, 0.29, 0.55, 0.82)
    for index, position in enumerate(crease_positions):
        delta = fold_coordinate - position
        strength = 5.0 if icon else 7.0
        luminance -= strength * np.exp(-((delta / 0.0032) ** 2))
        luminance += strength * 0.62 * np.exp(-(((delta + 0.0055) / 0.0065) ** 2))

    # Diagonal afternoon window-blind bars, deliberately low contrast.
    phase = np.mod(x + 0.31 * y + (middle - 0.5) * 0.012, 0.155)
    beam = smoothstep(0.012, 0.032, phase) * (1.0 - smoothstep(0.060, 0.082, phase))
    blind_shadow = smoothstep(0.088, 0.104, phase) * (1.0 - smoothstep(0.132, 0.150, phase))
    luminance += (8.0 if icon else 11.0) * beam - (5.0 if icon else 7.0) * blind_shadow

    # Warm window light and a very gentle edge vignette.
    luminance += 7.0 * np.exp(-(((x - 0.76) / 0.52) ** 2 + ((y - 0.18) / 0.62) ** 2))
    luminance -= 7.0 * ((x - 0.5) ** 2 + (y - 0.5) ** 2)
    luminance += fine * (1.25 if icon else 1.65)

    base = np.array(KRAFT, dtype=np.float32)
    tint = (middle - 0.5)[..., None] * np.array([10.0, 7.0, 2.0], dtype=np.float32)
    pixels = base[None, None, :] + luminance[..., None] + tint
    paper = Image.fromarray(np.uint8(np.clip(pixels, 0, 255))).convert("RGBA")

    # Paper fibers and tiny dark-brown flecks.
    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    fiber_count = max(120, int(width * height / (2600 if icon else 1900)))
    for _ in range(fiber_count):
        px = float(rng.uniform(0, width))
        py = float(rng.uniform(0, height))
        length = float(rng.uniform(1.5, 8.0) * max(1.0, width / 1200))
        angle = float(rng.normal(-0.22, 0.34))
        dx = math.cos(angle) * length
        dy = math.sin(angle) * length
        if rng.random() < 0.55:
            color = (83, 51, 25, int(rng.integers(7, 20)))
        else:
            color = (255, 239, 202, int(rng.integers(8, 24)))
        draw.line((px, py, px + dx, py + dy), fill=color, width=1)

    speck_count = max(90, int(width * height / (4200 if icon else 3000)))
    for _ in range(speck_count):
        px = float(rng.uniform(0, width))
        py = float(rng.uniform(0, height))
        radius = float(rng.uniform(0.35, 1.25) * max(1.0, width / 1200))
        alpha = int(rng.integers(18, 54))
        draw.ellipse((px - radius, py - radius, px + radius, py + radius), fill=(74, 43, 21, alpha))

    return Image.alpha_composite(paper, overlay)


def make_potato(seed: int = 23, scale: int = SUPERSAMPLE) -> Image.Image:
    """Paint a plump roasted potato with a ragged, steaming split."""
    width, height = 1000 * scale, 520 * scale
    rng = np.random.default_rng(seed)

    body_segments = [
        ((66, 282), (112, 188), (286, 126), (500, 141)),
        ((500, 141), (704, 148), (862, 178), (910, 244)),
        ((910, 244), (940, 286), (900, 326), (826, 354)),
        ((826, 354), (674, 426), (354, 442), (172, 382)),
        ((172, 382), (105, 356), (54, 321), (66, 282)),
    ]
    body_points = []
    for segment in body_segments:
        body_points.extend(cubic_bezier(*segment, steps=65))
    # Break the mathematical smoothness with tiny, low-frequency silhouette wobbles.
    source_points = list(body_points)
    for index, (px, py) in enumerate(source_points):
        previous = source_points[(index - 1) % len(source_points)]
        following = source_points[(index + 1) % len(source_points)]
        dx = following[0] - previous[0]
        dy = following[1] - previous[1]
        length = max(0.001, math.hypot(dx, dy))
        nx, ny = -dy / length, dx / length
        wobble = 1.8 * math.sin(index * 0.39 + seed) + 0.9 * math.sin(index * 0.91 + seed * 0.7)
        body_points[index] = (px + nx * wobble, py + ny * wobble)
    body_points = scaled_points(body_points, scale)
    body_mask = polygon_mask((width, height), body_points)

    x = np.linspace(0.0, 1.0, width, dtype=np.float32)[None, :]
    y = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    broad = fractal_noise(width, height, seed + 10, cell=105 * scale, octaves=4)
    creases = fractal_noise(width, height, seed + 11, cell=24 * scale, octaves=3)
    char_noise = fractal_noise(width, height, seed + 12, cell=72 * scale, octaves=3)
    micro = rng.normal(0.0, 1.0, (height, width)).astype(np.float32)

    vertical = np.broadcast_to(clamp01((y - 0.19) / 0.66), (height, width))
    top_color = np.array([181.0, 91.0, 38.0], dtype=np.float32)
    bottom_color = np.array([103.0, 43.0, 22.0], dtype=np.float32)
    skin = top_color[None, None, :] * (1.0 - vertical[..., None]) + bottom_color[None, None, :] * vertical[..., None]
    skin += (broad - 0.5)[..., None] * np.array([50.0, 31.0, 14.0], dtype=np.float32)
    skin += (creases - 0.5)[..., None] * np.array([18.0, 11.0, 5.0], dtype=np.float32)

    char_field = char_noise + 0.08 * (np.abs(x - 0.5) * 1.7) + 0.04 * (1.0 - y)
    char_amount = smoothstep(0.64, 0.83, char_field)
    skin -= char_amount[..., None] * np.array([40.0, 26.0, 14.0], dtype=np.float32)

    highlight = np.exp(-(((x - 0.31) / 0.31) ** 2 + ((y - 0.24) / 0.22) ** 2))
    skin += highlight[..., None] * np.array([48.0, 32.0, 10.0], dtype=np.float32)
    volume = np.exp(-(((x - 0.39) / 0.43) ** 2 + ((y - 0.36) / 0.34) ** 2))
    skin += volume[..., None] * np.array([13.0, 9.0, 3.0], dtype=np.float32)
    skin -= smoothstep(0.47, 0.96, x)[..., None] * np.array([23.0, 15.0, 8.0], dtype=np.float32)
    underside = smoothstep(0.67, 0.94, y)
    skin -= underside[..., None] * np.array([19.0, 12.0, 7.0], dtype=np.float32)
    skin += micro[..., None] * 1.8

    potato = Image.fromarray(np.uint8(np.clip(skin, 0, 255))).convert("RGBA")
    potato.putalpha(body_mask)

    # Thin warm rim light along the top edge and a grounded dark lower edge.
    edge_inner = body_mask.filter(ImageFilter.MinFilter(9 * scale + 1))
    edge_mask = ImageChops.subtract(body_mask, edge_inner)
    edge_values = np.asarray(edge_mask, dtype=np.float32) / 255.0
    top_edge = edge_values * (1.0 - smoothstep(0.36, 0.58, y))
    bottom_edge = edge_values * smoothstep(0.58, 0.88, y)
    rim_pixels = np.zeros((height, width, 4), dtype=np.uint8)
    rim_pixels[..., :3] = np.array([235, 143, 62], dtype=np.uint8)
    rim_pixels[..., 3] = np.uint8(np.clip(top_edge * 76, 0, 255))
    potato = Image.alpha_composite(potato, Image.fromarray(rim_pixels))
    lower_pixels = np.zeros((height, width, 4), dtype=np.uint8)
    lower_pixels[..., :3] = np.array([54, 23, 10], dtype=np.uint8)
    lower_pixels[..., 3] = np.uint8(np.clip(bottom_edge * 82, 0, 255))
    potato = Image.alpha_composite(potato, Image.fromarray(lower_pixels))

    # Roasted wrinkles: paired dark creases and warm lifted ridges.
    wrinkle_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    wrinkle_draw = ImageDraw.Draw(wrinkle_layer)
    for _ in range(118):
        start_x = float(rng.uniform(105, 865))
        start_y = float(rng.uniform(160, 405))
        length = float(rng.uniform(20, 82))
        bend = float(rng.uniform(-10, 10))
        points = quadratic_bezier(
            (start_x, start_y),
            (start_x + length * 0.48, start_y + bend),
            (start_x + length, start_y + bend * 0.25),
            steps=18,
        )
        points = scaled_points(points, scale)
        wrinkle_draw.line(points, fill=(67, 29, 13, int(rng.integers(28, 62))), width=max(1, 2 * scale))
        lifted = [(px, py - 2 * scale) for px, py in points]
        wrinkle_draw.line(lifted, fill=(255, 190, 98, int(rng.integers(16, 38))), width=max(1, scale))
    # Longer roast wrinkles follow the curvature of the tuber.
    for _ in range(30):
        start_x = float(rng.uniform(135, 730))
        upper = rng.random() < 0.5
        start_y = float(rng.uniform(169, 220) if upper else rng.uniform(345, 401))
        length = float(rng.uniform(58, 138))
        bend = float(rng.uniform(-18, 18))
        points = quadratic_bezier(
            (start_x, start_y),
            (start_x + length * 0.52, start_y + bend),
            (start_x + length, start_y + bend * 0.18),
            steps=26,
        )
        points = scaled_points(points, scale)
        wrinkle_draw.line(points, fill=(62, 26, 11, int(rng.integers(30, 58))), width=max(1, 2 * scale), joint="curve")
        wrinkle_draw.line(
            [(px, py - 2 * scale) for px, py in points],
            fill=(255, 187, 91, int(rng.integers(18, 40))),
            width=max(1, scale),
            joint="curve",
        )
    wrinkle_layer.putalpha(ImageChops.multiply(wrinkle_layer.getchannel("A"), body_mask))
    potato = Image.alpha_composite(potato, wrinkle_layer)

    # Tiny recessed potato eyes.
    eye_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    eye_draw = ImageDraw.Draw(eye_layer)
    eye_positions = [
        (190, 236, 8, 5),
        (272, 343, 7, 5),
        (363, 178, 6, 4),
        (734, 210, 8, 5),
        (824, 291, 7, 5),
        (652, 397, 6, 4),
        (448, 413, 5, 3),
    ]
    for ex, ey, rx, ry in eye_positions:
        box = ((ex - rx) * scale, (ey - ry) * scale, (ex + rx) * scale, (ey + ry) * scale)
        eye_draw.ellipse(box, fill=(210, 126, 57, 90))
        inner = ((ex - rx * 0.55) * scale, (ey - ry * 0.55) * scale, (ex + rx * 0.55) * scale, (ey + ry * 0.55) * scale)
        eye_draw.ellipse(inner, fill=(57, 25, 12, 185))
        eye_draw.arc(box, 195, 335, fill=(255, 193, 103, 105), width=max(1, scale))
    eye_layer.putalpha(ImageChops.multiply(eye_layer.getchannel("A"), body_mask))
    potato = Image.alpha_composite(potato, eye_layer)

    # Irregular split aperture.
    opening_points = []
    for index in range(96):
        angle = 2.0 * math.pi * index / 96
        ragged = (
            1.0
            + 0.075 * math.sin(3 * angle + 0.8)
            + 0.045 * math.sin(7 * angle + 2.1)
            + 0.025 * math.sin(13 * angle + 0.2)
        )
        ox = 515 + 168 * math.cos(angle) * ragged + 8 * math.sin(2 * angle)
        oy = 264 + 96 * math.sin(angle) * ragged + 5 * math.cos(3 * angle)
        opening_points.append((ox, oy))
    opening_points = scaled_points(opening_points, scale)
    opening_mask = polygon_mask((width, height), opening_points, blur=0.45 * scale)

    # Soft shadow cast by the raised skin lip onto the flesh.
    shadow_mask = Image.new("L", (width, height), 0)
    shadow_mask.paste(opening_mask, (0, round(7 * scale)))
    shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(9 * scale))
    shadow_mask = ImageChops.subtract(shadow_mask, opening_mask).point(lambda value: int(value * 0.58))
    shadow_layer = Image.new("RGBA", (width, height), (54, 23, 9, 0))
    shadow_layer.putalpha(shadow_mask)
    potato = Image.alpha_composite(potato, shadow_layer)

    # Pale roasted inner-skin rim.
    dilated_opening = opening_mask.filter(ImageFilter.MaxFilter(15 * scale + 1))
    outer_rim = ImageChops.subtract(dilated_opening, opening_mask).filter(ImageFilter.GaussianBlur(0.7 * scale))
    rim_layer = Image.new("RGBA", (width, height), (205, 122, 35, 0))
    rim_layer.putalpha(outer_rim.point(lambda value: int(value * 0.92)))
    potato = Image.alpha_composite(potato, rim_layer)

    # Glowing fluffy flesh.
    flesh_noise = fractal_noise(width, height, seed + 20, cell=13 * scale, octaves=4)
    fiber_noise = fractal_noise(width, height, seed + 21, cell=31 * scale, octaves=3)
    flesh_fine = rng.normal(0.0, 1.0, (height, width)).astype(np.float32)
    flesh_vertical = np.broadcast_to(clamp01((y - 0.31) / 0.40), (height, width))
    flesh_top = np.array([255.0, 216.0, 86.0], dtype=np.float32)
    flesh_bottom = np.array([233.0, 151.0, 32.0], dtype=np.float32)
    flesh = flesh_top[None, None, :] * (1.0 - flesh_vertical[..., None]) + flesh_bottom[None, None, :] * flesh_vertical[..., None]
    flesh += (flesh_noise - 0.5)[..., None] * np.array([28.0, 30.0, 16.0], dtype=np.float32)
    fibers = np.sin(x * 155.0 + fiber_noise * 12.0) * np.sin(y * 92.0 - fiber_noise * 7.0)
    flesh += fibers[..., None] * np.array([5.0, 6.0, 2.0], dtype=np.float32)
    flesh_highlight = np.exp(-(((x - 0.485) / 0.09) ** 2 + ((y - 0.43) / 0.08) ** 2))
    flesh += flesh_highlight[..., None] * np.array([16.0, 14.0, 7.0], dtype=np.float32)
    flesh_edge = ImageChops.subtract(opening_mask, opening_mask.filter(ImageFilter.MinFilter(21 * scale + 1)))
    flesh -= (np.asarray(flesh_edge, dtype=np.float32) / 255.0)[..., None] * np.array([34.0, 27.0, 10.0], dtype=np.float32)
    flesh += flesh_fine[..., None] * 2.0

    flesh_image = Image.fromarray(np.uint8(np.clip(flesh, 0, 255))).convert("RGBA")
    flesh_image.putalpha(opening_mask)
    potato = Image.alpha_composite(potato, flesh_image)

    # Fine starch granules and moist glints, clipped to the opening.
    crumb_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    crumb_draw = ImageDraw.Draw(crumb_layer)
    for _ in range(165):
        px = float(rng.uniform(350, 682))
        py = float(rng.uniform(172, 354))
        radius = float(rng.uniform(0.6, 2.0))
        if rng.random() < 0.58:
            color = (255, 239, 151, int(rng.integers(35, 95)))
        else:
            color = (171, 91, 17, int(rng.integers(25, 70)))
        crumb_draw.ellipse(
            ((px - radius) * scale, (py - radius) * scale, (px + radius) * scale, (py + radius) * scale),
            fill=color,
        )
    for _ in range(24):
        px = float(rng.uniform(385, 645))
        py = float(rng.uniform(190, 330))
        length = float(rng.uniform(5, 17))
        crumb_draw.arc(
            ((px - length) * scale, (py - 3) * scale, (px + length) * scale, (py + 5) * scale),
            200,
            338,
            fill=(255, 228, 126, 62),
            width=max(1, scale),
        )
    crumb_layer.putalpha(ImageChops.multiply(crumb_layer.getchannel("A"), opening_mask))
    potato = Image.alpha_composite(potato, crumb_layer)

    # Crisp bright top lip and darker lower lip make the split feel physically thick.
    lip_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    lip_draw = ImageDraw.Draw(lip_layer)
    top_lip = opening_points[48:]
    bottom_lip = opening_points[:49]
    lip_draw.line(top_lip, fill=(255, 205, 91, 185), width=max(1, 3 * scale), joint="curve")
    lip_draw.line(bottom_lip, fill=(119, 57, 15, 145), width=max(1, 3 * scale), joint="curve")
    lip_layer.putalpha(ImageChops.multiply(lip_layer.getchannel("A"), dilated_opening))
    potato = Image.alpha_composite(potato, lip_layer)

    # A few subtle char freckles around the ends.
    char_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    char_draw = ImageDraw.Draw(char_layer)
    for _ in range(52):
        px = float(rng.uniform(95, 900))
        py = float(rng.uniform(165, 400))
        radius = float(rng.uniform(1.0, 4.2))
        char_draw.ellipse(
            ((px - radius) * scale, (py - radius * 0.65) * scale, (px + radius) * scale, (py + radius * 0.65) * scale),
            fill=(47, 20, 10, int(rng.integers(25, 75))),
        )
    char_layer.putalpha(ImageChops.multiply(char_layer.getchannel("A"), body_mask))
    potato = Image.alpha_composite(potato, char_layer)

    return potato


def strip_polygon(centerline, widths):
    left = []
    right = []
    for index, (px, py) in enumerate(centerline):
        previous = centerline[max(0, index - 1)]
        following = centerline[min(len(centerline) - 1, index + 1)]
        dx = following[0] - previous[0]
        dy = following[1] - previous[1]
        length = max(0.001, math.hypot(dx, dy))
        nx, ny = -dy / length, dx / length
        width = widths[index]
        left.append((px + nx * width, py + ny * width))
        right.append((px - nx * width, py - ny * width))
    return left + list(reversed(right))


def make_peel_scrap(seed: int, scale: int = SUPERSAMPLE) -> Image.Image:
    width, height = 300 * scale, 180 * scale
    rng = np.random.default_rng(seed)
    centerline = cubic_bezier((30, 121), (82, 34), (198, 151), (270, 66), steps=80)
    widths = []
    for index in range(len(centerline)):
        t = index / (len(centerline) - 1)
        taper = math.sin(math.pi * (0.08 + 0.84 * t)) ** 0.55
        widths.append((12 + 23 * taper) * (1.0 + 0.045 * math.sin(index * 0.47 + seed) + 0.022 * math.sin(index * 1.31)))
    outer_points = scaled_points(strip_polygon(centerline, widths), scale)
    outer_mask = polygon_mask((width, height), outer_points, blur=0.35 * scale)

    x = np.linspace(0.0, 1.0, width, dtype=np.float32)[None, :]
    y = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    noise = fractal_noise(width, height, seed + 4, cell=18 * scale, octaves=3)
    gradient = np.broadcast_to(clamp01((y - 0.15) / 0.75), (height, width))
    dark = np.array([111.0, 48.0, 22.0], dtype=np.float32)
    light = np.array([181.0, 91.0, 35.0], dtype=np.float32)
    pixels = dark[None, None, :] * (1.0 - gradient[..., None]) + light[None, None, :] * gradient[..., None]
    pixels += (noise - 0.5)[..., None] * np.array([33.0, 21.0, 9.0], dtype=np.float32)
    scrap = Image.fromarray(np.uint8(np.clip(pixels, 0, 255))).convert("RGBA")
    scrap.putalpha(outer_mask)

    # Golden torn underside visible along the curled inner edge.
    inner_center = [(px, py - 5.5) for px, py in centerline]
    inner_widths = [max(3.0, value * 0.43) for value in widths]
    inner_points = scaled_points(strip_polygon(inner_center, inner_widths), scale)
    inner_mask = polygon_mask((width, height), inner_points, blur=0.3 * scale)
    inner_noise = fractal_noise(width, height, seed + 8, cell=9 * scale, octaves=3)
    inner_pixels = np.array([236.0, 164.0, 55.0], dtype=np.float32)[None, None, :] + (inner_noise - 0.5)[..., None] * 30.0
    inner = Image.fromarray(np.uint8(np.clip(inner_pixels, 0, 255))).convert("RGBA")
    inner.putalpha(ImageChops.multiply(inner_mask, outer_mask))
    scrap = Image.alpha_composite(scrap, inner)

    detail = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    detail_draw = ImageDraw.Draw(detail)
    detail_draw.line(outer_points + [outer_points[0]], fill=(72, 29, 12, 118), width=max(1, 2 * scale), joint="curve")
    edge = scaled_points(centerline, scale)
    detail_draw.line(edge, fill=(255, 191, 82, 72), width=max(1, 2 * scale), joint="curve")
    for _ in range(28):
        px = float(rng.uniform(45, 265))
        py = float(rng.uniform(45, 140))
        radius = float(rng.uniform(0.6, 1.8))
        detail_draw.ellipse(
            ((px - radius) * scale, (py - radius) * scale, (px + radius) * scale, (py + radius) * scale),
            fill=(66, 28, 12, int(rng.integers(30, 80))),
        )
    detail.putalpha(ImageChops.multiply(detail.getchannel("A"), outer_mask))
    scrap = Image.alpha_composite(scrap, detail)
    return scrap


def paste_centered(base: Image.Image, sprite: Image.Image, center, width: int, angle: float = 0.0):
    target_width = max(1, int(round(width)))
    target_height = max(1, int(round(sprite.height * target_width / sprite.width)))
    resized = sprite.resize((target_width, target_height), Image.Resampling.LANCZOS)
    if angle:
        resized = resized.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    x = int(round(center[0] - resized.width / 2))
    y = int(round(center[1] - resized.height / 2))
    base.alpha_composite(resized, (x, y))
    return resized, (x, y)


def paste_with_shadow(
    base: Image.Image,
    sprite: Image.Image,
    center,
    width: int,
    angle: float,
    scale: int,
    shadow_offset=(10, 20),
    blur: float = 15,
    opacity: int = 82,
):
    target_width = max(1, int(round(width)))
    target_height = max(1, int(round(sprite.height * target_width / sprite.width)))
    resized = sprite.resize((target_width, target_height), Image.Resampling.LANCZOS)
    if angle:
        resized = resized.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)

    alpha = resized.getchannel("A")
    shadow = Image.new("RGBA", resized.size, (64, 31, 13, 0))
    shadow.putalpha(alpha.point(lambda value: int(value * opacity / 255)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur * scale))
    x = int(round(center[0] - resized.width / 2))
    y = int(round(center[1] - resized.height / 2))
    base.alpha_composite(shadow, (x + shadow_offset[0] * scale, y + shadow_offset[1] * scale))
    base.alpha_composite(resized, (x, y))


def add_soft_glow(base: Image.Image, center, radius, color, scale: int):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    cx, cy = center
    r = radius
    draw.ellipse(
        ((cx - r) * scale, (cy - r) * scale, (cx + r) * scale, (cy + r) * scale),
        fill=color,
    )
    layer = layer.filter(ImageFilter.GaussianBlur(r * 0.55 * scale))
    base.alpha_composite(layer)


def draw_steam(base: Image.Image, origin, scale: int, seed: int, strength: float = 1.0):
    rng = np.random.default_rng(seed)
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    ox, oy = origin
    for index in range(3):
        start_x = ox + (index - 1) * 23 + float(rng.uniform(-5, 5))
        start_y = oy + float(rng.uniform(-4, 7))
        height = float(rng.uniform(72, 116))
        drift = float(rng.uniform(-28, 24))
        points = cubic_bezier(
            (start_x, start_y),
            (start_x - 18 + drift * 0.2, start_y - height * 0.30),
            (start_x + 24 + drift * 0.5, start_y - height * 0.67),
            (start_x + drift, start_y - height),
            steps=70,
        )
        points = scaled_points(points, scale)
        alpha = int((43 if index != 1 else 58) * strength)
        draw.line(points, fill=(255, 246, 218, alpha), width=max(1, round(3.2 * scale)), joint="curve")
        thin = [(px + 2 * scale, py) for px, py in points]
        draw.line(thin, fill=(255, 252, 235, int(alpha * 0.55)), width=max(1, scale), joint="curve")
    layer = layer.filter(ImageFilter.GaussianBlur(3.2 * scale))
    base.alpha_composite(layer)


def make_og_poster() -> Image.Image:
    scale = SUPERSAMPLE
    width, height = OG_SIZE[0] * scale, OG_SIZE[1] * scale
    canvas = make_paper(width, height, seed=101, icon=False)
    add_soft_glow(canvas, (872, 302), 245, (255, 221, 149, 31), scale)

    # A loose peel curl sits behind the hero, echoing the reference composition.
    rear_scrap = make_peel_scrap(seed=71, scale=scale)
    paste_with_shadow(
        canvas,
        rear_scrap,
        (1070 * scale, 181 * scale),
        width=188 * scale,
        angle=27,
        scale=scale,
        shadow_offset=(5, 9),
        blur=8,
        opacity=55,
    )

    potato = make_potato(seed=23, scale=scale)
    paste_with_shadow(
        canvas,
        potato,
        (866 * scale, 343 * scale),
        width=732 * scale,
        angle=12,
        scale=scale,
        shadow_offset=(11, 22),
        blur=16,
        opacity=88,
    )

    front_scrap = make_peel_scrap(seed=91, scale=scale)
    paste_with_shadow(
        canvas,
        front_scrap,
        (727 * scale, 495 * scale),
        width=174 * scale,
        angle=-17,
        scale=scale,
        shadow_offset=(6, 10),
        blur=8,
        opacity=62,
    )

    draw_steam(canvas, (845, 238), scale=scale, seed=303, strength=1.0)

    # Editorial typography.
    text_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(text_layer)
    eyebrow_font = load_font(17 * scale, bold=True)
    title_font = load_font(108 * scale, bold=True)
    subtitle_font = load_font(27 * scale, bold=True)
    body_font = load_font(22 * scale, bold=False)
    footer_font = load_font(14 * scale, bold=True)

    draw_tracking_text(
        draw,
        (76 * scale, 69 * scale),
        "A TINY ROASTED POTATO GAME",
        eyebrow_font,
        (93, 55, 28, 225),
        tracking=1.8 * scale,
    )
    draw.text((72 * scale, 116 * scale), "Peel the", font=title_font, fill=ESPRESSO, anchor="lt")
    draw.text((72 * scale, 226 * scale), "Potato", font=title_font, fill=ESPRESSO, anchor="lt")

    # Small hand-drawn accent under the title.
    accent = quadratic_bezier((77, 344), (188, 350), (330, 341), steps=45)
    accent = scaled_points(accent, scale)
    draw.line(accent, fill=(181, 82, 31, 220), width=5 * scale, joint="curve")
    draw.line([(px, py + 5 * scale) for px, py in accent], fill=(255, 221, 158, 95), width=max(1, scale), joint="curve")

    draw.text((76 * scale, 386 * scale), "Slow peel. Warm snack.", font=subtitle_font, fill=(74, 43, 23, 245), anchor="lt")
    draw.text((76 * scale, 426 * scale), "A cozy little potato toy.", font=body_font, fill=(94, 59, 33, 225), anchor="lt")

    # Bottom-left tactile badge.
    badge = (76 * scale, 514 * scale, 320 * scale, 556 * scale)
    draw.rounded_rectangle(badge, radius=21 * scale, fill=(255, 248, 234, 176), outline=(83, 48, 24, 42), width=max(1, scale))
    draw.ellipse((92 * scale, 530 * scale, 102 * scale, 540 * scale), fill=(190, 83, 31, 235))
    draw_tracking_text(
        draw,
        (113 * scale, 526 * scale),
        "FRESH FROM THE OVEN",
        footer_font,
        (78, 44, 23, 235),
        tracking=1.15 * scale,
    )

    canvas = Image.alpha_composite(canvas, text_layer)
    return canvas.resize(OG_SIZE, Image.Resampling.LANCZOS).convert("RGB")


def make_icon_master() -> Image.Image:
    scale = 4
    size = ICON_SIZE * scale
    canvas = make_paper(size, size, seed=509, icon=True)
    add_soft_glow(canvas, (91, 76), 72, (255, 227, 164, 44), scale)

    potato = make_potato(seed=23, scale=SUPERSAMPLE)
    paste_with_shadow(
        canvas,
        potato,
        (90 * scale, 99 * scale),
        width=143 * scale,
        angle=12,
        scale=scale,
        shadow_offset=(3, 7),
        blur=5,
        opacity=78,
    )

    scrap = make_peel_scrap(seed=91, scale=SUPERSAMPLE)
    paste_with_shadow(
        canvas,
        scrap,
        (132 * scale, 137 * scale),
        width=42 * scale,
        angle=-17,
        scale=scale,
        shadow_offset=(2, 3),
        blur=3,
        opacity=58,
    )
    draw_steam(canvas, (89, 77), scale=scale, seed=303, strength=0.72)

    rounded = Image.new("L", (size, size), 0)
    ImageDraw.Draw(rounded).rounded_rectangle((0, 0, size - 1, size - 1), radius=34 * scale, fill=255)
    canvas.putalpha(rounded)

    border = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    border_draw = ImageDraw.Draw(border)
    border_draw.rounded_rectangle(
        (5 * scale, 5 * scale, size - 5 * scale, size - 5 * scale),
        radius=29 * scale,
        outline=(255, 246, 219, 54),
        width=2 * scale,
    )
    border.putalpha(ImageChops.multiply(border.getchannel("A"), rounded))
    canvas = Image.alpha_composite(canvas, border)
    return canvas


def save_assets():
    ASSETS.mkdir(parents=True, exist_ok=True)

    og = make_og_poster()
    og.save(ASSETS / "og-share.jpg", quality=95, subsampling=0, optimize=True, dpi=(144, 144))

    icon = make_icon_master()
    for filename, size in (("icon-180.png", 180), ("icon-64.png", 64), ("favicon.png", 32)):
        resized = icon.resize((size, size), Image.Resampling.LANCZOS)
        corner_mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(corner_mask).rounded_rectangle(
            (0, 0, size - 1, size - 1),
            radius=round(34 * size / ICON_SIZE),
            fill=255,
        )
        resized.putalpha(ImageChops.multiply(resized.getchannel("A"), corner_mask))
        resized.save(ASSETS / filename, optimize=True)

    # Fail loudly if a future edit accidentally changes the required dimensions.
    expected = {
        "og-share.jpg": (1200, 630),
        "icon-180.png": (180, 180),
        "icon-64.png": (64, 64),
        "favicon.png": (32, 32),
    }
    for filename, size in expected.items():
        with Image.open(ASSETS / filename) as image:
            if image.size != size:
                raise RuntimeError(f"{filename} is {image.size}, expected {size}")
        print(f"wrote {filename} ({size[0]}x{size[1]})")


if __name__ == "__main__":
    save_assets()
