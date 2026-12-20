"""Build a private adviser draft from a clean OVH OfferteCheck case directory."""
import argparse
import json
import os
from pathlib import Path
import tempfile

from analyse import analyse, pages, report

def make_draft(directory: Path) -> Path:
    record = json.loads((directory / 'review.json').read_text(encoding='utf-8'))
    quotes = []
    kinds = {'.png': 'PNG', '.jpg': 'JPEG', '.jpeg': 'JPEG', '.pdf': 'pdf'}
    for position, doc in enumerate(record['documents'], 1):
        suffix = Path(doc['file']).suffix.lower()
        if suffix not in kinds or doc['file'] != f'{position:02d}{suffix}':
            raise ValueError('Unexpected stored filename')
        raw = (directory / doc['file']).read_bytes()
        quotes.append(analyse(doc['original'], pages(raw, kinds[suffix])))
    draft = report(quotes, record['wish'])
    destination = directory / 'adviser-draft.json'
    with tempfile.NamedTemporaryFile(mode='w', dir=directory, delete=False, encoding='utf-8') as out:
        json.dump({'reference': record['reference'], 'status': 'draft', 'report': draft}, out, ensure_ascii=False, indent=2)
    try:
        # Preserve any existing draft, including edits by the adviser.
        os.link(out.name, destination)
    finally:
        os.unlink(out.name)
    return destination

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    print(make_draft(parser.parse_args().directory))
