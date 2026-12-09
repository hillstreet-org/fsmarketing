"""End-to-end HTTP render verification against a running Docker container."""
import io
import sys
import time

import httpx
from PIL import Image, ImageDraw

HOST="http://127.0.0.1:8080"
client=httpx.Client(auth=("admin","ci-only-secret"),timeout=30)
canvas=Image.new("RGB",(600,1000),"#293047")
draw=ImageDraw.Draw(canvas)
draw.rectangle((130,200,470,800),fill="#e3ba60")
draw.text((165,450),"DEMO PRODUCT",fill="#161616")
buf=io.BytesIO()
canvas.save(buf,format="PNG")
response=client.post(HOST+"/create",
    data={
        "name":"Sample Demo Product",
        "features":"Available in a durable format\nEasy-to-read product example",
        "cta":"Learn more",
        "disclosure":"Affiliate link: commissions may apply",
    },
    files=[("images",("sample.png",buf.getvalue(),"image/png"))],
    follow_redirects=False)
if response.status_code!=303:
    raise RuntimeError(f"Unable to enqueue render: {response.status_code} {response.text[:400]}")
for attempt in range(90):
    r=client.get(HOST+"/api/jobs")
    if r.status_code!=200:
        raise RuntimeError(f"Job status returned {r.status_code}")
    jobs=r.json()
    matching=[job for job in jobs if job.get("name")=="Sample Demo Product"]
    for job in matching:
        if job.get("status")=="complete":
            outputs=job.get("outputs") or []
            if not outputs:
                raise RuntimeError("Render completed without outputs")
            video=client.get(HOST+f"/video/{job['id']}/0",timeout=90)
            video.raise_for_status()
            if len(video.content)<4096 or b"ftyp" not in video.content[:32]:
                raise RuntimeError("MP4 appears empty or invalid")
            print(f"PASS: generated and downloaded MP4 ({len(video.content)} bytes)")
            sys.exit(0)
        if job.get("status")=="failed":
            raise RuntimeError("Render job failed: "+str(job.get("error") or job)[-1800:])
    time.sleep(4)
raise TimeoutError("Render did not complete within smoke test window")
