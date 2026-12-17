from reportlab.pdfgen.canvas import Canvas
from pathlib import Path
from analyse import *
import json
def example(i):
    name=f'Voorbeeld-{i}.pdf'
    lines=['Profiel: IGLO ENERGY CLASSIC' if i==1 else 'Profiel: pvc 76 mm',
        'Glas: driedubbel glas' if i==1 else 'Glas: dubbel glas',
        'Isolatie: Ug 0,50 / Uw 0,77 W/(m²·K)' if i==1 else 'Isolatie: Ug 1,10 W/(m²·K)',
        'Beslag: Maco Multi Matic' if i==1 else 'Beslag: te bepalen',
        'Ventilatie: rooster optioneel','Demontage: inbegrepen','Plaatsing: inbegrepen',
        'Afvoer: inbegrepen' if i==1 else 'Afvoer: niet inbegrepen',
        'Afdichting: inbegrepen, schuim en kit',
        'Afwerking: MDF inbegrepen' if i==1 else 'Afwerking: MDF niet inbegrepen',
        'Garantie: 5 jaar op plaatsing','Levertermijn: 6 weken','Betaling: 40% voorschot',
        'Btw: 6%','Totaalprijs: € 12.720,00 incl. btw' if i==1 else 'Totaalprijs: € 11.660,00 incl. btw']
    c=Canvas(name)
    c.setFont('Helvetica-Bold',17)
    c.drawString(42,780,'Offerte '+str(i)+'   /   Geanonimiseerd testdocument')
    c.setFont('Helvetica',12)
    c.drawString(42,740,'Fictieve bedragen en voorwaarden. Geen commercieel aanbod.')
    for j,s in enumerate(lines):c.drawString(42,680-j*32,s)
    c.save()
    return analyse(name,pages(Path(name).read_bytes(),'pdf'))
if __name__=='__main__':
    w='Minder straatlawaai en afgewerkte dagkanten.'
    res=report([example(1),example(2)],w)
    res['notes']=['Offerte 2 ligt € 1.060 lager incl. btw. Afvoer en MDF-afwerking zijn er niet bij. Vraag wat beide samen kosten.','Voor minder straatlawaai telt ook de geluidsisolatie van het volledige raam. Vraag bij beide offertes naar Rw en Ctr.']
    Path('example.json').write_text(json.dumps(res,ensure_ascii=False))

