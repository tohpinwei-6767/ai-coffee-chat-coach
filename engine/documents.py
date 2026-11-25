"""Reads text out of an uploaded profile document (PDF, Word .docx or .txt).

Uploads are validated (size, type, real file signature) and only the text is
kept. Nothing is written to disk.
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

    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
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
