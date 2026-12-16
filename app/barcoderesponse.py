import io
import re
from xml.etree import ElementTree as ET

import pdf417gen
import zint
from barcode import get_barcode_class
from barcode.writer import ImageWriter, SVGWriter
from PIL import Image, ImageColor
from ppf.datamatrix import DataMatrix


BARCODE_TYPES = {
    "code128": "Code 128",
    "code39": "Code 39",
    "ean13": "EAN-13",
    "ean8": "EAN-8",
    "upca": "UPC-A",
    "itf14": "ITF-14",
    "codabar": "Codabar",
    "datamatrix": "Data Matrix",
    "pdf417": "PDF417",
}
GS1_LENGTHS = {"ean13": 12, "ean8": 7, "upca": 11, "itf14": 13}
MATRIX_LIMITS = {"datamatrix": 500, "pdf417": 800}
SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)


def gs1_check_digit(digits):
    total = sum(int(digit) * (3 if index % 2 == 0 else 1)
                for index, digit in enumerate(reversed(digits)))
    return str(-total % 10)


def _normalize(kind, text):
    if kind == "code128":
        if not re.fullmatch(r"[ -~]{1,80}", text):
            raise ValueError("use 1–80 printable ASCII characters")
    elif kind == "code39":
        if not re.fullmatch(r"[0-9A-Za-z .$/+%\-]{1,43}", text):
            raise ValueError("use 1–43 characters from 0–9, A–Z, space, or -.$/+%")
        text = text.upper()
    elif kind in GS1_LENGTHS:
        length = GS1_LENGTHS[kind]
        if not re.fullmatch(rf"[0-9]{{{length},{length + 1}}}", text):
            raise ValueError(f"use {length} or {length + 1} digits")
        digit = gs1_check_digit(text[:length])
        if len(text) > length and text[-1] != digit:
            raise ValueError(f"wrong check digit (expected {digit})")
        return text[:length] + digit, digit
    elif kind == "codabar":
        text = text.upper()
        if text[0] not in "ABCD":
            text = "A" + text
        if text[-1] not in "ABCD":
            text += "A"
        if not re.fullmatch(r"[A-D][0-9$:/.+\-]{1,40}[A-D]", text):
            raise ValueError("use 1–40 digits or -$:/.+ with optional A–D start/stop letters")
    elif len(text) > MATRIX_LIMITS[kind]:
        raise ValueError(f"use at most {MATRIX_LIMITS[kind]} characters")
    return text, None


def validate(kind, text):
    result = {"valid": False, "normalized": None, "check_digit": None, "error": None}
    if kind not in BARCODE_TYPES:
        result["error"] = "Invalid barcode type"
    elif text is None:
        result["error"] = "No text parameter"
    elif not text.strip():
        result["error"] = "Text parameter cannot be empty"
    else:
        try:
            normalized, digit = _normalize(kind, text.strip())
        except ValueError as exc:
            result["error"] = f"Invalid content for {BARCODE_TYPES[kind]}: {exc}"
        else:
            if kind in MATRIX_LIMITS:
                try:
                    _encode_matrix(kind, normalized)
                except Exception:
                    result["error"] = f"Invalid content for {BARCODE_TYPES[kind]}: cannot encode text"
                    return result
            result.update(valid=True, normalized=normalized, check_digit=digit)
    return result


def _encode_matrix(kind, text):
    if text.isascii():
        try:
            if kind == "datamatrix":
                matrix = DataMatrix(text)
                # ppf computes the modules lazily.
                return matrix, matrix.matrix
            columns = 6 if len(text) <= 100 else 12
            return None, pdf417gen.encode(text, columns=columns)
        except (ValueError, IndexError):
            pass

    # The pure-Python Data Matrix codec cannot encode Unicode. Zint also
    # supplies an explicit character-set indicator for non-ASCII PDF417.
    symbol = zint.Symbol()
    symbol.symbology = zint.Symbology.DATAMATRIX if kind == "datamatrix" else zint.Symbology.PDF417
    symbol.input_mode = zint.InputMode.UNICODE
    symbol.encode(text)
    return symbol, None


def _canvas_svg(svg, width, height, padding, bg, scale=1):
    # Supply an opaque background and quiet zone in the image itself.
    outer_width = width + padding * 2
    outer_height = height + padding * 2
    svg.set("width", str(outer_width * scale))
    svg.set("height", str(outer_height * scale))
    svg.set("viewBox", f"{-padding} {-padding} {outer_width} {outer_height}")
    rect_tag = f"{{{SVG_NS}}}rect" if svg.tag.startswith("{") else "rect"
    svg.insert(0, ET.Element(rect_tag, {
        "x": str(-padding), "y": str(-padding),
        "width": str(outer_width), "height": str(outer_height), "fill": bg,
    }))
    return ET.tostring(svg, encoding="utf-8")


def _render_matrix(kind, text, fg, bg, fmt):
    encoder, modules = _encode_matrix(kind, text)
    if isinstance(encoder, zint.Symbol):
        encoder.output_options = (zint.OutputOptions.BARCODE_MEMORY_FILE
                                  | zint.OutputOptions.BARCODE_QUIET_ZONES)
        encoder.scale = 3
        encoder.fgcolor = fg[1:]
        encoder.bgcolor = bg[1:]
        encoder.outfile = f"barcode.{fmt}"
        encoder.print()
        return bytes(encoder.memfile)
    if kind == "pdf417":
        if fmt == "png":
            return _png_bytes(pdf417gen.render_image(modules, fg_color=fg, bg_color=bg))
        svg = pdf417gen.render_svg(modules, color=fg).getroot()
        return _canvas_svg(svg, int(svg.get("width")), int(svg.get("height")), 20, bg)

    height, width = len(modules), len(modules[0])
    if fmt == "svg":
        svg = ET.fromstring(encoder.svg(fg=fg, bg=bg))
        return _canvas_svg(svg, width + 2, height + 2, 1, bg, scale=6)
    image = Image.new("RGB", (width + 4, height + 4), bg)
    foreground = ImageColor.getrgb(fg)
    for y, row in enumerate(modules, start=2):
        for x, dark in enumerate(row, start=2):
            if dark:
                image.putpixel((x, y), foreground)
    return _png_bytes(image.resize((image.width * 6, image.height * 6), Image.Resampling.NEAREST))


def _png_bytes(image):
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def render(kind, text, fg, bg, show_text, height, fmt):
    if kind in MATRIX_LIMITS:
        return _render_matrix(kind, text, fg, bg, fmt)

    output = io.BytesIO()
    writer = ImageWriter() if fmt == "png" else SVGWriter()
    options = {"add_checksum": False} if kind == "code39" else {}
    barcode = get_barcode_class("itf" if kind == "itf14" else kind)(text, writer=writer, **options)
    barcode.write(output, {
        "foreground": fg,
        "background": bg,
        "write_text": show_text,
        "module_height": 15.0 * height / 100,
        "module_width": 0.127 if kind in {"codabar", "itf14"} else 0.254,
        "quiet_zone": 3.5,
        "font_size": 8,
        "text_distance": 4,
    })
    return output.getvalue()
