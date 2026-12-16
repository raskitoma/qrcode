import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
from main import app


SAMPLES = {
    "code128": ("Code 128 <script>&", "not ASCII é"),
    "code39": ("abc-123", "A_B"),
    "ean13": ("746012345678", "12x456789012"),
    "ean8": ("1234567", "12345"),
    "upca": ("03600029145", "0360002914x"),
    "itf14": ("1234567890123", "123456789012345"),
    "codabar": ("b1234d", "AC12B"),
    "datamatrix": ("Data Matrix sample", "x" * 501),
    "pdf417": ("PDF417 sample", "x" * 801),
}


class BarcodeAppTestCase(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_all_types_return_png_and_safe_svg(self):
        for kind, (valid, _) in SAMPLES.items():
            for fmt, mimetype in (("png", "image/png"), ("svg", "image/svg+xml")):
                with self.subTest(kind=kind, fmt=fmt):
                    response = self.client.get(
                        "/barcode", query_string={"type": kind, "text": valid, "format": fmt}
                    )
                    self.assertEqual(response.status_code, 200, response.data)
                    self.assertEqual(response.mimetype, mimetype)
                    self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
                    if fmt == "png":
                        with Image.open(io.BytesIO(response.data)) as image:
                            self.assertEqual(image.format, "PNG")
                            image.verify()
                    else:
                        self.assertEqual(ElementTree.fromstring(response.data).tag,
                                         "{http://www.w3.org/2000/svg}svg")
                        self.assertNotIn(b"<script", response.data.lower())

    def test_all_types_reject_invalid_content(self):
        for kind, (_, invalid) in SAMPLES.items():
            with self.subTest(kind=kind):
                query = {"type": kind, "text": invalid}
                response = self.client.get("/barcode", query_string=query)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.mimetype, "text/plain")
                validation = self.client.get("/barcode/validate", query_string=query)
                self.assertEqual(validation.status_code, 200)
                self.assertEqual(validation.json, {
                    "valid": False, "normalized": None, "check_digit": None,
                    "error": response.get_data(as_text=True),
                })

    def test_gs1_check_digits_are_computed_and_verified(self):
        for kind, full in {
            "ean13": "7460123456789", "ean8": "12345670",
            "upca": "036000291452", "itf14": "12345678901231",
        }.items():
            for text in (full[:-1], full):
                with self.subTest(kind=kind, text=text):
                    query = {"type": kind, "text": f" {text} "}
                    response = self.client.get("/barcode/validate", query_string=query)
                    self.assertEqual(response.json, {
                        "valid": True, "normalized": full, "check_digit": full[-1], "error": None,
                    })
            wrong = full[:-1] + str((int(full[-1]) + 1) % 10)
            response = self.client.get("/barcode", query_string={"type": kind, "text": wrong})
            self.assertEqual(response.status_code, 400)
            self.assertIn(b"wrong check digit", response.data)

    def test_normalization(self):
        for kind, text, expected in (
            ("code128", " Ab c ", "Ab c"), ("code39", " ab-c ", "AB-C"),
            ("codabar", " 123-$ ", "A123-$A"), ("codabar", "b123d", "B123D"),
            ("codabar", "123d", "A123D"),
        ):
            with self.subTest(kind=kind, text=text):
                response = self.client.get("/barcode/validate", query_string={"type": kind, "text": text})
                self.assertEqual(response.json, {
                    "valid": True, "normalized": expected, "check_digit": None, "error": None,
                })

    def test_missing_and_blank_text_are_rejected(self):
        self.assertEqual(self.client.get("/barcode").data, b"No text parameter")
        response = self.client.get("/barcode", query_string={"text": "  "})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data, b"Text parameter cannot be empty")

    def test_bad_parameters_are_rejected(self):
        for query in (
            {"type": "qr"}, {"fg_color": "red"}, {"bg_color": "fff"},
            {"fg_color": "#ABCDEF", "bg_color": "abcdef"}, {"height": "x"},
            {"format": "gif"}, {"show_text": "yes"},
        ):
            with self.subTest(query=query):
                response = self.client.get("/barcode", query_string={"text": "Sample", **query})
                self.assertEqual(response.status_code, 400)

    def test_height_is_clamped_and_text_can_be_hidden(self):
        def render(**options):
            query = {"text": "Sample", "format": "svg", **options}
            response = self.client.get("/barcode", query_string=query)
            self.assertEqual(response.status_code, 200)
            return response.data

        minimum = render(height=20)
        maximum = render(height=100)
        self.assertEqual(render(height=-1), minimum)
        self.assertEqual(render(height=500), maximum)
        self.assertNotEqual(minimum, maximum)
        self.assertIn(b"<text", render())
        self.assertNotIn(b"<text", render(show_text="0"))
        self.assertEqual(render(type="datamatrix"), render(type="datamatrix", height="x", show_text="x"))

    def test_post_download_uses_default_type(self):
        response = self.client.post("/barcode", data={"text": "2468", "download": "1"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "image/png")
        self.assertEqual(response.headers["Content-Disposition"], "attachment; filename=barcode-code128.png")

    def test_render_failure_returns_a_short_400(self):
        with patch("barcoderesponse.render", side_effect=RuntimeError("private error detail")):
            response = self.client.get("/barcode", query_string={"text": "Sample"})
        self.assertEqual(response.status_code, 400)
        self.assertNotIn(b"private error detail", response.data)

    def test_shell_and_csp(self):
        response = self.client.get("/")
        for mode in ("qr", "barcode", "lector"):
            self.assertIn(f'data-mode="{mode}" role="tab"'.encode(), response.data)
        self.assertIn(b'id="panel-lector"', response.data)
        for path in ("/js/reader.js", "/css/reader.css"):
            self.assertIn(f"{path}?v=".encode(), response.data)
            with self.client.get(path) as placeholder:
                self.assertEqual(placeholder.status_code, 200)
                self.assertGreater(len(placeholder.data), 0)
        csp = response.headers["Content-Security-Policy"]
        self.assertIn("script-src 'self' 'wasm-unsafe-eval'", csp.split("; "))
        self.assertEqual(csp.count("wasm-unsafe-eval"), 1)
