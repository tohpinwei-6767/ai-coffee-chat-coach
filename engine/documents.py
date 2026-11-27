"""Reads text out of an uploaded profile document (PDF, Word .docx or .txt).

Uploads are validated (size, type, real file signature) and only the text is
kept. Nothing is written to disk. Contact details (emails, phone numbers,
web addresses other than the person's own LinkedIn page) are removed in code
before the text goes anywhere else, including to the model.
"""
from __future__ import annotations

import base64
import binascii
import io
import re
import zipfile

MAX_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_PDF_PAGES = 15


class DocumentError(ValueError):
    pass


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
_PHONE = re.compile(r"(?<![\w/])\+?\d[\d\s().-]{6,}\d(?![\w/])")
_URL = re.compile(r"(https?://\S+|www\.\S+|\b[\w-]+\.(com|net|org|io|sg|co|me|ai|dev)(/\S*)?)", re.I)
_LINKEDIN = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/([\w%-]+)/?", re.I)
_CONTACT_MARK = re.compile(r"\((Mobile|Home|Work|LinkedIn|Personal|Other|Blog|Company|Portfolio)\)", re.I)
_PAGE_FOOTER = re.compile(r"^\s*Page \d+ of \d+\s*$", re.I | re.M)
_YEAR_RANGE = re.compile(r"\b(?:19|20)\d{2}\s*[-–]\s*(?:(?:19|20)\d{2}|Present)\b", re.I)


def scrub_contact(text: str) -> str:
    """Removes emails, phone numbers and web addresses. Keeps the person's own LinkedIn address
    (public, and useful for spotting their name in a LinkedIn export)."""
    text = _PAGE_FOOTER.sub("", text or "")
    saved: list[str] = []

    def hold(s: str) -> str:            # park a value so the scrubbers below cannot touch it
        saved.append(s)
        return f"\x00{len(saved) - 1}\x00"

    text = _LINKEDIN.sub(lambda m: hold(f"linkedin.com/in/{m.group(1)}"), text)
    text = _YEAR_RANGE.sub(lambda m: hold(m.group(0)), text)
    text = _EMAIL.sub("", text)
    text = _URL.sub("", text)
    text = _PHONE.sub(lambda m: "" if sum(c.isdigit() for c in m.group(0)) >= 7 else m.group(0), text)
    text = _CONTACT_MARK.sub("", text)
    text = re.sub(r"\x00(\d+)\x00", lambda m: saved[int(m.group(1))], text)
    lines = [re.sub(r"[ \t]+", " ", l).strip() for l in text.splitlines()]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def text_from_upload(filename: str, data_b64: str) -> str:
    name = (filename or "").lower().strip()
    try:
        raw = base64.b64decode(data_b64 or "", validate=True)
    except (binascii.Error, ValueError) as e:
        raise DocumentError("The file couldn't be read. Please try again.") from e
    if not raw:
        raise DocumentError("The file is empty.")
    if len(raw) > MAX_BYTES:
        raise DocumentError("File is larger than 5 MB.")

    if name.endswith(".pdf"):
        if not raw.startswith(b"%PDF"):
            raise DocumentError("That doesn't look like a real PDF file.")
        text = _pdf_text(raw)
    elif name.endswith(".docx"):
        if not raw.startswith(b"PK"):
            raise DocumentError("That doesn't look like a real Word (.docx) file.")
        text = _docx_text(raw)
    elif name.endswith(".txt") or name.endswith(".md"):
        text = raw.decode("utf-8", errors="replace")
    else:
        raise DocumentError("Please upload a PDF, Word (.docx) or .txt file.")

    text = scrub_contact(text)
    if len(text) < 20:
        raise DocumentError("No readable text found. If it's a scanned PDF, paste the text instead.")
    return text


def _pdf_text(raw: bytes) -> str:
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError

    try:
        reader = PdfReader(io.BytesIO(raw))
        if reader.is_encrypted:
            raise DocumentError("This PDF is password-protected.")
        pages = reader.pages[:MAX_PDF_PAGES]
        return "\n".join((p.extract_text() or "") for p in pages)
    except PdfReadError as e:
        raise DocumentError("The PDF seems damaged and couldn't be read.") from e


def _docx_text(raw: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            info = z.getinfo("word/document.xml")
            if info.file_size > 20 * 1024 * 1024:
                raise DocumentError("This Word file is too large to read.")
            xml = z.read(info).decode("utf-8", errors="replace")
    except (zipfile.BadZipFile, KeyError) as e:
        raise DocumentError("The Word file seems damaged and couldn't be read.") from e
    xml = re.sub(r"</w:p>", "\n", xml)
    xml = re.sub(r"<w:tab/>", " ", xml)
    text = re.sub(r"<[^>]+>", "", xml)
    return (text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", '"').replace("&apos;", "'"))
