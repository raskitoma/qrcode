from flask import Flask, Response, render_template, request
import os
from urllib.parse import urlparse
import barcoderesponse
from qrcoderesponse import (
    BG_COLOR,
    DEFAULT_LOGO_SCALE,
    FG_COLOR,
    HEX_COLOR_RE,
    _normalized_hex_color,
    qrcoderesponse,
)

MAX_QR_TEXT_LENGTH = 2048
MAX_LOGO_BYTES = 2 * 1024 * 1024
DEFAULT_LOGO_DARK_URL = "/img/rask_logo-white.svg"
DEFAULT_LOGO_LIGHT_URL = "/img/rask_logo-black.svg"

app = Flask(
    __name__,
    static_url_path="",
    static_folder="static",
    template_folder="templates",
)
app.config.setdefault("MAX_QR_TEXT_LENGTH", MAX_QR_TEXT_LENGTH)
app.config.setdefault("MAX_CONTENT_LENGTH", MAX_LOGO_BYTES)


def _safe_logo_url(raw_url, default_url):
    if not raw_url or not isinstance(raw_url, str):
        return default_url
    candidate = raw_url.strip()
    if candidate.startswith("/") and not candidate.startswith("//"):
        return candidate
    parsed = urlparse(candidate)
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return candidate
    return default_url


@app.after_request
def apply_security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; "
        "img-src 'self' blob: data: https:; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "script-src 'self' 'wasm-unsafe-eval'; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'",
    )
    return response


@app.route("/")
def show_form():
    logo_dark = _safe_logo_url(os.getenv("LOGO_DARK_URL"), DEFAULT_LOGO_DARK_URL)
    logo_light = _safe_logo_url(os.getenv("LOGO_LIGHT_URL"), DEFAULT_LOGO_LIGHT_URL)
    return render_template(
        "index.html",
        logo_dark=logo_dark,
        logo_light=logo_light,
        fg_color=FG_COLOR,
        bg_color=BG_COLOR,
    )


@app.route("/qr", methods=["GET", "POST"])
def generate_qrcode():
    text = request.values.get("text")

    if text is None:
        return "No text parameter", 400

    text = text.strip()
    if not text:
        return "Text parameter cannot be empty", 400

    max_length = app.config.get("MAX_QR_TEXT_LENGTH", MAX_QR_TEXT_LENGTH)
    if len(text) > max_length:
        return f"Text parameter is too long (max {max_length} characters)", 400

    fg_color = request.values.get("fg_color", FG_COLOR).strip()
    bg_color = request.values.get("bg_color", BG_COLOR).strip()
    if not HEX_COLOR_RE.match(fg_color) or not HEX_COLOR_RE.match(bg_color):
        return "Invalid color parameter (expected 6-digit hex color)", 400

    logo_file = request.files.get("logo")
    logo_scale = request.values.get("logo_scale", DEFAULT_LOGO_SCALE)
    drawer = request.values.get("drawer", "square")

    return qrcoderesponse(
        text,
        logo_file=logo_file,
        logo_scale=logo_scale,
        fg_color=fg_color,
        bg_color=bg_color,
        drawer_name=drawer,
    )


@app.get("/barcode/validate")
def validate_barcode():
    return barcoderesponse.validate(request.args.get("type", "code128"), request.args.get("text"))


def _barcode_error(message):
    return Response(message, status=400, mimetype="text/plain")


@app.route("/barcode", methods=["GET", "POST"])
def generate_barcode():
    kind = request.values.get("type", "code128")
    validated = barcoderesponse.validate(kind, request.values.get("text"))
    if not validated["valid"]:
        return _barcode_error(validated["error"])

    fg = request.values.get("fg_color", FG_COLOR).strip()
    bg = request.values.get("bg_color", BG_COLOR).strip()
    if not HEX_COLOR_RE.fullmatch(fg) or not HEX_COLOR_RE.fullmatch(bg):
        return _barcode_error("Invalid color parameter (expected 6-digit hex color)")
    fg, bg = _normalized_hex_color(fg), _normalized_hex_color(bg)
    if fg == bg:
        return _barcode_error("Invalid color parameter (foreground and background must differ)")

    fmt = request.values.get("format", "png")
    mime_types = {"png": "image/png", "svg": "image/svg+xml"}
    if fmt not in mime_types:
        return _barcode_error("Invalid format parameter (expected png or svg)")

    height, show_text = 60, True
    if kind not in barcoderesponse.MATRIX_LIMITS:
        raw_show_text = request.values.get("show_text", "1")
        if raw_show_text not in {"0", "1"}:
            return _barcode_error("Invalid show_text parameter (expected 1 or 0)")
        show_text = raw_show_text == "1"
        try:
            height = max(20, min(100, int(request.values.get("height", "60"))))
        except ValueError:
            return _barcode_error("Invalid height parameter (expected an integer)")

    try:
        data = barcoderesponse.render(kind, validated["normalized"], fg, bg, show_text, height, fmt)
    except Exception:
        return _barcode_error(f"Invalid content for {barcoderesponse.BARCODE_TYPES[kind]}: cannot render barcode")

    response = Response(data, mimetype=mime_types[fmt])
    if request.values.get("download") == "1":
        response.headers.set("Content-Disposition", "attachment", filename=f"barcode-{kind}.{fmt}")
    return response


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=3000, debug=False)
