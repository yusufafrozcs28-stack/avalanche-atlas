const statusEl = document.getElementById("status");
const layerSelect = document.getElementById("layerSelect");
const opacityInput = document.getElementById("opacity");
const opacityValue = document.getElementById("opacityValue");
const rasterSize = document.getElementById("rasterSize");
const crsLabel = document.getElementById("crsLabel");
const legendMin = document.getElementById("legendMin");
const legendMax = document.getElementById("legendMax");
const legendUnit = document.getElementById("legendUnit");
const legendTitle = document.querySelector(".legend-title");
const legendGradient = document.querySelector(".gradient");

const map = L.map("map", { zoomControl: true, preferCanvas: true }).setView([34.35, 74.4], 8);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

let rasterLayer = null;
let currentRaster = null;
let currentStats = null;
let slopeCache = null;
let pointMarker = null;

function setStatus(message, isError=false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}
function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a,b)=>a-b);
  return sorted[Math.min(sorted.length-1, Math.floor((sorted.length-1)*p))];
}
function classFor(slope) { return slope < 15 ? 1 : slope < 30 ? 2 : slope < 45 ? 3 : 4; }
function classColor(c) { return [[0,0,0,0],[88,174,190],[236,201,107],[231,139,102],[173,87,105]][c]; }
function colorFor(value, min, max, mode) {
  const t = Math.max(0, Math.min(1, (value-min)/(max-min || 1)));
  if (mode === "slope") {
    const stops = [[237,247,233],[165,214,165],[244,211,108],[216,111,84]];
    const x=t*(stops.length-1), i=Math.min(stops.length-2,Math.floor(x)), f=x-i;
    return stops[i].map((v,k)=>Math.round(v+(stops[i+1][k]-v)*f));
  }
  const stops = [[237,248,255],[168,216,236],[79,159,197],[22,75,117]];
  const x=t*(stops.length-1), i=Math.min(stops.length-2,Math.floor(x)), f=x-i;
  return stops[i].map((v,k)=>Math.round(v+(stops[i+1][k]-v)*f));
}
async function loadGeoTiff(source, name) {
  setStatus("Reading terrain raster…");
  try {
    const tiff = typeof source === "string"
      ? await GeoTIFF.fromUrl(source)
      : await GeoTIFF.fromArrayBuffer(await source.arrayBuffer());
    const image = await tiff.getImage();
    const width = image.getWidth(), height = image.getHeight();
    const bbox = image.getBoundingBox();
    const scale = Math.max(1, Math.ceil(Math.max(width,height)/900));
    const outW = Math.max(1, Math.ceil(width/scale));
    const outH = Math.max(1, Math.ceil(height/scale));
    const rasters = await image.readRasters({ samples:[0], width:outW, height:outH, resampleMethod:"bilinear" });
    const data = rasters[0];
    const nodata = image.getGDALNoData();
    const valid = [];
    for (let i=0; i<data.length; i++) {
      const v = Number(data[i]);
      if (Number.isFinite(v) && v !== nodata && v > -1000 && v < 10000) valid.push(v);
    }
    if (!valid.length) throw new Error("No usable elevation pixels were found in this GeoTIFF.");
    const min = percentile(valid, .02), max = percentile(valid, .98);
    currentRaster = { data, width:outW, height:outH, bbox, nodata };
    slopeCache = null;
    currentStats = { min, max, width, height, nodata, name };
    rasterSize.textContent = `${width.toLocaleString()} × ${height.toLocaleString()}`;
    crsLabel.textContent = "GeoTIFF bounds";
    map.fitBounds([[bbox[1],bbox[0]],[bbox[3],bbox[2]]], {padding:[18,18]});
    drawRaster();
    setStatus(`Loaded ${name}. Choose a layer to explore.`);
  } catch (err) {
    console.error(err);
    setStatus(`Could not load this file: ${err.message}`, true);
  }
}
function drawRaster() {
  if (!currentRaster || !currentStats) return;
  const {data,width,height,bbox,nodata} = currentRaster;
  const mode = layerSelect.value;
  const vals = [];
  const elevation = data;
  let values = elevation;
  if (mode === "slope" || mode === "classes") {
    if (slopeCache) values = slopeCache;
    else { values = new Float32Array(elevation.length);
    const lat = (bbox[1]+bbox[3])/2;
    const dx = Math.abs((bbox[2]-bbox[0])*111320*Math.cos(lat*Math.PI/180))/width;
    const dy = Math.abs((bbox[3]-bbox[1])*110540)/height;
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const i=y*width+x;
      const left=elevation[y*width+Math.max(0,x-1)], right=elevation[y*width+Math.min(width-1,x+1)];
      const up=elevation[Math.max(0,y-1)*width+x], down=elevation[Math.min(height-1,y+1)*width+x];
      const gx=(right-left)/(dx*(x===0||x===width-1?1:2));
      const gy=(down-up)/(dy*(y===0||y===height-1?1:2));
      values[i]=Math.atan(Math.sqrt(gx*gx+gy*gy))*180/Math.PI;
    }
    slopeCache = values; }
  }
  for (let i=0;i<values.length;i++) {
    const v=Number(values[i]);
    if (Number.isFinite(v) && v !== nodata && v > -1000 && v < 10000) vals.push(v);
  }
  const min = (mode==="slope" || mode==="classes") ? 0 : percentile(vals,.02);
  const max = (mode==="slope" || mode==="classes") ? 50 : percentile(vals,.98);
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext("2d");
  const img=ctx.createImageData(width,height);
  for(let i=0;i<values.length;i++){
    const v=Number(values[i]), j=i*4;
    if(!Number.isFinite(v)||v===nodata||v<=-1000||v>=10000){img.data[j+3]=0;continue;}
    const c=mode==="classes" ? classColor(classFor(v)) : colorFor(v,min,max,mode);
    img.data[j]=c[0];img.data[j+1]=c[1];img.data[j+2]=c[2];img.data[j+3]=255;
  }
  ctx.putImageData(img,0,0);
  const url=canvas.toDataURL("image/png");
  if(rasterLayer) map.removeLayer(rasterLayer);
  rasterLayer=L.imageOverlay(url,[[bbox[1],bbox[0]],[bbox[3],bbox[2]]],{opacity:Number(opacityInput.value)/100,interactive:false}).addTo(map);
  legendTitle.firstChild.textContent=mode==="slope"?"Slope ":mode==="classes"?"Terrain classes ":"Elevation ";
  legendUnit.textContent=mode==="slope"?"(degrees)":mode==="classes"?"(slope bins)":"(m)";
  legendMin.textContent=mode==="classes"?"0°":min.toFixed(0);
  legendMax.textContent=mode==="classes"?">45°":max.toFixed(0);
  legendGradient.className=`gradient ${mode==="slope"?"slope-gradient":mode==="classes"?"class-gradient":"elevation-gradient"}`;
  document.getElementById("classKey").hidden=mode!=="classes";
}
layerSelect.addEventListener("change",drawRaster);
map.on("click", e => {
  if (!currentRaster || !currentStats) return;
  const {data,width,height,bbox}=currentRaster;
  const x=Math.max(0,Math.min(width-1,Math.floor((e.latlng.lng-bbox[0])/(bbox[2]-bbox[0])*width)));
  const y=Math.max(0,Math.min(height-1,Math.floor((bbox[3]-e.latlng.lat)/(bbox[3]-bbox[1])*height)));
  const i=y*width+x, elev=Number(data[i]);
  let slope=null;
  if(slopeCache) slope=Number(slopeCache[i]);
  else { const prev=layerSelect.value; layerSelect.value="slope"; drawRaster(); layerSelect.value=prev; slope=Number(slopeCache?.[i]); drawRaster(); }
  const valid=Number.isFinite(elev)&&elev!==currentRaster.nodata&&elev>-1000&&elev<10000;
  document.getElementById("pointLat").textContent=e.latlng.lat.toFixed(5)+"°";
  document.getElementById("pointLon").textContent=e.latlng.lng.toFixed(5)+"°";
  document.getElementById("pointElev").textContent=valid?Math.round(elev).toLocaleString()+" m":"No data";
  document.getElementById("pointSlope").textContent=Number.isFinite(slope)?slope.toFixed(1)+"°":"—";
  document.getElementById("pointClass").textContent=Number.isFinite(slope)?(["Gentle","Moderate","Steep","Very steep"][classFor(slope)-1]+" (exploratory)"):"—";
  if(pointMarker) map.removeLayer(pointMarker);
  pointMarker=L.circleMarker(e.latlng,{radius:6,color:"#174d6b",weight:2,fillColor:"#fff",fillOpacity:1}).addTo(map);
});
opacityInput.addEventListener("input",()=>{opacityValue.textContent=`${opacityInput.value}%`;if(rasterLayer)rasterLayer.setOpacity(Number(opacityInput.value)/100);});
document.getElementById("fileInput").addEventListener("change",e=>{
  const file=e.target.files && e.target.files[0];
  if(file) loadGeoTiff(file,file.name);
});
loadGeoTiff("./n34_e074_1arc_v3.tif","n34_e074_1arc_v3.tif");
