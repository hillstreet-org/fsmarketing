import os, io, re, uuid, html, json, time, subprocess, threading
from pathlib import Path

import httpx
from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, RedirectResponse, FileResponse, JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from clerk_auth import authorize
from monitoring import initialize_monitoring, monitor_render, capture_render_failure
from storage import connect as db_connect, initialize

initialize_monitoring()

ROOT=Path(os.environ.get("DATA_DIR","/data"))
ROOT.mkdir(parents=True,exist_ok=True)
DB=ROOT/"factory.sqlite3"
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
app=FastAPI(title="FSMarketing",docs_url=None,redoc_url=None,openapi_url=None)
render_lock=threading.Lock()

def connect():
    return db_connect(DB)

def init():
    initialize(DB)

init()

@app.get("/health")
def health():
    return {"status":"ok","renderer":"ffmpeg","password_configured":bool(os.getenv("APP_PASSWORD"))}

async def _proxy_customer_portal(
    req: Request,
    path: str,
    client: httpx.AsyncClient | None = None,
) -> Response:
    """Proxy the separate Clerk customer app without changing its public URL."""
    upstream_base = os.getenv("CUSTOMER_PORTAL_URL", "https://portal.fsmarketing.pro").rstrip("/")
    upstream_path = path if path.startswith("/") else "/" + path
    if ".." in upstream_path.split("/"):
        raise HTTPException(404)
    upstream_url = upstream_base + upstream_path
    if req.url.query:
        upstream_url += "?" + req.url.query
    forwarded_headers = {
        name: value
        for name in ("accept", "accept-language", "user-agent")
        if (value := req.headers.get(name))
    }

    try:
        if client is None:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as upstream_client:
                upstream = await upstream_client.get(upstream_url, headers=forwarded_headers)
        else:
            upstream = await client.get(upstream_url, headers=forwarded_headers, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Customer portal temporarily unavailable") from exc

    content_type = upstream.headers.get("content-type", "text/html; charset=utf-8")
    media_type = content_type.split(";", 1)[0].strip() or "text/html"
    response = Response(content=upstream.content, status_code=upstream.status_code, media_type=media_type)
    response.headers["content-type"] = content_type
    if cache_control := upstream.headers.get("cache-control"):
        response.headers["cache-control"] = cache_control
    return response


@app.get("/",response_class=HTMLResponse)
async def home(req: Request):
    """Serve the Clerk-protected customer portal at the bare domain."""
    return await _proxy_customer_portal(req, "/")


@app.get("/sign-in",response_class=HTMLResponse)
async def customer_sign_in(req: Request):
    return await _proxy_customer_portal(req, "/sign-in")


@app.get("/sign-up",response_class=HTMLResponse)
async def customer_sign_up(req: Request):
    return await _proxy_customer_portal(req, "/sign-up")


@app.get("/assets/{asset_path:path}")
async def customer_asset(req: Request, asset_path: str):
    return await _proxy_customer_portal(req, "/assets/" + asset_path)


@app.get("/studio",response_class=HTMLResponse)
def studio(_=Depends(authorize)):
    """Serve the responsive FSMarketing control-plane dashboard."""
    return FileResponse(Path(__file__).with_name("studio.html"), media_type="text/html")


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
    return RedirectResponse("/studio",status_code=303)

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

# Register the secured workspace, token and limited MCP APIs.
from admin_api import install as install_admin_api
install_admin_api(app, connect, authorize)
