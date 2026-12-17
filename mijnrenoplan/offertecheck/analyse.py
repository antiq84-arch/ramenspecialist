"""First-pass NL extraction. No external services, no automatic release."""
import io, re, subprocess, shutil
from decimal import Decimal
import fitz
from PIL import Image, ImageOps

RULES = {
'Profiel':r'\b(?:profiel(?:en|systeem)?|kozijn|kader|iglo|salamander|veka|rehau)\b',
'Glas':r'\b(?:glas|beglazing|glaspakket|dubbelglas|veiligheidsglas|hoogrendementsglas)\b',
'Isolatie':r'\b(?:U\s*[_-]?[gwfd]|isolatie(?:waarde)?|U-waarde|Rw)\b',
'Beslag':r'\b(?:beslag|scharnieren|krukken|roto|maco|meerpuntsluiting)\b',
'Ventilatie':r'\b(?:ventilatie\w*|roosters?|luchttoevoer)\b',
'Demontage':r'\b(?:demontage|afbraak|uitbraak|uitbreken|verwijderen)\b',
'Plaatsing':r'\b(?:plaatsing|montage|installatie)\b',
'Afvoer':r'\b(?:afvoer|afvoeren|afvalverwerking)\b',
'Afdichting':r'\b(?:afdichting|kitwerk|silicone|pur|epdm|luchtdicht\w*|voegwerk)\b',
'Afwerking':r'\b(?:binnenafwerking|afwerking|dagkanten|pleisterwerk|vensterbanken|dorpels)\b',
'Garantie':r'\b(?:garantie\w*|waarborg)\b',
'Termijnen':r'\b(?:termijn\w*|productie\w*|lever\w*|plaatsingsdatum|weken|werkdagen)\b',
'Betaling':r'\b(?:betaling\w*|voorschot|saldo|schijven)\b',
'Btw':r'\bbtw\b',
'Totaalprijs':r'\b(?:eindtotaal|totaal(?:prijs|bedrag)?|te betalen)\b',
'Uitsluitingen':r'\b(?:niet (?:inbegrepen|voorzien|inclusief)|uitgesloten|exclusief (?!btw)|meerwerk\w*|optioneel|uitsluitingen)\b'
}
WORK=list(RULES)[4:10]
OMIT='Niet vermeld'
CHECK='Te controleren'

def ocr(im):
    if not shutil.which('tesseract'):
        return ''
    try:
        buf=io.BytesIO()
        im.thumbnail((2300,2300))
        im.convert('RGB').save(buf,format='PNG')
        return subprocess.run(['tesseract','stdin','stdout','--psm','6'],input=buf.getvalue(),capture_output=True,timeout=20,check=True).stdout.decode()
    except (OSError,subprocess.SubprocessError):
        return ''

def pages(raw,kind):
    if kind=='pdf':
        if not raw.startswith(b'%PDF-'): raise ValueError()
        with fitz.open(stream=raw,filetype='pdf') as doc:
            if doc.needs_pass or not len(doc): raise ValueError()
            if len(doc)>40: return [('',True)]
            result=[]
            for p in doc:
                text=p.get_text(sort=True)
                scan=len(text.strip())<24
                if scan:
                    scale=min(2.5,2200/max(p.rect.width,p.rect.height,1))
                    pix=p.get_pixmap(matrix=fitz.Matrix(scale,scale))
                    text=ocr(Image.frombytes('RGB',(pix.width,pix.height),pix.samples)) or text
                result.append((text[:70000],scan or len(text)>70000))
            return result
    with Image.open(io.BytesIO(raw)) as im:
        if im.format!=kind or im.width*im.height>32000000: raise ValueError()
        im.load()
        return [(ocr(ImageOps.exif_transpose(im)),True)]

def analyse(name,pages):
    lines=[(n,' '.join(s.split()),scan) for n,(text,scan) in enumerate(pages,1)
           for s in text.splitlines() if s.strip()]
    cells={}
    for label,regex in RULES.items():
        hits=[(n,s,o) for n,s,o in lines if re.search(regex,s,re.I)]
        direct=[h for h in hits if h[1].lower().startswith(label.lower()+":")]
        if direct:hits=direct
        if label=='Btw':
            hits=[h for h in hits if '%' in h[1] or re.match('btw',h[1],re.I)] or hits
        if not hits:
            cells[label]=[CHECK if any(o for _,o in pages) else OMIT,'']
            continue
        n,s,scan=hits[0]
        uncertain=scan or len(hits)>1 or len(s)>160 or re.search(r'\?|voorbehoud|eventueel|nader|te bepalen|volgt|vermoedelijk|mogelijk|indicatief',s,re.I)
        if label=='Totaalprijs' and not re.search(r'incl(?:usief)?\.?\s*btw',s,re.I): uncertain=True
        if label=='Btw' and not re.search(r'\d\s*%',s): uncertain=True
        if label in WORK and not re.search(r'inbegrepen|inclusief|uitgesloten|voorzien|optioneel',s,re.I): uncertain=True
        val=re.sub('^'+label+r'\s*:\s*','',s,flags=re.I).strip()
        cells[label]=[CHECK if uncertain or not val else val,
                      ' · '.join(f'p. {p} — {v[:160]}' for p,v,_ in hits[:3])]
    return {'name':name,'cells':cells}

def gross(q):
    s=q['cells']['Totaalprijs'][0]
    if not re.search(r'\bincl(?:usief)?\.?\s*btw\b',s,re.I): return
    m=re.findall(r'(?<![\d.,])(?:\d{1,3}(?:[. ]\d{3})+|\d+)(?:,\d{2})?(?![\d.,%])',s)
    if len(m)==1: return Decimal(m[0].replace(' ','').replace('.','').replace(',','.'))

def report(quotes,wish):
    notes=[]
    def val(q,k):return q['cells'][k][0]
    def values(k):
        return ' · '.join(f'{i+1} — {val(q,k)}' for i,q in enumerate(quotes))
    if len(quotes)>1:
        for k in WORK+['Uitsluitingen','Btw']:
            if len({val(q,k).casefold() for q in quotes})>1:
                notes.append(k+' · '+values(k))
        prices=[gross(q) for q in quotes]
        if all(v is not None for v in prices):
            spread=f'{max(prices)-min(prices):,.2f}'.translate(str.maketrans(',.','.,'))
            notes.insert(0,f'Het verschil tussen de hoogste en de laagste prijs incl. btw is € {spread}. '+('Vraag eerst prijzen voor dezelfde werken en controleer het btw-tarief.' if notes else 'Controleer ook de aantallen en maten.'))
        else: notes.insert(0,'Laat voor elke offerte het totaal inclusief btw bevestigen voor u prijzen vergelijkt.')
    gaps=[k for k in RULES if any(val(q,k) in (CHECK,OMIT) for q in quotes)]
    if gaps:notes.append('Vraag verduidelijking over '+', '.join(gaps)+'.')
    matches=[k for k in RULES if any(len(w)>3 and w in (k+' '+values(k)).lower() for w in re.findall(r'\w+',wish.lower()))]
    if re.search('lawaai|geluid|stil',wish,re.I):
        matches=['Glas','Isolatie']
        notes.append('Vraag de geluidsisolatie van het volledige raam (Rw en Ctr). De Ug-waarde gaat over warmte.')
    if wish:notes.append('Uw voorkeur: '+wish)
    for k in (matches or ['Glas','Afwerking'])[:2]:notes.append(k+' · '+values(k))
    return {'quotes':quotes,'notes':list(dict.fromkeys(notes))}

