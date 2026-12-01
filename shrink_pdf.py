import sys,io,pikepdf
from pikepdf import Pdf,PdfImage,Name
from PIL import Image
src,dst,maxw,q=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
pdf=Pdf.open(src);n=0
seen=set()
for page in pdf.pages:
    for name,raw in page.images.items():
        if raw.objgen in seen:continue
        seen.add(raw.objgen)
        try:
            if '/SMask' in raw or '/Mask' in raw: continue
            im=PdfImage(raw).as_pil_image()
            if im.width<=maxw: continue
            if im.mode not in('RGB','L'): im=im.convert('RGB')
            r=maxw/im.width;im=im.resize((maxw,max(1,int(im.height*r))),Image.LANCZOS)
            b=io.BytesIO();im.save(b,'JPEG',quality=q,optimize=True)
            raw.write(b.getvalue(),filter=Name.DCTDecode)
            raw.Width,raw.Height=im.width,im.height
            raw.ColorSpace=Name.DeviceRGB if im.mode=='RGB' else Name.DeviceGray
            raw.BitsPerComponent=8
            for k in ('/DecodeParms','/Decode'):
                if k in raw: del raw[k]
            n+=1
        except Exception as e: pass
pdf.save(dst,compress_streams=True,object_stream_mode=pikepdf.ObjectStreamMode.generate)
print(src,'imágenes reducidas',n)
