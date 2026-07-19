"""Load and clean source material from raw text, URL, or PDF."""
import io
import re
import httpx
from readability import Document
from bs4 import BeautifulSoup
from pypdf import PdfReader


MAX_CHARS = 18000  # Bound request size and keep generation latency predictable.


def _truncate(text: str) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) > MAX_CHARS:
        return text[:MAX_CHARS] + "\n\n[...truncated...]"
    return text


async def load_from_url(url: str) -> tuple[str, str]:
    """Fetch a URL and extract main content. Returns (title, text)."""
    async with httpx.AsyncClient(
        follow_redirects=True,
        timeout=20.0,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (compatible; NarrativeForgeBot/1.0; "
                "+https://narrativeforge.app) AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
    ) as client:
        r = await client.get(url)
        r.raise_for_status()
        html = r.text

    doc = Document(html)
    title = doc.short_title() or "Untitled"
    content_html = doc.summary()
    soup = BeautifulSoup(content_html, "lxml")
    text = soup.get_text(separator="\n", strip=True)
    return title, _truncate(text)


def load_from_pdf(file_bytes: bytes) -> tuple[str, str]:
    reader = PdfReader(io.BytesIO(file_bytes))
    parts = []
    for page in reader.pages:
        try:
            parts.append(page.extract_text() or "")
        except Exception:
            continue
    text = "\n".join(parts)
    title = (reader.metadata.title if reader.metadata and reader.metadata.title else "PDF Document")
    return title or "PDF Document", _truncate(text)


def load_from_text(text: str) -> tuple[str, str]:
    first_line = text.strip().splitlines()[0][:80] if text.strip() else "Pasted Text"
    return first_line, _truncate(text)
