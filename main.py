import os, io, re, uuid, html, json, time, sqlite3, secrets, shutil, subprocess, threading
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse, FileResponse, JSONResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from PIL import Image, ImageOps, UnidentifiedImageError

from monitoring import initialize_monitoring, monitor_render, capture_render_failure

initialize_monitoring()

ROOT=Path(os.environ.get("DATA_DIR","/data"))
ROOT.mkdir(parents=True,exist_ok=True)
DB=ROOT/"factory.sqlite3"
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
app=FastAPI(title="Open Affiliate",docs_url=None,redoc_url=None,openapi_url=None)
security=HTTPBasic()
render_lock=threading.Lock()

def connect():
    c=sqlite3.connect(DB,timeout=30)
    c.row_factory=sqlite3.Row
    return c

def init():
    with connect() as c:
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("""CREATE TABLE IF NOT EXISTS jobs(
          id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL,
          created INTEGER NOT NULL, error TEXT, outputs TEXT NOT NULL DEFAULT '[]')""")
        c.execute("UPDATE jobs SET status='failed',error='Interrupted by service restart' WHERE status IN ('queued','rendering')")
init()

def authorize(credentials:HTTPBasicCredentials=Depends(security)):
    pw=os.getenv("APP_PASSWORD","")
    username=os.getenv("APP_USER","admin")
    if not pw or not(secrets.compare_digest(credentials.username.encode(),username.encode()) and
                     secrets.compare_digest(credentials.password.encode(),pw.encode())):
        raise HTTPException(status_code=401,detail="Authentication required",headers={"WWW-Authenticate":"Basic"})
    return True

@app.get("/health")
def health():
    return {"status":"ok","renderer":"ffmpeg","password_configured":bool(os.getenv("APP_PASSWORD"))}

def page(body):
    return HTMLResponse("""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Affiliate</title>
<style>
*{box-sizing:border-box}body{background:#0d1118;color:#eaf0fa;font-family:system-ui,sans-serif;margin:0}
main{max-width:1000px;margin:auto;padding:32px 18px}h1{font-size:30px}h2{font-size:20px}
p,small{color:#a6b1c4}a{color:#8ebcff}.panel{border:1px solid #303b50;background:#171f2c;border-radius:14px;padding:22px;margin:18px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:15px}
label{display:block;font-weight:600;margin-bottom:8px}input,textarea,button{width:100%;padding:12px;border-radius:8px;border:1px solid #3c485b;background:#101722;color:#fff;font:inherit}
textarea{height:90px}button{background:#2563eb;cursor:pointer;font-weight:700;border:0}
button:hover{background:#1d4ed8}table{border-collapse:collapse;width:100%}td,th{padding:12px;text-align:left;border-bottom:1px solid #334155}
.status{font-weight:700}code{font-size:12px;overflow-wrap:anywhere}.hint{font-size:13px}
</style></head><body><main>"""+body+"""</main></body></html>""")

@app.get("/",response_class=HTMLResponse)
def home(_=Depends(authorize)):
    with connect() as c:
        jobs=c.execute("SELECT * FROM jobs ORDER BY created DESC LIMIT 30").fetchall()
    rows=[]
    for j in jobs:
        links=[]
        for i,filename in enumerate(json.loads(j["outputs"])):
            links.append(f'<a href="/video/{j["id"]}/{i}">Variant {i+1} MP4</a>')
        rows.append("<tr><td>"+html.escape(j["name"])+"</td><td class='status'>"+html.escape(j["status"])+
                    "</td><td>"+(" · ".join(links) or html.escape(j["error"] or "Processing..."))+"</td></tr>")
    return page("""<h1>Open Affiliate</h1>
<p>Automated 9:16 product videos · Free and open-source renderer · Human review before publication</p>
<section class="panel"><h2>Create a video batch</h2>
<form action="/create" method="post" enctype="multipart/form-data">
<div class="grid"><div><label>Product name</label><input name="name" maxlength="100" required placeholder="e.g. Wireless earbuds"></div>
<div><label>Affiliate disclosure</label><input name="disclosure" maxlength="100" value="Affiliate link: I may earn a commission" required></div></div>
<p><label>Verified features (one per line)</label><textarea name="features" maxlength="800" required placeholder="Feature 1&#10;Feature 2"></textarea></p>
<p><label>Call to action</label><input name="cta" maxlength="130" value="See product details through the affiliate link" required></p>
<p><label>Upload your licensed product images (1 to 6; JPG/PNG/WebP)</label>
<input type="file" name="images" accept="image/jpeg,image/png,image/webp" required multiple></p>
<button type="submit">Generate 3 video variations</button>
<p class="hint">Offline narration uses eSpeak NG. Output is 720×1280, 24 fps, around 18 seconds.
No TikTok autoposting, misleading testimonials, or unlicensed music.</p></form></section>
<section class="panel"><h2>Render queue</h2><p class="hint">Refresh this page to see completed jobs.</p>
<table><thead><tr><th>Product</th><th>Status</th><th>Results</th></tr></thead><tbody>"""+
"".join(rows)+"""</tbody></table></section>""")

def run(args,timeout=240):
    subprocess.run(args,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,timeout=timeout)

def update(job,status,error="",outputs=None):
    with connect() as c:
        c.execute("UPDATE jobs SET status=?,error=?,outputs=? WHERE id=?",
                  (status,error,json.dumps(outputs or []),job))

def make_scene(image_path,text,audio_text,target,work,index):
    overlay=work/f"overlay{index}.txt"
    overlay.write_text(text,encoding="utf-8")
    wav=work/f"voice{index}.wav"
    run(["espeak-ng","-s","165","-w",str(wav),audio_text],30)
    vf=("scale=720:1280:force_original_aspect_ratio=decrease,"
        "pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x101622,"
        "drawbox=x=0:y=820:w=iw:h=460:color=black@0.72:t=fill,"
        f"drawtext=fontfile={FONT}:textfile={overlay}:fontcolor=white:"
        "fontsize=36:line_spacing=12:x=(w-text_w)/2:y=900")
    run(["ffmpeg","-hide_banner","-loglevel","error","-y","-loop","1","-framerate","24",
         "-i",str(image_path),"-i",str(wav),"-vf",vf,
         "-t","6","-r","24","-c:v","libx264","-preset","ultrafast","-crf","29",
         "-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-af","apad",
         "-movflags","+faststart",str(target)],180)

@monitor_render
def worker(job,name,features,cta,disclosure,assets):
    with render_lock:
        work=ROOT/job
        try:
            update(job,"rendering")
            variations=[
                [f"Discover {name}",features[0],cta],
                [f"Looking for {name}?",features[-1],cta],
                [f"{name}: quick overview",features[len(features)//2],cta]
            ]
            outputs=[]
            for v,lines in enumerate(variations):
                segs=[]
                for i,sentence in enumerate(lines):
                    label=sentence
                    # Keep lines within the on-screen safe area; no fabricated testimonials.
                    if i==2: label=cta[:105]+"\n"+disclosure[:95]
                    elif len(label)>105: label=label[:102]+"..."
                    label="\n".join(label[k:k+33] for k in range(0,len(label),33))
                    seg=work/f"v{v}-s{i}.mp4"
                    make_scene(assets[(v+i)%len(assets)],label,sentence,seg,work,v*3+i)
                    segs.append(seg)
                listing=work/f"parts-{v}.txt"
                listing.write_text("".join("file '"+str(f)+"'\n" for f in segs))
                output=f"variant-{v+1}.mp4"
                run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","concat",
                     "-safe","0","-i",str(listing),"-c","copy",str(work/output)],90)
                outputs.append(output)
            update(job,"complete",outputs=outputs)
        except Exception as exc:
            capture_render_failure(exc)
            update(job,"failed",error=str(exc)[:400])

@app.post("/create")
async def create(name:str=Form(...),features:str=Form(...),cta:str=Form(...),
                 disclosure:str=Form(...),images:list[UploadFile]=File(...),_=Depends(authorize)):
    name=name.strip()[:100]; cta=cta.strip()[:130]; disclosure=disclosure.strip()[:100]
    points=[x.strip()[:140] for x in features.splitlines() if x.strip()][:8]
    if not name or not cta or not disclosure or not points or not 1<=len(images)<=6:
        raise HTTPException(422,"Product, features, disclosure, and 1-6 images required")
    job=uuid.uuid4().hex
    work=ROOT/job;work.mkdir(mode=0o700)
    assets=[]
    for i,f in enumerate(images):
        data=await f.read(10_000_001)
        if len(data)>10_000_000: raise HTTPException(413,"Image too large (10MB max)")
        try:
            im=Image.open(io.BytesIO(data))
            im.verify()
            im=Image.open(io.BytesIO(data))
            if im.width*im.height>30_000_000: raise ValueError("Image dimensions too large")
            im=ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((1600,1600))
            path=work/f"image-{i}.jpg"
            im.save(path,"JPEG",quality=88)
            assets.append(path)
        except (UnidentifiedImageError,ValueError,OSError):
            raise HTTPException(422,"Unsupported or damaged image")
    with connect() as c:
        c.execute("INSERT INTO jobs(id,name,status,created) VALUES(?,?,?,?)",(job,name,"queued",int(time.time())))
    threading.Thread(target=worker,args=(job,name,points,cta,disclosure,assets),daemon=True).start()
    return RedirectResponse("/",status_code=303)

@app.get("/video/{job}/{index}")
def video(job:str,index:int,_=Depends(authorize)):
    if not re.fullmatch(r"[a-f0-9]{32}",job): raise HTTPException(404)
    with connect() as c:
        j=c.execute("SELECT * FROM jobs WHERE id=?",(job,)).fetchone()
    if not j or j["status"]!="complete":raise HTTPException(404)
    outputs=json.loads(j["outputs"])
    if index<0 or index>=len(outputs):raise HTTPException(404)
    path=ROOT/job/outputs[index]
    if not path.is_file():raise HTTPException(404)
    return FileResponse(path,media_type="video/mp4",filename=f"affiliate-video-{index+1}.mp4")
