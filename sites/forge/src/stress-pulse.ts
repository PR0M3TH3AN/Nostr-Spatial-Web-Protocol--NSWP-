// BitPulse performance.v1. Consume completed XR windows, never poses,
// credentials or raw frame traces. Keep this local to the diagnostic world.
export class StressPulse {
  private bins=new Uint32Array(241);
  private elapsed=0;
  private count=0;
  private hz?:number;
  private peak=0;
  private triangles=0;
  private calls=0;
  constructor(private loadMs:number){}
  reset(){
    this.bins.fill(0);
    this.elapsed=this.count=this.peak=this.triangles=this.calls=0;
  }
  sample(ms:number,fps:number,hz?:number,reading?:{peakMs:number;triangles:number;calls:number}){
    if(!(ms>0 && fps>=0 && Number.isFinite(ms+fps)))return;
    if(this.hz!==hz)this.reset();
    this.hz=hz;
    this.elapsed+=ms;
    this.bins[Math.min(240,Math.round(fps))]++;
    this.count++;
    if(reading){
      this.peak=Math.max(this.peak,reading.peakMs);
      this.triangles=Math.max(this.triangles,reading.triangles);
      this.calls=Math.max(this.calls,reading.calls);
    }
  }
  report(){
    let median=0,n=0;
    while(median<240 && (n+=this.bins[median])<this.count/2)median++;
    const target=72,ms=this.loadMs;
    const frameBand=this.elapsed<30000?"unknown":median/target>=.95?"on_target":median/target>=.8?"near_target":"below_target";
    const loadBand=ms<2000?"lt2s":ms<5000?"2_5s":ms<15000?"5_15s":"gte15s";
    return {activeMs:this.elapsed,medianFps:this.count?median:0,target,hz:this.hz,loadMs:ms,peakMs:this.peak,
      maxCalls:this.calls,maxTriangles:this.triangles,metric:"performance.v1",feature:"forge-stress",
      values:{runtime:"standalone_xr",frameBand,loadBand,failureClass:"none"}};
  }
  label(){
    const r=this.report();
    return r.activeMs<30000?"BitPulse · "+Math.floor(r.activeMs/1000)+" / 30 s in VR":
      "BitPulse · "+r.medianFps+" FPS · "+r.values.frameBand.replaceAll("_"," ");
  }
}
